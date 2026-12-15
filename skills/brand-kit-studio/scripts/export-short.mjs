#!/usr/bin/env node
/**
 * Cross-platform Brand Kit Launch Short / Reel Exporter (1080x1920, 30fps, H.264 MP4).
 * Drives a single local headless Chromium instance via DevTools Protocol (CDP) using
 * Node 22's built-in WebSocket (zero npm deps), stepping window.__setTime(t) frame-by-frame
 * and piping frames directly into ffmpeg.
 *
 * Usage:
 *   node export-short.mjs <input.html> <output.mp4> [fps=30] [--width=540] [--height=960] [--scale=2] [--audio=<file>]
 *
 * Exit code 2 indicates an optional runtime prerequisite (ffmpeg or Node 22+ WebSocket) is missing.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  findBinary,
  findChromium,
  formatBytes,
  openChromiumPage,
  relDisplay,
  safeOutputPath,
  withAtomicOutputFile,
} from './lib/browser.mjs';

const rawArgs = process.argv.slice(2);
const positional = [];
let width = 540;
let height = 960;
let scale = 2;
let audioPath = null;

for (const arg of rawArgs) {
  if (arg === '-h' || arg === '--help') {
    console.log(
      'Usage: node export-short.mjs <input.html> <output.mp4> [fps=30] [--width=540] [--height=960] [--scale=2] [--audio=<file>]',
    );
    process.exit(0);
  } else if (arg.startsWith('--width=')) {
    width = Number(arg.slice('--width='.length));
  } else if (arg.startsWith('--height=')) {
    height = Number(arg.slice('--height='.length));
  } else if (arg.startsWith('--scale=')) {
    scale = Number(arg.slice('--scale='.length));
  } else if (arg.startsWith('--audio=')) {
    audioPath = path.resolve(arg.slice('--audio='.length));
  } else {
    positional.push(arg);
  }
}

const [inputArg, outputArg, fpsArg] = positional;
if (!inputArg || !outputArg) {
  console.error('Usage: node export-short.mjs <input.html> <output.mp4> [fps=30] [--audio=<file>]');
  process.exit(1);
}

const fps = fpsArg ? Number(fpsArg) : 30;
if (!Number.isFinite(fps) || fps <= 0 || fps > 60) {
  console.error(`Invalid fps: ${fpsArg}`);
  process.exit(1);
}

const outW = Math.round(width * scale);
const outH = Math.round(height * scale);
if (!Number.isFinite(outW) || !Number.isFinite(outH) || outW <= 0 || outH <= 0 || outW % 2 !== 0 || outH % 2 !== 0) {
  console.error(`Output dimensions (${outW}x${outH}) must be positive even integers for H.264 yuv420p.`);
  process.exit(1);
}

if (typeof WebSocket !== 'function') {
  console.error(
    `Launch Short MP4 export requires Node.js 22+ (built-in WebSocket). Current runtime: ${process.version}.`,
  );
  process.exit(2);
}

const ffmpegBin = findBinary('ffmpeg', 'FFMPEG_PATH');
if (!ffmpegBin) {
  console.error('Launch Short MP4 export skipped: ffmpeg was not found on this machine.');
  console.error('Install ffmpeg to enable deterministic 1080x1920 MP4 rendering:');
  console.error('  macOS:   brew install ffmpeg');
  console.error('  Windows: winget install Gyan.FFmpeg');
  console.error('  Linux:   sudo apt install ffmpeg');
  console.error('Or set FFMPEG_PATH to an existing ffmpeg binary.');
  process.exit(2);
}

const inputPath = path.resolve(inputArg);
const outputPath = path.resolve(outputArg);
if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(1);
}
if (audioPath && !fs.existsSync(audioPath)) {
  console.error(`Audio file not found: ${audioPath}`);
  process.exit(1);
}

let chromeBin;
try {
  chromeBin = findChromium();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
try {
  safeOutputPath(path.dirname(outputPath), path.basename(outputPath), '.mp4');
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const session = await openChromiumPage(chromeBin, {
  width,
  height,
  scale,
  prefix: 'brand-kit-short-',
});

try {
  const fileUrl = `${pathToFileURL(inputPath).href}?export=1`;
  await session.navigateAndReady(fileUrl);

  const evalMeta = await session.cdp.send('Runtime.evaluate', {
    expression: `({
      hasSetTime: typeof window.__setTime === 'function',
      duration: Number(window.__SHORT_DURATION || 15)
    })`,
    returnByValue: true,
  });
  if (evalMeta.exceptionDetails) {
    const detail = evalMeta.exceptionDetails.exception?.description || evalMeta.exceptionDetails.text || 'Runtime evaluation error';
    throw new Error(`Failed to inspect Short metadata: ${detail}`);
  }

  const meta = evalMeta.result?.value;
  if (!meta?.hasSetTime) {
    throw new Error('Input HTML must define window.__setTime(t) for deterministic frame export.');
  }
  const durationSec = Number(meta.duration);
  if (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > 180) {
    throw new Error(`Invalid window.__SHORT_DURATION: ${meta.duration} (expected 1–180 seconds)`);
  }

  const totalFrames = Math.ceil(durationSec * fps);
  console.log(
    `Rendering ${outW}x${outH} · ${durationSec}s @ ${fps}fps (${totalFrames} frames) -> ${relDisplay(outputPath)}`,
  );

  const finalPath = await withAtomicOutputFile(
    path.dirname(outputPath),
    path.basename(outputPath),
    '.mp4',
    async (tmpMp4) => {
      const ffArgs = [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-r', String(fps),
        '-i', '-',
      ];

      if (audioPath) {
        ffArgs.push('-i', audioPath, '-af', 'apad', '-t', String(durationSec));
      } else {
        ffArgs.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100', '-t', String(durationSec));
      }

      ffArgs.push(
        '-shortest',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '17',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-c:a', 'aac',
        '-b:a', '128k',
        tmpMp4,
      );

      const ffmpeg = spawn(ffmpegBin, ffArgs, { stdio: ['pipe', 'pipe', 'pipe'] });

      let ffErr = '';
      ffmpeg.stderr.on('data', (d) => {
        ffErr += d.toString();
      });

      let encoderError = null;
      let stdinError = null;
      let ffClosed = false;

      const ffExit = new Promise((resolve) => {
        const finish = (err) => {
          if (ffClosed) return;
          ffClosed = true;
          if (err && !encoderError) encoderError = err;
          resolve(encoderError);
        };
        ffmpeg.on('error', (err) => finish(err));
        ffmpeg.on('close', (code, signal) => {
          if (code === 0) finish(null);
          else finish(new Error(`ffmpeg exited with code ${code ?? signal}:\n${ffErr.slice(-1500)}`));
        });
      });

      ffmpeg.stdin.on('error', (err) => {
        if (!stdinError) stdinError = err;
      });

      async function writeFrameToFfmpeg(buf) {
        if (encoderError) throw encoderError;
        if (stdinError) throw stdinError;
        if (ffClosed || ffmpeg.stdin.destroyed || ffmpeg.stdin.writableEnded) {
          throw encoderError || stdinError || new Error('ffmpeg exited before all frames were written');
        }
        if (ffmpeg.stdin.write(buf)) {
          if (encoderError) throw encoderError;
          if (stdinError) throw stdinError;
          return;
        }
        await new Promise((resolve, reject) => {
          let settled = false;
          const cleanup = () => {
            ffmpeg.stdin.off('drain', onDrain);
            ffmpeg.stdin.off('error', onError);
            ffmpeg.stdin.off('close', onClose);
          };
          const onDrain = () => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve();
          };
          const onError = (err) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(err);
          };
          const onClose = () => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(encoderError || stdinError || new Error('ffmpeg stdin closed during frame write'));
          };
          ffmpeg.stdin.once('drain', onDrain);
          ffmpeg.stdin.once('error', onError);
          ffmpeg.stdin.once('close', onClose);
          ffExit.then((encErr) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(encErr || stdinError || new Error('ffmpeg exited before all frames were written'));
          });
        });
        if (encoderError) throw encoderError;
        if (stdinError) throw stdinError;
      }

      const startMs = Date.now();
      try {
        for (let i = 0; i < totalFrames; i++) {
          if (encoderError) throw encoderError;
          if (stdinError) throw stdinError;
          if (ffClosed) throw new Error('ffmpeg exited before all frames were written');

          const t = +(i / fps).toFixed(4);
          const stepRes = await session.cdp.send('Runtime.evaluate', {
            expression: `window.__setTime(${t});`,
            awaitPromise: true,
            returnByValue: true,
          });
          if (stepRes.exceptionDetails) {
            const detail = stepRes.exceptionDetails.exception?.description || stepRes.exceptionDetails.text || 'window.__setTime threw an exception';
            throw new Error(`Frame ${i + 1}/${totalFrames} (t=${t}s) failed in window.__setTime(): ${detail}`);
          }
          const shot = await session.cdp.send('Page.captureScreenshot', {
            format: 'jpeg',
            quality: 95,
            fromSurface: true,
          });
          const buf = Buffer.from(shot.data, 'base64');
          await writeFrameToFfmpeg(buf);
          if ((i + 1) % 150 === 0 || i === totalFrames - 1) {
            const pct = Math.round(((i + 1) / totalFrames) * 100);
            const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
            console.log(`  Progress: ${pct}% (${i + 1}/${totalFrames} frames, ${elapsed}s)`);
          }
        }
      } catch (err) {
        try { ffmpeg.stdin.destroy(); } catch {}
        if (err === stdinError && !ffClosed) {
          await Promise.race([ffExit, new Promise((r) => setTimeout(r, 500))]);
        }
        if (!ffClosed) {
          try { ffmpeg.kill('SIGKILL'); } catch {}
        }
        await ffExit;
        throw err === stdinError && encoderError ? encoderError : err;
      }

      ffmpeg.stdin.end();
      const exitErr = await ffExit;
      if (exitErr) throw exitErr;
      if (stdinError) throw stdinError;
    },
    (tmpMp4) => {
      const fd = fs.openSync(tmpMp4, 'r');
      try {
        const hdr = Buffer.alloc(12);
        const n = fs.readSync(fd, hdr, 0, 12, 0);
        if (n < 12 || hdr.subarray(4, 8).toString('ascii') !== 'ftyp') {
          throw new Error(`Generated MP4 failed container header check: ${relDisplay(outputPath)}`);
        }
      } finally {
        fs.closeSync(fd);
      }
    },
  );

  const stat = fs.statSync(finalPath);
  console.log(`Done! Exported ${relDisplay(finalPath)} (${outW}x${outH}, ${durationSec}s, ${formatBytes(stat.size)})`);
} finally {
  await session.close();
}

process.exit(0);
