/**
 * Shared cross-platform helpers for brand-kit-studio exporters (zero npm deps).
 * Supports macOS, Windows, and Linux browser & CLI detection, pure-Node PNG verification,
 * and a zero-dependency Chromium DevTools Protocol (CDP) session using Node 22+ WebSocket.
 */
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function lookupOnPath(names) {
  const isWin = process.platform === 'win32';
  const finder = isWin ? 'where' : 'which';
  for (const name of names) {
    try {
      const out = execFileSync(finder, [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      const first = out.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
      if (first && fs.existsSync(first)) return first;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Locate a local Chromium-based browser executable across macOS, Windows, and Linux.
 * Respects CHROME_PATH environment override first.
 */
export function findChromium() {
  const override = process.env.CHROME_PATH?.trim();
  if (override) {
    if (fs.existsSync(override)) return override;
    throw new Error(`CHROME_PATH is set to "${override}", but that file does not exist.`);
  }

  const candidates = [];
  const platform = process.platform;

  if (platform === 'darwin') {
    const homeApps = path.join(os.homedir(), 'Applications');
    const bundles = [
      'Google Chrome.app/Contents/MacOS/Google Chrome',
      'Brave Browser.app/Contents/MacOS/Brave Browser',
      'Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      'Chromium.app/Contents/MacOS/Chromium',
      'Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    ];
    for (const rel of bundles) {
      candidates.push(path.join('/Applications', rel));
      candidates.push(path.join(homeApps, rel));
    }
  } else if (platform === 'win32') {
    const roots = [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA,
    ].filter(Boolean);
    const relPaths = [
      'Google\\Chrome\\Application\\chrome.exe',
      'Microsoft\\Edge\\Application\\msedge.exe',
      'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      'Chromium\\Application\\chrome.exe',
    ];
    for (const root of roots) {
      for (const rel of relPaths) {
        candidates.push(path.join(root, rel));
      }
    }
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/brave-browser',
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable',
      '/snap/bin/chromium',
    );
  }

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }

  const fromPath = lookupOnPath(
    platform === 'win32'
      ? ['chrome.exe', 'msedge.exe', 'brave.exe', 'chromium.exe']
      : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'brave-browser', 'microsoft-edge'],
  );
  if (fromPath) return fromPath;

  throw new Error(
    'No Chromium-based browser found (checked Chrome, Edge, Brave, Chromium). ' +
    'Install one or set CHROME_PATH to your browser executable.',
  );
}

/**
 * Locate an optional CLI binary (e.g., ffmpeg, magick) across PATH and common macOS/Windows paths.
 * Returns null if not installed.
 */
export function findBinary(name, envVar) {
  if (envVar && process.env[envVar] !== undefined) {
    const raw = process.env[envVar].trim();
    if (!raw) return null;
    return fs.existsSync(raw) ? raw : null;
  }

  const exeName = process.platform === 'win32' && !name.endsWith('.exe') ? `${name}.exe` : name;
  const fromPath = lookupOnPath([exeName]);
  if (fromPath) return fromPath;

  if (process.platform === 'darwin') {
    for (const p of [`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`]) {
      if (fs.existsSync(p)) return p;
    }
  }

  return null;
}

/**
 * Read exact PNG width, height, and byte size directly from the PNG IHDR header (zero external deps).
 */
export function readPngDimensions(filePath) {
  const st = fs.statSync(filePath);
  if (st.size < 24) {
    throw new Error(`Invalid PNG (too small: ${st.size} bytes): ${filePath}`);
  }
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(24);
    fs.readSync(fd, header, 0, 24, 0);
    if (!header.subarray(0, 8).equals(PNG_SIGNATURE)) {
      throw new Error(`Not a valid PNG signature: ${filePath}`);
    }
    const chunkType = header.subarray(12, 16).toString('ascii');
    if (chunkType !== 'IHDR') {
      throw new Error(`Expected IHDR chunk in PNG, got "${chunkType}": ${filePath}`);
    }
    const width = header.readUInt32BE(16);
    const height = header.readUInt32BE(20);
    return { width, height, bytes: st.size };
  } finally {
    fs.closeSync(fd);
  }
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function relDisplay(absPath) {
  const r = path.relative(process.cwd(), absPath);
  return r && !r.startsWith('..') ? r : absPath;
}

/**
 * Reject existing symbolic links or directories at a target output file path.
 */
export function assertSafeDestinationFile(targetPath) {
  let st;
  try {
    st = fs.lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
  if (st.isSymbolicLink()) {
    throw new Error(`Refusing to write to symbolic link destination: "${targetPath}".`);
  }
  if (!st.isFile()) {
    throw new Error(`Output destination is not a regular file: "${targetPath}".`);
  }
}

/**
 * Resolve a bare output filename strictly inside outDir (blocks path traversal,
 * directory separators, null bytes, unexpected extensions, and symlink targets).
 */
export function safeOutputPath(outDir, filename, expectedExt) {
  if (typeof filename !== 'string' || filename.trim().length === 0) {
    throw new Error('Output filename must be a non-empty string.');
  }
  const clean = filename.trim();
  if (clean.includes('\0') || clean.includes('/') || clean.includes('\\') || clean === '.' || clean === '..' || clean.includes('..')) {
    throw new Error(`Unsafe output filename "${filename}": must be a bare filename inside the output directory (no path separators or "..").`);
  }
  if (path.basename(clean) !== clean) {
    throw new Error(`Unsafe output filename "${filename}": must not contain path components.`);
  }
  if (expectedExt && !clean.toLowerCase().endsWith(expectedExt.toLowerCase())) {
    throw new Error(`Invalid output filename "${filename}": expected "${expectedExt}" extension.`);
  }
  const resolvedDir = path.resolve(outDir);
  const canonicalDir = fs.existsSync(resolvedDir) ? fs.realpathSync(resolvedDir) : resolvedDir;
  const resolvedOut = path.resolve(canonicalDir, clean);
  if (!resolvedOut.startsWith(canonicalDir + path.sep)) {
    throw new Error(`Output path escapes target directory: "${filename}".`);
  }
  assertSafeDestinationFile(resolvedOut);
  return resolvedOut;
}

/**
 * Write a Buffer atomically to a validated bare filename inside outDir using an exclusive
 * non-symlink temp file in the same directory, optional pre-rename validation, and atomic rename.
 */
export function writeFileAtomically(outDir, filename, data, expectedExt, validateFn) {
  fs.mkdirSync(outDir, { recursive: true });
  const finalPath = safeOutputPath(outDir, filename, expectedExt);
  const canonicalDir = path.dirname(finalPath);
  const tmpPath = path.join(canonicalDir, `.brand-kit-tmp-${crypto.randomBytes(6).toString('hex')}-${path.basename(finalPath)}`);
  const oNoFollow = fs.constants.O_NOFOLLOW ?? 0;
  let fd;
  try {
    fd = fs.openSync(tmpPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | oNoFollow, 0o644);
    fs.writeFileSync(fd, data);
    fs.closeSync(fd);
    fd = undefined;
    if (validateFn) validateFn(tmpPath);
    assertSafeDestinationFile(finalPath);
    fs.renameSync(tmpPath, finalPath);
    return finalPath;
  } catch (err) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

/**
 * Run an external writer (e.g., Chromium --screenshot / --print-to-pdf, magick, ffmpeg)
 * against a unique temp file in outDir (preserving file extension), optionally validate the
 * staged file before replacement, and atomically replace the non-symlink destination on success.
 */
export async function withAtomicOutputFile(outDir, filename, expectedExt, writerFn, validateFn) {
  fs.mkdirSync(outDir, { recursive: true });
  const finalPath = safeOutputPath(outDir, filename, expectedExt);
  const canonicalDir = path.dirname(finalPath);
  const tmpPath = path.join(canonicalDir, `.brand-kit-tmp-${crypto.randomBytes(6).toString('hex')}-${path.basename(finalPath)}`);
  try {
    await writerFn(tmpPath);
    const tmpStat = fs.lstatSync(tmpPath);
    if (tmpStat.isSymbolicLink() || !tmpStat.isFile()) {
      throw new Error(`Temporary output is not a regular file: "${tmpPath}".`);
    }
    if (validateFn) await validateFn(tmpPath);
    assertSafeDestinationFile(finalPath);
    fs.renameSync(tmpPath, finalPath);
    return finalPath;
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

/**
 * Create an isolated temporary Chromium user-data-dir in os.tmpdir() so headless
 * captures never collide with an open browser profile or restricted home folders.
 */
export function createTempProfile(prefix = 'brand-kit-chrome-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return {
    dir,
    cleanup() {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {
        // ignore cleanup race
      }
    },
  };
}

function waitForDevToolsWs(proc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Chromium DevTools WebSocket')), timeoutMs);
    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString();
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited early (${code}): ${stderrBuf}`));
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', (e) => reject(new Error(`CDP WebSocket error: ${e.message || 'connection failed'}`)));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        for (const fn of this.events.get(msg.method)) fn(msg.params);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }
  once(method) {
    return new Promise((resolve) => {
      const list = this.events.get(method) || [];
      const fn = (params) => {
        this.events.set(method, (this.events.get(method) || []).filter((f) => f !== fn));
        resolve(params);
      };
      list.push(fn);
      this.events.set(method, list);
    });
  }
  close() {
    try {
      this.ws.close();
    } catch {
      // ignore close errors
    }
  }
}

/**
 * Launch a single headless Chromium CDP session with exact CSS viewport override
 * (avoids macOS/Windows 500px OS minimum window-width clamping on small icons/carousels)
 * and clean shutdown without dangling pipes or keep-alive hangs.
 */
export async function openChromiumPage(chromeBin, { width, height, scale = 1, transparent = false, prefix = 'brand-kit-cdp-' }) {
  if (typeof WebSocket !== 'function') {
    throw new Error(`CDP session requires Node.js 22+ built-in WebSocket (current: ${process.version}).`);
  }

  const profile = createTempProfile(prefix);
  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile.dir}`,
      '--disable-gpu-sandbox',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--no-default-browser-check',
      `--window-size=${Math.max(width, 600)},${Math.max(height, 600)}`,
      `--force-device-scale-factor=${scale}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let cdp = null;
  let closed = false;

  async function close() {
    if (closed) return;
    closed = true;
    if (cdp) {
      try {
        await Promise.race([
          cdp.send('Browser.close'),
          new Promise((r) => setTimeout(r, 400)),
        ]);
      } catch {
        // ignore if already closing
      }
      cdp.close();
    }
    try {
      chrome.kill('SIGKILL');
    } catch {
      // ignore
    }
    try {
      chrome.stdout?.destroy();
      chrome.stderr?.destroy();
      chrome.unref();
    } catch {
      // ignore
    }
    profile.cleanup();
  }

  try {
    const browserWs = await waitForDevToolsWs(chrome);
    const portMatch = browserWs.match(/:(\d+)\//);
    if (!portMatch) throw new Error(`Could not parse DevTools port from ${browserWs}`);
    const port = portMatch[1];

    const targetsRes = await fetch(`http://127.0.0.1:${port}/json/list`, {
      headers: { Connection: 'close' },
    });
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('Could not find Chromium page target.');
    }

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.ready;

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: false,
    });
    if (transparent) {
      await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
        color: { r: 0, g: 0, b: 0, a: 0 },
      });
    }

    async function navigateAndReady(url) {
      const loadDone = cdp.once('Page.loadEventFired');
      await cdp.send('Page.navigate', { url });
      await loadDone;
      await cdp.send('Runtime.evaluate', {
        expression: `(async () => {
          if (document.fonts && document.fonts.ready) await document.fonts.ready;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        })()`,
        awaitPromise: true,
        returnByValue: true,
      });
    }

    async function capturePngBuffer() {
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
      });
      return Buffer.from(shot.data, 'base64');
    }

    async function capturePng(destPath) {
      const buf = await capturePngBuffer();
      return writeFileAtomically(path.dirname(destPath), path.basename(destPath), buf, '.png');
    }

    return { cdp, navigateAndReady, capturePng, capturePngBuffer, close };
  } catch (err) {
    await close();
    throw err;
  }
}
