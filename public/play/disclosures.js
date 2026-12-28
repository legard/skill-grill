// Progressive disclosures, JIT cues, 4-step spotlight tour, hover/pinned info popovers, toasts, and Matt poke.

import {
  CASCADE_ONLY_SKILL_IDS,
  getCodexCardArtPath,
  getPhaseBoundaryTree,
  getSkillFlavor,
  hasAutoSkillCascade,
  normalizeSkillId,
} from './codex.js';
import {
  getLocaleEntry,
} from './i18n/index.js';
import {
  soundEngine,
} from './sound.js';
import GAME_RULES, {
  PERSONAS,
  SKILLS,
  TROPHIES,
  getCompactMinK,
  getModePolicy,
  getViewModel,
  requestHint,
  resolveLearnCopyKey,
} from './rules.js';
import {
  buildUnifiedActionForecast,
  predictActionContextPreview as predictActionContextPreviewWithRules,
} from './forecast.js';
import {
  formatTokens,
  formatUnit,
} from './i18n/plural.js';
import {
  escapeHtml,
  illustratedNotes,
  isTouchPrimaryViewport,
  shelfArtwork,
  stripTouchHotkeyHints,
} from './ui-shared.js';

export const VALID_JIT_CUES = new Set([
  'first_night_shift',
  'first_clear_prompt',
  'first_auto_skill_cascade',
  'first_risk_zone',
  'first_retro',
  'act2_no_badges',
]);

export const MATT_POKE_STAMP_KEYS = [
  'matt_poke_stamp_1', 'matt_poke_stamp_2', 'matt_poke_stamp_3', 'matt_poke_stamp_4', 'matt_poke_stamp_5',
];

export const MATT_POKE_BARK_KEYS = [
  'matt_poke_bark_1', 'matt_poke_bark_2', 'matt_poke_bark_3', 'matt_poke_bark_4', 'matt_poke_bark_5',
];

export const MATT_POKE_KEYS = [
  'matt_poke_1', 'matt_poke_2', 'matt_poke_3', 'matt_poke_4', 'matt_poke_5',
  'matt_poke_6', 'matt_poke_7', 'matt_poke_8', 'matt_poke_9', 'matt_poke_10',
  'matt_poke_11', 'matt_poke_12', 'matt_poke_13', 'matt_poke_14', 'matt_poke_15',
  'matt_poke_16', 'matt_poke_17', 'matt_poke_18', 'matt_poke_19', 'matt_poke_20',
  'matt_poke_21', 'matt_poke_22', 'matt_poke_23', 'matt_poke_24', 'matt_poke_25',
  'matt_poke_26', 'matt_poke_27', 'matt_poke_28', 'matt_poke_29', 'matt_poke_30',
];

export const MATT_POKE_LOOP_START = 25;

export const TOUR_TARGETS = ['#mission-callout', '#bot-world', '#shelf-space', '#objects'];

export const DESKTOP_FLOAT_RIGHT_OF_STACK_TYPES = new Set([
  'stack-block', 'stat', 'phase-tree',
  'run-map-persona', 'run-map-files', 'run-map-guardrails',
]);

export const DESKTOP_FLOAT_NEAR_PILL_TYPES = new Set([
  'scale', 'brief', 'check-shift', 'persona', 'rank', 'caprice',
  'noisy-spec', 'clean-run', 'ask-matt', 'ask-matt-info',
  'prep', 'debt', 'dilemma', 'hand-queue',
]);

export function createDisclosuresController({ ui, appState, kernel, G, t, coord }) {

  function markCueSeen(cueId) {
    if (!VALID_JIT_CUES.has(cueId) || appState.seenCues.has(cueId)) return false;
    appState.seenCues.add(cueId);
    if (coord.canRecordPersonalProfile()) coord.saveMeta({ seenCues: [...appState.seenCues] });
    return true;
  }

  function triggerJitCue(cueId) {
    if (!markCueSeen(cueId)) return;
    if (!appState.activeJitCues.includes(cueId)) appState.activeJitCues.push(cueId);
  }

  function evaluateJitCues(view, { prevShift = null, prevRetro = false } = {}) {
    if (!view || view.status !== 'playing') return;
    if ((view.boss && view.boss.active) || (view.run && view.run.active && view.run.phase !== 'stage')) return;
    const { mission, shift, resources, feedback, campaign, run, daily } = view;
    const isWeeklyCampaign = !(run && run.active) && !(daily && daily.active);

    if (prevShift === 'day' && shift && shift.id === 'night' && !(mission && mission.retroWindow)) {
      const useClearPrompt = Boolean(isWeeklyCampaign && resources && resources.contextK > 0);
      if (useClearPrompt) {
        triggerJitCue('first_clear_prompt');
      } else {
        triggerJitCue('first_night_shift');
      }
    }
    if (hasAutoSkillCascade(feedback)) {
      triggerJitCue('first_auto_skill_cascade');
    }
    if (resources && resources.zone && resources.zone.id === 'risk' && !(mission && mission.retroWindow)) {
      triggerJitCue('first_risk_zone');
    }
    if (mission && mission.retroWindow && !prevRetro) {
      triggerJitCue('first_retro');
    }
    if (
      isWeeklyCampaign
      && campaign
      && campaign.act === 2
      && !campaign.showSymptomBadges
      && !campaign.hideBadgesFromAct1
      && !(mission && mission.retroWindow)
    ) {
      triggerJitCue('act2_no_badges');
    }
  }

  function syncJitCuesOnView(view, { reset = false } = {}) {
    appState.activeJitCues = [];
    if (reset) {
      appState.lastObservedShift = null;
      appState.lastObservedRetro = false;
    }
    if (!view) return;
    evaluateJitCues(view, {
      prevShift: reset ? null : appState.lastObservedShift,
      prevRetro: reset ? false : appState.lastObservedRetro,
    });
    appState.lastObservedShift = view.shift ? view.shift.id : null;
    appState.lastObservedRetro = Boolean(view.mission && view.mission.retroWindow);
  }

  function restoreTourMobileShelf({ sync = false } = {}) {
    if (appState.tourSavedMobileShelfOpen === null) return false;
    const prev = appState.tourSavedMobileShelfOpen;
    appState.tourSavedMobileShelfOpen = null;
    if (appState.mobileShelfExpanded !== prev) {
      appState.mobileShelfExpanded = prev;
      if (sync && kernel.S) coord.syncDOM();
      return true;
    }
    return false;
  }

  function syncTourMobileShelfForStep(step) {
    const isMob = window.innerWidth <= 780;
    if (step && step.target === '#shelf-space' && isMob) {
      if (!appState.mobileShelfExpanded) {
        if (appState.tourSavedMobileShelfOpen === null) {
          appState.tourSavedMobileShelfOpen = false;
        }
        appState.mobileShelfExpanded = true;
        if (kernel.S) coord.syncDOM();
      }
    } else {
      restoreTourMobileShelf({ sync: true });
    }
  }

  function hasSeenTour() {
    try {
      return localStorage.getItem(coord.TOUR_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  function markTourSeen() {
    if (appState.staleSession || coord.isResetGenerationStale() || !coord.canRecordPersonalProfile()) return;
    try {
      localStorage.setItem(coord.TOUR_SEEN_KEY, '1');
    } catch { /* ignore */ }
  }

  function getMattPokeStage(idx) {
    if (idx < 5) return 0;
    if (idx < 12) return 1;
    if (idx < 20) return 2;
    if (idx < 25) return 3;
    return 4;
  }

  function renderMattPokeIntoNews(idx) {
    const safeIdx = Math.max(0, Math.min(MATT_POKE_KEYS.length - 1, idx));
    const stageIdx = getMattPokeStage(safeIdx);
    ui.news.classList.remove('is-stage-summary');
    ui.news.removeAttribute('data-ga-confirmed');
    ui.news.dataset.tone = 'tradeoff';
    ui.news.dataset.rolledBack = 'false';
    coord.renderPortraitInto(ui.newsPortrait, 'matt', 'skeptic');
    ui.newsStamp.textContent = t(MATT_POKE_STAMP_KEYS[stageIdx]);
    ui.newsBark.textContent = t(MATT_POKE_BARK_KEYS[stageIdx]);
    ui.newsConsequence.textContent = t(MATT_POKE_KEYS[safeIdx]);
    renderCascadeChips(ui.newsCascade, []);
  }

  function handleMattPortraitPoke(container) {
    if (!container || appState.activeModal || appState.activeComic || appState.activeTour || G.status() !== 'playing') return;
    if (kernel.S && kernel.S.boss && kernel.S.boss.active) return;
    const key = container.dataset.portraitKey || '';
    if (!key.startsWith('matt:')) return;
    appState.mattPokeCount += 1;
    const total = MATT_POKE_KEYS.length;
    const loopLen = total - MATT_POKE_LOOP_START;
    appState.activeMattPokeIndex = appState.mattPokeCount <= total
      ? appState.mattPokeCount - 1
      : MATT_POKE_LOOP_START + ((appState.mattPokeCount - 1 - MATT_POKE_LOOP_START) % loopLen);
    appState.hintData = null;
    soundEngine.playClick();
    renderMattPokeIntoNews(appState.activeMattPokeIndex);
    if (!appState.fastMode && !appState.reducedMotion.matches) {
      container.classList.remove('is-poked');
      void container.offsetWidth;
      container.classList.add('is-poked');
      container.addEventListener('animationend', () => container.classList.remove('is-poked'), { once: true });
    }
  }

  function shouldAutoStartSpotlightTour() {
    // ADR 0010: Play-first onboarding — 4-step Spotlight Tour never auto-starts silently after strip_act1_open;
    // instead, a non-blocking tour choice prompt is offered after closing the opening comic, and the tour
    // remains available on demand from Rules (#guide-tour-btn) in all modes.
    return false;
  }

  function shouldOfferTourChoice(stripId, wasRewatch, fromGallery, view) {
    if (stripId !== 'strip_act1_open' || wasRewatch || fromGallery) return false;
    if (appState.fastMode || appState.activeTour || appState.activeModal) return false;
    if (hasSeenTour()) return false;
    return canRunBoardTour(view);
  }

  function showTourChoiceBar() {
    if (!ui.tourChoiceBar) return;
    ui.tourChoiceBar.hidden = false;
  }

  function hideTourChoiceBar() {
    if (!ui.tourChoiceBar) return;
    ui.tourChoiceBar.hidden = true;
  }

  function canRunBoardTour(view) {
    if (!view || view.status !== 'playing') return false;
    if (view.boss && view.boss.active) return false;
    if (view.run && view.run.active && view.run.phase !== 'stage') return false;
    if (!ui.board || !ui.objects || ui.board.hidden || ui.objects.hidden) return false;
    return true;
  }

  function getTourSteps(view) {
    const useRoguelite = Boolean(view && view.policy && !view.policy.focusedTable);
    const key = useRoguelite ? 'tourStepsRoguelite' : 'tourStepsV2';
    const localized = getLocaleEntry(appState.currentLocale, key);
    if (Array.isArray(localized) && localized.length > 0) {
      return localized.map((step, idx) => ({ ...step, target: step.target || TOUR_TARGETS[idx] || '#objects' }));
    }
    const fallback = appState.dict[key] || appState.dict.tourStepsV2;
    return Array.isArray(fallback)
      ? fallback.map((step, idx) => ({ ...step, target: step.target || TOUR_TARGETS[idx] || '#objects' }))
      : [];
  }

  function resolveTourStepTarget(step) {
    if (!step || !step.target) return null;
    if (step.target === '#bot-world' && window.innerWidth <= 780) {
      return '#stack-space';
    }
    return step.target;
  }

  function resolveTourStepText(step) {
    if (!step) return '';
    if ((window.innerWidth <= 780 || isTouchPrimaryViewport()) && typeof step.mobileText === 'string' && step.mobileText) {
      return stripTouchHotkeyHints(step.mobileText);
    }
    return stripTouchHotkeyHints(step.text || '');
  }

  function startSpotlightTour() {
    hideTourChoiceBar();
    const view = kernel.S ? getViewModel(kernel.S, appState.currentLocale) : null;
    if (!canRunBoardTour(view)) return;
    const steps = getTourSteps(view).filter((step) => {
      const sel = resolveTourStepTarget(step);
      const el = sel ? document.querySelector(sel) : null;
      if (!el || el.hidden) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    if (!steps.length) return;
    hideCardInfo();
    appState.activeModal = null;
    appState.activeTour = { steps, currentIdx: 0 };
    coord.syncDOM();
    renderTourStep();
    ui.tourNext.focus();
  }

  function closeSpotlightTour() {
    if (!appState.activeTour) return;
    markTourSeen();
    appState.activeTour = null;
    restoreTourMobileShelf();
    ui.tourOverlay.hidden = true;
    coord.syncAudioMood();
    coord.syncDOM();
    if (window.innerWidth <= 780 && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function advanceTourStep(delta = 1) {
    if (!appState.activeTour) return;
    const next = appState.activeTour.currentIdx + delta;
    if (next < 0) return;
    if (next >= appState.activeTour.steps.length) {
      closeSpotlightTour();
      return;
    }
    appState.activeTour.currentIdx = next;
    soundEngine.playClick();
    renderTourStep();
  }

  function positionTourElements() {
    if (!appState.activeTour) return;
    const view = kernel.S ? getViewModel(kernel.S, appState.currentLocale) : null;
    if (!canRunBoardTour(view)) {
      closeSpotlightTour();
      return;
    }
    const step = appState.activeTour.steps[appState.activeTour.currentIdx];
    const targetSel = resolveTourStepTarget(step);
    const target = targetSel ? document.querySelector(targetSel) : null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 6;
    const margin = 8;

    let r = null;
    if (target && !target.hidden) {
      const rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        r = rect;
      }
    }
    if (!r) {
      closeSpotlightTour();
      return;
    }

    const spotTop = Math.max(4, Math.min(vh - 40, r.top - pad));
    const spotLeft = Math.max(4, Math.min(vw - 40, r.left - pad));
    const spotRight = Math.min(vw - 4, r.right + pad);
    const spotBottom = Math.min(vh - 4, r.bottom + pad);
    const spotW = Math.max(36, spotRight - spotLeft);
    const spotH = Math.max(36, spotBottom - spotTop);

    ui.tourSpotlight.style.top = `${Math.round(spotTop)}px`;
    ui.tourSpotlight.style.left = `${Math.round(spotLeft)}px`;
    ui.tourSpotlight.style.width = `${Math.round(spotW)}px`;
    ui.tourSpotlight.style.height = `${Math.round(spotH)}px`;

    // ADR 0005 / ADR 0009 / #35: Evaluate all 4 sides around #tour-spotlight and pick a
    // zero-overlap placement (constraining maxWidth to the largest available free side if needed).
    const gap = 14;
    const isMobileStackTarget = Boolean(targetSel === '#stack-space' && vw <= 780);
    ui.tourCard.style.maxWidth = '';

    const measureCard = (maxW) => {
      ui.tourCard.style.maxWidth = maxW ? `${Math.floor(maxW)}px` : '';
      return {
        w: Math.min(ui.tourCard.offsetWidth || Math.min(410, vw - margin * 2), vw - margin * 2),
        h: Math.min(ui.tourCard.offsetHeight || 195, vh - margin * 2),
      };
    };

    const availRight = Math.floor(vw - (spotRight + 14) - margin);
    const availLeft = Math.floor((spotLeft - gap) - margin);
    const availBelow = Math.floor(vh - (spotBottom + gap) - margin);
    const availAbove = Math.floor((spotTop - gap) - margin);

    const baseSize = measureCard(isMobileStackTarget && availRight >= 200 ? availRight : 0);
    const cardW = baseSize.w;
    const cardH = baseSize.h;
    const isTallLeftTarget = (targetSel === '#bot-world' || targetSel === '#stack-space')
      || (spotLeft < vw * 0.35 && spotH > vh * 0.35);

    const clampX = (x, w) => Math.max(margin, Math.min(vw - w - margin, x));
    const clampY = (y, h) => Math.max(margin, Math.min(vh - h - margin, y));
    const overlapsSpot = (left, top, w, h) => {
      const ox = Math.min(left + w, spotRight) - Math.max(left, spotLeft);
      const oy = Math.min(top + h, spotBottom) - Math.max(top, spotTop);
      return ox > 0 && oy > 0;
    };

    const candidates = [];
    const pushRight = (w, h) => {
      if (availRight >= w) {
        candidates.push({
          left: clampX(spotRight + 14, w),
          top: clampY(isMobileStackTarget ? spotTop : (spotTop + spotH / 2 - h / 2), h),
          w,
          h,
        });
      }
    };
    const pushLeft = (w, h) => {
      if (availLeft >= w) {
        candidates.push({
          left: clampX(spotLeft - gap - w, w),
          top: clampY(spotTop + spotH / 2 - h / 2, h),
          w,
          h,
        });
      }
    };
    const pushBelow = (w, h) => {
      if (availBelow >= h) {
        candidates.push({
          left: clampX(spotLeft + spotW / 2 - w / 2, w),
          top: spotBottom + gap,
          w,
          h,
        });
      }
    };
    const pushAbove = (w, h) => {
      if (availAbove >= h) {
        candidates.push({
          left: clampX(spotLeft + spotW / 2 - w / 2, w),
          top: spotTop - gap - h,
          w,
          h,
        });
      }
    };

    if (isTallLeftTarget) {
      pushRight(cardW, cardH);
      pushBelow(cardW, cardH);
      pushAbove(cardW, cardH);
      pushLeft(cardW, cardH);
    } else {
      pushBelow(cardW, cardH);
      pushAbove(cardW, cardH);
      pushLeft(cardW, cardH);
      pushRight(cardW, cardH);
    }

    let chosen = candidates.find((c) => !overlapsSpot(c.left, c.top, c.w, c.h));

    // If default width didn't fit cleanly on left/right, try narrowing card to fit the wider side
    if (!chosen) {
      const sideTries = [
        { side: 'left', avail: availLeft },
        { side: 'right', avail: availRight },
      ].sort((a, b) => b.avail - a.avail);
      for (const s of sideTries) {
        if (s.avail < 210) continue;
        const shrunk = measureCard(s.avail);
        if (shrunk.w <= s.avail && shrunk.h <= vh - margin * 2) {
          const left = s.side === 'right' ? clampX(spotRight + gap, shrunk.w) : clampX(spotLeft - gap - shrunk.w, shrunk.w);
          const top = clampY(spotTop + spotH / 2 - shrunk.h / 2, shrunk.h);
          if (!overlapsSpot(left, top, shrunk.w, shrunk.h)) {
            chosen = { left, top, w: shrunk.w, h: shrunk.h };
            break;
          }
        }
      }
    }

    // Final fallback: pick whichever vertical side has more space (never cover small targets unnecessarily)
    if (!chosen) {
      const fallbackSize = measureCard(0);
      const left = clampX(spotLeft + spotW / 2 - fallbackSize.w / 2, fallbackSize.w);
      const top = availAbove >= availBelow
        ? clampY(margin, fallbackSize.h)
        : clampY(vh - fallbackSize.h - margin, fallbackSize.h);
      chosen = { left, top, w: fallbackSize.w, h: fallbackSize.h };
    }

    ui.tourCard.style.left = `${Math.round(chosen.left)}px`;
    ui.tourCard.style.top = `${Math.round(chosen.top)}px`;
  }

  function renderTourStep() {
    if (!appState.activeTour) {
      ui.tourOverlay.hidden = true;
      return;
    }
    const step = appState.activeTour.steps[appState.activeTour.currentIdx];
    const total = appState.activeTour.steps.length;
    const cur = appState.activeTour.currentIdx;

    syncTourMobileShelfForStep(step);

    ui.tourOverlay.hidden = false;
    coord.renderPortraitInto(ui.tourPortrait, 'matt', 'explain');
    ui.tourCounter.textContent = t('tourStepOf', { n: cur + 1, total });
    ui.tourTitle.textContent = step.title;
    ui.tourText.textContent = resolveTourStepText(step);
    ui.tourPrev.disabled = cur <= 0;
    ui.tourNext.textContent = cur >= total - 1 ? t('tourDone') : t('tourNext');

    const targetSel = resolveTourStepTarget(step);
    const target = targetSel ? document.querySelector(targetSel) : null;
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    positionTourElements();
    coord.syncAudioMood();
    coord.syncDialogFocusAndInert();
    coord.syncArtStageSnapshot();
    coord.resetIdle();
  }

  function armSuppressHover() {
    appState.suppressHoverUntilMove = true;
    appState.suppressHoverOriginX = appState.lastPointerX;
    appState.suppressHoverOriginY = appState.lastPointerY;
  }

  function maybeReleaseSuppressHover(e) {
    if (!appState.suppressHoverUntilMove || !e || typeof e.clientX !== 'number') return;
    if (appState.suppressHoverOriginX === null) {
      appState.suppressHoverOriginX = e.clientX;
      appState.suppressHoverOriginY = e.clientY;
      return;
    }
    if (Math.hypot(e.clientX - appState.suppressHoverOriginX, e.clientY - appState.suppressHoverOriginY) > 5) {
      appState.suppressHoverUntilMove = false;
      appState.suppressHoverOriginX = null;
      appState.suppressHoverOriginY = null;
    }
  }

  const CASCADE_MODEL_INVOKED_IDS = CASCADE_ONLY_SKILL_IDS;

  function createInfoTriggerButton(actId, cmd, extraClass = '') {
    const infoBtn = document.createElement('button');
    infoBtn.type = 'button';
    infoBtn.className = extraClass
      ? `c-info-trigger info-disclosure-btn ${extraClass}`
      : 'c-info-trigger info-disclosure-btn';
    infoBtn.textContent = 'ⓘ';
    infoBtn.title = t('cardInfoBtnTitle');
    infoBtn.setAttribute('aria-label', t('cardInfoBtnAria', { cmd }));
    infoBtn.setAttribute('aria-expanded', 'false');
    infoBtn.setAttribute('aria-controls', 'card-info');
    infoBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    infoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (appState.infoPinned && appState.infoOwner === infoBtn && !ui.cardInfo.hidden) {
        hideCardInfo();
      } else {
        showCardInfo(actId, infoBtn, { pin: true });
      }
    });
    return infoBtn;
  }

  function renderCascadeChips(container, cascadeIds) {
    if (!container) return;
    const list = Array.isArray(cascadeIds) ? cascadeIds : [];
    if (!list.length) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    container.hidden = false;
    container.innerHTML = '';
    if (list.length > 1 && kernel.S?.ok && !kernel.S.rolledBack) {
      const tag = document.createElement('span');
      tag.className = 'chain-count';
      tag.dataset.short = '×' + list.length;
      tag.textContent = t('chainCount', { n: list.length });
      container.appendChild(tag);
    }
    for (const c of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cascade-chip cascade-chip-btn';
      btn.dataset.cascadeId = c;
      btn.textContent = `▸ /${c}`;
      btn.title = t('cascadeChipAria', { cmd: `/${c}` });
      btn.setAttribute('aria-label', t('cascadeChipAria', { cmd: `/${c}` }));
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (appState.infoPinned && appState.infoOwner === btn && !ui.cardInfo.hidden) {
          hideCardInfo();
        } else {
          soundEngine.playClick();
          showCardInfo(c, btn, { pin: true });
        }
      });
      container.appendChild(btn);
    }
  }

  function isInfoToggleTrigger(el) {
    return Boolean(el && el.classList && (
      el.classList.contains('c-info-trigger')
      || el.classList.contains('cascade-chip-btn')
      || el.classList.contains('info-disclosure-btn')
    ));
  }

  function isDesktopAnchoredInspector() {
    return Boolean(
      window.innerWidth > 780
      && ui.inspectorAnchor
      && ui.board && !ui.board.hidden
      && ui.objects && !ui.objects.hidden
      && !appState.activeModal
    );
  }

  function predictActionContextPreview(S, actId) {
    return predictActionContextPreviewWithRules(GAME_RULES, S, actId, appState.currentLocale);
  }

  function formatBudgetForecast(f, {includeBalance=true} = {}) {
    const parts = includeBalance ? [t('workAfter', {left: formatUnit(appState.currentLocale, 'hour', f.hoursAfter)})] : [];
    if (includeBalance && f.conditionalRework) {
      parts.push(t('couponIfMismatch',{left:formatUnit(appState.currentLocale,'hour',f.hoursAfter-f.conditionalRework)}));
    } else if (f.rework) parts.push(t('workRework', {left: formatUnit(appState.currentLocale, 'hour', f.hoursAfterRework)}));
    if (Array.isArray(f.requirements) && f.requirements.length) {
      const reqCmds = f.requirements.map((id) => SKILLS[id]?.shortCmd).filter(Boolean);
      if (reqCmds.length) parts.push(t('workNeed', { cmd: reqCmds.join(' + ') }));
    }
    return parts.join(' · ');
  }

  function renderClearSummary(container, title, detail, summary) {
    container.classList.toggle('has-clear-summary', Boolean(summary));
    if (!summary) return;
    const { curK, nextK, price, left, unsaved, files, note, next } = summary;
    title.innerHTML = `<span class="clear-metrics">
      <span>${escapeHtml(t('clearStackAfter'))}<b>${curK}k → ${nextK}k</b></span>
      <span><b>${escapeHtml(price)}</b>${escapeHtml(left)}</span>
    </span>`;
    const rows = [];
    if (unsaved.length) {
      rows.push(`<span class="clear-loss"><b>${escapeHtml(t('clearGone'))}</b>
        <span>${unsaved.map(block => escapeHtml(block.label)).join(' · ')}</span></span>`);
    }
    const saved = files.map(file => `<code>${escapeHtml(file)}</code>`).join(' ');
    rows.push(`<span class="clear-kept"><b>${escapeHtml(t(files.length ? 'clearKept' : 'forecastClearRepoEmpty'))}</b>
      ${saved ? `<span>${saved}</span>` : ''}</span>`);
    if (note) rows.push(`<span class="clear-next">${escapeHtml(note)}${next ? ` <code>${escapeHtml(next)}</code>` : ''}</span>`);
    detail.innerHTML = rows.join('');
  }

  function buildActionForecast(actId, target) {
    const unified = buildUnifiedActionForecast(GAME_RULES, kernel.S, actId, {
      locale: appState.currentLocale,
      target,
      sessionChange: coord.sessionChange,
    });
    return unified ? unified.tooltip : null;
  }

  function getDesktopStackRightEdge() {
    let right = 0;
    for (const el of [ui.stackSpace, ui.botWorld]) {
      if (!el || el.hidden) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.right > right) right = rect.right;
    }
    return right;
  }

  function positionCardInfo(anchor, anchorMeta = appState.infoAnchorMeta) {
    ui.cardInfo.classList.remove('is-above-card');
    const metaType = anchorMeta && anchorMeta.type;
    const floatRightOfStack = Boolean(metaType && DESKTOP_FLOAT_RIGHT_OF_STACK_TYPES.has(metaType));
    const floatNearPill = Boolean(metaType && DESKTOP_FLOAT_NEAR_PILL_TYPES.has(metaType));
    const isRunMapDesktop = Boolean(window.innerWidth > 780 && ui.runMapPanel && !ui.runMapPanel.hidden && !appState.activeModal);
    const useDesktopFloat = (isDesktopAnchoredInspector() || isRunMapDesktop) && (floatRightOfStack || floatNearPill);
    ui.cardInfo.classList.toggle('is-stack-popover', metaType === 'stack-block');

    if (isDesktopAnchoredInspector() && !useDesktopFloat) {
      ui.cardInfo.classList.add('is-anchored');
      ui.cardInfo.classList.remove('is-floating');
      ui.cardInfo.style.left = '';
      ui.cardInfo.style.top = '';
      ui.cardInfo.style.maxWidth = '';
      ui.cardInfo.style.maxHeight = '';
      if (!appState.infoPinned && ui.objects.contains(anchor) && window.innerHeight > 460) {
        // Keep the hovered card, More button, and any open #more-drawer cards clear of #card-info.
        // Never lift #card-info above #more-drawer (that would obscure main #hand-cards and #more-toggle-btn);
        // keep #more-drawer previews cleanly docked inside #inspector-anchor below the drawer.
        const drawerOpen = Boolean(appState.moreDrawerOpen && ui.moreDrawer && !ui.moreDrawer.hidden);
        const insideDrawer = Boolean(drawerOpen && (ui.moreDrawer.contains(anchor) || (ui.moreToggleBtn && ui.moreToggleBtn.contains(anchor))));
        if (!insideDrawer && !drawerOpen) {
          const card = anchor.getBoundingClientRect();
          const panel = ui.cardInfo.getBoundingClientRect();
          const mastEl = document.getElementById('mast');
          const mastBottom = mastEl ? mastEl.getBoundingClientRect().bottom : 0;
          if (panel.top < card.bottom && card.top - mastBottom > panel.height + 12) {
            ui.cardInfo.classList.add('is-above-card');
            const bottom = ui.inspectorAnchor.getBoundingClientRect().bottom;
            const maxOffset = Math.max(0, bottom - (mastBottom + panel.height + 8));
            const rawOffset = bottom - card.top + 8;
            ui.cardInfo.style.setProperty('--preview-offset', `${Math.round(Math.min(rawOffset, maxOffset))}px`);
          }
        }
      }
      return;
    }
    ui.cardInfo.classList.remove('is-anchored');
    ui.cardInfo.classList.add('is-floating');
    const r = anchor.getBoundingClientRect();
    if (useDesktopFloat) {
      const stackRight = getDesktopStackRightEdge();
      const minLeft = stackRight > 0 ? Math.ceil(stackRight) + 10 : (floatRightOfStack ? Math.ceil(r.right) + 10 : 8);
      const availW = Math.max(220, window.innerWidth - minLeft - 10);
      const maxW = metaType === 'phase-tree' ? Math.min(460, availW) : Math.min(392, availW);
      ui.cardInfo.style.maxWidth = `${Math.round(maxW)}px`;
      ui.cardInfo.style.left = `${minLeft}px`;
      const realW = ui.cardInfo.offsetWidth;
      const realH = ui.cardInfo.offsetHeight || 100;
      let left;
      let top;
      if (floatRightOfStack) {
        left = minLeft;
        top = Math.max(8, Math.min(window.innerHeight - realH - 10, r.top - 8));
      } else {
        const missionEl = ui.missionCallout || document.getElementById('mission-callout');
        const missionRect = missionEl && missionEl.contains(anchor) ? missionEl.getBoundingClientRect() : null;
        const preferMaxRight = missionRect && (missionRect.right - minLeft >= realW)
          ? missionRect.right
          : window.innerWidth - 10;
        left = Math.max(minLeft, Math.min(preferMaxRight - realW, r.left));
        const below = r.bottom + 8;
        const above = r.top - realH - 8;
        top = below + realH <= window.innerHeight - 10
          ? Math.max(8, below)
          : Math.max(8, Math.min(window.innerHeight - realH - 10, above >= 8 ? above : below));
      }
      ui.cardInfo.style.left = `${Math.round(left)}px`;
      ui.cardInfo.style.top = `${Math.round(top)}px`;
      return;
    }
    ui.cardInfo.style.maxWidth = '';
    ui.cardInfo.style.maxHeight = '';
    const dock = ui.mobileConfirmDock;
    const bottom = dock && !dock.hidden ? dock.getBoundingClientRect().top : window.innerHeight;
    if (dock && !dock.hidden && bottom > 120) {
      ui.cardInfo.style.maxHeight = `${Math.max(120, Math.floor(bottom - 16))}px`;
    }
    // Measure at the full available width before centering a wrapped tooltip.
    ui.cardInfo.style.left = '8px';
    const realW = ui.cardInfo.offsetWidth;
    const realH = ui.cardInfo.offsetHeight || 100;
    let left = r.left + r.width / 2 - realW / 2;
    left = Math.max(8, Math.min(window.innerWidth - realW - 8, left));
    const above = r.top - realH - 10;
    const localeBottom = ui.localeBtn ? ui.localeBtn.getBoundingClientRect().bottom : 0;
    const mastEl = document.getElementById('mast');
    const headerBottom = localeBottom > 0 ? localeBottom : (mastEl ? mastEl.getBoundingClientRect().bottom : 0);
    const minTop = Math.max(8, Math.min(headerBottom + 6, bottom - realH - 8));
    const top = Math.max(minTop, Math.min(bottom - realH - 8, above >= minTop ? above : r.bottom + 10));
    ui.cardInfo.style.left = `${Math.round(left)}px`;
    ui.cardInfo.style.top = `${Math.round(top)}px`;
  }

  function openCardInfoPopover(html, anchor, { pin = false, actId = null, anchorMeta = null, filePreview = false } = {}) {
    if (!anchor || !ui.cardInfo) return;
    ui.cardInfo.innerHTML = html;
    ui.cardInfo.classList.toggle('is-file-preview', Boolean(filePreview));

    if (appState.infoOwner && appState.infoOwner !== anchor && appState.infoOwner.getAttribute('aria-describedby') === 'card-info') {
      appState.infoOwner.removeAttribute('aria-describedby');
    }
    if (isInfoToggleTrigger(appState.infoOwner)) {
      appState.infoOwner.setAttribute('aria-expanded', 'false');
    }
    ui.cardInfo.hidden = false;
    appState.infoOwner = anchor;
    appState.infoActId = actId;
    appState.infoAnchorMeta = anchorMeta;
    appState.infoPinned = Boolean(pin);
    ui.cardInfo.classList.toggle('is-pinned', Boolean(appState.infoPinned));
    if (appState.infoPinned) {
      ui.cardInfo.setAttribute('role', 'region');
      const headingText = ui.cardInfo.querySelector('.ci-cmd, .ci-title, .ci-head')?.textContent?.trim() || t('cardInfoDetailsAria') || 'Details';
      ui.cardInfo.setAttribute('aria-label', headingText);
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ci-close-btn';
      closeBtn.textContent = '×';
      closeBtn.setAttribute('aria-label', t('closeBtn'));
      closeBtn.title = t('closeBtn');
      closeBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        soundEngine.playClick();
        hideCardInfo({ restoreFocus: true });
      });
      const head = ui.cardInfo.querySelector('.ci-head');
      if (head) head.appendChild(closeBtn);
      else ui.cardInfo.prepend(closeBtn);
      closeBtn.focus({ preventScroll: true });
    } else {
      ui.cardInfo.setAttribute('role', 'tooltip');
      ui.cardInfo.removeAttribute('aria-label');
    }
    anchor.setAttribute('aria-describedby', 'card-info');
    if (isInfoToggleTrigger(anchor)) {
      anchor.setAttribute('aria-expanded', String(appState.infoPinned));
    }
    positionCardInfo(anchor);
  }

  function getRetroChipRarityBadge(rarity) {
    if (rarity === 'cursed') return t('synergyCursedBadge');
    if (rarity === 'rare') return t('synergyRareBadge');
    return '';
  }

  function buildShelfChipDisclosurePayload(syn) {
    const rows = [{ text: syn.effect }];
    if (syn.ot6Shifted && syn.ot6EffectNote) {
      rows.push({ label: t('discOt6ShiftLabel'), text: syn.ot6EffectNote });
    }
    return {
      title: `★ ${syn.name}`,
      badge: getRetroChipRarityBadge(syn.rarity),
      rows,
    };
  }

  function buildShelfTrackDisclosurePayload(stp) {
    if (stp && stp.status && !stp.code) {
      const meta = coord.getGoalStatusMeta(stp);
      return {
        title: `${meta.glyph} ${stp.label}`,
        badge: meta.label,
        rows: [{ text: stp.detail || meta.label }],
      };
    }
    return {
      title: `${stp.done ? '✓' : '○'} ${stp.code}`,
      rows: [{ text: stp.label }],
    };
  }

  function buildShelfItemDisclosurePayload(item) {
    return {
      title: item.code,
      fileArt: shelfArtwork(item),
      badge: item.label || '',
      rows: item.role ? [{ text: item.role }] : [],
      snippet: item.preview || '',
    };
  }

  function buildDenisHackDisclosurePayload(hack) {
    if (!hack) return null;
    const rows = [
      { label: t('cardInfoWhen'), text: hack.bombDesc || t('learn_denis_hack_when') },
    ];
    if (hack.isFinalStage && hack.finalStageEffect !== 'none') {
      const riskPct = Number(hack.finalStageRiskPct || 25);
      const finalDescText = hack.finalStageEffect === 'noise'
        ? t('denisHackFinalStageDesc_noise')
        : (hack.finalStageEffect === 'jargon'
          ? t('denisHackFinalStageDesc_jargon')
          : (riskPct === 25 ? t('denisHackFinalStageDesc') : t('denisHackFinalStageDesc_pct', { pct: riskPct })));
      rows.push({ label: t('denisHackFinalStageLabel'), text: finalDescText });
    }
    if (hack.canRehabilitate) {
      rows.push({ label: t('denisHackRehabLabel'), text: t('denisHackRehabDesc') });
    }
    rows.push({ label: t('cardInfoNot'), text: t('learn_denis_hack_not') });
    return {
      title: t('denisHackPrefix', { cmd: hack.cmd }),
      badge: hack.costText || '',
      rows,
    };
  }

  function buildNoisySpecDisclosurePayload(view) {
    if (!view || !view.mission || !view.mission.noisySpec) return null;
    return {
      title: t('discNoisySpecTitle'),
      rows: [
        { text: t('discNoisySpecRow1') },
        { text: t('discNoisySpecRow2') },
      ],
    };
  }

  function buildRankDisclosurePayload(view) {
    const r = view && view.rank;
    if (!r || !r.breakdown || !r.sChecks) return null;
    const { breakdown: bd, sChecks: sc } = r;
    const mark = (ok) => (ok ? '✓' : '✗');
    if (view && view.boss && view.boss.active) {
      const rows = [
        { text: t('discRankLead') },
        {
          label: t('discRankFormulaLabel'),
          text: t('discRankBossFormulaText', {
            round: bd.round || view.boss.round || 1,
            hp: bd.repoHealth,
            maxCombo: bd.maxCombo || view.boss.maxCombo || 0,
            total: Math.round(r.score),
          }),
        },
        { label: t('discRankSHeader'), text: `${mark(sc.noTornado)} ${t('discRankBossCheckNoVibecode')}` },
        { text: `${mark(sc.healthOk)} ${t('discRankBossCheckHealth', { hp: bd.repoHealth })}` },
        { text: `${mark(sc.badMovesOk)} ${t('discRankBossCheckBad', { n: bd.badMoves })}` },
        { text: `${mark(sc.scoreOk)} ${t('discRankBossCheckRound', { round: bd.round || view.boss.round || 1 })}` },
        { text: `${mark(sc.noStageDirectHint)} ${t('discRankBossCheckHint')}` },
      ];
      if (view.run && view.run.active && (bd.denisHacks || 0) > 0) {
      rows.push({ label: t('denisHackRehabLabel'), text: t('denisHackRehabDesc') });
    }
    if (r.cappedByHint) {
        rows.push({ label: t('discRankCappedLabel'), text: t('discRankBossCappedText') });
      }
      return {
        title: t('core_rank_pill', { rank: r.rank, score: Math.round(r.score) }),
        badge: r.label || '',
        rows,
      };
    }
    const sThreshold = bd.sThreshold ?? 1960;
    const badLimit = bd.badLimit ?? 1;
    const rows = [
      { text: t('discRankLead') },
      {
        label: t('discRankFormulaLabel'),
        text: t('discRankFormulaText', {
          base: bd.baseScore,
          hp: bd.repoHealth,
          hpPts: bd.healthBonus,
          total: Math.round(r.score),
        }),
      },
      { label: t('discRankSHeader'), text: `${mark(sc.noTornado)} ${t('discRankCheckTornado', { n: bd.tornadoes })}` },
      { text: `${mark(sc.healthOk)} ${t('discRankCheckHealth', { hp: bd.repoHealth })}` },
      { text: `${mark(sc.badMovesOk)} ${t('discRankCheckBad', { n: bd.badMoves, max: badLimit })}` },
      { text: `${mark(sc.scoreOk)} ${t('discRankCheckScore', { score: Math.round(r.score), target: sThreshold })}` },
      { text: `${mark(sc.noDenisHacks !== false)} ${t('discRankCheckDenisHack', { n: bd.denisHacks || 0 })}` },
      { text: `${mark(sc.noStageDirectHint)} ${t('discRankCheckHint')}` },
    ];
    if (view.run && view.run.active && (bd.denisHacks || 0) > 0) {
      rows.push({ label: t('denisHackRehabLabel'), text: t('denisHackRehabDesc') });
    }
    if (r.cappedByHint) {
      rows.push({ label: t('discRankCappedLabel'), text: t('discRankCappedText') });
    }
    return {
      title: t('core_rank_pill', { rank: r.rank, score: Math.round(r.score) }),
      badge: r.label || '',
      rows,
    };
  }

  function buildPrepDisclosurePayload(view) {
    const goals = view && view.mission && !view.mission.retroWindow ? view.mission.stageGoals : null;
    if (goals && Array.isArray(goals.steps) && goals.steps.length) {
      return {
        title: goals.ariaLabel || t('stageGoalsAria'),
        badge: `${goals.done}/${goals.total}`,
        rows: goals.steps.map((stp) => {
          const meta = coord.getGoalStatusMeta(stp);
          return {
            label: `${meta.glyph} ${stp.label}`,
            text: stp.detail || meta.label,
          };
        }),
      };
    }
    const prep = view && view.mission && view.mission.prepProgress;
    if (!prep || !prep.total) return null;
    const items = Array.isArray(view.mission.prepItems) ? view.mission.prepItems : [];
    const rows = items.map((it) => ({
      text: `${it.done ? '✓' : '○'} ${it.label}`,
    }));
    rows.push({ label: t('discPrepSeparateLabel'), text: t('discPrepSeparateText') });
    return {
      title: t('discPrepTitle'),
      badge: `${prep.done}/${prep.total}`,
      rows,
    };
  }

  function buildDebtDisclosurePayload(view) {
    const debt = view && view.mission && view.mission.debtInfo;
    if (!debt) return null;
    if (view.mission.reusesIsolation && debt.trailDebt) return {title:t('billDebt'),rows:[{text:t('churnCheck')}]};
    if (view.mission.billing && debt.trailDebt) return {title:t('billDebt'),rows:[{text:t('billAccess')}]};
    if (view.mission.auth) return {title:t('authTitle'),rows:[{text:t('authCodex')}]};
    if (debt.cleared && !debt.activeMud && !debt.trailDebt) {
      return {
        title: `✓ ${t('shelfDebtCleared')}`,
        rows: [{ text: t('discDebtClearedText') }],
      };
    }
    if (!debt.activeMud && !debt.trailDebt) return null;
    const rows = [
      { text: t('discDebtTaxRow', { taxK: debt.taxK }) },
      {
        text: debt.ironLintActive
          ? t('discDebtRiskRowIronLint', { implRisk: debt.implementRiskPct, specRisk: debt.specRiskPct })
          : t('discDebtRiskRow', { implRisk: debt.implementRiskPct, specRisk: debt.specRiskPct }),
      },
      { text: t('discDebtSkipRow', { skipHp: debt.skipHpPenalty }) },
    ];
    if (!debt.deepModulesHalved) {
      rows.push({ text: t('discDebtLockRow') });
    }
    rows.push({ text: t('discDebtCureRow') });
    return {
      title: debt.activeMud ? t('shelfDebtBadge', { k: debt.taxK }) : t('shelfTrailDebtBadge', { k: debt.taxK }),
      badge: debt.deepModulesHalved ? t('discDebtHalvedBadge') : '',
      rows,
    };
  }

  function buildPersonaDisclosurePayload(view) {
    const p = view && view.persona;
    if (!p || !p.name) return null;
    const rows = [
      { label: t('personaBonusLabel'), text: p.bonus },
      { label: t('personaTradeoffLabel'), text: p.tradeoff },
    ];
    const rawPersona = PERSONAS.find((item) => item.id === p.id);
    const isGuestDuel = Boolean(
      appState.activeDuelChallenge
      && appState.activeDuelChallenge.mode === 'run'
      && rawPersona
      && !coord.isPersonaUnlocked(rawPersona),
    );
    if (isGuestDuel) {
      rows.push({
        label: t('discPersonaGuestLabel'),
        text: t('discPersonaGuestText', { unlock: p.unlockHint || '' }),
      });
    }
    return {
      title: `👤 ${p.name}`,
      badge: p.role || '',
      rows,
    };
  }

  function buildCheckShiftDisclosurePayload(view = null) {
    const hasRank = Boolean(view && view.policy && view.policy.hasRankAndScore);
    return {
      title: t('checkShiftBadge'),
      rows: [
        { text: t(hasRank ? 'discCheckShiftL1' : 'discCheckShiftL1V2') },
        { text: t('discCheckShiftL2') },
      ],
    };
  }

  function buildAskMattDisclosurePayload(view) {
    const isMap = Boolean(view?.run?.active && view.run.phase === 'map');
    const isCheckShift = Boolean(view?.mission?.checkShift);
    const hasRank = Boolean(view?.policy?.hasRankAndScore);
    const rows = isMap
      ? [{ text: t('hintBtnTitleMap') }]
      : [
          { text: t(hasRank ? 'discAskMattL1' : 'discAskMattL1V2') },
          { text: t(isCheckShift ? 'discCheckShiftL2' : (hasRank ? 'discAskMattL2' : 'discAskMattL2V2')) },
        ];
    return { title: t('askMattBtn'), badge: 'P', rows };
  }

  function buildCleanRunDisclosurePayload() {
    return {
      title: t('cleanRunHudBadge'),
      rows: [
        { text: t('discCleanRunReq') },
        { text: t('discCleanRunEffect') },
      ],
    };
  }

  function buildScaleDisclosurePayload(view) {
    const m = view && view.mission;
    if (!m) return null;
    if (m.billing) return {title:'BILLING-70',rows:[{text:t('billGoal')}]};
    if (m.taskCode==='AUTH-42') return { title:'AUTH-42 · '+t('authTitle'),rows:[{text:t('authCriteria')}] };
    if (view.project && !m.ticketsTotal && m.scenarioId === 'pay-checkout-setup') return {title:t('payIdea'),rows:[{text:t('projectBrief')}]};
    const title = m.offRepo
      ? t('core_scale_off_repo')
      : (m.bugOnly
        ? t('core_scale_bug')
        : (m.multiTicket ? t('core_scale_multi', { n: m.ticketsTotal || 2 }) : t('core_scale_single')));
    const text = m.offRepo
      ? t('discScaleOffRepoText')
      : (m.bugOnly
        ? t('discScaleBugText')
        : (m.multiTicket ? t('discScaleMultiText', { n: m.ticketsTotal || 2 }) : t('discScaleSingleText')));
    return {
      title,
      rows: [{ text }],
    };
  }

  function buildHandQueueDisclosurePayload(view) {
    const list = (view && view.actions && Array.isArray(view.actions.queuedSkills))
      ? view.actions.queuedSkills
      : [];
    if (!list.length) return null;
    const rows = list.map((q) => ({ label: q.cmd, text: q.label }));
    rows.push({ text: t('discQueueNote') });
    return {
      title: t('discQueueTitle'),
      badge: t('handQueueBadge', { n: list.length }),
      rows,
    };
  }

  function buildStatDisclosurePayload(statId, view) {
    const res = view && view.resources;
    if (!res) return null;
    const safeHealth = Math.max(0, Math.min(100, Math.round(Number(res.repoHealth) || 0)));
    const safeSmartMax = Math.max(40, Math.round(Number(res.smartMax) || 100));
    const safeRiskMax = Math.max(safeSmartMax + 10, Math.round(Number(res.riskMax) || 145));
    const safeContextK = Math.max(0, Math.round(Number(res.contextK) || 0));
    if (statId === 'zone') {
      const title = res.zone && res.zone.id === 'dumb' ? t('zoneHudDumb') : ((res.zone && res.zone.label) || t('zoneSmart'));
      return {
        title,
        badge: `${safeContextK}k`,
        rows: [
          { text: t('discStatZoneSmart', { smartMax: safeSmartMax }) },
          { text: t('discStatZoneRisk', { smartMax: safeSmartMax, riskMax: safeRiskMax }) },
          { text: t(view.policy?.hasRepoHealth ? 'discStatZoneDumb' : 'overloadCampaign', { riskMax: safeRiskMax }) },
        ],
      };
    }
    if (statId === 'health') {
      return {
        title: t('meterRepoHealth'),
        badge: `${safeHealth}%`,
        rows: [
          { text: t('discStatHealthScope') },
          { text: t('discStatHealthLoss') },
        ],
      };
    }
    if (statId === 'hours') {
      const inRunMapNow = Boolean(view.run && view.run.active && view.run.phase === 'map' && view.status === 'playing');
      const badge = inRunMapNow ? t('hoursMapPlaceholder') : `${res.hoursLeft}/${res.hoursLimit}`;
      return {
        title: t(view.policy.projectHistory ? 'workBudget' : 'meterHours'),
        badge,
        rows: [
          ...(view.policy.projectHistory ? [{ text: t('workPhases') }] : []),
          { text: t('discStatHoursScope') },
          { text: t('discStatHoursLoss') },
        ],
      };
    }
    return null;
  }

  function buildRunMapFilesDisclosurePayload(view) {
    const repoItems = (view && Array.isArray(view.shelf))
      ? view.shelf.filter((i) => i.scope === 'repo' && !i.id.startsWith('chip-'))
      : [];
    const rows = repoItems.length
      ? repoItems.map((it) => ({ label: it.code, text: it.role || it.label }))
      : [{ label: 'docs/agents', text: t('shelf_docs_agents') }];
    return {
      title: t('discRunFilesTitle'),
      badge: String(repoItems.length || 1),
      rows,
    };
  }

  function buildRunMapGuardrailsDisclosurePayload(view) {
    const synList = (view && Array.isArray(view.synergies)) ? view.synergies : [];
    const maxSlots = (view && view.maxRetroSlots) || 4;
    const rows = synList.length
      ? synList.map((s) => ({ label: `★ ${s.name}`, text: s.effect }))
      : [{ text: t('discRunGuardrailsEmpty') }];
    return {
      title: t('discRunGuardrailsTitle'),
      badge: `${synList.length}/${maxSlots}`,
      rows,
    };
  }

  function buildStackBlockDisclosurePayload(blk) {
    if (!blk) return null;
    const policy = kernel.S ? getModePolicy(kernel.S) : null;
    const isProjectCampaign = Boolean(policy && policy.projectHistory);
    let text = t('discBlockCleanText');
    if (blk.compacted) text = t(policy && policy.hasRepoHealth ? 'discBlockCompactedText' : 'compactCampaign');
    else if (blk.kind === 'tornado') text = t(isProjectCampaign ? 'discBlockTornadoCampaignText' : 'discBlockTornadoText');
    else if (blk.jargon && !blk.clarified) text = t(isProjectCampaign ? 'discBlockJargonCampaignText' : 'discBlockJargonText');
    else if (blk.clarified) text = t(isProjectCampaign ? 'discBlockClarifiedCampaignText' : 'discBlockClarifiedText');
    else if (blk.noise) {
      text = isProjectCampaign
        ? t('discBlockNoiseCampaignText')
        : (Number(blk.tokensK) >= 18 ? t('discBlockNoiseHeavyText') : t('discBlockNoiseLightText'));
    }
    const story = typeof blk.story === 'string' ? blk.story.trim() : '';
    return {
      title: blk.label,
      badge: formatTokens(blk.tokensK),
      story,
      rows: [{ text, className: story ? 'ci-mech' : '' }],
    };
  }

  function buildMoveHistoryDisclosurePayload(view) {
    const stageEntries = (view && view.debrief && Array.isArray(view.debrief.entries)) ? view.debrief.entries : [];
    if (!stageEntries.length) return null;
    const recent = stageEntries.slice(-5);
    return {
      title: t('moveHistorySummary', { n: recent.length }),
      rows: recent.map((entry) => ({
        label: `${entry.ok ? '✓' : '✗'} ${entry.actionCmd || entry.action}`,
        text: entry.consequence || '',
      })),
    };
  }

  function buildMemoryGuide(view) {
    const tips = {
      continue: t('memoryKeep'), clear: t('memoryClear'), handoff: t('memoryHandoff'),
      subagent: view.project ? t(view.assignments.length ? 'projectWhen' : 'projectNoJob') : t('memorySubagent'), compact: t('memoryCompact'),
    };
    const notes = getPhaseBoundaryTree(appState.currentLocale, view.policy)
      .filter(step => step.id === 'continue' || (view.project && view.campaign.stageNum >= 3 && step.id === 'subagent')
        || view.actions.boundaries.some(action => action.id === step.id))
      .map(({ id, cmd }) => ({
        art: getCodexCardArtPath(id, view.shift.id),
        title: id === 'continue' ? t('memoryContinue') : cmd,
        text: tips[id],
      }));
    return { title: t('phaseTreeModalTitle', { k: view.resources.tokensLabel }), notes };
  }

  function showCustomInfo({ title, badge = '', story = '', rows = [], snippet = '', notes, fileArt }, anchor, { pin = false, anchorMeta = null } = {}) {
    if (!anchor || !ui.cardInfo) return;
    const thumb = fileArt && pin ? `<img class="ci-file-art" src="${escapeHtml(fileArt)}" alt="">` : '';
    const headHtml = `<div class="ci-head">${thumb}<span class="ci-cmd">${escapeHtml(title)}</span>${badge ? `<span class="ci-ru">${escapeHtml(badge)}</span>` : ''}</div>`;
    const storyHtml = story ? `<div class="ci-story">${escapeHtml(story)}</div>` : '';
    const rowsHtml = (rows || [])
      .filter((row) => row && row.text)
      .map((row) => `<div class="ci-row${row.className ? ` ${escapeHtml(row.className)}` : ''}">${row.label ? `<b>${escapeHtml(row.label)}</b> ` : ''}${escapeHtml(row.text)}</div>`)
      .join('');
    const showSnippet = Boolean(snippet) && (pin || !isDesktopAnchoredInspector());
    const snippetHtml = showSnippet ? `<pre class="ci-snippet">${escapeHtml(snippet)}</pre>` : '';
    openCardInfoPopover(headHtml + storyHtml + rowsHtml + (notes ? illustratedNotes(notes) : '') + snippetHtml, anchor, { pin, actId: null, anchorMeta, filePreview: showSnippet });
  }

  function toggleCustomInfo(payload, anchor, anchorMeta) {
    if (appState.infoPinned && appState.infoOwner === anchor && !ui.cardInfo.hidden) {
      hideCardInfo();
    } else {
      soundEngine.playClick();
      showCustomInfo(payload, anchor, { pin: true, anchorMeta });
    }
  }

  function bindDisclosureTrigger(el, getPayload, anchorMeta) {
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const payload = getPayload();
      if (!payload) return;
      toggleCustomInfo(payload, el, anchorMeta);
    });
    el.addEventListener('pointerenter', (e) => {
      if (!canUseHoverTooltip(e)) return;
      const payload = getPayload();
      if (!payload) return;
      showCustomInfo(payload, el, { pin: false, anchorMeta });
    });
    el.addEventListener('pointerleave', () => {
      if (!appState.infoPinned && appState.infoOwner === el) hideCardInfo();
    });
  }

  function resolveVisibleElDisclosure(el, buildPayload, view) {
    if (!el || el.hidden) return null;
    const payload = buildPayload(view);
    return payload ? { anchor: el, payload } : null;
  }

  const DISCLOSURE_RESOLVERS = {
    caprice: (_meta, view) => {
      const cap = view.mission && view.mission.caprice;
      if (!cap || !ui.missionCapricePill || ui.missionCapricePill.hidden) return null;
      return {
        anchor: ui.missionCapricePill,
        payload: {
          title: `${view.mission.capriceDone ? '✓' : '★'} ${t('capricePillPrefix', { title: cap.title })}`,
          rows: [{ text: cap.desc }],
        },
      };
    },
    dilemma: (_meta, view) => {
      const list = (view.mission && view.mission.activeDilemmas) || [];
      if (!list.length || !ui.dilemmaBanner || ui.dilemmaBanner.hidden) return null;
      return {
        anchor: ui.dilemmaBanner,
        payload: {
          title: `⚖ ${t('dilemmaLabel')}`,
          badge: list[0].title,
          rows: list.map((d) => ({ label: list.length > 1 ? `${d.title}:` : '', text: d.summary })),
        },
      };
    },
    'shelf-chip': (meta, view) => {
      const syn = (view.synergies || []).find((s) => s.id === meta.id);
      const anchor = ui.shelfChips && ui.shelfChips.querySelector(`.retro-chip-pill[data-chip-id="${CSS.escape(meta.id)}"]`);
      return syn && anchor ? { anchor, payload: buildShelfChipDisclosurePayload(syn) } : null;
    },
    'shelf-track': (meta, view) => {
      const track = (view.mission && (view.mission.stage10Milestones || view.mission.stageGoals || view.mission.shelfTrack)) || null;
      const steps = (track && track.steps) || [];
      const stp = steps.find((s) => s.id === meta.id);
      const anchor = ui.shelfTrack && ui.shelfTrack.querySelector(`.shelf-track-step[data-track-id="${CSS.escape(meta.id)}"]`);
      return stp && anchor ? { anchor, payload: buildShelfTrackDisclosurePayload(stp) } : null;
    },
    'shelf-item': (meta, view) => {
      const item = (view.shelf || []).find((s) => s.id === meta.id);
      const anchor = ui.shelfItems && ui.shelfItems.querySelector(`.shelf-card[data-shelf-id="${CSS.escape(meta.id)}"]`);
      return item && anchor ? { anchor, payload: buildShelfItemDisclosurePayload(item) } : null;
    },
    'denis-hack': (_meta, view) => {
      const hack = view.denisHack;
      const anchor = ui.denisHackPocket && (
        ui.denisHackPocket.querySelector('.denis-hack-info-trigger')
        || ui.denisHackPocket.querySelector('.denis-hack-btn')
      );
      return hack && anchor && !ui.denisHackPocket.hidden
        ? { anchor, payload: buildDenisHackDisclosurePayload(hack) }
        : null;
    },
    'ask-matt': (_meta, view) => {
      if (!ui.hintBtn || ui.hintBtn.hidden || ui.hintBtn.disabled || (view.boss && view.boss.active)) return null;
      return { anchor: ui.hintBtn, payload: buildAskMattDisclosurePayload(view) };
    },
    'ask-matt-info': (_meta, view) => {
      if (!ui.hintInfoBtn || ui.hintInfoBtn.hidden || ui.hintInfoBtn.disabled || (view.boss && view.boss.active)) return null;
      return { anchor: ui.hintInfoBtn, payload: buildAskMattDisclosurePayload(view) };
    },
    rank: (_meta, view) => resolveVisibleElDisclosure(ui.missionRankPill, buildRankDisclosurePayload, view),
    prep: (_meta, view) => resolveVisibleElDisclosure(ui.shelfPrepBadge, buildPrepDisclosurePayload, view),
    'noisy-spec': (_meta, view) => resolveVisibleElDisclosure(ui.missionNoisySpecPill, buildNoisySpecDisclosurePayload, view),
    debt: (_meta, view) => resolveVisibleElDisclosure(ui.shelfDebtBadge, buildDebtDisclosurePayload, view),
    persona: (_meta, view) => resolveVisibleElDisclosure(ui.missionPersonaPill, buildPersonaDisclosurePayload, view),
    'check-shift': (_meta, view) => resolveVisibleElDisclosure(ui.missionCheckShiftPill, buildCheckShiftDisclosurePayload, view),
    'clean-run': () => resolveVisibleElDisclosure(ui.cleanRunPill, buildCleanRunDisclosurePayload),
    brief: () => resolveVisibleElDisclosure(ui.missionDetails, () => ({
      title: ui.missionTitle.textContent,
      rows: [{ text: ui.missionText.textContent }],
    })),
    scale: (_meta, view) => resolveVisibleElDisclosure(ui.missionScalePill, buildScaleDisclosurePayload, view),
    'hand-queue': (_meta, view) => resolveVisibleElDisclosure(ui.handQueuePill, buildHandQueueDisclosurePayload, view),
    'phase-tree': (_meta, view) => resolveVisibleElDisclosure(ui.phaseTreeTrigger, buildMemoryGuide, view),
    stat: (meta, view) => {
      const escapedId = CSS.escape(meta.id);
      const mobileAnchor = ui.mobileStickyBar && !ui.mobileStickyBar.hidden
        ? ui.mobileStickyBar.querySelector(`.msb-pill[data-stat-id="${escapedId}"]`)
        : null;
      const statsAnchor = ui.stats && !ui.stats.hidden
        ? ui.stats.querySelector(`.measure[data-stat-id="${escapedId}"]`)
        : null;
      const botWorldAnchor = (!statsAnchor || statsAnchor.getBoundingClientRect().width <= 0)
        && ui.botWorld && !ui.botWorld.hidden
        ? ui.botWorld.querySelector(`[data-stat-id="${escapedId}"]`)
        : null;
      const desktopAnchor = (statsAnchor && statsAnchor.getBoundingClientRect().width > 0)
        ? statsAnchor
        : ((botWorldAnchor && botWorldAnchor.getBoundingClientRect().width > 0) ? botWorldAnchor : null);
      const anchor = desktopAnchor || mobileAnchor;
      if (!anchor) return null;
      const payload = buildStatDisclosurePayload(meta.id, view);
      return payload ? { anchor, payload } : null;
    },
    'mobile-rank': (_meta, view) => {
      const anchor = ui.mobileStickyBar && !ui.mobileStickyBar.hidden
        ? ui.mobileStickyBar.querySelector('.msb-rank')
        : null;
      if (!anchor) return null;
      const payload = buildRankDisclosurePayload(view);
      return payload ? { anchor, payload } : null;
    },
    'stack-block': (meta, view) => {
      const blk = (view.stack || []).find((b) => b.id === meta.id);
      const anchor = ui.stackBlocks && ui.stackBlocks.querySelector(`.stack-block[data-block-id="${CSS.escape(meta.id)}"]`);
      return blk && anchor ? { anchor, payload: buildStackBlockDisclosurePayload(blk) } : null;
    },
    'run-map-persona': (_meta, view) => {
      const root = (ui.runBuildSummary && !ui.runBuildSummary.hidden) ? ui.runBuildSummary : ui.runMapBuildBar;
      const anchor = root && root.querySelector('[data-run-build="persona"]');
      if (!anchor || ui.runMapPanel.hidden) return null;
      const payload = buildPersonaDisclosurePayload(view);
      return payload ? { anchor, payload } : null;
    },
    'run-map-files': (_meta, view) => {
      const root = (ui.runBuildSummary && !ui.runBuildSummary.hidden) ? ui.runBuildSummary : ui.runMapBuildBar;
      const anchor = root && root.querySelector('[data-run-build="files"]');
      return anchor && !ui.runMapPanel.hidden ? { anchor, payload: buildRunMapFilesDisclosurePayload(view) } : null;
    },
    'run-map-guardrails': (_meta, view) => {
      const root = (ui.runBuildSummary && !ui.runBuildSummary.hidden) ? ui.runBuildSummary : ui.runMapBuildBar;
      const anchor = root && root.querySelector('[data-run-build="guardrails"]');
      return anchor && !ui.runMapPanel.hidden ? { anchor, payload: buildRunMapGuardrailsDisclosurePayload(view) } : null;
    },
    'move-history': (_meta, view) => {
      if (!ui.moveHistoryDetails || ui.moveHistoryDetails.hidden || !ui.moveHistorySummary) return null;
      const payload = buildMoveHistoryDisclosurePayload(view);
      return payload ? { anchor: ui.moveHistorySummary, payload } : null;
    },
    'retro-offer': (meta, view) => {
      if (!view || !view.mission || !view.mission.retroWindow) return null;
      const anchor = ui.mobileConfirmInfo && !ui.mobileConfirmDock.hidden ? ui.mobileConfirmInfo : null;
      if (!anchor) return null;
      const actId = meta && meta.actId;
      const cIdx = actId === 'retro-c' ? 2 : (actId === 'retro-b' ? 1 : (actId === 'retro-a' ? 0 : -1));
      const chip = cIdx >= 0 ? (view.mission.retroChoices || [])[cIdx] : null;
      if (!chip) return null;
      const retroCount = (view.mission.retroChoices || []).length || 2;
      const whenText = retroCount === 1 ? t('learn_retro_single_when') : t('learn_retro-a_when', { n: retroCount });
      return {
        anchor,
        payload: {
          title: `★ ${chip.name}`,
          badge: getRetroChipRarityBadge(chip.rarity),
          rows: [
            { text: chip.effect || '' },
            ...(chip.cursed || chip.rarity === 'cursed' ? [{ text: t('retroCursedLockWarning') }] : []),
            { text: whenText },
          ],
        },
      };
    },
  };

  function resolveCustomDisclosureFromMeta(metaObj, view) {
    if (!metaObj || !view) return null;
    const resolver = DISCLOSURE_RESOLVERS[metaObj.type];
    return typeof resolver === 'function' ? resolver(metaObj, view) : null;
  }

  function isTouchPrimary() {
    return matchMedia('(hover: none), (pointer: coarse)').matches;
  }

  function canUseHoverTooltip(e) {
    if (window.innerWidth <= 780) return false;
    if (isTouchPrimary() || (e && e.pointerType === 'touch')) return false;
    maybeReleaseSuppressHover(e);
    if (appState.suppressHoverUntilMove || appState.infoPinned || appState.activeModal || appState.activeTour || appState.activeComic || appState.pendingRetroReplaceChoice) return false;
    return true;
  }

  function showCardInfo(rawActId, anchor, { pin = false } = {}) {
    const isWfPick = String(rawActId || '').startsWith('wayfinder_pick_');
    const actId = normalizeSkillId(isWfPick ? 'wayfinder' : rawActId);
    if (!appState.dict[`learn_${actId}_when`]) return;
    const lookupId = isWfPick ? String(rawActId) : actId;
    const isRetroOption = actId === 'retro-a' || actId === 'retro-b' || actId === 'retro-c';
    const retroOfferCount = isRetroOption && kernel.S
      ? (getViewModel(kernel.S, appState.currentLocale).mission.retroChoices || []).length
      : 0;
    const learnParams = isRetroOption
      ? { n: retroOfferCount || 2 }
      : (actId === 'compact' ? { minK: kernel.S ? getCompactMinK(kernel.S) : 75 } : {});
    const stageKey = kernel.S ? resolveLearnCopyKey(kernel.S, lookupId, 'stage', appState.currentLocale) : null;
    const whenKey = resolveLearnCopyKey(kernel.S, lookupId, 'when', appState.currentLocale);
    const notKey = resolveLearnCopyKey(kernel.S, lookupId, 'not', appState.currentLocale);
    const stageContext = stageKey && appState.dict[stageKey] ? t(stageKey, learnParams) : '';
    const when = isRetroOption && retroOfferCount === 1
      ? t('learn_retro_single_when')
      : t(whenKey, learnParams);
    const notWhen = isRetroOption && retroOfferCount === 1
      ? t('learn_retro_single_not')
      : (appState.dict[notKey] ? t(notKey, learnParams) : '');
    const flavor = getSkillFlavor(actId, appState.currentLocale);
    const metaSkill = SKILLS[actId];
    const cmd = metaSkill ? metaSkill.cmd : t(`act_${actId}_cmd`);
    let ru = t(`act_${actId}_ru`);
    if ((isWfPick || actId === 'handoff' || actId === 'clear' || actId === 'diagnose') && kernel.S) {
      const viewNow = getViewModel(kernel.S, appState.currentLocale);
      const branchAct = (viewNow.actions.focused || []).find((a) => a.id === rawActId)
        || (viewNow.actions.all || []).find((a) => a.id === rawActId);
      if (branchAct && branchAct.focusLabel) ru = branchAct.focusLabel;
    } else if (kernel.S && getModePolicy(kernel.S).focusedTable && appState.dict[`act_${actId}_focus`]) {
      ru = t(`act_${actId}_focus`);
    }
    const isCascadeStep = CASCADE_MODEL_INVOKED_IDS.has(actId);
    const isPlayableModelInvoked = !isCascadeStep && Boolean(metaSkill && metaSkill.modelInvoked);
    const modelNote = isCascadeStep
      ? `<div class="ci-row ci-model ci-cascade-step"><b>${escapeHtml(t('cardInfoCascadeLabel'))}</b> ${escapeHtml(t('cardInfoCascadeDesc'))}</div>`
      : isPlayableModelInvoked
        ? `<div class="ci-row ci-model"><b>${escapeHtml(t('cardInfoModelLabel'))}</b> ${escapeHtml(t('cardInfoModelDesc'))}</div>`
        : '';
    const forecast = buildActionForecast(rawActId);
    const forecastHtml = forecast
      ? `<span class="ci-forecast is-${forecast.zone}">${escapeHtml(forecast.text)}</span>`
      : '';
    const lossWarnHtml = forecast && forecast.lossWarning
      ? `<div class="ci-row ci-loss">⚠ ${escapeHtml(forecast.lossWarning)}</div>`
      : '';
    const guardrailHtml = forecast && forecast.guardrailNote
      ? `<div class="ci-row ci-guardrail">🛡 ${escapeHtml(forecast.guardrailNote)}</div>`
      : '';
    const primaryRowHtml = stageContext
      ? `<div class="ci-row ci-stage"><b>${escapeHtml(t('cardInfoStage'))}</b> ${escapeHtml(stageContext)}</div>`
      : `<div class="ci-row ci-when"><b>${escapeHtml(t('cardInfoWhen'))}</b> ${escapeHtml(when)}</div>`;
    const html =
      `<div class="ci-head">${forecastHtml}<span class="ci-cmd">${escapeHtml(cmd)}</span><span class="ci-ru">${escapeHtml(ru)}</span></div>`
      + primaryRowHtml
      + (notWhen ? `<div class="ci-row ci-not"><b>${escapeHtml(t('cardInfoNot'))}</b> ${escapeHtml(notWhen)}</div>` : '')
      + lossWarnHtml
      + guardrailHtml
      + modelNote
      + (flavor ? `<p class="c-info-flavor">${escapeHtml(flavor)}</p>` : '');
    let anchorMeta = null;
    if (anchor && anchor.dataset && anchor.dataset.cascadeId) {
      anchorMeta = { type: 'cascade', id: anchor.dataset.cascadeId };
    } else if (anchor && ui.mobileConfirmInfo && anchor === ui.mobileConfirmInfo) {
      anchorMeta = { type: 'mobile-dock-info', id: rawActId };
    } else if (anchor && anchor.classList && anchor.classList.contains('c-info-trigger')) {
      anchorMeta = { type: 'card-trigger', id: rawActId };
    }
    openCardInfoPopover(html, anchor, { pin, actId: rawActId, anchorMeta });
  }

  function resolveLiveInfoAnchor(prevEl, anchorMeta) {
    if (prevEl && prevEl.isConnected && !prevEl.disabled && !prevEl.closest('[hidden]')) return prevEl;
    if (!anchorMeta || typeof anchorMeta !== 'object') return null;
    const id = anchorMeta.id ? CSS.escape(String(anchorMeta.id)) : '';
    if ((anchorMeta.type === 'shelf-item' || anchorMeta.type === 'shelf') && id) {
      return document.querySelector(`.shelf-card[data-shelf-id="${id}"]`);
    }
    if (anchorMeta.type === 'shelf-track' && id) {
      return document.querySelector(`.shelf-track-step[data-track-id="${id}"]`);
    }
    if ((anchorMeta.type === 'shelf-chip' || anchorMeta.type === 'chip') && id) {
      return document.querySelector(`.retro-chip-pill[data-chip-id="${id}"]`);
    }
    if (anchorMeta.type === 'stack-block' && id) {
      return document.querySelector(`.stack-block[data-block-id="${id}"]`);
    }
    if (anchorMeta.type === 'cascade' && id) {
      return document.querySelector(`.cascade-chip-btn[data-cascade-id="${id}"]`);
    }
    if (anchorMeta.type === 'card-trigger' && id) {
      const actEl = document.querySelector(`[data-ga-action="${id}"]`);
      return actEl && actEl.parentElement ? actEl.parentElement.querySelector('.c-info-trigger') : null;
    }
    if (anchorMeta.type === 'stat' && id) {
      return document.querySelector(`[data-stat-id="${id}"]`);
    }
    if (anchorMeta.type === 'mobile-dock-info') {
      return ui.mobileConfirmInfo || null;
    }
    return null;
  }

  function rebindPinnedInfoAnchor() {
    if (!appState.infoPinned || !ui.cardInfo || ui.cardInfo.hidden) return;
    const live = resolveLiveInfoAnchor(appState.infoOwner, appState.infoAnchorMeta);
    if (live) {
      appState.infoOwner = live;
      live.setAttribute('aria-describedby', 'card-info');
      if (isInfoToggleTrigger(live)) {
        live.setAttribute('aria-expanded', 'true');
      }
    }
  }

  function hideCardInfo({ restoreFocus = false } = {}) {
    const prevOwner = appState.infoOwner;
    const prevMeta = appState.infoAnchorMeta;
    const wasFocusInside = Boolean(ui.cardInfo && ui.cardInfo.contains(document.activeElement));
    if (appState.infoOwner && appState.infoOwner.getAttribute('aria-describedby') === 'card-info') {
      appState.infoOwner.removeAttribute('aria-describedby');
    }
    if (isInfoToggleTrigger(appState.infoOwner)) {
      appState.infoOwner.setAttribute('aria-expanded', 'false');
    }
    if (appState.infoAnchorMeta && appState.infoAnchorMeta.type === 'move-history' && ui.moveHistoryDetails) {
      ui.moveHistoryDetails.open = false;
    }
    if (appState.infoPinned) {
      armSuppressHover();
    }
    ui.cardInfo.hidden = true;
    ui.cardInfo.setAttribute('role', 'tooltip');
    ui.cardInfo.removeAttribute('aria-label');
    ui.cardInfo.classList.remove('is-pinned', 'is-anchored', 'is-floating', 'is-stack-popover');
    ui.cardInfo.style.left = '';
    ui.cardInfo.style.top = '';
    ui.cardInfo.style.maxWidth = '';
    appState.infoOwner = null;
    appState.infoPinned = false;
    appState.infoActId = null;
    appState.infoAnchorMeta = null;
    if (restoreFocus || wasFocusInside) {
      const target = resolveLiveInfoAnchor(prevOwner, prevMeta);
      if (target && !target.disabled && !target.closest('[hidden]') && !target.closest('[inert]')) {
        target.focus({ preventScroll: true });
      }
    }
  }

  function attachHoverTip(el, actId) {
    el.addEventListener('pointerenter', (e) => {
      coord.showStackHoverPreview(actId);
      if (!canUseHoverTooltip(e)) return;
      if (!appState.fastMode && !el.disabled && e.pointerType === 'mouse') soundEngine.playCue('paper');
      showCardInfo(actId, el, { pin: false });
    });
    el.addEventListener('pointerleave', () => {
      coord.clearStackHoverPreview();
      if (!appState.infoPinned && appState.infoOwner === el) hideCardInfo();
    });
    el.addEventListener('focus', () => {
      coord.showStackHoverPreview(actId);
      if (isDesktopAnchoredInspector() && !appState.infoPinned && !appState.activeModal && !appState.activeTour && !appState.activeComic && !appState.pendingRetroReplaceChoice) {
        showCardInfo(actId, el, { pin: false });
      }
    });
    el.addEventListener('blur', () => {
      coord.clearStackHoverPreview();
      if (!appState.infoPinned && appState.infoOwner === el) hideCardInfo();
    });
  }

  function hideMobileToast() {
    clearTimeout(appState.mobileToastTimer);
    if (ui.mobileToast) {
      delete ui.mobileToast.dataset.systemNotice;
      delete ui.mobileToast.dataset.edge;
      delete ui.mobileToast.dataset.persistent;
      ui.mobileToast.hidden = true;
      ui.mobileToast.innerHTML = '';
    }
  }

  function maybeShowMobileToast() {
    // ADR 0009: #news updates in-place on desktop without popping a floating top toast.
    // Keep active trophy or system warning/conflict toasts visible until dismissed or expired.
    if (ui.mobileToast && !ui.mobileToast.hidden && (ui.mobileToast.dataset.tone === 'trophy' || ui.mobileToast.dataset.systemNotice === '1')) {
      return;
    }
    hideMobileToast();
  }

  function showNoticeToast(stamp, text, { tone = 'danger', stats = '', durationMs = 4200 } = {}) {
    if (!ui.mobileToast) return;
    delete ui.mobileToast.dataset.edge;
    delete ui.mobileToast.dataset.persistent;
    ui.mobileToast.dataset.tone = tone;
    ui.mobileToast.dataset.systemNotice = '1';
    ui.mobileToast.innerHTML =
      `<div class="mtoast-head">`
      + `<span class="mtoast-stamp">${escapeHtml(String(stamp || ''))}</span>`
      + (stats ? `<span class="mtoast-stats">${escapeHtml(String(stats))}</span>` : '')
      + `</div>`
      + `<p class="mtoast-text">${escapeHtml(String(text || ''))}</p>`;
    ui.mobileToast.hidden = false;
    clearTimeout(appState.mobileToastTimer);
    appState.mobileToastTimer = setTimeout(() => { hideMobileToast(); }, durationMs);
  }

  function showLazyLoadErrorToast(onRetry = null) {
    if (!ui.mobileToast) return;
    const stamp = t('noticeLazyLoadStamp');
    const msg = t('noticeLazyLoadText');
    const retryText = t('noticeLazyLoadRetryBtn');
    const dismissAria = t('toastDismissAria');
    ui.mobileToast.dataset.tone = 'danger';
    ui.mobileToast.dataset.systemNotice = '1';
    ui.mobileToast.dataset.edge = 'bottom';
    ui.mobileToast.dataset.persistent = '1';
    ui.mobileToast.innerHTML =
      `<div class="mtoast-head">`
      + `<span class="mtoast-stamp">${escapeHtml(stamp)}</span>`
      + `<div class="mtoast-actions">`
      + (typeof onRetry === 'function'
        ? `<button type="button" id="lazy-load-retry-btn" class="ga-button tab-btn">${escapeHtml(retryText)}</button>`
        : '')
      + `<button type="button" id="lazy-load-dismiss-btn" class="ga-button tab-btn mtoast-dismiss-btn" aria-label="${escapeHtml(dismissAria)}">×</button>`
      + `</div>`
      + `</div>`
      + `<p class="mtoast-text">${escapeHtml(msg)}</p>`;
    ui.mobileToast.hidden = false;
    clearTimeout(appState.mobileToastTimer);
    const retryBtn = ui.mobileToast.querySelector('#lazy-load-retry-btn');
    if (retryBtn && typeof onRetry === 'function') {
      retryBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hideMobileToast();
        onRetry();
      });
    }
    const dismissBtn = ui.mobileToast.querySelector('#lazy-load-dismiss-btn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hideMobileToast();
      });
    }
  }

  function showTrophyToast(trophyId) {
    if (!ui.mobileToast || !trophyId) return;
    const tr = TROPHIES.find((item) => item.id === trophyId);
    const icon = tr ? tr.icon : '🏆';
    const title = t(`trophy_${trophyId}_title`);
    const reward = t(`trophy_${trophyId}_reward`);
    ui.mobileToast.dataset.tone = 'trophy';
    ui.mobileToast.innerHTML =
      `<div class="mtoast-head">`
      + `<span class="mtoast-stamp">${escapeHtml(t('trophyToastStamp'))}</span>`
      + `<span class="mtoast-stats">${icon} ${escapeHtml(title)}</span>`
      + `</div>`
      + `<p class="mtoast-text">${escapeHtml(reward)}</p>`;
    ui.mobileToast.hidden = false;
    clearTimeout(appState.mobileToastTimer);
    appState.mobileToastTimer = setTimeout(() => { ui.mobileToast.hidden = true; }, 3800);
  }

  function bindListeners() {
    if (ui.hintBtn) {
      ui.hintBtn.addEventListener('pointerenter', (e) => {
        if (!canUseHoverTooltip(e) || appState.hintData || !kernel.S || (kernel.S.boss && kernel.S.boss.active)) return;
        const payload = buildAskMattDisclosurePayload(getViewModel(kernel.S, appState.currentLocale));
        if (!payload) return;
        showCustomInfo(payload, ui.hintBtn, { pin: false, anchorMeta: { type: 'ask-matt' } });
      });
      ui.hintBtn.addEventListener('pointerleave', () => {
        if (!appState.infoPinned && appState.infoOwner === ui.hintBtn) hideCardInfo();
      });
      ui.hintBtn.addEventListener('focus', () => {
        if (appState.infoPinned || appState.activeModal || appState.activeTour || appState.activeComic || appState.hintData || !kernel.S || (kernel.S.boss && kernel.S.boss.active)) return;
        const payload = buildAskMattDisclosurePayload(getViewModel(kernel.S, appState.currentLocale));
        if (!payload) return;
        showCustomInfo(payload, ui.hintBtn, { pin: false, anchorMeta: { type: 'ask-matt' } });
      });
      ui.hintBtn.addEventListener('blur', () => {
        if (!appState.infoPinned && appState.infoOwner === ui.hintBtn) hideCardInfo();
      });
    }
    if (ui.tourChoiceStart) {
      ui.tourChoiceStart.addEventListener('click', () => {
        soundEngine.playClick();
        hideTourChoiceBar();
        startSpotlightTour();
      });
    }
    if (ui.tourChoicePlay) {
      ui.tourChoicePlay.addEventListener('click', () => {
        soundEngine.playClick();
        hideTourChoiceBar();
        markTourSeen();
      });
    }
    if (ui.hintInfoBtn) {
      bindDisclosureTrigger(
        ui.hintInfoBtn,
        () => {
          if (!kernel.S || (kernel.S.boss && kernel.S.boss.active)) return null;
          return buildAskMattDisclosurePayload(getViewModel(kernel.S, appState.currentLocale));
        },
        { type: 'ask-matt-info' },
      );
    }
    if (ui.moveHistorySummary && ui.moveHistoryDetails) {
      ui.moveHistorySummary.addEventListener('click', () => {
        if (!isDesktopAnchoredInspector() || !kernel.S) return;
        const willOpen = !ui.moveHistoryDetails.open;
        if (willOpen) {
          const payload = buildMoveHistoryDisclosurePayload(getViewModel(kernel.S, appState.currentLocale));
          if (payload) {
            soundEngine.playClick();
            showCustomInfo(payload, ui.moveHistorySummary, { pin: true, anchorMeta: { type: 'move-history' } });
          }
        } else if (appState.infoAnchorMeta && appState.infoAnchorMeta.type === 'move-history') {
          hideCardInfo();
        }
      });
    }
    for (const [el, type] of [
      [ui.missionCapricePill, 'caprice'],
      [ui.missionNoisySpecPill, 'noisy-spec'],
      [ui.dilemmaBanner, 'dilemma'],
      [ui.missionRankPill, 'rank'],
      [ui.shelfPrepBadge, 'prep'],
      [ui.shelfDebtBadge, 'debt'],
      [ui.missionPersonaPill, 'persona'],
      [ui.missionCheckShiftPill, 'check-shift'],
      [ui.cleanRunPill, 'clean-run'],
      [ui.missionScalePill, 'scale'],
      [ui.missionDetails, 'brief'],
      [ui.handQueuePill, 'hand-queue'],
      [ui.phaseTreeTrigger, 'phase-tree'],
    ]) {
      if (!el) continue;
      bindDisclosureTrigger(
        el,
        () => {
          if (!kernel.S) return null;
          const res = resolveCustomDisclosureFromMeta({ type }, getViewModel(kernel.S, appState.currentLocale));
          return res ? res.payload : null;
        },
        { type },
      );
    }
    ui.tourPrev.addEventListener('click', () => advanceTourStep(-1));
    ui.tourNext.addEventListener('click', () => advanceTourStep(1));
    ui.tourSkip.addEventListener('click', () => { soundEngine.playClick(); closeSpotlightTour(); });
    window.addEventListener('scroll', () => {
      if (appState.activeTour) positionTourElements();
      coord.syncArtStageSnapshot();
    }, { passive: true });
    window.addEventListener('resize', () => {
      if (appState.activeTour) {
        syncTourMobileShelfForStep(appState.activeTour.steps[appState.activeTour.currentIdx]);
        const step = appState.activeTour.steps[appState.activeTour.currentIdx];
        if (step) ui.tourText.textContent = resolveTourStepText(step);
        positionTourElements();
      }
      if (appState.activeModal === 'guide') coord.updateGuideScrollHint();
      const nowMobile = window.innerWidth <= 780;
      if (nowMobile !== appState.lastWasMobileViewport) {
        appState.lastWasMobileViewport = nowMobile;
        if (!coord.usesCardConfirmation()) appState.mobileFocusedAction = null;
        appState.mobileCommitInFlight = false;
        appState.pendingRetroReplaceChoice = null;
        coord.closeMobileSheet({ clearRetro: true, restoreFocus: false });
        coord.clearStackHoverPreview();
        hideCardInfo();
        const prevActive = document.activeElement;
        const prevBookAttr = prevActive instanceof HTMLElement ? (prevActive.dataset?.book || '') : '';
        if (kernel.S) coord.syncDOM();
        if (appState.activeTour) positionTourElements();
        let restoreTarget = (
          prevActive instanceof HTMLElement
          && prevActive.isConnected
          && !prevActive.disabled
          && !prevActive.closest('[hidden]')
          && !prevActive.closest('[inert]')
        ) ? prevActive : null;
        if (!restoreTarget && prevBookAttr) {
          const activeDlg = coord.getActiveDialogEl();
          if (activeDlg) {
            const matches = [...activeDlg.querySelectorAll(`[data-book="${CSS.escape(prevBookAttr)}"]`)];
            restoreTarget = matches.find((el) => el.offsetParent) || matches[0] || null;
          }
        }
        if (restoreTarget) {
          restoreTarget.focus({ preventScroll: true });
        }
      }
    });
    window.addEventListener('scroll', () => {
      if (appState.activeTour) positionTourElements();
    }, true);
    ui.missionPortrait.addEventListener('click', () => handleMattPortraitPoke(ui.missionPortrait));
    ui.newsPortrait.addEventListener('click', () => handleMattPortraitPoke(ui.newsPortrait));
    if (ui.botZonePill) {
      bindDisclosureTrigger(
        ui.botZonePill,
        () => (kernel.S ? buildStatDisclosurePayload('zone', getViewModel(kernel.S, appState.currentLocale)) : null),
        { type: 'stat', id: 'zone' },
      );
    }
    ui.mobileToast.addEventListener('click', () => {
      if (ui.mobileToast.dataset.persistent === '1') return;
      hideMobileToast();
    });
    if (ui.cardInfo) {
      ui.cardInfo.addEventListener('focusout', (e) => {
        if (!appState.infoPinned || ui.cardInfo.hidden || appState.pointerDownInCardInfo) return;
        const nextTarget = e.relatedTarget;
        if (!nextTarget) return;
        if (ui.cardInfo.contains(nextTarget)) return;
        if (nextTarget.closest && nextTarget.closest('[data-ga-locale-switch]')) return;
        const activeSheet = coord.getActiveMobileSheetEl();
        if (activeSheet && activeSheet.contains(nextTarget)) return;
        hideCardInfo({ restoreFocus: false });
      });
    }
  }

  function isInFreeRunMap() {
    return Boolean(kernel.S && kernel.S.run && kernel.S.run.active && kernel.S.run.phase === 'map');
  }

  function toggleAskMatt() {
    if (appState.activeModal !== null || appState.activeComic !== null || appState.activeTour !== null || G.status() !== 'playing' || coord.hasBlockingModalOpen()) return;
    if (isInFreeRunMap()) {
      hideCardInfo();
      appState.hintData = appState.hintData && appState.hintData.isMapHint ? null : { isMapHint: true };
      if (appState.hintData) soundEngine.playCue('good');
      else soundEngine.playClick();
      coord.syncDOM();
      return;
    }
    appState.activeMattPokeIndex = null;
    const isBossActive = Boolean(kernel.S && kernel.S.boss && kernel.S.boss.active);

    if (isBossActive) {
      if (!appState.hintData) {
        const hint = requestHint(kernel.S, appState.currentLocale, {
          level: 1,
          record: !appState.hintCountedThisTurn,
          allowHijack: true,
        });
        appState.hintData = hint;
        if (hint && hint.isHijack) {
          soundEngine.playCue('bad');
        } else {
          if (!appState.hintCountedThisTurn) {
            appState.hintsUsed += 1;
            appState.runHintsUsed += 1;
            appState.hintCountedThisTurn = true;
          }
          soundEngine.playCue('good');
        }
      } else if (appState.hintData.level === 1 && !appState.hintData.isHijack) {
        appState.hintData = requestHint(kernel.S, appState.currentLocale, { level: 2, record: !appState.directHintCountedThisTurn });
        appState.directHintCountedThisTurn = true;
        soundEngine.playCue('good');
      } else {
        appState.hintData = null;
        soundEngine.playClick();
      }
      coord.syncDOM();
      return;
    }

    if (!appState.hintData) {
      appState.hintData = requestHint(kernel.S, appState.currentLocale, { level: 1, record: !appState.hintCountedThisTurn });
      if (!appState.hintCountedThisTurn) {
        appState.hintsUsed += 1;
        appState.runHintsUsed += 1;
        appState.hintCountedThisTurn = true;
        coord.persistActiveState();
      }
      soundEngine.playCue('good');
    } else if (appState.hintData.level === 1 && !appState.hintData.checkShiftBlocked) {
      const nextHint = requestHint(kernel.S, appState.currentLocale, { level: 2, record: !appState.directHintCountedThisTurn });
      appState.hintData = nextHint;
      if (nextHint.actionId && nextHint.level === 2 && !nextHint.checkShiftBlocked) {
        appState.directHintCountedThisTurn = true;
        coord.persistActiveState();
        soundEngine.playCue('good');
      } else {
        soundEngine.playClick();
      }
    } else {
      appState.hintData = null;
      soundEngine.playClick();
    }
    coord.syncDOM();
    if (appState.hintData) coord.triggerOverlayAnim(ui.newsStamp, 'is-reviewed', 660);
  }

  function restorePinnedInfoAfterLocaleSwitch(prevPinnedInfo) {
    if (!prevPinnedInfo || appState.activeModal || appState.activeComic || appState.activeTour) return;
    if (prevPinnedInfo.actId) {
      let refreshedAnchor = null;
      if (prevPinnedInfo.anchorMeta.type === 'cascade') {
        if (ui.newsCascade && !ui.newsCascade.hidden) {
          refreshedAnchor = [...ui.newsCascade.querySelectorAll('button[data-cascade-id]')]
            .find((b) => b.dataset.cascadeId === prevPinnedInfo.anchorMeta.id) || null;
        }
      } else if (prevPinnedInfo.anchorMeta.type === 'mobile-dock-info' && ui.mobileConfirmInfo && !ui.mobileConfirmDock.hidden) {
        refreshedAnchor = ui.mobileConfirmInfo;
      } else if (prevPinnedInfo.anchorMeta.type === 'card-trigger') {
        const cardBtn = [
          ...ui.handCards.querySelectorAll('[data-ga-action]'),
          ...ui.boundaryControls.querySelectorAll('[data-ga-action]'),
        ].find((b) => b.dataset.gaAction === prevPinnedInfo.anchorMeta.id);
        refreshedAnchor = cardBtn && cardBtn.parentElement
          ? cardBtn.parentElement.querySelector('.c-info-trigger')
          : null;
      }
      if (refreshedAnchor) {
        showCardInfo(prevPinnedInfo.actId, refreshedAnchor, { pin: true });
      }
    } else if (kernel.S) {
      const refreshed = resolveCustomDisclosureFromMeta(prevPinnedInfo.anchorMeta, getViewModel(kernel.S, appState.currentLocale));
      if (refreshed) {
        showCustomInfo(refreshed.payload, refreshed.anchor, { pin: true, anchorMeta: prevPinnedInfo.anchorMeta });
      }
    }
  }

  return {
    advanceTourStep,
    armSuppressHover,
    attachHoverTip,
    bindDisclosureTrigger,
    buildActionForecast,
    buildAskMattDisclosurePayload,
    buildCheckShiftDisclosurePayload,
    buildCleanRunDisclosurePayload,
    buildDebtDisclosurePayload,
    buildDenisHackDisclosurePayload,
    buildHandQueueDisclosurePayload,
    buildMemoryGuide,
    buildMoveHistoryDisclosurePayload,
    buildNoisySpecDisclosurePayload,
    buildPersonaDisclosurePayload,
    buildPrepDisclosurePayload,
    buildRankDisclosurePayload,
    buildRunMapFilesDisclosurePayload,
    buildRunMapGuardrailsDisclosurePayload,
    buildScaleDisclosurePayload,
    buildShelfChipDisclosurePayload,
    buildShelfItemDisclosurePayload,
    buildShelfTrackDisclosurePayload,
    buildStackBlockDisclosurePayload,
    buildStatDisclosurePayload,
    canRunBoardTour,
    canUseHoverTooltip,
    closeSpotlightTour,
    createInfoTriggerButton,
    formatBudgetForecast,
    getRetroChipRarityBadge,
    getTourSteps,
    handleMattPortraitPoke,
    hideCardInfo,
    hideMobileToast,
    hideTourChoiceBar,
    isDesktopAnchoredInspector,
    isInFreeRunMap,
    isInfoToggleTrigger,
    isTouchPrimary,
    maybeReleaseSuppressHover,
    maybeShowMobileToast,
    positionCardInfo,
    positionTourElements,
    predictActionContextPreview,
    rebindPinnedInfoAnchor,
    renderCascadeChips,
    renderClearSummary,
    renderMattPokeIntoNews,
    renderTourStep,
    resolveCustomDisclosureFromMeta,
    restorePinnedInfoAfterLocaleSwitch,
    restoreTourMobileShelf,
    shouldAutoStartSpotlightTour,
    shouldOfferTourChoice,
    showCardInfo,
    showCustomInfo,
    showLazyLoadErrorToast,
    showNoticeToast,
    showTourChoiceBar,
    showTrophyToast,
    startSpotlightTour,
    syncJitCuesOnView,
    toggleAskMatt,
    toggleCustomInfo,
    bindListeners,
  };
}
