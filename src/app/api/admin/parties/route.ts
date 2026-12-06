import { NextResponse } from 'next/server';
import { guardAdminRoute } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { partyToRow, rowToParty, validateParty } from '@/lib/parties';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(req: Request) {
  const denied = await guardAdminRoute(req, 'parties');
  if (denied) return denied;
  const db = getSupabaseAdmin();
  if (!db)
    return NextResponse.json(
      { error: 'Server database is not configured.' },
      { status: 503, headers }
    );
  // Explicitly page beyond Supabase's default 1000-row cap.
  const parties = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db
      .from('cfp_parties')
      .select('*')
      .order('id')
      .range(start, start + 999);
    if (error)
      return NextResponse.json(
        { error: 'Unable to load parties. Check database setup and migration 0002.' },
        { status: 503, headers }
      );
    parties.push(...data.map(rowToParty));
    if (data.length < 1000) break;
  }
  return NextResponse.json({ parties }, { headers });
}

export async function POST(req: Request) {
  const denied = await guardAdminRoute(req, 'parties');
  if (denied) return denied;
  let parties;
  try {
    if (Number(req.headers.get('content-length')) > 1_500_000)
      throw new Error('Import must be under 1.5 MB.');
    const text = await req.text();
    if (text.length > 1_500_000) throw new Error('Import must be under 1.5 MB.');
    const body = JSON.parse(text);
    if (!Array.isArray(body.parties) || !body.parties.length || body.parties.length > 2500)
      throw new Error('Supply between 1 and 2500 parties.');
    parties = body.parties.map(validateParty);
    if (new Set(parties.map((p: { id: string }) => p.id)).size !== parties.length)
      throw new Error('Duplicate party IDs.');
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400, headers });
  }
  const db = getSupabaseAdmin();
  if (!db)
    return NextResponse.json(
      { error: 'Server database is not configured.' },
      { status: 503, headers }
    );
  // One statement, so validation/import cannot leave a partially imported batch.
  const { error } = await db
    .from('cfp_parties')
    .upsert(parties.map(partyToRow), { onConflict: 'id' });
  if (error)
    return NextResponse.json(
      { error: 'Import failed. Check database setup and migration 0002. No success was recorded.' },
      { status: 503, headers }
    );
  return NextResponse.json({ imported: parties.length }, { headers });
}
