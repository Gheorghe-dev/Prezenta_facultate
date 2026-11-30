# Installation & Usage Tutorial

This step-by-step guide walks you through installing **Prezenta_facultate (Attendly)** from scratch, running your first QR attendance session, and exporting Excel sheets with clickable checkboxes.

---

## 1. Prerequisites

Make sure the host computer has:

1. **Node.js 20 LTS or newer** — Download from [nodejs.org](https://nodejs.org/). Verify in a terminal:
   ```bash
   node -v
   npm -v
   ```
2. **Git** — Download from [git-scm.com](https://git-scm.com/).
3. *(Optional)* **Cloudflare Tunnel (`cloudflared`)** — Needed only if participants will scan the QR code from **4G/5G mobile data** or a **different Wi-Fi network** than the host computer:
   - **Windows**: `winget install Cloudflare.cloudflared` (or place `cloudflared.exe` in `bin/cloudflared.exe`)
   - **macOS**: `brew install cloudflared`
   - **Linux**: Download the `cloudflared` binary from Cloudflare's official releases and make it executable (`chmod +x`).

> **Note:** If you do not install `cloudflared`, the app still works seamlessly on the same local Wi-Fi network using your computer's local IP address (for example `http://192.168.1.10:3000/attend/<token>`).

---

## 2. Clone & Install

### Windows (PowerShell)

```powershell
git clone https://github.com/Gheorghe-dev/Prezenta_facultate.git
cd Prezenta_facultate
npm install
Copy-Item .env.example .env
Copy-Item prisma\template.db prisma\dev.db
npm run build
```

### macOS / Linux (Bash/Zsh)

```bash
git clone https://github.com/Gheorghe-dev/Prezenta_facultate.git
cd Prezenta_facultate
npm install
cp .env.example .env
cp prisma/template.db prisma/dev.db
npm run build
```

*(Optional)* If you want to create a Windows Desktop shortcut (`Attendly.lnk`) that launches the app in one click:

```powershell
npm run shortcuts
```

---

## 3. Starting the App

### Method 1: Smart Launcher (Recommended)

- **Windows**: Double-click `Start-Attendly.bat` (or the Desktop shortcut created by `npm run shortcuts`).
- **Any OS**:
  ```bash
  node scripts/start-internet.js
  ```

What happens automatically:
1. Checks ports `3000..3025` and picks the first free port (so it won't conflict if port `3000` is already busy).
2. Starts the production Next.js server.
3. Starts `cloudflared` (if installed on `PATH` or in `bin/`) and prints both your **Public Scan URL** (`https://*.trycloudflare.com`) and your **Local PC URL** (`http://localhost:<port>`).
4. Opens the host sheet automatically in your browser.

### Method 2: Manual Server Start (Local Network Only)

```bash
npm run dev       # Development mode on http://localhost:3000
# or
npm start         # Production mode (requires `npm run build` first)
```

---

## 4. Running an Attendance Session

### On the Host Computer (`/`)

1. **Default Sheet**: On first launch, an open sheet (`Attendance — DD/MM/YYYY`) is created automatically.
2. **Rename Sheet**: Click the pencil icon next to the title, type a course or event name (e.g., `Laborator 3 — Fizica`), and press `Enter`.
3. **Project the QR Code**:
   - Click **Fullscreen** in the right-hand QR card to project a large QR code onto a classroom screen or monitor (`Esc` exits).
   - Or click **Copy Link** to share the check-in URL directly in chat.
4. **Live Updates & Checkboxes**:
   - As participants submit their names, each name appears in real time in the table (`#`, `A — Name`, `B — Checked`, `C — Time`).
   - Click the checkbox next to any name (or anywhere inside the `B — Checked` cell) to check/uncheck it.
   - Use the checkbox in the `B — Checked` header to check or uncheck everyone at once.
   - Use **Add name manually…** to add someone directly from your keyboard, the row pencil icon to fix a typo, or **Filter names…** to search large lists.
5. **Close or Reopen Registration**:
   - Click **Close QR** when check-in time ends so late scans are blocked with a **Registration Closed** message. Click **Reopen QR** to resume.
6. **Multiple Sheets**:
   - Click **New Sheet** in the top bar to start a fresh sheet for another class or group. Switch between sheets using the dropdown selector.

### On a Participant's Phone (`/attend/[token]`)

1. Open the phone camera and scan the QR code.
2. Type your **Full Name** (for example, `Popescu Andrei`).
3. Tap **Register Attendance**.
4. You will see **Attendance Registered!** with your name and timestamp. Scanning and submitting the same name again safely reports **Already Registered** without creating a duplicate row.

---

## 5. Exporting to Excel (`.xlsx`)

1. Click **Export Excel (.xlsx)** to download the active sheet (`<sheet-name>-YYYY-MM-DD.xlsx`).
2. If you have more than one sheet, click **Export All (.xlsx)** to download all sheets as separate tabs inside `attendly-all-sheets-YYYY-MM-DD.xlsx`.
3. Open the downloaded file in Microsoft Excel:
   - **Column A (`Name`)**: Attendee names.
   - **Column B (`Checked`)**: Real clickable checkboxes in Excel 365 (with underlying `TRUE` / `FALSE` boolean values for formulas like `=COUNTIF(B2:B50, TRUE)`).
   - **Column C (`Registered At`)**: Exact registration date and time.

---

## 6. Resetting or Backing Up Data

All sheets and names are stored locally in `prisma/dev.db`:

- **Backup**: Copy `prisma/dev.db` to a safe folder while the app is stopped.
- **Fresh start**: Stop the server and replace `prisma/dev.db` with `prisma/template.db` (or delete `prisma/dev.db` and restart).

---

## 7. Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| Top bar shows `Local Wi-Fi` instead of `Any Wi-Fi` | `cloudflared` was not found on `PATH` or in `bin/`. Install `cloudflared` and restart `Start-Attendly.bat` / `node scripts/start-internet.js`. |
| Phone on 4G/5G cannot open the QR link | Ensure the top bar says `Any Wi-Fi` (tunnel active). Without a tunnel, phones must be connected to the same Wi-Fi network as the host PC. |
| Port `3000` is already used by another app | Use `Start-Attendly.bat` or `node scripts/start-internet.js` — it automatically picks the next free port (`3001`, `3002`, etc.) and embeds that port in QR codes. |
| `prisma` client error after pulling updates | Run `npx prisma generate` and `npm run build`. |
