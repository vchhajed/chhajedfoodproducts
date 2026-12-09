import { SignJWT, jwtVerify } from 'jose';

/**
 * Edge-safe session helpers (used by middleware as well as server code).
 * No Node-only or database imports here.
 */

export const ADMIN_COOKIE = 'cfp_admin';
export const SESSION_DAYS = 7;

export const SECTIONS = ['products', 'parties', 'inquiries', 'growth', 'orders'] as const;
export type Section = (typeof SECTIONS)[number];
/** 'users' and 'sales' are admin-only and are not grantable sections. */
export type Area = Section | 'users' | 'sales';

export const SECTION_INFO: Record<Section, { label: string; href: string; hint: string }> = {
  products: { label: 'Products', href: '/admin', hint: 'Prices, stock, photos and product facts' },
  parties: {
    label: 'Parties & coverage',
    href: '/admin/parties',
    hint: 'Buyer database, owners and map',
  },
  inquiries: { label: 'Enquiries', href: '/admin/inquiries', hint: 'Saved website enquiries' },
  growth: {
    label: 'Product visibility',
    href: '/admin/growth',
    hint: 'Search setup and integrations',
  },
  orders: {
    label: 'Daily orders',
    href: '/admin/orders',
    hint: 'Enter orders, print the packing sheet, send the Tally file',
  },
};

export interface SessionClaims {
  /** 'owner' for the env-var login, otherwise the cfp_admin_users id. */
  uid: string;
  email: string;
  name: string;
  admin: boolean;
  sections: Section[];
  /** session_version at sign-in; the server compares it with the database. */
  sv: number;
}

const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || '';
export const isSessionConfigured = Boolean(SESSION_SECRET);

const secretKey = () => new TextEncoder().encode(SESSION_SECRET);

export function isSection(value: unknown): value is Section {
  return typeof value === 'string' && (SECTIONS as readonly string[]).includes(value);
}

export function cleanSections(value: unknown): Section[] {
  if (!Array.isArray(value)) return [];
  return SECTIONS.filter((s) => value.includes(s));
}

export function canAccess(claims: Pick<SessionClaims, 'admin' | 'sections'>, area: Area): boolean {
  if (claims.admin) return true;
  if (area === 'users' || area === 'sales') return false;
  return claims.sections.includes(area);
}

/** Which area a page path belongs to; null means any signed-in person may open it. */
export function areaForPath(pathname: string): Area | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin') return 'products';
  if (path.startsWith('/admin/parties')) return 'parties';
  if (path.startsWith('/admin/inquiries')) return 'inquiries';
  if (path.startsWith('/admin/growth')) return 'growth';
  if (path.startsWith('/admin/orders')) return 'orders';
  if (path.startsWith('/admin/users')) return 'users';
  if (path.startsWith('/admin/sales')) return 'sales';
  return null;
}

/** First page this person may open (used to redirect away from forbidden pages). */
export function homeFor(claims: Pick<SessionClaims, 'admin' | 'sections'>): string {
  const first = SECTIONS.find((s) => canAccess(claims, s));
  return first ? SECTION_INFO[first].href : '/admin/account';
}

export async function createSessionToken(claims: SessionClaims): Promise<string> {
  return new SignJWT({
    role: 'admin',
    email: claims.email,
    name: claims.name,
    admin: claims.admin,
    sections: claims.sections,
    sv: claims.sv,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.uid)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionClaims | null> {
  if (!token || !SESSION_SECRET) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (payload.role !== 'admin' || typeof payload.sub !== 'string') return null;
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      name: typeof payload.name === 'string' ? payload.name : '',
      // Tokens issued before multi-user support carried only role=admin: the owner.
      admin: payload.admin === undefined ? true : payload.admin === true,
      sections: payload.admin === undefined ? [...SECTIONS] : cleanSections(payload.sections),
      sv: typeof payload.sv === 'number' ? payload.sv : 0,
    };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};
