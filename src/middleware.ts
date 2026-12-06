import { NextResponse, type NextRequest } from 'next/server';
import {
  ADMIN_COOKIE,
  areaForPath,
  canAccess,
  homeFor,
  verifySessionToken,
} from '@/lib/adminSession';

// Pages anyone may open without being signed in.
const PUBLIC = ['/admin/login', '/admin/accept-invite'];

// First line of defence: the signed cookie must be valid and its access must cover the page.
// The server layout and every admin API route re-check the database, so disabling a person
// or changing their access takes effect straight away.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic = PUBLIC.includes(pathname.replace(/\/+$/, ''));
  const session = await verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value);

  if (!session && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = '/admin/login';
    url.search = '';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  if (session && pathname === '/admin/login') {
    const url = req.nextUrl.clone();
    url.pathname = homeFor(session);
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (session && !isPublic) {
    const area = areaForPath(pathname);
    if (area && !canAccess(session, area)) {
      const url = req.nextUrl.clone();
      url.pathname = homeFor(session);
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};
