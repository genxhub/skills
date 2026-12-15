#!/usr/bin/env node
/**
 * Cross-platform Brand Kit Carousel Exporter (zero npm deps).
 * Renders each .slide-shell in a carousel HTML file at 360x450 @3x = 1080x1350 PNG
 * via a single headless Chromium CDP session (with --screenshot fallback on Node 18–20),
 * verifies every PNG's dimensions, and builds a swipeable LinkedIn PDF via ImageMagick
 * (if installed) or native Chromium PDF printing.
 *
 * Usage:
 *   node export-carousel.mjs <input.html> <output-dir> [slideCount] [--width=360] [--height=450] [--scale=3] [--pdf-name=carousel-linkedin.pdf] [--pdf-engine=auto|magick|chrome]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  createTempProfile,
  findBinary,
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
const positional = [];
let width = 360;
let height = 450;
let scale = 3;
let pdfName = 'carousel-linkedin.pdf';
let pdfEngine = 'auto';

for (const arg of rawArgs) {
  if (arg === '-h' || arg === '--help') {
    console.log(
      'Usage: node export-carousel.mjs <input.html> <output-dir> [slideCount] [--width=360] [--height=450] [--scale=3] [--pdf-name=carousel-linkedin.pdf] [--pdf-engine=auto|magick|chrome]',
    );
    process.exit(0);
  } else if (arg.startsWith('--width=')) {
    width = Number(arg.slice('--width='.length));
  } else if (arg.startsWith('--height=')) {
    height = Number(arg.slice('--height='.length));
  } else if (arg.startsWith('--scale=')) {
    scale = Number(arg.slice('--scale='.length));
  } else if (arg.startsWith('--pdf-name=')) {
    pdfName = arg.slice('--pdf-name='.length);
  } else if (arg.startsWith('--pdf-engine=')) {
    pdfEngine = arg.slice('--pdf-engine='.length);
  } else {
    positional.push(arg);
  }
}

const [inputArg, outDirArg, countArg] = positional;
if (!inputArg || !outDirArg) {
  console.error('Usage: node export-carousel.mjs <input.html> <output-dir> [slideCount]');
  process.exit(1);
}
if (!['auto', 'magick', 'chrome'].includes(pdfEngine)) {
  console.error(`Invalid --pdf-engine="${pdfEngine}". Expected auto, magick, or chrome.`);
  process.exit(1);
}
if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0 || !Number.isFinite(scale) || scale <= 0) {
  console.error(`Invalid dimensions: ${width}x${height} @${scale}x`);
  process.exit(1);
}

const inputPath = path.resolve(inputArg);
const outDir = path.resolve(outDirArg);
if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
let pdfPath;
try {
  pdfPath = safeOutputPath(outDir, pdfName, '.pdf');
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const html = fs.readFileSync(inputPath, 'utf8');
const detectedCount = (html.match(/class="[^"]*\bslide-shell\b[^"]*"/g) || []).length;
const slideCount = countArg ? Number(countArg) : detectedCount;
if (!Number.isInteger(slideCount) || slideCount < 1) {
  console.error('Could not detect any .slide-shell elements in input HTML (or pass an explicit slideCount).');
  process.exit(1);
}

let chromeBin;
try {
  chromeBin = findChromium();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const fileUrl = pathToFileURL(inputPath).href;
const expectedW = Math.round(width * scale);
const expectedH = Math.round(height * scale);
const pngPaths = [];

function assertExpectedSlidePng(tmpPng, label) {
  const info = readPngDimensions(tmpPng);
  if (info.width !== expectedW || info.height !== expectedH) {
    throw new Error(
      `Dimension mismatch for ${label}: expected ${expectedW}x${expectedH}, got ${info.width}x${info.height}`,
    );
  }
  return info;
}

if (typeof WebSocket === 'function') {
  const session = await openChromiumPage(chromeBin, {
    width,
    height,
    scale,
    prefix: 'brand-kit-carousel-',
  });
  try {
    for (let i = 1; i <= slideCount; i++) {
      const num = String(i).padStart(2, '0');
      const slideFilename = `slide-${num}.png`;
      await session.navigateAndReady(`${fileUrl}?export=${i}`);
      const pngBuf = await session.capturePngBuffer();
      let info;
      const outPng = writeFileAtomically(outDir, slideFilename, pngBuf, '.png', (tmpPng) => {
        info = assertExpectedSlidePng(tmpPng, slideFilename);
      });
      pngPaths.push(outPng);
      console.log(`Exported ${relDisplay(outPng)} (${info.width}x${info.height}, ${formatBytes(info.bytes)})`);
    }
  } finally {
    await session.close();
  }
} else {
  const profile = createTempProfile('brand-kit-carousel-');
  try {
    for (let i = 1; i <= slideCount; i++) {
      const num = String(i).padStart(2, '0');
      const slideFilename = `slide-${num}.png`;
      let info;
      const outPng = await withAtomicOutputFile(
        outDir,
        slideFilename,
        '.png',
        (tmpPng) => {
          execFileSync(
            chromeBin,
            [
              '--headless=new',
              `--user-data-dir=${profile.dir}`,
              '--disable-gpu',
              '--hide-scrollbars',
              '--no-first-run',
              '--no-default-browser-check',
              `--window-size=${width},${height}`,
              `--force-device-scale-factor=${scale}`,
              `--screenshot=${tmpPng}`,
              `${fileUrl}?export=${i}`,
            ],
            { stdio: 'pipe' },
          );
        },
        (tmpPng) => {
          info = assertExpectedSlidePng(tmpPng, slideFilename);
        },
      );
      pngPaths.push(outPng);
      console.log(`Exported ${relDisplay(outPng)} (${info.width}x${info.height}, ${formatBytes(info.bytes)})`);
    }
  } finally {
    profile.cleanup();
  }
}

function buildPdfWithChrome(slides, destPdf, pageW, pageH) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-kit-carousel-pdf-'));
  const pdfProfile = createTempProfile('brand-kit-pdf-chrome-');
  try {
    const pagesHtml = slides
      .map((png) => `<div class="page"><img src="${pathToFileURL(png).href}" alt=""></div>`)
      .join('\n');
    const doc = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @page { size: ${pageW}px ${pageH}px; margin: 0; }
  html, body { margin: 0; padding: 0; width: ${pageW}px; background: #000; }
  .page { width: ${pageW}px; height: ${pageH}px; page-break-after: always; break-after: page; overflow: hidden; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  img { display: block; width: ${pageW}px; height: ${pageH}px; }
</style>
</head>
<body>
${pagesHtml}
</body>
</html>`;
    const tmpHtml = path.join(tmpDir, 'slides-pdf.html');
    fs.writeFileSync(tmpHtml, doc, 'utf8');
    execFileSync(
      chromeBin,
      [
        '--headless=new',
        `--user-data-dir=${pdfProfile.dir}`,
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--no-pdf-header-footer',
        `--print-to-pdf=${destPdf}`,
        pathToFileURL(tmpHtml).href,
      ],
      { stdio: 'pipe' },
    );
  } finally {
    pdfProfile.cleanup();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const magickBin = pdfEngine === 'chrome' ? null : findBinary('magick', 'MAGICK_PATH');
let usedEngine = 'chrome';

if (pdfEngine === 'magick' && !magickBin) {
  console.error('ImageMagick ("magick") was explicitly requested via --pdf-engine=magick but was not found.');
  process.exit(1);
}

let pdfByteLength = 0;
function assertValidPdf(tmpPdf) {
  const buf = fs.readFileSync(tmpPdf);
  if (buf.length < 5 || !buf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    throw new Error(`Generated PDF failed header check: ${pdfName}`);
  }
  pdfByteLength = buf.length;
}

if (magickBin && pdfEngine !== 'chrome') {
  pdfPath = await withAtomicOutputFile(
    outDir,
    pdfName,
    '.pdf',
    (tmpPdf) => {
      execFileSync(magickBin, [...pngPaths, '-density', '150', tmpPdf], { stdio: 'pipe' });
    },
    assertValidPdf,
  );
  usedEngine = 'magick';
} else {
  pdfPath = await withAtomicOutputFile(
    outDir,
    pdfName,
    '.pdf',
    (tmpPdf) => {
      buildPdfWithChrome(pngPaths, tmpPdf, expectedW, expectedH);
    },
    assertValidPdf,
  );
  usedEngine = 'chrome';
}

console.log(
  `Exported ${relDisplay(pdfPath)} (${slideCount} pages, ${formatBytes(pdfByteLength)}, engine: ${usedEngine})`,
);
console.log(`\nVerified ${pngPaths.length} slides at ${expectedW}x${expectedH} + swipeable LinkedIn PDF.`);
process.exit(0);
