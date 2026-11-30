# Security Policy

## Security Architecture

Prezenta_facultate is designed to run on a host machine while optionally exposing public check-in links via Cloudflare Quick Tunnel (`https://*.trycloudflare.com`):

1. **Host Isolation over Public Tunnels**:
   - `src/middleware.ts` checks `isPublicTunnelRequest(req.headers)` (`cf-ray`, `cf-connecting-ip`, or `*.trycloudflare.com` hostnames) and blocks `/api/sheets/**`, `/api/attendees/**`, and `/api/tunnel` with HTTP `403`.
   - `src/app/page.tsx` redirects public tunnel visitors from `/` directly to the latest open `/attend/<token>` check-in page (or a closed-session notice if none is open).
2. **Loopback-Only Tunnel Registration**:
   - `POST /api/tunnel` accepts updates only from local loopback (`localhost`, `127.0.0.1`, `[::1]`) and enforces `http:` or `https:` URLs.
3. **Input Validation & Spreadsheet Safety**:
   - `validateAttendeeName` strips ASCII control and zero-width characters, enforces `1..120` chars with at least one Unicode letter, and rejects leading `=`, `+`, `-`, `@` characters.
   - `safeExcelText` escapes any leading formula character before writing `.xlsx` cells.
4. **Rate Limiting & Atomic Transactions**:
   - `POST /api/attend/[token]` applies a bounded sliding-window per-IP rate limit (`120` requests / `60s`) and performs duplicate checks inside `prisma.$transaction`.

## Reporting a Vulnerability

If you discover a security issue, please avoid disclosing it in a public issue before a fix is available. Open a private security advisory on GitHub or contact the repository maintainer directly with reproduction steps.
