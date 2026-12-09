import { requireAdmin } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { authProblem, json, readJson } from '@/lib/adminApi';
import { OrdersDbError, getSetting, isEmail, loadBoxSizes, setSetting } from '@/lib/ordersDb';

export const dynamic = 'force-dynamic';

function fail(err: unknown) {
  if (err instanceof OrdersDbError) return json({ error: err.message }, err.status);
  return authProblem(err);
}

// Box sizes, whether a box password is set, and the saved Tally email address.
export async function GET(req: Request) {
  try {
    await requireAdmin(req, 'orders');
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    return json({
      boxSizes: await loadBoxSizes(db),
      hasPassword: Boolean(await getSetting(db, 'box_password_hash')),
      tallyEmail: await getSetting(db, 'tally_email'),
      emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.ORDERS_EMAIL_FROM),
    });
  } catch (err) {
    return fail(err);
  }
}

export async function PUT(req: Request) {
  try {
    await requireAdmin(req, 'orders');
    const body = await readJson<{ tallyEmail?: unknown }>(req);
    const email = typeof body.tallyEmail === 'string' ? body.tallyEmail.trim().toLowerCase() : '';
    if (email && !isEmail(email)) return json({ error: 'Enter a valid email address.' }, 400);
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    await setSetting(db, 'tally_email', email);
    return json({ saved: true });
  } catch (err) {
    return fail(err);
  }
}
