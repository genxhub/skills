# Deterministic Export Specifications & Template Contracts

Every template in `brand-kit/templates/` follows these exact dimensions, safe zones, and `?export=` contracts so the bundled zero-dependency Node scripts render pixel-verified assets on macOS, Windows, and Linux.

> **Usage & scope:** The bundled zero-dependency Node.js scripts under `<skillDir>/scripts/` are intended strictly for local, agent-authored HTML templates inside `brand-kit/templates/` (never untrusted third-party HTML). Invoke them directly using the documented CLI commands below instead of writing custom export wrapper scripts. All output filenames must be bare filenames inside the target output directory (path traversal is rejected).

---

## Core Exports (Always Run in Stage 3)

### 1. Logos (`templates/logos.html` + `scripts/export-banner.mjs`)

| Export Key | Viewport × Scale | Output File | Final Pixels | Flags |
|---|---|---|---|---|
| `icon` | `256 256 2` | `exports/logos/icon-512.png` | **512×512** | `--transparent` |
| `logo-light` | `600 180 2` | `exports/logos/logo-light.png` | **1200×360** | `--transparent` |
| `logo-dark` | `600 180 2` | `exports/logos/logo-dark.png` | **1200×360** | `--transparent` |

```bash
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/logos.html brand-kit/exports/logos 256 256 2 icon=icon-512.png --transparent
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/logos.html brand-kit/exports/logos 600 180 2 logo-light=logo-light.png logo-dark=logo-dark.png --transparent
```

- Keep horizontal brand wordmarks inside banners and logos on one line (`white-space: nowrap; flex-shrink: 0;`) so narrow right-hand columns never split the brand name across two lines.
- Set `html.is-export, html.is-export body { background: transparent !important; }` in `logos.html`.
- Copy `assets/icon-mark.svg`, `assets/logo-light.svg`, and `assets/logo-dark.svg` into `exports/logos/`.

### 2. Open Graph Card (`templates/banners.html` + `scripts/export-banner.mjs`)

| Export Key | Platform | Viewport × Scale | Output File | Final Pixels | Safe Zone (1× viewport) |
|---|---|---|---|---|---|
| `og` | Open Graph / Social Card | `600 315 2` | `exports/banners/og-card.png` | **1200×630** | `32px` outer padding; bold headline readable at `300px` thumbnail width |

```bash
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/banners.html brand-kit/exports/banners 600 315 2 og=og-card.png
```

---

## Optional Add-On Pack Exports (Run Only When User Picks Them in Stage 4)

### Pack A — Social Media Banners (`templates/banners.html` + `scripts/export-banner.mjs`)

| Export Key | Platform | Viewport × Scale | Output File | Final Pixels | Critical Safe Zone (at 1× viewport) |
|---|---|---|---|---|---|
| `x` | X / Twitter Header | `750 250 2` | `exports/banners/x-header.png` | **1500×500** | Keep bottom-left `120×95px` clear (profile avatar) |
| `linkedin` | LinkedIn Banner | `792 198 2` | `exports/banners/linkedin-banner.png` | **1584×396** | Keep bottom-left `140×95px` clear (profile/company avatar) |
| `facebook` | Facebook Cover | `820 312 2` | `exports/banners/facebook-cover.png` | **1640×624** | Center key copy inside middle `640×312px` mobile-safe band |
| `youtube` | YouTube Channel Art | `1280 720 2` | `exports/banners/youtube-banner.png` | **2560×1440** | Keep logo + tagline strictly inside center **`773×211px`** safe zone (`1546×423` at 2×) |

```bash
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/banners.html brand-kit/exports/banners 750 250 2 x=x-header.png
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/banners.html brand-kit/exports/banners 792 198 2 linkedin=linkedin-banner.png
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/banners.html brand-kit/exports/banners 820 312 2 facebook=facebook-cover.png
node <skillDir>/scripts/export-banner.mjs brand-kit/templates/banners.html brand-kit/exports/banners 1280 720 2 youtube=youtube-banner.png
```

### Mandatory `?export=<key>` Isolation Pattern (`logos.html` & `banners.html`)

Use `document.body.replaceChildren(target)` so isolating a nested frame never gets hidden by `.preview-chrome`:

```html
<script>
  const exportKey = new URLSearchParams(location.search).get('export');
  if (exportKey) {
    document.documentElement.classList.add('is-export');
    const target = document.querySelector(`[data-export="${CSS.escape(exportKey)}"]`);
    if (target) {
      document.body.replaceChildren(target);
      target.classList.add('export-target');
    }
  }
</script>
```

```css
html.is-export, html.is-export body {
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  width: 100vw;
  height: 100vh;
}
html.is-export .preview-chrome { display: none !important; }
html.is-export .export-target {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  margin: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  transform: none !important;
}
```

---

### Pack B — Carousel & Swipeable LinkedIn PDF (`templates/carousel.html` + `scripts/export-carousel.mjs`)

- **Dimensions:** `360×450 @3x` = **`1080×1350`** (4:5 portrait), **5–6 slides** (Cover Hook → Problem → Brand Promise → Proof/Process → Offer → CTA).
- **DOM Contract:** Wrap each slide in `<section class="slide-shell" data-slide="1">...</section>` (`360px × 450px`, `overflow: hidden`, `26px–28px` padding).
- **Query Isolation (`?export=<1..N>`):**

```html
<script>
  const idx = Number(new URLSearchParams(location.search).get('export'));
  if (idx >= 1) {
    document.documentElement.classList.add('is-export');
    const target = document.querySelectorAll('.slide-shell')[idx - 1];
    if (target) {
      document.body.replaceChildren(target);
      target.classList.add('export-target');
    }
  }
</script>
```

```bash
node <skillDir>/scripts/export-carousel.mjs brand-kit/templates/carousel.html brand-kit/exports/carousel
```

Outputs `slide-01.png`..`slide-NN.png` (`1080×1350`) and `carousel-linkedin.pdf` (auto-selects ImageMagick if present, or builds a pixel-identical multi-page PDF via headless Chromium `--print-to-pdf` with zero extra installs).

---

### Pack C — Launch Short / Reel MP4 (`templates/launch-short.html` + `scripts/export-short.mjs`)

- **Dimensions & Format:** `540×960 @2x` = **`1080×1920`** (9:16 vertical), **30 fps**, H.264 (`yuv420p`, `+faststart`) + stereo AAC audio track.
- **Recommended Duration:** **`12`–`14` seconds** (`window.__SHORT_DURATION = 13`), paced across 4–5 punchy scenes.
- **9:16 Safe Zones (at `540×960` 1× viewport):** Keep **top `70px`**, **bottom `130px`**, and **right `60px`** clear of critical text/logos.
- **Deterministic Contract:** Define `window.__SHORT_DURATION` and `window.__setTime(t)` to update EVERY element's opacity, transform, and progress bar purely from `t` (never rely on CSS `@keyframes` or `setTimeout` when `?export=1`).

```bash
node <skillDir>/scripts/export-short.mjs brand-kit/templates/launch-short.html brand-kit/exports/video/launch-short.mp4 30
# Optional voiceover / background score:
node <skillDir>/scripts/export-short.mjs brand-kit/templates/launch-short.html brand-kit/exports/video/launch-short.mp4 30 --audio=brand-kit/assets/voiceover.mp3
```

*(Exits with code `2` and platform install instructions if `ffmpeg` or Node 22+ is not installed.)*

---

## Fast 1-Shot Visual QA Proof Sheet (Recommended)

Instead of opening or screenshotting every exported PNG individually (which wastes turns and context), write a minimal `brand-kit/qa.html` showing all newly exported PNGs on one responsive grid with light/dark checker behind transparent logos, navigate to `brand-kit/qa.html`, and **call `browser_screenshot` once** to visually inspect the actual pixels (never skip the screenshot after navigating) — checking for zero clipping, unbroken single-line wordmarks, clean contrast, and respected safe zones.
