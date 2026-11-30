# Attendly — Complete Application & Code Documentation

Attendly is a lightweight, self-hosted QR attendance web application built with **Next.js 14 (App Router)**, **TypeScript**, **Prisma + SQLite**, **Server-Sent Events (SSE)**, **ExcelJS + JSZip**, and an automatic **Cloudflare Quick Tunnel** launcher.

People scan the displayed QR code with any phone camera, type **only their name**, and submit. Every name appears immediately on the host's live Excel-style table with an interactive **checkbox next to the name**, and the sheet (or all sheets together) can be exported at any time as a native **`.xlsx`** Excel workbook containing clickable Excel checkboxes.

---

## 1. Executive Overview & Tech Stack

### 1.1 Core Design Goals

- **Zero friction for attendees**: No login, no email address, no student ID, no roster pre-upload, no GPS prompt, and no app installation. Scanning the QR opens a single-field form asking only for a name.
- **Zero setup for the host**: Double-clicking the Desktop shortcut (`Attendly.lnk`) launches the Next.js server on an available port, initializes SQLite if needed, starts a public Cloudflare Quick Tunnel (`https://*.trycloudflare.com`), and opens the live sheet in the host's browser.
- **Excel-first workflow**: The host UI mirrors a spreadsheet (`#`, `A — Name`, `B — Checked`, `C — Time`). Exported `.xlsx` files use Microsoft's modern OpenXML `FeaturePropertyBag` specification so Column B renders as native clickable checkboxes in Excel 365 while storing standard boolean `TRUE` / `FALSE` values.
- **Safe public exposure**: Even though the Cloudflare tunnel exposes the server on the public internet so phones on 4G/5G can scan the QR, middleware and request guards isolate all host/admin endpoints and root `/` access to local/LAN requests only.

### 1.2 Technology Stack (`package.json`)

| Layer | Technology / Package | Version | Role |
| :--- | :--- | :--- | :--- |
| Framework | `next` (App Router, standalone output) | `14.2.35` | SSR pages, API routes, Edge/Node middleware |
| UI Runtime | `react`, `react-dom` | `^18` | Client components and interactive sheet UI |
| Language | `typescript` | `^5` | Strict static typing (`strict: true`) |
| Styling | `tailwindcss`, `class-variance-authority`, `clsx`, `tailwind-merge` | `^3.4.1` | Design tokens, light/dark themes, utility styling |
| Icons & Toasts | `lucide-react`, `sonner`, `next-themes` | `^1.60.0` / `^2.0.8` / `^0.4.6` | Icons, non-blocking toast notifications, theme switching |
| Database ORM | `prisma`, `@prisma/client` | `^5.22.0` | SQLite persistence (`AttendanceSheet`, `Attendee`) |
| QR Generation | `qrcode` | `^1.5.4` | High-resolution PNG data URLs (`640px`, error correction `M`) |
| Excel Export | `exceljs`, `jszip` | `^4.4.0` / `^3.10.2` | `.xlsx` generation + OOXML `FeaturePropertyBag` checkbox injection |
| Public Tunnel | `bin/cloudflared.exe` | `2026.10.3` | Zero-config `https://*.trycloudflare.com` quick tunnel |
| Testing & Lint | `jest`, `ts-jest`, `@testing-library/jest-dom`, `eslint` | `^30.5.2` | Unit/integration tests and static linting |

---

## 2. User Guide (Host & Attendees)

### 2.1 Installing & Starting the Application

**Repository**: [https://github.com/Gheorghe-dev/Prezenta_facultate](https://github.com/Gheorghe-dev/Prezenta_facultate)

#### First-Time Installation from GitHub

```bash
git clone https://github.com/Gheorghe-dev/Prezenta_facultate.git
cd Prezenta_facultate
npm install
cp .env.example .env
cp prisma/template.db prisma/dev.db
npx prisma generate
npm run build
```

For public QR check-in from student phones, place `cloudflared` on your system `PATH` (for example via `winget install Cloudflare.cloudflared` on Windows or `brew install cloudflared` on macOS) or copy `cloudflared.exe` into `bin/cloudflared.exe`. See [TUTORIAL.md](TUTORIAL.md) for full step-by-step installation instructions.

#### Starting the Application

1. Double-click **Attendly** (`C:\Users\Alex\Desktop\Attendly.lnk` or `Attendly.lnk` in the project folder), or run `Start-Attendly.bat` (`npm run start:internet`).
2. `Start-Attendly.bat` runs `node scripts\start-internet.js`, which:
   - Verifies `.env` and `prisma/dev.db` exist (initializing `dev.db` from `prisma/template.db` if missing).
   - Scans ports `3000..3025` for an existing Attendly instance (`service === "attendly"` on `/api/health`). If found, it opens that URL in the browser immediately; otherwise it selects the first port free on both `127.0.0.1` and `0.0.0.0` (for example, `3001` if port `3000` is occupied by another service).
   - Launches Next.js (`next start` if `.next/BUILD_ID` exists, otherwise `next dev`).
   - Launches `bin/cloudflared.exe` to create a public `https://*.trycloudflare.com` URL and registers it via `POST /api/tunnel`.
   - Opens `http://localhost:<port>` in the default browser.
3. Keep the terminal window open while taking attendance; closing it or pressing `Ctrl+C` stops the server and tunnel cleanly.

### 2.2 Host Workspace (`/`)

The host page is a two-column workspace (`src/components/AttendanceApp.tsx`):

- **Top Header**:
  - **Attendly Logo**: Links back to `/`.
  - **Sheet Selector** (`<select>`): Appears when more than one sheet exists (in the top bar on `>= 640px` screens, or full-width above the title on `< 640px` mobile screens).
  - **New Sheet** button: Creates a fresh open attendance sheet (`POST /api/sheets`) and switches to it.
  - **Network Status Pill** (`NetworkStatusPill.tsx`): Shows whether **Any Wi-Fi** (Cloudflare tunnel) or **Local Wi-Fi** is active, with one-click **Copy Link** and **Open in New Tab** targeting the active `/attend/<token>` check-in URL.
  - **Theme Toggle** (`ThemeToggle.tsx`): Switches between light and dark themes.
- **Sheet Header & Actions**:
  - **Live Status Badge** (`LIVE` pulsing green or `CLOSED` muted) plus live summary counter (`N names · M checked`).
  - **Editable Sheet Title**: Click the pencil icon to rename the sheet inline (`Enter` or checkmark saves, `Escape` or `X` cancels).
  - **Close QR / Reopen QR**: Toggles `status` between `"open"` and `"closed"` (`PATCH /api/sheets/[id]`). When closed, new QR scans are rejected.
  - **Clear / Delete**: Clears the only sheet (creating a fresh empty default sheet automatically) or deletes the selected sheet (`DELETE /api/sheets/[id]`).
  - **Export Excel (.xlsx)**: Downloads the active sheet as `<slug>-YYYY-MM-DD.xlsx` with a loading spinner and toast confirmation.
  - **Export All (.xlsx)**: Visible whenever `sheets.length > 1`; downloads every sheet as a separate tab inside `attendly-all-sheets-YYYY-MM-DD.xlsx`.
- **Left Column — Excel-Style Attendance Table**:
  - **Toolbar**: Includes **Filter names…** search box (shown when rows exist) and **Add name manually…** quick-add form (`POST /api/sheets/[id]/attendees`).
  - **Columns**:
    - `#`: Original registration row number (preserved even when filtering).
    - `A — Name`: Attendee name with inline edit (`Pencil` icon).
    - `B — Checked`: Interactive checkbox per row (clicking either the checkbox or anywhere in the `B` cell toggles it) plus a header **Toggle all checkboxes** box (`checkAll`).
    - `C — Time`: Registration timestamp (hidden on narrow mobile screens `< 640px` for clean fit).
    - **Actions**: Row edit (`Pencil`) and delete (`Trash2`).
- **Right Column — QR Code Card**:
  - Displays the scannable QR image encoding the active sheet's `/attend/<token>` URL.
  - **Fullscreen**: Opens `QRProjectionModal.tsx` with a large high-contrast QR tile, live registration counter, latest 5 check-in names, copyable direct link, and browser Fullscreen toggle (`Esc` closes).
  - **Copy Link**: Copies the check-in URL using `copyToClipboard` (works on both HTTPS and non-HTTPS LAN origins).

### 2.3 Attendee Scan Flow (`/attend/[token]`)

1. Person scans the QR code on their phone (opening `https://*.trycloudflare.com/attend/<token>` or `http://<lan-ip>:<port>/attend/<token>`).
2. The page fetches `GET /api/attend/[token]` and displays the sheet title.
   - If the token is invalid, it renders an **Invalid QR Code** card.
   - If the sheet is closed, it renders **Registration Closed**.
   - On transient network failure, it offers a **Try Again** button.
3. The person types their **Name** (`1–120` characters, must contain at least one letter, cannot start with `=`, `+`, `-`, `@`) and taps **Register Attendance**.
4. `POST /api/attend/[token]` validates the name, checks case-insensitively for duplicates in a transaction, saves the `Attendee` with `checked: false`, and shows **Attendance Registered!** (or **Already Registered** if already on the sheet).
5. A **Register another name** link resets the form if multiple people share a device.

---

## 3. Architecture & Data Flow Diagrams

### 3.1 Startup, Port Resolution & Tunnel Initialization

```text
Attendly.lnk / Start-Attendly.bat
  │
  ▼
scripts/start-internet.js
  ├─► ensurePrerequisites() ──► copy .env.example -> .env; copy template.db -> dev.db
  ├─► resolveAttendlyPort(3000..3025)
  │     ├─ Check GET /api/health -> { ok: true, service: "attendly" } (reuse if running)
  │     └─ Else bind-test 127.0.0.1 + 0.0.0.0 to pick first free port (e.g. 3001)
  ├─► spawn Next.js server (PORT=<port>, DATABASE_URL=file:./dev.db)
  │     └─ Poll /api/health until ready -> open http://localhost:<port>
  └─► spawn bin/cloudflared.exe (tunnel --url http://127.0.0.1:<port>)
        └─ Capture https://*.trycloudflare.com -> write .tunnel_url + POST /api/tunnel
```

### 3.2 Real-Time QR Check-In & Host Sync

```text
Phone Browser (/attend/[token])              Host Browser (/)
  │                                            │
  │ POST /api/attend/[token] { name }          │ EventSource /api/sheets/[id]/stream
  ▼                                            │ (pushes every 2s; HTTP poll fallback
[Rate Limit + validateAttendeeName]            │  runs only when SSE is disconnected)
  │                                            │
  ▼                                            ▼
Prisma Transaction (SQLite dev.db) ──────► mergeIncomingAttendees()
  └─ INSERT Attendee (checked=false)           ├─ Guards pending toggle/delete/bulk refs
                                               ├─ Skips re-render if snapshot unchanged
                                               └─ Highlights & toasts new names
```

### 3.3 Excel `.xlsx` Export Pipeline

```text
GET /api/sheets/[id]/export  (or GET /api/sheets/export)
  │
  ▼
ExcelJS Workbook
  ├─ One worksheet per sheet (unique <=31-char sanitized tab names)
  ├─ Frozen header row (#0F1B2D navy fill, white bold text)
  ├─ Columns: A=Name (safeExcelText), B=Checked (boolean), C=Registered At
  ├─ Alternating zebra row shading (#F8FAFC) + thin borders + AutoFilter A1:C1
  │
  ▼ Raw .xlsx Buffer
JSZip Post-Processor (injectExcelCheckboxes)
  ├─ Add xl/featurePropertyBag/featurePropertyBag.xml (Checkbox + XFControls + XFComplement)
  ├─ Register override in [Content_Types].xml
  ├─ Register relationship in xl/_rels/workbook.xml.rels
  └─ Clone each distinct Column B <xf> style in xl/styles.xml (preserving zebra fill),
     attach <xfpb:xfComplement i="0"/>, and point B2..B(n+1) cells to cloned styles
  │
  ▼
HTTP 200 (application/vnd.openxmlformats-officedocument.spreadsheetml.sheet)
```

### 3.4 Public Tunnel Security Boundary

```text
Incoming Request
  │
  ├──► Host / Local LAN (localhost, 127.0.0.1, 192.168.x.x)
  │      ├─ GET /                 -> AttendanceApp (full host UI)
  │      ├─ /api/sheets/**        -> Allowed (host management + Excel export)
  │      ├─ /api/attendees/**     -> Allowed (checkbox toggle, edit, delete)
  │      └─ POST /api/tunnel      -> Allowed ONLY if isLoopbackRequest() === true
  │
  └──► Public Cloudflare Tunnel (cf-ray / cf-connecting-ip / *.trycloudflare.com)
         ├─ GET /                 -> Redirect 307 to latest open /attend/<token> (or Closed card)
         ├─ /attend/[token]       -> Allowed (public check-in page)
         ├─ /api/attend/[token]   -> Allowed (rate-limited public check-in API)
         ├─ /api/health           -> Allowed
         └─ /api/sheets/**, /api/attendees/**, /api/tunnel -> 403 Forbidden (src/middleware.ts)
```

---

## 4. Complete Project Directory Map

```text
Attendly-main/
├── .env                              # Active runtime environment (DATABASE_URL=file:./dev.db, gitignored)
├── .env.example                      # Minimal environment template
├── .eslintrc.json                    # ESLint config (next/core-web-vitals + typescript)
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md             # Bug report issue template
│   │   └── feature_request.md        # Feature request issue template
│   ├── pull_request_template.md      # Pull request checklist template
│   └── workflows/
│       └── ci.yml                    # GitHub Actions CI (lint, test, build)
├── .gitignore                        # Git ignore rules
├── ATTENDLY_DOCUMENTATION.md         # Full technical & user Markdown documentation
├── ATTENDLY_DOCUMENTATION.pdf        # Styled PDF documentation
├── Attendly.lnk                      # Local Windows shortcut -> Start-Attendly.bat (gitignored)
├── CHANGELOG.md                      # Version release history
├── CONTRIBUTING.md                   # Contribution guidelines & PR workflow
├── LICENSE                           # MIT License
├── README.md                         # Project overview & quick-start guide
├── SECURITY.md                       # Security policy & threat-model summary
├── Start-Attendly.bat                # Windows batch entrypoint
├── TUTORIAL.md                       # Step-by-step host, student & Windows setup tutorial
├── attendly.ico                      # Application icon for Windows shortcuts
├── jest.config.js                    # Jest configuration (next/jest, ts paths)
├── jest.setup.js                     # Jest setup (@testing-library/jest-dom)
├── next-env.d.ts                     # Next.js TypeScript ambient types
├── next.config.mjs                   # Standalone build + security HTTP headers
├── package.json                      # Dependencies & NPM scripts
├── package-lock.json                 # Locked dependency graph
├── postcss.config.mjs                # PostCSS Tailwind plugin
├── tailwind.config.ts                # Academic palette, fonts, radii, shadows
├── tsconfig.json                     # TypeScript compiler options
├── bin/
│   └── cloudflared.exe               # Cloudflare Tunnel binary (gitignored; local or system PATH)
├── prisma/
│   ├── schema.prisma                 # SQLite schema (AttendanceSheet, Attendee)
│   ├── seed.ts                       # Creates default sheet if DB is empty
│   ├── template.db                   # Clean pre-pushed SQLite template database
│   └── dev.db                        # Working local SQLite database
├── public/
│   └── emblem.png                    # App emblem image
├── scripts/
│   ├── create-shortcuts.js           # Creates Attendly.lnk on Desktop & project root
│   └── start-internet.js             # Port resolver, Next.js launcher, tunnel manager
├── src/
│   ├── middleware.ts                 # Blocks host-only APIs over public Cloudflare tunnel
│   ├── app/
│   │   ├── error.tsx                 # Global React error boundary
│   │   ├── favicon.ico               # Favicon
│   │   ├── globals.css               # CSS variables (light & dark themes) + base styles
│   │   ├── icon.png                  # App icon
│   │   ├── layout.tsx                # Root HTML layout, fonts, ThemeProvider, Toaster
│   │   ├── not-found.tsx             # 404 page
│   │   ├── page.tsx                  # Host UI locally; redirects to /attend/<token> over tunnel
│   │   ├── attend/[token]/page.tsx   # Mobile QR check-in page (name input + confirmation)
│   │   └── api/
│   │       ├── health/route.ts       # Service identity & SQLite health probe
│   │       ├── tunnel/route.ts       # Tunnel status GET & loopback-only POST
│   │       ├── attend/[token]/route.ts       # Public sheet metadata GET & check-in POST
│   │       ├── attendees/[id]/route.ts       # Toggle checkbox / rename PATCH & DELETE
│   │       └── sheets/
│   │           ├── route.ts          # List/auto-create sheets GET & create sheet POST
│   │           ├── export/route.ts   # Multi-sheet .xlsx download
│   │           └── [id]/
│   │               ├── route.ts      # Sheet detail GET, update/checkAll PATCH, DELETE
│   │               ├── attendees/route.ts    # Host manual add attendee POST
│   │               ├── export/route.ts       # Single-sheet .xlsx download
│   │               ├── qr/route.ts           # QR PNG + public/LAN URLs GET
│   │               └── stream/route.ts       # SSE live updates GET
│   ├── components/
│   │   ├── AttendanceApp.tsx         # Main single-page host sheet & QR controller
│   │   ├── QRProjectionModal.tsx     # Fullscreen projector overlay
│   │   ├── ThemeProvider.tsx         # next-themes wrapper
│   │   ├── branding/Logo.tsx         # Attendly emblem + wordmark
│   │   ├── shell/
│   │   │   ├── NetworkStatusPill.tsx # Tunnel/LAN badge + Copy Link + Open button
│   │   │   └── ThemeToggle.tsx       # Sun/Moon theme switcher
│   │   └── ui/
│   │       ├── Button.tsx            # CVA button with loading spinner state
│   │       ├── Card.tsx              # Card surface primitives
│   │       └── LiveBadge.tsx         # LIVE / CLOSED status pill
│   └── lib/
│       ├── db-init.ts                # Self-healing SQLite DDL bootstrap
│       ├── excel.ts                  # Validation, formula safety, single/multi .xlsx + checkboxes
│       ├── prisma.ts                 # Global PrismaClient singleton
│       ├── qrcode.ts                 # Tunnel/LAN URL selection + QR image generation
│       ├── rate-limit.ts             # Bounded sliding-window per-IP rate limiter
│       ├── request-guard.ts          # Public tunnel vs loopback request detection
│       └── utils.ts                  # cn(), date/time formatters, copyToClipboard()
└── tests/
    ├── excel.test.ts                 # Name validation, sheet naming, single/multi .xlsx XML tests
    ├── qrcode.test.ts                # QR generation, URL priority, private IP & port tests
    └── security-and-rate-limit.test.ts # Tunnel/loopback guard & rate limiter tests
```

---

## 5. Database Schema & Initialization

### 5.1 Prisma Schema (`prisma/schema.prisma`)

Attendly uses SQLite (`provider = "sqlite"`) with two relational models and cascading deletes:

#### `AttendanceSheet`

| Column | Type | Default / Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `String` | `@id @default(cuid())` | Internal sheet identifier used by host APIs |
| `title` | `String` | Required (`1..120` chars) | Display title & worksheet tab name |
| `token` | `String` | `@unique @default(cuid())` | Public unguessable token embedded in `/attend/<token>` QR URLs |
| `status` | `String` | `"open"` (`"open"` or `"closed"`) | Controls whether `/attend/[token]` accepts new names |
| `createdAt` | `DateTime` | `@default(now())` | Creation timestamp (indexed) |
| `attendees` | `Attendee[]` | Relation (`onDelete: Cascade`) | All registered people on this sheet |

Indexes: `@@index([status])`, `@@index([createdAt])`.

#### `Attendee`

| Column | Type | Default / Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `String` | `@id @default(cuid())` | Unique attendee row identifier |
| `sheetId` | `String` | Foreign key to `AttendanceSheet.id` | Parent sheet (`onDelete: Cascade`) |
| `name` | `String` | Required | Normalized attendee name |
| `checked` | `Boolean` | `false` | Checkbox state shown in UI and exported to Excel |
| `createdAt` | `DateTime` | `@default(now())` | Registration timestamp (ordered ascending in table & Excel) |

Indexes: `@@index([sheetId])`, `@@index([createdAt])`.

### 5.2 Singleton Client & Self-Healing DDL (`src/lib/prisma.ts`, `src/lib/db-init.ts`)

- **`src/lib/prisma.ts`**: Reuses a single `PrismaClient` instance via `globalThis` across Next.js hot reloads and triggers `ensureDatabaseSchema(prisma)` on module load.
- **`src/lib/db-init.ts`**: `ensureDatabaseSchema(prisma)` caches an initialization promise (`initPromise`), checks `sqlite_master` for `name='AttendanceSheet'`, and executes `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` statements if the tables do not exist yet. If initialization fails (for example, during a build step without `DATABASE_URL`), `initPromise` is reset to `null` so runtime calls can retry cleanly.

---

## 6. Complete Backend & API Reference

All routes except `/api/tunnel` call `await ensureDatabaseSchema(prisma)` before touching Prisma, and routes under `/api/sheets/**`, `/api/attendees/**`, and `/api/tunnel` are protected from public Cloudflare tunnel requests by `src/middleware.ts`.

### 6.1 Health & Tunnel Routes

| Method & Path | Access | Request / Query | Response & Status Codes |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | Public | None | `200` `{ ok: true, service: "attendly", db: "ok", uptimeMs }` or `503` if SQLite query fails. Used by `start-internet.js` to positively identify Attendly vs other apps on the same machine. |
| `GET /api/tunnel` | Host / LAN only (`403` over tunnel) | None | `200` `{ tunnelUrl, lanUrl, localUrl, bestUrl, isWorldwide, mode }`. Port is derived dynamically from the `Host` header via `extractPortFromHost`. |
| `POST /api/tunnel` | Loopback only (`403` otherwise) | `{ url: string / null }` | Validates `http:` or `https:` URL protocol; stores in memory (`setMemoryTunnelUrl`) and returns `200` `{ success: true, url }`, or `400` on invalid URL/protocol. |

### 6.2 Attendance Sheet Routes (Host-Only)

| Method & Path | Request Body | Behavior & Responses |
| :--- | :--- | :--- |
| `GET /api/sheets` | None | Lists all sheets ordered by `createdAt desc` with `_count.attendees`. If zero sheets exist, automatically creates `"Attendance — DD/MM/YYYY"` (`status: "open"`) and returns `[created]`. |
| `POST /api/sheets` | `{ title?: string }` | Creates a new open sheet (truncated to `120` chars, defaults to today's date title) and returns `201`. |
| `GET /api/sheets/[id]` | None | Returns the sheet with `attendees` ordered by `createdAt asc` (or `404`). |
| `PATCH /api/sheets/[id]` | `{ title?: string, status?: "open" / "closed", checkAll?: boolean }` | Updates title/status and/or bulk-updates `checked` on every `Attendee` belonging to `sheetId`. Returns updated sheet + attendees (`200`), or `404`. |
| `DELETE /api/sheets/[id]` | None | Deletes the sheet and cascades all attendees (`200 { success: true }`, or `404`). |
| `GET /api/sheets/[id]/qr` | None | Returns `200` `{ qr, url, lanUrl, isWorldwide, baseUrl }`, where `qr` is a base64 PNG data URL encoding `url`. |
| `GET /api/sheets/[id]/stream` | None | Returns a `text/event-stream` (`Cache-Control: no-cache, no-transform, no-store`, `X-Accel-Buffering: no`) sending `: connected` immediately, an immediate initial snapshot, and `{ status, title, attendees }` every `2000ms` until aborted. |
| `GET /api/sheets/[id]/export` | None | Builds a single-tab `.xlsx` workbook via `buildAttendanceExcel` and returns it with `Content-Disposition: attachment; filename="<slug>-YYYY-MM-DD.xlsx"` and `X-Content-Type-Options: nosniff`. |
| `GET /api/sheets/export` | None | Queries all sheets (`createdAt asc`) and their attendees (`createdAt asc`), builds a multi-tab `.xlsx` via `buildAllSheetsExcel`, and returns `attendly-all-sheets-YYYY-MM-DD.xlsx` with `X-Content-Type-Options: nosniff`. |
| `POST /api/sheets/[id]/attendees` | `{ name: string, checked?: boolean }` | Host manual add. Validates name with `validateAttendeeName` (`400` if invalid), runs an atomic `$transaction` case-insensitive duplicate check (`409` if already on sheet), and returns `201` with created `Attendee`. |

### 6.3 Individual Attendee & Public Check-In Routes

| Method & Path | Access | Request Body | Behavior & Responses |
| :--- | :--- | :--- | :--- |
| `PATCH /api/attendees/[id]` | Host-only | `{ checked?: boolean, name?: string }` | Toggles checkbox and/or validates + renames attendee (checking siblings in the same sheet for case-insensitive duplicates -> `409`). Returns `200` updated `Attendee`, `400`, `404`, or `409`. |
| `DELETE /api/attendees/[id]` | Host-only | None | Deletes attendee by `id` (`200 { success: true }`, or `404`). |
| `GET /api/attend/[token]` | Public | None | Looks up sheet by `token` (fallback `id`). Returns `200 { id, title, status }` or `404 { code: "NOT_FOUND" }`. |
| `POST /api/attend/[token]` | Public | `{ name: string }` | Rate-limited (`120` requests / `60s` per client IP via `cf-connecting-ip` or `x-forwarded-for`). Validates name (`400 NAME_REQUIRED`), checks sheet existence (`404 NOT_FOUND`) and open status (`403 SESSION_CLOSED`), and inside `prisma.$transaction` returns `200 ALREADY_REGISTERED` if a case-insensitive match already exists, or creates a new `Attendee` (`checked: false`) and returns `201 SUCCESS`. |

---

## 7. Core Libraries Deep Dive (`src/lib/`)

### 7.1 Excel Export & Native Checkbox Injection (`src/lib/excel.ts`)

`src/lib/excel.ts` handles both input validation and OpenXML `.xlsx` generation.

#### Name Validation & Formula-Injection Protection

- `normalizeAttendeeName(raw)`: Strips ASCII control characters (`\u0000-\u001F`, `\u007F`) and zero-width Unicode characters (`\u200B-\u200D`, `\uFEFF`), trims ends, and collapses internal whitespace runs into single spaces.
- `validateAttendeeName(raw)`: Requires a string of length `1..120`, rejects leading spreadsheet formula triggers (`=`, `+`, `-`, `@`), and requires at least one Unicode letter (`/\p{L}/u`) so inputs like `"12345"` or `"---"` are rejected while international names (e.g., `"Ștefan-Alexandru Î."`) pass.
- `safeExcelText(value)`: Prefixes any legacy string starting with `=`, `+`, `-`, or `@` with a single quote (`'`) before writing to Excel.
- `sanitizeSheetName(name)` & `makeUniqueSheetNames(titles)`: Removes illegal Excel tab characters (`\ / * ? : [ ]`), defaults blank names to `"Attendance"`, caps names at 31 characters, and resolves case-insensitive tab collisions (`"Session A"`, `"Session A (2)"`, ...).

#### How Native Clickable Checkboxes Work in `.xlsx`

`ExcelJS` does not natively emit Excel 365's in-cell checkbox metadata. Therefore, `populateWorksheet` writes standard boolean values (`true` / `false`) into Column B (`Checked`), and `injectExcelCheckboxes(buffer, sheetRowCounts)` post-processes the `.xlsx` ZIP archive using `JSZip`:

1. **Adds `xl/featurePropertyBag/featurePropertyBag.xml`**:

```xml
<FeaturePropertyBags xmlns="http://schemas.microsoft.com/office/spreadsheetml/2022/featurepropertybag">
  <bag type="Checkbox"/>
  <bag type="XFControls">
    <bagId k="CellControl">0</bagId>
  </bag>
  <bag type="XFComplement">
    <bagId k="XFControls">1</bagId>
  </bag>
  <bag type="XFComplements" extRef="XFComplementsMapperExtRef">
    <a k="MappedFeaturePropertyBags">
      <bagId>2</bagId>
    </a>
  </bag>
</FeaturePropertyBags>
```

2. **Registers Content Type & Workbook Relationship**:
   - Inserts `<Override PartName="/xl/featurePropertyBag/featurePropertyBag.xml" ContentType="application/vnd.ms-excel.featurepropertybag+xml"/>` into `[Content_Types].xml`.
   - Appends `<Relationship Id="rIdN" Type="http://schemas.microsoft.com/office/2022/11/relationships/FeaturePropertyBag" Target="featurePropertyBag/featurePropertyBag.xml"/>` to `xl/_rels/workbook.xml.rels`.

3. **Clones Column B Cell Styles Without Breaking Zebra Shading**:
   - Parses `<cellXfs>...</cellXfs>` inside `xl/styles.xml`.
   - Scans Column B data cells (`r="B2"` through `r="B{rowCount+1}"`) across every populated worksheet (`xl/worksheets/sheet1.xml`, `sheet2.xml`, ...).
   - For each distinct original `s="idx"` encountered on Column B (for example, white even rows vs `#F8FAFC` odd zebra rows), clones `<xf>` once via `styleMap`, attaches the `xfComplement` extension (shown below), and rewrites `B2..B(n+1)` cells to reference the cloned checkbox style index while leaving headers (`B1`) and Columns A & C untouched.
   - Updates `<cellXfs count="...">` with the new total style count and repacks the archive with `DEFLATE` compression.

```xml
<extLst>
  <ext uri="{C7286773-470A-42A8-94C5-96B5CB345126}" xmlns:xfpb="http://schemas.microsoft.com/office/spreadsheetml/2022/featurepropertybag">
    <xfpb:xfComplement i="0"/>
  </ext>
</extLst>
```

### 7.2 QR & Network URL Resolution (`src/lib/qrcode.ts`)

`pickBaseUrl(forceOrigin)` selects the best base URL encoded into QR codes in strict priority order:
1. Active worldwide Cloudflare tunnel URL (`memoryTunnelUrl`, `PUBLIC_TUNNEL_URL`/`TUNNEL_URL`, or `.tunnel_url` / `os.tmpdir()/.attendly_tunnel` when `NODE_ENV !== 'test'`).
2. Public `APP_URL` environment variable (if not `localhost` / `127.0.0.1`).
3. Non-localhost `forceOrigin` from the incoming HTTP request.
4. Primary LAN IPv4 address (`getLocalIpAddress()`, prioritizing Wi-Fi/WLAN adapters and skipping virtual interfaces like Docker/WSL/VirtualBox) combined with the active port from `extractPortFromHost(forceOrigin)`.
5. Localhost fallback (`http://localhost:${process.env.PORT || '3000'}`).

`generateQRCodeDataURL(url)` produces a `640px`-wide black-on-white PNG data URL with `errorCorrectionLevel: 'M'` and `margin: 4`.

### 7.3 Request Guards (`src/lib/request-guard.ts`)

- `isPublicTunnelRequest(headers)`: Returns `true` if `cf-ray` or `cf-connecting-ip` headers exist, or if the hostname in `host` or `x-forwarded-host` ends with `.trycloudflare.com`.
- `isLoopbackRequest(headers)`: Returns `true` only when `isPublicTunnelRequest` is `false`, any `x-forwarded-for` header starts with `127.0.0.1`, `::1`, or `::ffff:127.0.0.1`, and the `host` hostname is `localhost`, `127.0.0.1`, or `[::1]`.

### 7.4 Rate Limiting & Utilities (`src/lib/rate-limit.ts`, `src/lib/utils.ts`)

- `checkRateLimit(ip, limit = 20, windowMs = 60000)`: Sliding-window in-memory limiter with a `MAX_TRACKED_IPS = 10000` FIFO eviction cap and an `.unref()`ed 5-minute cleanup interval so Node processes and Jest exit cleanly.
- `copyToClipboard(text)`: Attempts `navigator.clipboard.writeText(text)` first, then falls back to an offscreen `<textarea>` + `document.execCommand('copy')` so copying works reliably on non-HTTPS LAN URLs (`http://192.168.x.x:3001`).

---

## 8. Frontend Pages, Components & State Management

### 8.1 App Router Pages & Middleware

- **`src/middleware.ts`**: Intercepts `/api/sheets/:path*`, `/api/attendees/:path*`, and `/api/tunnel`. Any request matching `isPublicTunnelRequest(req.headers)` receives `403 { error: "Forbidden: host-only endpoint." }`.
- **`src/app/layout.tsx` & `src/app/globals.css`**: Configures Google Fonts (`Inter`, `Fraunces`, `JetBrains Mono`), `ThemeProvider` (`class`-based dark/light mode), `Toaster` (Sonner bottom-right), and semantic CSS variables (`--background`, `--card`, `--accent`, `--success`, `--danger`, etc.).
- **`src/app/page.tsx`**: Server component (`force-dynamic`). Checks `isPublicTunnelRequest(headers())`:
  - Over a public tunnel, queries the most recent `open` `AttendanceSheet` and issues `redirect('/attend/' + openSheet.token)` (or renders a **No Open Attendance Session** card if none is open).
  - Locally/on LAN, renders `<AttendanceApp />`.
- **`src/app/attend/[token]/page.tsx`**: Mobile-first check-in page with loading spinner, invalid-QR state, network-error retry button, closed-session state, name form, haptic vibration feedback (`navigator.vibrate([40, 50, 40])` when supported), confirmation card, and **Register another name** reset.
- **`src/app/error.tsx` & `src/app/not-found.tsx`**: Branded error boundary (with **Try Again** + **Home**) and 404 page linking back to `/`.

### 8.2 Host Workspace (`src/components/AttendanceApp.tsx`)

Key engineering details inside `AttendanceApp`:

- **Real-time SSE + Conditional Fallback Polling**:
  - Opens `EventSource('/api/sheets/${sheetId}/stream')` for the active sheet.
  - Tracks `sseConnectedRef.current`: the 3-second HTTP polling fallback only fires when SSE is disconnected, avoiding duplicate SQLite queries while SSE is healthy. Also refreshes immediately on window `focus`.
- **Race-Condition & Flicker Protection**:
  - `activeSheetIdRef`: Discards late async fetches or SSE payloads belonging to a previously selected sheet so switching sheets never triggers false registration toasts or overwrites state.
  - `pendingToggleIds`: Prevents concurrent SSE frames from reverting an optimistic single-checkbox toggle while `PATCH /api/attendees/[id]` is in flight.
  - `pendingBulkCheck`: Protects optimistic **Toggle all** changes during `PATCH /api/sheets/[id]`.
  - `pendingDeleteIds`: Prevents deleted rows from briefly reappearing if an SSE snapshot was already in transit.
  - `savingTitleRef` & `savingAttendeeIdRef`: Prevents duplicate `PATCH` requests when pressing `Enter` followed by `onBlur`.
  - **No-op Diff Guard**: `mergeIncomingAttendees` compares `status`, `title`, and every `(id, name, checked)` tuple; if unchanged, it returns the previous state reference (`return prev`) to skip unnecessary React re-renders.
- **Blob Download Handler (`downloadExcelFromApi`)**: Fetches `/api/sheets/${id}/export` or `/api/sheets/export` with `{ cache: 'no-store' }`, parses the `Content-Disposition` filename, triggers a temporary object-URL download, revokes the URL, and displays a success/error toast.

### 8.3 Supporting Components

- **`src/components/QRProjectionModal.tsx`**: Fullscreen modal with `fullscreenchange` listener (keeps Maximize/Minimize icon synced if user exits via `Esc`), idle-fade header controls (timer cleaned up on unmount), `min(42vh, 72vw)` responsive QR sizing on stacked viewports and `min(58vh, 42vw)` on desktop, live counter, and latest 5 check-in names.
- **`src/components/shell/NetworkStatusPill.tsx`**: Displays **Any Wi-Fi** or **Local Wi-Fi** status with the active host/port, backs off `/api/tunnel` polling from `3s` to `20s` once tunnel is active (or after 10 polls), and copies/opens `scanUrl || baseAccessUrl`.
- **`src/components/ui/{Button,Card,LiveBadge}.tsx`**, **`ThemeToggle.tsx`**, **`Logo.tsx`**: Reusable design-system primitives.

---

## 9. Launcher, Shortcuts & Configuration

### 9.1 `scripts/start-internet.js` & `Start-Attendly.bat`

`Start-Attendly.bat` runs `node scripts\start-internet.js` from the repository directory. `start-internet.js` handles:

1. **Prerequisite Bootstrap (`ensurePrerequisites`)**: Copies `.env.example` -> `.env` and `prisma/template.db` -> `prisma/dev.db` if missing, falling back to `npx prisma db push --skip-generate`.
2. **Tunnel State Cleanup (`cleanAllTunnelFiles`)**: Deletes stale `.tunnel_url` files before starting.
3. **Smart Port Resolution (`resolveAttendlyPort`)**:
   - Scans `3000..3025` for an active Attendly server (`checkAttendlyHealth` validates HTTP 200 JSON with `ok === true && service === 'attendly'`). This prevents collisions with unrelated local apps that also expose `/api/health` on port `3000`.
   - If not running, tests `testBind(p, '127.0.0.1')` and `testBind(p, '0.0.0.0')` (both are checked because Windows permits `0.0.0.0` binding even when `127.0.0.1` is occupied) and starts Next.js (`next start` if `.next/BUILD_ID` exists, else `next dev`) on that free port.
4. **Cloudflare Tunnel Launch (`resolveCloudflaredBin`, `startCloudflareTunnel`)**:
   - Validates `bin/cloudflared.exe` (size `> 1,000,000` bytes and `'MZ'` PE header on Windows so Git LFS stubs are never executed, with fallback copy from `%LOCALAPPDATA%\Programs\Attendly\resources\bin\cloudflared.exe`, and fallback detection of `where cloudflared` / `which cloudflared` on system `PATH`).
   - Spawns `cloudflared tunnel --url http://127.0.0.1:<port> --no-autoupdate --protocol http2`, captures `https://*.trycloudflare.com`, writes `.tunnel_url`, and notifies the local Next.js server via `POST http://127.0.0.1:<port>/api/tunnel`.
5. **Graceful Shutdown**: On `SIGINT` / `SIGTERM`, cleans tunnel files and kills only its own `tunnel` and `serverProc` child processes.

### 9.2 `scripts/create-shortcuts.js`

Generates `Attendly.lnk` on both the user's Windows Desktop (`WshShell.SpecialFolders("Desktop")`) and the workspace root, targeting `Start-Attendly.bat` with `attendly.ico,0` and cleaning up obsolete shortcut files.

### 9.3 Build & Config Files

- **`next.config.mjs`**: Enables `output: 'standalone'`, `reactStrictMode: true`, `poweredByHeader: false`, `compress: true`, and security headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), geolocation=(), microphone=()`).
- **`tailwind.config.ts`**: Defines the warm paper/navy/gold/emerald color tokens mapped to CSS variables, `Fraunces` / `Inter` / `JetBrains Mono` font stacks, and border radii.
- **`tsconfig.json`**: Strict TypeScript with `@/*` mapped to `./src/*`.
- **`jest.config.js`**: Uses `next/jest` with `testEnvironment: 'node'`, `@/*` mapper, and `tests/**/*.test.ts`.

### 9.4 GitHub Repository & CI Workflow (`.github/workflows/ci.yml`)

- **Workflow trigger**: Runs automatically on every `push` and `pull_request` targeting `main` on `ubuntu-latest` with Node.js `20` and `DATABASE_URL=file:./template.db`.
- **Pipeline steps**:
  1. `npm ci` — installs locked dependencies from `package-lock.json`.
  2. `npx prisma generate` — generates Prisma Client for Linux/CI without mutating tracked files.
  3. `npm test` — executes the Jest suite (`tests/*.test.ts`).
  4. `npm run lint` — checks TypeScript/React lint rules via ESLint.
  5. `npm run build` — validates the full Next.js production build.
- **Repository governance files**: `.github/ISSUE_TEMPLATE/{bug_report,feature_request}.md`, `.github/pull_request_template.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, and `TUTORIAL.md`.

---

## 10. Security Model, Automated Tests & Troubleshooting

### 10.1 Security Summary

| Threat / Edge Case | Protection Implemented | Location |
| :--- | :--- | :--- |
| Public visitor accessing host sheet or APIs via Cloudflare tunnel | `403` on `/api/sheets/**`, `/api/attendees/**`, `/api/tunnel`; `/` redirects to open `/attend/<token>` | `src/middleware.ts`, `src/app/page.tsx`, `src/lib/request-guard.ts` |
| External caller hijacking QR base URL via `/api/tunnel` | `POST /api/tunnel` enforces `isLoopbackRequest` + `http:`/`https:` protocol | `src/app/api/tunnel/route.ts` |
| Spam / flood on public check-in endpoint | Per-IP sliding-window limit (`120` req / `60s`), bounded to `10,000` IPs | `src/lib/rate-limit.ts`, `src/app/api/attend/[token]/route.ts` |
| Excel CSV/formula injection (`=CMD()`, `+SUM()`, `@`, `-`) | Rejected at validation (`400`) and escaped with `'` in `safeExcelText` | `src/lib/excel.ts` |
| Concurrent duplicate check-in race | Atomic case-insensitive check inside `prisma.$transaction` | `src/app/api/attend/[token]/route.ts`, `src/app/api/sheets/[id]/attendees/route.ts` |
| Untrusted MIME sniffing on `.xlsx` downloads | `X-Content-Type-Options: nosniff` on export routes and global config | `next.config.mjs`, export routes |

### 10.2 Automated Test Suite (`npm test` — 3 Suites, 17 Tests)

| Test File | Coverage |
| :--- | :--- |
| `tests/excel.test.ts` | `normalizeAttendeeName` (whitespace & zero-width/control char stripping), `validateAttendeeName` (Unicode letters, empty/overlong/no-letter/formula rejections), `safeExcelText`, `sanitizeSheetName`, `makeUniqueSheetNames` (case-insensitive deduplication within 31 chars), `buildAttendanceExcel` (data, empty sheet, zebra-preserving `FeaturePropertyBag` + `xfComplement` XML), and `buildAllSheetsExcel` (multi-tab unique names + checkbox styles on all populated tabs). |
| `tests/qrcode.test.ts` | `generateQRCodeDataURL`, `getAttendanceUrl`, `isPrivateOrLocalUrl`, `pickBaseUrl` tunnel priority, and `extractPortFromHost`. |
| `tests/security-and-rate-limit.test.ts` | `isPublicTunnelRequest` (`trycloudflare.com`, `cf-ray`, `cf-connecting-ip`), `isLoopbackRequest` (`localhost`/`127.0.0.1`/`[::1]` vs LAN/proxy/tunnel), and `checkRateLimit` sliding-window enforcement. |

### 10.3 NPM Scripts Reference

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on `0.0.0.0:3000` |
| `npm run build` | Compile TypeScript & build production Next.js bundle |
| `npm start` | Start production Next.js server on `0.0.0.0:3000` |
| `npm test` | Run all Jest test suites |
| `npm run lint` | Run ESLint across the codebase |
| `npm run db:generate` | Regenerate Prisma Client from `prisma/schema.prisma` |
| `npm run db:seed` | Ensure a default `AttendanceSheet` exists in SQLite |
| `npm run shortcuts` | Recreate `Attendly.lnk` on Windows Desktop and workspace root |

### 10.4 Troubleshooting

- **QR codes show `Local Wi-Fi` instead of `Any Wi-Fi`**: Verify `cloudflared` is installed on your system `PATH` or `bin/cloudflared.exe` is the full ~53.9 MB binary (not a small stub), and outbound HTTPS/HTTP2 to `trycloudflare.com` is permitted.
- **Wrong app opens on `http://localhost:3000`**: Use the `Attendly.lnk` shortcut or `Start-Attendly.bat` (`scripts/start-internet.js`), which verifies `/api/health` returns `service: "attendly"` and automatically picks `3001+` if port `3000` is used by another program.
- **Database changes or reset**: Delete `prisma/dev.db` while the server is stopped; on next launch `Start-Attendly.bat` (or `ensureDatabaseSchema`) recreates a clean SQLite database automatically.
- **Checkboxes in older Excel versions / Google Sheets / LibreOffice**: Column B stores standard boolean `TRUE` / `FALSE` values alongside Excel 365's `FeaturePropertyBag` checkbox metadata. In Excel 365 (Desktop & Web), Column B renders as clickable checkboxes; in older spreadsheet viewers that lack 2022 `FeaturePropertyBag` support, Column B cleanly displays `TRUE` / `FALSE`.
