// Trilingual (EN / ZH / RU) title page controller for Skill Grill.
// Uses the unified public/play/i18n/{en,zh,ru}.json catalog (`landing` namespace),
// shares skill-grill-lang-v1 in localStorage with ./play/, and propagates ?lang=.

import {
  DEFAULT_LOCALE,
  LANG_STORAGE_KEY,
  getLocaleEntry,
  loadLocale,
  normalizeLocale,
  resolveLocale,
  saveLocalePreference,
} from './play/i18n/index.js';

const I18N_BASE_URL = './play/i18n';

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
let renderSeq = 0;

async function applyLocale(locale) {
  const loc = normalizeLocale(locale) || DEFAULT_LOCALE;
  const seq = ++renderSeq;
  let effectiveLoc = loc;
  try {
    await loadLocale(loc, { baseUrl: I18N_BASE_URL });
  } catch {
    effectiveLoc = DEFAULT_LOCALE;
    if (loc !== DEFAULT_LOCALE) {
      try {
        await loadLocale(DEFAULT_LOCALE, { baseUrl: I18N_BASE_URL });
      } catch {
        // Static English HTML remains intact if offline.
      }
    }
  }
  if (seq !== renderSeq) return;
  const copy = getLocaleEntry(effectiveLoc, 'landing');
  if (copy && typeof copy === 'object') {
    activeLocale = effectiveLoc;
    render(effectiveLoc, copy);
  } else {
    activeLocale = DEFAULT_LOCALE;
    syncRoutesAndButtons(DEFAULT_LOCALE);
    document.documentElement.lang = DEFAULT_LOCALE;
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
