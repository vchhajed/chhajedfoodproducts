import { requireAdmin } from '@/lib/adminAuth';
import { hashPassword, verifyPassword } from '@/lib/adminPasswords';
import { getSupabaseAdmin } from '@/lib/supabase';
import { authProblem, json, readJson } from '@/lib/adminApi';
import { SKU_BY_CODE } from '@/lib/orders';
import { OrdersDbError, getSetting, setSetting } from '@/lib/ordersDb';

export const dynamic = 'force-dynamic';

const HASH_KEY = 'box_password_hash';

// Saves pieces per box. Always needs the box password; the first save sets it.
export async function POST(req: Request) {
  try {
    await requireAdmin(req, 'orders');
    const body = await readJson<{ password?: unknown; newPassword?: unknown; sizes?: unknown }>(
      req
    );
    const password = typeof body.password === 'string' ? body.password : '';
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    const stored = await getSetting(db, HASH_KEY);
    if (!stored) {
      if (password.length < 6)
        return json({ error: 'Choose a box password of at least 6 characters.' }, 400);
      await setSetting(db, HASH_KEY, await hashPassword(password));
    } else {
      if (!(await verifyPassword(password, stored))) {
        await new Promise((r) => setTimeout(r, 800));
        return json({ error: 'Wrong box password.' }, 403);
      }
      if (typeof body.newPassword === 'string' && body.newPassword) {
        if (body.newPassword.length < 6)
          return json({ error: 'The new password needs at least 6 characters.' }, 400);
        await setSetting(db, HASH_KEY, await hashPassword(body.newPassword));
      }
    }
    if (body.sizes === undefined) return json({ saved: true });
    if (!body.sizes || typeof body.sizes !== 'object' || Array.isArray(body.sizes))
      return json({ error: 'Invalid box sizes.' }, 400);
    const keep: { sku_code: string; pieces_per_box: number; updated_at: string }[] = [];
    const clear: string[] = [];
    for (const [code, raw] of Object.entries(body.sizes as Record<string, unknown>)) {
      if (!SKU_BY_CODE.has(code)) return json({ error: `Unknown item ${code}.` }, 400);
      const n = raw === '' || raw === null ? 0 : Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 10000)
        return json({ error: 'Pieces per box must be a whole number.' }, 400);
      if (n === 0) clear.push(code);
      else keep.push({ sku_code: code, pieces_per_box: n, updated_at: new Date().toISOString() });
    }
    if (keep.length) {
      const { error } = await db.from('cfp_box_sizes').upsert(keep);
      if (error) throw new OrdersDbError();
    }
    if (clear.length) {
      const { error } = await db.from('cfp_box_sizes').delete().in('sku_code', clear);
      if (error) throw new OrdersDbError();
    }
    return json({ saved: true });
  } catch (err) {
    if (err instanceof OrdersDbError) return json({ error: err.message }, err.status);
    return authProblem(err);
  }
}
