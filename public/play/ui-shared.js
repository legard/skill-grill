// Shared pure UI constants, font/persona metadata, portrait SVG fallbacks, and DOM text helpers.
// Zero circular imports; safe to import in zero-DOM Node unit tests (no top-level DOM access).

import { SCENARIO_POOL } from './scenarios.js';
import { getCodexCardArtPath } from './codex.js';
import { mulberry32Step } from './domain-core.js';

// Application release version synchronized with package.json "version" (verified by preflight & tests).
export const BUILD_ID = '1.0.0';

// Deduplicated canvas/stamp font fallback stack (used by motion-vfx.js & end-modal-ui.js)
export const FALLBACK_CJK_STACK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC"';

export function readCssFontVar(styles, prop, fallback, cjkFallback = FALLBACK_CJK_STACK) {
  if (!styles || typeof styles.getPropertyValue !== 'function') return fallback;
  const raw = String(styles.getPropertyValue(prop) || '').trim();
  if (!raw) return fallback;
  if (!raw.includes('var(')) return raw;
  return raw.replace(/var(--ga-cjk-fallback)/g, cjkFallback);
}

// Deduplicated persona avatar & portrait maps (used by modes-modal-ui.js & run-map-ui.js)
export const PERSONA_PORTRAIT_MAP = Object.freeze({
  default: { speaker: 'bot', emotion: 'smart' },
  denis: { speaker: 'denis', emotion: 'cocky' },
  matt: { speaker: 'matt', emotion: 'calm' },
  lena: { speaker: 'lena', emotion: 'pitch' },
});

export const PERSONA_AVATARS = Object.freeze(
  Object.fromEntries(
    Object.entries(PERSONA_PORTRAIT_MAP).map(([id, { speaker, emotion }]) => [
      id,
      `assets/characters/${speaker}-${emotion}.webp`,
    ]),
  ),
);

export function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

export function safeNonNegNumber(val, fallback = 0) {
  if (typeof val !== 'number' && typeof val !== 'string') return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function sanitizeNumberArray(val) {
  if (!Array.isArray(val)) return [];
  const out = [];
  for (const x of val) {
    if (typeof x !== 'number' && typeof x !== 'string') continue;
    const n = Number(x);
    if (Number.isInteger(n) && n > 0) out.push(n);
  }
  return out;
}

export function sanitizeStringArray(val) {
  if (!Array.isArray(val)) return [];
  return val.filter((x) => typeof x === 'string' && x.length > 0);
}

export function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeRng(seed) {
  let rng = Math.imul(seed >>> 0, 2654435761) >>> 0;
  return {
    get state() { return rng; },
    rand() {
      const step = mulberry32Step(rng);
      rng = step.state;
      return step.value;
    },
  };
}

export function toSafeNonNegInt(val) {
  return (typeof val === 'number' && Number.isFinite(val) && val >= 0) ? Math.floor(val) : 0;
}


export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function selectElementText(el) {
  if (!el || !window.getSelection) return;
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  } catch { /* ignore */ }
}

export function setTextIfChanged(el, text) {
  if (!el) return;
  const next = String(text ?? '');
  if (el.textContent !== next) el.textContent = next;
}

export function setHtmlIfChanged(el, html) {
  if (!el) return;
  const next = String(html ?? '');
  if (el.innerHTML !== next) el.innerHTML = next;
}

export function isMainCampaignState(S) {
  return Boolean(
    S
    && !(S.run && S.run.active)
    && !(S.daily && S.daily.active)
    && !(S.boss && S.boss.active)
  );
}

export function supportsCodexProgression(S) {
  return Boolean(S && !(S.boss && S.boss.active));
}

export function illustratedNotes(notes) {
  return `<div class="illustrated-notes">${notes.map(({ art, title, text }) =>
    `<div class="illustrated-note"><img src="${escapeHtml(art)}" alt="">`
    + `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(text)}</span></div>`
  ).join('')}</div>`;
}

export function computeFeedbackTone(feedback) {
  if (!feedback) return 'neutral';
  if (feedback.rolledBack) return 'shield';
  if (!feedback.ok) return 'danger';
  if (feedback.notice === 'grillMeStackOnly' || feedback.notice === 'compactSaved') return 'tradeoff';
  return 'success';
}

const SCENARIO_POOL_BY_ID = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));

export function normalizeLegacyScenarioIntro(intro, scenarioId) {
  if (!intro || typeof intro !== 'object' || Array.isArray(intro) || !scenarioId) return intro;
  const sc = SCENARIO_POOL_BY_ID.get(scenarioId);
  if (!sc || !sc.speaker) return intro;
  if (intro.speaker === 'matt' || intro.speaker === 'bot') {
    return {
      ...intro,
      speaker: sc.speaker,
      emotion: sc.emotion || intro.emotion || 'pitch',
    };
  }
  return intro;
}

export function normalizeLegacyMissionObject(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return m;
  if (m.intro && typeof m.intro === 'object' && m.scenarioId) {
    const normalized = normalizeLegacyScenarioIntro(m.intro, m.scenarioId);
    if (normalized !== m.intro) {
      m.intro = normalized;
    }
  }
  return m;
}

export function normalizeLegacySavedStatePortraits(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return st;
  normalizeLegacyMissionObject(st.mission);
  if (Array.isArray(st.future)) {
    for (const fm of st.future) normalizeLegacyMissionObject(fm);
  }
  if (st.run && typeof st.run === 'object' && Array.isArray(st.run.choices)) {
    for (const choice of st.run.choices) {
      if (!choice || typeof choice !== 'object') continue;
      normalizeLegacyMissionObject(choice.mission);
      const sid = choice.scenarioId || (choice.mission && choice.mission.scenarioId);
      if (sid && (choice.speaker === 'matt' || choice.speaker === 'bot')) {
        const sc = SCENARIO_POOL_BY_ID.get(sid);
        if (sc && sc.speaker) {
          choice.speaker = sc.speaker;
          choice.emotion = sc.emotion || choice.emotion || 'pitch';
        }
      }
    }
  }
  return st;
}

export function getRetroClearLabel(mission, t) {
  const retroCount = (mission && Array.isArray(mission.retroChoices)) ? mission.retroChoices.length : 0;
  if (!mission || mission.retroCleared || retroCount === 0) {
    return t('retroClearSkip');
  }
  return retroCount === 1 ? t('retroClearToLogSingle') : t('retroClearToLog', { n: retroCount });
}

export function getGoalStatusMeta(item, t, { dossier = false } = {}) {
  const status = item && (item.status === 'done' || item.status === 'active' || item.status === 'pending')
    ? item.status
    : (item && item.done ? 'done' : (item && item.active ? 'active' : 'pending'));
  const glyph = status === 'done' ? '✓' : (status === 'active' ? '●' : '○');
  const statusKey = dossier
    ? (status === 'done' ? 'dossierGoalDone' : (status === 'active' ? 'dossierGoalActive' : 'dossierGoalPending'))
    : (status === 'done' ? 'stageGoalStatusDone' : (status === 'active' ? 'stageGoalStatusActive' : 'stageGoalStatusPending'));
  return { status, glyph, statusKey, label: t(statusKey) };
}

export const FILE_SKILLS = {
  'docs-agents': 'setup', glossary: 'grill', spec: 'to-spec', tickets: 'to-tickets', 'auth-ticket': 'to-tickets',
  'research-doc': 'research', 'questionnaire-doc': 'questionnaire',
  'wayfinder-map': 'wayfinder', 'prototype-branch': 'prototype', 'wizard-sh': 'wizard',
  'arch-clean': 'arch', 'arch-candidate': 'arch',
};

export function shelfArtwork(item) {
  if (item.status === 'bomb') return 'assets/cards/denis-hack.webp';
  if (item.isGuardrailFile) return `assets/cards/${getRetroCardArtFile('retro', { id: item.chipId })}`;
  return getCodexCardArtPath(FILE_SKILLS[item.id]);
}

export function shelfStatusGlyph(item) {
  if (item.status === 'done') return '✓';
  if (item.status === 'bomb') return '!';
  return item.status === 'pending' ? '…' : '▸';
}

export const INTRO_EFFECTS = { grill: 'cardIntro_grill', setup: 'cardIntro_setup', 'to-spec': 'cardIntro_to-spec' };

// A sibling button keeps the help target usable even on unaffordable cards.

export const GUIDE_V2_TEXT_MAP = Object.freeze({
  guideRulesH2: 'guideRulesH2V2',
});

export const GUIDE_V2_HTML_MAP = Object.freeze({
  guideQuickGoal: 'guideQuickGoalV2',
  guideRouteBugPath: 'guideRouteBugPathV2',
  guideQuickHelp4: 'guideQuickHelp4V2',
  guideRulesS2Li1: 'guideRulesS2Li1V2',
  guideRulesS2Li2: 'guideRulesS2Li2V2',
  guideRulesS2Li3: 'guideRulesS2Li3V2',
  guideRulesS5Li3: 'guideRulesS5Li3V2',
  guideRulesS5Li4: 'guideRulesS5Li4V2',
  guideRulesS5Li5: 'guideRulesS5Li5V2',
  guideRef2Review: 'guideRef2ReviewV2',
  guideRef2NoisySpec: 'guideRef2NoisySpecV2',
  guideRef2Glossary: 'guideRef2GlossaryV2',
  guideRulesS4Li4: 'guideRulesS4Li4V2',
  guideRef3Carry: 'guideRef3CarryV2',
  guideRef3Events: 'guideRef3EventsV2',
  guideRef3Retro: 'guideRef3RetroV2',
  guideRef5Modes: 'guideRef5ModesV2',
  guideRef5Clean: 'guideRef5CleanV2',
  guideKeys: 'guideKeysV2',
});

// Asset retry & portrait rendering helpers
export const ASSET_FAIL_COOLDOWN_MS = 15000;
export const ASSET_RETRY_DELAYS_MS = [180, 450];
const assetFailUntil = new Map();
export const PORTRAIT_FALLBACK_EMOTIONS = {
  matt: ['explain', 'approve', 'calm', 'skeptic', 'boss'],
  bot: ['smart', 'focus', 'strained', 'tornado'],
  lena: ['pitch', 'happy', 'urgent', 'skeptic'],
  denis: ['cocky', 'rush', 'respect', 'panic'],
};
let portraitRenderSeq = 0;

export function isAssetCoolingDown(url) {
  const until = assetFailUntil.get(url) || 0;
  if (until > Date.now()) return true;
  if (until) assetFailUntil.delete(url);
  return false;
}

export function markAssetCooldown(url) {
  assetFailUntil.set(url, Date.now() + ASSET_FAIL_COOLDOWN_MS);
}

export function withRetryQuery(url, attempt) {
  if (attempt <= 0) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}retry=${attempt}`;
}

export function clearAssetCooldown(url) {
  assetFailUntil.delete(url);
}

export const SPEAKER_COLORS = {
  matt: { bg: '#20584d', accent: '#ffe174', skin: '#f5cfa8', shirt: '#241f3a' },
  bot: { bg: '#842950', accent: '#ffe174', skin: '#fff5cc', shirt: '#553061' },
  lena: { bg: '#e3a94b', accent: '#20584d', skin: '#f7d6b5', shirt: '#20584d' },
  denis: { bg: '#553061', accent: '#c7709f', skin: '#f2c9a0', shirt: '#3e2450' },
};

export function makePortraitSvg(speaker, emotion = 'calm') {
  const c = SPEAKER_COLORS[speaker] || SPEAKER_COLORS.matt;
  if (speaker === 'bot') {
    const antColor = emotion === 'tornado' ? '#a7353a' : emotion === 'strained' ? '#e3a94b' : '#20584d';
    const eyes = emotion === 'tornado'
      ? '<path d="M36 44 l8 8 M44 44 l-8 8 M56 44 l8 8 M64 44 l-8 8" stroke="#ff5c5c" stroke-width="3.5" stroke-linecap="round"/>'
      : emotion === 'strained'
        ? '<circle cx="40" cy="48" r="5" fill="#ffe174"/><circle cx="60" cy="48" r="5" fill="#ffe174"/><path d="M74 34 q5 8 0 12 q-5-4 0-12z" fill="#7dd3fc" stroke="#241f3a" stroke-width="1.8"/>'
        : emotion === 'focus'
          ? '<rect x="34" y="45" width="13" height="6" rx="2" fill="#6ee7b7"/><rect x="53" y="45" width="13" height="6" rx="2" fill="#6ee7b7"/>'
          : '<circle cx="40" cy="48" r="5.5" fill="#6ee7b7"/><circle cx="60" cy="48" r="5.5" fill="#6ee7b7"/>';
    const mouth = emotion === 'tornado'
      ? '<path d="M38 61 q6-5 12 0 t12 0" fill="none" stroke="#ff5c5c" stroke-width="3"/>'
      : emotion === 'strained'
        ? '<path d="M40 62 q10-5 20 0" fill="none" stroke="#ffe174" stroke-width="3" stroke-linecap="round"/>'
        : '<path d="M40 59 q10 7 20 0" fill="none" stroke="#6ee7b7" stroke-width="3" stroke-linecap="round"/>';
    const swirl = emotion === 'tornado'
      ? '<path d="M12 22 q38-14 76 0 M10 78 q40 12 80-4" fill="none" stroke="#a7353a" stroke-width="4" stroke-linecap="round"/>'
      : '';
    return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="${emotion === 'tornado' ? '#ffe0dc' : '#ffe174'}"/>
      ${swirl}
      <line x1="50" y1="26" x2="50" y2="12" stroke="#241f3a" stroke-width="4"/>
      <circle cx="50" cy="11" r="6" fill="${antColor}" stroke="#241f3a" stroke-width="2.8"/>
      <rect x="20" y="26" width="60" height="50" rx="12" fill="#842950" stroke="#241f3a" stroke-width="4"/>
      <rect x="27" y="34" width="46" height="34" rx="7" fill="#241f3a"/>
      ${eyes}
      ${mouth}
      <rect x="30" y="78" width="40" height="18" rx="6" fill="#fff5cc" stroke="#241f3a" stroke-width="3.5"/>
    </svg>`;
  }

  if (speaker === 'matt') {
    const brow = emotion === 'skeptic'
      ? '<path d="M34 39 L46 41 M54 38 L67 34" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>'
      : '<path d="M35 39 Q41 37 46 39 M54 39 Q60 37 65 39" fill="none" stroke="#241f3a" stroke-width="2.6" stroke-linecap="round"/>';
    const smile = emotion === 'approve'
      ? '<path d="M40 60 Q50 69 61 59" fill="none" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>'
      : emotion === 'skeptic'
        ? '<path d="M42 62 L58 60" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>'
        : '<path d="M41 60 Q50 66 59 60" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>';
    const mic = emotion === 'explain'
      ? '<rect x="74" y="56" width="12" height="20" rx="6" fill="#241f3a"/><path d="M80 76 L80 96" stroke="#241f3a" stroke-width="4"/>'
      : '';
    return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#20584d"/>
      <circle cx="84" cy="18" r="14" fill="#ffe174" opacity="0.35"/>
      <path d="M18 100 Q24 74 50 74 Q76 74 82 100 Z" fill="#241f3a" stroke="#241f3a" stroke-width="3"/>
      <path d="M42 74 L50 86 L58 74" fill="#fff5cc" stroke="#241f3a" stroke-width="2"/>
      <ellipse cx="50" cy="46" rx="22" ry="26" fill="${c.skin}" stroke="#241f3a" stroke-width="3.5"/>
      ${brow}
      <circle cx="40" cy="48" r="8.5" fill="rgba(255,245,204,0.45)" stroke="#5c3317" stroke-width="3.2"/>
      <circle cx="60" cy="48" r="8.5" fill="rgba(255,245,204,0.45)" stroke="#5c3317" stroke-width="3.2"/>
      <line x1="48.5" y1="48" x2="51.5" y2="48" stroke="#5c3317" stroke-width="3"/>
      <circle cx="40" cy="48" r="2.6" fill="#241f3a"/>
      <circle cx="60" cy="48" r="2.6" fill="#241f3a"/>
      ${smile}
      ${mic}
    </svg>`;
  }

  if (speaker === 'lena') {
    const mouth = emotion === 'happy'
      ? '<path d="M40 58 Q50 68 60 58 Z" fill="#842950" stroke="#241f3a" stroke-width="2.5"/>'
      : emotion === 'urgent'
        ? '<ellipse cx="50" cy="61" rx="6" ry="5" fill="#842950" stroke="#241f3a" stroke-width="2.5"/>'
        : emotion === 'skeptic'
          ? '<path d="M42 61 Q50 58 58 61" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>'
          : '<path d="M41 59 Q50 66 59 59" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>';
    return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#e3a94b"/>
      <rect x="70" y="12" width="18" height="18" transform="rotate(8 79 21)" fill="#ffe174" stroke="#241f3a" stroke-width="2.5"/>
      <path d="M18 100 Q24 74 50 74 Q76 74 82 100 Z" fill="#20584d" stroke="#241f3a" stroke-width="3.5"/>
      <path d="M25 56 Q22 20 50 18 Q78 20 75 56 Q72 42 50 38 Q28 42 25 56 Z" fill="#241f3a"/>
      <ellipse cx="50" cy="48" rx="20" ry="23" fill="${c.skin}" stroke="#241f3a" stroke-width="3.5"/>
      <path d="M27 38 Q42 20 73 36 Q65 20 50 19 Q34 20 27 38 Z" fill="#241f3a"/>
      <circle cx="42" cy="48" r="2.8" fill="#241f3a"/>
      <circle cx="58" cy="48" r="2.8" fill="#241f3a"/>
      ${mouth}
    </svg>`;
  }

  // Denis (hoodie + coffee mug)
  const mouth = emotion === 'panic'
    ? '<ellipse cx="50" cy="61" rx="7" ry="6" fill="#a7353a" stroke="#241f3a" stroke-width="2.5"/>'
    : emotion === 'respect'
      ? '<path d="M41 60 Q50 65 59 60" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>'
      : '<path d="M40 60 Q52 65 61 56" fill="none" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>';
  return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100" fill="#553061"/>
    <path d="M14 100 Q20 72 50 72 Q80 72 86 100 Z" fill="#842950" stroke="#241f3a" stroke-width="3.5"/>
    <line x1="42" y1="75" x2="42" y2="96" stroke="#ffe174" stroke-width="3"/>
    <line x1="58" y1="75" x2="58" y2="96" stroke="#ffe174" stroke-width="3"/>
    <ellipse cx="50" cy="47" rx="21" ry="23" fill="${c.skin}" stroke="#241f3a" stroke-width="3.5"/>
    <path d="M28 40 Q32 18 52 20 Q72 20 73 39 Q60 28 42 32 Z" fill="#241f3a"/>
    <circle cx="42" cy="47" r="2.8" fill="#241f3a"/>
    <circle cx="58" cy="47" r="2.8" fill="#241f3a"/>
    ${mouth}
    <rect x="74" y="68" width="16" height="18" rx="3" fill="#fff5cc" stroke="#241f3a" stroke-width="2.5"/>
  </svg>`;
}

export function renderPortraitInto(container, speaker, emotion = 'calm', { t = null, onPlayTeamPose = null } = {}) {
  if (!container) return;
  const sp = speaker || 'matt';
  const em = emotion || 'calm';
  container.dataset.speaker = sp;
  const primaryUrl = `assets/characters/${sp}-${em}.webp`;
  const candidates = [em, ...(PORTRAIT_FALLBACK_EMOTIONS[sp] || [])]
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .map((e) => `assets/characters/${sp}-${e}.webp`);
  const firstReadyUrl = candidates.find((u) => !isAssetCoolingDown(u)) || null;
  const key = `${sp}:${em}:${firstReadyUrl || 'svg'}`;
  if (container.dataset.portraitKey === key && container.firstElementChild) return;

  portraitRenderSeq += 1;
  const seq = String(portraitRenderSeq);
  container.dataset.portraitKey = key;
  container.dataset.portraitSeq = seq;

  if (!firstReadyUrl) {
    container.innerHTML = makePortraitSvg(sp, em);
    return;
  }

  const ordered = [firstReadyUrl, ...candidates.filter((u) => u !== firstReadyUrl && !isAssetCoolingDown(u))];

  const tryLoad = (candIdx, retryIdx) => {
    if ((candIdx > 0 || retryIdx > 0) && !container.isConnected) return;
    if (container.dataset.portraitSeq !== seq) return;
    if (candIdx >= ordered.length) {
      container.dataset.portraitKey = `${sp}:${em}:svg`;
      container.innerHTML = makePortraitSvg(sp, em);
      return;
    }
    const baseUrl = ordered[candIdx];
    const img = document.createElement('img');
    img.alt = typeof t === 'function' ? t(`speaker_${sp}`) : sp;
    img.decoding = 'async';
    img.onload = () => {
      if (!container.isConnected || container.dataset.portraitSeq !== seq) return;
      assetFailUntil.delete(baseUrl);
      container.dataset.portraitKey = `${sp}:${em}:${baseUrl}`;
    };
    img.onerror = () => {
      if (!img.isConnected || !container.isConnected || container.dataset.portraitSeq !== seq) return;
      if (retryIdx < ASSET_RETRY_DELAYS_MS.length) {
        const delay = ASSET_RETRY_DELAYS_MS[retryIdx];
        setTimeout(() => tryLoad(candIdx, retryIdx + 1), delay);
        return;
      }
      markAssetCooldown(baseUrl);
      tryLoad(candIdx + 1, 0);
    };
    img.src = withRetryQuery(baseUrl, retryIdx);
    container.innerHTML = '';
    container.appendChild(img);
  };

  if (firstReadyUrl !== primaryUrl) {
    container.dataset.portraitKey = `${sp}:${em}:${firstReadyUrl}`;
  }
  tryLoad(0, 0);
  if (firstReadyUrl === primaryUrl && typeof onPlayTeamPose === 'function' && container.matches('.portrait-frame, .mid-event-portrait')) {
    onPlayTeamPose(container);
  }
}

export function makePanelFallbackSvg(panel) {
  const speakers = (panel.bubbles || []).map((b) => ({ sp: b.speaker, em: b.emotion }));
  const primary = speakers[0] || { sp: 'matt', em: 'calm' };
  const secondary = speakers[1] || null;
  const isNight = /night|boss|tornado|friday/i.test(panel.scene || '');
  const bg = isNight ? '#31264d' : '#e3a94b';
  const stripe = isNight ? '#553061' : '#ffe174';
  const burst = /tornado|boss|overload/i.test(panel.scene || '') ? '#a7353a' : '#fff5cc';
  const rightIcon = secondary
    ? `<g transform="translate(172, 24) scale(0.92)">${makePortraitSvg(secondary.sp, secondary.em).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`
    : `<rect x="180" y="34" width="90" height="72" rx="8" fill="#fff5cc" stroke="#241f3a" stroke-width="4"/>
       <line x1="192" y1="54" x2="256" y2="54" stroke="#20584d" stroke-width="5" stroke-linecap="round"/>
       <line x1="192" y1="70" x2="244" y2="70" stroke="#842950" stroke-width="5" stroke-linecap="round"/>
       <line x1="192" y1="86" x2="250" y2="86" stroke="#241f3a" stroke-width="5" stroke-linecap="round"/>`;

  return `<svg viewBox="0 0 300 170" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="300" height="170" fill="${bg}"/>
    <polygon points="0,118 300,72 300,170 0,170" fill="${stripe}" opacity="0.65"/>
    <polygon points="150,12 166,44 202,40 174,64 188,98 150,80 112,98 126,64 98,40 134,44" fill="${burst}" stroke="#241f3a" stroke-width="3" opacity="0.88"/>
    <g transform="translate(30, 26) scale(1.12)">${makePortraitSvg(primary.sp, primary.em).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
    ${rightIcon}
  </svg>`;
}

export const CARD_META = {
  setup: { suit: 'flow', tagKey: 'cardTag_flow', art: 'setup.webp' },
  grill: { suit: 'flow', tagKey: 'cardTag_flow', art: 'grill.webp' },
  'grill-me': { suit: 'flow', tagKey: 'cardTag_flow', art: 'grill-me.webp' },
  'to-spec': { suit: 'flow', tagKey: 'cardTag_flow', art: 'to-spec.webp' },
  'to-tickets': { suit: 'flow', tagKey: 'cardTag_flow', art: 'to-tickets.webp' },
  triage: { suit: 'rescue', tagKey: 'cardTag_triage', art: 'triage.webp' },
  diagnose: { suit: 'rescue', tagKey: 'cardTag_diagnose', art: 'diagnose.webp' },
  arch: { suit: 'health', tagKey: 'cardTag_arch', art: 'arch.webp' },
  research: { suit: 'rescue', tagKey: 'cardTag_research', art: 'research.webp' },
  'wait-what': { suit: 'rescue', tagKey: 'cardTag_wait_what', art: 'wait-what.webp' },
  prototype: { suit: 'detour', tagKey: 'cardTag_prototype', art: 'prototype.webp' },
  questionnaire: { suit: 'detour', tagKey: 'cardTag_questionnaire', art: 'questionnaire.webp' },
  wizard: { suit: 'detour', tagKey: 'cardTag_wizard', art: 'wizard.webp' },
  wayfinder: { suit: 'detour', tagKey: 'cardTag_wayfinder', art: 'wayfinder.webp' },
  implement: { suit: 'build', tagKey: 'cardTag_implement', art: 'implement.webp' },
  'implement-spec': { suit: 'build', tagKey: 'cardTag_implement_spec', art: 'implement-spec.webp' },
  'retro-a': { suit: 'retro', tagKey: 'cardTag_retro', art: 'retro.webp' },
  'retro-b': { suit: 'retro', tagKey: 'cardTag_retro', art: 'retro.webp' },
  'retro-c': { suit: 'retro', tagKey: 'cardTag_retro', art: 'retro.webp' },
  'retro-log': { suit: 'retro', tagKey: 'cardTag_retro_log', art: 'retro/log.webp' },
  clear: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/clear-day.webp', isBoundary: true },
  handoff: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/handoff-day.webp', isBoundary: true },
  subagent: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/subagent-day.webp', isBoundary: true },
  compact: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/compact-day.webp', isBoundary: true },
};

export const RETRO_CHIP_ART = {
  tdd_seams: 'retro/tdd_seams.webp',
  double_review: 'retro/double_review.webp',
  subagent_pool: 'retro/subagent_pool.webp',
  auto_wizard: 'retro/auto_wizard.webp',
  deep_modules: 'retro/deep_modules.webp',
  clean_pr: 'retro/clean_pr.webp',
  quick_clear: 'retro/quick_clear.webp',
  fresh_glossary: 'retro/fresh_glossary.webp',
  smart_compact: 'retro/smart_compact.webp',
  spec_fanout: 'retro/spec_fanout.webp',
  yolo_deploy: 'retro/yolo_deploy.webp',
  monorepo_steroids: 'retro/monorepo_steroids.webp',
  async_senior: 'retro/async_senior.webp',
  iron_lint: 'retro/iron_lint.webp',
  hotfix_gremlin: 'retro/hotfix_gremlin.webp',
  prompt_cache: 'retro/prompt_cache.webp',
  handoff_relay: 'retro/handoff_relay.webp',
  blitz_grill: 'retro/blitz_grill.webp',
  glass_cannon_tdd: 'retro/glass_cannon_tdd.webp',
};

export function getRetroCardArtFile(actionId, chip = null) {
  if (actionId === 'retro-log') return 'retro/log.webp';
  if (chip && chip.id && RETRO_CHIP_ART[chip.id]) return RETRO_CHIP_ART[chip.id];
  return 'retro.webp';
}

export const BOUNDARY_HOTKEY = {
  clear: 'C',
  handoff: 'H',
  subagent: 'S',
  compact: 'K',
};

export function collectUiElements(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  return {
  stage: $('#stage'),
  bootLoading: $('#boot-loading'),
  skipCards: $('#skip-cards'),
  appShell: $('.app-shell'),
  botWorld: $('#bot-world'),
  deskWorld: $('#desk-world'),
  mast: $('#mast'),
  phaseTray: $('#phase-tray'),
  phaseTreeTrigger: $('#phase-tree-trigger'),
  canvas: $('#world-canvas'),
  stageBadge: $('#stage-badge'),
  shiftPill: $('#shift-pill'),
  archiveDayPill: $('#archive-day-pill'),
  cleanRunPill: $('#clean-run-pill'),
  stats: $('#stats'),
  modesBtn: $('#modes-btn'),
  codexBtn: $('#codex-btn'),
  hintBtn: $('#hint-btn'),
  hintInfoBtn: $('#hint-info-btn'),
  guideBtn: $('#guide-btn'),
  localeBtn: $('#locale-btn'),
  pauseBtn: $('#pause'),

  missionBox: $('#mission-callout'),
  missionPortrait: $('#mission-portrait'),
  missionDay: $('#mission-day'),
  missionDomain: $('#mission-domain'),
  missionSpeaker: $('#mission-speaker'),
  missionScalePill: $('#mission-scale-pill'),
  missionBriefBtn: $('#mission-brief-btn'),
  missionSceneBtn: $('#mission-scene-btn'),
  missionCheckShiftPill: $('#mission-check-shift-pill'),
  missionPersonaPill: $('#mission-persona-pill'),
  missionRankPill: $('#mission-rank-pill'),
  missionCapricePill: $('#mission-caprice-pill'),
  missionNoisySpecPill: $('#mission-noisy-spec-pill'),
  missionTitle: $('#mission-title'),
  missionText: $('#mission-text'),
  missionDetails: $('#mission-details'),
  retroHeaderActions: $('#retro-header-actions'),
  retroDebriefBtn: $('#retro-debrief-btn'),
  transitionDebriefBtn: $('#transition-debrief-btn'),
  dailyModBanner: $('#daily-mod-banner'),
  midEventBanner: $('#mid-event-banner'),
  missionSymptoms: $('#mission-symptoms'),
  missionNotes: $('#mission-notes'),

  runMapPanel: $('#run-map-panel'),
  runMapTitle: $('#run-map-title'),
  runSeedPill: $('#run-seed-pill'),
  runRecordPill: $('#run-record-pill'),
  runPersonaPill: $('#run-persona-pill'),
  runDaysTrack: $('#run-days-track'),
  runMapOvertimeStrip: $('#run-map-overtime-strip'),
  runMapHintBanner: $('#run-map-hint-banner'),
  runForkGrid: $('#run-fork-grid'),
  runMapBuildBar: $('#run-map-build-bar'),
  runBuildSummary: $('#run-build-summary'),

  storyRow: $('.story-row'),
  bossArena: $('#boss-arena'),
  bossBgImg: $('#boss-bg-img'),
  bossPhaseBanner: $('#boss-phase-banner'),
  bossPlayerHpNum: $('#boss-player-hp-num'),
  bossPlayerHpFill: $('#boss-player-hp-fill'),
  bossSuperFill: $('#boss-super-fill'),
  bossSuperPct: $('#boss-super-pct'),
  bossComboPill: $('#boss-combo-pill'),
  bossRoundPill: $('#boss-round-pill'),
  bossEnemyHpNum: $('#boss-enemy-hp-num'),
  bossEnemyHpFill: $('#boss-enemy-hp-fill'),
  bossPhasePill: $('#boss-phase-pill'),
  bossPatternPill: $('#boss-pattern-pill'),
  bossMasteryRow: $('#boss-mastery-row'),
  fighterPlayer: $('#fighter-player'),
  fighterBoss: $('#fighter-boss'),
  bossPlayerPortrait: $('#boss-player-portrait'),
  bossEnemyPortrait: $('#boss-enemy-portrait'),
  bossCalloutBurst: $('#boss-callout-burst'),
  bossAttackBadge: $('#boss-attack-badge'),
  bossAttackName: $('#boss-attack-name'),
  bossAttackText: $('#boss-attack-text'),
  bossTauntLine: $('#boss-taunt-line'),
  bossMovesGrid: $('#boss-moves-grid'),

  board: $('#board'),

  news: $('#news'),
  newsPortrait: $('#news-portrait'),
  newsStamp: $('#news-stamp'),
  newsBark: $('#news-bark'),
  newsConsequence: $('#news-consequence'),
  newsCascade: $('#news-cascade'),
  moveHistoryDetails: $('#move-history-details'),
  moveHistorySummary: $('#move-history-summary'),
  moveHistoryList: $('#move-history-list'),
  modeStrip: $('#mode-strip'),
  dailyModRow: $('#daily-mod-row'),
  overtimeModBanner: $('#overtime-mod-banner'),
  jitCueBanner: $('#jit-cue-banner'),

  stackSpace: $('#stack-space'),
  clearSweepOverlay: $('#clear-sweep-overlay'),
  botPortrait: $('#bot-portrait'),
  botZonePill: $('#bot-zone-pill'),
  stackTokens: $('#stack-tokens'),
  stackThresh: $('#stack-thresh'),
  flaskTube: $('#flask-tube'),
  compactJawTop: $('#compact-jaw-top'),
  compactJawBot: $('#compact-jaw-bot'),
  flaskMarkSmart: $('#flask-mark-smart'),
  flaskMarkSmartK: $('#flask-mark-smart-k'),
  flaskLaserSmart: $('#flask-laser-smart'),
  flaskWrap: $('#flask-wrap'),
  mobileFlaskOpener: $('#mobile-flask-opener'),
  flaskMiniBars: $('#flask-mini-bars'),
  stackBlocksSheetWrap: $('#stack-blocks-sheet-wrap'),
  mobileStackSheetHead: $('#mobile-stack-sheet-head'),
  mobileStackSheetTitle: $('#mobile-stack-sheet-title'),
  mobileStackClose: $('#mobile-stack-close'),
  mobileClearSelect: $('#mobile-clear-select'),
  flaskGhost: $('#flask-ghost'),
  zoneSegSmart: $('#zone-seg-smart'),
  zoneSegRisk: $('#zone-seg-risk'),
  zoneSegDumb: $('#zone-seg-dumb'),
  stackZoneFill: $('#stack-zone-fill'),
  stackZonePreview: $('#stack-zone-preview'),
  stackBlocks: $('#stack-blocks'),
  stackClearPreview: $('#stack-clear-preview'),
  stackClearToggle: $('#stack-clear-toggle'),
  stackClearTitle: $('#stack-clear-title'),
  stackClearDetail: $('#stack-clear-detail'),
  srLiveRegion: $('#sr-live-region'),

  shelfSpace: $('#shelf-space'),
  shelfSub: $('#shelf-sub'),
  reviewScanner: $('#review-scanner'),
  mobileShelfToggle: $('#mobile-shelf-toggle'),
  shelfCollapsible: $('#shelf-collapsible'),
  shelfPrepBadge: $('#shelf-prep-badge'),
  shelfDebtBadge: $('#shelf-debt-badge'),
  shelfTrack: $('#shelf-track'),
  shelfItems: $('#shelf-items'),
  shelfChipsBar: $('#shelf-chips-bar'),
  shelfChipsTitle: $('#shelf-chips-title'),
  shelfChips: $('#shelf-chips'),
  retroCursedBanner: $('#retro-cursed-banner'),

  objects: $('#objects'),
  handHeading: $('#hand-heading'),
  handQueuePill: $('#hand-queue-pill'),
  dilemmaBanner: $('#dilemma-banner'),
  deckHint: $('#deck-hint'),
  handSkillIntro: $('#hand-skill-intro'),
  handCards: $('#hand-cards'),
  moreActionsWrap: $('#more-actions-wrap'),
  moreToggleBtn: $('#more-toggle-btn'),
  moreToggleLabel: $('#more-toggle-label'),
  moreToggleCaret: $('#more-toggle-caret'),
  moreDrawer: $('#more-drawer'),
  retroSkipBar: $('#retro-skip-bar'),
  retroPitstopBanner: $('#retro-pitstop-banner'),
  retroSalvageBar: $('#retro-salvage-bar'),
  denisHackPocket: $('#denis-hack-pocket'),
  phaseTree: $('#phase-tree'),
  boundaryControls: $('#boundary-controls'),
  mobilePhaseClose: $('#mobile-phase-close'),
  mobilePhaseTrigger: $('#mobile-phase-trigger'),
  inspectorAnchor: $('#inspector-anchor'),
  inspectorRest: $('#inspector-rest'),
  inspRestKeys: $('#insp-rest-keys'),
  cardInfo: $('#card-info'),
  mobileConfirmDock: $('#mobile-confirm-dock'),
  mcdIdle: $('#mcd-idle'),
  mcdActive: $('#mcd-active'),
  mcdCmd: $('#mcd-cmd'),
  mcdForecast: $('#mcd-forecast'),
  mcdDesc: $('#mcd-desc'),
  mobileConfirmPlay: $('#mobile-confirm-play'),
  mobileConfirmCancel: $('#mobile-confirm-cancel'),
  mobileConfirmInfo: $('#mobile-confirm-info'),
  mobileSheetBackdrop: $('#mobile-sheet-backdrop'),
  modalBackdrop: $('#modal-backdrop'),
  mobileToast: $('#mobile-toast'),
  mobileStickyBar: $('#mobile-sticky-bar'),
  duelBanner: $('#duel-challenge-banner'),
  bossControlsTitle: $('#boss-controls-title'),
  tickSmart: $('.tick-100'),

  comicOverlay: $('#comic-overlay'),
  comicDay: $('#comic-day'),
  comicTitle: $('#comic-title'),
  comicCounter: $('#comic-counter'),
  comicPanels: $('#comic-panels'),
  comicPrev: $('#comic-prev'),
  comicNext: $('#comic-next'),
  comicSkip: $('#comic-skip'),
  comicLocaleBtn: $('#comic-locale-btn'),

  reviewChoiceModal: $('#review-choice-modal'),
  reviewLocaleBtn: $('#review-locale-btn'),
  reviewChoicePortrait: $('#review-choice-portrait'),
  reviewVectorPill: $('#review-vector-pill'),
  reviewChoiceTitle: $('#review-choice-title'),
  reviewChoiceText: $('#review-choice-text'),
  reviewChoiceActions: $('#review-choice-actions'),
  reviewHelpSummary: $('#review-choice-help summary'),
  reviewHelpBody: $('#review-choice-help-body'),
  glossaryChoiceModal: $('#glossary-choice-modal'),
  glossaryLocaleBtn: $('#glossary-locale-btn'),
  glossaryChoicePortrait: $('#glossary-choice-portrait'),
  glossaryChoiceTitle: $('#glossary-choice-title'),
  glossaryChoiceText: $('#glossary-choice-text'),
  glossaryImpact: $('#glossary-impact'),
  glossaryChoiceActions: $('#glossary-choice-actions'),
  glossaryChoiceHelpBody: $('#glossary-choice-help-body'),
  wayfinderChoiceModal: $('#wayfinder-choice-modal'),
  wayfinderLocaleBtn: $('#wayfinder-locale-btn'),
  wayfinderChoicePortrait: $('#wayfinder-choice-portrait'),
  wayfinderChoiceDest: $('#wayfinder-choice-dest'),
  wayfinderChoiceTitle: $('#wayfinder-choice-title'),
  wayfinderChoiceText: $('#wayfinder-choice-text'),
  wayfinderChoiceActions: $('#wayfinder-choice-actions'),

  overtimeModal: $('#overtime-modal'),
  overtimeLocaleBtn: $('#overtime-locale-btn'),
  overtimePortrait: $('#overtime-portrait'),
  overtimeSeal: $('#overtime-seal'),
  overtimeTitle: $('#overtime-title'),
  overtimeDesc: $('#overtime-desc'),
  overtimeLockedNote: $('#overtime-locked-note'),
  overtimePreview: $('#overtime-preview'),
  overtimeTally: $('#overtime-tally'),
  overtimeFinishBtn: $('#overtime-finish-btn'),
  overtimeEnterBtn: $('#overtime-enter-btn'),

  end: $('#end'),
  endLocaleBtn: $('#end-locale-btn'),
  endBodyScroll: $('#end-body-scroll'),
  endPortrait: $('#end-portrait'),
  endSeal: $('#end-seal'),
  endTitle: $('#end-title'),
  endArchetype: $('#end-archetype'),
  endRankStamp: $('#end-rank-stamp'),
  endHeadMetrics: $('#end-head-metrics'),
  endCause: $('#end-cause'),
  endDuelVerdict: $('#end-duel-verdict'),
  endRankBreakdown: $('#end-rank-breakdown'),
  endTrophiesBox: $('#end-trophies-box'),
  endFacts: $('#end-facts'),
  endTeamFates: $('#end-team-fates'),
  bossCertBox: $('#boss-cert-box'),
  tally: $('#tally'),
  endViralBar: $('#end-viral-bar'),
  endDuelNickRow: $('#end-duel-nick-row'),
  endDuelNickInput: $('#end-duel-nick-input'),
  endSharePngBtn: $('#end-share-png-btn'),
  endDuelBtn: $('#end-duel-btn'),
  endScrollHint: $('#end-scroll-hint'),
  dailyShareBox: $('#daily-share-box'),
  dailyEndStreak: $('#daily-end-streak'),
  dailySharePreview: $('#daily-share-preview'),
  dailyShareCopyBtn: $('#daily-share-copy-btn'),
  tomorrowPlanBox: $('#tomorrow-plan-box'),
  endWorkflowBox: $('#end-workflow-box'),
  endDebrief: $('#end-debrief'),
  endBossBtn: $('#end-boss-btn'),
  endBossHardcoreBtn: $('#end-boss-hardcore-btn'),
  endDailyBtn: $('#end-daily-btn'),
  endArchiveBtn: $('#end-archive-btn'),
  endFreeRunBtn: $('#end-free-run-btn'),
  endCodexBtn: $('#end-codex-btn'),
  endSameSeedBtn: $('#end-same-seed-btn'),
  watchEpilogueBtn: $('#watch-epilogue-btn'),
  retryLevelBtn: $('#retry-level'),
  endResumeCampaignBtn: $('#end-resume-campaign'),
  restartBtn: $('#restart'),

  menu: $('#menu'),
  menuClose: $('#menu-close'),
  toggleHideBadges: $('#toggle-hide-badges'),
  toggleHideBadgesModeNote: $('#toggle-hide-badges-mode-note'),
  soundBtn: $('#sound'),
  musicBtn: $('#music'),
  muteBtn: $('#mute-btn'),
  comicMuteBtn: $('#comic-mute-btn'),
  tourMuteBtn: $('#tour-mute-btn'),
  menuMuteBanner: $('#menu-mute-banner'),
  menuUnmuteBtn: $('#menu-unmute-btn'),
  audioSlidersRow: $('#audio-sliders-row'),
  musicVolSlider: $('#music-vol'),
  musicVolVal: $('#music-vol-val'),
  sfxVolSlider: $('#sfx-vol'),
  sfxVolVal: $('#sfx-vol-val'),
  audioToast: $('#audio-toast'),
  menuLocaleBtn: $('#menu-locale-btn'),
  resumeBtn: $('#resume'),
  menuTrophiesBtn: $('#menu-trophies'),
  menuGuideBtn: $('#menu-guide'),
  trophiesModal: $('#trophies-modal'),
  trophiesLocaleBtn: $('#trophies-locale-btn'),
  trophiesClose: $('#trophies-close'),
  trophiesRewardsBar: $('#trophies-rewards-bar'),
  trophiesGrid: $('#trophies-grid'),
  menuModesBtn: $('#menu-modes'),
  menuLevelsBtn: $('#menu-levels'),
  menuCodexBtn: $('#menu-codex'),
  menuComicsBtn: $('#menu-comics'),
  resetBtn: $('#reset'),
  menuResetAllBtn: $('#menu-reset-all'),

  modesModal: $('#modes-modal'),
  modesTrophiesBtn: $('#modes-trophies-btn'),
  modesLocaleBtn: $('#modes-locale-btn'),
  modesClose: $('#modes-close'),
  modesGrid: $('#modes-grid'),

  codexModal: $('#codex-modal'),
  codexProgress: $('#codex-progress'),
  codexClose: $('#codex-close'),
  codexDoneBtn: $('#codex-done-btn'),
  codexComicsBtn: $('#codex-comics-btn'),
  codexLocaleBtn: $('#codex-locale-btn'),
  codexTabs: $('#codex-tabs'),
  codexSearch: $('#codex-search'),
  codexCount: $('#codex-count'),
  codexFormatToggle: $('#codex-format-toggle'),
  codexSymptomChips: $('#codex-symptom-chips'),
  codexScroll: $('#codex-scroll'),
  codexShowAll: $('#codex-show-all'),
  codexModeFootnote: $('#codex-mode-footnote'),
  codexGrid: $('#codex-grid'),

  comicsModal: $('#comics-modal'),
  comicsList: $('#comics-list'),
  comicsClose: $('#comics-close'),

  debriefModal: $('#debrief-modal'),
  debriefTitle: $('#debrief-title'),
  debriefBody: $('#debrief-body'),
  debriefClose: $('#debrief-close'),

  sceneModal: $('#scene-modal'),
  sceneKicker: $('#scene-kicker'),
  sceneTitle: $('#scene-title'),
  sceneBody: $('#scene-body'),
  sceneFootHint: $('#scene-foot-hint'),
  sceneOkBtn: $('#scene-ok-btn'),
  sceneCloseX: $('#scene-close-x'),
  sceneLocaleBtn: $('#scene-locale-btn'),

  confirmModal: $('#confirm-modal'),
  confirmTitle: $('#confirm-title'),
  confirmText: $('#confirm-text'),
  confirmYes: $('#confirm-yes'),
  confirmNo: $('#confirm-no'),

  levelsModal: $('#levels-modal'),
  levelsGrid: $('#levels-grid'),
  levelsClose: $('#levels-close'),
  resumeCampaignBtn: $('#resume-campaign-btn'),
  startCampaignBtn: $('#start-campaign-btn'),

  guide: $('#guide'),
  guideLocaleBtn: $('#guide-locale-btn'),
  guideHeaderClose: $('#guide-header-close'),
  guideClose: $('#guide-close'),
  guideCodexBtn: $('#guide-codex-btn'),
  guideTourBtn: $('#guide-tour-btn'),
  guideScrollHint: $('#guide-scroll-hint'),
  panelRules: $('#panel-rules'),
  guideTabQuick: $('#guide-tab-quick'),
  guideTabRef: $('#guide-tab-ref'),
  guidePanelQuick: $('#guide-panel-quick'),
  guidePanelRef: $('#guide-panel-ref'),
  guideRoutesGrid: $('#guide-routes-grid'),
  guideResHealthLi: $('#guide-res-health-li'),
  guideRefScoreSection: $('#guide-ref-score-section'),

  tourChoiceBar: $('#tour-choice-bar'),
  tourChoiceStart: $('#tour-choice-start'),
  tourChoicePlay: $('#tour-choice-play'),
  deskLocaleBtn: $('#desk-locale-btn'),

  tourOverlay: $('#tour-overlay'),
  tourLocaleBtn: $('#tour-locale-btn'),
  tourSpotlight: $('#tour-spotlight'),
  tourCard: $('#tour-card'),
  tourPortrait: $('#tour-portrait'),
  tourCounter: $('#tour-counter'),
  tourTitle: $('#tour-title'),
  tourText: $('#tour-text'),
  tourSkip: $('#tour-skip'),
  tourPrev: $('#tour-prev'),
  tourNext: $('#tour-next'),
  };
}

export function isTouchPrimaryViewport() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: none), (pointer: coarse)').matches;
}

export function stripTouchHotkeyHints(text) {
  if (typeof text !== 'string' || !text) return text;
  if (!isTouchPrimaryViewport()) return text;
  return text
    .replace(/\s*[(\uFF08](?:[PCEML?]|Esc|Space|1[–-][45])[)\uFF09]/g, '')
    .replace(/\s*\[(?:[PCEML?]|1[–-][45])\]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function hideBootLocaleError() {
  const el = document.getElementById('boot-locale-error');
  if (el) el.hidden = true;
}

export function showBootLocaleError(onRetry) {
  let el = document.getElementById('boot-locale-error');
  if (!el) {
    el = document.createElement('div');
    el.id = 'boot-locale-error';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(16,19,26,0.92);color:#fff8e8;font-family:system-ui,-apple-system,sans-serif;';
    el.innerHTML =
      '<div style="max-width:460px;width:100%;padding:24px;background:#1c2333;border:3px solid #f7c948;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,0.45);text-align:center;">'
      + '<h2 style="margin:0 0 10px;font-size:20px;line-height:1.25;">Skill Grill</h2>'
      + '<p style="margin:0 0 8px;font-size:15px;line-height:1.45;">Could not load language files. Check your connection and try again.</p>'
      + '<p style="margin:0 0 8px;font-size:14px;line-height:1.45;opacity:0.88;">无法加载语言文件，请检查网络连接后重试。</p>'
      + '<p style="margin:0 0 18px;font-size:14px;line-height:1.45;opacity:0.86;">Не удалось загрузить языковые файлы. Проверьте сеть и попробуйте снова.</p>'
      + '<button id="boot-locale-retry-btn" type="button" style="cursor:pointer;padding:10px 20px;font-size:15px;font-weight:700;background:#f7c948;color:#141821;border:2px solid #141821;border-radius:8px;">Retry · 重试 · Повторить</button>'
      + '</div>';
    document.body.appendChild(el);
  }
  el.hidden = false;
  const retryBtn = el.querySelector('#boot-locale-retry-btn');
  if (retryBtn) {
    retryBtn.disabled = false;
    retryBtn.onclick = () => {
      retryBtn.disabled = true;
      onRetry();
    };
  }
}
