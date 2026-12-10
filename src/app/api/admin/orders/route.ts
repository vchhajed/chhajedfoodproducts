import { requireAdmin } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { authProblem, json, readJson } from '@/lib/adminApi';
import { isDate, validateOrder } from '@/lib/orders';
import { OrdersDbError, loadOrders } from '@/lib/ordersDb';

export const dynamic = 'force-dynamic';

function fail(err: unknown) {
  if (err instanceof OrdersDbError) return json({ error: err.message }, err.status);
  if (err instanceof Error && !(err as { status?: number }).status)
    return json({ error: err.message }, 400);
  return authProblem(err);
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req, 'orders');
    const date = new URL(req.url).searchParams.get('date') || '';
    if (!isDate(date)) return json({ error: 'Choose a valid date.' }, 400);
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    return json({ orders: await loadOrders(db, date) });
  } catch (err) {
    return fail(err);
  }
}

// Creates an order, or replaces the customer, note, status and items of an existing one.
export async function POST(req: Request) {
  try {
    const me = await requireAdmin(req, 'orders');
    const order = validateOrder(await readJson<unknown>(req));
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    let id = order.id;
    if (id) {
      const { data, error } = await db
        .from('cfp_orders')
        .update({
          order_date: order.order_date,
          customer: order.customer,
          note: order.note,
          status: order.status,
          stage: order.stage,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('id');
      if (error) throw new OrdersDbError();
      if (!data.length) return json({ error: 'That order no longer exists.' }, 404);
      const { error: delError } = await db.from('cfp_order_lines').delete().eq('order_id', id);
      if (delError) throw new OrdersDbError();
    } else {
      const { data, error } = await db
        .from('cfp_orders')
        .insert({
          order_date: order.order_date,
          customer: order.customer,
          note: order.note,
          status: order.status,
          stage: order.stage,
          created_by: me.email,
        })
        .select('id')
        .single();
      if (error || !data) throw new OrdersDbError();
      id = data.id as string;
    }
    const { error: lineError } = await db.from('cfp_order_lines').insert(
      order.lines.map((l) => ({
        order_id: id,
        sku_code: l.sku_code,
        qty_pieces: l.qty_pieces,
        qty_unit: l.qty_unit ?? 'pcs',
        packed: !!l.packed,
        note: l.note ?? '',
      }))
    );
    if (lineError) {
      if (!order.id) await db.from('cfp_orders').delete().eq('id', id);
      throw new OrdersDbError('Could not save the items. Nothing was changed.', 500);
    }
    return json({ saved: true, id });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin(req, 'orders');
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Invalid order.' }, 400);
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    const { error } = await db.from('cfp_orders').delete().eq('id', id);
    if (error) throw new OrdersDbError();
    return json({ deleted: true });
  } catch (err) {
    return fail(err);
  }
}
