const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

process.env.ADMIN_SESSION_SECRET = 'test-secret-test-secret-test-secret';
process.env.ADMIN_USERNAME = 'owner@example.test';
process.env.ADMIN_PASSWORD = 'owner-password-123';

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

const session = load('src/lib/adminSession.ts');
const passwords = load('src/lib/adminPasswords.ts');

// ---- in-memory stand-in for the Supabase client -------------------------------------------
function fakeDb() {
  const rows = [];
  let n = 0;
  const q = (filters = [], op = 'select', values) => ({
    select: () => q(filters, op, values),
    eq: (k, v) => q([...filters, [k, v]], op, values),
    insert: (v) => q(filters, 'insert', v),
    update: (v) => q(filters, 'update', v),
    delete: () => q(filters, 'delete', values),
    order: () => q(filters, op, values),
    _run() {
      const hit = rows.filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') {
        const row = {
          id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
          name: '', password_hash: null, is_admin: false, sections: [], status: 'invited',
          invite_token_hash: null, invite_expires_at: null, session_version: 1,
          failed_attempts: 0, locked_until: null, last_login_at: null, created_by: '',
          created_at: new Date().toISOString(), ...values,
        };
        rows.push(row);
        return { data: row, error: null };
      }
      if (op === 'update') { hit.forEach((r) => Object.assign(r, values)); return { data: hit[0] ?? null, error: null }; }
      if (op === 'delete') { hit.forEach((r) => rows.splice(rows.indexOf(r), 1)); return { data: null, error: null }; }
      return { data: hit, error: null };
    },
    maybeSingle: () => { const r = q(filters, op, values)._run(); return Promise.resolve({ data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: null }); },
    single: () => { const r = q(filters, op, values)._run(); return Promise.resolve({ data: Array.isArray(r.data) ? r.data[0] : r.data, error: null }); },
    then: (res) => res(q(filters, op, values)._run()),
  });
  return { rows, client: { from: () => q() } };
}
function usersModule(db) {
  return load('src/lib/adminUsers.ts', {
    '@/lib/supabase': { getSupabaseAdmin: () => db.client },
    '@/lib/adminSession': session,
    '@/lib/adminPasswords': passwords,
  });
}

// ---- permissions ---------------------------------------------------------------------------
test('admins reach everything; others only their sections; users page is admin-only', () => {
  const admin = { admin: true, sections: [] };
  const editor = { admin: false, sections: ['products', 'parties'] };
  assert.ok(session.canAccess(admin, 'users') && session.canAccess(admin, 'inquiries'));
  assert.ok(session.canAccess(editor, 'parties'));
  assert.ok(!session.canAccess(editor, 'inquiries'));
  assert.ok(!session.canAccess(editor, 'users'));
  assert.ok(session.canAccess(admin, 'sales'));
  assert.ok(!session.canAccess({ admin: false, sections: ['products', 'parties', 'inquiries', 'growth'] }, 'sales'));
  assert.equal(session.areaForPath('/admin/sales'), 'sales');
  assert.equal(session.areaForPath('/admin'), 'products');
  assert.equal(session.areaForPath('/admin/parties/'), 'parties');
  assert.equal(session.areaForPath('/admin/users'), 'users');
  assert.equal(session.areaForPath('/admin/account'), null);
  assert.equal(session.homeFor({ admin: false, sections: ['growth'] }), '/admin/growth');
  assert.equal(session.homeFor({ admin: false, sections: [] }), '/admin/account');
  assert.deepEqual(session.cleanSections(['parties', 'bogus', 'products', 'users']), ['products', 'parties']);
});

test('session token round-trips and rejects tampering', async () => {
  const claims = { uid: 'u1', email: 'a@b.co', name: 'A', admin: false, sections: ['parties'], sv: 3 };
  const token = await session.createSessionToken(claims);
  assert.deepEqual(await session.verifySessionToken(token), claims);
  assert.equal(await session.verifySessionToken(token.slice(0, -2) + 'xx'), null);
  assert.equal(await session.verifySessionToken(''), null);
});

// ---- passwords -----------------------------------------------------------------------------
test('passwords are hashed with scrypt, verified, and policed', async () => {
  const hash = await passwords.hashPassword('correct horse battery');
  assert.match(hash, /^scrypt\$/);
  assert.ok(!hash.includes('correct horse'));
  assert.ok(await passwords.verifyPassword('correct horse battery', hash));
  assert.ok(!(await passwords.verifyPassword('wrong password!!', hash)));
  assert.ok(!(await passwords.verifyPassword('x', null)));
  assert.ok(passwords.passwordProblem('short'));
  assert.ok(passwords.passwordProblem('aaaaaaaaaaaa'));
  assert.ok(passwords.passwordProblem('Me@Example.com', 'me@example.com'));
  assert.equal(passwords.passwordProblem('a long enough phrase'), null);
});

// ---- user lifecycle ------------------------------------------------------------------------
test('invite -> accept -> sign in; wrong passwords lock the account; disabled users cannot sign in', async () => {
  const db = fakeDb();
  const users = usersModule(db);
  const { user, token } = await users.createUser({
    email: '  Sales@Example.COM ', name: 'Sales', isAdmin: false, sections: ['parties'], createdBy: 'owner',
  });
  assert.equal(user.email, 'sales@example.com');
  assert.ok(!JSON.stringify(users.toPublic(user)).match(/hash|token/i));
  assert.equal(await users.authenticateUser('sales@example.com', 'anything at all'), null, 'cannot sign in before accepting');

  await assert.rejects(users.acceptInvite('not-the-token', 'a long enough phrase'), /invalid or has expired/);
  await assert.rejects(users.acceptInvite(token, 'short'), /at least 10/);
  const active = await users.acceptInvite(token, 'a long enough phrase');
  assert.equal(active.status, 'active');
  assert.equal(active.invite_token_hash, null);
  await assert.rejects(users.acceptInvite(token, 'a long enough phrase'), /invalid or has expired/, 'link works once');

  assert.ok(await users.authenticateUser('SALES@example.com', 'a long enough phrase'));
  for (let i = 0; i < 5; i++) assert.equal(await users.authenticateUser('sales@example.com', 'nope nope nope'), null);
  await assert.rejects(users.authenticateUser('sales@example.com', 'a long enough phrase'), /Too many failed/);

  db.rows[0].locked_until = null;
  await users.updateUser(active.id, { status: 'disabled' });
  assert.equal(await users.authenticateUser('sales@example.com', 'a long enough phrase'), null);
});

test('invites expire; duplicate emails and empty access are refused; reset signs people out', async () => {
  const db = fakeDb();
  const users = usersModule(db);
  await assert.rejects(users.createUser({ email: 'nope', name: '', isAdmin: false, sections: ['parties'], createdBy: '' }), /valid email/);
  await assert.rejects(users.createUser({ email: 'a@b.co', name: '', isAdmin: false, sections: [], createdBy: '' }), /at least one section/);
  const { user, token } = await users.createUser({ email: 'a@b.co', name: '', isAdmin: false, sections: ['growth'], createdBy: '' });
  await assert.rejects(users.createUser({ email: 'A@B.co', name: '', isAdmin: true, sections: [], createdBy: '' }), /already has an account/);
  db.rows[0].invite_expires_at = new Date(Date.now() - 1000).toISOString();
  assert.equal(await users.inviteInfo(token), null);
  const accepted = await (async () => { db.rows[0].invite_expires_at = new Date(Date.now() + 1e6).toISOString(); return users.acceptInvite(token, 'a long enough phrase'); })();
  const before = accepted.session_version;
  const reset = await users.issueInvite(accepted.id);
  assert.ok(reset.user.session_version > before);
  assert.equal(reset.user.password_hash, null);
  assert.equal(await users.authenticateUser('a@b.co', 'a long enough phrase'), null);
});

// ---- request guard -------------------------------------------------------------------------
test('guardAdminRoute: 401 signed out, 403 wrong section, rechecks the database each time', async () => {
  const db = fakeDb();
  const users = usersModule(db);
  const auth = load('src/lib/adminAuth.ts', {
    '@/lib/adminSession': session,
    '@/lib/adminUsers': users,
  });
  const reqWith = async (claims) => {
    const headers = claims ? { cookie: `cfp_admin=${await session.createSessionToken(claims)}` } : {};
    return new Request('https://example.test/api/admin/x', { headers });
  };
  assert.equal((await auth.guardAdminRoute(await reqWith(null), 'parties')).status, 401);
  assert.equal(await auth.guardAdminRoute(await reqWith(auth.ownerClaims()), 'users'), null);

  const { user, token } = await users.createUser({ email: 'e@x.co', name: 'E', isAdmin: false, sections: ['parties'], createdBy: '' });
  const live = await users.acceptInvite(token, 'a long enough phrase');
  const claims = users.claimsFor(live);
  assert.equal(await auth.guardAdminRoute(await reqWith(claims), 'parties'), null);
  assert.equal((await auth.guardAdminRoute(await reqWith(claims), 'inquiries')).status, 403);
  assert.equal((await auth.guardAdminRoute(await reqWith(claims), 'users')).status, 403);

  // Access forged inside an old token does not matter: the database decides.
  const forged = { ...claims, admin: true, sections: ['products', 'parties', 'inquiries', 'growth'] };
  assert.equal((await auth.guardAdminRoute(await reqWith(forged), 'users')).status, 403);

  await users.updateUser(user.id, { status: 'disabled' });
  assert.equal((await auth.guardAdminRoute(await reqWith(claims), 'parties')).status, 401, 'disabled takes effect at once');
});
