import { getSupabaseAdmin } from '@/lib/supabase';
import { cleanSections, type Section, type SessionClaims } from '@/lib/adminSession';
import {
  fakeVerify,
  hashPassword,
  newToken,
  passwordProblem,
  sha256,
  verifyPassword,
} from '@/lib/adminPasswords';

/** Node-only: admin user records in the private cfp_admin_users table. */

const TABLE = 'cfp_admin_users';
const INVITE_DAYS = 7;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export class UsersError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  is_admin: boolean;
  sections: string[];
  status: 'invited' | 'active' | 'disabled';
  invite_token_hash: string | null;
  invite_expires_at: string | null;
  session_version: number;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_by: string;
  created_at: string;
}

/** What the browser is allowed to see: never hashes or tokens. */
export interface PublicAdminUser {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  sections: Section[];
  status: AdminUserRow['status'];
  inviteExpiresAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export const toPublic = (u: AdminUserRow): PublicAdminUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  isAdmin: u.is_admin,
  sections: cleanSections(u.sections),
  status: u.status,
  inviteExpiresAt: u.status === 'invited' ? u.invite_expires_at : null,
  lastLoginAt: u.last_login_at,
  createdAt: u.created_at,
});

export const claimsFor = (u: AdminUserRow): SessionClaims => ({
  uid: u.id,
  email: u.email,
  name: u.name,
  admin: u.is_admin,
  sections: cleanSections(u.sections),
  sv: u.session_version,
});

function db() {
  const client = getSupabaseAdmin();
  if (!client) throw new UsersError(503, 'Server database is not configured.');
  return client;
}

function fail(error: { message?: string; code?: string } | null, what: string): never {
  const missing = error?.code === '42P01' || /cfp_admin_users/.test(error?.message || '');
  throw new UsersError(
    503,
    missing
      ? 'User accounts are not set up yet. Apply database migration 0005_admin_users.sql.'
      : `Could not ${what}.`
  );
}

export const normalizeEmail = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase();
export const isEmail = (value: string) =>
  value.length <= 254 && /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]{2,}$/.test(value);

export async function findByEmail(email: string): Promise<AdminUserRow | null> {
  const { data, error } = await db().from(TABLE).select('*').eq('email', email).maybeSingle();
  if (error) fail(error, 'look up the user');
  return data as AdminUserRow | null;
}

export async function findById(id: string): Promise<AdminUserRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from(TABLE).select('*').eq('id', id).maybeSingle();
  if (error) fail(error, 'look up the user');
  return data as AdminUserRow | null;
}

export async function listUsers(): Promise<AdminUserRow[]> {
  const { data, error } = await db().from(TABLE).select('*').order('created_at');
  if (error) fail(error, 'load users');
  return data as AdminUserRow[];
}

async function patch(id: string, values: Record<string, unknown>): Promise<AdminUserRow> {
  const { data, error } = await db().from(TABLE).update(values).eq('id', id).select('*').single();
  if (error) fail(error, 'save the user');
  return data as AdminUserRow;
}

const inviteWindow = () => new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString();

export async function createUser(input: {
  email: string;
  name: string;
  isAdmin: boolean;
  sections: Section[];
  createdBy: string;
}): Promise<{ user: AdminUserRow; token: string }> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) throw new UsersError(400, 'Enter a valid email address.');
  const name = input.name.trim().slice(0, 120);
  if (!input.isAdmin && !input.sections.length)
    throw new UsersError(400, 'Choose at least one section, or make the person an admin.');
  if (await findByEmail(email)) throw new UsersError(409, 'That email already has an account.');
  const token = newToken();
  const { data, error } = await db()
    .from(TABLE)
    .insert({
      email,
      name,
      is_admin: input.isAdmin,
      sections: input.isAdmin ? [] : input.sections,
      status: 'invited',
      invite_token_hash: sha256(token),
      invite_expires_at: inviteWindow(),
      created_by: input.createdBy,
    })
    .select('*')
    .single();
  if (error) fail(error, 'create the user');
  return { user: data as AdminUserRow, token };
}

/** New invite link: also how a password is reset. Signs the person out everywhere. */
export async function issueInvite(id: string): Promise<{ user: AdminUserRow; token: string }> {
  const existing = await findById(id);
  if (!existing) throw new UsersError(404, 'User not found.');
  const token = newToken();
  const user = await patch(id, {
    password_hash: null,
    status: existing.status === 'disabled' ? 'disabled' : 'invited',
    invite_token_hash: sha256(token),
    invite_expires_at: inviteWindow(),
    session_version: existing.session_version + 1,
    failed_attempts: 0,
    locked_until: null,
  });
  return { user, token };
}

async function byInviteToken(token: string): Promise<AdminUserRow | null> {
  if (!token || token.length > 200) return null;
  const { data, error } = await db()
    .from(TABLE)
    .select('*')
    .eq('invite_token_hash', sha256(token))
    .maybeSingle();
  if (error) fail(error, 'check the invitation');
  const user = data as AdminUserRow | null;
  if (!user || user.status === 'disabled') return null;
  if (!user.invite_expires_at || new Date(user.invite_expires_at).getTime() < Date.now())
    return null;
  return user;
}

export async function inviteInfo(token: string): Promise<{ email: string; name: string } | null> {
  const user = await byInviteToken(token);
  return user ? { email: user.email, name: user.name } : null;
}

export async function acceptInvite(token: string, password: string): Promise<AdminUserRow> {
  const user = await byInviteToken(token);
  if (!user) throw new UsersError(410, 'This invitation link is invalid or has expired.');
  const problem = passwordProblem(password, user.email);
  if (problem) throw new UsersError(400, problem);
  return patch(user.id, {
    password_hash: await hashPassword(password),
    status: 'active',
    invite_token_hash: null,
    invite_expires_at: null,
    session_version: user.session_version + 1,
    failed_attempts: 0,
    locked_until: null,
    last_login_at: new Date().toISOString(),
  });
}

export async function authenticateUser(
  email: string,
  password: string
): Promise<AdminUserRow | null> {
  const user = await findByEmail(normalizeEmail(email));
  if (!user || user.status !== 'active' || !user.password_hash) {
    await fakeVerify(password);
    return null;
  }
  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now())
    throw new UsersError(429, 'Too many failed attempts. Try again in a few minutes.');
  if (!(await verifyPassword(password, user.password_hash))) {
    const attempts = user.failed_attempts + 1;
    await patch(user.id, {
      failed_attempts: attempts >= MAX_ATTEMPTS ? 0 : attempts,
      locked_until:
        attempts >= MAX_ATTEMPTS
          ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
          : null,
    });
    return null;
  }
  return patch(user.id, {
    failed_attempts: 0,
    locked_until: null,
    last_login_at: new Date().toISOString(),
  });
}

export async function updateUser(
  id: string,
  change: { name?: string; isAdmin?: boolean; sections?: Section[]; status?: 'active' | 'disabled' }
): Promise<AdminUserRow> {
  const user = await findById(id);
  if (!user) throw new UsersError(404, 'User not found.');
  const values: Record<string, unknown> = {};
  if (change.name !== undefined) values.name = change.name.trim().slice(0, 120);
  const isAdmin = change.isAdmin ?? user.is_admin;
  const sections = change.sections ?? cleanSections(user.sections);
  if (change.isAdmin !== undefined || change.sections !== undefined) {
    if (!isAdmin && !sections.length)
      throw new UsersError(400, 'Choose at least one section, or make the person an admin.');
    values.is_admin = isAdmin;
    values.sections = isAdmin ? [] : sections;
    values.session_version = user.session_version + 1; // refreshed access on next request
  }
  if (change.status !== undefined) {
    if (change.status === 'active' && !user.password_hash)
      throw new UsersError(400, 'This person has not accepted their invitation yet.');
    values.status = change.status;
    if (change.status === 'disabled') values.session_version = user.session_version + 1;
  }
  return Object.keys(values).length ? patch(id, values) : user;
}

export async function deleteUser(id: string): Promise<void> {
  const { error } = await db().from(TABLE).delete().eq('id', id);
  if (error) fail(error, 'delete the user');
}

export async function changePassword(
  id: string,
  current: string,
  next: string
): Promise<AdminUserRow> {
  const user = await findById(id);
  if (!user || !(await verifyPassword(current, user.password_hash)))
    throw new UsersError(400, 'Your current password is not correct.');
  const problem = passwordProblem(next, user.email);
  if (problem) throw new UsersError(400, problem);
  return patch(id, {
    password_hash: await hashPassword(next),
    session_version: user.session_version + 1,
  });
}
