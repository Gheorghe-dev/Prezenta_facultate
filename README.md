# Prezenta_facultate (Attendly)

<p align="center">
  <strong>Simple, zero-friction QR code attendance app: scan the QR, write your name, and manage check-ins in a live Excel-style sheet with interactive checkboxes and native <code>.xlsx</code> export.</strong>
</p>

<p align="center">
  <a href="https://github.com/Gheorghe-dev/Prezenta_facultate/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Gheorghe-dev/Prezenta_facultate/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Next.js-14.2-black?style=for-the-badge&logo=next.js" alt="Next.js 14.2" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite-Prisma-2D3748?style=for-the-badge&logo=prisma" alt="Prisma SQLite" />
  <img src="https://img.shields.io/badge/Excel-.xlsx%20Checkboxes-1F7A5A?style=for-the-badge&logo=microsoftexcel" alt="Excel Export" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-emerald?style=for-the-badge" alt="MIT License" />
  </a>
</p>

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [How It Works](#how-it-works)
- [Quick Start Installation](#quick-start-installation)
- [Running the App](#running-the-app)
- [Excel Export & Native Checkboxes](#excel-export--native-checkboxes)
- [Project Architecture](#project-architecture)
- [Security Model](#security-model)
- [Documentation](#documentation)
- [Available Scripts](#available-scripts)
- [Contributing & License](#contributing--license)

---

## Overview

**Prezenta_facultate (Attendly)** eliminates complex logins, rosters, and manual sign-in sheets for university classes, labs, workshops, and events:

1. The host opens the app and displays the QR code (or launches **Fullscreen** projection mode).
2. Participants scan the QR code with any phone camera, enter **only their name**, and submit.
3. Names appear immediately in the host's live Excel-style table with an interactive **checkbox next to each name**.
4. Click **Export Excel (.xlsx)** (or **Export All (.xlsx)** when multiple sheets exist) to download a formatted Excel workbook with real clickable Excel checkboxes.

---

## Key Features

- **Name-only QR check-in (`/attend/[token]`)**: Mobile-first check-in page with instant confirmation, haptic feedback on supported phones, and case-insensitive duplicate protection.
- **Live Excel-style sheet (`/`)**: Real-time updates via Server-Sent Events (SSE) with automatic fallback polling, inline name editing, search filtering, manual name add, row deletion, and single or **Toggle All** checkboxes.
- **Multi-sheet support**: Create, rename, switch, close/reopen, clear, or delete multiple attendance sheets.
- **Native Excel (`.xlsx`) export**:
  - Single-sheet export (`GET /api/sheets/[id]/export`)
  - Multi-sheet workbook export (`GET /api/sheets/export`, one tab per sheet)
  - Injects Excel 365 OpenXML `FeaturePropertyBag` metadata so Column B renders as clickable checkboxes while preserving `TRUE` / `FALSE` booleans and zebra row shading.
- **Zero-config worldwide access**: Optional Cloudflare Quick Tunnel (`cloudflared`) exposes `/attend/[token]` over HTTPS (`https://*.trycloudflare.com`) so participants can check in from 4G/5G or any Wi-Fi network.
- **Hardened tunnel boundary**: `src/middleware.ts` and `src/app/page.tsx` block host-only APIs (`/api/sheets/**`, `/api/attendees/**`, `/api/tunnel`) over public tunnel requests and redirect `/` to the active check-in page.
- **Smart Windows launcher & shortcut**: `Start-Attendly.bat` + `scripts/start-internet.js` detect busy ports (automatically picking `3001+` if `3000` is occupied), validate `cloudflared`, and open the browser automatically.

---

## How It Works

```text
Phone (/attend/<token>)                      Host PC (/)
  │                                            │
  │  POST /api/attend/<token> { name }         │  SSE /api/sheets/<id>/stream
  ▼                                            │  (auto-updates every 2s)
SQLite (prisma/dev.db) ───────────────────────► Live Sheet (# | A — Name | B — Checked | C — Time)
                                               │
                                               ▼
                                      Export Excel (.xlsx)
                           [ExcelJS + JSZip FeaturePropertyBag Checkboxes]
```

---

## Quick Start Installation

### Prerequisites

- **Node.js 20 LTS or newer** (tested on Node 20 & Node 24)
- **Git**
- *(Optional, for scanning from 4G/5G outside local Wi-Fi)* [**cloudflared**](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) installed globally on `PATH` or placed in `bin/cloudflared.exe` (Windows) / `bin/cloudflared` (macOS/Linux).

### Step-by-Step Setup

```bash
# 1. Clone the repository
git clone https://github.com/Gheorghe-dev/Prezenta_facultate.git
cd Prezenta_facultate

# 2. Install dependencies (also runs `prisma generate`)
npm install

# 3. Create environment file
cp .env.example .env        # On Windows PowerShell: Copy-Item .env.example .env

# 4. Initialize the local SQLite database from the pre-built template
# (or run `npx prisma db push` to create a fresh database)
Copy-Item prisma/template.db prisma/dev.db   # macOS/Linux: cp prisma/template.db prisma/dev.db

# 5. Build for production
npm run build
```

For a detailed beginner-friendly walkthrough, see **[TUTORIAL.md](TUTORIAL.md)**.

---

## Running the App

### Option A — Smart Launcher (Recommended, with Automatic Tunnel & Port Detection)

- **Windows**: Double-click `Start-Attendly.bat`, or run `npm run shortcuts` once to create a Desktop shortcut (`Attendly.lnk`).
- **macOS / Linux / Cross-platform**:
  ```bash
  node scripts/start-internet.js
  ```

`start-internet.js` checks ports `3000..3025`, starts Next.js on the first free port, launches `cloudflared` if available, and opens `http://localhost:<port>` in your browser.

### Option B — Standard Development or Production Server

```bash
# Development mode (hot reload)
npm run dev

# Or production mode (after `npm run build`)
npm start
```

Open **http://localhost:3000** on your computer.

---

## Excel Export & Native Checkboxes

- **Single sheet**: Click **Export Excel (.xlsx)** (`GET /api/sheets/[id]/export`).
- **All sheets**: When more than one sheet exists, click **Export All (.xlsx)** (`GET /api/sheets/export`).

Each exported worksheet has:
- Frozen navy header row (`Name`, `Checked`, `Registered At`) with AutoFilter enabled.
- Alternating row shading and formula-injection escaping (`=`, `+`, `-`, `@`).
- Column B written as standard boolean values (`TRUE` / `FALSE`) **plus** Excel 365 `xl/featurePropertyBag/featurePropertyBag.xml` (`Checkbox`, `XFControls`, `XFComplement`) metadata so modern Excel opens them as interactive clickable checkboxes.

---

## Project Architecture

```text
Prezenta_facultate/
├── prisma/
│   ├── schema.prisma               # AttendanceSheet & Attendee SQLite models
│   ├── seed.ts                     # Default sheet bootstrap
│   └── template.db                 # Clean pre-pushed SQLite template
├── scripts/
│   ├── create-shortcuts.js         # Windows Desktop & folder shortcut generator
│   └── start-internet.js           # Dynamic port resolver, Next.js & cloudflared runner
├── src/
│   ├── middleware.ts               # Blocks host-only APIs over Cloudflare tunnel
│   ├── app/
│   │   ├── page.tsx                # Host sheet UI (redirects tunnel visitors to /attend/<token>)
│   │   ├── attend/[token]/page.tsx # Mobile QR scan page (name input only)
│   │   └── api/                    # REST + SSE + .xlsx export endpoints
│   ├── components/
│   │   ├── AttendanceApp.tsx       # Main Excel-style table, SSE sync & QR card
│   │   ├── QRProjectionModal.tsx   # Fullscreen projector overlay
│   │   └── shell/                  # NetworkStatusPill & ThemeToggle
│   └── lib/
│       ├── db-init.ts              # Self-healing SQLite DDL initialization
│       ├── excel.ts                # Validation, formula safety, single/multi .xlsx + checkboxes
│       ├── qrcode.ts               # Tunnel/LAN URL selection + QR generation
│       ├── rate-limit.ts           # Sliding-window IP rate limiter
│       └── request-guard.ts        # Public tunnel vs loopback detection
├── tests/                          # Jest unit & integration test suite
├── ATTENDLY_DOCUMENTATION.md       # Full technical & user reference (Markdown)
├── ATTENDLY_DOCUMENTATION.pdf      # Full technical & user reference (15-page PDF)
└── TUTORIAL.md                     # Step-by-step installation & usage tutorial
```

---

## Security Model

- **Public tunnel isolation**: Over `*.trycloudflare.com` (or Cloudflare proxy headers `cf-ray` / `cf-connecting-ip`), `src/middleware.ts` returns `403 Forbidden` for `/api/sheets/**`, `/api/attendees/**`, and `/api/tunnel`, while `/` redirects to the currently open `/attend/<token>` page.
- **Loopback-only tunnel registration**: `POST /api/tunnel` accepts updates only from `localhost` / `127.0.0.1` / `[::1]` and validates `http:`/`https:` URLs.
- **Rate limiting & atomic validation**: `POST /api/attend/[token]` limits requests per IP (`120/min`), validates Unicode names, blocks spreadsheet formula prefixes, and runs case-insensitive duplicate checks inside `prisma.$transaction`.

See [SECURITY.md](SECURITY.md) for full details.

---

## Documentation

- **[TUTORIAL.md](TUTORIAL.md)** — Complete installation, setup, usage, and troubleshooting tutorial.
- **[ATTENDLY_DOCUMENTATION.md](ATTENDLY_DOCUMENTATION.md)** — Full technical reference covering every file, route, schema table, and OOXML structure.
- **[ATTENDLY_DOCUMENTATION.pdf](ATTENDLY_DOCUMENTATION.pdf)** — Printable 15-page PDF edition of the full documentation.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on port `3000` |
| `npm run build` | Typecheck and build production bundle |
| `npm start` | Start production Next.js server |
| `npm test` | Run Jest test suite (`3` suites, `17` tests) |
| `npm run lint` | Run ESLint |
| `npm run db:generate` | Regenerate Prisma Client |
| `npm run db:seed` | Ensure a default attendance sheet exists |
| `npm run shortcuts` | Create Windows Desktop & folder `Attendly.lnk` shortcuts |

---

## Contributing & License

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md) before opening a pull request.

Licensed under the [MIT License](LICENSE).
