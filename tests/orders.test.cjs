const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(relative, stubs = {}) {
  const file = path.resolve(__dirname, '../', relative);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const m = new Module(file, module);
  m.filename = file;
  m.paths = module.paths;
  const original = m.require.bind(m);
  m.require = (name) => (name in stubs ? stubs[name] : original(name));
  m._compile(output, file);
  return m.exports;
}

const skuJson = require('../src/data/orderSkus.json');
const orders = load('src/lib/orders.ts', { '@/data/orderSkus.json': { __esModule: true, default: skuJson } });

test('every SKU has a Hindi name, a Tally name and a unique code', () => {
  assert.ok(skuJson.length >= 149);
  assert.equal(new Set(skuJson.map((s) => s.code)).size, skuJson.length);
  assert.equal(new Set(skuJson.map((s) => s.name_en)).size, skuJson.length);
  for (const s of skuJson) {
    assert.match(s.name_hi, /[ऀ-ॿ]/, `${s.name_en} has no Hindi`);
    assert.ok(s.tally_name.trim(), `${s.name_en} has no Tally name`);
    assert.doesNotMatch(s.name_hi, /[A-Za-z]{4,}/, `${s.name_hi} still has English words`);
  }
});

test('boxes and loose pieces', () => {
  assert.deepEqual(orders.boxSplit(30, 12), { boxes: 2, loose: 6, known: true });
  assert.deepEqual(orders.boxSplit(24, 12), { boxes: 2, loose: 0, known: true });
  assert.deepEqual(orders.boxSplit(5, 12), { boxes: 0, loose: 5, known: true });
  assert.deepEqual(orders.boxSplit(30, undefined), { boxes: null, loose: 30, known: false });
  assert.deepEqual(orders.boxSplit(30, 0), { boxes: null, loose: 30, known: false });
});

test('packing rows add up customers, keep category order and compute kg', () => {
  const dip1 = skuJson.find((s) => s.category === 'Dip' && s.pack === '1 kg');
  const chatni = skuJson.find((s) => s.category === 'Chatni' && s.pack === '5 kg');
  const rows = orders.packingRows(
    [
      { lines: [{ sku_code: dip1.code, qty_pieces: 10 }, { sku_code: chatni.code, qty_pieces: 4 }] },
      { lines: [{ sku_code: dip1.code, qty_pieces: 14 }] },
    ],
    { [dip1.code]: 12 }
  );
  assert.deepEqual(rows.map((r) => r.sku.category), ['Chatni', 'Dip']);
  const dip = rows[1];
  assert.equal(dip.pieces, 24);
  assert.equal(dip.kg, 24);
  assert.deepEqual(dip.split, { boxes: 2, loose: 0, known: true });
  assert.equal(rows[0].kg, 20);
  assert.equal(rows[0].split.known, false);
});

test('order validation merges duplicates and rejects bad input', () => {
  const code = skuJson[0].code;
  const ok = orders.validateOrder({ order_date: '2026-12-09', customer: ' Ram Traders ', note: '', status: 'final', lines: [{ sku_code: code, qty_pieces: 3 }, { sku_code: code, qty_pieces: 2 }] });
  assert.equal(ok.customer, 'Ram Traders');
  assert.deepEqual(ok.lines, [{ sku_code: code, qty_pieces: 5 }]);
  const bad = (patch) => assert.throws(() => orders.validateOrder({ order_date: '2026-12-09', customer: 'A', lines: [{ sku_code: code, qty_pieces: 1 }], ...patch }));
  bad({ customer: '  ' });
  bad({ order_date: '09-12-2026' });
  bad({ lines: [] });
  bad({ lines: [{ sku_code: 'S999', qty_pieces: 1 }] });
  bad({ lines: [{ sku_code: code, qty_pieces: 0 }] });
  bad({ lines: [{ sku_code: code, qty_pieces: 1.5 }] });
});

test('Tally csv uses Tally item names, escapes cells and blocks formulas', () => {
  const s = skuJson[0];
  const csv = orders.tallyCsv([{ order_date: '2026-12-09', customer: '=HYPERLINK("x"),Co', note: 'a "b"', lines: [{ sku_code: s.code, qty_pieces: 7 }] }]);
  const [head, row] = csv.trim().split('\r\n');
  assert.equal(head, 'Date,Voucher Type,Party Name,Item Name (Tally),Quantity,Unit,Narration');
  assert.ok(row.startsWith('09-12-2026,Sales,"\'=HYPERLINK(""x""),Co"'));
  assert.ok(row.includes(s.tally_name.includes(',') ? `"${s.tally_name}"` : s.tally_name));
  assert.ok(row.endsWith(',7,Nos,"a ""b"""') || row.includes(',7,Kg,'));
});
