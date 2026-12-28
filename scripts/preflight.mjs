#!/usr/bin/env node
// Standalone preflight checks for Skill Grill:
// - Node.js 22.x runtime check
// - Playwright Chromium availability
// - JS/MJS syntax check and JSON validation across public/, agents/, scripts/, test/
// - Runtime file & style-pack @import integrity
// - Asset manifest SHA-256 verification
// - i18n structural, placeholder, untranslated, and glossary parity across en / zh / ru
// - Landing page (public/landing.js + unified i18n `landing` namespace) i18n, verbatim token, and glossary validation

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizationDiagnostics, matchesTerm, tableProblems } from '../test/lib/i18n-check.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SUPPORTED_LOCALES = ['en', 'zh', 'ru'];
const GLOSSARY_REL_PATH = 'test/fixtures/glossary.json';

const REQUIRED_LANDING_FILES = [
  '.nojekyll',
  'index.html',
  'landing.js',
  'favicon.svg',
  'social-preview.png',
  path.join('i18n', 'landing-en.json'),
  path.join('i18n', 'landing-zh.json'),
  path.join('i18n', 'landing-ru.json'),
];

const LANDING_JSON_MAX_BYTES = 5 * 1024;

const REQUIRED_RUNTIME_FILES = [
  'index.html',
  'layout.css',
  'cards-board.css',
  'modals.css',
  'boss.css',
  'workshops.css',
  'roguelite.css',
  'main.js',
  'ui-shared.js',
  'storage.js',
  'disclosures.js',
  'fx-bridge.js',
  'board-ui.js',
  'modals-ui.js',
  'run-map-ui.js',
  'modes-modal-ui.js',
  'end-modal-ui.js',
  'domain-core.js',
  'run.js',
  'daily.js',
  'duels.js',
  'boss.js',
  'hints.js',
  'view-model.js',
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
  'forecast.js',
  'guide.js',
  'solver.js',
  'ga-kernel.js',
  'sound-themes.js',
  'sound.js',
  'motion-vfx.js',
  'portrait-motion.js',
  'game-feel.js',
  'desk.js',
  path.join('style-pack', 'tokens.css'),
  path.join('style-pack', 'kit.css'),
  path.join('i18n', 'en.json'),
  path.join('i18n', 'zh.json'),
  path.join('i18n', 'ru.json'),
  path.join('i18n', 'index.js'),
  path.join('i18n', 'plural.js'),
  path.join('i18n', 'preload.js'),
  path.join('assets', 'manifest.json'),
];

const PLACEHOLDER_RE = /\{\{[\w.-]+\}\}|\{[\w.-]+\}/gu;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;
const EXTERNAL_OR_NON_FILE_REF_RE = /^(?:https?:|mailto:|tel:|data:|javascript:|blob:|about:|#|\/\/)/i;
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
  return matchesTerm(text, term);
}

function decodeHtmlEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, '\u00A0');
}

function normalizeHtmlText(text) {
  return decodeHtmlEntities(text).replace(/\s+/gu, ' ').trim();
}

function resolveDottedKey(obj, dotted) {
  if (!isPlainObject(obj) || typeof dotted !== 'string' || !dotted) return undefined;
  if (Object.hasOwn(obj, dotted)) return obj[dotted];
  let cur = obj;
  for (const part of dotted.split('.')) {
    if (cur && typeof cur === 'object' && Object.hasOwn(cur, part)) {
      cur = cur[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

export const CANONICAL_PLAY_SLASH_COMMANDS = Object.freeze(new Set([
  // 20 mattpocock/skills + 3 slash phase boundaries
  '/setup-matt-pocock-skills',
  '/grill-with-docs',
  '/grill-me',
  '/prototype',
  '/to-spec',
  '/to-tickets',
  '/wayfinder',
  '/to-questionnaire',
  '/implement',
  '/implement-spec',
  '/tdd',
  '/code-review',
  '/pr',
  '/retro',
  '/triage',
  '/diagnosing-bugs',
  '/improve-codebase-architecture',
  '/research',
  '/wizard',
  '/wait-what',
  '/clear',
  '/handoff',
  '/compact',
  // Cascade-only mattpocock/skills steps
  '/grilling',
  '/domain-modeling',
  '/regression-test',
  '/codebase-design',
]));

const NON_I18N_KEY_PROPS = new Set([
  'phaseKey',
  'basePhaseKey',
  'patternKey',
  'storageKey',
  'cacheKey',
  'sessionKey',
  'stateKey',
  'metaKey',
  'milestoneKey',
  'groupKey',
  'sortKey',
  'dedupeKey',
]);

export function verifyLandingHtmlAlignment({ landingHtmlPath, landingEn }) {
  const errors = [];
  let checkedFields = 0;
  if (!landingHtmlPath || !fs.existsSync(landingHtmlPath) || !isPlainObject(landingEn)) {
    return { errors, checkedFields };
  }
  const html = fs.readFileSync(landingHtmlPath, 'utf8');
  if (!/\bid="brand-name"|\bid="hero-title"/i.test(html)) {
    return { errors, checkedFields };
  }

  const byId = (id) => {
    const m = new RegExp(`<([a-z0-9-]+)\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)<\\/\\1>`, 'i').exec(html);
    return m ? decodeHtmlEntities(m[2]) : null;
  };
  const compare = (field, actual, expected) => {
    if (expected === undefined) return;
    checkedFields += 1;
    if (actual !== expected) {
      errors.push(`landing HTML drift (${field}): index.html has ${JSON.stringify(actual)} vs landing-en.json ${JSON.stringify(expected)}`);
    }
  };

  const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
  compare('pageTitle', titleMatch ? decodeHtmlEntities(titleMatch[1]) : null, landingEn.pageTitle);
  compare('brand', byId('brand-name'), landingEn.brand);
  compare('genre', byId('hero-genre'), landingEn.genre);
  compare('sub', byId('hero-sub'), landingEn.sub);
  compare('desc', byId('hero-desc'), landingEn.desc);
  compare('campaign', byId('label-campaign'), landingEn.campaign);
  compare('campaignCue', byId('campaign-cue'), landingEn.campaignCue);
  compare('run', byId('label-run'), landingEn.run);
  compare('daily', byId('label-daily'), landingEn.daily);
  compare('codex', byId('label-codex'), landingEn.codex);
  compare('sourcePrefix', byId('source-prefix'), landingEn.sourcePrefix);
  compare('footerPrefix', byId('footer-prefix'), landingEn.footerPrefix);
  compare('returningHeading (#returning-kicker)', byId('returning-kicker'), landingEn.returningHeading);

  const heroTitle = byId('hero-title');
  const heroSpan = /^([\s\S]*?)<span>([\s\S]*?)<\/span>$/i.exec(heroTitle || '');
  compare('titleLead', heroSpan ? heroSpan[1] : null, landingEn.titleLead);
  compare('titleAccent', heroSpan ? heroSpan[2] : null, landingEn.titleAccent);

  const switchMatch = /<div\b[^>]*\bid="lang-switch"[^>]*\baria-label="([^"]*)"/i.exec(html);
  compare('switchAria', switchMatch ? decodeHtmlEntities(switchMatch[1]) : null, landingEn.switchAria);

  const stripMatch = /<div\b[^>]*\bid="returning-strip"([^>]*)>/i.exec(html);
  const stripAttrs = stripMatch ? stripMatch[1] : '';
  const tplAttrs = [
    ['data-tpl-heading', 'returningHeading'],
    ['data-tpl-continue', 'returningContinue'],
    ['data-tpl-cleared', 'returningCleared'],
    ['data-tpl-daily-done', 'returningDailyDone'],
    ['data-tpl-daily-open', 'returningDailyOpen'],
    ['data-tpl-streak', 'returningStreak'],
    ['data-tpl-collection', 'returningCollection'],
    ['data-tpl-cue-continue', 'campaignContinueCue'],
  ];
  for (const [attr, key] of tplAttrs) {
    if (landingEn[key] === undefined) continue;
    const am = new RegExp(`\\b${attr}="([^"]*)"`, 'i').exec(stripAttrs);
    compare(`${key} (${attr})`, am ? decodeHtmlEntities(am[1]) : null, landingEn[key]);
  }

  if (Array.isArray(landingEn.about)) {
    const aboutHtml = byId('hero-about') || '';
    const aboutPs = [...aboutHtml.matchAll(/<p>([\s\S]*?)<\/p>/gi)].map((m) => decodeHtmlEntities(m[1]));
    if (aboutPs.length !== landingEn.about.length) {
      errors.push(`landing HTML drift (about): index.html has ${aboutPs.length} <p> elements vs landing-en.json ${landingEn.about.length}`);
    } else {
      landingEn.about.forEach((line, idx) => {
        compare(`about[${idx}]`, aboutPs[idx], line);
      });
    }
  }

  return { errors, checkedFields };
}

function matchesExpectedTemplate(actual, expected, { htmlMode = false } = {}) {
  const normActual = htmlMode ? String(actual).replace(/\s+/gu, ' ').trim() : normalizeHtmlText(actual);
  const normExpected = htmlMode ? String(expected).replace(/\s+/gu, ' ').trim() : normalizeHtmlText(expected);
  if (!PLACEHOLDER_RE.test(normExpected)) {
    return normActual === normExpected;
  }
  PLACEHOLDER_RE.lastIndex = 0;
  const escaped = normExpected.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const pattern = escaped.replace(/\\\{\\\{[\w.-]+\\\}\\\}|\\\{[\w.-]+\\\}/gu, '.+');
  return new RegExp(`^${pattern}$`, 'u').test(normActual);
}

export function verifyPlayHtmlAlignment({ playHtmlPath, enPath }) {
  const errors = [];
  let checkedBindings = 0;
  if (!playHtmlPath || !fs.existsSync(playHtmlPath) || !enPath || !fs.existsSync(enPath)) {
    return { errors, checkedBindings };
  }
  let en;
  try {
    en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  } catch {
    return { errors, checkedBindings };
  }
  if (!isPlainObject(en)) return { errors, checkedBindings };

  const html = fs.readFileSync(playHtmlPath, 'utf8');
  const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch && typeof en.docTitle === 'string') {
    checkedBindings += 1;
    if (!matchesExpectedTemplate(titleMatch[1], en.docTitle)) {
      errors.push(`play HTML drift (<title> / docTitle): play/index.html has ${JSON.stringify(normalizeHtmlText(titleMatch[1]))} vs en.json ${JSON.stringify(normalizeHtmlText(en.docTitle))}`);
    }
  }

  const openTagRe = /<([a-z][a-z0-9-]*)(\s[^>]*?)>/giu;
  let m;
  while ((m = openTagRe.exec(html)) !== null) {
    const tag = m[1];
    const attrs = m[2];

    const i18nTitle = /\bdata-i18n-title="([^"]+)"/u.exec(attrs);
    if (i18nTitle) {
      const key = i18nTitle[1];
      checkedBindings += 1;
      const expected = resolveDottedKey(en, key);
      if (typeof expected !== 'string') {
        errors.push(`play HTML missing i18n key (data-i18n-title="${key}"): not found in en.json`);
      } else {
        const titleAttr = /(?<![a-z-])title="([^"]*)"/u.exec(attrs);
        if (titleAttr && titleAttr[1].trim() && !matchesExpectedTemplate(titleAttr[1], expected)) {
          errors.push(`play HTML drift (title / ${key}): play/index.html has ${JSON.stringify(normalizeHtmlText(titleAttr[1]))} vs en.json ${JSON.stringify(normalizeHtmlText(expected))}`);
        }
      }
    }

    const i18nAria = /\bdata-i18n-aria="([^"]+)"/u.exec(attrs);
    if (i18nAria) {
      const key = i18nAria[1];
      checkedBindings += 1;
      const expected = resolveDottedKey(en, key);
      if (typeof expected !== 'string') {
        errors.push(`play HTML missing i18n key (data-i18n-aria="${key}"): not found in en.json`);
      } else {
        const ariaAttr = /(?<![a-z-])aria-label="([^"]*)"/u.exec(attrs);
        if (ariaAttr && ariaAttr[1].trim() && !matchesExpectedTemplate(ariaAttr[1], expected)) {
          errors.push(`play HTML drift (aria-label / ${key}): play/index.html has ${JSON.stringify(normalizeHtmlText(ariaAttr[1]))} vs en.json ${JSON.stringify(normalizeHtmlText(expected))}`);
        }
      }
    }

    const i18nText = /\bdata-i18n="([^"]+)"/u.exec(attrs);
    const i18nHtml = /\bdata-i18n-html="([^"]+)"/u.exec(attrs);
    if (i18nText || i18nHtml) {
      const isHtmlAttr = Boolean(i18nHtml);
      const key = (i18nHtml || i18nText)[1];
      checkedBindings += 1;
      const expected = resolveDottedKey(en, key);
      if (typeof expected !== 'string') {
        errors.push(`play HTML missing i18n key (${isHtmlAttr ? 'data-i18n-html' : 'data-i18n'}="${key}"): not found in en.json`);
        continue;
      }
      const start = m.index + m[0].length;
      const closeTag = `</${tag}>`;
      const end = html.indexOf(closeTag, start);
      if (end === -1) continue;
      const inner = html.slice(start, end);
      if (!inner.trim()) continue;
      if (!matchesExpectedTemplate(inner, expected, { htmlMode: isHtmlAttr })) {
        errors.push(`play HTML drift (${isHtmlAttr ? 'data-i18n-html' : 'data-i18n'} / ${key}): play/index.html has ${JSON.stringify(inner.trim())} vs en.json ${JSON.stringify(expected.trim())}`);
      }
    }
  }

  return { errors, checkedBindings };
}

export function verifyPlayJsI18nKeys({ gameDir, enPath }) {
  const errors = [];
  let checkedRefs = 0;
  if (!gameDir || !fs.existsSync(gameDir) || !enPath || !fs.existsSync(enPath)) {
    return { errors, checkedRefs };
  }
  let en;
  try {
    en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  } catch {
    return { errors, checkedRefs };
  }
  if (!isPlainObject(en)) return { errors, checkedRefs };

  const jsFiles = walkFiles(gameDir).filter((f) => {
    const ext = path.extname(f).toLowerCase();
    const base = path.basename(f);
    return ext === '.js' && base !== 'ga-kernel.js';
  });

  const reported = new Set();
  const checkKey = (relFile, kind, key) => {
    checkedRefs += 1;
    if (resolveDottedKey(en, key) === undefined) {
      const sig = `${relFile}|${key}`;
      if (!reported.has(sig)) {
        reported.add(sig);
        errors.push(`i18n missing JS key in public/play/${relFile} (${kind}): "${key}" not found in en.json`);
      }
    }
  };

  const callOneArgRe = /(?<![.\w$])(?:t|i18nT)\(\s*(['"])([A-Za-z0-9_.-]+)\1\s*[,)]/gu;
  const callTwoArgRe = /(?<![.\w$])(?:t|i18nT|getLocaleEntry)\(\s*[A-Za-z_$][\w$.]*\s*,\s*(['"])([A-Za-z0-9_.-]+)\1\s*[,)]/gu;
  const keyPropRe = /\b([a-z][A-Za-z0-9]*Key)\s*[:=]\s*(['"])([A-Za-z0-9_.-]+)\2(?!\s*\+)/gu;

  for (const abs of jsFiles) {
    const rel = path.relative(gameDir, abs).split(path.sep).join('/');
    const rawSrc = fs.readFileSync(abs, 'utf8');
    const src = rawSrc
      .replace(/\/\*[\s\S]*?\*\//gu, '')
      .replace(/(^|[^:])\/\/.*$/gmu, '$1');

    let m;
    callOneArgRe.lastIndex = 0;
    while ((m = callOneArgRe.exec(src)) !== null) {
      checkKey(rel, 't(...)', m[2]);
    }
    callTwoArgRe.lastIndex = 0;
    while ((m = callTwoArgRe.exec(src)) !== null) {
      checkKey(rel, 't(loc,...)', m[2]);
    }
    keyPropRe.lastIndex = 0;
    while ((m = keyPropRe.exec(src)) !== null) {
      if (NON_I18N_KEY_PROPS.has(m[1])) continue;
      checkKey(rel, m[1], m[3]);
    }

    for (const mapName of ['GUIDE_V2_TEXT_MAP', 'GUIDE_V2_HTML_MAP']) {
      const mapMatch = src.match(new RegExp(`\\b${mapName}\\s*=\\s*Object\\.freeze\\(\\{([\\s\\S]*?)\\}\\)`, 'u'));
      if (mapMatch) {
        for (const entry of mapMatch[1].matchAll(/:\s*(?:"([^"]+)"|'([^']+)')/gu)) {
          const val = (entry[1] ?? entry[2] ?? '').trim();
          if (val) checkKey(rel, mapName, val);
        }
      }
    }
  }

  return { errors, checkedRefs };
}

const STANDALONE_SLASH_CMD_RE = /(?<![\p{L}\p{N}_×/])\/[a-z][a-z0-9-]*(?![\w/-])/gu;
const MULTI_SEG_PATH_RE = /(?<![\w/])\/[a-z][a-z0-9-]*(?:\/[a-z0-9._-]+)+/gu;
const HTTP_ENDPOINT_RE = /\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/[a-z0-9._/-]+/gu;
const ROUTE_ALLOW_BY_POINTER = Object.freeze({
  '/relDocs': new Set(['/refunds']),
  '/shelf_prev_sc_pay-checkout-setup_tickets': new Set(['/checkout']),
});

export function verifyPlaySlashCommands({ i18nDir, allowedCommands = CANONICAL_PLAY_SLASH_COMMANDS }) {
  const errors = [];
  let checkedCommands = 0;
  if (!i18nDir || !fs.existsSync(i18nDir)) {
    return { errors, checkedCommands };
  }

  for (const loc of SUPPORTED_LOCALES) {
    const file = path.join(i18nDir, `${loc}.json`);
    if (!fs.existsSync(file)) continue;
    let pack;
    try {
      pack = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    const table = flattenEntries(pack);
    for (const [ptr, leaf] of table.entries()) {
      if (leaf.type !== 'string') continue;
      const cleaned = leaf.value
        .replace(HTML_TAG_RE, '')
        .replace(/https?:\/\/\S+/gu, ' ')
        .replace(HTTP_ENDPOINT_RE, ' ')
        .replace(MULTI_SEG_PATH_RE, ' ');
      const allowedForKey = ROUTE_ALLOW_BY_POINTER[ptr] || null;
      for (const match of cleaned.matchAll(STANDALONE_SLASH_CMD_RE)) {
        const cmd = match[0];
        if (allowedForKey && allowedForKey.has(cmd)) continue;
        checkedCommands += 1;
        if (!allowedCommands.has(cmd)) {
          errors.push(`i18n slash command (${loc} ${ptr}): unknown slash command "${cmd}" not in canonical mattpocock/skills whitelist`);
        }
      }
    }
  }

  return { errors, checkedCommands };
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

export function loadUnifiedLandingCopy(landingI18nDir) {
  const copy = {};
  const errors = [];
  for (const loc of SUPPORTED_LOCALES) {
    const file = path.join(landingI18nDir, `landing-${loc}.json`);
    if (!fs.existsSync(file)) {
      errors.push(`landing i18n: missing lightweight catalog ${file}`);
      continue;
    }
    try {
      const raw = fs.readFileSync(file);
      if (raw.length > LANDING_JSON_MAX_BYTES) {
        errors.push(`landing i18n: landing-${loc}.json exceeds 5 KB budget (${raw.length} bytes > ${LANDING_JSON_MAX_BYTES})`);
      }
      const pack = JSON.parse(raw.toString('utf8'));
      if (!isPlainObject(pack)) {
        errors.push(`landing i18n: landing-${loc}.json must be a JSON object`);
      } else {
        copy[loc] = pack;
      }
    } catch (err) {
      errors.push(`landing i18n: invalid JSON in landing-${loc}.json: ${err?.message || err}`);
    }
  }
  return { copy, errors };
}

export function validateLandingCopy({ landingPath, landingI18nDir, glossaryPath }) {
  const errors = [];
  if (!fs.existsSync(landingPath)) {
    return { errors: [`Missing landing script: ${landingPath}`], stringCount: 0 };
  }

  const source = fs.readFileSync(landingPath, 'utf8');
  if (/\bconst\s+COPY\s*=\s*\{/u.test(source)) {
    errors.push('landing i18n: public/landing.js must use lightweight landing JSON catalogs instead of a hardcoded `const COPY = { ... }` table');
  }
  if (/play\/i18n\/(?:en|zh|ru)\.json|['"]\.\/play\/i18n['"]/.test(source)) {
    errors.push('landing i18n: public/landing.js must NOT fetch full play/i18n/{en,zh,ru}.json catalogs');
  }
  if (!source.includes('./i18n') || !source.includes('landing-')) {
    errors.push('landing i18n: public/landing.js must fetch lightweight ./i18n/landing-{locale}.json catalogs');
  }

  const resolvedLandingI18nDir = landingI18nDir || path.join(path.dirname(landingPath), 'i18n');
  const { copy, errors: loadErrors } = loadUnifiedLandingCopy(resolvedLandingI18nDir);
  errors.push(...loadErrors);
  if (loadErrors.length) {
    return { errors, stringCount: 0 };
  }

  // Inline English in public/index.html must stay aligned with landing-en.json
  const landingHtmlPath = path.join(path.dirname(landingPath), 'index.html');
  const landingHtmlCheck = verifyLandingHtmlAlignment({ landingHtmlPath, landingEn: copy.en });
  errors.push(...landingHtmlCheck.errors);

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

export function verifyAssetManifest(assetsDir) {
  const errors = [];
  const manifestPath = path.join(assetsDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return {
      errors: ['Missing asset manifest: public/play/assets/manifest.json'],
      totalAssets: 0,
      verifiedAssets: 0,
      untrackedFiles: [],
    };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return {
      errors: [`Invalid JSON in public/play/assets/manifest.json: ${err?.message || err}`],
      totalAssets: 0,
      verifiedAssets: 0,
      untrackedFiles: [],
    };
  }

  const assets = Array.isArray(manifest?.assets) ? manifest.assets : null;
  if (!assets || assets.length === 0) {
    return {
      errors: ['Invalid or empty assets array in public/play/assets/manifest.json'],
      totalAssets: 0,
      verifiedAssets: 0,
      untrackedFiles: [],
    };
  }

  const resolvedAssetsDir = path.resolve(assetsDir);
  const seenPaths = new Set();
  let verifiedAssets = 0;

  for (const entry of assets) {
    const rawPath = typeof entry?.path === 'string' ? entry.path.trim() : '';
    if (!rawPath) {
      errors.push('Invalid empty path in public/play/assets/manifest.json');
      continue;
    }
    if (rawPath.startsWith('/') || rawPath.includes('\\') || path.isAbsolute(rawPath)) {
      errors.push(`Invalid non-relative asset path in public/play/assets/manifest.json: ${rawPath}`);
      continue;
    }

    const normPath = path.posix.normalize(rawPath);
    if (!normPath || normPath === '.' || normPath === 'manifest.json' || normPath.startsWith('../') || normPath === '..') {
      errors.push(`Unsafe asset path in public/play/assets/manifest.json: ${rawPath}`);
      continue;
    }

    if (seenPaths.has(normPath)) {
      errors.push(`Duplicate asset path in public/play/assets/manifest.json: ${normPath}`);
      continue;
    }
    seenPaths.add(normPath);

    const abs = path.resolve(resolvedAssetsDir, normPath);
    const relCheck = path.relative(resolvedAssetsDir, abs);
    if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
      errors.push(`Asset path escapes assets/ in public/play/assets/manifest.json: ${rawPath}`);
      continue;
    }

    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      errors.push(`Missing asset from manifest: assets/${normPath}`);
      continue;
    }

    const buf = fs.readFileSync(abs);
    if (buf.length === 0) {
      errors.push(`Empty asset file: assets/${normPath}`);
      continue;
    }

    const expectedSha = typeof entry?.source?.sha256 === 'string' ? entry.source.sha256.trim() : '';
    if (!expectedSha) {
      errors.push(`Missing source.sha256 for assets/${normPath} in manifest.json`);
      continue;
    }
    if (!SHA256_HEX_RE.test(expectedSha)) {
      errors.push(`Invalid source.sha256 (expected 64 hex chars) for assets/${normPath}`);
      continue;
    }

    const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
    if (actualSha !== expectedSha.toLowerCase()) {
      errors.push(`SHA-256 mismatch for assets/${normPath} (expected ${expectedSha.toLowerCase()}, got ${actualSha})`);
      continue;
    }

    verifiedAssets += 1;
  }

  const untrackedFiles = [];
  for (const abs of walkFiles(resolvedAssetsDir)) {
    const rel = path.relative(resolvedAssetsDir, abs).split(path.sep).join('/');
    if (rel === 'manifest.json') continue;
    if (!seenPaths.has(rel)) {
      untrackedFiles.push(rel);
      errors.push(`Untracked asset file not listed in manifest.json: assets/${rel}`);
    }
  }

  return { errors, totalAssets: assets.length, verifiedAssets, untrackedFiles };
}

function extractCssRefs(cssText) {
  const refs = [];
  const stripped = String(cssText).replace(/\/\*[\s\S]*?\*\//g, '');
  const importRe = /@import\s+(?:"([^"]+)"|'([^']+)')/gi;
  let m;
  while ((m = importRe.exec(stripped)) !== null) {
    refs.push((m[1] ?? m[2] ?? '').trim());
  }
  const urlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')]+?))\s*\)/gi;
  while ((m = urlRe.exec(stripped)) !== null) {
    refs.push((m[1] ?? m[2] ?? m[3] ?? '').trim());
  }
  return refs;
}

function extractHtmlRefs(htmlText) {
  const refs = [];
  const cssRefs = [];
  const withoutComments = String(htmlText).replace(/<!--[\s\S]*?-->/g, '');
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(withoutComments)) !== null) {
    cssRefs.push(...extractCssRefs(m[1]));
  }
  const withoutBodies = withoutComments
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2')
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, '$1$2');

  const tagRe = /<[a-z][a-z0-9-]*(?:\s[^<>]*)?>/gi;
  const attrRe = /\b(?:href|src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
  const srcsetRe = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

  while ((m = tagRe.exec(withoutBodies)) !== null) {
    const tag = m[0];
    let am;
    attrRe.lastIndex = 0;
    while ((am = attrRe.exec(tag)) !== null) {
      refs.push((am[1] ?? am[2] ?? am[3] ?? '').trim());
    }
    srcsetRe.lastIndex = 0;
    while ((am = srcsetRe.exec(tag)) !== null) {
      const value = am[1] ?? am[2] ?? '';
      for (const candidate of value.split(',')) {
        const url = candidate.trim().split(/\s+/)[0];
        if (url) refs.push(url);
      }
    }
  }
  return { refs, cssRefs };
}

function validateLocalRef({ sourceFile, rawRef, publicDir, allowDirectoryIndex, errors }) {
  if (!rawRef) return false;
  if (EXTERNAL_OR_NON_FILE_REF_RE.test(rawRef) || /^var\(/i.test(rawRef)) return false;

  const relSource = path.relative(publicDir, sourceFile).split(path.sep).join('/');
  const clean = rawRef.split(/[?#]/, 1)[0].trim();
  if (!clean) return false;

  if (clean.startsWith('/')) {
    errors.push(`Root-absolute link breaks subpath hosting in public/${relSource}: ${rawRef}`);
    return true;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    decoded = clean;
  }

  const resolvedPublicDir = path.resolve(publicDir);
  const resolved = path.resolve(path.dirname(sourceFile), decoded);
  const relToPublic = path.relative(resolvedPublicDir, resolved);
  if (relToPublic.startsWith('..') || path.isAbsolute(relToPublic)) {
    errors.push(`Local link escapes public/ in public/${relSource}: ${rawRef}`);
    return true;
  }

  if (!fs.existsSync(resolved)) {
    errors.push(`Broken local link in public/${relSource}: ${rawRef}`);
    return true;
  }

  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    if (!allowDirectoryIndex || !fs.existsSync(path.join(resolved, 'index.html'))) {
      errors.push(`Broken local link (directory without index.html) in public/${relSource}: ${rawRef}`);
    }
  } else if (!stat.isFile()) {
    errors.push(`Broken local link (not a file) in public/${relSource}: ${rawRef}`);
  }
  return true;
}

export function verifyLocalLinks(publicDir) {
  const errors = [];
  let checkedLinks = 0;

  if (!fs.existsSync(publicDir)) {
    return { errors, checkedLinks };
  }

  const allFiles = walkFiles(publicDir);
  const htmlFiles = allFiles.filter((f) => path.extname(f).toLowerCase() === '.html');
  const cssFiles = allFiles.filter((f) => path.extname(f).toLowerCase() === '.css');

  for (const htmlFile of htmlFiles) {
    const content = fs.readFileSync(htmlFile, 'utf8');
    const { refs, cssRefs } = extractHtmlRefs(content);
    for (const rawRef of refs) {
      if (validateLocalRef({ sourceFile: htmlFile, rawRef, publicDir, allowDirectoryIndex: true, errors })) {
        checkedLinks += 1;
      }
    }
    for (const rawRef of cssRefs) {
      if (validateLocalRef({ sourceFile: htmlFile, rawRef, publicDir, allowDirectoryIndex: false, errors })) {
        checkedLinks += 1;
      }
    }
  }

  for (const cssFile of cssFiles) {
    const content = fs.readFileSync(cssFile, 'utf8');
    for (const rawRef of extractCssRefs(content)) {
      if (validateLocalRef({ sourceFile: cssFile, rawRef, publicDir, allowDirectoryIndex: false, errors })) {
        checkedLinks += 1;
      }
    }
  }

  return { errors, checkedLinks, htmlCount: htmlFiles.length, cssCount: cssFiles.length };
}

const ALLOWED_I18N_HTML_TAG_RE = /^(?:<\/?(?:b|code)>|<br>)$/;

export function verifyI18nHtmlTags({ publicDir, i18nDir } = {}) {
  const errors = [];
  const htmlKeys = new Set();

  if (publicDir && fs.existsSync(publicDir)) {
    for (const file of walkFiles(publicDir)) {
      if (path.extname(file).toLowerCase() !== '.html') continue;
      const html = fs.readFileSync(file, 'utf8');
      for (const m of html.matchAll(/\bdata-i18n-html\s*=\s*(?:"([^"]+)"|'([^']+)')/giu)) {
        const key = (m[1] ?? m[2] ?? '').trim();
        if (key) htmlKeys.add(key);
      }
    }

    for (const relName of ['ui-shared.js', 'main.js', 'modals-ui.js']) {
      const candidatePath = path.join(publicDir, 'play', relName);
      if (!fs.existsSync(candidatePath)) continue;
      const candidateSrc = fs.readFileSync(candidatePath, 'utf8');
      const mapMatch = candidateSrc.match(/\bGUIDE_V2_HTML_MAP\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/u);
      if (mapMatch) {
        for (const m of mapMatch[1].matchAll(/:\s*(?:"([^"]+)"|'([^']+)')/gu)) {
          const key = (m[1] ?? m[2] ?? '').trim();
          if (key) htmlKeys.add(key);
        }
      }
      for (const m of candidateSrc.matchAll(/\.innerHTML\s*=\s*t\(\s*(['"])([A-Za-z0-9_.-]+)\1/gu)) {
        const key = (m[2] ?? '').trim();
        if (key) htmlKeys.add(key);
      }
    }
  }

  const resolvedI18nDir = i18nDir || (publicDir ? path.join(publicDir, 'play', 'i18n') : '');
  if (!htmlKeys.size || !resolvedI18nDir || !fs.existsSync(resolvedI18nDir)) {
    return { errors, checkedKeys: htmlKeys.size };
  }

  for (const loc of SUPPORTED_LOCALES) {
    const file = path.join(resolvedI18nDir, `${loc}.json`);
    if (!fs.existsSync(file)) continue;
    let pack;
    try {
      pack = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }

    for (const key of htmlKeys) {
      const val = pack?.[key];
      if (typeof val !== 'string') {
        errors.push(`i18n html whitelist (${loc} ${key}): missing or non-string value`);
        continue;
      }

      const tags = [...val.matchAll(/<[^>]*>/gu)].map((m) => m[0]);
      for (const tag of tags) {
        if (!ALLOWED_I18N_HTML_TAG_RE.test(tag)) {
          errors.push(`i18n html whitelist (${loc} ${key}): disallowed tag or attribute "${tag}" (only <b>, <code>, <br> without attributes allowed)`);
        }
      }

      const stripped = val.replace(/<(?:\/?(?:b|code)|br)>/gu, '');
      if (/[<>]/.test(stripped)) {
        errors.push(`i18n html whitelist (${loc} ${key}): stray unescaped angle bracket outside allowed tags`);
      }

      const stack = [];
      let balanced = true;
      for (const tag of tags) {
        if (!ALLOWED_I18N_HTML_TAG_RE.test(tag) || tag === '<br>') continue;
        if (!tag.startsWith('</')) {
          stack.push(tag.slice(1, -1));
        } else {
          const name = tag.slice(2, -1);
          if (stack.pop() !== name) {
            balanced = false;
            errors.push(`i18n html whitelist (${loc} ${key}): unbalanced closing tag "${tag}"`);
          }
        }
      }
      if (balanced && stack.length > 0) {
        errors.push(`i18n html whitelist (${loc} ${key}): unclosed tag(s) ${stack.map((n) => `<${n}>`).join(', ')}`);
      }
    }
  }

  return { errors, checkedKeys: htmlKeys.size };
}

export function checkNodeVersion(versionStr = process.versions.node) {
  const raw = String(versionStr || '0').replace(/^v/i, '');
  const parts = raw.split('.');
  const major = Number(parts[0]);
  const minor = Number(parts[1] ?? 0);
  if (!Number.isInteger(major) || !Number.isInteger(minor) || major !== 22 || minor < 13) {
    return { ok: false, major, minor, error: `Node.js 22.x (>=22.13.0 <23.0.0) required, found v${raw}` };
  }
  return { ok: true, major, minor, error: null };
}

export function verifyBuildVersion(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  const sharedPath = path.join(rootDir, 'public', 'play', 'ui-shared.js');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(sharedPath)) {
    return { ok: true, skipped: true, errors: [], pkgVersion: null, buildId: null };
  }
  const errors = [];
  let pkgVersion;
  try {
    pkgVersion = String(JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || '').trim();
  } catch (err) {
    errors.push(`version sync: failed to parse package.json: ${err?.message || err}`);
    return { ok: false, skipped: false, errors, pkgVersion: null, buildId: null };
  }
  const sharedSrc = fs.readFileSync(sharedPath, 'utf8');
  const match = sharedSrc.match(/\bexport\s+const\s+BUILD_ID\s*=\s*['"]([^'"]+)['"]/u);
  const buildId = match ? match[1] : null;
  if (!buildId) {
    errors.push('version sync: missing exported BUILD_ID in public/play/ui-shared.js');
  } else if (buildId !== pkgVersion) {
    errors.push(`version sync: BUILD_ID (${buildId}) does not match package.json version (${pkgVersion})`);
  }
  const lockPath = path.join(rootDir, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    try {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      const lockRoot = String(lock?.version || '').trim();
      const lockPkg = String(lock?.packages?.['']?.version || '').trim();
      if (lockRoot !== pkgVersion) {
        errors.push(`version sync: package-lock.json version (${lockRoot || 'missing'}) does not match package.json (${pkgVersion}) — sync package-lock.json`);
      }
      if (lockPkg !== pkgVersion) {
        errors.push(`version sync: package-lock.json packages[""].version (${lockPkg || 'missing'}) does not match package.json (${pkgVersion}) — sync package-lock.json`);
      }
    } catch (err) {
      errors.push(`version sync: failed to parse package-lock.json: ${err?.message || err}`);
    }
  }
  return { ok: errors.length === 0, skipped: false, errors, pkgVersion, buildId };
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

  // 3. Required landing & game runtime files
  const missingLanding = REQUIRED_LANDING_FILES.filter((rel) => !fs.existsSync(path.join(publicDir, rel)));
  const missingGame = REQUIRED_RUNTIME_FILES.filter((rel) => !fs.existsSync(path.join(gameDir, rel)));
  const missingFiles = [...missingLanding, ...missingGame.map((f) => path.join('play', f))];
  if (missingFiles.length) {
    errors.push(`Missing runtime files in public/: ${missingFiles.join(', ')}`);
  } else {
    log(`[preflight] landing + runtime files (${REQUIRED_LANDING_FILES.length + REQUIRED_RUNTIME_FILES.length}) OK`);
  }

  // 3b. Local relative links in public/index.html, public/play/index.html, and public/**/*.css
  const linkCheck = verifyLocalLinks(publicDir);
  for (const problem of linkCheck.errors) {
    errors.push(problem);
  }
  if (!linkCheck.errors.length) {
    log(`[preflight] local HTML/CSS links verified (${linkCheck.checkedLinks} refs across ${linkCheck.htmlCount} HTML, ${linkCheck.cssCount} CSS)`);
  }

  // 4. Asset manifest SHA-256 & disk parity verification
  const manifestCheck = verifyAssetManifest(path.join(gameDir, 'assets'));
  for (const problem of manifestCheck.errors) {
    errors.push(problem);
  }
  if (!manifestCheck.errors.length) {
    log(`[preflight] asset manifest verified (${manifestCheck.verifiedAssets}/${manifestCheck.totalAssets} files, SHA-256 OK)`);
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

  // 6b. data-i18n-html tag whitelist validation across en / zh / ru (only <b>, <code>, <br> without attributes)
  const i18nHtmlCheck = verifyI18nHtmlTags({
    publicDir,
    i18nDir: path.join(gameDir, 'i18n'),
  });
  for (const problem of i18nHtmlCheck.errors) {
    errors.push(problem);
  }
  if (!i18nHtmlCheck.errors.length) {
    log(`[preflight] data-i18n-html whitelist OK (${i18nHtmlCheck.checkedKeys} keys × ${SUPPORTED_LOCALES.length} locales)`);
  }

  // 6c. Literal JS i18n keys exist in en.json
  const jsKeysCheck = verifyPlayJsI18nKeys({
    gameDir,
    enPath: path.join(gameDir, 'i18n', 'en.json'),
  });
  for (const problem of jsKeysCheck.errors) {
    errors.push(problem);
  }
  if (!jsKeysCheck.errors.length) {
    log(`[preflight] JS literal i18n keys OK (${jsKeysCheck.checkedRefs} refs verified against en.json)`);
  }

  // 6d. /play/index.html static EN alignment with en.json
  const playHtmlCheck = verifyPlayHtmlAlignment({
    playHtmlPath: path.join(gameDir, 'index.html'),
    enPath: path.join(gameDir, 'i18n', 'en.json'),
  });
  for (const problem of playHtmlCheck.errors) {
    errors.push(problem);
  }
  if (!playHtmlCheck.errors.length) {
    log(`[preflight] /play/index.html i18n alignment OK (${playHtmlCheck.checkedBindings} bindings verified against en.json)`);
  }

  // 6e. Slash commands in /play/i18n/*.json match canonical mattpocock/skills whitelist
  const slashCmdCheck = verifyPlaySlashCommands({
    i18nDir: path.join(gameDir, 'i18n'),
  });
  for (const problem of slashCmdCheck.errors) {
    errors.push(problem);
  }
  if (!slashCmdCheck.errors.length) {
    log(`[preflight] play i18n slash command whitelist OK (${slashCmdCheck.checkedCommands} tokens across ${SUPPORTED_LOCALES.length} locales)`);
  }

  // 7. Landing page (public/landing.js + lightweight public/i18n/landing-{en,zh,ru}.json) i18n, byte budget & glossary validation
  const landingCheck = validateLandingCopy({
    landingPath: path.join(publicDir, 'landing.js'),
    landingI18nDir: path.join(publicDir, 'i18n'),
    glossaryPath: path.join(rootDir, GLOSSARY_REL_PATH),
  });
  for (const problem of landingCheck.errors) {
    errors.push(problem);
  }
  if (!landingCheck.errors.length) {
    log(`[preflight] landing i18n & glossary OK (en / zh / ru, ${landingCheck.stringCount} strings)`);
  }

  // 8. BUILD_ID <-> package.json version sync
  const versionCheck = verifyBuildVersion(rootDir);
  for (const problem of versionCheck.errors) {
    errors.push(problem);
  }
  if (!versionCheck.skipped && !versionCheck.errors.length) {
    log(`[preflight] version sync OK (BUILD_ID === package.json ${versionCheck.pkgVersion})`);
  }

  for (const w of warnings) {
    if (!quiet) console.warn(`[preflight] WARN: ${w}`);
  }
  if (errors.length > 0) {
    if (!quiet) {
      for (const e of errors) console.error(`[preflight] FAIL: ${e}`);
    }
    return {
      ok: false,
      errors,
      warnings,
      jsCount,
      jsonCount,
      verifiedAssets: manifestCheck.verifiedAssets,
      checkedLinks: linkCheck.checkedLinks,
      checkedHtmlKeys: i18nHtmlCheck.checkedKeys,
    };
  }
  log('[preflight] ALL CHECKS PASSED');
  return {
    ok: true,
    errors,
    warnings,
    jsCount,
    jsonCount,
    verifiedAssets: manifestCheck.verifiedAssets,
    checkedLinks: linkCheck.checkedLinks,
    checkedHtmlKeys: i18nHtmlCheck.checkedKeys,
  };
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const skipBrowser = process.argv.includes('--no-browser');
  runPreflight({ skipBrowser }).then((res) => {
    if (!res.ok) process.exitCode = 1;
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
