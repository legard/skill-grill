// Zero-DOM i18n runtime and locale resolver for Skill Grill.
// Supports English (en, primary/default), Simplified Chinese (zh), and Russian (ru).
// Loads locale packs synchronously in Node and fetches on demand in the browser.

export const LANG_STORAGE_KEY = 'skill-grill-lang-v1';
export const SUPPORTED_LOCALES = ['en', 'zh', 'ru'];
export const DEFAULT_LOCALE = 'en';

const RU_REGION_LANGS = new Set(['ru', 'uk', 'be', 'kk']);
const PACKS = new Map();
const IN_FLIGHT = new Map();
const REGISTERED_LISTENERS = new Set();

function getSharedLocaleRegistry() {
  if (typeof globalThis === 'undefined') return null;
  if (!globalThis.__GA_LOCALE_REGISTRY__) {
    globalThis.__GA_LOCALE_REGISTRY__ = {
      inFlight: new Map(),
      loaded: new Set(),
    };
  }
  return globalThis.__GA_LOCALE_REGISTRY__;
}

export function normalizeLocale(code) {
  if (typeof code !== 'string') return null;
  const norm = code.trim().toLowerCase();
  if (!norm) return null;
  if (norm === 'en' || norm.startsWith('en-') || norm.startsWith('en_')) return 'en';
  if (norm === 'zh' || norm.startsWith('zh-') || norm.startsWith('zh_')) return 'zh';
  if (norm === 'ru' || norm.startsWith('ru-') || norm.startsWith('ru_')) return 'ru';
  return null;
}

export function ensureLocale(locale) {
  return normalizeLocale(locale) || DEFAULT_LOCALE;
}

export function nextLocaleInCycle(locale) {
  const cur = ensureLocale(locale);
  const idx = SUPPORTED_LOCALES.indexOf(cur);
  return SUPPORTED_LOCALES[(idx + 1) % SUPPORTED_LOCALES.length];
}

function mapLanguageTag(tag) {
  if (typeof tag !== 'string') return null;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  if (!primary) return null;
  if (RU_REGION_LANGS.has(primary)) return 'ru';
  if (primary === 'zh') return 'zh';
  return 'en';
}

function readQueryLang(search) {
  if (typeof search !== 'string' || !search) return null;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    return normalizeLocale(params.get('lang'));
  } catch {
    return null;
  }
}

function readStorageLang(storage) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    return normalizeLocale(storage.getItem(LANG_STORAGE_KEY));
  } catch {
    return null;
  }
}

function defaultBrowserSources() {
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  const search = g.location && typeof g.location.search === 'string' ? g.location.search : '';
  let storage;
  try {
    storage = g.localStorage ?? null;
  } catch {
    storage = null;
  }
  const nav = g.navigator;
  const navigatorLanguages = nav && Array.isArray(nav.languages) ? nav.languages : [];
  const navigatorLanguage = nav && typeof nav.language === 'string' ? nav.language : '';
  return { search, storage, navigatorLanguages, navigatorLanguage };
}

/**
 * Resolve active locale strictly in priority order without mutating storage:
 *   1. ?lang=en|zh|ru
 *   2. localStorage['skill-grill-lang-v1']
 *   3. navigator.languages / navigator.language (ru/uk/be/kk -> ru, zh* -> zh, all else -> en)
 *   4. Fallback: 'en'
 */
export function resolveLocale(sources) {
  const src = sources === undefined ? defaultBrowserSources() : (sources || {});

  const fromQuery = readQueryLang(src.search);
  if (fromQuery) return fromQuery;

  const fromStorage = readStorageLang(src.storage);
  if (fromStorage) return fromStorage;

  if (Array.isArray(src.navigatorLanguages)) {
    for (const lang of src.navigatorLanguages) {
      const mapped = mapLanguageTag(lang);
      if (mapped) return mapped;
    }
  }

  const fromNav = mapLanguageTag(src.navigatorLanguage);
  if (fromNav) return fromNav;

  return DEFAULT_LOCALE;
}

/**
 * Persist explicit user language choice (only called on user switcher click).
 */
export function saveLocalePreference(locale, storage) {
  const norm = normalizeLocale(locale);
  if (!norm) return false;
  let target = storage;
  if (target === undefined) {
    try {
      target = typeof globalThis !== 'undefined' ? (globalThis.localStorage ?? null) : null;
    } catch {
      target = null;
    }
  }
  if (!target || typeof target.setItem !== 'function') return false;
  try {
    target.setItem(LANG_STORAGE_KEY, norm);
    return true;
  } catch {
    return false;
  }
}

export function registerLocale(locale, pack) {
  const norm = normalizeLocale(locale) || String(locale || '').trim().toLowerCase();
  if (!norm || !pack || typeof pack !== 'object') return;
  PACKS.set(norm, pack);
  const registry = getSharedLocaleRegistry();
  if (registry && registry.loaded instanceof Set) registry.loaded.add(norm);
  for (const listener of REGISTERED_LISTENERS) {
    try {
      listener(norm, pack);
    } catch {
      // Keep locale registration resilient to listener errors.
    }
  }
}

export function unregisterLocale(locale) {
  const norm = normalizeLocale(locale) || String(locale || '').trim().toLowerCase();
  if (!norm) return false;
  const registry = getSharedLocaleRegistry();
  if (registry && registry.loaded instanceof Set) registry.loaded.delete(norm);
  return PACKS.delete(norm);
}

export function onLocaleRegistered(listener) {
  if (typeof listener !== 'function') return () => {};
  REGISTERED_LISTENERS.add(listener);
  return () => REGISTERED_LISTENERS.delete(listener);
}

export function hasLocalePack(locale) {
  const norm = ensureLocale(locale);
  return PACKS.has(norm);
}

export function getLocalePack(locale = DEFAULT_LOCALE) {
  const norm = ensureLocale(locale);
  if (PACKS.has(norm)) return PACKS.get(norm);
  if (PACKS.has(DEFAULT_LOCALE)) return PACKS.get(DEFAULT_LOCALE);
  for (const loc of SUPPORTED_LOCALES) {
    if (PACKS.has(loc)) return PACKS.get(loc);
  }
  return {};
}

function lookupRaw(pack, key) {
  if (!pack || typeof pack !== 'object') return undefined;
  if (Object.prototype.hasOwnProperty.call(pack, key)) return pack[key];
  if (typeof key === 'string' && key.includes('.')) {
    let cur = pack;
    for (const part of key.split('.')) {
      if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, part)) {
        cur = cur[part];
      } else {
        return undefined;
      }
    }
    return cur;
  }
  return undefined;
}

export function getLocaleEntry(locale, key) {
  const norm = ensureLocale(locale);
  const primary = PACKS.get(norm);
  const direct = lookupRaw(primary, key);
  if (direct !== undefined) return direct;
  if (norm !== DEFAULT_LOCALE) {
    const enVal = lookupRaw(PACKS.get(DEFAULT_LOCALE), key);
    if (enVal !== undefined) return enVal;
  }
  for (const loc of SUPPORTED_LOCALES) {
    if (loc === norm || loc === DEFAULT_LOCALE) continue;
    const alt = lookupRaw(PACKS.get(loc), key);
    if (alt !== undefined) return alt;
  }
  return undefined;
}

export function t(locale, key, params = {}) {
  const raw = getLocaleEntry(locale, key);
  if (typeof raw !== 'string') return String(key);
  if (!params || typeof params !== 'object') return raw;
  return raw.replace(/\{(\w+)\}/g, (match, k) => (params[k] !== undefined ? String(params[k]) : match));
}

export async function loadLocale(locale, { baseUrl = 'i18n', fetcher, force = false } = {}) {
  const norm = ensureLocale(locale);
  if (!force && PACKS.has(norm)) return PACKS.get(norm);
  if (!force && IN_FLIGHT.has(norm)) return IN_FLIGHT.get(norm);

  const normBaseUrl = String(baseUrl).replace(/\/+$/, '');
  const url = `${normBaseUrl}/${norm}.json`;
  const registry = (!force && !fetcher) ? getSharedLocaleRegistry() : null;
  const sharedFetchPromise = (registry && registry.inFlight instanceof Map && registry.inFlight.has(url))
    ? registry.inFlight.get(url)
    : null;

  if (sharedFetchPromise) {
    const promise = (async () => {
      const pack = await sharedFetchPromise;
      if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
        throw new Error(`Invalid locale pack payload for "${norm}" from ${url}`);
      }
      registerLocale(norm, pack);
      return pack;
    })();
    IN_FLIGHT.set(norm, promise);
    try {
      return await promise;
    } finally {
      IN_FLIGHT.delete(norm);
      if (registry && registry.inFlight.get(url) === sharedFetchPromise) {
        registry.inFlight.delete(url);
      }
    }
  }

  const fn = fetcher || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  if (!fn) {
    throw new Error(`No fetch available to load locale "${norm}"`);
  }

  const rawJsonPromise = (async () => {
    const res = await fn(url);
    if (!res || res.ok === false) {
      throw new Error(`Failed to load locale "${norm}" from ${url}`);
    }
    return res.json();
  })();
  if (registry && registry.inFlight instanceof Map) {
    registry.inFlight.set(url, rawJsonPromise);
  }

  const promise = (async () => {
    const pack = await rawJsonPromise;
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
      throw new Error(`Invalid locale pack payload for "${norm}" from ${url}`);
    }
    registerLocale(norm, pack);
    return pack;
  })();

  if (!force) IN_FLIGHT.set(norm, promise);
  try {
    return await promise;
  } finally {
    if (!force) IN_FLIGHT.delete(norm);
    if (registry && registry.inFlight.get(url) === rawJsonPromise) {
      registry.inFlight.delete(url);
    }
  }
}

// Synchronous Node preload so rules.js, codex.js, scenarios.js, and tests work with zero DOM.
const nodeProcess = typeof globalThis !== 'undefined' ? globalThis.process : undefined;
if (nodeProcess && nodeProcess.versions && nodeProcess.versions.node) {
  const { readFileSync } = await import('node:fs');
  for (const loc of SUPPORTED_LOCALES) {
    try {
      const fileUrl = new URL(`./${loc}.json`, import.meta.url);
      const raw = readFileSync(fileUrl, 'utf8');
      registerLocale(loc, JSON.parse(raw));
    } catch {
      // Locale file may not exist yet during incremental development.
    }
  }
}

export default {
  LANG_STORAGE_KEY,
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  normalizeLocale,
  ensureLocale,
  nextLocaleInCycle,
  resolveLocale,
  saveLocalePreference,
  registerLocale,
  unregisterLocale,
  onLocaleRegistered,
  hasLocalePack,
  getLocalePack,
  getLocaleEntry,
  loadLocale,
  t,
};
