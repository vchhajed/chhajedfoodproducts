import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  checkCredentials,
  createSessionToken,
  isAdminAuthConfigured,
  isOwnerUsername,
  ownerClaims,
  sessionCookieOptions,
} from '@/lib/adminAuth';
import { UsersError, authenticateUser, claimsFor } from '@/lib/adminUsers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const WRONG = 'Incorrect email or password.';

export async function POST(req: Request) {
  if (!isAdminAuthConfigured) {
    return NextResponse.json(
      { error: 'Admin auth is not configured on the server.' },
      { status: 500 }
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const username = String(body.username || '').slice(0, 300);
  const password = String(body.password || '').slice(0, 300);
  let claims;

  if (isOwnerUsername(username)) {
    if (!checkCredentials(username.trim(), password))
      return NextResponse.json({ error: WRONG }, { status: 401 });
    claims = ownerClaims();
  } else {
    try {
      const user = await authenticateUser(username, password);
      if (!user) return NextResponse.json({ error: WRONG }, { status: 401 });
      claims = claimsFor(user);
    } catch (err) {
      if (err instanceof UsersError && err.status === 429)
        return NextResponse.json({ error: err.message }, { status: 429 });
      // Users table missing or database down: do not reveal which.
      return NextResponse.json({ error: WRONG }, { status: 401 });
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, await createSessionToken(claims), sessionCookieOptions);
  return res;
}
