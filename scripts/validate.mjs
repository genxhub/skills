#!/usr/bin/env node
/**
 * Zero-dependency validator for genxhub/skills.
 * Checks Agent Plugins v1.0.0 manifest, Agent Skills (agentskills.io) frontmatter,
 * GenX Pro /addskill compatibility limits, safe filenames, broken references, and script syntax.
 *
 * Usage:
 *   node scripts/validate.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PLUGIN_NAME_RE = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const ALLOWED_PLUGIN_KEYS = new Set([
  '$schema',
  'name',
  'version',
  'description',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'extensions',
]);
const ALLOWED_AUTHOR_KEYS = new Set(['name', 'email', 'url']);
const ALLOWED_SKILL_FRONTMATTER_KEYS = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
]);

// Matches GenX Pro app/electron/tools/main/skillFiles.ts security filters
const SECRET_KEY_FILE_RE = /\.(pem|key|p12|pfx|keystore|jks)$/i;
const SECRET_WORD_RE = /(token|credential|secret|passw|apikey|api[-_]key|private[-_]?key)/i;
const DATA_FILE_RE = /(\.(json|ya?ml|env|txt|ini|cfg|conf|toml)|^[^.]+)$/i;

const MAX_SKILL_FILES = 500;
const MAX_SKILL_BYTES = 10 * 1024 * 1024;
const MAX_SKILL_DEPTH = 6;
const MAX_SYNC_BODY_BYTES = 24 * 1024;
const MAX_DESCRIPTION_CHARS = 1024;
const MAX_COMPATIBILITY_CHARS = 500;

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function rel(absPath) {
  return path.relative(REPO_ROOT, absPath).split(path.sep).join('/');
}

function checkRootFiles() {
  for (const name of ['LICENSE', 'README.md', 'AGENTS.md', 'plugin.json']) {
    const abs = path.join(REPO_ROOT, name);
    if (!fs.existsSync(abs)) {
      fail(`Missing required root file: ${name}`);
      continue;
    }
    const st = fs.lstatSync(abs);
    if (!st.isFile() || st.size === 0) {
      fail(`Root file must be a non-empty regular file: ${name}`);
    }
  }
}

function checkPluginJson() {
  const abs = path.join(REPO_ROOT, 'plugin.json');
  if (!fs.existsSync(abs)) return;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    fail(`plugin.json is invalid JSON: ${err.message}`);
    return;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    fail('plugin.json root must be a JSON object');
    return;
  }
  if (data.$schema !== 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json') {
    fail('plugin.json $schema must equal "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"');
  }
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 64 || !PLUGIN_NAME_RE.test(data.name)) {
    fail(`plugin.json name is invalid: ${JSON.stringify(data.name)}`);
  }
  for (const key of Object.keys(data)) {
    if (!ALLOWED_PLUGIN_KEYS.has(key)) {
      fail(`plugin.json contains disallowed property "${key}" (closed schema)`);
    }
  }
  if (data.author !== undefined) {
    if (!data.author || typeof data.author !== 'object' || Array.isArray(data.author)) {
      fail('plugin.json author must be an object');
    } else {
      for (const k of Object.keys(data.author)) {
        if (!ALLOWED_AUTHOR_KEYS.has(k)) {
          fail(`plugin.json author contains disallowed property "${k}"`);
        }
        if (typeof data.author[k] !== 'string') {
          fail(`plugin.json author.${k} must be a string`);
        }
      }
    }
  }
  if (data.keywords !== undefined) {
    if (!Array.isArray(data.keywords) || !data.keywords.every((k) => typeof k === 'string')) {
      fail('plugin.json keywords must be an array of strings');
    }
  }
}

function parseSingleLineFrontmatter(text, fileLabel) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    fail(`${fileLabel}: must start with YAML frontmatter "---"`);
    return null;
  }
  const openLen = text.startsWith('---\r\n') ? 5 : 4;
  const after = text.slice(openLen);
  const closeMatch = after.match(/(^|\n)---[ \t]*(\r?\n|$)/);
  if (!closeMatch || closeMatch.index === undefined) {
    fail(`${fileLabel}: missing closing YAML frontmatter "---"`);
    return null;
  }
  const sliceEnd = closeMatch[1] === '\n' ? closeMatch.index + 1 : closeMatch.index;
  const fmRaw = after.slice(0, sliceEnd);
  const body = after.slice(closeMatch.index + closeMatch[0].length);

  const fields = {};
  for (const rawLine of fmRaw.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, '');
    if (!line || line.trimStart().startsWith('#')) continue;
    if (/^\s+/.test(line)) {
      fail(`${fileLabel}: multiline or nested YAML frontmatter line not allowed ("${line.trim()}") — keep frontmatter single-line for full parser compatibility`);
      continue;
    }
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/);
    if (!m) {
      fail(`${fileLabel}: unparseable frontmatter line "${line}"`);
      continue;
    }
    const key = m[1];
    let val = m[2];
    if (/^[|>][-+]?$/.test(val)) {
      fail(`${fileLabel}: frontmatter "${key}" uses a YAML block scalar ("${val}") — use a single line`);
      continue;
    }
    if (!ALLOWED_SKILL_FRONTMATTER_KEYS.has(key)) {
      fail(`${fileLabel}: frontmatter key "${key}" is not in the standard Agent Skills schema`);
    }
    if ((val.startsWith('"') && val.endsWith('"') && val.length >= 2) || (val.startsWith("'") && val.endsWith("'") && val.length >= 2)) {
      val = val.slice(1, -1);
    }
    fields[key] = val;
  }
  return { fields, body };
}

function checkScriptFile(absPath, isSkillScript) {
  const label = rel(absPath);
  try {
    execFileSync(process.execPath, ['--check', absPath], { stdio: 'pipe' });
  } catch (err) {
    fail(`${label}: Node syntax check failed: ${err.stderr?.toString() || err.message}`);
    return;
  }
  const src = fs.readFileSync(absPath, 'utf8');
  if (/\beval\s*\(/.test(src) || /\bnew\s+Function\s*\(/.test(src)) {
    fail(`${label}: forbidden dynamic code execution (eval / new Function)`);
  }
  if (/\b(curl|wget)\b[^\n]*\|\s*(sh|bash|zsh)\b/i.test(src)) {
    fail(`${label}: forbidden remote pipe-to-shell pattern`);
  }
  if (isSkillScript && /["']\/tmp\//.test(src)) {
    fail(`${label}: hardcoded "/tmp/" path — use os.tmpdir() for Windows/macOS/Linux portability`);
  }
}

function validateSkillDir(skillDir, folderName) {
  const skillLabel = `skills/${folderName}`;
  if (!SKILL_NAME_RE.test(folderName) || folderName.length > 64) {
    fail(`${skillLabel}: invalid skill folder name (must be lowercase kebab-case, 1–64 chars)`);
  }

  const skillMdPath = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) {
    fail(`${skillLabel}: missing SKILL.md`);
    return;
  }
  if (fs.lstatSync(skillMdPath).isSymbolicLink()) {
    fail(`${skillLabel}/SKILL.md: must be a regular file, not a symlink`);
    return;
  }

  const raw = fs.readFileSync(skillMdPath, 'utf8');
  const parsed = parseSingleLineFrontmatter(raw, `${skillLabel}/SKILL.md`);
  if (parsed) {
    const { fields, body } = parsed;
    if (fields.name !== folderName) {
      fail(`${skillLabel}/SKILL.md: frontmatter name "${fields.name || ''}" must match folder name "${folderName}"`);
    }
    if (!fields.description || fields.description.trim().length < 20) {
      fail(`${skillLabel}/SKILL.md: frontmatter description must be non-empty and descriptive`);
    } else if (fields.description.length > MAX_DESCRIPTION_CHARS) {
      fail(`${skillLabel}/SKILL.md: description exceeds ${MAX_DESCRIPTION_CHARS} chars (${fields.description.length})`);
    }
    if (fields.compatibility && fields.compatibility.length > MAX_COMPATIBILITY_CHARS) {
      fail(`${skillLabel}/SKILL.md: compatibility exceeds ${MAX_COMPATIBILITY_CHARS} chars (${fields.compatibility.length})`);
    }

    const bodyBytes = Buffer.byteLength(body, 'utf8');
    if (bodyBytes > MAX_SYNC_BODY_BYTES) {
      fail(`${skillLabel}/SKILL.md: body is ${bodyBytes} bytes (exceeds ${MAX_SYNC_BODY_BYTES}-byte GenX Pro inline sync budget)`);
    }
    if (body.trim().length < 100) {
      fail(`${skillLabel}/SKILL.md: body is unexpectedly short`);
    }

    // Verify all backticked references/* or scripts/* paths exist in the skill folder
    const refMatches = body.matchAll(/`((?:references|scripts)\/[A-Za-z0-9._/-]+)`/g);
    const checked = new Set();
    for (const m of refMatches) {
      const target = m[1];
      if (target.includes('*') || target.endsWith('/')) continue;
      if (checked.has(target)) continue;
      checked.add(target);
      const targetAbs = path.join(skillDir, ...target.split('/'));
      if (!fs.existsSync(targetAbs)) {
        fail(`${skillLabel}/SKILL.md: references missing file "${target}"`);
      }
    }
  }

  // Walk entire skill directory for caps, symlinks, hidden files, secret filenames, and JS syntax
  let fileCount = 0;
  let totalBytes = 0;
  function walk(dir, depth) {
    if (depth > MAX_SKILL_DEPTH) {
      fail(`${skillLabel}: directory depth exceeds ${MAX_SKILL_DEPTH} at ${rel(dir)}`);
      return;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) {
        fail(`${rel(abs)}: symlinks are forbidden inside skills`);
        continue;
      }
      if (entry.name.startsWith('.')) {
        if (entry.name === '.DS_Store') {
          warn(`${rel(abs)}: .DS_Store should be removed before publishing`);
        } else {
          fail(`${rel(abs)}: hidden files/folders are forbidden inside skills`);
        }
        continue;
      }
      if (st.isDirectory()) {
        if (entry.name === 'node_modules') {
          fail(`${rel(abs)}: node_modules is forbidden inside skills (use zero-dependency scripts)`);
          continue;
        }
        walk(abs, depth + 1);
      } else if (st.isFile()) {
        fileCount++;
        totalBytes += st.size;
        if (SECRET_KEY_FILE_RE.test(entry.name) || (SECRET_WORD_RE.test(entry.name) && DATA_FILE_RE.test(entry.name))) {
          fail(`${rel(abs)}: filename matches GenX Pro's secret-file filter — rename it so agents can read it`);
        }
        if (entry.name.endsWith('.mjs') || entry.name.endsWith('.js') || entry.name.endsWith('.cjs')) {
          checkScriptFile(abs, true);
        }
      }
    }
  }

  walk(skillDir, 0);

  if (fileCount > MAX_SKILL_FILES) {
    fail(`${skillLabel}: ${fileCount} files exceeds cap of ${MAX_SKILL_FILES}`);
  }
  if (totalBytes > MAX_SKILL_BYTES) {
    fail(`${skillLabel}: ${totalBytes} bytes exceeds cap of ${MAX_SKILL_BYTES}`);
  }
  console.log(`  OK  ${skillLabel} (${fileCount} files, ${(totalBytes / 1024).toFixed(1)} KB)`);
}

function main() {
  console.log(`Validating ${REPO_ROOT} ...`);
  checkRootFiles();
  checkPluginJson();

  // Syntax-check repo root scripts (including this validator)
  const rootScriptsDir = path.join(REPO_ROOT, 'scripts');
  if (fs.existsSync(rootScriptsDir)) {
    for (const entry of fs.readdirSync(rootScriptsDir, { withFileTypes: true })) {
      if (entry.isFile() && /\.(m?js|cjs)$/.test(entry.name)) {
        const scriptAbs = path.join(rootScriptsDir, entry.name);
        if (scriptAbs === __filename) {
          execFileSync(process.execPath, ['--check', scriptAbs], { stdio: 'pipe' });
        } else {
          checkScriptFile(scriptAbs, false);
        }
      }
    }
  }

  const skillsRoot = path.join(REPO_ROOT, 'skills');
  if (!fs.existsSync(skillsRoot)) {
    fail('Missing skills/ directory');
  } else {
    const entries = fs.readdirSync(skillsRoot, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
    const dirs = entries.filter((e) => e.isDirectory());
    if (dirs.length === 0) {
      fail('skills/ directory contains no skill folders');
    }
    for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
      validateSkillDir(path.join(skillsRoot, d.name), d.name);
    }
  }

  if (warnings.length > 0) {
    console.log('\nWarnings:');
    for (const w of warnings) console.log(`  WARN  ${w}`);
  }

  if (errors.length > 0) {
    console.error('\nValidation FAILED:');
    for (const e of errors) console.error(`  FAIL  ${e}`);
    process.exit(1);
  }

  console.log('\nAll checks passed.');
}

main();
