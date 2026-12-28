// Standalone i18n table validation, glossary verification, and pseudo-locale generator.
// Zero external dependencies; works identically in CI, preflight, and unit/E2E tests.

import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

export const PSEUDO_LOCALE = 'en-XA';

const CJK = /[\u3400-\u9FFF\uF900-\uFAFF]/g;
const LETTER = /\p{L}/u;
const PSEUDO_START = '⟦';
const PSEUDO_END = '⟧';
const ACCENTS = { a: 'á', e: 'ë', i: 'ï', o: 'ô', u: 'ü', c: 'ç', n: 'ñ' };
const PLACEHOLDER = /\{\{[\w.-]+\}\}|\{[\w.-]+\}/gu;

const clean = (text) => String(text).normalize('NFKC').replace(/\s+/gu, ' ').trim();
const folded = (text) => clean(text).toLowerCase();
const prose = (text) => clean(String(text).replace(PLACEHOLDER, ' '));
const language = (locale) => String(locale || '').toLowerCase().split('-')[0];
const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const pointerPart = (key) => key.replace(/~/gu, '~0').replace(/\//gu, '~1');
const isSafeRelative = (file) => typeof file === 'string'
  && file.split('/').every((part) => part && part !== '.' && part !== '..' && !/[\\:\0]/u.test(part));

const SCRIPTS = {
  Arab: /\p{Script=Arabic}/u,
  Hans: /\p{Script=Han}/u,
  Hant: /\p{Script=Han}/u,
  Jpan: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
  Kore: /[\p{Script=Hangul}\p{Script=Han}]/u,
  Cyrl: /\p{Script=Cyrillic}/u,
  Hebr: /\p{Script=Hebrew}/u,
  Latn: /\p{Script=Latin}/u,
};

export function scriptMatches(locale, text) {
  try {
    const script = new Intl.Locale(locale).maximize().script;
    return (SCRIPTS[script] ?? LETTER).test(text);
  } catch {
    return false;
  }
}

export function pseudoLocaleTable(value) {
  if (typeof value === 'string') {
    const tokens = /\{\{[\w.-]+\}\}|\{[\w.-]+\}|<\/?[a-z][^<>]*>|&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/giu;
    if (!LETTER.test(value.replace(tokens, ''))) return value;
    const expand = (text) => text.replace(/\p{L}+/gu, (word) => {
      const accented = word.replace(/[aeioucn]/gi, (ch) => {
        const accent = ACCENTS[ch.toLowerCase()];
        return ch === ch.toUpperCase() ? accent.toUpperCase() : accent;
      });
      return accented + 'ː'.repeat(Math.ceil([...word].length * 0.35));
    });
    let start = 0;
    let result = '';
    for (const match of value.matchAll(tokens)) {
      result += expand(value.slice(start, match.index)) + match[0];
      start = match.index + match[0].length;
    }
    return PSEUDO_START + result + expand(value.slice(start)) + PSEUDO_END;
  }
  if (Array.isArray(value)) return value.map(pseudoLocaleTable);
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, pseudoLocaleTable(child)]));
  }
  return value;
}

function flatten(value, key = '', leaves = new Map(), pointer = '') {
  if (Array.isArray(value)) {
    leaves.set(key, { type: 'array', length: value.length });
    value.forEach((child, index) => flatten(child, `${key}[${index}]`, leaves, `${pointer}/${index}`));
  } else if (value && typeof value === 'object') {
    leaves.set(key, { type: 'object' });
    for (const [name, child] of Object.entries(value)) {
      flatten(child, `${key}[${JSON.stringify(name)}]`, leaves, `${pointer}/${pointerPart(name)}`);
    }
  } else {
    leaves.set(key, { type: value === null ? 'null' : typeof value, value, pointer });
  }
  return leaves;
}

function wordSegments(text, locale) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter(locale || 'en', { granularity: 'word' });
    return [...seg.segment(text)].filter((s) => s.isWordLike).map((s) => s.segment);
  }
  return text.split(/\s+/).filter(Boolean);
}

function syllables(token) {
  const word = token.toLowerCase().replace(/[^a-z]/gu, '');
  if (word.length < 4) return 1;
  return Math.max(1, (word.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/u, '')
    .match(/[aeiouy]+/gu) || []).length);
}

function readingHints(strings, lang) {
  const locale = language(lang);
  const english = locale === 'en';
  const chinese = locale === 'zh';
  const sentenceLimit = english ? 25 : chinese ? 40 : null;
  const densityLimit = english ? 9 : chinese ? 0.25 : null;
  const metric = english
    ? 'estimated Flesch–Kincaid grade'
    : chinese
      ? 'share of words with 4+ Han characters'
      : null;
  const findings = [];
  let longest = 0;
  let maxScore = null;
  for (const [key, value] of strings) {
    for (const part of value.replace(PLACEHOLDER, ' ').split(/[.!?。！？\r\n]+/u)) {
      const sentence = clean(part);
      if (!LETTER.test(sentence)) continue;
      const tokens = wordSegments(sentence, lang);
      const length = chinese
        ? (sentence.match(/\p{Script=Han}|[\p{Script=Latin}\d]+/gu) || []).length
        : tokens.length;
      longest = Math.max(longest, length);
      let score = null;
      if (tokens.length >= 12 && english) {
        score = Math.round(10 * (
          0.39 * tokens.length
          + 11.8 * tokens.reduce((sum, token) => sum + syllables(token), 0) / tokens.length
          - 15.59
        )) / 10;
      }
      if (tokens.length >= 12 && chinese) {
        score = tokens.filter((token) => (token.match(/\p{Script=Han}/gu) || []).length >= 4).length / tokens.length;
      }
      if (score !== null) maxScore = maxScore === null ? score : Math.max(maxScore, score);
      if ((sentenceLimit !== null && length > sentenceLimit) || (score !== null && score > densityLimit)) {
        findings.push({ key, length, score, excerpt: sentence.slice(0, 120) });
      }
    }
  }
  return {
    units: chinese ? 'Han characters and Latin/number runs' : 'words',
    longest,
    sentenceLimit,
    metric,
    densityLimit,
    maxScore,
    findings,
  };
}

const ALPHA_EDGE_CHAR = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{M}\d]/u;
const SLASH_CMD_OR_REPO = /(?<![\w/])\/[a-z][a-z0-9-]*|\bmattpocock\/skills\b/giu;

export function matchesTerm(text, term) {
  const normalized = folded(term);
  if (!normalized) return false;
  const pattern = normalized.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const edge = '[\\p{L}\\p{M}\\p{N}_]';
  const chars = [...normalized];
  const startBounded = ALPHA_EDGE_CHAR.test(chars[0] || '');
  const endBounded = ALPHA_EDGE_CHAR.test(chars[chars.length - 1] || '');
  const reStr = `${startBounded ? `(?<!${edge})` : ''}${pattern}${endBounded ? `(?!${edge})` : ''}`;
  return new RegExp(reStr, 'u').test(prose(text).toLowerCase());
}

function inspectTables(pkg) {
  const cfg = pkg.languages || pkg.manifest?.i18n || {};
  const locales = Array.isArray(cfg.locales) ? cfg.locales : ['en', 'zh', 'ru'];
  const dir = cfg.dir ?? 'public/i18n';
  const tables = new Map();
  const problems = [];

  if (!locales.length) {
    problems.push('no locales declared');
    return { tables, problems };
  }
  if (!isSafeRelative(dir)) {
    problems.push('i18n.dir must be a package-relative directory');
    return { tables, problems };
  }

  for (const lang of locales) {
    if (lang.toLowerCase() === PSEUDO_LOCALE.toLowerCase()) {
      problems.push(`${PSEUDO_LOCALE} is a QA locale`);
      continue;
    }
    const file = `${dir}/${lang}.json`;
    try {
      tables.set(lang, flatten(JSON.parse(readFileSync(pkg.path(file), 'utf8'))));
    } catch (error) {
      problems.push(error.code === 'ENOENT' ? `missing locale table ${file}` : `${file} is not valid JSON`);
    }
  }

  const base = tables.get(cfg.default || locales[0]);
  if (base && base.get('')?.type !== 'object') {
    problems.push('the default locale table must be a JSON object');
  }
  if (!base) return { tables, problems };

  const switchKeys = new Set((Array.isArray(cfg.switchKeys) ? cfg.switchKeys : [])
    .filter((key) => typeof key === 'string' && key.length)
    .map((key) => (key.startsWith('/') ? key : `/${pointerPart(key)}`)));

  for (const [lang, table] of tables) {
    const missing = [...base.keys()].filter((key) => !table.has(key));
    const extra = [...table.keys()].filter((key) => !base.has(key));
    const shape = [...table]
      .filter(([key, leaf]) => base.has(key)
        && (base.get(key).type !== leaf.type || base.get(key).length !== leaf.length))
      .map(([key]) => key);
    const strings = [...table].filter(([, leaf]) => leaf.type === 'string');
    const empty = strings.filter(([, { value }]) => !value.trim()).map(([key]) => key);
    const cjk = [];

    if (language(lang) === 'en') {
      for (const [key, { value, pointer }] of strings) {
        if (!value.match(CJK)) continue;
        if (switchKeys.has(pointer)) continue;
        cjk.push(key);
      }
    }

    if (missing.length) problems.push(`${lang} is missing keys (${missing.slice(0, 3).join(', ')})`);
    if (extra.length) problems.push(`${lang} has unexpected keys (${extra.slice(0, 3).join(', ')})`);
    if (shape.length) problems.push(`${lang} shape differs at (${shape.slice(0, 3).join(', ')})`);
    if (empty.length) problems.push(`${lang} has empty strings (${empty.slice(0, 3).join(', ')})`);
    if (cjk.length) problems.push(`en table has Chinese text (${cjk.slice(0, 3).join(', ')})`);
  }

  return { tables, problems };
}

function checkGlossary(pkg, strings) {
  const file = pkg.manifest?.i18n?.glossary;
  const shared = new Map();
  const findings = [];
  const result = { file: typeof file === 'string' ? file : null, findings };
  if (file === undefined) return { result, shared };

  const issue = (message, fields = {}) => findings.push({ ...fields, message });
  let glossary;
  try {
    if (!isSafeRelative(file)) throw new Error('expected a package-relative file');
    const absolute = pkg.path(file);
    if (realpathSync(absolute) !== path.join(realpathSync(pkg.root), file)) {
      throw new Error('expected a regular package file');
    }
    if (!statSync(absolute).isFile()) throw new Error('expected a regular package file');
    glossary = JSON.parse(readFileSync(absolute, 'utf8'));
    if (!isPlainObject(glossary)) throw new Error('expected a JSON object');
  } catch (error) {
    issue(`Cannot read i18n.glossary: ${error.code || error.message}`);
    return { result, shared };
  }

  const forms = (list) => Array.isArray(list) && list.every((item) => typeof item === 'string' && LETTER.test(item));
  const termEntries = glossary.terms ?? {};
  if (!isPlainObject(termEntries)) issue('Glossary terms must be an object keyed by concept ID.');
  const reported = new Set();

  for (const [term, entry] of Object.entries(isPlainObject(termEntries) ? termEntries : {})) {
    if (!Array.isArray(entry?.keys) || !entry.keys.length
      || !entry.keys.every((key) => typeof key === 'string' && key.startsWith('/'))
      || !isPlainObject(entry.locales)) {
      issue('Give this concept string keys (JSON Pointers) and locale forms.', { term });
      continue;
    }
    for (const [lang, lines] of strings) {
      if (!entry.locales[lang]) continue;
      const {
        preferred,
        variants = [],
        avoid = [],
        scopedAvoid = [],
        allowKeys = {},
      } = entry.locales[lang] ?? {};
      if (
        typeof preferred !== 'string'
        || !LETTER.test(preferred)
        || !forms(variants)
        || !forms(avoid)
        || !forms(scopedAvoid)
        || !isPlainObject(allowKeys)
      ) {
        issue('Give this locale a preferred form and valid variant and avoid lists.', { term, lang });
        continue;
      }
      const scopedForbiddenList = [...avoid, ...scopedAvoid];
      for (const key of entry.keys) {
        const value = lines.get(key);
        if (value === undefined) {
          issue('Glossary key does not point to a string.', { term, lang, key });
          continue;
        }
        const forbidden = scopedForbiddenList.find((form) => matchesTerm(value, form));
        if (forbidden || ![preferred, ...variants].some((form) => matchesTerm(value, form))) {
          reported.add(`${term}|${lang}|${key}`);
          issue(
            forbidden
              ? `Found “${forbidden}”. Use “${preferred}”.`
              : `Use “${preferred}” or an approved variant here.`,
            { term, lang, key },
          );
        }
      }

      if (avoid.length) {
        for (const [key, value] of lines) {
          if (reported.has(`${term}|${lang}|${key}`)) continue;
          const allowedForKey = Array.isArray(allowKeys[key])
            ? new Set(allowKeys[key].map((item) => folded(item)))
            : null;
          const scanValue = value.replace(SLASH_CMD_OR_REPO, ' ');
          const forbidden = avoid.find((form) => (
            !(allowedForKey && allowedForKey.has(folded(form)))
            && matchesTerm(scanValue, form)
          ));
          if (forbidden) {
            reported.add(`${term}|${lang}|${key}`);
            issue(`Found “${forbidden}”. Use “${preferred}”.`, { term, lang, key });
          }
        }
      }
    }
  }

  const sharedEntries = glossary.shared ?? {};
  if (!isPlainObject(sharedEntries)) issue('Glossary shared must be an object keyed by string pointer.');
  for (const [key, entry] of Object.entries(isPlainObject(sharedEntries) ? sharedEntries : {})) {
    const { locales, reason } = entry ?? {};
    if (!Array.isArray(locales) || new Set(locales).size < 2
      || !locales.every((lang) => strings.get(lang)?.has(key))
      || typeof reason !== 'string' || !reason.trim()) {
      issue('List at least two supported locales that share this string and give a reason.', { key });
      continue;
    }
    if (new Set(locales.map((lang) => folded(strings.get(lang).get(key)))).size !== 1) {
      issue('Shared forms differ. Update this entry or use the same form.', { key });
      continue;
    }
    shared.set(key, new Set(locales));
  }

  return { result, shared };
}

export function tableProblems(pkg) {
  return inspectTables(pkg).problems;
}

export function localizationDiagnostics(pkg) {
  const { tables } = inspectTables(pkg);
  const strings = new Map([...tables].map(([lang, table]) => [
    lang,
    new Map([...table.values()].filter(({ type }) => type === 'string').map(({ pointer, value }) => [pointer, value])),
  ]));
  const { result: glossary, shared } = checkGlossary(pkg, strings);
  const untranslated = [];
  const locales = [...strings.keys()];

  for (const [index, lang] of locales.entries()) {
    for (const [key, value] of strings.get(lang)) {
      const text = prose(value);
      if (!LETTER.test(text)) continue;
      const alsoIn = locales.slice(index + 1).filter((other) => {
        if (language(other) === language(lang) || (shared.get(key)?.has(lang) && shared.get(key).has(other))) {
          return false;
        }
        const otherText = strings.get(other).get(key);
        return otherText !== undefined && folded(value) === folded(otherText);
      });
      if (alsoIn.length) untranslated.push({ kind: 'identical', key, locales: [lang, ...alsoIn] });
      if (language(lang) === 'zh' && !shared.get(key)?.has(lang)
        && /^(?:[\p{Script=Latin}\p{M}\p{N}\p{P}\p{S}\s])+$/u.test(text)
        && (text.match(/\p{Script=Latin}+/gu) || []).filter((word) => word.length > 1).length > 1) {
        untranslated.push({ kind: 'latin-only', key, locales: [lang] });
      }
    }
  }

  const reading = Object.fromEntries([...strings].map(([lang, lines]) => [lang, readingHints(lines, lang)]));
  return { untranslated, glossary, reading };
}
