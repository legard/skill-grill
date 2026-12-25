#!/usr/bin/env node
// Standalone preflight checks for Skill Grill:
// - Node.js 22.x runtime check
// - Playwright Chromium availability
// - JS/MJS syntax check and JSON validation across public/, agents/, scripts/, test/
// - Runtime file & style-pack @import integrity
// - Asset manifest SHA-256 verification
// - i18n structural, placeholder, untranslated, and glossary parity across en / zh / ru
// - Landing page (public/landing.js) i18n, verbatim token, and glossary validation

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { localizationDiagnostics, tableProblems } from '../test/lib/i18n-check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SUPPORTED_LOCALES = ['en', 'zh', 'ru'];
const GLOSSARY_REL_PATH = 'test/fixtures/glossary.json';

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
  'domain-core.js',
  'run.js',
  'daily.js',
  'duels.js',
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
  path.join('style-pack', 'engines.mjs'),
  path.join('style-pack', 'recipes.mjs'),
  path.join('style-pack', 'tokens.mjs'),
  path.join('style-pack', 'pack.json'),
  path.join('i18n', 'en.json'),
  path.join('i18n', 'zh.json'),
  path.join('i18n', 'ru.json'),
  path.join('i18n', 'index.js'),
  path.join('i18n', 'plural.js'),
  path.join('assets', 'manifest.json'),
];

const PLACEHOLDER_RE = /\{\{[\w.-]+\}\}|\{[\w.-]+\}/gu;
const HTML_TAG_RE = /<\/?[a-z][a-z0-9-]*(?:\s+[^<>]*)?\/?>/giu;
const SLASH_CMD_RE = /(?<![\w/])\/[a-z][a-z0-9-]*/gu;
const VERBATIM_REF_RE = /\b(?:mattpocock\/skills|[A-Z][A-Z0-9_-]*\.md)\b/gu;
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/u;
const CYRILLIC_RE = /[А-Яа-яЁё]/u;
const LETTER_RE = /\p{L}/u;

const LANDING_SHARED_BRAND_KEYS = new Set(['/brand', '/titleLead', '/titleAccent']);

const LANDING_GLOSSARY_CHECKS = [
  { term: 'brand_skill_grill', keys: ['/pageTitle', '/brand', '/titleLead+/titleAccent'] },
  { term: 'mode_ship_week', keys: ['/campaign'] },
  { term: 'mode_free_run', keys: ['/run'] },
  { term: 'mode_daily_grill', keys: ['/daily'] },
  { term: 'mode_skill_codex', keys: ['/codex'] },
  { term: 'cast_bot', keys: ['/desc', '/about/1'] },
];

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeProse(text) {
  return String(text).replace(PLACEHOLDER_RE, ' ').normalize('NFKC').replace(/\s+/gu, ' ').trim();
}

function foldedText(text) {
  return String(text).normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
}

function matchesGlossaryTerm(text, term) {
  const normalized = foldedText(term);
  const pattern = normalized.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const edge = '[\\p{L}\\p{M}\\p{N}]';
  const bounded = /^[\p{Script=Latin}\p{M}\d]/u.test(normalized)
    && /[\p{Script=Latin}\p{M}\d]$/u.test(normalized);
  return new RegExp(bounded ? `(?<!${edge})${pattern}(?!${edge})` : pattern, 'u')
    .test(normalizeProse(text).toLowerCase());
}

function flattenEntries(value, pointer = '', out = new Map()) {
  if (Array.isArray(value)) {
    out.set(pointer, { type: 'array', length: value.length });
    value.forEach((child, idx) => flattenEntries(child, `${pointer}/${idx}`, out));
  } else if (isPlainObject(value)) {
    out.set(pointer, { type: 'object' });
    for (const [key, child] of Object.entries(value)) {
      const part = key.replace(/~/gu, '~0').replace(/\//gu, '~1');
      flattenEntries(child, `${pointer}/${part}`, out);
    }
  } else {
    out.set(pointer, { type: value === null ? 'null' : typeof value, value });
  }
  return out;
}

function sortedMatches(text, regex) {
  return [...String(text).matchAll(regex)].map((m) => m[0]).sort().join('|');
}

export function extractLandingCopy(source) {
  const match = /\b(?:export\s+)?const\s+COPY\s*=\s*\{/u.exec(source);
  if (!match) {
    return { copy: null, error: 'Could not find `const COPY = { ... }` in public/landing.js' };
  }
  const openIdx = match.index + match[0].length - 1;
  let depth = 0;
  let quote = null;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;
  let endIdx = -1;

  for (let i = openIdx; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }

  if (endIdx < 0) {
    return { copy: null, error: 'Unterminated COPY object literal in public/landing.js' };
  }

  const literal = source.slice(openIdx, endIdx);
  try {
    const copy = vm.runInNewContext(`(${literal})`, Object.create(null), { timeout: 500 });
    if (!isPlainObject(copy)) {
      return { copy: null, error: 'COPY in public/landing.js must evaluate to an object' };
    }
    return { copy, error: null };
  } catch (err) {
    return { copy: null, error: `Failed to evaluate COPY in public/landing.js: ${err?.message || err}` };
  }
}

export function validateLandingCopy({ landingPath, glossaryPath }) {
  const errors = [];
  if (!fs.existsSync(landingPath)) {
    return { errors: [`Missing landing script: ${landingPath}`], stringCount: 0 };
  }

  const source = fs.readFileSync(landingPath, 'utf8');
  const { copy, error } = extractLandingCopy(source);
  if (error || !copy) {
    return { errors: [`landing i18n: ${error || 'invalid COPY object'}`], stringCount: 0 };
  }

  const declaredLocales = Object.keys(copy);
  const missingLocales = SUPPORTED_LOCALES.filter((loc) => !isPlainObject(copy[loc]));
  const extraLocales = declaredLocales.filter((loc) => !SUPPORTED_LOCALES.includes(loc));
  if (missingLocales.length) {
    errors.push(`landing i18n: missing locale object(s) in COPY: ${missingLocales.join(', ')}`);
  }
  if (extraLocales.length) {
    errors.push(`landing i18n: unexpected locale key(s) in COPY: ${extraLocales.join(', ')}`);
  }
  if (missingLocales.length) {
    return { errors, stringCount: 0 };
  }

  const tables = new Map(SUPPORTED_LOCALES.map((loc) => [loc, flattenEntries(copy[loc])]));
  const enTable = tables.get('en');
  const enStrings = new Map(
    [...enTable.entries()].filter(([, leaf]) => leaf.type === 'string').map(([k, leaf]) => [k, leaf.value]),
  );

  for (const loc of SUPPORTED_LOCALES) {
    const table = tables.get(loc);
    const missing = [...enTable.keys()].filter((k) => !table.has(k));
    const extra = [...table.keys()].filter((k) => !enTable.has(k));
    const shape = [...table.entries()]
      .filter(([k, leaf]) => enTable.has(k)
        && (enTable.get(k).type !== leaf.type || enTable.get(k).length !== leaf.length))
      .map(([k]) => k);
    const strings = [...table.entries()].filter(([, leaf]) => leaf.type === 'string');
    const empty = strings.filter(([, leaf]) => !leaf.value.trim()).map(([k]) => k);

    if (missing.length) errors.push(`landing i18n: ${loc} is missing keys (${missing.join(', ')})`);
    if (extra.length) errors.push(`landing i18n: ${loc} has unexpected keys (${extra.join(', ')})`);
    if (shape.length) errors.push(`landing i18n: ${loc} shape differs at (${shape.join(', ')})`);
    if (empty.length) errors.push(`landing i18n: ${loc} has empty strings (${empty.join(', ')})`);

    if (loc === 'en') {
      const badScript = strings
        .filter(([, leaf]) => CJK_RE.test(leaf.value) || CYRILLIC_RE.test(leaf.value))
        .map(([k]) => k);
      if (badScript.length) {
        errors.push(`landing i18n: en contains non-English script at (${badScript.join(', ')})`);
      }
      continue;
    }

    const placeholderMismatches = [];
    const htmlMismatches = [];
    const slashMismatches = [];
    const refMismatches = [];
    const untranslated = [];

    for (const [key, enVal] of enStrings.entries()) {
      const leaf = table.get(key);
      if (!leaf || leaf.type !== 'string') continue;
      const locVal = leaf.value;

      const enPh = sortedMatches(enVal, PLACEHOLDER_RE);
      const locPh = sortedMatches(locVal, PLACEHOLDER_RE);
      if (enPh !== locPh) {
        placeholderMismatches.push(`${key} (expected [${enPh}], got [${locPh}])`);
      }

      const enHtml = sortedMatches(enVal, HTML_TAG_RE);
      const locHtml = sortedMatches(locVal, HTML_TAG_RE);
      if (enHtml !== locHtml) {
        htmlMismatches.push(`${key} (expected [${enHtml}], got [${locHtml}])`);
      }

      const enSlash = sortedMatches(enVal.replace(HTML_TAG_RE, ' '), SLASH_CMD_RE);
      const locSlash = sortedMatches(locVal.replace(HTML_TAG_RE, ' '), SLASH_CMD_RE);
      if (enSlash !== locSlash) {
        slashMismatches.push(`${key} (expected [${enSlash}], got [${locSlash}])`);
      }

      const enRef = sortedMatches(enVal, VERBATIM_REF_RE);
      const locRef = sortedMatches(locVal, VERBATIM_REF_RE);
      if (enRef !== locRef) {
        refMismatches.push(`${key} (expected [${enRef}], got [${locRef}])`);
      }

      if (LETTER_RE.test(normalizeProse(enVal))
        && foldedText(enVal) === foldedText(locVal)
        && !(loc === 'zh' && LANDING_SHARED_BRAND_KEYS.has(key))) {
        untranslated.push(key);
      }
    }

    if (placeholderMismatches.length) {
      errors.push(`landing i18n placeholder mismatch in ${loc}: ${placeholderMismatches.join('; ')}`);
    }
    if (htmlMismatches.length) {
      errors.push(`landing i18n HTML tag mismatch in ${loc}: ${htmlMismatches.join('; ')}`);
    }
    if (slashMismatches.length) {
      errors.push(`landing i18n slash command mismatch in ${loc}: ${slashMismatches.join('; ')}`);
    }
    if (refMismatches.length) {
      errors.push(`landing i18n verbatim token mismatch in ${loc}: ${refMismatches.join('; ')}`);
    }
    if (untranslated.length) {
      errors.push(`landing i18n untranslated ${loc} keys matching en: ${untranslated.join(', ')}`);
    }
  }

  // Glossary compliance for landing page copy
  if (!fs.existsSync(glossaryPath)) {
    errors.push(`landing glossary: missing ${GLOSSARY_REL_PATH}`);
    return { errors, stringCount: enStrings.size };
  }

  let glossary;
  try {
    glossary = JSON.parse(fs.readFileSync(glossaryPath, 'utf8'));
  } catch (err) {
    errors.push(`landing glossary: invalid JSON in ${GLOSSARY_REL_PATH}: ${err?.message || err}`);
    return { errors, stringCount: enStrings.size };
  }

  const terms = isPlainObject(glossary?.terms) ? glossary.terms : {};
  const stringsByLocale = new Map(SUPPORTED_LOCALES.map((loc) => {
    const map = new Map(
      [...tables.get(loc).entries()]
        .filter(([, leaf]) => leaf.type === 'string')
        .map(([k, leaf]) => [k, leaf.value]),
    );
    if (map.has('/titleLead') && map.has('/titleAccent')) {
      map.set('/titleLead+/titleAccent', `${map.get('/titleLead')}${map.get('/titleAccent')}`);
    }
    return [loc, map];
  }));

  // 1. Disallow all glossary avoid terms across all landing strings
  for (const [termId, entry] of Object.entries(terms)) {
    for (const loc of SUPPORTED_LOCALES) {
      const localeSpec = entry?.locales?.[loc];
      const avoid = Array.isArray(localeSpec?.avoid) ? localeSpec.avoid : [];
      if (!avoid.length) continue;
      for (const [key, value] of stringsByLocale.get(loc).entries()) {
        const forbidden = avoid.find((form) => matchesGlossaryTerm(value, form));
        if (forbidden) {
          errors.push(
            `landing glossary (${termId} ${loc} ${key}): Found “${forbidden}”. Use “${localeSpec.preferred}”.`,
          );
        }
      }
    }
  }

  // 2. Require canonical preferred/variant terms on mapped landing keys
  for (const { term, keys } of LANDING_GLOSSARY_CHECKS) {
    const entry = terms[term];
    if (!isPlainObject(entry?.locales)) {
      errors.push(`landing glossary: term “${term}” missing from ${GLOSSARY_REL_PATH}`);
      continue;
    }
    for (const loc of SUPPORTED_LOCALES) {
      const localeSpec = entry.locales[loc];
      if (!localeSpec?.preferred) {
        errors.push(`landing glossary: term “${term}” missing locale “${loc}” in ${GLOSSARY_REL_PATH}`);
        continue;
      }
      const allowed = [localeSpec.preferred, ...(Array.isArray(localeSpec.variants) ? localeSpec.variants : [])];
      for (const key of keys) {
        const value = stringsByLocale.get(loc).get(key);
        if (value === undefined) {
          errors.push(`landing glossary (${term} ${loc} ${key}): expected landing string key is missing`);
          continue;
        }
        if (!allowed.some((form) => matchesGlossaryTerm(value, form))) {
          errors.push(
            `landing glossary (${term} ${loc} ${key}): Use “${localeSpec.preferred}” or an approved variant.`,
          );
        }
      }
    }
  }

  return { errors, stringCount: enStrings.size };
}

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
    out.set(prefix, sortedMatches(obj, PLACEHOLDER_RE));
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

  // 6. i18n structural parity, placeholder parity, and glossary diagnostics (en / zh / ru)
  const i18nPkg = {
    root: rootDir,
    path: (rel) => path.join(rootDir, rel),
    languages: {
      default: 'en',
      locales: SUPPORTED_LOCALES,
      dir: 'public/play/i18n',
    },
    manifest: {
      i18n: {
        default: 'en',
        locales: SUPPORTED_LOCALES,
        dir: 'public/play/i18n',
        glossary: GLOSSARY_REL_PATH,
      },
    },
  };

  const i18nProblems = tableProblems(i18nPkg);
  for (const problem of i18nProblems) {
    errors.push(`i18n: ${problem}`);
  }

  const diagnostics = localizationDiagnostics(i18nPkg);
  for (const finding of diagnostics.glossary.findings) {
    const where = [finding.term, finding.lang, finding.key].filter(Boolean).join(' ');
    errors.push(`i18n glossary${where ? ` (${where})` : ''}: ${finding.message}`);
  }
  for (const item of diagnostics.untranslated) {
    errors.push(`i18n untranslated (${item.kind}) at ${item.key} [${item.locales.join(', ')}]`);
  }

  let placeholderIssueCount = 0;
  let enStringCount = 0;
  const enPath = path.join(gameDir, 'i18n', 'en.json');
  if (fs.existsSync(enPath)) {
    try {
      const enPlaceholders = collectPlaceholders(JSON.parse(fs.readFileSync(enPath, 'utf8')));
      enStringCount = enPlaceholders.size;
      for (const loc of SUPPORTED_LOCALES.filter((l) => l !== 'en')) {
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
          placeholderIssueCount += mismatches.length;
          errors.push(`i18n placeholder mismatch in ${loc}.json (${mismatches.length}): ${mismatches.slice(0, 5).join('; ')}`);
        }
      }
    } catch {
      // Invalid JSON already reported in syntax check and tableProblems
    }
  }
  if (!i18nProblems.length && !diagnostics.glossary.findings.length && !diagnostics.untranslated.length && !placeholderIssueCount) {
    log(`[preflight] i18n parity, placeholders & glossary OK (en / zh / ru, ${enStringCount} strings)`);
  }

  // 7. Landing page (public/landing.js) i18n, verbatim token & glossary validation
  const landingCheck = validateLandingCopy({
    landingPath: path.join(publicDir, 'landing.js'),
    glossaryPath: path.join(rootDir, GLOSSARY_REL_PATH),
  });
  for (const problem of landingCheck.errors) {
    errors.push(problem);
  }
  if (!landingCheck.errors.length) {
    log(`[preflight] landing i18n & glossary OK (en / zh / ru, ${landingCheck.stringCount} strings)`);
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
