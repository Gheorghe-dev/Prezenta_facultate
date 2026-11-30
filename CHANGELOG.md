# Changelog

All notable changes to **Prezenta_facultate (Attendly)** are documented in this file.

## [1.1.3] — 2026-11-30

### Added
- **Simplified QR Name Check-In**: Participants scan the QR code and enter only their name (`/attend/[token]`) with instant confirmation and duplicate detection.
- **Live Excel-Style Host Sheet (`/`)**: Real-time SSE updates (with conditional fallback polling), inline name editing, search filtering, manual add, row deletion, single-row checkboxes, and **Toggle All** checkboxes.
- **Native Excel (`.xlsx`) Export**:
  - Single-sheet export (`GET /api/sheets/[id]/export`) and multi-sheet workbook export (`GET /api/sheets/export`).
  - Injects Excel 365 OpenXML `FeaturePropertyBag` + `xfComplement` checkbox metadata while preserving zebra row shading and boolean `TRUE`/`FALSE` values.
- **Fullscreen QR Projection Modal**: High-contrast projector view with live count and latest check-ins.
- **Public Tunnel Security Boundary**: `src/middleware.ts` and `src/lib/request-guard.ts` isolate host APIs and `/` from public Cloudflare tunnel visitors, plus loopback-only `POST /api/tunnel`.
- **Smart Port & Binary Launcher**: `scripts/start-internet.js` detects busy ports (`3000..3025`), validates `cloudflared`, and creates desktop shortcuts via `scripts/create-shortcuts.js`.
- **Full Documentation**: `README.md`, `TUTORIAL.md`, `ATTENDLY_DOCUMENTATION.md`, and `ATTENDLY_DOCUMENTATION.pdf`.
