import { NextResponse } from 'next/server';
import { UsersError } from '@/lib/adminUsers';
import { siteOrigin } from '@/lib/productSeo';

const noStore = { 'Cache-Control': 'private, no-store' };

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: noStore });

export function problem(err: unknown) {
  if (err instanceof UsersError) return json({ error: err.message }, err.status);
  return json({ error: 'Something went wrong. Please try again.' }, 500);
}

/** Reads a JSON body; refuses other content types so cross-site form posts cannot reach it. */
export async function readJson<T>(req: Request): Promise<T> {
  if (!(req.headers.get('content-type') || '').includes('application/json'))
    throw new UsersError(415, 'Send JSON.');
  try {
    const text = await req.text();
    if (text.length > 20_000) throw new Error('large');
    return JSON.parse(text) as T;
  } catch {
    throw new UsersError(400, 'Invalid request.');
  }
}

export const inviteLink = (req: Request, token: string) =>
  `${siteOrigin() || new URL(req.url).origin}/admin/accept-invite?token=${encodeURIComponent(token)}`;

/** Like problem(), but passes through sign-in / permission errors from requireAdmin. */
export function authProblem(err: unknown) {
  const status = (err as { status?: number })?.status;
  if (err instanceof Error && (status === 401 || status === 403))
    return json({ error: err.message }, status);
  return problem(err);
}
