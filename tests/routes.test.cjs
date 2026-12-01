const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(relative, stubs = {}) {
  const file = path.resolve(__dirname, '../', relative);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const m = new Module(file, module);
  m.filename = file;
  m.paths = module.paths;
  const original = m.require.bind(m);
  m.require = (name) => (name in stubs ? stubs[name] : original(name));
  m._compile(output, file);
  return m.exports;
}
const parties = load('src/lib/parties.ts'),
  inquiries = load('src/lib/inquiries.ts');
const party = { id: 'PTY-TEST', name: 'Example buyer', salesGroup: 'LOCAL', registerEntries: 5 };
const request = (body) =>
  new Request('https://example.test/api/admin/parties', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
const okAuth = { guardAdminRoute: async () => null };
function partyRoute(db, auth = okAuth) {
  return load('src/app/api/admin/parties/route.ts', {
    '@/lib/adminAuth': auth,
    '@/lib/supabase': { getSupabaseAdmin: () => db },
    '@/lib/parties': parties,
  });
}

test('private party endpoints reject signed-out requests before accessing data', async () => {
  let accesses = 0;
  const route = load('src/app/api/admin/parties/route.ts', {
    '@/lib/adminAuth': {
      guardAdminRoute: async () => new Response('Not signed in', { status: 401 }),
    },
    '@/lib/supabase': {
      getSupabaseAdmin: () => {
        accesses++;
        return null;
      },
    },
    '@/lib/parties': parties,
  });
  assert.equal(
    (await route.GET(new Request('https://example.test/api/admin/parties'))).status,
    401
  );
  assert.equal((await route.POST(request({ parties: [party] }))).status, 401);
  assert.equal(accesses, 0);
});

test('invalid or duplicate batch is rejected without a database write', async () => {
  let writes = 0;
  const route = partyRoute({
    from: () => ({
      upsert: async () => {
        writes++;
        return { error: null };
      },
    }),
  });
  for (const batch of [
    [],
    [party, party],
    [{ ...party, registerEntries: -1 }],
    [{ ...party, latitude: 18.5 }],
  ])
    assert.equal((await route.POST(request({ parties: batch }))).status, 400);
  assert.equal(writes, 0);
});

test('validated import writes one atomic batch and preserves LOCAL and unknown location', async () => {
  let calls = 0;
  const route = partyRoute({
    from: (table) => {
      assert.equal(table, 'cfp_parties');
      return {
        upsert: async (rows, options) => {
          calls++;
          assert.equal(rows[0].sales_group, 'LOCAL');
          assert.equal(rows[0].state, '');
          assert.equal(rows[0].latitude, null);
          assert.equal(options.onConflict, 'id');
          return { error: null };
        },
      };
    },
  });
  const response = await route.POST(request({ parties: [party] }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { imported: 1 });
  assert.equal(calls, 1);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
});

test('database import failure does not report imported records', async () => {
  const route = partyRoute({
    from: () => ({ upsert: async () => ({ error: { code: 'missing_table' } }) }),
  });
  const response = await route.POST(request({ parties: [party] }));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).imported, undefined);
});

test('private party listing pages past the default 1000-row database cap', async () => {
  const row = parties.partyToRow(parties.validateParty(party));
  let calls = 0;
  const route = partyRoute({
    from: () => ({
      select: () => ({
        order: () => ({
          range: async (start) => {
            calls++;
            return {
              error: null,
              data: Array.from({ length: start === 0 ? 1000 : 1 }, (_, i) => ({
                ...row,
                id: `TEST-${start + i}`,
              })),
            };
          },
        }),
      }),
    }),
  });
  const response = await route.GET(new Request('https://example.test/api/admin/parties'));
  assert.equal((await response.json()).parties.length, 1001);
  assert.equal(calls, 2);
});

test('enquiry success requires a saved database record', async () => {
  const valid = {
    fullName: 'Example Buyer',
    email: 'buyer@example.test',
    phone: '9000000000',
    inquiryType: 'bulk',
    message: 'Please send pack details.',
    product: 'Example syrup',
  };
  for (const fail of [false, true]) {
    let writes = 0;
    const route = load('src/app/api/inquiries/route.ts', {
      '@/lib/inquiries': inquiries,
      '@/lib/supabase': {
        getSupabaseAdmin: () => ({
          from: () => ({
            insert: async (record) => {
              writes++;
              assert.equal(record.product, valid.product);
              return { error: fail ? {} : null };
            },
          }),
        }),
      },
    });
    const response = await route.POST(request(valid));
    assert.equal(response.status, fail ? 503 : 201);
    assert.equal((await response.json()).saved, fail ? undefined : true);
    assert.equal(writes, 1);
  }
});

test('private enquiries require authentication', async () => {
  const route = load('src/app/api/admin/inquiries/route.ts', {
    '@/lib/adminAuth': { guardAdminRoute: async () => new Response('No session', { status: 401 }) },
    '@/lib/supabase': {
      getSupabaseAdmin: () => {
        throw new Error('Must not access database');
      },
    },
  });
  assert.equal(
    (await route.GET(new Request('https://example.test/api/admin/inquiries'))).status,
    401
  );
});
