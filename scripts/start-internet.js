const { spawn, exec, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const os = require('os');

const TUNNEL_FILE = path.join(process.cwd(), '.tunnel_url');
const START_PORT = Number(process.env.PORT) || 3000;

function ensurePrerequisites() {
  const envPath = path.join(process.cwd(), '.env');
  const envExamplePath = path.join(process.cwd(), '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
    console.log('  [Setup] Initializing .env configuration...');
    fs.copyFileSync(envExamplePath, envPath);
  }

  const dbPath = path.join(process.cwd(), 'prisma', 'dev.db');
  const templatePath = path.join(process.cwd(), 'prisma', 'template.db');
  if (!fs.existsSync(dbPath)) {
    console.log('  [Setup] Initializing local database...');
    if (fs.existsSync(templatePath)) {
      try {
        fs.copyFileSync(templatePath, dbPath);
        console.log('  [Setup] Initialized database from template.');
      } catch {}
    }
    if (!fs.existsSync(dbPath)) {
      try {
        execSync('npx prisma db push --skip-generate', { stdio: 'inherit' });
      } catch {
        console.warn('  [Setup] Database initialization will proceed on startup.');
      }
    }
  }
}

ensurePrerequisites();

function cleanAllTunnelFiles() {
  try { if (fs.existsSync(TUNNEL_FILE)) fs.unlinkSync(TUNNEL_FILE); } catch {}
  try {
    const home = os.homedir();
    const tmp = os.tmpdir();
    const candidates = [
      path.join(tmp, '.attendly_tunnel'),
      path.join(home, '.attendly_tunnel'),
    ];
    if (process.platform === 'win32') {
      const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
      const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
      candidates.push(path.join(appData, 'Attendly', '.tunnel_url'));
      candidates.push(path.join(localAppData, 'Attendly', '.tunnel_url'));
    } else if (process.platform === 'darwin') {
      candidates.push(path.join(home, 'Library', 'Application Support', 'Attendly', '.tunnel_url'));
    } else {
      candidates.push(path.join(home, '.config', 'Attendly', '.tunnel_url'));
    }
    for (const c of candidates) {
      try { if (fs.existsSync(c)) fs.unlinkSync(c); } catch {}
    }
  } catch {}
}

cleanAllTunnelFiles();

function checkAttendlyHealth(port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return resolve(false);
      }
      let raw = '';
      res.on('data', (chunk) => {
        raw += chunk;
      });
      res.on('end', () => {
        try {
          const data = JSON.parse(raw);
          resolve(data?.ok === true && data?.service === 'attendly');
        } catch {
          resolve(false);
        }
      });
    });
    req.on('error', () => resolve(false));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function testBind(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
}

async function isPortCompletelyFree(port) {
  const loopbackFree = await testBind(port, '127.0.0.1');
  if (!loopbackFree) return false;
  return testBind(port, '0.0.0.0');
}

async function resolveAttendlyPort(startPort = 3000, maxTries = 25) {
  // 1. Reuse an already-running Attendly instance
  for (let p = startPort; p <= startPort + maxTries; p++) {
    if (await checkAttendlyHealth(p, 400)) {
      return { port: p, alreadyRunning: true };
    }
  }

  // 2. Otherwise pick the first completely free port
  for (let p = startPort; p <= startPort + maxTries; p++) {
    if (await isPortCompletelyFree(p)) {
      return { port: p, alreadyRunning: false };
    }
  }

  throw new Error(`No free port found between ${startPort} and ${startPort + maxTries}`);
}

let browserOpened = false;

function openLocalBrowser(port) {
  if (process.env.NO_OPEN_BROWSER === '1') return;
  if (browserOpened) return;
  browserOpened = true;
  const localUrl = `http://localhost:${port}`;
  let openCmd;
  if (process.platform === 'win32') {
    openCmd = `start "" "${localUrl}"`;
  } else if (process.platform === 'darwin') {
    openCmd = `open "${localUrl}"`;
  } else {
    openCmd = `xdg-open "${localUrl}" >/dev/null 2>&1 || sensible-browser "${localUrl}" >/dev/null 2>&1 || true`;
  }
  exec(openCmd, () => {});
}

function isValidBinary(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (stat.size < 1_000_000) return false;
    if (process.platform === 'win32') {
      const fd = fs.openSync(filePath, 'r');
      const buf = Buffer.alloc(2);
      fs.readSync(fd, buf, 0, 2, 0);
      fs.closeSync(fd);
      return buf.toString('ascii') === 'MZ';
    }
    return true;
  } catch {
    return false;
  }
}

function resolveCloudflaredBin() {
  const binName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const repoBin = path.join(__dirname, '..', 'bin', binName);
  if (isValidBinary(repoBin)) return repoBin;

  const localAppData = process.env.LOCALAPPDATA || '';
  const fallbackCandidates = [
    path.join(localAppData, 'Programs', 'Attendly', 'resources', 'bin', binName),
  ];

  for (const candidate of fallbackCandidates) {
    if (isValidBinary(candidate)) {
      try {
        fs.mkdirSync(path.dirname(repoBin), { recursive: true });
        fs.copyFileSync(candidate, repoBin);
        return repoBin;
      } catch {
        return candidate;
      }
    }
  }

  try {
    const whichCmd = process.platform === 'win32' ? 'where cloudflared' : 'which cloudflared';
    const found = execSync(whichCmd, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)[0]
      ?.trim();
    if (found && isValidBinary(found)) return found;
  } catch {}

  return null;
}

async function startServer(port) {
  console.log(`  Starting Attendly server on port ${port}...`);
  const isProd = fs.existsSync(path.join(process.cwd(), '.next', 'BUILD_ID'));
  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const args = isProd
    ? [nextBin, 'start', '-H', '0.0.0.0', '-p', String(port)]
    : [nextBin, 'dev', '-H', '0.0.0.0', '-p', String(port)];

  const serverProc = spawn(process.execPath, args, {
    cwd: process.cwd(),
    shell: false,
    stdio: 'ignore',
    windowsHide: true,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: process.env.DATABASE_URL || 'file:./dev.db',
    },
  });

  serverProc.on('error', (err) => {
    console.error('  ✗ Failed to start Next.js server:', err.message);
  });

  let ready = false;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    ready = await checkAttendlyHealth(port, 800);
    if (ready) break;
  }

  if (ready) {
    console.log(`  ✓ Attendly server is ready on http://localhost:${port}`);
    openLocalBrowser(port);
  } else {
    console.log('  ⚠ Server taking longer to start, continuing...');
  }

  return serverProc;
}

async function startCloudflareTunnel(serverProc, port) {
  console.log('  Connecting Cloudflare Quick Tunnel (for scanning from any Wi-Fi / 4G / 5G)...\n');

  const localBin = resolveCloudflaredBin();
  let tunnel;

  if (localBin) {
    if (process.platform !== 'win32') {
      try { fs.chmodSync(localBin, 0o755); } catch {}
    }
    tunnel = spawn(
      localBin,
      ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate', '--protocol', 'http2'],
      {
        shell: false,
        windowsHide: true,
      }
    );
  } else {
    console.warn('  ⚠ cloudflared binary not found; falling back to local Wi-Fi URL.');
    openLocalBrowser(port);
    return;
  }

  tunnel.on('error', (err) => {
    console.warn('  ⚠ Cloudflare tunnel unavailable:', err.message);
  });

  let tunnelUrl = null;
  let outputBuffer = '';

  function handleData(data) {
    outputBuffer += data.toString();
    const match = outputBuffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match && !tunnelUrl) {
      tunnelUrl = match[0];
      const candidatePaths = [
        TUNNEL_FILE,
        path.join(os.tmpdir(), '.attendly_tunnel'),
        path.join(os.homedir(), '.attendly_tunnel'),
      ];

      for (const p of candidatePaths) {
        try { fs.writeFileSync(p, tunnelUrl, 'utf-8'); } catch {}
      }

      try {
        const postData = JSON.stringify({ url: tunnelUrl });
        const req = http.request(
          `http://127.0.0.1:${port}/api/tunnel`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(postData),
            },
          },
          () => {}
        );
        req.on('error', () => {});
        req.write(postData);
        req.end();
      } catch {}

      console.log('\n  ╔══════════════════════════════════════════════════════════════════════╗');
      console.log('  ║                   ATTENDLY — QR ATTENDANCE ACTIVE                    ║');
      console.log('  ╚══════════════════════════════════════════════════════════════════════╝');
      console.log(`\n    🌍 PUBLIC SCAN URL:\n       ${tunnelUrl}\n`);
      console.log(`    💻 ATTENDANCE SHEET (PC Browser):\n       http://localhost:${port}\n`);
      console.log('  ════════════════════════════════════════════════════════════════════════');
      console.log('    ✓ Phones on 4G, 5G, or any Wi-Fi can scan the QR code.');
      console.log('    ✓ Keep this window open while taking attendance.');
      console.log('  ════════════════════════════════════════════════════════════════════════\n');

      openLocalBrowser(port);
    }
  }

  tunnel.stdout.on('data', handleData);
  tunnel.stderr.on('data', handleData);

  let cleaned = false;
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    console.log('\n  Stopping Attendly server and tunnel...');
    cleanAllTunnelFiles();
    if (tunnel) {
      try { tunnel.kill(); } catch {}
    }
    if (serverProc) {
      try { serverProc.kill(); } catch {}
    }
    process.exit(0);
  }

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('exit', () => {
    cleanAllTunnelFiles();
  });
}

(async () => {
  const { port, alreadyRunning } = await resolveAttendlyPort(START_PORT);
  if (alreadyRunning) {
    console.log(`  ✓ Attendly is already running on http://localhost:${port}`);
    openLocalBrowser(port);
    return;
  }

  const server = await startServer(port);
  await startCloudflareTunnel(server, port);
})();
