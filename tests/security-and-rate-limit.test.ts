import { isLoopbackRequest, isPublicTunnelRequest } from '@/lib/request-guard';
import { checkRateLimit } from '@/lib/rate-limit';

describe('request-guard', () => {
  it('detects Cloudflare tunnel requests by headers or hostname', () => {
    expect(isPublicTunnelRequest(new Headers({ host: 'abc.trycloudflare.com' }))).toBe(true);
    expect(isPublicTunnelRequest(new Headers({ 'cf-ray': '12345' }))).toBe(true);
    expect(isPublicTunnelRequest(new Headers({ 'cf-connecting-ip': '1.2.3.4' }))).toBe(true);
    expect(
      isPublicTunnelRequest(new Headers({ host: 'localhost:3001', 'x-forwarded-host': 'xyz.trycloudflare.com' }))
    ).toBe(true);
    expect(isPublicTunnelRequest(new Headers({ host: 'localhost:3001' }))).toBe(false);
    expect(isPublicTunnelRequest(new Headers({ host: '192.168.1.5:3001' }))).toBe(false);
  });

  it('allows loopback only for localhost/127.0.0.1 without public forwarding', () => {
    expect(isLoopbackRequest(new Headers({ host: '127.0.0.1:3001' }))).toBe(true);
    expect(isLoopbackRequest(new Headers({ host: 'localhost:3001' }))).toBe(true);
    expect(isLoopbackRequest(new Headers({ host: '[::1]:3001' }))).toBe(true);

    expect(isLoopbackRequest(new Headers({ host: '192.168.1.5:3001' }))).toBe(false);
    expect(isLoopbackRequest(new Headers({ host: 'abc.trycloudflare.com' }))).toBe(false);
    expect(isLoopbackRequest(new Headers({ host: '127.0.0.1:3001', 'cf-ray': '999' }))).toBe(false);
    expect(isLoopbackRequest(new Headers({ host: '127.0.0.1:3001', 'x-forwarded-for': '8.8.8.8' }))).toBe(false);
  });
});

describe('checkRateLimit', () => {
  it('enforces per-IP limits within a window', () => {
    const ip = `test-ip-${Date.now()}`;
    expect(checkRateLimit(ip, 2, 60000)).toEqual({ allowed: true, remaining: 1 });
    expect(checkRateLimit(ip, 2, 60000)).toEqual({ allowed: true, remaining: 0 });
    expect(checkRateLimit(ip, 2, 60000)).toEqual({ allowed: false, remaining: 0 });
  });
});
