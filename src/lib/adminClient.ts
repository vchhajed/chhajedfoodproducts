'use client';

import type { AdminProduct, ProductInput } from '@/lib/supabase';

// The admin session cookie is sent automatically with same-origin requests.

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (res.status === 401) {
    // Session expired or the account was disabled: clear the cookie, then go to login.
    if (typeof window !== 'undefined')
      void fetch('/api/admin/logout', { method: 'POST' })
        .catch(() => {})
        .then(() => {
          window.location.href = '/admin/login';
        });
    throw new Error('Your session expired. Please sign in again.');
  }
  if (!res.ok)
    throw new Error((data as { error?: string })?.error || `Request failed (${res.status})`);
  return data as T;
}

export async function login(username: string, password: string): Promise<void> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error((data as { error?: string })?.error || 'Sign in failed.');
}

export async function logout(): Promise<void> {
  await fetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
}

export async function fetchAdminProducts(): Promise<AdminProduct[]> {
  const res = await fetch('/api/admin/products', { cache: 'no-store' });
  const data = await parse<{ products: AdminProduct[] }>(res);
  return data.products;
}

export async function createProduct(input: ProductInput): Promise<AdminProduct> {
  const res = await fetch('/api/admin/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parse<{ product: AdminProduct }>(res);
  return data.product;
}

export async function updateProduct(
  id: number,
  patch: Partial<ProductInput>
): Promise<AdminProduct> {
  const res = await fetch(`/api/admin/products/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parse<{ product: AdminProduct }>(res);
  return data.product;
}

export async function deleteProduct(id: number): Promise<void> {
  const res = await fetch(`/api/admin/products/${id}`, { method: 'DELETE' });
  await parse(res);
}

export async function uploadProductImage(file: File, name?: string): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  if (name) form.append('name', name);
  const res = await fetch('/api/admin/upload', { method: 'POST', body: form });
  const data = await parse<{ url: string }>(res);
  return data.url;
}

// ---------------------------------------------------------------------------
// Users & access
// ---------------------------------------------------------------------------

import type { Section } from '@/lib/adminSession';
import type { PublicAdminUser } from '@/lib/adminUsers';
export type { PublicAdminUser };

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  return parse<T>(res);
}

export const fetchUsers = () =>
  send<{ users: PublicAdminUser[]; currentUid: string }>('/api/admin/users', 'GET');

export const inviteUser = (input: {
  email: string;
  name: string;
  isAdmin: boolean;
  sections: Section[];
}) => send<{ user: PublicAdminUser; inviteLink: string }>('/api/admin/users', 'POST', input);

export const updateAdminUser = (
  id: string,
  change: { name?: string; isAdmin?: boolean; sections?: Section[]; status?: 'active' | 'disabled' }
) => send<{ user: PublicAdminUser }>(`/api/admin/users/${id}`, 'PATCH', change);

export const resetUserPassword = (id: string) =>
  send<{ user: PublicAdminUser; inviteLink: string }>(`/api/admin/users/${id}`, 'PATCH', {
    resetPassword: true,
  });

export const removeAdminUser = (id: string) =>
  send<{ ok: true }>(`/api/admin/users/${id}`, 'DELETE');

export const changeMyPassword = (current: string, next: string) =>
  send<{ ok: true }>('/api/admin/account/password', 'POST', { current, next });
