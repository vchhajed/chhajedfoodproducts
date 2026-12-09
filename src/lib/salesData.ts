import { getSupabaseAdmin } from '@/lib/supabase';
import type { SalesData } from '@/app/admin/sales/components/SalesDashboard';

const KEYS: (keyof SalesData)[] = [
  'monthly',
  'daily',
  'sku',
  'categoryMonth',
  'plan',
  'planProducts',
  'customers',
  'weekday',
];

/** Checks an uploaded bundle has every table the dashboard draws, with the right shape. */
export function validateSalesBundle(value: unknown): { period: string; data: SalesData } {
  const v = value as { period?: unknown; data?: Record<string, unknown> } | null;
  if (!v || typeof v !== 'object' || !v.data || typeof v.data !== 'object')
    throw new Error('This is not a sales dashboard data file.');
  for (const k of KEYS) {
    const rows = v.data[k];
    if (!Array.isArray(rows) || !rows.length || rows.some((r) => !r || typeof r !== 'object'))
      throw new Error(`The file is missing "${k}".`);
  }
  const need: Record<string, string[]> = {
    monthly: ['month', 'taxable_sales', 'kg', 'invoices', 'working_days'],
    daily: ['date', 'weekday', 'total_kg', 'avg7'],
    sku: ['sku', 'category', 'kg', 'sales', 'share', 'abc'],
    categoryMonth: ['category', 'month', 'kg'],
    plan: ['category', 'planned_kg', 'forecast_kg'],
    planProducts: ['product', 'category', 'planned_kg'],
    customers: ['customer', 'sales', 'kg'],
    weekday: ['weekday', 'avg_kg'],
  };
  for (const k of KEYS)
    for (const f of need[k])
      if (!(f in (v.data[k] as Record<string, unknown>[])[0]))
        throw new Error(`"${k}" is missing the column "${f}".`);
  const data = {} as Record<string, unknown>;
  for (const k of KEYS) data[k] = v.data[k];
  return {
    period: typeof v.period === 'string' ? v.period.slice(0, 80) : '',
    data: data as unknown as SalesData,
  };
}

export type SalesLoad =
  | { state: 'ok'; data: SalesData; period: string; updatedAt: string }
  | { state: 'empty' }
  | { state: 'unavailable'; reason: string };

export async function loadSales(): Promise<SalesLoad> {
  const db = getSupabaseAdmin();
  if (!db) return { state: 'unavailable', reason: 'The database is not configured.' };
  const { data, error } = await db
    .from('cfp_sales_data')
    .select('data, period, updated_at')
    .eq('id', 1)
    .maybeSingle();
  if (error)
    return {
      state: 'unavailable',
      reason: 'The sales table is missing. Run migration 0010 in Supabase.',
    };
  if (!data) return { state: 'empty' };
  return {
    state: 'ok',
    data: data.data as SalesData,
    period: data.period,
    updatedAt: data.updated_at,
  };
}
