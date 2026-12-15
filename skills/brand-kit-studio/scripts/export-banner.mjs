#!/usr/bin/env node
/**
 * Cross-platform Brand Kit Banner, Logo & Open Graph PNG Exporter (zero npm deps).
 * Uses a single headless Chromium CDP session on Node 22+ for pixel-exact viewports
 * (even below 500px wide), font readiness, and true alpha transparency — with a
 * standard --screenshot fallback on Node 18–20.
 *
 * Usage:
 *   node export-banner.mjs <input.html> <output-dir> <width> <height> <scale> <key[=file.png]> [...] [--transparent]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  createTempProfile,
  findChromium,
  formatBytes,
  openChromiumPage,
  readPngDimensions,
  relDisplay,
  safeOutputPath,
  withAtomicOutputFile,
  writeFileAtomically,
} from './lib/browser.mjs';

const rawArgs = process.argv.slice(2);
let transparent = false;
const positional = [];

for (const arg of rawArgs) {
  if (arg === '--transparent') {
    transparent = true;
  } else if (arg === '-h' || arg === '--help') {
    console.log(
      'Usage: node export-banner.mjs <input.html> <output-dir> <width> <height> <scale> <key[=file.png]> [...] [--transparent]',
    );
    process.exit(0);
  } else {
    positional.push(arg);
  }
}

const [inputArg, outDirArg, wArg, hArg, scaleArg, ...keys] = positional;
if (!inputArg || !outDirArg || !wArg || !hArg || !scaleArg || keys.length === 0) {
  console.error(
    'Usage: node export-banner.mjs <input.html> <output-dir> <width> <height> <scale> <key[=file.png]> [...] [--transparent]',
  );
  process.exit(1);
}

const width = Number(wArg);
const height = Number(hArg);
const scale = Number(scaleArg);
if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0 || !Number.isFinite(scale) || scale <= 0) {
  console.error(`Invalid dimensions or scale: width=${wArg}, height=${hArg}, scale=${scaleArg}`);
  process.exit(1);
}

const inputPath = path.resolve(inputArg);
const outDir = path.resolve(outDirArg);
if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(1);
}

let chromeBin;
try {
  chromeBin = findChromium();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
const fileUrl = pathToFileURL(inputPath).href;
const expectedW = Math.round(width * scale);
const expectedH = Math.round(height * scale);

const jobs = keys.map((spec) => {
  const eqIdx = spec.indexOf('=');
  const key = eqIdx === -1 ? spec : spec.slice(0, eqIdx);
  const customName = eqIdx === -1 ? `${key}.png` : spec.slice(eqIdx + 1);
  if (!key || !customName) {
    console.error(`Invalid export spec "${spec}". Use <key> or <key>=<filename.png>.`);
    process.exit(1);
  }
  let outPng;
  try {
    outPng = safeOutputPath(outDir, customName, '.png');
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  return { key, filename: customName, outPng, url: `${fileUrl}?export=${encodeURIComponent(key)}` };
});

const verified = [];

function assertExpectedPng(tmpPng, targetDisplay) {
  const info = readPngDimensions(tmpPng);
  if (info.width !== expectedW || info.height !== expectedH) {
    throw new Error(
      `Dimension mismatch for ${targetDisplay}: expected ${expectedW}x${expectedH}, got ${info.width}x${info.height}`,
    );
  }
  return info;
}

if (typeof WebSocket === 'function') {
  const session = await openChromiumPage(chromeBin, {
    width,
    height,
    scale,
    transparent,
    prefix: 'brand-kit-banner-',
  });
  try {
    for (const job of jobs) {
      await session.navigateAndReady(job.url);
      const pngBuf = await session.capturePngBuffer();
      let info;
      const writtenPath = writeFileAtomically(outDir, job.filename, pngBuf, '.png', (tmpPng) => {
        info = assertExpectedPng(tmpPng, relDisplay(job.outPng));
      });
      verified.push({ file: relDisplay(writtenPath), ...info });
      console.log(`Exported ${relDisplay(writtenPath)} (${info.width}x${info.height}, ${formatBytes(info.bytes)})`);
    }
  } finally {
    await session.close();
  }
} else {
  if (width < 500) {
    console.warn(
      `Warning: Node ${process.version} lacks built-in WebSocket for CDP viewport emulation; Chromium --screenshot may clamp viewports narrower than 500px. Upgrade to Node 22+ or use width >= 500.`,
    );
  }
  const profile = createTempProfile('brand-kit-banner-');
  try {
    for (const job of jobs) {
      let info;
      const writtenPath = await withAtomicOutputFile(
        outDir,
        job.filename,
        '.png',
        (tmpPng) => {
          const chromeArgs = [
            '--headless=new',
            `--user-data-dir=${profile.dir}`,
            '--disable-gpu',
            '--hide-scrollbars',
            '--no-first-run',
            '--no-default-browser-check',
            `--window-size=${width},${height}`,
            `--force-device-scale-factor=${scale}`,
          ];
          if (transparent) chromeArgs.push('--default-background-color=00000000');
          chromeArgs.push(`--screenshot=${tmpPng}`, job.url);
          execFileSync(chromeBin, chromeArgs, { stdio: 'pipe' });
        },
        (tmpPng) => {
          info = assertExpectedPng(tmpPng, relDisplay(job.outPng));
        },
      );
      verified.push({ file: relDisplay(writtenPath), ...info });
      console.log(`Exported ${relDisplay(writtenPath)} (${info.width}x${info.height}, ${formatBytes(info.bytes)})`);
    }
  } finally {
    profile.cleanup();
  }
}

console.log(`\nVerified ${verified.length} PNG output${verified.length === 1 ? '' : 's'} at ${expectedW}x${expectedH}.`);
process.exit(0);
