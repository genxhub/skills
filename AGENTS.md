# AGENTS.md — `genxhub/skills`

Guidelines for AI coding agents and contributors authoring or maintaining skills in this repository.

## Repository Structure

```text
genxhub/skills/
├── LICENSE                # MIT License
├── README.md              # Public catalog & install instructions
├── AGENTS.md              # Agent authoring rules (this file)
├── plugin.json            # Closed-schema Agent Plugins v1.0.0 manifest
├── scripts/
│   └── validate.mjs       # Zero-dependency repository & skill validator
└── skills/
    └── <skill-name>/
        ├── SKILL.md       # Entry point (< 24 KB body, progressive disclosure)
        ├── references/    # Deep guides, specs, and templates loaded on demand
        └── scripts/       # Zero-dependency, cross-platform executable helpers
```

## Skill Authoring Standards

Every skill under `skills/<skill-name>/` must satisfy both the open **Agent Skills (`agentskills.io`)** specification and **GenX Pro**'s native loader (`/addskill`):

1. **Skill directory & `name`:** Lowercase kebab-case matching `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` (1–64 chars). Folder name must match `name:` in `SKILL.md`.
2. **Single-line YAML frontmatter:** Keep `name`, `description`, `license`, and `compatibility` on single lines (avoid YAML `|` or `>` block scalars so lightweight frontmatter parsers read them reliably). Keep `description` under 1,024 chars and `compatibility` under 500 chars.
3. **Progressive disclosure & size budget:** Keep `SKILL.md` concise (~120–220 lines, strictly under 24 KB body UTF-8) so agents load it fast without context bloat. Place detailed tables, design templates, and export contracts inside `references/*.md`.
4. **Safe companion filenames:** Never name `.json`, `.yaml`, `.yml`, `.txt`, `.env`, `.ini`, `.cfg`, `.conf`, or `.toml` files with words like `token`, `secret`, `credential`, `password`, or `apikey` (GenX Pro's skill security filter hides secret-looking data files from agents). Keep `.md` and `.css` names clear and descriptive.
5. **Dual-runtime design:** Skills must work seamlessly inside **GenX Pro** (leveraging native Beast Agent image/media tools and Code Station's embedded browser when available) AND gracefully in **Claude Code**, **Codex**, **Cursor**, **Windsurf**, and **Gemini CLI** without hard-failing when GenX-only tools are unavailable.
6. **Zero-dependency, cross-platform scripts:**
   - Use only Node.js built-in modules (`node:fs`, `node:path`, `node:os`, `node:child_process`, `node:url`).
   - Support **macOS, Windows, and Linux** when locating browsers or optional CLIs (`ffmpeg`, `magick`), and allow environment overrides (`CHROME_PATH`, `FFMPEG_PATH`, `MAGICK_PATH`).
   - Use `os.tmpdir()` instead of hardcoded `/tmp/`.
   - Never use `eval()`, `new Function()`, remote script downloads (`curl | sh`), or read unrelated environment variables.
   - Never include symlinks inside a skill directory.

## `plugin.json` Rules

`plugin.json` follows the closed-world **Agent Plugins v1.0.0** schema (`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`). Do not add unlisted top-level properties (such as an inline `skills` array); skills are discovered automatically from `skills/*/SKILL.md`.

## Validation & Verification

Run the repository validator before committing or publishing:

```bash
node scripts/validate.mjs
```

All skills must also pass a real end-to-end dogfood run (generating actual deliverables and visually inspecting rendered PNG/PDF/video outputs) before being published.
