import {
  ADMIN_COOKIE,
  SECTIONS,
  canAccess,
  createSessionToken,
  isSessionConfigured,
  sessionCookieOptions,
  verifySessionToken,
  type Area,
  type SessionClaims,
} from '@/lib/adminSession';
import { claimsFor, findById } from '@/lib/adminUsers';

/**
 * Node-side admin auth. Two kinds of sign-in share one signed session cookie:
 *  - the owner, whose username/password come from env vars (always works, and is
 *    the only way in before the users table exists);
 *  - invited people stored in cfp_admin_users, who sign in with email + password.
 * For invited people the database is rechecked on every server request, so
 * disabling someone or changing their access takes effect immediately.
 */

export { ADMIN_COOKIE, createSessionToken, sessionCookieOptions, verifySessionToken };

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

export const isOwnerLoginConfigured = Boolean(
  ADMIN_USERNAME && ADMIN_PASSWORD && isSessionConfigured
);
/** Kept for existing callers: true when the session secret is set. */
export const isAdminAuthConfigured = isSessionConfigured;

/** Constant-time-ish string compare (avoids early-exit timing leaks). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function checkCredentials(username: string, password: string): boolean {
  if (!isOwnerLoginConfigured) return false;
  return safeEqual(username, ADMIN_USERNAME) && safeEqual(password, ADMIN_PASSWORD);
}

export const isOwnerUsername = (username: string) =>
  isOwnerLoginConfigured && safeEqual(username.trim(), ADMIN_USERNAME);

export const ownerClaims = (): SessionClaims => ({
  uid: 'owner',
  email: ADMIN_USERNAME,
  name: 'Owner',
  admin: true,
  sections: [...SECTIONS],
  sv: 0,
});

export class AdminAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/** Turns verified token claims into the person's *current* rights. */
export async function resolveClaims(claims: SessionClaims | null): Promise<SessionClaims | null> {
  if (!claims) return null;
  if (claims.uid === 'owner') return isOwnerLoginConfigured ? ownerClaims() : null;
  try {
    const user = await findById(claims.uid);
    if (!user || user.status !== 'active' || user.session_version !== claims.sv) return null;
    return claimsFor(user);
  } catch {
    return null; // database unavailable: fail closed
  }
}

/** The signed-in person for a server component (reads the cookie jar). */
export async function currentAdmin(cookieValue: string | undefined): Promise<SessionClaims | null> {
  return resolveClaims(await verifySessionToken(cookieValue));
}

/** Throws AdminAuthError unless the request is signed in and allowed in `area`. */
export async function requireAdmin(req: Request, area?: Area): Promise<SessionClaims> {
  if (!isSessionConfigured) {
    throw new AdminAuthError(
      500,
      'Admin auth is not configured. Set ADMIN_SESSION_SECRET (and ADMIN_USERNAME / ADMIN_PASSWORD for the owner login).'
    );
  }
  const claims = await resolveClaims(await verifySessionToken(readCookie(req, ADMIN_COOKIE)));
  if (!claims) throw new AdminAuthError(401, 'Not signed in.');
  if (area && !canAccess(claims, area))
    throw new AdminAuthError(403, 'You do not have access to this section.');
  return claims;
}

/** Returns an error Response, or null when authorised. */
export async function guardAdminRoute(req: Request, area?: Area): Promise<Response | null> {
  try {
    await requireAdmin(req, area);
    return null;
  } catch (err) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Authorization failed.';
    return Response.json({ error: message }, { status });
  }
}
