import { NextRequest, NextResponse } from 'next/server';
import { isPublicTunnelRequest } from '@/lib/request-guard';

export function middleware(req: NextRequest) {
  if (!isPublicTunnelRequest(req.headers)) {
    return NextResponse.next();
  }

  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/api/sheets') ||
    pathname.startsWith('/api/attendees') ||
    pathname.startsWith('/api/tunnel')
  ) {
    return NextResponse.json(
      { error: 'Forbidden: host-only endpoint.' },
      { status: 403 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/sheets/:path*', '/api/attendees/:path*', '/api/tunnel'],
};
