const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(relative, stubs = {}) {
  const file = path.resolve(__dirname, '../', relative);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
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
const orders = load('src/lib/orders.ts', {
  '@/data/orderSkus.json': { __esModule: true, default: skuJson },
});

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
      {
        lines: [
          { sku_code: dip1.code, qty_pieces: 10 },
          { sku_code: chatni.code, qty_pieces: 4 },
        ],
      },
      { lines: [{ sku_code: dip1.code, qty_pieces: 14 }] },
    ],
    { [dip1.code]: 12 }
  );
  assert.deepEqual(
    rows.map((r) => r.sku.category),
    ['Chatni', 'Dip']
  );
  const dip = rows[1];
  assert.equal(dip.pieces, 24);
  assert.equal(dip.kg, 24);
  assert.deepEqual(dip.split, { boxes: 2, loose: 0, known: true });
  assert.equal(rows[0].kg, 20);
  assert.equal(rows[0].split.known, false);
});

test('order validation merges duplicates and rejects bad input', () => {
  const code = skuJson[0].code;
  const ok = orders.validateOrder({
    order_date: '2026-12-09',
    customer: ' Ram Traders ',
    note: '',
    status: 'final',
    lines: [
      { sku_code: code, qty_pieces: 3 },
      { sku_code: code, qty_pieces: 2 },
    ],
  });
  assert.equal(ok.customer, 'Ram Traders');
  assert.deepEqual(ok.lines, [
    { sku_code: code, qty_pieces: 5, qty_unit: 'pcs', packed: false, note: '' },
  ]);
  assert.equal(ok.stage, 'open');
  const bad = (patch) =>
    assert.throws(() =>
      orders.validateOrder({
        order_date: '2026-12-09',
        customer: 'A',
        lines: [{ sku_code: code, qty_pieces: 1 }],
        ...patch,
      })
    );
  bad({ customer: '  ' });
  bad({ order_date: '09-12-2026' });
  bad({ lines: [] });
  bad({ lines: [{ sku_code: 'S999', qty_pieces: 1 }] });
  bad({ lines: [{ sku_code: code, qty_pieces: 0 }] });
  bad({ lines: [{ sku_code: code, qty_pieces: 1.5 }] });
});

test('Tally csv uses Tally item names, escapes cells and blocks formulas', () => {
  const s = skuJson[0];
  const csv = orders.tallyCsv([
    {
      order_date: '2026-12-09',
      customer: '=HYPERLINK("x"),Co',
      note: 'a "b"',
      lines: [{ sku_code: s.code, qty_pieces: 7 }],
    },
  ]);
  const [head, row] = csv.trim().split('\r\n');
  assert.equal(head, 'Date,Voucher Type,Party Name,Item Name (Tally),Quantity,Unit,Narration');
  assert.ok(row.startsWith('09-12-2026,Sales,"\'=HYPERLINK(""x""),Co"'));
  assert.ok(row.includes(s.tally_name.includes(',') ? `"${s.tally_name}"` : s.tally_name));
  assert.ok(row.endsWith(',7,Nos,"a ""b"""') || row.includes(',7,Kg,'));
});

test('same product in different sizes is one family, and Special has a 1 kg pack', () => {
  const f = orders.searchFamilies('mulberry')[0];
  assert.deepEqual(
    f.options.map((o) => o.label),
    ['750 g', 'Special · 1 kg', '5 kg']
  );
  // Every Special product has the 1 kg tub (some also exist in 5 kg or 20 kg bulk).
  for (const fam of orders.FAMILIES)
    if (fam.options.some((o) => o.special))
      assert.ok(
        fam.options.some((o) => o.special && o.sku.pack_kg === 1),
        `${fam.name_en} has no Special 1 kg`
      );
  const codes = orders.FAMILIES.flatMap((x) => x.options.map((o) => o.sku.code));
  assert.equal(new Set(codes).size, skuJson.length);
});

test('order slip shows qty, weight per piece, unit and total kg', () => {
  const { rows, totalPieces, totalKg } = orders.slipRows([
    { sku_code: 'S005', qty_pieces: 30 }, // Pineapple sweet coconut flakes, 500 g pouch
    { sku_code: 'S146', qty_pieces: 4 }, // Special Mulberry dip, 1 kg
    { sku_code: 'S056', qty_pieces: 2 }, // Oil: no pack weight
  ]);
  assert.deepEqual(
    rows.map((r) => [r.sr, r.qty, r.per, r.unit, r.total_kg]),
    [
      [1, 30, '500 g', 'Kg', 15],
      [2, 4, '1 kg', 'Kg', 4],
      [3, 2, '', 'Kg', null],
    ]
  );
  assert.equal(rows[0].sku_name, 'DS-SCF-PINEAPPLE-500G');
  assert.equal(totalPieces, 36);
  assert.equal(totalKg, 19);
});

test('SKU names follow the nomenclature and are unique', () => {
  assert.equal(new Set(skuJson.map((s) => s.sku_name)).size, skuJson.length);
  for (const s of skuJson) assert.match(s.sku_name, /^[A-Z0-9]+(-[A-Z0-9]+)+$/, s.code);
});

test('Nutgold spreads are 3 products in 180, 360 and 720 g', () => {
  const ng = skuJson.filter((s) => s.brand === 'Nutgold');
  assert.equal(ng.length, 9);
  assert.deepEqual([...new Set(ng.map((s) => s.pack_kg))].sort(), [0.18, 0.36, 0.72]);
  const fam = orders.searchFamilies('nutgold cocoa spread')[0];
  assert.deepEqual(
    fam.options.map((o) => o.label),
    ['180 g', '360 g', '720 g']
  );
});

test('boxes and pieces of the same item stay separate lines; units are validated', () => {
  const o = orders.validateOrder({
    order_date: '2026-12-09',
    customer: 'A',
    lines: [
      { sku_code: 'S099', qty_pieces: 5, qty_unit: 'box', packed: true, note: ' +15 pcs ' },
      { sku_code: 'S099', qty_pieces: 15, qty_unit: 'pcs', packed: true },
      { sku_code: 'S004', qty_pieces: 3, qty_unit: 'sack' },
    ],
  });
  assert.deepEqual(
    o.lines.map((l) => [l.sku_code, l.qty_pieces, l.qty_unit, l.packed, l.note]),
    [
      ['S099', 5, 'box', true, '+15 pcs'],
      ['S099', 15, 'pcs', true, ''],
      ['S004', 3, 'pcs', false, ''],
    ]
  );
});

test('packing progress: ready when every item is ticked, dispatch needs all ticks', () => {
  const lines = (a, b) => [
    { sku_code: 'S001', qty_pieces: 1, packed: a },
    { sku_code: 'S002', qty_pieces: 1, packed: b },
  ];
  assert.deepEqual(orders.packProgress({ lines: lines(true, false) }), {
    total: 2,
    packed: 1,
    state: 'topack',
  });
  assert.equal(orders.packProgress({ lines: lines(true, true) }).state, 'ready');
  assert.equal(
    orders.packProgress({ lines: lines(true, true), stage: 'dispatched' }).state,
    'dispatched'
  );
  const base = { order_date: '2026-12-09', customer: 'A', stage: 'dispatched' };
  assert.throws(() => orders.validateOrder({ ...base, lines: lines(true, false) }), /packed/);
  assert.equal(orders.validateOrder({ ...base, lines: lines(true, true) }).stage, 'dispatched');
});

test('packing sheet leaves out ticked items and counts boxes with unknown size as written', () => {
  const o = {
    lines: [
      { sku_code: 'S099', qty_pieces: 5, qty_unit: 'box', packed: false },
      { sku_code: 'S001', qty_pieces: 2, qty_unit: 'pcs', packed: true },
      { sku_code: 'S150', qty_pieces: 2, qty_unit: 'box', packed: false },
    ],
  };
  const rows = orders.packingRows([o], { S150: 48 }, true);
  assert.deepEqual(rows.map((r) => r.sku.code).sort(), ['S099', 'S150']);
  const saffron = rows.find((r) => r.sku.code === 'S099');
  assert.equal(saffron.ordered, '5 box');
  assert.equal(saffron.rawBoxes, 5);
  const nut = rows.find((r) => r.sku.code === 'S150');
  assert.equal(nut.pieces, 96);
  assert.equal(orders.packingRows([o], {}, false).length, 3);
});

test('Tally csv converts boxes with a known size and flags the rest', () => {
  const csv = orders.tallyCsv(
    [
      {
        order_date: '2026-12-09',
        customer: 'A',
        lines: [
          { sku_code: 'S150', qty_pieces: 2, qty_unit: 'box' },
          { sku_code: 'S099', qty_pieces: 5, qty_unit: 'box', note: '+15 pcs' },
        ],
      },
    ],
    { S150: 48 }
  );
  const rows = csv.trim().split('\r\n');
  assert.match(rows[1], /,96,Nos,/);
  assert.match(rows[2], /,5,Box,"Ordered in box, box size not set \| \+15 pcs"$/);
});

test('slip shows pieces per box and total pieces for box lines, and dashes when unknown', () => {
  const { rows, totalPieces, totalKg } = orders.slipRows(
    [
      { sku_code: 'S150', qty_pieces: 2, qty_unit: 'box' },
      { sku_code: 'S099', qty_pieces: 1, qty_unit: 'box' },
      { sku_code: 'S007', qty_pieces: 5, qty_unit: 'pcs' },
    ],
    { S150: 48 }
  );
  assert.deepEqual(
    rows.map((r) => [r.per_box, r.pieces, r.total_kg]),
    [
      [48, 96, 17.28],
      [null, null, null],
      [null, 5, 3.75],
    ]
  );
  assert.match(rows[0].name_hi, /[ऀ-ॿ]/);
  assert.equal(totalPieces, 101);
  assert.equal(totalKg, 21.03);
});
