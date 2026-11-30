import { NextRequest, NextResponse } from 'next/server';
import { getTunnelUrl, getLocalIpAddress, setMemoryTunnelUrl, extractPortFromHost } from '@/lib/qrcode';
import { isLoopbackRequest, isPublicTunnelRequest } from '@/lib/request-guard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (isPublicTunnelRequest(req.headers)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const tunnel = getTunnelUrl();
  const lanIp = getLocalIpAddress();
  const port = extractPortFromHost(req.headers.get('host'));
  const lanUrl = lanIp ? `http://${lanIp}:${port}` : null;
  const localUrl = `http://localhost:${port}`;
  const bestUrl = tunnel || lanUrl || localUrl;

  return NextResponse.json({
    tunnelUrl: tunnel,
    lanUrl,
    localUrl,
    bestUrl,
    isWorldwide: Boolean(tunnel),
    mode: tunnel ? 'worldwide' : lanUrl ? 'lan' : 'local',
  });
}

export async function POST(req: NextRequest) {
  if (!isLoopbackRequest(req.headers)) {
    return NextResponse.json({ error: 'Forbidden: loopback only' }, { status: 403 });
  }

  try {
    const body = await req.json();
    if (body?.url && typeof body.url === 'string') {
      const raw = body.url.trim();
      let parsed: URL;
      try {
        parsed = new URL(raw);
      } catch {
        return NextResponse.json({ error: 'Invalid tunnel URL' }, { status: 400 });
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return NextResponse.json({ error: 'Invalid tunnel URL protocol' }, { status: 400 });
      }
      setMemoryTunnelUrl(raw);
      return NextResponse.json({ success: true, url: raw });
    }
    if (body?.url === null || body?.url === '') {
      setMemoryTunnelUrl(null);
      return NextResponse.json({ success: true, url: null });
    }
    return NextResponse.json({ error: 'Missing or invalid url string' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
