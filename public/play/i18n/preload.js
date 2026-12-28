// Zero-dependency parallel locale preloader for /play/.
// Runs as early as possible (in parallel with main.js ES module graph download)
// to resolve active locale, localize the #boot-loading indicator, and kick off
// the i18n/{locale}.json fetch before main.js finishes parsing.

const LANG_STORAGE_KEY = 'skill-grill-lang-v1';
const RU_REGION_LANGS = new Set(['ru', 'uk', 'be', 'kk']);
const LOADING_LABELS = {
  en: 'Loading Skill Grill…',
  zh: '正在加载 Skill Grill…',
  ru: 'Загрузка Скилл-Гриля…',
};

function normalizeLocale(code) {
  if (typeof code !== 'string') return null;
  const norm = code.trim().toLowerCase();
  if (!norm) return null;
  if (norm === 'en' || norm.startsWith('en-') || norm.startsWith('en_')) return 'en';
  if (norm === 'zh' || norm.startsWith('zh-') || norm.startsWith('zh_')) return 'zh';
  if (norm === 'ru' || norm.startsWith('ru-') || norm.startsWith('ru_')) return 'ru';
  return null;
}

function mapLanguageTag(tag) {
  if (typeof tag !== 'string') return null;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  if (!primary) return null;
  if (RU_REGION_LANGS.has(primary)) return 'ru';
  if (primary === 'zh') return 'zh';
  return 'en';
}

function resolveLocaleFast() {
  try {
    const params = new URLSearchParams(location.search);
    const fromQuery = normalizeLocale(params.get('lang'));
    if (fromQuery) return fromQuery;
  } catch { /* ignore */ }
  try {
    const fromStorage = normalizeLocale(localStorage.getItem(LANG_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch { /* ignore */ }
  if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) {
      for (const lang of navigator.languages) {
        const mapped = mapLanguageTag(lang);
        if (mapped) return mapped;
      }
    }
    const fromNav = mapLanguageTag(navigator.language);
    if (fromNav) return fromNav;
  }
  return 'en';
}

const locale = resolveLocaleFast();

if (typeof document !== 'undefined') {
  document.documentElement.lang = locale;
  const label = LOADING_LABELS[locale] || LOADING_LABELS.en;
  const applyLoadingText = () => {
    const el = document.getElementById('boot-loading-text');
    if (el) el.textContent = label;
  };
  applyLoadingText();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyLoadingText, { once: true });
  }
}

if (typeof fetch === 'function' && typeof globalThis !== 'undefined') {
  const registry = globalThis.__GA_LOCALE_REGISTRY__ || (globalThis.__GA_LOCALE_REGISTRY__ = {
    inFlight: new Map(),
    loaded: new Set(),
  });
  const url = `i18n/${locale}.json`;
  if (!registry.loaded.has(locale) && !registry.inFlight.has(url)) {
    const promise = fetch(url).then((res) => {
      if (!res || res.ok === false) {
        throw new Error(`Failed to preload locale "${locale}" from ${url}`);
      }
      return res.json();
    });
    registry.inFlight.set(url, promise);
    // Prevent unhandledrejection and clear failed entries so later retries can proceed.
    promise.catch(() => {
      if (registry.inFlight.get(url) === promise) registry.inFlight.delete(url);
    });
  }
}
