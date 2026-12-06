import { NextResponse } from 'next/server';
import { guardAdminRoute } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const denied = await guardAdminRoute(req, 'inquiries');
  if (denied) return denied;
  const db = getSupabaseAdmin();
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!db)
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503, headers });
  const raw = new URL(req.url).searchParams.get('page') || '0';
  const page = Number(raw);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000)
    return NextResponse.json({ error: 'Invalid page.' }, { status: 400, headers });
  const { data, error } = await db
    .from('cfp_inquiries')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(page * 50, page * 50 + 50);
  if (error)
    return NextResponse.json(
      { error: 'Could not load inquiries. Check migration 0002.' },
      { status: 503, headers }
    );
  return NextResponse.json(
    { inquiries: data.slice(0, 50), hasMore: data.length > 50 },
    { headers }
  );
}
