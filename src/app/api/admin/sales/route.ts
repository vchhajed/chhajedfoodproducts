import { guardAdminRoute, requireAdmin } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { authProblem, json } from '@/lib/adminApi';
import { validateSalesBundle } from '@/lib/salesData';

export const dynamic = 'force-dynamic';

// Replaces the dashboard figures. Admin-only; the file is private business data.
export async function POST(req: Request) {
  const denied = await guardAdminRoute(req, 'sales');
  if (denied) return denied;
  try {
    const me = await requireAdmin(req, 'sales');
    if (!(req.headers.get('content-type') || '').includes('application/json'))
      return json({ error: 'Send JSON.' }, 415);
    const text = await req.text();
    if (text.length > 5_000_000) return json({ error: 'The file is too large.' }, 413);
    const bundle = validateSalesBundle(JSON.parse(text));
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    const { error } = await db.from('cfp_sales_data').upsert({
      id: 1,
      data: bundle.data,
      period: bundle.period,
      updated_at: new Date().toISOString(),
      updated_by: me.email,
    });
    if (error) return json({ error: 'Could not save. Run migration 0010 in Supabase.' }, 503);
    return json({ saved: true, period: bundle.period });
  } catch (err) {
    if (err instanceof SyntaxError) return json({ error: 'That file is not valid JSON.' }, 400);
    if (err instanceof Error && !(err as { status?: number }).status)
      return json({ error: err.message }, 400);
    return authProblem(err);
  }
}
