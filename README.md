# <img src="https://assets.genx.pro/brand/genx-pro-icon.png" alt="GenX Pro" width="32" height="32" align="absmiddle"> GenX Pro — Official Agent Skills

Outcome-driven [**Agent Skills**](https://agentskills.io) built by [**GenX Pro**](https://genx.pro) for founders, small businesses, marketers, and creators.

Every skill in this repository turns a simple brief or URL into **finished, verified deliverables** — working natively in **GenX Pro** (Beast Agent & Code Station) as well as **Claude Code**, **Codex**, **Cursor**, **Windsurf**, and **Gemini CLI**.

---

## Install

### <img src="https://assets.genx.pro/brand/genx-pro-icon.png" alt="GenX Pro" width="18" height="18" align="absmiddle"> GenX Pro (macOS & Windows)

Run one command inside **Beast Agent** or **Code Station**:

```text
/addskill genxhub/skills
```

Then invoke any skill with `/skill` or describe the outcome you want.

### Claude Code, Codex, Cursor, Gemini CLI & Other Agents (`skills.sh`)

```bash
npx skills add genxhub/skills
```

Or install a single skill directly:

```bash
npx skills add genxhub/skills --skill brand-kit-studio
```

---

## Available Skills

| Skill | Input | Finished Outcome |
|---|---|---|
| [**`brand-kit-studio`**](./skills/brand-kit-studio/SKILL.md) | Business name + brief (or website URL) | **Core Brand Kit:** 3 Light + Dark creative directions → cost-smart multi-model logo exploration in a dual-mode preview → interactive Light + Dark HTML Brand Book, CSS tokens, Brand Guidelines, verified PNG/SVG logos, and `1200×630` Open Graph card — **plus optional on-demand packs** for social banners (X, LinkedIn, Facebook, YouTube), `1080×1350` carousel + swipeable LinkedIn PDF, `1080×1920` 30fps launch Short MP4, or wiring directly into your website |

### Try `brand-kit-studio` Right Now

After installing, open a project folder in **GenX Pro Code Station** (or your preferred coding agent) and paste a prompt like:

```text
Use brand-kit-studio to create a brand kit for "Ember & Oak Coffee Roasters" —
a small-batch specialty coffee roaster in Austin, TX delivering wood-roasted single-origin
beans to busy founders and remote teams. Warm editorial craft feel, zero generic corporate look.
```

The agent walks you through **lean, cost-conscious stages** so you only generate what you need:
1. **Direction:** Presents **3 distinct Light + Dark creative directions** (palettes, typography, mark concept, voice) for you to choose or mix.
2. **Logo Exploration:** Offers **1 model or a side-by-side comparison of 2–3 models** (editable SVG + transparent PNG + wordmark) inside GenX Pro — or clean vector SVG concepts in standalone agents — shown in a live Light + Dark preview (`concepts.html`).
3. **Core Brand Kit:** Builds your live dual-mode Brand Book (`brand-kit/index.html`), `brand-tokens.css`, `brand-guidelines.md`, verified PNG/SVG logos, and `1200×630` Open Graph card.
4. **Optional Add-On Packs:** Stops after the Core Kit and lets you pick only the extras you want — **Pack A** (X/LinkedIn/Facebook/YouTube banners), **Pack B** (1080×1350 carousel + LinkedIn PDF), **Pack C** (1080×1920 animated MP4 launch Short), or **Pack D** (wire tokens, logos, favicon, and OG card straight into your attached website).

---

## Bundled Script Requirements

All bundled scripts use **zero npm dependencies** (standard Node.js built-ins only) and run on **macOS, Windows, and Linux**:

- **PNG logos, OG cards, banners, and carousel slides:** Node.js 18+ (Node 22+ recommended for CDP viewport emulation) and a local Chromium browser (Google Chrome, Brave, Microsoft Edge, or Chromium — override via `CHROME_PATH`).
- **Swipeable LinkedIn carousel PDF:** Uses ImageMagick (`magick`) if installed, or automatically falls back to headless Chromium PDF printing with zero extra installs.
- **`1080×1920` launch Short MP4 (Pack C, optional):** Node.js 22+ (built-in WebSocket) and `ffmpeg` (`brew install ffmpeg` / `winget install Gyan.FFmpeg` / `sudo apt install ffmpeg`). Skips cleanly with instructions if `ffmpeg` is not installed.

---

## Quality & Security Standards

Every skill in `genxhub/skills` follows strict compatibility and hygiene rules verified by `node scripts/validate.mjs`:

- **Open Standard:** Conforms to the [Agent Skills (`SKILL.md`)](https://agentskills.io) and [Agent Plugins v1.0.0 (`plugin.json`)](https://agent-plugins.org/specification) specifications.
- **Zero opaque execution:** Plain, readable ESM JavaScript with zero `eval`, zero remote script fetching, zero npm install steps, and zero access to unrelated environment variables or secrets.
- **Cross-platform & verified:** Every exporter auto-detects local browsers across macOS, Windows, and Linux and verifies exact output pixel dimensions before handoff.

---

## Links

- **GenX Pro Website:** [genx.pro](https://genx.pro)
- **Documentation:** [genx.pro/docs](https://genx.pro/docs)
- **Ways to Earn (Referrals, Creator Program, Partnership):** [genx.pro/earn](https://genx.pro/earn)
- **Official Icons & Brand Kit:** [genx.pro/brand](https://genx.pro/brand)
- **License:** [MIT](./LICENSE)
