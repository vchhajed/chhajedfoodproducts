import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { ADMIN_COOKIE, currentAdmin } from '@/lib/adminAuth';
import AdminShell from './components/AdminShell';

export const metadata: Metadata = {
  title: 'Admin · Chhajed Food Products',
  description: 'Admin portal',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Re-check the database here so a disabled person or changed access shows immediately.
  const me = await currentAdmin(cookies().get(ADMIN_COOKIE)?.value);
  const user = me
    ? { name: me.name, email: me.email, admin: me.admin, sections: me.sections }
    : null;
  return <AdminShell user={user}>{children}</AdminShell>;
}
