import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import {
  generateQRCodeDataURL,
  getAttendanceUrl,
  isPrivateOrLocalUrl,
  getLocalIpAddress,
  extractPortFromHost,
} from '@/lib/qrcode';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const sheet = await prisma.attendanceSheet.findUnique({
      where: { id: params.id },
    });
    if (!sheet) {
      return NextResponse.json({ error: 'Sheet not found' }, { status: 404 });
    }

    const hostHeader = req.headers.get('host') ?? '';
    const requestOrigin = hostHeader
      ? `${req.headers.get('x-forwarded-proto') ?? 'http'}://${hostHeader}`
      : '';

    const url = getAttendanceUrl(sheet.token, requestOrigin);
    const qr = await generateQRCodeDataURL(url);
    const isWorldwide = Boolean(url.includes('trycloudflare.com') || !isPrivateOrLocalUrl(url));

    const lanIp = getLocalIpAddress();
    const port = extractPortFromHost(hostHeader);
    const lanUrl = lanIp ? `http://${lanIp}:${port}/attend/${sheet.token}` : null;

    return NextResponse.json({
      qr,
      url,
      lanUrl,
      isWorldwide,
      baseUrl: url.split('/attend/')[0],
    });
  } catch (err) {
    console.error('[GET /api/sheets/[id]/qr] error:', err);
    return NextResponse.json({ error: 'Failed to generate QR code.' }, { status: 500 });
  }
}
