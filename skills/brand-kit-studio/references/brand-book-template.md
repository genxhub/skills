# Brand Book & Design System Blueprint

Use this blueprint during **Stage 3 (Core Brand Kit)** — and extend `index.html` cleanly when the user opts into Stage 4 Add-On Packs.

---

## 1. `brand-kit/brand-tokens.css` (Dual-Mode Single Source of Truth)

Every HTML file (`concepts.html`, `index.html`, `templates/*.html`) must link `brand-tokens.css` so changing one token cascades across the whole system.

Define **both Light Mode (`:root`) and Dark Mode (`[data-theme="dark"]` + `@media (prefers-color-scheme: dark)`)** semantic tokens — plus static surface reference tokens so fixed-canvas social banners stay deterministic regardless of the viewer's OS theme:

```css
:root {
  /* Active Theme Tokens — Light Mode Default */
  --bg: #...;                /* Page / app background */
  --surface: #...;           /* Elevated card / modal */
  --surface-alt: #...;       /* Subtle tint / secondary container */
  --ink: #...;               /* High-contrast body ink (>= 7:1 preferred) */
  --ink-muted: #...;         /* Secondary text (>= 4.5:1 on --bg and --surface) */
  --border: #...;            /* Hairline divider */
  --primary: #...;           /* Signature brand action color (passes AA on --bg) */
  --primary-ink: #...;       /* Text color on --primary (>= 4.5:1) */
  --accent: #...;            /* Supporting highlight color */

  /* Static Surface Reference Tokens (for fixed-theme exports & side-by-side cards) */
  --brand-light-bg: #...;
  --brand-light-surface: #...;
  --brand-light-ink: #...;
  --brand-dark-bg: #...;
  --brand-dark-surface: #...;
  --brand-dark-ink: #...;
  --brand-dark-muted: #...;

  /* Typography (Google Fonts via <link> + clean system fallbacks; never download .ttf files) */
  --font-display: '...', Georgia, serif;
  --font-body: '...', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-mono: '...', ui-monospace, SFMono-Regular, Menlo, monospace;

  /* Geometry */
  --radius-sm: 6px;
  --radius-md: 12px;
  --radius-lg: 20px;
  --radius-pill: 999px;
}

:root[data-theme="dark"] {
  --bg: var(--brand-dark-bg);
  --surface: var(--brand-dark-surface);
  --surface-alt: #...;
  --ink: var(--brand-dark-ink);
  --ink-muted: var(--brand-dark-muted);
  --border: rgba(255, 255, 255, 0.12);
  --primary: #...;           /* Tuned for crisp legibility on dark surfaces */
  --primary-ink: #...;
  --accent: #...;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: var(--brand-dark-bg);
    --surface: var(--brand-dark-surface);
    --surface-alt: #...;
    --ink: var(--brand-dark-ink);
    --ink-muted: var(--brand-dark-muted);
    --border: rgba(255, 255, 255, 0.12);
    --primary: #...;
    --primary-ink: #...;
    --accent: #...;
  }
}
```

---

## 2. `brand-kit/concepts.html` (Stage 2 Dual-Mode Concept Picker)

Whenever presenting Stage 2 logo or visual candidates (AI-generated or hand-crafted SVGs), `brand-kit/concepts.html` **must always support both Light Mode and Dark Mode**:

- **Sticky top bar** with a live **Light / Dark** toggle (`document.documentElement.dataset.theme = 'light' | 'dark'`).
- **Dual-surface cards for every concept:** Show each mark + wordmark simultaneously on a **Light Surface** and a **Dark Surface** at `120px` (hero), `48px` (header), and `24px` (favicon), plus a mini sample UI snippet (headline, body, CTA button, badge) in both Light Mode and Dark Mode.

---

## 3. `brand-kit/index.html` (Interactive Dual-Mode Brand Book)

Keep `index.html` clean, fast to write (inline `<style>` + tiny `<script>` referencing `./brand-tokens.css` — no multi-file CSS/JS bloat needed), and sharp from 1280px desktop down to 375px mobile in **both Light Mode and Dark Mode**.

### Core Brand Book Sections (Built in Stage 3)

1. **Sticky Header & Hero Cover**
   - Brand lockup (auto-switches light/dark lockup with theme) + jump links (`Logos`, `Colors`, `Themes`, `Type`, `Voice`, `Exports`) + **live Light / Dark mode toggle** + "Copy CSS Tokens" button.
   - Editorial cover with brand name, tagline, 2-sentence positioning statement, primary mark, and color strip.
2. **Logo & Mark System (`#logos`)**
   - 4-card grid: Light-Surface Lockup, Dark-Surface Lockup, Standalone Icon (`512×512` + `24px` favicon test on light & dark), and Monochrome / Clear-Space Spec.
3. **Color Palette & Light / Dark UI Preview (`#colors`, `#themes`)**
   - Click-to-copy swatches grouped into **Light Mode**, **Dark Mode**, and **Brand Accents** with Hex, RGB, usage share (60/30/10), and WCAG contrast badge (with `execCommand` fallback).
   - **Side-by-Side Web App Preview:** Two matching mini UI cards (Light Mode left, Dark Mode right) showing navbar, headline, body text, input, primary CTA button, and badge.
4. **Typography (`#type`)**
   - Live rendered Display, H1, H2, Body, Caption, and Mono specimens using Google Fonts `<link>` + system fallbacks.
5. **Voice, Messaging & Social Bios (`#voice`)**
   - 3–4 tone pillars, a 4-row **"We Say / We Never Say"** table, and click-to-copy cards (One-Liner, Elevator Pitch, X Bio `<= 160` chars, LinkedIn snippet).
6. **Core Exports (`#exports`)**
   - Preview cards for the exported PNGs/SVGs (`icon-512.png`, `logo-light.png`, `logo-dark.png`, `og-card.png`).

### Optional Add-On Sections (Added Only When User Requests Packs A–C)
- **Pack A:** Append X, LinkedIn, Facebook, and YouTube banner previews under `#exports`.
- **Pack B:** Append interactive Carousel Slide preview + `carousel-linkedin.pdf` link.
- **Pack C:** Append interactive 9:16 Launch Short player (`templates/launch-short.html`) + `launch-short.mp4` link.

---

## 4. `brand-kit/brand-guidelines.md` (Portable Agent & Team Guide)

Concise (~80–120 lines) Markdown specification the business owner can drop into any future website, app, or AI workflow:
- Brand Summary, Audience & Positioning
- Dual-Mode Color Tables (Light Mode + Dark Mode tokens, Hex, RGB, Usage, WCAG contrast)
- Typography Rules & Hierarchy
- Logo Usage Rules (Light vs Dark lockup, minimum size, clear space)
- Voice Pillars, We Say / We Never Say, and Ready-to-Use Bios
- Export Inventory (updated as optional packs are generated)

---

## 5. Design Craft & Efficiency Checklist

- **Thoughtful Dark Mode (never lazy hex inversion):** Use intentional tinted dark surfaces (warm charcoal, slate, espresso, navy) with stepped elevation (`--bg` → `--surface` → `--surface-alt`) and adjusted primary luminance.
- **Real WCAG AA contrast in BOTH modes:** Body `>= 4.5:1`, large headings `>= 3:1`, CTA button labels `>= 4.5:1`.
- **Lean typography & SVGs:** Load web fonts via Google Fonts `<link>` with crisp system fallbacks. Never download `.ttf` files from GitHub or write Swift/Python font-outlining scripts.
- **Zero placeholder text:** Use real, specific, conversion-ready copy tailored to the user's business everywhere.
