function parseHostname(hostHeader: string | null): string {
  if (!hostHeader) return '';
  const first = hostHeader.split(',')[0].trim().toLowerCase();
  if (first.startsWith('[')) {
    const end = first.indexOf(']');
    return end !== -1 ? first.slice(0, end + 1) : first;
  }
  const colonIdx = first.indexOf(':');
  return colonIdx !== -1 ? first.slice(0, colonIdx) : first;
}

export function isPublicTunnelRequest(headers: Headers): boolean {
  if (headers.get('cf-ray') || headers.get('cf-connecting-ip')) {
    return true;
  }
  const host = parseHostname(headers.get('host'));
  const forwardedHost = parseHostname(headers.get('x-forwarded-host'));
  return host.endsWith('.trycloudflare.com') || forwardedHost.endsWith('.trycloudflare.com');
}

export function isLoopbackRequest(headers: Headers): boolean {
  if (isPublicTunnelRequest(headers)) return false;

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0].trim();
    if (firstIp !== '127.0.0.1' && firstIp !== '::1' && firstIp !== '::ffff:127.0.0.1') {
      return false;
    }
  }

  const host = parseHostname(headers.get('host'));
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}
