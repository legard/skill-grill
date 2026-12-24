#!/usr/bin/env node
// Standalone preflight checks for Skill Grill:
// - Node.js 22.x runtime check
// - Playwright Chromium availability
// - JS/MJS syntax check and JSON validation across public/, agents/, scripts/, test/
// - Runtime file & style-pack @import integrity
// - Asset manifest SHA-256 verification
// - i18n structural & placeholder parity across en / zh / ru

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tableProblems } from '../test/lib/i18n-check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REQUIRED_LANDING_FILES = [
  'index.html',
  'landing.js',
  'favicon.svg',
  'social-preview.png',
];

const REQUIRED_RUNTIME_FILES = [
  'index.html',
  'scene.css',
  'main.js',
  'rules.js',
  'act-one.js',
  'project.js',
  'sources.js',
  'receipts.js',
  'release.js',
  'demo.js',
  'build-graph.js',
  'workshops.js',
  'thursday.js',
  'workshop-ui.js',
  'scenarios.js',
  'codex.js',
  'guide.js',
  'solver.js',
  'ga-kernel.js',
  'sound.js',
  'motion-vfx.js',
  'portrait-motion.js',
  'game-feel.js',
  'desk.js',
  path.join('style-pack', 'entry.css'),
  path.join('style-pack', 'tokens.css'),
  path.join('style-pack', 'kit.css'),
  path.join('style-pack', 'theme.css'),
  path.join('i18n', 'en.json'),
  path.join('i18n', 'zh.json'),
  path.join('i18n', 'ru.json'),
  path.join('i18n', 'index.js'),
  path.join('i18n', 'plural.js'),
  path.join('assets', 'manifest.json'),
];

const PLACEHOLDER_RE = /\{\{[\w.-]+\}\}|\{[\w.-]+\}/gu;

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function collectPlaceholders(obj, prefix = '', out = new Map()) {
  if (typeof obj === 'string') {
    const tokens = [...obj.matchAll(PLACEHOLDER_RE)].map((m) => m[0]).sort();
    out.set(prefix, tokens.join('|'));
  } else if (Array.isArray(obj)) {
    obj.forEach((item, idx) => collectPlaceholders(item, `${prefix}[${idx}]`, out));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      collectPlaceholders(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

export function checkNodeVersion(versionStr = process.versions.node) {
  const raw = String(versionStr || '0').replace(/^v/i, '');
  const major = Number(raw.split('.')[0]);
  if (!Number.isInteger(major) || major !== 22) {
    return { ok: false, major, error: `Node.js 22.x (>=22.0.0 <23.0.0) required, found v${raw}` };
  }
  return { ok: true, major, error: null };
}

export async function runPreflight({
  rootDir = ROOT,
  quiet = false,
  nodeVersion = process.versions.node,
  skipBrowser = false,
} = {}) {
  const errors = [];
  const warnings = [];
  const log = (msg) => { if (!quiet) console.log(msg); };
  const publicDir = path.join(rootDir, 'public');
  const gameDir = path.join(publicDir, 'play');

  // 1. Node.js 22.x
  const nodeCheck = checkNodeVersion(nodeVersion);
  if (!nodeCheck.ok) errors.push(nodeCheck.error);
  else log(`[preflight] node v${String(nodeVersion).replace(/^v/i, '')} OK`);

  // 2. Playwright Chromium check
  if (!skipBrowser) {
    try {
      const { chromium } = await import('playwright');
      const exe = chromium.executablePath();
      if (!exe || !fs.existsSync(exe)) {
        errors.push(`Playwright Chromium not found (${exe || 'empty'}). Run: npx playwright install chromium`);
      } else {
        log(`[preflight] Playwright Chromium OK (${path.basename(exe)})`);
      }
    } catch (err) {
      errors.push(`Playwright import failed: ${err?.message || err}. Run: npm ci`);
    }
  }

  // 3. Required landing & game runtime files + style-pack @import chain
  const missingLanding = REQUIRED_LANDING_FILES.filter((rel) => !fs.existsSync(path.join(publicDir, rel)));
  const missingGame = REQUIRED_RUNTIME_FILES.filter((rel) => !fs.existsSync(path.join(gameDir, rel)));
  const missingFiles = [...missingLanding, ...missingGame.map((f) => path.join('play', f))];
  if (missingFiles.length) {
    errors.push(`Missing runtime files in public/: ${missingFiles.join(', ')}`);
  } else {
    log(`[preflight] landing + runtime files (${REQUIRED_LANDING_FILES.length + REQUIRED_RUNTIME_FILES.length}) OK`);
  }

  const entryCssPath = path.join(gameDir, 'style-pack', 'entry.css');
  if (fs.existsSync(entryCssPath)) {
    const entryCss = fs.readFileSync(entryCssPath, 'utf8');
    const importRe = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?/g;
    let m;
    while ((m = importRe.exec(entryCss)) !== null) {
      const target = m[1].trim();
      if (!target || /^https?:\/\//i.test(target)) continue;
      const resolved = path.join(gameDir, 'style-pack', target);
      if (!fs.existsSync(resolved)) {
        errors.push(`Broken CSS @import in style-pack/entry.css: ${target}`);
      }
    }
  }

  // 4. Asset manifest SHA-256 verification
  const manifestPath = path.join(gameDir, 'assets', 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
    let verifiedAssets = 0;
    for (const entry of assets) {
      if (!entry?.path) {
        errors.push('Invalid empty path in public/play/assets/manifest.json');
        continue;
      }
      const abs = path.join(gameDir, 'assets', entry.path.replace(/^\/+/, ''));
      if (!fs.existsSync(abs)) {
        errors.push(`Missing asset from manifest: assets/${entry.path}`);
        continue;
      }
      const buf = fs.readFileSync(abs);
      if (buf.length === 0) {
        errors.push(`Empty asset file: assets/${entry.path}`);
        continue;
      }
      if (entry.sha256) {
        const digest = crypto.createHash('sha256').update(buf).digest('hex');
        if (digest !== entry.sha256) {
          errors.push(`SHA-256 mismatch for assets/${entry.path}`);
          continue;
        }
      }
      verifiedAssets += 1;
    }
    log(`[preflight] asset manifest verified (${verifiedAssets}/${assets.length} files, SHA-256 OK)`);
  }

  // 5. JS/MJS syntax & JSON parse across project directories
  const scanDirs = ['public', 'agents', 'scripts', 'test'].map((d) => path.join(rootDir, d));
  const files = scanDirs.flatMap((d) => walkFiles(d));
  let jsCount = 0;
  let jsonCount = 0;
  for (const abs of files) {
    const ext = path.extname(abs).toLowerCase();
    const rel = path.relative(rootDir, abs);
    if (ext === '.js' || ext === '.mjs') {
      jsCount += 1;
      const isClassic = rel === path.join('public', 'play', 'ga-kernel.js');
      try {
        if (isClassic) {
          execFileSync(process.execPath, ['--input-type=commonjs', '--check'], {
            input: fs.readFileSync(abs, 'utf8'),
            stdio: ['pipe', 'pipe', 'pipe'],
          });
        } else {
          execFileSync(process.execPath, ['--input-type=module', '--check'], {
            input: fs.readFileSync(abs, 'utf8'),
            stdio: ['pipe', 'pipe', 'pipe'],
          });
        }
      } catch (err) {
        const stderr = err?.stderr ? String(err.stderr).trim() : String(err);
        errors.push(`Syntax error in ${rel}: ${stderr}`);
      }
    } else if (ext === '.json') {
      jsonCount += 1;
      try {
        JSON.parse(fs.readFileSync(abs, 'utf8'));
      } catch (err) {
        errors.push(`Invalid JSON in ${rel}: ${err?.message || err}`);
      }
    }
  }
  log(`[preflight] syntax check OK (${jsCount} JS/MJS, ${jsonCount} JSON)`);

  // 6. i18n structural parity & placeholder check (en / zh / ru)
  const i18nProblems = tableProblems({
    root: rootDir,
    path: (rel) => path.join(rootDir, rel),
    languages: {
      default: 'en',
      locales: ['en', 'zh', 'ru'],
      dir: 'public/play/i18n',
    },
  });
  for (const problem of i18nProblems) {
    errors.push(`i18n: ${problem}`);
  }

  const enPath = path.join(gameDir, 'i18n', 'en.json');
  if (fs.existsSync(enPath)) {
    const enPlaceholders = collectPlaceholders(JSON.parse(fs.readFileSync(enPath, 'utf8')));
    for (const loc of ['zh', 'ru']) {
      const locPath = path.join(gameDir, 'i18n', `${loc}.json`);
      if (!fs.existsSync(locPath)) continue;
      const locPlaceholders = collectPlaceholders(JSON.parse(fs.readFileSync(locPath, 'utf8')));
      const mismatches = [];
      for (const [k, expected] of enPlaceholders.entries()) {
        const actual = locPlaceholders.get(k);
        if (actual !== expected) {
          mismatches.push(`${k} (expected [${expected}], got [${actual ?? 'missing'}])`);
        }
      }
      if (mismatches.length) {
        errors.push(`i18n placeholder mismatch in ${loc}.json (${mismatches.length}): ${mismatches.slice(0, 5).join('; ')}`);
      }
    }
    if (!i18nProblems.length) {
      log(`[preflight] i18n parity & placeholders OK (en / zh / ru, ${enPlaceholders.size} strings)`);
    }
  }

  for (const w of warnings) {
    if (!quiet) console.warn(`[preflight] WARN: ${w}`);
  }
  if (errors.length > 0) {
    for (const e of errors) console.error(`[preflight] FAIL: ${e}`);
    process.exitCode = 1;
    return { ok: false, errors, warnings, jsCount, jsonCount };
  }
  log('[preflight] ALL CHECKS PASSED');
  return { ok: true, errors, warnings, jsCount, jsonCount };
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const skipBrowser = process.argv.includes('--no-browser');
  runPreflight({ skipBrowser }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
