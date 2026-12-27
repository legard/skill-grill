// Trilingual (EN / ZH / RU) title page controller for Skill Grill.
// Zero network fetch on EN (embedded directly in public/index.html);
// lightweight <= 5 KB fetch from ./i18n/landing-{zh,ru}.json on ZH / RU.
// Shares skill-grill-lang-v1 in localStorage with ./play/ and propagates ?lang=.

import {
  DEFAULT_LOCALE,
  LANG_STORAGE_KEY,
  normalizeLocale,
  resolveLocale,
  saveLocalePreference,
} from './play/i18n/index.js';

const LANDING_I18N_BASE_URL = './i18n';
const LANDING_CACHE = new Map();
const LANDING_IN_FLIGHT = new Map();

function captureInitialEnglishCopy() {
  const textOf = (id) => document.getElementById(id)?.textContent || '';
  const titleEl = document.getElementById('hero-title');
  const accentEl = titleEl?.querySelector('span');
  const titleAccent = accentEl ? accentEl.textContent : '';
  const titleLead = titleEl
    ? Array.from(titleEl.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join('')
    : '';
  const aboutEl = document.getElementById('hero-about');
  const about = aboutEl
    ? Array.from(aboutEl.querySelectorAll('p')).map((p) => p.textContent || '')
    : [];
  const switchEl = document.getElementById('lang-switch');
  return {
    pageTitle: document.title,
    brand: textOf('brand-name'),
    switchAria: switchEl ? (switchEl.getAttribute('aria-label') || '') : '',
    genre: textOf('hero-genre'),
    titleLead,
    titleAccent,
    sub: textOf('hero-sub'),
    desc: textOf('hero-desc'),
    campaign: textOf('label-campaign'),
    run: textOf('label-run'),
    daily: textOf('label-daily'),
    codex: textOf('label-codex'),
    about,
    sourcePrefix: textOf('source-prefix'),
    footerPrefix: textOf('footer-prefix'),
  };
}

const INITIAL_EN_COPY = captureInitialEnglishCopy();
LANDING_CACHE.set(DEFAULT_LOCALE, INITIAL_EN_COPY);

async function fetchLandingCopy(locale) {
  const loc = normalizeLocale(locale) || DEFAULT_LOCALE;
  if (LANDING_CACHE.has(loc)) return LANDING_CACHE.get(loc);
  if (LANDING_IN_FLIGHT.has(loc)) return LANDING_IN_FLIGHT.get(loc);

  const url = `${LANDING_I18N_BASE_URL}/landing-${loc}.json`;
  const promise = (async () => {
    const res = await fetch(url);
    if (!res || res.ok === false) {
      throw new Error(`Failed to load landing locale "${loc}" from ${url}`);
    }
    const copy = await res.json();
    if (!copy || typeof copy !== 'object' || Array.isArray(copy)) {
      throw new Error(`Invalid landing locale payload for "${loc}"`);
    }
    LANDING_CACHE.set(loc, copy);
    return copy;
  })();

  LANDING_IN_FLIGHT.set(loc, promise);
  try {
    return await promise;
  } finally {
    LANDING_IN_FLIGHT.delete(loc);
  }
}

function syncRoutesAndButtons(loc) {
  const routes = [
    ['link-campaign', `./play/?mode=campaign&lang=${loc}`],
    ['link-run', `./play/?mode=run&lang=${loc}`],
    ['link-daily', `./play/?mode=daily&lang=${loc}`],
    ['link-codex', `./play/?codex=1&lang=${loc}`],
  ];
  for (const [id, href] of routes) {
    const a = document.getElementById(id);
    if (a) a.setAttribute('href', href);
  }

  const switchEl = document.getElementById('lang-switch');
  if (switchEl) {
    for (const btn of switchEl.querySelectorAll('button[data-lang]')) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-lang') === loc ? 'true' : 'false');
    }
  }
}

function render(locale, copy) {
  const loc = normalizeLocale(locale) || DEFAULT_LOCALE;
  if (!copy || typeof copy !== 'object') {
    syncRoutesAndButtons(loc);
    return;
  }

  document.title = copy.pageTitle;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('brand-name', copy.brand);
  setText('hero-genre', copy.genre);
  setText('hero-sub', copy.sub);
  setText('hero-desc', copy.desc);
  setText('label-campaign', copy.campaign);
  setText('label-run', copy.run);
  setText('label-daily', copy.daily);
  setText('label-codex', copy.codex);
  setText('source-prefix', copy.sourcePrefix);
  setText('footer-prefix', copy.footerPrefix);

  const titleEl = document.getElementById('hero-title');
  if (titleEl) {
    titleEl.replaceChildren(
      document.createTextNode(copy.titleLead),
      Object.assign(document.createElement('span'), { textContent: copy.titleAccent }),
    );
  }

  const aboutEl = document.getElementById('hero-about');
  if (aboutEl && Array.isArray(copy.about)) {
    aboutEl.replaceChildren(...copy.about.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
  }

  syncRoutesAndButtons(loc);

  const switchEl = document.getElementById('lang-switch');
  if (switchEl && copy.switchAria) {
    switchEl.setAttribute('aria-label', copy.switchAria);
  }

  // Update <html lang> last so callers awaiting lang change observe rendered copy immediately.
  document.documentElement.lang = loc;
}

let activeLocale = resolveLocale();
let renderedLocale = DEFAULT_LOCALE;
let renderSeq = 0;

async function applyLocale(locale) {
  const loc = normalizeLocale(locale) || DEFAULT_LOCALE;
  const seq = ++renderSeq;

  if (loc === DEFAULT_LOCALE) {
    activeLocale = DEFAULT_LOCALE;
    if (renderedLocale !== DEFAULT_LOCALE) {
      render(DEFAULT_LOCALE, INITIAL_EN_COPY);
    } else {
      syncRoutesAndButtons(DEFAULT_LOCALE);
      document.documentElement.lang = DEFAULT_LOCALE;
    }
    renderedLocale = DEFAULT_LOCALE;
    return;
  }

  let effectiveLoc = loc;
  let copy;
  try {
    copy = await fetchLandingCopy(loc);
  } catch {
    effectiveLoc = DEFAULT_LOCALE;
    copy = INITIAL_EN_COPY;
  }
  if (seq !== renderSeq) return;
  if (copy && typeof copy === 'object') {
    activeLocale = effectiveLoc;
    if (effectiveLoc === DEFAULT_LOCALE && renderedLocale === DEFAULT_LOCALE) {
      syncRoutesAndButtons(DEFAULT_LOCALE);
      document.documentElement.lang = DEFAULT_LOCALE;
    } else {
      render(effectiveLoc, copy);
    }
    renderedLocale = effectiveLoc;
  } else {
    activeLocale = DEFAULT_LOCALE;
    syncRoutesAndButtons(DEFAULT_LOCALE);
    document.documentElement.lang = DEFAULT_LOCALE;
    renderedLocale = DEFAULT_LOCALE;
  }
}

async function setLocale(nextLocale, { persist = true } = {}) {
  const norm = normalizeLocale(nextLocale);
  if (!norm) return;
  activeLocale = norm;
  if (persist) {
    saveLocalePreference(norm);
    try {
      const params = new URLSearchParams(location.search);
      if (params.has('lang')) {
        params.set('lang', norm);
        const qs = params.toString();
        history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash || ''}`);
      }
    } catch { /* ignore history errors */ }
  }
  await applyLocale(activeLocale);
}

const switchEl = document.getElementById('lang-switch');
if (switchEl) {
  switchEl.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-lang]') : null;
    const lang = btn ? btn.getAttribute('data-lang') : null;
    if (lang) setLocale(lang, { persist: true });
  });
}

window.addEventListener('storage', (ev) => {
  if (ev.key === LANG_STORAGE_KEY && ev.newValue) {
    setLocale(ev.newValue, { persist: false });
  }
});

const ready = applyLocale(activeLocale);

window.__LANDING_I18N__ = {
  getLocale: () => activeLocale,
  setLocale,
  ready,
};
