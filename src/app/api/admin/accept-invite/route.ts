import {
  ADMIN_COOKIE,
  createSessionToken,
  isAdminAuthConfigured,
  sessionCookieOptions,
} from '@/lib/adminAuth';
import { acceptInvite, claimsFor, inviteInfo } from '@/lib/adminUsers';
import { json, problem, readJson } from '@/lib/adminApi';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Public on purpose: the one-time token in the link is the credential.
export async function GET(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get('token') || '';
    const info = await inviteInfo(token);
    if (!info) return json({ error: 'This invitation link is invalid or has expired.' }, 410);
    return json(info);
  } catch (err) {
    return problem(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isAdminAuthConfigured) return json({ error: 'Admin auth is not configured.' }, 500);
    const body = await readJson<{ token?: string; password?: string }>(req);
    const user = await acceptInvite(String(body.token ?? ''), String(body.password ?? ''));
    const res = NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    res.cookies.set(ADMIN_COOKIE, await createSessionToken(claimsFor(user)), sessionCookieOptions);
    return res;
  } catch (err) {
    return problem(err);
  }
}
