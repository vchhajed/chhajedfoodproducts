import { requireAdmin } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { authProblem, json } from '@/lib/adminApi';
import { isDate, tallyCsv } from '@/lib/orders';
import { OrdersDbError, loadBoxSizes, loadOrders } from '@/lib/ordersDb';

export const dynamic = 'force-dynamic';

// The day's orders as a CSV the Tally person can open and import.
export async function GET(req: Request) {
  try {
    await requireAdmin(req, 'orders');
    const date = new URL(req.url).searchParams.get('date') || '';
    if (!isDate(date)) return json({ error: 'Choose a valid date.' }, 400);
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    const orders = await loadOrders(db, date);
    if (!orders.length) return json({ error: 'There are no orders on this date.' }, 404);
    return new Response('﻿' + tallyCsv(orders, await loadBoxSizes(db)), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="orders-${date}-for-tally.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    if (err instanceof OrdersDbError) return json({ error: err.message }, err.status);
    return authProblem(err);
  }
}
