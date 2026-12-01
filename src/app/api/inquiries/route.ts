import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { validateInquiry } from '@/lib/inquiries';

export async function POST(req: Request) {
  let inquiry;
  try {
    if (Number(req.headers.get('content-length')) > 16000) throw new Error('Inquiry is too large.');
    const text = await req.text();
    if (text.length > 16000) throw new Error('Inquiry is too large.');
    inquiry = validateInquiry(JSON.parse(text));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
  const db = getSupabaseAdmin();
  if (!db)
    return NextResponse.json(
      { error: 'Inquiry submission is unavailable. Please use the listed contact methods.' },
      { status: 503 }
    );
  const { error } = await db.from('cfp_inquiries').insert(inquiry);
  if (error)
    return NextResponse.json(
      { error: 'Your inquiry was not saved. Please try again or contact us directly.' },
      { status: 503 }
    );
  return NextResponse.json({ saved: true }, { status: 201 });
}
