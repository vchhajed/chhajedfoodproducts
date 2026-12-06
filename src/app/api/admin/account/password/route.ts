import {
  ADMIN_COOKIE,
  createSessionToken,
  requireAdmin,
  sessionCookieOptions,
} from '@/lib/adminAuth';
import { UsersError, changePassword, claimsFor } from '@/lib/adminUsers';
import { authProblem, readJson } from '@/lib/adminApi';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const me = await requireAdmin(req);
    if (me.uid === 'owner')
      throw new UsersError(400, 'The owner password is set in the server settings, not here.');
    const body = await readJson<{ current?: string; next?: string }>(req);
    const user = await changePassword(me.uid, String(body.current ?? ''), String(body.next ?? ''));
    // Changing the password signs out other devices; keep this one signed in.
    const res = NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    res.cookies.set(ADMIN_COOKIE, await createSessionToken(claimsFor(user)), sessionCookieOptions);
    return res;
  } catch (err) {
    return authProblem(err);
  }
}
