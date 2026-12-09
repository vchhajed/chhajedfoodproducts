'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRightOnRectangleIcon,
  Bars3Icon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  CubeIcon,
  GlobeAltIcon,
  InboxIcon,
  MapPinIcon,
  PresentationChartLineIcon,
  UserCircleIcon,
  UsersIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { logout } from '@/lib/adminClient';
import { SECTION_INFO, areaForPath, canAccess, type Area, type Section } from '@/lib/adminSession';

export interface ShellUser {
  name: string;
  email: string;
  admin: boolean;
  sections: Section[];
}

const PUBLIC_PATHS = ['/admin/login', '/admin/accept-invite'];

type Icon = typeof CubeIcon;
const ICONS: Record<Section, Icon> = {
  products: CubeIcon,
  parties: MapPinIcon,
  inquiries: InboxIcon,
  growth: ChartBarIcon,
  orders: ClipboardDocumentListIcon,
};

interface NavItem {
  href: string;
  label: string;
  area: Area | null;
  icon: Icon;
}

const WORKSPACE: NavItem[] = (Object.keys(SECTION_INFO) as Section[]).map((s) => ({
  href: SECTION_INFO[s].href,
  label: SECTION_INFO[s].label,
  area: s,
  icon: ICONS[s],
}));
const ADMINISTRATION: NavItem[] = [
  {
    href: '/admin/sales',
    label: 'Sales & production',
    area: 'sales',
    icon: PresentationChartLineIcon,
  },
  { href: '/admin/users', label: 'Users & access', area: 'users', icon: UsersIcon },
];
const PERSONAL: NavItem = {
  href: '/admin/account',
  label: 'My account',
  area: null,
  icon: UserCircleIcon,
};

const isActive = (pathname: string, href: string) =>
  href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`);

function initials(user: ShellUser) {
  const source = user.name.trim() || user.email;
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[1][0] : '')).toUpperCase();
}

function roleLabel(user: ShellUser) {
  if (user.admin) return 'Administrator';
  return `${user.sections.length} section${user.sections.length === 1 ? '' : 's'}`;
}

export default function AdminShell({
  user,
  children,
}: {
  user: ShellUser | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '';
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const isPublic = PUBLIC_PATHS.includes(pathname.replace(/\/+$/, ''));

  useEffect(() => setOpen(false), [pathname]);

  // A valid cookie whose owner has since been disabled or changed: clear it and sign in again.
  useEffect(() => {
    if (!user && !isPublic) {
      void logout().then(() => router.replace('/admin/login'));
    }
  }, [user, isPublic, router]);

  if (isPublic) return <div className="min-h-screen bg-background">{children}</div>;
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm font-body text-muted-foreground">
        Checking your session…
      </div>
    );
  }

  const allowed = (item: NavItem) => item.area === null || canAccess(user, item.area);
  const workspace = WORKSPACE.filter(allowed);
  const administration = ADMINISTRATION.filter(allowed);
  const here = [...WORKSPACE, ...ADMINISTRATION, PERSONAL].find((i) => isActive(pathname, i.href));
  const needsArea = areaForPath(pathname);

  async function signOut() {
    await logout();
    router.replace('/admin/login');
    router.refresh();
  }

  const link = (item: NavItem) => {
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-body transition-colors ${
          active
            ? 'bg-accent/20 text-accent font-semibold'
            : 'text-secondary-foreground/75 hover:bg-white/5 hover:text-secondary-foreground'
        }`}
      >
        <item.icon className="h-5 w-5 shrink-0" aria-hidden />
        {item.label}
      </Link>
    );
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-secondary text-secondary-foreground">
      <div className="px-5 py-5 border-b border-white/10">
        <Link href="/admin" className="block">
          <span className="block font-headline text-lg font-bold leading-tight">
            Chhajed Food Products
          </span>
          <span className="mt-0.5 block text-[11px] uppercase tracking-[0.18em] text-accent">
            Admin portal
          </span>
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Admin sections">
        {!!workspace.length && (
          <div>
            <p className="px-3 mb-2 text-[11px] uppercase tracking-wider text-secondary-foreground/45">
              Workspace
            </p>
            <div className="space-y-1">{workspace.map(link)}</div>
          </div>
        )}
        {!!administration.length && (
          <div>
            <p className="px-3 mb-2 text-[11px] uppercase tracking-wider text-secondary-foreground/45">
              Administration
            </p>
            <div className="space-y-1">{administration.map(link)}</div>
          </div>
        )}
        <div>
          <p className="px-3 mb-2 text-[11px] uppercase tracking-wider text-secondary-foreground/45">
            Account
          </p>
          <div className="space-y-1">
            {link(PERSONAL)}
            <a
              href="/homepage"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-body text-secondary-foreground/75 hover:bg-white/5 hover:text-secondary-foreground"
            >
              <GlobeAltIcon className="h-5 w-5 shrink-0" aria-hidden />
              View website
            </a>
          </div>
        </div>
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground text-xs font-bold"
          >
            {initials(user)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user.name || user.email}</p>
            <p className="truncate text-xs text-secondary-foreground/60">{roleLabel(user)}</p>
          </div>
        </div>
        <button
          onClick={signOut}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm font-cta hover:bg-white/10"
        >
          <ArrowRightOnRectangleIcon className="h-4 w-4" aria-hidden />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background lg:pl-64 print:pl-0">
      <aside className="hidden print:hidden lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-64">
        {sidebar}
      </aside>

      {open && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-72 max-w-[85%] shadow-warm-lg">{sidebar}</div>
          <button
            aria-label="Close menu"
            className="flex-1 bg-black/40"
            onClick={() => setOpen(false)}
          />
        </div>
      )}

      <header className="print:hidden sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur sm:px-8">
        <button
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
          className="lg:hidden rounded-lg border border-border p-2 text-foreground"
        >
          {open ? <XMarkIcon className="h-5 w-5" /> : <Bars3Icon className="h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-body text-xs text-muted-foreground">
            Admin portal{here ? ` / ${here.label}` : ''}
          </p>
        </div>
        <span className="hidden sm:inline text-xs font-body text-muted-foreground">
          {user.email}
        </span>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8 font-body print:max-w-none print:p-0">
        {needsArea && !canAccess(user, needsArea) ? (
          <p role="alert">You do not have access to this section.</p>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
