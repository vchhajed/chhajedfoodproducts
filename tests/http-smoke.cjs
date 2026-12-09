// Run after `npm run build`. Uses test-only credentials and disables live Supabase.
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');

async function main() {
  const base = 'http://127.0.0.1:4030';
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '4030'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '', ADMIN_USERNAME: 'smoke-test-admin', ADMIN_PASSWORD: 'local-test-only',
      ADMIN_SESSION_SECRET: 'local-test-only-session-secret-32-chars', SITE_URL: 'https://example.test', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => { log = (log + chunk).slice(-8000); });
  child.stderr.on('data', (chunk) => { log = (log + chunk).slice(-8000); });
  const get = (route, options = {}) => fetch(base + route, { redirect: 'manual', ...options });
  try {
    for (let i = 0; i < 60; i++) {
      try { if ((await get('/robots.txt')).ok) break; } catch {}
      if (i === 59) throw new Error('Test server did not start: ' + log);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const product = await get('/products/1-divya-kamal-vanilla-dip-750g');
    assert.equal(product.status, 200);
    const html = await product.text();
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
    const data = schemas.find((s) => s['@type'] === 'Product');
    assert.equal(data.offers.price, 295); assert.equal(data.offers.priceCurrency, 'INR');
    assert(html.includes('https://example.test/products/1-divya-kamal-vanilla-dip-750g'));
    assert(html.includes('<h1'));
    console.log('Product SSR, matching Offer and canonical: passed');
    const catalogue = await (await get('/product-catalog')).text();
    assert(/href="\/products\/(?:1|2)-divya-kamal-vanilla-dip-/.test(catalogue));
    console.log('Catalogue links present without browser JavaScript: passed');
    const sitemap = await (await get('/sitemap.xml')).text();
    assert(sitemap.includes('<loc>https://example.test/products/')); assert(!sitemap.includes('/admin'));
    console.log('Product sitemap with no private routes: passed');
    assert.equal((await get('/products/999999-not-found')).status, 404);
    const renamed = await get('/products/1-old-name');
    assert.equal(renamed.status, 308); assert(renamed.headers.get('location').endsWith('/products/1-divya-kamal-vanilla-dip-750g'));
    console.log('Missing and renamed product URLs: passed');
    for (const route of ['/api/admin/parties', '/api/admin/inquiries']) assert.equal((await get(route)).status, 401);
    console.log('Private APIs reject signed-out access: passed');
    const login = await get('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'smoke-test-admin', password: 'local-test-only' }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    for (const route of ['/admin/parties', '/admin/growth', '/admin/inquiries', '/admin/sales']) assert.equal((await get(route, { headers: { cookie } })).status, 200);
    assert.equal((await get('/admin/sales')).status, 307);
    const salesHtml = await (await get('/admin/sales', { headers: { cookie } })).text();
    assert(salesHtml.includes('Sales &amp; production'));
    console.log('New admin pages open with a valid test session: passed');
    assert.equal((await get('/api/admin/parties', { headers: { cookie } })).status, 503);
    const inquiry = await get('/api/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fullName: 'Example Buyer', email: 'buyer@example.test', phone: '9000000000', inquiryType: 'bulk', message: 'Please send pack details.' }) });
    assert.equal(inquiry.status, 503); assert.equal((await inquiry.json()).saved, undefined);
    console.log('Missing database cannot report an import/enquiry success: passed');
  } catch (error) { console.error(log); throw error; }
  finally { child.kill('SIGTERM'); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
