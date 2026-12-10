import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrderInput, QtyUnit, Stage } from '@/lib/orders';

export type StoredOrder = OrderInput & { id: string; created_by: string; updated_at: string };

const MISSING =
  'The orders tables are missing or out of date. Run migrations 0010 and 0012 in Supabase.';
export class OrdersDbError extends Error {
  status: number;
  constructor(message = MISSING, status = 503) {
    super(message);
    this.status = status;
  }
}

export async function loadOrders(db: SupabaseClient, date: string): Promise<StoredOrder[]> {
  const { data: orders, error } = await db
    .from('cfp_orders')
    .select('id, order_date, customer, note, status, stage, created_by, updated_at')
    .eq('order_date', date)
    .order('created_at', { ascending: true });
  if (error) throw new OrdersDbError();
  if (!orders.length) return [];
  const { data: lines, error: lineError } = await db
    .from('cfp_order_lines')
    .select('order_id, sku_code, qty_pieces, qty_unit, packed, note')
    .in(
      'order_id',
      orders.map((o) => o.id)
    )
    .order('id', { ascending: true });
  if (lineError) throw new OrdersDbError();
  return orders.map((o) => ({
    ...o,
    status: o.status === 'final' ? 'final' : 'draft',
    stage: (o.stage === 'dispatched' ? 'dispatched' : 'open') as Stage,
    lines: lines
      .filter((l) => l.order_id === o.id)
      .map((l) => ({
        sku_code: l.sku_code as string,
        qty_pieces: l.qty_pieces as number,
        qty_unit: (l.qty_unit ?? 'pcs') as QtyUnit,
        packed: !!l.packed,
        note: (l.note ?? '') as string,
      })),
  }));
}

export async function loadBoxSizes(db: SupabaseClient): Promise<Record<string, number>> {
  const { data, error } = await db.from('cfp_box_sizes').select('sku_code, pieces_per_box');
  if (error) throw new OrdersDbError();
  const out: Record<string, number> = {};
  for (const r of data) out[r.sku_code] = r.pieces_per_box;
  return out;
}

export async function getSetting(db: SupabaseClient, key: string): Promise<string> {
  const { data, error } = await db
    .from('cfp_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new OrdersDbError();
  return data?.value ?? '';
}

export async function setSetting(db: SupabaseClient, key: string, value: string) {
  const { error } = await db
    .from('cfp_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new OrdersDbError();
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 320;
