// Trilingual (EN / ZH / RU) title page controller for Skill Grill.
// Zero network fetch on EN (embedded directly in public/index.html);
// lightweight <= 5 KB fetch from ./i18n/landing-{zh,ru}.json on ZH / RU.
// Shares skill-grill-lang-v1 in localStorage with ./play/ and propagates ?lang=.
// Safely inspects localStorage progress for returning players (never throws on corrupt/empty storage).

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

const META_KEY = 'skill-grill-meta-v1';
const CAMPAIGN_SAVE_KEY = 'skill-grill-campaign-v3';
const RUN_RECORD_KEY = 'skill-grill-run-record-v1';
const DAILY_HISTORY_KEY = 'skill-grill-daily-history-v1';
const TEAM_STICKER_IDS = ['zen_master', 'run_winner', 'king_duct_tape', 'survived_vibecode'];
const VALID_TROPHY_IDS = new Set([
  'zen_master',
  'run_winner',
  'boss_ko',
  'survived_vibecode',
  'daily_streak_3',
  'clean_boundary',
  's_rank',
  'king_duct_tape',
  'overtime_8',
  'no_badges_clear',
  'architect_pure',
  'duel_challenger',
]);

function isPlainObj(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function safeNonNegInt(val, max = 1000000) {
  if (typeof val !== 'number' && typeof val !== 'string') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : 0;
}

function isStructurallyValidCampaignSave(campaignSave) {
  if (!isPlainObj(campaignSave) || campaignSave.version !== 5 || !isPlainObj(campaignSave.state)) return false;
  const st = campaignSave.state;
  if (st.practiceMode || (st.run && st.run.active) || (st.daily && st.daily.active) || (st.boss && st.boss.active)) {
    return false;
  }
  if (!isPlainObj(st.mission) || !Array.isArray(st.stack) || !isPlainObj(st.shelf) || !isPlainObj(st.trail)) {
    return false;
  }
  if (!Array.isArray(st.shelf.retroChips) || !Array.isArray(st.future)) return false;
  if (st.stack.length > 200 || st.future.length > 20 || st.shelf.retroChips.length > 12) return false;
  if (!st.shelf.retroChips.every((cid) => typeof cid === 'string' && cid.length > 0)) return false;
  const numFields = [
    st.seed, st.stage, st.totalStages, st.stagesCleared,
    st.hoursLeft, st.hoursLimit, st.repoHealth, st.maxRepoHealth,
    st.contextK, st.score, st.turn, st.mission.num, st.mission.act, st.mission.difficulty,
  ];
  if (!numFields.every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
  if (!Number.isInteger(st.turn) || st.turn < 0 || st.turn > 5000) return false;
  if (!Number.isInteger(st.mission.num) || st.mission.num < 1 || st.mission.num > 10) return false;
  if (!Number.isInteger(st.stage) || st.stage < 0 || st.stage > 10) return false;
  if (!Number.isInteger(st.stagesCleared) || st.stagesCleared < 0 || st.stagesCleared >= Math.max(1, Math.min(20, Math.round(st.totalStages)))) {
    return false;
  }
  if (st.hoursLeft < 0 || st.hoursLeft > 200 || st.hoursLimit < 1 || st.hoursLimit > 200) return false;
  if (st.repoHealth <= 0 || st.repoHealth > 100 || st.contextK < 0 || st.contextK > 2000) return false;
  if (
    st.hoursLeft === 0
    && !st.mission.retroWindow
    && !st.mission.pendingReviewChoice
    && !st.mission.pendingGlossaryChoice
    && !st.mission.pendingWayfinderChoice
  ) {
    return false;
  }
  for (const blk of st.stack) {
    if (!isPlainObj(blk) || typeof blk.tokensK !== 'number' || !Number.isFinite(blk.tokensK) || blk.tokensK < 0 || blk.tokensK > 500) {
      return false;
    }
  }
  for (const fm of st.future) {
    if (
      !isPlainObj(fm)
      || typeof fm.num !== 'number' || !Number.isFinite(fm.num)
      || typeof fm.hoursBudget !== 'number' || !Number.isFinite(fm.hoursBudget) || fm.hoursBudget < 0 || fm.hoursBudget > 200
      || !Array.isArray(fm.startStack) || fm.startStack.length > 200
    ) {
      return false;
    }
  }
  return true;
}

function formatTemplate(tpl, vars = {}) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftIsoDate(iso, deltaDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function safeReadJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readReturningProgress() {
  const meta = safeReadJson(META_KEY) || {};
  const campaignSave = safeReadJson(CAMPAIGN_SAVE_KEY);
  const runRecord = safeReadJson(RUN_RECORD_KEY) || {};
  const dailyHist = safeReadJson(DAILY_HISTORY_KEY) || {};

  const clearedSet = new Set(
    Array.isArray(meta.clearedStages)
      ? meta.clearedStages.filter((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 10)
      : [],
  );
  const trophies = Array.isArray(meta.trophies)
    ? [...new Set(meta.trophies.filter((id) => typeof id === 'string' && VALID_TROPHY_IDS.has(id)))]
    : [];
  const stickersCount = TEAM_STICKER_IDS.filter((id) => trophies.includes(id)).length;
  const campaignRunCount = safeNonNegInt(meta.campaignRunCount, 100000);

  let savedStageNum = null;
  let savedStagesCleared = 0;
  let savedTurn = 0;
  if (isStructurallyValidCampaignSave(campaignSave)) {
    const st = campaignSave.state;
    savedStageNum = st.mission.num;
    savedStagesCleared = Math.min(10, Math.max(0, Math.floor(st.stagesCleared)));
    savedTurn = Math.floor(st.turn);
  }

  const today = getLocalTodayIso();
  const playedDates = dailyHist.playedDates && typeof dailyHist.playedDates === 'object' && !Array.isArray(dailyHist.playedDates)
    ? dailyHist.playedDates
    : {};
  const todayEntry = playedDates[today];
  const dailyWonToday = Boolean(todayEntry && todayEntry.won === true);
  let dailyWins = 0;
  for (const val of Object.values(playedDates)) {
    if (val && typeof val === 'object' && val.won === true) dailyWins += 1;
  }
  let dailyStreak = 0;
  const isLiveWin = (iso) => {
    const e = playedDates[iso];
    return Boolean(e && typeof e === 'object' && e.won === true && e.liveWin !== false);
  };
  let cursor = isLiveWin(today) ? today : shiftIsoDate(today, -1);
  while (cursor && isLiveWin(cursor)) {
    dailyStreak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }

  const bestRunDays = safeNonNegInt(runRecord.bestDays, 1000);
  const runsFinished = safeNonNegInt(runRecord.runsFinished, 100000);

  const clearedCount = Math.min(10, Math.max(clearedSet.size, savedStagesCleared, campaignRunCount > 0 ? 10 : 0));
  const deskItems = Math.min(10, Math.max(clearedCount, savedStagesCleared));
  const hasActiveCampaign = Boolean(savedStageNum && (savedStageNum > 1 || savedTurn > 0 || savedStagesCleared > 0));
  const hasProgress = Boolean(
    hasActiveCampaign
    || clearedCount > 0
    || campaignRunCount > 0
    || trophies.length > 0
    || dailyWins > 0
    || dailyWonToday
    || bestRunDays > 0
    || runsFinished > 0,
  );

  return {
    hasProgress,
    hasActiveCampaign,
    savedStageNum,
    clearedCount,
    campaignRunCount,
    dailyWonToday,
    dailyStreak,
    dailyWins,
    trophiesCount: Math.min(12, trophies.length),
    stickersCount,
    deskItems,
  };
}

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
  const stripEl = document.getElementById('returning-strip');
  const attrOf = (name) => stripEl?.getAttribute(name) || '';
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
    campaignCue: textOf('campaign-cue'),
    campaignContinueCue: attrOf('data-tpl-cue-continue'),
    run: textOf('label-run'),
    daily: textOf('label-daily'),
    codex: textOf('label-codex'),
    returningHeading: attrOf('data-tpl-heading'),
    returningContinue: attrOf('data-tpl-continue'),
    returningCleared: attrOf('data-tpl-cleared'),
    returningDailyDone: attrOf('data-tpl-daily-done'),
    returningDailyOpen: attrOf('data-tpl-daily-open'),
    returningStreak: attrOf('data-tpl-streak'),
    returningCollection: attrOf('data-tpl-collection'),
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

function renderReturningProgress(loc, copy) {
  const stripEl = document.getElementById('returning-strip');
  const cueEl = document.getElementById('campaign-cue');
  let progress;
  try {
    progress = readReturningProgress();
  } catch {
    if (cueEl && copy) cueEl.textContent = copy.campaignCue || '';
    if (stripEl) stripEl.hidden = true;
    return;
  }

  if (cueEl && copy) {
    if (progress.hasActiveCampaign && progress.savedStageNum) {
      cueEl.textContent = formatTemplate(copy.campaignContinueCue, { n: progress.savedStageNum });
    } else {
      cueEl.textContent = copy.campaignCue || '';
    }
  }

  if (!stripEl || !copy) return;
  if (!progress.hasProgress) {
    stripEl.hidden = true;
    return;
  }

  stripEl.hidden = false;
  const kickerEl = document.getElementById('returning-kicker');
  const collectionEl = document.getElementById('returning-collection');
  const campLink = document.getElementById('returning-campaign-link');
  const dailyLink = document.getElementById('returning-daily-link');

  if (kickerEl) kickerEl.textContent = copy.returningHeading || '';
  if (collectionEl) {
    collectionEl.textContent = formatTemplate(copy.returningCollection, {
      trophies: progress.trophiesCount,
      stickers: progress.stickersCount,
      desk: progress.deskItems,
    });
  }
  if (campLink) {
    campLink.setAttribute('href', `./play/?mode=campaign&lang=${loc}`);
    if (progress.hasActiveCampaign && progress.savedStageNum) {
      campLink.textContent = `▶ ${formatTemplate(copy.returningContinue, { n: progress.savedStageNum })}`;
    } else {
      campLink.textContent = `▶ ${formatTemplate(copy.returningCleared, { n: progress.clearedCount })}`;
    }
  }
  if (dailyLink) {
    dailyLink.setAttribute('href', `./play/?mode=daily&lang=${loc}`);
    dailyLink.classList.toggle('is-done', progress.dailyWonToday);
    const statusText = progress.dailyWonToday ? copy.returningDailyDone : copy.returningDailyOpen;
    const streakPart = progress.dailyStreak > 0
      ? ` · ${formatTemplate(copy.returningStreak, { n: progress.dailyStreak })}`
      : '';
    dailyLink.textContent = `${progress.dailyWonToday ? '✓' : '🔥'} ${statusText}${streakPart}`;
  }
}

function syncRoutesAndButtons(loc) {
  const routes = [
    ['link-campaign', `./play/?mode=campaign&lang=${loc}`],
    ['link-run', `./play/?mode=run&lang=${loc}`],
    ['link-daily', `./play/?mode=daily&lang=${loc}`],
    ['link-codex', `./play/?codex=1&lang=${loc}`],
    ['returning-campaign-link', `./play/?mode=campaign&lang=${loc}`],
    ['returning-daily-link', `./play/?mode=daily&lang=${loc}`],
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
  renderReturningProgress(loc, copy);

  const switchEl = document.getElementById('lang-switch');
  if (switchEl && copy.switchAria) {
    switchEl.setAttribute('aria-label', copy.switchAria);
  }

  // Update <html lang> last so callers awaiting lang change observe rendered copy immediately.
  document.documentElement.lang = loc;
}

let activeLocale = resolveLocale();
let renderedLocale = DEFAULT_LOCALE;
let activeCopy = INITIAL_EN_COPY;
let renderSeq = 0;

async function applyLocale(locale) {
  const loc = normalizeLocale(locale) || DEFAULT_LOCALE;
  const seq = ++renderSeq;

  if (loc === DEFAULT_LOCALE) {
    activeLocale = DEFAULT_LOCALE;
    activeCopy = INITIAL_EN_COPY;
    if (renderedLocale !== DEFAULT_LOCALE) {
      render(DEFAULT_LOCALE, INITIAL_EN_COPY);
    } else {
      renderReturningProgress(DEFAULT_LOCALE, INITIAL_EN_COPY);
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
    activeCopy = copy;
    if (effectiveLoc === DEFAULT_LOCALE && renderedLocale === DEFAULT_LOCALE) {
      renderReturningProgress(DEFAULT_LOCALE, INITIAL_EN_COPY);
      syncRoutesAndButtons(DEFAULT_LOCALE);
      document.documentElement.lang = DEFAULT_LOCALE;
    } else {
      render(effectiveLoc, copy);
    }
    renderedLocale = effectiveLoc;
  } else {
    activeLocale = DEFAULT_LOCALE;
    activeCopy = INITIAL_EN_COPY;
    renderReturningProgress(DEFAULT_LOCALE, INITIAL_EN_COPY);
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
  } else if (!ev.key || ev.key === META_KEY || ev.key === CAMPAIGN_SAVE_KEY || ev.key === DAILY_HISTORY_KEY || ev.key === RUN_RECORD_KEY) {
    renderReturningProgress(activeLocale, activeCopy);
  }
});

const ready = applyLocale(activeLocale);

window.__LANDING_I18N__ = {
  getLocale: () => activeLocale,
  setLocale,
  ready,
};
