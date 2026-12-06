const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(name) {
  const filename = path.resolve(__dirname, '../src/lib/', name + '.ts');
  const source = fs.readFileSync(filename, 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const m = new Module(filename, module);
  m.filename = filename;
  m.paths = module.paths;
  m._compile(js, filename);
  return m.exports;
}
const seo = load('productSeo'),
  content = load('productContent'),
  parties = load('parties'),
  inquiries = load('inquiries');
const product = {
  id: 7,
  name: 'Cocoa & Vanilla',
  brand: 'Test Brand',
  weight: '5kg',
  category: 'Dips',
  description: 'Verified description',
  image: '/products/test.jpeg',
  sellingPrice: 250,
  inStock: false,
  content: {},
};

test('product URLs distinguish packs and retain identity through renamed slugs', () => {
  assert.equal(seo.productPath(product), '/products/7-test-brand-cocoa-vanilla-5kg');
  assert.notEqual(seo.productPath(product), seo.productPath({ ...product, id: 8, weight: '750g' }));
  assert.equal(seo.productIdFromSlug('7-old-name'), 7);
  for (const invalid of ['0-name', '-1-name', '1x', '99999999999999999999-name'])
    assert.equal(seo.productIdFromSlug(invalid), null);
});

test('metadata/Offer match actual price and availability, without fabricated ratings', () => {
  process.env.SITE_URL = 'https://example.test';
  const data = seo.productSchema(product);
  assert.equal(data.offers.price, 250);
  assert.equal(data.offers.priceCurrency, 'INR');
  assert.equal(data.offers.availability, 'https://schema.org/OutOfStock');
  assert.equal(data.url, 'https://example.test' + seo.productPath(product));
  assert.equal(data.aggregateRating, undefined);
  assert.equal(seo.productSchema({ ...product, sellingPrice: 0 }).offers, undefined);
  assert.equal(
    seo.productDescription({ ...product, content: { seoDescription: 'Edited snippet' } }),
    'Edited snippet'
  );
});

test('no invented production origin and JSON-LD cannot close its script tag', () => {
  delete process.env.SITE_URL;
  assert.equal(seo.absoluteUrl('/products/7'), undefined);
  process.env.SITE_URL = 'javascript:alert(1)';
  assert.equal(seo.siteOrigin(), undefined);
  process.env.SITE_URL = 'https://user:password@example.test';
  assert.equal(seo.siteOrigin(), undefined);
  const raw = { description: '</script><script>alert(1)</script>' };
  assert(!seo.safeJsonLd(raw).includes('<'));
  assert.deepEqual(JSON.parse(seo.safeJsonLd(raw)), raw);
});

test('editorial fields reject malformed facts and incomplete or excessive FAQs', () => {
  assert.deepEqual(
    content.parseProductContent({
      ingredients: ' Cocoa ',
      faqs: [{ question: 'Storage?', answer: 'Read label.' }],
    }),
    { ingredients: 'Cocoa', faqs: [{ question: 'Storage?', answer: 'Read label.' }] }
  );
  for (const bad of [
    null,
    [],
    { seoTitle: 17 },
    { faqs: [{ question: '', answer: 'x' }] },
    { faqs: Array(11).fill({ question: 'q', answer: 'a' }) },
  ])
    assert.throws(() => content.parseProductContent(bad));
});

test('CSV supports the reconciled aliases export and quoted multiline cells', () => {
  const csv =
    '\uFEFFOriginal register label,Party ID,Register entries,Effective owner,Ownership status,SALES PERSON (Debtors),State,Latitude,Longitude\r\n"Example, Buyer",PTY-0001,5,Unassigned,"Needs\nconfirmation",LOCAL,Maharashtra,18.5,73.8';
  const rows = parties.partiesFromCsv(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].salesGroup, 'LOCAL');
  assert.equal(rows[0].name, 'Example, Buyer');
  assert.equal(rows[0].ownerStatus, 'Needs\nconfirmation');
  assert.equal(rows[0].registerEntries, 5);
  assert.equal(rows[0].latitude, 18.5);
});

test('party imports do not guess ownership, state or coordinates', () => {
  const csv =
    'id,name,salesgroup\nA,Buyer A,Dhiraj Jain Debtors\nB,Buyer B,Dhiraj Kagrecha\nC,Buyer C,LOCAL';
  const rows = parties.partiesFromCsv(csv);
  assert.equal(new Set(rows.map((r) => r.salesGroup)).size, 3);
  for (const row of rows) {
    assert.equal(row.owner, 'Unassigned');
    assert.equal(row.state, '');
    assert.equal(row.latitude, null);
    assert.deepEqual(parties.rowToParty(parties.partyToRow(row)), row);
  }
});

test('import rejects duplicate IDs, invalid coordinates/counts and broken CSV', () => {
  assert.throws(
    () => parties.partiesFromCsv('id,name,salesgroup\nA,One,LOCAL\nA,Two,LOCAL'),
    /Duplicate/
  );
  assert.throws(
    () => parties.partiesFromCsv('id,name,salesgroup,latitude\nA,One,LOCAL,18'),
    /both/
  );
  assert.throws(
    () => parties.partiesFromCsv('id,name,salesgroup,registerentries\nA,One,LOCAL,-2'),
    /non-negative/
  );
  assert.throws(() => parties.parseCsv('"unclosed'), /unclosed/);
});

test('inquiries validate fields and preserve product context', () => {
  const valid = {
    fullName: 'Example Buyer',
    email: 'buyer@example.test',
    phone: '9000000000',
    inquiryType: 'bulk',
    message: 'Please send pack details.',
    product: 'Example syrup',
    company: 'Example Ltd',
  };
  assert.equal(inquiries.validateInquiry(valid).product, 'Example syrup');
  for (const invalid of [
    { ...valid, email: 'bad' },
    { ...valid, message: 'short' },
    { ...valid, inquiryType: 'invalid' },
    null,
  ])
    assert.throws(() => inquiries.validateInquiry(invalid));
});

test('debtors columns import, normalise GSTIN, and default to empty', () => {
  const csv =
    'Party ID,Name,Sales Group,GSTIN,Debtors Sales Person,Buyer Address,In Debtors\n' +
    'A,Buyer A,LOCAL, 27aagpt6641j1z8 ,Dhiraj Jain Debtors,"Ground Floor, Pune 411017",Yes\n' +
    'B,Buyer B,LOCAL,,,,No\nC,Buyer C,LOCAL,,,,';
  const [a, b, c] = parties.partiesFromCsv(csv);
  assert.equal(a.gstin, '27AAGPT6641J1Z8');
  assert.equal(a.debtorSalesPerson, 'Dhiraj Jain Debtors');
  assert.equal(a.buyerAddress, 'Ground Floor, Pune 411017');
  assert.equal(a.inDebtors, true);
  assert.equal(b.inDebtors, false);
  assert.equal(c.gstin, '');
  assert.equal(parties.partyToRow(a).gstin, '27AAGPT6641J1Z8');
  assert.equal(parties.partyToRow(a).in_debtors, true);
  assert.equal(parties.rowToParty({ ...parties.partyToRow(b), gstin: undefined }).gstin, '');
  assert.throws(
    () => parties.partiesFromCsv('id,name,salesgroup,gstin\nA,One,LOCAL,NOT-A-GSTIN'),
    /GSTIN/
  );
});
