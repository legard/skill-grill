// Board renderer: syncDOM, renderDeck, More drawer (DocumentFragment), flask proportions & preview, mobile sheets/confirm dock.

import GAME_RULES, {
  DIAGNOSE_FIX_HOURS,
  INTRODUCES,
  PERSONAS,
  TROPHIES,
  buildDeadline,
  buildDuelBannerData,
  getModePolicy,
  getViewModel,
  setSettings,
} from './rules.js';
import {
  codexEntryForAction,
  getCodexCardArtPath,
  normalizeSkillId,
} from './codex.js';
import {
  soundEngine,
} from './sound.js';
import {
  normalizeDailyDate,
} from './daily.js';
import {
  formatDate,
  formatTokens,
  formatUnit,
} from './i18n/plural.js';
import {
  deskProp,
} from './game-feel.js';
import {
  getHandForecastMap,
} from './forecast.js';
import {
  BOUNDARY_HOTKEY,
  CARD_META,
  INTRO_EFFECTS,
  computeFeedbackTone,
  escapeHtml,
  getRetroCardArtFile,
  getTodayDateStr,
  isMainCampaignState,
  normalizeLegacyScenarioIntro,
  setHtmlIfChanged,
  setTextIfChanged,
  shelfArtwork,
  shelfStatusGlyph,
  stripTouchHotkeyHints,
  supportsCodexProgression,
  toSafeNonNegInt,
} from './ui-shared.js';

export function createBoardUi({ ui, appState, kernel, G, t, coord }) {
  const $ = (sel) => document.querySelector(sel);

  function getReturnFocusSelector(el) {
    if (!(el instanceof HTMLElement)) return null;
    if (el.id) return `#${CSS.escape(el.id)}`;
    const gaAct = el.dataset && el.dataset.gaAction;
    if (gaAct) return `.playing-card[data-ga-action="${CSS.escape(gaAct)}"]`;
    return null;
  }

  function isMobileM2Viewport() {
    return window.innerWidth <= 780;
  }

  function usesCardConfirmation() {
    return isMobileM2Viewport() || (ui.stage.dataset.focusedTable === '1' && coord.isTouchPrimary());
  }

  function isMobileLandscapeViewport() {
    return window.innerWidth > 780 && window.innerWidth <= 960 && window.innerHeight <= 460;
  }

  function getActiveMobileSheetEl() {
    if (!appState.activeMobileSheet || !isMobileM2Viewport()) return null;
    if (appState.activeMobileSheet === 'boundaries') return ui.phaseTray;
    if (appState.activeMobileSheet === 'stack') return ui.stackBlocksSheetWrap;
    if (appState.activeMobileSheet === 'retro') return ui.retroSalvageBar;
    return null;
  }

  function clearMobileSheetInert() {
    for (const [el, prevAriaHidden] of appState.mobileSheetInertEls.entries()) {
      el.inert = false;
      if (prevAriaHidden === null) {
        el.removeAttribute('aria-hidden');
      } else {
        el.setAttribute('aria-hidden', prevAriaHidden);
      }
    }
    appState.mobileSheetInertEls.clear();
    for (const sheet of [ui.phaseTray, ui.stackBlocksSheetWrap, ui.retroSalvageBar]) {
      if (!sheet) continue;
      sheet.removeAttribute('role');
      sheet.removeAttribute('aria-modal');
      sheet.removeAttribute('aria-labelledby');
      sheet.removeAttribute('aria-label');
    }
  }

  function syncMobileSheetInert({ focusSheet = false } = {}) {
    const activeDialog = coord.getActiveDialogEl();
    const sheetEl = activeDialog ? null : getActiveMobileSheetEl();
    clearMobileSheetInert();
    if (!sheetEl || !ui.stage) return;

    sheetEl.setAttribute('role', 'dialog');
    sheetEl.setAttribute('aria-modal', 'true');
    if (appState.activeMobileSheet === 'boundaries') {
      if ($('#phase-heading')) sheetEl.setAttribute('aria-labelledby', 'phase-heading');
      else sheetEl.setAttribute('aria-label', t('phaseHeading'));
    } else if (appState.activeMobileSheet === 'stack') {
      if (ui.mobileStackSheetTitle) sheetEl.setAttribute('aria-labelledby', 'mobile-stack-sheet-title');
      else sheetEl.setAttribute('aria-label', t('stackTitle'));
    } else if (appState.activeMobileSheet === 'retro') {
      if ($('#rsb-sheet-title')) {
        sheetEl.setAttribute('aria-labelledby', 'rsb-sheet-title');
      } else {
        const view = kernel.S ? getViewModel(kernel.S, appState.currentLocale) : null;
        const cur = (view && view.synergies) ? view.synergies.length : 4;
        const max = (view && view.maxRetroSlots) || 4;
        sheetEl.setAttribute('aria-label', t('mobileRetroSheetTitle', { cur, max }));
      }
    }

    const keepRoots = [sheetEl, ui.cardInfo, ui.localeBtn].filter(Boolean);
    const keepAncestors = new Set();
    for (const root of keepRoots) {
      let cur = root;
      while (cur && cur !== ui.stage) {
        keepAncestors.add(cur);
        cur = cur.parentElement;
      }
    }
    const visitedParents = new Set();
    for (const root of keepRoots) {
      let cur = root;
      while (cur && cur !== ui.stage) {
        const parent = cur.parentElement;
        if (parent && !visitedParents.has(parent)) {
          visitedParents.add(parent);
          for (const child of parent.children) {
            if (keepAncestors.has(child)) continue;
            if (child.hidden || child.inert) continue;
            if (child === ui.mobileSheetBackdrop || child === ui.modalBackdrop) continue;
            if (child.tagName === 'CANVAS' || child.classList.contains('shift-lamp-beam')) continue;
            appState.mobileSheetInertEls.set(child, child.getAttribute('aria-hidden'));
            child.inert = true;
            child.setAttribute('aria-hidden', 'true');
          }
        }
        cur = parent;
      }
    }

    const activeEl = document.activeElement;
    const focusInsideAllowed = Boolean(
      activeEl
      && (sheetEl.contains(activeEl) || (ui.cardInfo && ui.cardInfo.contains(activeEl)) || activeEl === ui.localeBtn),
    );
    if (focusSheet || !focusInsideAllowed) {
      const focusables = coord.getFocusableIn(sheetEl);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      }
    }
  }

  function openMobileSheet(mode) {
    if (!isMobileM2Viewport()) return;
    if (!mode) {
      closeMobileSheet();
      return;
    }
    if (!appState.activeMobileSheet && document.activeElement instanceof HTMLElement) {
      appState.mobileSheetReturnFocus = document.activeElement;
      appState.mobileSheetReturnSelector = getReturnFocusSelector(document.activeElement);
    }
    appState.activeMobileSheet = mode;
    ui.stage.dataset.mobileSheet = mode;
    if (ui.mobileSheetBackdrop) ui.mobileSheetBackdrop.hidden = false;
    if (ui.mobilePhaseTrigger) ui.mobilePhaseTrigger.setAttribute('aria-expanded', String(mode === 'boundaries'));
    if (ui.mobileFlaskOpener) ui.mobileFlaskOpener.setAttribute('aria-expanded', String(mode === 'stack'));
    const retroTrig = $('#mobile-retro-sheet-trigger');
    if (retroTrig) retroTrig.setAttribute('aria-expanded', String(mode === 'retro'));
    if (ui.mobilePhaseClose) ui.mobilePhaseClose.hidden = mode !== 'boundaries';
    if (ui.mobileStackSheetHead) ui.mobileStackSheetHead.hidden = mode !== 'stack';
    if (mode === 'stack' && ui.mobileStackSheetTitle && kernel.S) {
      const view = getViewModel(kernel.S, appState.currentLocale);
      ui.mobileStackSheetTitle.textContent = `${t('stackTitle')} (${view.resources.tokensLabel})`;
    }
    syncMobileSheetInert({ focusSheet: true });
  }

  function closeMobileSheet({ clearRetro = true, restoreFocus = true } = {}) {
    const prev = appState.activeMobileSheet;
    if (!prev) return;
    if (prev === 'retro' && clearRetro && appState.pendingRetroReplaceChoice) {
      appState.pendingRetroReplaceChoice = null;
    }
    appState.activeMobileSheet = null;
    delete ui.stage.dataset.mobileSheet;
    if (ui.mobileSheetBackdrop) ui.mobileSheetBackdrop.hidden = true;
    if (ui.mobilePhaseTrigger) ui.mobilePhaseTrigger.setAttribute('aria-expanded', 'false');
    if (ui.mobileFlaskOpener) ui.mobileFlaskOpener.setAttribute('aria-expanded', 'false');
    const retroTrig = $('#mobile-retro-sheet-trigger');
    if (retroTrig) retroTrig.setAttribute('aria-expanded', 'false');
    if (ui.mobilePhaseClose) ui.mobilePhaseClose.hidden = true;
    if (ui.mobileStackSheetHead) ui.mobileStackSheetHead.hidden = true;
    clearMobileSheetInert();
    const savedEl = appState.mobileSheetReturnFocus;
    const savedSel = appState.mobileSheetReturnSelector;
    appState.mobileSheetReturnFocus = null;
    appState.mobileSheetReturnSelector = null;
    if (restoreFocus && !coord.getActiveDialogEl()) {
      const isFocusableCandidate = (el) => Boolean(
        el
        && el.isConnected
        && !el.disabled
        && !el.closest('[hidden]')
        && !el.closest('[inert]'),
      );
      let returnTarget = isFocusableCandidate(savedEl)
        ? savedEl
        : (savedSel ? document.querySelector(savedSel) : null);
      if (!isFocusableCandidate(returnTarget) && prev === 'retro') {
        returnTarget = document.getElementById('mobile-retro-sheet-trigger');
      }
      if (isFocusableCandidate(returnTarget)) {
        returnTarget.focus({ preventScroll: true });
      }
    }
  }

  function syncMobileFocusVisuals() {
    const focusId = appState.mobileFocusedAction ? appState.mobileFocusedAction.id : '';
    const focusType = appState.mobileFocusedAction ? appState.mobileFocusedAction.type : '';
    if (ui.handCards) {
      ui.handCards.querySelectorAll('.playing-card').forEach((cardEl) => {
        const active = Boolean((focusType === 'card' || focusType === 'boundary' || focusType === 'retro') && cardEl.dataset.gaAction === focusId);
        cardEl.classList.toggle('is-mobile-focused', active);
      });
    }
    if (ui.moreDrawer) {
      ui.moreDrawer.querySelectorAll('.more-item-btn').forEach((itemEl) => {
        const active = Boolean((focusType === 'card' || focusType === 'boundary') && itemEl.dataset.gaAction === focusId);
        itemEl.classList.toggle('is-mobile-focused', active);
      });
    }
    if (ui.mobileClearSelect) {
      ui.mobileClearSelect.classList.toggle('is-selected', Boolean(focusType === 'boundary' && focusId === 'clear'));
    }
    if (ui.denisHackPocket) {
      const dBtn = ui.denisHackPocket.querySelector('.denis-hack-btn');
      if (dBtn) dBtn.classList.toggle('is-mobile-focused', Boolean(focusType === 'denis' && focusId === 'denis_hack'));
    }
  }

  function resolveMobileFocusInfo(view) {
    if (!appState.mobileFocusedAction || !view) return null;
    const { type, id } = appState.mobileFocusedAction;
    const { mission, actions } = view;
    if (type === 'boundary') {
      const b = (actions.boundaries || []).find((x) => x.id === id)
        || (actions.focused || []).find((x) => x.id === id)
        || (actions.moreBoundaries || []).find((x) => x.id === id);
      if (!b || b.affordable === false || b.unaffordable) return null;
      if (mission.retroWindow && id === 'clear') {
        const retroLabel = coord.getRetroClearLabel(mission);
        const isSkip = Boolean(mission.retroCleared || !(mission.retroChoices && mission.retroChoices.length));
        return {
          id: 'clear',
          cmd: b.cmd || '/clear',
          desc: isSkip ? t('notice_retro_skip') : t('notice_retro_clear_to_log'),
          forecast: { zone: isSkip ? 'dumb' : 'risk', text: retroLabel },
          hasInfo: Boolean(appState.dict.learn_clear_when),
        };
      }
      return {
        id: b.id,
        cmd: b.cmd || `/${b.id}`,
        desc: (view.policy && view.policy.focusedTable && b.focusLabel) ? b.focusLabel : (b.label || t(`act_${b.id}_ru`)),
        forecast: coord.buildActionForecast(b.id) || (id === 'clear' ? { zone: 'smart', text: t('mobileClearForecast') } : null),
        hasInfo: Boolean(appState.dict[`learn_${normalizeSkillId(b.id)}_when`]),
      };
    }
    if (type === 'denis' && id === 'denis_hack') {
      const hack = !mission.retroWindow ? view.denisHack : null;
      if (!hack) return null;
      return {
        id: 'denis_hack',
        cmd: hack.cmd,
        desc: `${hack.title} · ${hack.costText}`,
        forecast: coord.buildActionForecast('denis_hack'),
        hasInfo: true,
      };
    }
    if (type === 'retro' && mission.retroWindow) {
      const retroList = (actions.retro || []).filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip');
      const act = retroList.find((a) => a.id === id);
      if (!act || act.unaffordable) return null;
      let cmd = act.cmd;
      let desc = act.label || '';
      const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
      if (act.id === 'retro-a' || act.id === 'retro-b' || act.id === 'retro-c') {
        const cIdx = act.id === 'retro-c' ? 2 : (act.id === 'retro-b' ? 1 : 0);
        const chip = (mission.retroChoices || [])[cIdx];
        if (chip) {
          if (isCampaignRetro) {
            cmd = chip.envFile ? `${chip.envFile} · ${chip.name}` : `/retro · ${chip.name}`;
            desc = view.project && mission.scenarioId === 'wh-flaky-bug' ? chip.principle + ' ' + chip.effect : chip.effect || '';
            return {
              id: act.id,
              cmd,
              desc,
              forecast: null,
              hasInfo: true,
            };
          }
          cmd = `/retro · ${chip.name}`;
          const rawEffect = chip.effect || '';
          const isCursed = chip.rarity === 'cursed' || Boolean(chip.cursed);
          desc = (isCursed && chip.tradeoff && chip.benefit)
            ? `⚠ ${chip.tradeoff} · ${chip.benefit}`
            : rawEffect;
          return {
            id: act.id,
            cmd,
            desc,
            forecast: isCursed ? { zone: 'dumb', text: t('synergyCursedBadge') } : null,
            hasInfo: true,
          };
        }
      } else if (act.id === 'retro-log') {
        cmd = t('retroLogCmd');
        desc = t('retroLogEffect');
      }
      return {
        id: act.id,
        cmd,
        desc,
        forecast: null,
        hasInfo: Boolean(appState.dict[`learn_${normalizeSkillId(act.id)}_when`]),
      };
    }
    if (type === 'card' && !mission.retroWindow) {
      const focusedPool = Array.isArray(actions.focused)
        ? [...actions.focused, ...(actions.moreSkills || []), ...(actions.moreBoundaries || [])]
        : ((Array.isArray(actions.skillSlots) && actions.skillSlots.length ? actions.skillSlots : actions.skills) || []);
      const act = focusedPool.find((a) => a && !a.empty && a.id === id);
      if (!act) return null;
      const baseId = act.baseId || (String(act.id).startsWith('wayfinder_pick_') ? 'wayfinder' : act.id);
      return {
        id: act.id,
        cmd: act.cmd,
        desc: (view.policy && view.policy.focusedTable && act.focusLabel) ? act.focusLabel : (act.label || t(`act_${baseId}_ru`)),
        forecast: coord.buildActionForecast(act.id),
        hasInfo: Boolean(appState.dict[`learn_${normalizeSkillId(baseId)}_when`]),
        unaffordable: Boolean(act.unaffordable),
      };
    }
    return null;
  }

  function renderMobileConfirmDock(view) {
    if (!ui.mobileConfirmDock) return;
    const isBoss = Boolean(view && view.boss && view.boss.active);
    const inRunMap = Boolean(view && view.run && view.run.active && view.run.phase === 'map');
    const showDock = Boolean(view && usesCardConfirmation() && (isMobileM2Viewport() || appState.mobileFocusedAction)
      && !isBoss && !inRunMap && view.status === 'playing');
    ui.mobileConfirmDock.hidden = !showDock;
    ui.stage.classList.toggle('has-mobile-dock', showDock);
    if (!showDock) {
      ui.stage.style.removeProperty('--m2-dock-space');
      ui.stage.style.removeProperty('--m2-dock-total-h');
      ui.mobileConfirmDock.classList.remove('is-active');
      syncMobileFocusVisuals();
      return;
    }
    ui.stage.style.setProperty('--m2-dock-space', '112px');
    requestAnimationFrame(() => {
      if (!ui.mobileConfirmDock || ui.mobileConfirmDock.hidden) return;
      const measured = Math.ceil(ui.mobileConfirmDock.getBoundingClientRect().height || 0);
      if (measured > 0) {
        ui.stage.style.setProperty('--m2-dock-total-h', `${Math.max(56, measured)}px`);
      }
    });

    const resolved = resolveMobileFocusInfo(view);
    if (!resolved) {
      appState.mobileFocusedAction = null;
      ui.mobileConfirmDock.classList.remove('is-active');
      if (ui.mcdIdle) {
        ui.mcdIdle.hidden = false;
        ui.mcdIdle.textContent = appState.moreDrawerOpen ? t('mobileMoreIdle') : t('mobileConfirmIdle');
        const prep = view.mission?.prepProgress;
        if (view.mission?.tutorial && prep && !view.mission.retroWindow) {
          const progress = document.createElement('strong');
          progress.textContent = t('shelfPrepBadge', prep);
          ui.mcdIdle.prepend(progress);
        }
      }
      if (ui.mcdActive) ui.mcdActive.hidden = true;
      syncMobileFocusVisuals();
      return;
    }

    ui.mobileConfirmDock.classList.add('is-active');
    ui.mobileConfirmDock.classList.toggle('show-clear-preview',Boolean(resolved.forecast?.clearSummary));
    if (ui.mcdIdle) ui.mcdIdle.hidden = true;
    if (ui.mcdActive) ui.mcdActive.hidden = false;
    if (ui.mcdCmd) ui.mcdCmd.textContent = resolved.cmd;
    if (ui.mcdForecast) {
      if (resolved.forecast && resolved.forecast.text) {
        ui.mcdForecast.hidden = false;
        ui.mcdForecast.textContent = resolved.forecast.text;
        ui.mcdForecast.className = `mcd-forecast is-${resolved.forecast.zone || 'smart'}`;
      } else {
        ui.mcdForecast.hidden = true;
        ui.mcdForecast.textContent = '';
      }
    }
    if (ui.mcdDesc) {
      ui.mcdDesc.textContent = resolved.id === 'clear' && resolved.forecast?.lossWarning
        ? resolved.forecast.lossWarning : (resolved.desc || '');
    }
    coord.renderClearSummary(ui.mcdActive, ui.mcdForecast, ui.mcdDesc, resolved.forecast?.clearSummary);
    if (ui.mobileConfirmPlay) {
      if (resolved.unaffordable) {
        ui.mobileConfirmPlay.textContent = t('mobileConfirmNoHours');
        ui.mobileConfirmPlay.removeAttribute('aria-label');
      } else {
        const fullPlayLabel = t('mobileConfirmPlay', { cmd: resolved.cmd });
        const shortPlayLabel = t('mobileConfirmPlay', { cmd: '' }).trim();
        ui.mobileConfirmPlay.textContent = shortPlayLabel || fullPlayLabel;
        ui.mobileConfirmPlay.setAttribute('aria-label', fullPlayLabel);
      }
      ui.mobileConfirmPlay.disabled = appState.mobileCommitInFlight || Boolean(resolved.unaffordable);
    }
    if (ui.mobileConfirmCancel) {
      const cancelLabel = t('mobileConfirmCancel');
      ui.mobileConfirmCancel.hidden = false;
      ui.mobileConfirmCancel.textContent = '✕';
      ui.mobileConfirmCancel.setAttribute('aria-label', cancelLabel);
      ui.mobileConfirmCancel.title = cancelLabel;
    }
    if (ui.mobileConfirmInfo) {
      ui.mobileConfirmInfo.textContent = t('mobileConfirmInfo');
      ui.mobileConfirmInfo.hidden = !resolved.hasInfo;
      const isExpanded = Boolean(appState.infoPinned && appState.infoOwner === ui.mobileConfirmInfo && !ui.cardInfo.hidden);
      ui.mobileConfirmInfo.setAttribute('aria-expanded', String(isExpanded));
    }
    syncMobileFocusVisuals();
  }

  function focusMobileAction(type, id) {
    if (!kernel.S || !usesCardConfirmation()) return;
    coord.hideCardInfo();
    if (appState.mobileFocusedAction && appState.mobileFocusedAction.type === type && appState.mobileFocusedAction.id === id) {
      appState.mobileFocusedAction = null;
      appState.mobileCommitInFlight = false;
      soundEngine.playClick();
      clearStackHoverPreview();
      renderMobileConfirmDock(getViewModel(kernel.S, appState.currentLocale));
      return;
    }
    appState.mobileFocusedAction = { type, id };
    appState.mobileCommitInFlight = false;
    soundEngine.playClick();
    showStackHoverPreview(id);
    renderMobileConfirmDock(getViewModel(kernel.S, appState.currentLocale));
  }

  function commitMobileFocusedAction() {
    if (appState.mobileCommitInFlight || !appState.mobileFocusedAction || !kernel.S) return;
    const { type, id } = appState.mobileFocusedAction;
    const view = getViewModel(kernel.S, appState.currentLocale);
    const resolved = resolveMobileFocusInfo(view);
    if (!resolved) {
      appState.mobileFocusedAction = null;
      renderMobileConfirmDock(view);
      return;
    }
    if (resolved.unaffordable) return;
    appState.mobileCommitInFlight = true;
    if (ui.mobileConfirmPlay) ui.mobileConfirmPlay.disabled = true;
    appState.mobileFocusedAction = null;
    coord.hideCardInfo();
    if (type === 'retro') {
      const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
      const shelfFull = Boolean(!isCampaignRetro && view.mission.retroWindow && (view.synergies || []).length >= (view.maxRetroSlots || 4));
      coord.selectRetroCard(id, shelfFull);
      appState.mobileCommitInFlight = false;
      return;
    }
    coord.stepAction(id);
    appState.mobileCommitInFlight = false;
  }

  function computeProportionalFlaskHeights(tokensList, availPx, gapPx = 4, scaleMax = 172, minBlkPx = 22) {
    const n = tokensList.length;
    if (!n || !(availPx > 20)) return [];
    const safeMin = Math.max(20, Number(minBlkPx) || 22);
    const sumK = tokensList.reduce((acc, k) => acc + Math.max(0, Number(k) || 0), 0);
    if (sumK <= 0) return tokensList.map(() => safeMin);
    const totalGaps = Math.max(0, n - 1) * gapPx;
    const targetTopPx = availPx * (sumK / scaleMax);
    const availBlocksPx = Math.max(n * safeMin, targetTopPx - totalGaps);
    const effMin = safeMin;
    const weights = tokensList.map((k) => Math.max(1, Number(k) || 1));
    const heights = new Array(n).fill(0);
    const fixed = new Array(n).fill(false);
    let remPx = availBlocksPx;
    for (let iter = 0; iter < n; iter++) {
      let remWeight = 0;
      for (let i = 0; i < n; i++) if (!fixed[i]) remWeight += weights[i];
      if (remWeight <= 0) break;
      let clampedAny = false;
      for (let i = 0; i < n; i++) {
        if (fixed[i]) continue;
        const h = (remPx * weights[i]) / remWeight;
        if (h < effMin - 0.01) {
          heights[i] = effMin;
          fixed[i] = true;
          remPx -= effMin;
          clampedAny = true;
        }
      }
      if (!clampedAny) {
        for (let i = 0; i < n; i++) {
          if (!fixed[i]) heights[i] = (remPx * weights[i]) / remWeight;
        }
        break;
      }
    }
    const rounded = heights.map((h) => Math.max(safeMin, Math.floor(h * 10) / 10));
    const totalRounded = rounded.reduce((a, b) => a + b, 0);
    if (totalRounded > availBlocksPx + 0.05 && totalRounded > 0) {
      const scale = availBlocksPx / totalRounded;
      return rounded.map((h) => Math.max(safeMin, Math.floor(h * scale * 10) / 10));
    }
    return rounded;
  }

  function syncFlaskProportions() {
    if (!ui.flaskTube || !ui.stackBlocks) return;
    const blocks = [...ui.stackBlocks.querySelectorAll('.stack-block')];
    if (window.innerWidth <= 780) {
      ui.stackBlocks.classList.remove('is-dense-stack');
      for (const b of blocks) b.style.removeProperty('--blk-px');
      if (ui.flaskGhost) {
        ui.flaskGhost.style.removeProperty('--ghost-px');
        ui.flaskGhost.style.removeProperty('--ghost-bottom-px');
        ui.flaskGhost.classList.remove('is-thin');
      }
      return;
    }
    const cs = getComputedStyle(ui.flaskTube);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    const padY = padTop + padBottom;
    const availPx = ui.flaskTube.clientHeight - padY;
    if (!(availPx > 20)) return;
    if (blocks.length) {
      const tokensList = blocks.map((b) => Number(b.dataset.tokensK) || 8);
      const sumK = tokensList.reduce((acc, k) => acc + Math.max(0, k), 0);
      const baseGapPx = 4;
      const targetTopPx = availPx * (sumK / 172);
      const needsDense = blocks.length > 1
        && (targetTopPx - (blocks.length - 1) * baseGapPx < blocks.length * 22);
      const effGapPx = needsDense ? 2 : baseGapPx;
      const heights = computeProportionalFlaskHeights(tokensList, availPx, effGapPx, 172, needsDense ? 20 : 22);
      const isDense = needsDense || heights.some((h) => h <= 22);
      ui.stackBlocks.classList.toggle('is-dense-stack', isDense);
      blocks.forEach((b, i) => {
        if (heights[i] > 0) b.style.setProperty('--blk-px', `${heights[i]}px`);
      });
    } else {
      ui.stackBlocks.classList.remove('is-dense-stack');
    }
    if (ui.flaskGhost && !ui.flaskGhost.hidden) {
      const rawCurK = Math.max(0, Number(ui.flaskGhost.dataset.curK) || 0);
      const rawNextK = Math.max(0, Number(ui.flaskGhost.dataset.nextK) || 0);
      const lowK = Math.min(172, Math.min(rawCurK, rawNextK));
      const highK = Math.min(172, Math.max(rawCurK, rawNextK));
      const bottomPx = Math.round((padBottom + availPx * (lowK / 172)) * 10) / 10;
      const rawSpanPx = availPx * ((highK - lowK) / 172);
      const ghostPx = Math.max(2, Math.floor(rawSpanPx * 10) / 10);
      ui.flaskGhost.style.setProperty('--ghost-bottom-px', `${bottomPx}px`);
      ui.flaskGhost.style.setProperty('--ghost-px', `${ghostPx}px`);
      ui.flaskGhost.classList.toggle('is-thin', ghostPx < 20);
    }
  }

  function showStackHoverPreview(actId) {
    if (!ui.stackZonePreview || !kernel.S) return;
    const S = kernel.S;
    const resetGhost = () => {
      if (ui.flaskGhost) {
        ui.flaskGhost.hidden = true;
        ui.flaskGhost.textContent = '';
        delete ui.flaskGhost.dataset.dir;
        delete ui.flaskGhost.dataset.zone;
      }
      if (ui.stackBlocks) {
        ui.stackBlocks.querySelectorAll('.stack-block.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
      }
      if (ui.flaskMiniBars) {
        ui.flaskMiniBars.querySelectorAll('.flask-mini-seg.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
      }
    };
    resetGhost();
    if (S.mission && S.mission.retroWindow) {
      ui.stackZonePreview.hidden = true;
      return;
    }
    const preview = coord.predictActionContextPreview(S, actId);
    if (!preview) {
      ui.stackZonePreview.hidden = true;
      return;
    }
    coord.glance(preview.zone);
    const curK = preview.curK;
    const paintGhost = (dir, deltaK, nextK, zoneId) => {
      if (!ui.flaskGhost) return;
      const absK = Math.abs(deltaK);
      const baseK = dir === 'remove' ? Math.max(0, nextK) : Math.max(0, curK);
      const bottomPct = Math.max(0, Math.min(88, (baseK / 172) * 100));
      const spanPct = Math.max(8, Math.min(44, (absK / 172) * 100));
      const clampedHeightPct = Math.max(8, Math.min(spanPct, 100 - bottomPct));
      ui.flaskGhost.style.setProperty('--ghost-k', String(Math.max(10, Math.min(44, absK))));
      ui.flaskGhost.style.setProperty('--ghost-bottom', `${bottomPct.toFixed(2)}%`);
      ui.flaskGhost.style.setProperty('--ghost-height', `${clampedHeightPct.toFixed(2)}%`);
      ui.flaskGhost.dataset.deltaK = String(absK);
      ui.flaskGhost.dataset.curK = String(Math.max(0, curK));
      ui.flaskGhost.dataset.nextK = String(Math.max(0, nextK));
      ui.flaskGhost.dataset.dir = dir;
      ui.flaskGhost.dataset.zone = zoneId;
      const sign = dir === 'remove' ? '−' : '+';
      ui.flaskGhost.innerHTML = `<span class="flask-ghost-label"><span class="ghost-delta">${sign}${absK}k</span><span class="ghost-after">→ ${nextK}k</span></span>`;
      ui.flaskGhost.hidden = false;
      syncFlaskProportions();
    };
    const markRemovableBlocks = (removedIds, removedAll) => {
      const removedSet = new Set(removedIds || []);
      if (ui.stackBlocks) {
        const blocks = [...ui.stackBlocks.querySelectorAll('.stack-block')];
        for (const b of blocks) {
          if (removedAll || (b.dataset.blockId && removedSet.has(b.dataset.blockId))) {
            b.classList.add('is-preview-remove');
          }
        }
      }
      if (ui.flaskMiniBars) {
        const segs = [...ui.flaskMiniBars.querySelectorAll('.flask-mini-seg')];
        const stack = Array.isArray(S.stack) ? S.stack : [];
        segs.forEach((seg, idx) => {
          const blk = stack[idx];
          if (removedAll || (blk && removedSet.has(blk.id))) {
            seg.classList.add('is-preview-remove');
          }
        });
      }
    };

    if (preview.stageChanged || preview.unchanged || preview.deltaK === 0) {
      ui.stackZonePreview.hidden = true;
      return;
    }

    if (preview.deltaK < 0) {
      if (actId === 'subagent') {
        const subNextK = preview.simulated ? preview.nextK : GAME_RULES.getSubagentNetAfterK(S);
        const clampedNextK = Math.max(0, Math.min(172, subNextK));
        const loK = Math.min(curK, clampedNextK);
        const hiK = Math.max(curK, clampedNextK);
        ui.stackZonePreview.style.left = `${Math.min(100, (loK / 172) * 100).toFixed(2)}%`;
        ui.stackZonePreview.style.width = `${Math.max(1.5, ((hiK - loK) / 172) * 100).toFixed(2)}%`;
        ui.stackZonePreview.dataset.zone = preview.zone;
        ui.stackZonePreview.hidden = false;
      } else {
        ui.stackZonePreview.hidden = true;
      }
      markRemovableBlocks(preview.removedIds, preview.removedAll);
      paintGhost('remove', curK - preview.nextK, preview.nextK, preview.zone);
      return;
    }

    const clampedNextK = Math.min(172, preview.nextK);
    const leftPct = Math.min(100, (curK / 172) * 100);
    const widthPct = Math.max(1.5, ((clampedNextK - curK) / 172) * 100);
    ui.stackZonePreview.style.left = `${leftPct.toFixed(2)}%`;
    ui.stackZonePreview.style.width = `${widthPct.toFixed(2)}%`;
    ui.stackZonePreview.dataset.zone = preview.zone;
    ui.stackZonePreview.hidden = false;
    paintGhost('add', preview.deltaK, preview.nextK, preview.zone);
  }

  function clearStackHoverPreview() {
    if (ui.stackZonePreview) ui.stackZonePreview.hidden = true;
    if (ui.flaskGhost) {
      ui.flaskGhost.hidden = true;
      ui.flaskGhost.textContent = '';
      delete ui.flaskGhost.dataset.dir;
      delete ui.flaskGhost.dataset.zone;
    }
    if (ui.stackBlocks) {
      ui.stackBlocks.querySelectorAll('.stack-block.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
    }
    if (ui.flaskMiniBars) {
      ui.flaskMiniBars.querySelectorAll('.flask-mini-seg.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
    }
  }

  function syncUnseenTrophiesUI() {
    const unlockedTrophyCount = TROPHIES.filter((tr) => coord.hasTrophy(tr.id)).length;
    const unseenTrophyCount = Array.isArray(appState.meta.unseenTrophies) ? appState.meta.unseenTrophies.length : 0;
    if (ui.pauseBtn) {
      ui.pauseBtn.classList.toggle('has-unseen-trophies', unseenTrophyCount > 0);
      if (unseenTrophyCount > 0) {
        ui.pauseBtn.dataset.unseenCount = String(unseenTrophyCount);
        ui.pauseBtn.setAttribute('aria-label', t('pauseUnseenAria', { n: unseenTrophyCount }));
      } else {
        delete ui.pauseBtn.dataset.unseenCount;
        ui.pauseBtn.removeAttribute('aria-label');
      }
    }
    if (ui.menuTrophiesBtn) {
      ui.menuTrophiesBtn.classList.toggle('has-unseen-trophies', unseenTrophyCount > 0);
      ui.menuTrophiesBtn.textContent = t('menuTrophiesBtn', { done: unlockedTrophyCount, total: TROPHIES.length });
    }
    if (ui.modesTrophiesBtn) {
      ui.modesTrophiesBtn.classList.toggle('has-unseen-trophies', unseenTrophyCount > 0);
      ui.modesTrophiesBtn.textContent = t('modesTrophiesBtn', { done: unlockedTrophyCount, total: TROPHIES.length });
      ui.modesTrophiesBtn.title = t('modesTrophiesTitle');
    }
  }

  function syncDOM(precomputedView = null) {
    const S = kernel.S;
    if (!S || appState.isBooting) return;
    appState.syncDomCount += 1;
    const view = precomputedView || getViewModel(S, appState.currentLocale);
    const { resources, shift, campaign, run, daily, boss, mission, bot, feedback, actions, stack, shelf, synergies } = view;
    const isDaily = Boolean(daily && daily.active);
    const isBoss = Boolean(boss && boss.active);
    const dailyStageNum = isDaily ? Math.min(daily.stagesCleared + 1, daily.totalStages) : 1;

    // Stage theme attributes: Day/Night shift + Context Zone + Run Map mode
    ui.stage.dataset.shift = shift.id;
    const friday = run.active ? run.day === 5 : !isDaily && campaign.stageNum >= 9;
    ui.stage.dataset.friday = friday ? '1' : '0';
    ui.stage.dataset.soot = (view.trail?.tornadoHits || 0) >= 2 ? '1' : '0';
    ui.stage.style.setProperty('--sunset', String(1 - resources.hoursLeft / Math.max(1, resources.hoursLimit)));
    ui.flaskTube.classList.toggle('is-warming', resources.contextK >= resources.smartMax * .8 && resources.zone.id !== 'dumb');
    ui.stage.dataset.zone = resources.zone.id;
    if (resources.zone.id !== 'risk') {
      for (const el of [ui.flaskLaserSmart, ui.flaskMarkSmart, ui.tickSmart, ui.stackSpace]) {
        if (el) el.classList.remove('is-risk-threshold-static');
      }
    }
    const isRunMapActive = Boolean(run.active && run.phase === 'map' && view.status === 'playing');
    ui.stage.classList.toggle('in-run-map', isRunMapActive);
    ui.stage.classList.toggle('in-boss-fight', isBoss);
    if (ui.inspectorRest) {
      ui.inspectorRest.hidden = isBoss || isRunMapActive;
    }
    document.documentElement.classList.toggle('in-boss-fight', isBoss);
    document.body.classList.toggle('in-boss-fight', isBoss);
    if (isBoss) {
      const bossPhaseStr = String(boss.phase || 1);
      ui.stage.dataset.bossPhase = bossPhaseStr;
      document.documentElement.dataset.bossPhase = bossPhaseStr;
    } else {
      delete ui.stage.dataset.bossPhase;
      delete document.documentElement.dataset.bossPhase;
    }
    ui.stage.classList.toggle('is-golden-bot', Boolean(appState.meta.goldenBot && coord.hasTrophy('survived_vibecode')));

    // Sync unseen trophies badge on #pause (Menu), #menu-trophies, and #modes-trophies-btn
    syncUnseenTrophiesUI();

    // Duel banner when opened via ?challenge=<base64> or ?duel=<base64> (bound strictly to matching seed+persona or date!)
    if (ui.duelBanner) {
      const pObj = appState.activeDuelChallenge
        ? PERSONAS.find((p) => p.id === (appState.activeDuelChallenge.personaId || 'default'))
        : null;
      const banner = buildDuelBannerData(appState.activeDuelChallenge, view, appState.currentLocale, {
        personaUnlocked: coord.isPersonaUnlocked(pObj),
      });
      ui.duelBanner.hidden = !banner.visible;
      if (banner.visible) {
        const titleHtml = banner.nickname
          ? escapeHtml(t('duelBannerTitleFrom', { name: '\u0000' })).replace('\u0000', () => `<bdi>${escapeHtml(banner.nickname)}</bdi>`)
          : escapeHtml(banner.title);
        const guestNoteHtml = banner.guestStreakNote
          ? `<span class="duel-goal-chip is-guest-note">${escapeHtml(banner.guestStreakNote)}</span>`
          : '';
        const goalsHtml = banner.goals
          ? `<span class="duel-goals-pair">`
            + `<span class="duel-goal-chip is-s-goal">${escapeHtml(banner.goals.sGoalText)}</span>`
            + `<span class="duel-goal-chip is-peer-goal">${escapeHtml(banner.goals.duelGoalText)}</span>`
            + guestNoteHtml
            + `</span>`
          : guestNoteHtml;
        ui.duelBanner.innerHTML = `<span>⚔️ <strong>${titleHtml}</strong> ${escapeHtml(banner.targetText)}</span>${goalsHtml}`;
      }
    }

    // 1. Top HUD (#mast)
    const isArchiveDaily = Boolean(
      isDaily && daily.dateStr && normalizeDailyDate(daily.dateStr) !== getTodayDateStr() && !daily.startedAsLiveToday
    );
    const dailyShortDate = isDaily && daily.dateStr
      ? formatDate(appState.currentLocale, daily.dateStr, { month: 'short', day: 'numeric' })
      : '';
    const dailyFullDate = isDaily && daily.dateStr
      ? formatDate(appState.currentLocale, daily.dateStr)
      : '';

    const withCaret = (label) => {
      const text = String(label || '').trim();
      return text.endsWith('▾') ? text : `${text} ▾`;
    };
    ui.modesBtn.classList.toggle('in-run', Boolean(run.active));
    ui.modesBtn.classList.toggle('in-daily', isDaily);
    if (isBoss) {
      ui.stageBadge.textContent = withCaret(t('boss_stage_badge'));
      ui.stageBadge.title = t('stageBadgeModesTitle');
      ui.stageBadge.classList.add('side-mode-badge');
      ui.shiftPill.textContent = t(boss.phase >= 2 ? 'boss_shift_pill_p2' : 'boss_shift_pill_p1');
    } else if (isDaily) {
      ui.stageBadge.textContent = withCaret(t('dailyBadge', { n: daily.dayNumber }));
      ui.stageBadge.title = t('stageBadgeModesTitle');
      ui.stageBadge.classList.add('side-mode-badge');
      ui.shiftPill.textContent = `🔥 ${dailyShortDate} · ${dailyStageNum}/${daily.totalStages} · ${shift.label}`;
    } else if (run.active) {
      ui.stageBadge.textContent = withCaret(run.isOvertime
        ? t('runBadgeOvertime', { n: run.day })
        : t('runBadgeDay', { n: run.day }));
      ui.stageBadge.title = t('stageBadgeModesTitle');
      ui.stageBadge.classList.add('side-mode-badge');
      ui.shiftPill.textContent = run.phase === 'map'
        ? `🗺 ${t('runMapSeed', { seed: run.seed })} · ${t('shiftMapSub')}`
        : shift.id === 'night'
          ? `☾ ${shift.label} · ${shift.subtitle}`
          : `☀ ${shift.label} · ${shift.subtitle}`;
    } else {
      ui.stageBadge.textContent = withCaret(t('stageBadgeCampaign', { n: campaign.stageNum, total: campaign.totalStages }));
      ui.stageBadge.title = t('stageBadgeTitle');
      ui.stageBadge.classList.remove('side-mode-badge');
      ui.shiftPill.textContent = shift.id === 'night'
        ? `☾ ${shift.label} · ${shift.subtitle}`
        : `☀ ${shift.label} · ${shift.subtitle}`;
    }
    ui.stageBadge.setAttribute('aria-description', ui.stageBadge.title);
    ui.shiftPill.title = ui.shiftPill.textContent;

    if (ui.archiveDayPill) {
      ui.archiveDayPill.hidden = !isArchiveDaily;
      if (isArchiveDaily) {
        ui.archiveDayPill.textContent = t('dailyArchiveHudBadge');
        ui.archiveDayPill.title = t('dailyArchiveHudNote', { date: dailyFullDate });
      }
    }

    if (ui.cleanRunPill) {
      const showCleanRun = Boolean(isBoss && boss && boss.hardcoreQualified);
      ui.cleanRunPill.hidden = !showCleanRun;
      if (showCleanRun) {
        coord.setDisclosurePillText(ui.cleanRunPill, t('cleanRunHudBadge'));
      }
    }

    const modePolicy = view.policy || getModePolicy(kernel.S);
    const showRepoHealth = Boolean(modePolicy && modePolicy.hasRepoHealth);
    const hasRankAndScore = Boolean(modePolicy && modePolicy.hasRankAndScore);
    const isFocusedTablePolicy = Boolean(modePolicy && modePolicy.focusedTable);
    const hasDesk = isMainCampaignState(S) && !(S.campaignStart > 1) && !appState.activeDuelChallenge;
    $('#menu-desk').hidden = !hasDesk;
    $('#end-desk').hidden = !hasDesk || view.status !== 'won';
    if (!hasDesk && coord.weekDesk.open) coord.weekDesk.close();
    ui.stage.dataset.focusedTable = isFocusedTablePolicy ? '1' : '0';
    ui.stage.dataset.modePolicy = modePolicy.id || 'ship_week_v3';
    if (appState.lastGuidePolicyId !== modePolicy.id) {
      coord.syncGuideForPolicy(modePolicy);
    }

    const isTouchUi = coord.isTouchPrimary() || window.innerWidth <= 780;
    const isRunMapHintMode = Boolean(!isBoss && run.active && run.phase === 'map' && view.status === 'playing');
    ui.hintBtn.setAttribute('aria-pressed', String(Boolean(appState.hintData)));
    ui.hintBtn.textContent = isBoss
      ? (!appState.hintData
        ? t(isTouchUi ? 'bossAskBotBtnTouch' : 'bossAskBotBtn')
        : appState.hintData.level === 1
          ? t('bossAskBotRevealBtn')
          : t('bossAskBotActive'))
      : isRunMapHintMode
        ? (appState.hintData && appState.hintData.isMapHint ? t('askMattActive') : t('askMattBtn'))
        : !appState.hintData
          ? t('askMattBtn')
          : appState.hintData.deadline ? t('askMattActive') : appState.hintData.checkShiftBlocked
            ? t('askMattCheckShiftLocked')
            : appState.hintData.level === 1
              ? (mission.checkShift ? t('askMattCheckShiftActive') : t(hasRankAndScore ? 'askMattRevealBtn' : 'askMattRevealBtnV2'))
              : t('askMattActive');
    const hintBtnUnavailable = run.active && run.phase !== 'stage' && run.phase !== 'map';
    ui.hintBtn.hidden = hintBtnUnavailable;
    ui.hintBtn.disabled = hintBtnUnavailable;
    if (!isBoss) {
      const hintTitleText = stripTouchHotkeyHints(
        isRunMapHintMode
          ? t('hintBtnTitleMap')
          : mission.checkShift
            ? (hasRankAndScore ? t('hintBtnTitleCheckShift') : t('hintBtnTitleCheckShiftV2'))
            : (hasRankAndScore ? t('hintBtnTitle') : t('hintBtnTitleV2')),
      );
      ui.hintBtn.title = hintTitleText;
      ui.hintBtn.setAttribute('aria-label', hintTitleText);
    } else {
      ui.hintBtn.removeAttribute('aria-label');
    }
    if (ui.hintInfoBtn) {
      ui.hintInfoBtn.hidden = isBoss || isRunMapHintMode || hintBtnUnavailable;
      ui.hintInfoBtn.disabled = hintBtnUnavailable;
    }

    // 3 Honest Resource Meters (2 in ship_week_v2 without Repo Health; 3 in roguelite_v1)
    const stageDrawerKey = `${modePolicy.id}:${campaign.stageNum}:${mission.scenarioId || ''}:${mission.retroWindow ? 1 : 0}`;
    if (stageDrawerKey !== appState.lastMoreDrawerStageKey) {
      appState.moreDrawerOpen = false;
      appState.lastMoreDrawerStageKey = stageDrawerKey;
    }
    const safeHealth = Math.max(0, Math.min(100, Math.round(Number(resources.repoHealth ?? 100) || 0)));
    const safeSmartMax = Math.max(40, Math.round(Number(resources.smartMax) || 100));
    const safeRiskMax = Math.max(safeSmartMax + 10, Math.round(Number(resources.riskMax) || 145));
    const safeContextK = Math.max(0, Math.round(Number(resources.contextK) || 0));
    const inRunMapNow = Boolean(!isBoss && run.active && run.phase === 'map' && view.status === 'playing');
    if (ui.phaseTray) {
      ui.phaseTray.hidden = Boolean(isFocusedTablePolicy && !isBoss && !inRunMapNow);
    }
    if (ui.phaseTreeTrigger) {
      ui.phaseTreeTrigger.hidden = Boolean(!isFocusedTablePolicy || isBoss || inRunMapNow);
    }
    const zoneLevel = resources.zone.id === 'dumb' ? 'danger' : resources.zone.id === 'risk' ? 'warn' : 'ok';
    const healthLevel = safeHealth <= 35 ? 'danger' : safeHealth <= 60 ? 'warn' : 'ok';
    const hoursLevel = (inRunMapNow || mission.retroWindow)
      ? 'ok'
      : (resources.hoursLeft <= 2 ? 'danger' : resources.hoursLeft <= 4 ? 'warn' : 'ok');
    const contextPct = Math.min(100, Math.round((safeContextK / 172) * 100));
    const zoneHudValue = resources.zone.id === 'smart'
      ? `${resources.tokensLabel} / ${safeSmartMax}k`
      : resources.zone.id === 'risk'
        ? `${resources.tokensLabel} / ${safeRiskMax}k`
        : `${resources.tokensLabel} > ${safeRiskMax}k`;
    const hoursDisplayVal = inRunMapNow ? t('hoursMapPlaceholder') : resources.hoursLabel;

    const urgent = hoursLevel === 'danger';
    let prop = null;
    if (hasDesk && isFocusedTablePolicy) {
      if (friday || urgent) {
        prop = { svg: deskProp(friday, urgent) };
      } else if (!S.stagesCleared) {
        prop = { svg: deskProp(false, false), item: 11 };
      } else if (appState.deskMod) {
        prop = appState.deskMod.deskMiniature(S, friday, urgent);
      } else {
        prop = { svg: deskProp(false, false), item: 11 };
        if (!appState.deskPrefetchFailed && !appState.deskModPromise) {
          coord.loadDeskMod().then(() => {
            appState.deskPrefetchFailed = false;
            if (kernel.S && !appState.isBooting) syncDOM();
          }).catch(() => {
            appState.deskPrefetchFailed = true;
          });
        }
      }
    }
    const deskLabel = escapeHtml(t('deskOpen'));
    ui.stats.hidden = isBoss;
    ui.stats.innerHTML =
      (prop
        ? `<button type="button" class="desk-shortcut" aria-label="${deskLabel}" title="${deskLabel}" aria-haspopup="dialog" aria-controls="week-desk">${prop.svg}</button>`
        : '')
      + `<button type="button" class="measure measure-hours info-disclosure-btn" data-stat-id="hours" data-ga-level="${hoursLevel}" aria-expanded="false" aria-controls="card-info">`
      + (!hasDesk && isFocusedTablePolicy ? deskProp(friday, urgent) : '')
      + `<div class="measure-head"><span class="measure-name">${escapeHtml(t(modePolicy.projectHistory ? 'workBudget' : isFocusedTablePolicy ? 'meterHoursStage' : 'meterHours'))}</span><span class="measure-val">${escapeHtml(hoursDisplayVal)}</span></div>`
      + `</button>`
      + (showRepoHealth
        ? `<button type="button" class="measure info-disclosure-btn" data-stat-id="health" data-ga-level="${healthLevel}" aria-expanded="false" aria-controls="card-info">`
          + `<div class="measure-head"><span class="measure-name">${escapeHtml(t('meterRepoHealth'))}</span><span class="measure-val">${safeHealth}%</span></div>`
          + `<div class="measure-bar"><div class="measure-fill ${healthLevel === 'danger' ? 'danger' : healthLevel === 'warn' ? 'risk' : ''}" style="width:${safeHealth}%"></div></div>`
          + `</button>`
        : '');
    if (prop) {
      const shortcut = ui.stats.querySelector('.desk-shortcut');
      shortcut.addEventListener('pointerenter', () => {
        if (!appState.deskPrefetchFailed) coord.loadDeskMod().catch(() => { appState.deskPrefetchFailed = true; });
      }, { once: true });
      shortcut.addEventListener('focus', () => {
        if (!appState.deskPrefetchFailed) coord.loadDeskMod().catch(() => { appState.deskPrefetchFailed = true; });
      }, { once: true });
      shortcut.onclick = () => coord.showWeekDesk(shortcut, prop.item);
    }
    for (const statBtn of ui.stats.querySelectorAll('.measure[data-stat-id]')) {
      const statId = statBtn.dataset.statId;
      coord.bindDisclosureTrigger(
        statBtn,
        () => (kernel.S ? coord.buildStatDisclosurePayload(statId, getViewModel(kernel.S, appState.currentLocale)) : null),
        { type: 'stat', id: statId },
      );
    }
    if (ui.botZonePill) {
      ui.botZonePill.dataset.gaLevel = zoneLevel;
    }

    // Round 11 P1 fix: Update BOTH smart zone tick label AND background segment widths for 85k/75k/65k!
    const smartPct = Math.round((safeSmartMax / 172) * 10000) / 100;
    const riskPct = Math.round(((safeRiskMax - safeSmartMax) / 172) * 10000) / 100;
    const dumbPct = Math.max(5, Math.round((100 - smartPct - riskPct) * 100) / 100);
    if (ui.zoneSegSmart) ui.zoneSegSmart.style.width = `${smartPct}%`;
    if (ui.zoneSegRisk) ui.zoneSegRisk.style.width = `${riskPct}%`;
    if (ui.zoneSegDumb) ui.zoneSegDumb.style.width = `${dumbPct}%`;
    if (ui.tickSmart) {
      ui.tickSmart.textContent = `${safeSmartMax}k`;
      ui.tickSmart.title = t('tickSmartTitle', { k: safeSmartMax });
      ui.tickSmart.style.left = `${smartPct}%`;
    }
    if (ui.stackThresh) {
      ui.stackThresh.textContent = resources.zone.id === 'smart'
        ? t('stackRoom', { k: safeSmartMax - safeContextK })
        : resources.zone.id === 'risk'
          ? t('stackRiskRoom', { k: safeRiskMax - safeContextK })
          : t('stackOverflow');
    }
    const smartRatio = (safeSmartMax / 172).toFixed(4);
    if (ui.flaskWrap) {
      ui.flaskWrap.style.setProperty('--smart-ratio', smartRatio);
    }
    if (ui.flaskMarkSmartK) {
      ui.flaskMarkSmartK.textContent = `${safeSmartMax}k`;
    }

    // Mobile sticky compact stats bar (Round 11 P1 fix: position: fixed!)
    if (ui.mobileStickyBar) {
      const showSticky = !isBoss && !inRunMapNow && window.innerWidth <= 780;
      ui.mobileStickyBar.hidden = !showSticky;
      ui.stage.classList.toggle('has-mobile-sticky', showSticky);
      if (showSticky) {
        ui.mobileStickyBar.dataset.zone = resources.zone.id;
        const rankChip = view.rank
          ? `<button type="button" class="msb-pill msb-rank info-disclosure-btn" aria-expanded="false" aria-controls="card-info">★ ${escapeHtml(view.rank.rank)}</button>`
          : '';
        ui.mobileStickyBar.innerHTML =
          `<button type="button" class="msb-pill msb-zone info-disclosure-btn" data-stat-id="zone" aria-expanded="false" aria-controls="card-info">${escapeHtml(resources.tokensLabel)}/${safeSmartMax}k</button>`
          + (showRepoHealth
            ? `<button type="button" class="msb-pill msb-hp info-disclosure-btn" data-stat-id="health" data-level="${healthLevel}" aria-expanded="false" aria-controls="card-info">♥ ${safeHealth}%</button>`
            : '')
          + `<button type="button" class="msb-pill msb-hrs info-disclosure-btn" data-stat-id="hours" data-level="${hoursLevel}" aria-expanded="false" aria-controls="card-info">⏱ ${escapeHtml(resources.hoursLabel)}</button>`
          + rankChip;
        for (const msbStat of ui.mobileStickyBar.querySelectorAll('.msb-pill[data-stat-id]')) {
          const statId = msbStat.dataset.statId;
          coord.bindDisclosureTrigger(
            msbStat,
            () => (kernel.S ? coord.buildStatDisclosurePayload(statId, getViewModel(kernel.S, appState.currentLocale)) : null),
            { type: 'stat', id: statId },
          );
        }
        const msbRank = ui.mobileStickyBar.querySelector('.msb-rank');
        if (msbRank) {
          coord.bindDisclosureTrigger(
            msbRank,
            () => (kernel.S ? coord.buildRankDisclosurePayload(getViewModel(kernel.S, appState.currentLocale)) : null),
            { type: 'mobile-rank' },
          );
        }
      }
    }

    // 2. Portrait Mission Callout (#mission-callout)
    ui.missionBox.classList.toggle('retro-mode', mission.retroWindow);
    // F12 fix: Keep Rank & Caprice pills synced in BOTH normal stage and /retro window!
    if (ui.missionScalePill) {
      const showScale = !inRunMapNow && !mission.retroWindow;
      ui.missionScalePill.hidden = !showScale;
      if (showScale) {
        if (modePolicy.projectHistory) {
          ui.missionScalePill.setAttribute('aria-haspopup', 'dialog');
          ui.missionScalePill.setAttribute('aria-controls', 'project-journal');
          ui.missionScalePill.removeAttribute('aria-expanded');
        } else {
          ui.missionScalePill.removeAttribute('aria-haspopup');
          ui.missionScalePill.setAttribute('aria-controls', 'card-info');
          if (!ui.missionScalePill.hasAttribute('aria-expanded')) {
            ui.missionScalePill.setAttribute('aria-expanded', 'false');
          }
        }
        coord.setDisclosurePillText(ui.missionScalePill, mission.taskCode || (view.project && mission.scenarioId === 'pay-checkout-setup' && !mission.ticketsTotal ? t('payIdea') : mission.offRepo
          ? t('core_scale_off_repo')
          : (mission.bugOnly
            ? t('core_scale_bug')
            : (mission.multiTicket ? t('core_scale_multi', { n: mission.ticketsTotal || 2 }) : t('core_scale_single')))));
      }
    }
    if (ui.missionBriefBtn) {
      const showBriefBtn = Boolean(modePolicy.projectHistory && !inRunMapNow && !isBoss);
      ui.missionBriefBtn.hidden = !showBriefBtn;
      if (showBriefBtn) {
        coord.setDisclosurePillText(ui.missionBriefBtn, t('missionBriefBtn'));
        ui.missionBriefBtn.setAttribute('aria-label', t('missionBriefBtnAria'));
      }
    }
    if (ui.missionSceneBtn) {
      const showSceneBtn = Boolean(modePolicy.projectHistory && !inRunMapNow && !isBoss && view.project?.openerScene);
      ui.missionSceneBtn.hidden = !showSceneBtn;
      if (showSceneBtn) {
        coord.setDisclosurePillText(ui.missionSceneBtn, t('missionSceneBtn'));
        ui.missionSceneBtn.setAttribute('aria-label', t('missionSceneBtnAria'));
        ui.missionSceneBtn.title = t('missionSceneBtnAria');
      }
    }
    if (ui.missionCheckShiftPill) {
      const showCheckShift = Boolean(mission.checkShift && !inRunMapNow && !mission.retroWindow);
      ui.missionCheckShiftPill.hidden = !showCheckShift;
      if (showCheckShift) {
        coord.setDisclosurePillText(ui.missionCheckShiftPill, t('checkShiftBadge'));
      }
    }
    if (ui.missionPersonaPill) {
      const showPersona = Boolean(run.active && !inRunMapNow && view.persona && view.persona.name);
      ui.missionPersonaPill.hidden = !showPersona;
      if (showPersona) {
        coord.setDisclosurePillText(ui.missionPersonaPill, `👤 ${view.persona.name}`);
      }
    }
    if (ui.missionRankPill) {
      ui.missionRankPill.hidden = !view.rank || inRunMapNow;
      if (view.rank) {
        ui.missionRankPill.dataset.rank = view.rank.rank;
        coord.setDisclosurePillText(ui.missionRankPill, t('core_rank_pill', { rank: view.rank.rank, score: Math.round(Number(view.rank.score) || 0) }));
      }
    }
    if (ui.missionCapricePill) {
      const cap = mission.caprice;
      ui.missionCapricePill.hidden = !cap || inRunMapNow;
      if (cap) {
        ui.missionCapricePill.classList.toggle('is-done', Boolean(mission.capriceDone));
        coord.setDisclosurePillText(ui.missionCapricePill, `${mission.capriceDone ? '✓' : '★'} ${t('capricePillPrefix', { title: cap.title })}`);
        ui.missionCapricePill.removeAttribute('title');
      }
    }
    if (ui.missionNoisySpecPill) {
      const showNoisy = Boolean(mission.noisySpec && !inRunMapNow && !mission.retroWindow);
      ui.missionNoisySpecPill.hidden = !showNoisy;
      if (showNoisy) {
        coord.setDisclosurePillText(ui.missionNoisySpecPill, `⚠ ${t('noisySpecPill')}`);
      }
    }
    const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
    if (mission.retroWindow) {
      coord.renderPortraitInto(ui.missionPortrait, 'lena', 'happy');
      ui.missionDay.textContent = isDaily
        ? t('core_mission_day_daily', { n: daily.dayNumber, cur: dailyStageNum, total: daily.totalStages })
        : run.active
          ? (run.isOvertime ? t('core_mission_day_overtime', { n: run.day }) : t('core_mission_day_run', { n: run.day }))
          : t('core_mission_day_campaign', { act: campaign.act, day: campaign.day });
      ui.missionDomain.textContent = mission.domainLabel;
      ui.missionSpeaker.textContent = t('speaker_lena');
      ui.missionTitle.textContent = mission.retroCleared
        ? t('retroLogHandHeading')
        : t('retroHandHeading');
      const retroOfferCount = (mission.retroChoices || []).length;
      if (isCampaignRetro) {
        const reasonLine = mission.retroReason || '';
        const modeLine = mission.retroCleared
          ? t('retroWindowTextCleared')
          : '';
        ui.missionText.textContent = [reasonLine, modeLine].filter(Boolean).join(' ');
      } else {
        ui.missionText.textContent = mission.retroCleared
          ? t('retroWindowTextCleared')
          : (retroOfferCount === 1 ? t('retroWindowTextLiveSingle') : t('retroWindowTextLive', { n: retroOfferCount || 2 }));
      }
      if (ui.retroHeaderActions && ui.retroDebriefBtn) {
        const debCount = Number((view.debrief && view.debrief.count) || (view.debrief && view.debrief.entries ? view.debrief.entries.length : 0));
        const showRetroDebrief = Boolean(isCampaignRetro && debCount > 0);
        ui.retroHeaderActions.hidden = !showRetroDebrief;
        if (showRetroDebrief) {
          ui.retroDebriefBtn.textContent = t('retroDebriefBtn', { n: debCount });
        }
      }
      ui.dailyModBanner.hidden = true;
      ui.dailyModBanner.innerHTML = '';
      if (ui.dailyModRow) ui.dailyModRow.hidden = !isArchiveDaily;
      if (ui.overtimeModBanner) {
        ui.overtimeModBanner.hidden = true;
        ui.overtimeModBanner.innerHTML = '';
      }
      ui.midEventBanner.hidden = true;
      ui.midEventBanner.innerHTML = '';
      ui.missionSymptoms.hidden = true;
      ui.missionSymptoms.innerHTML = '';
    } else {
      if (ui.retroHeaderActions) ui.retroHeaderActions.hidden = true;
      const rawIntro = mission.intro || { speaker: 'lena', emotion: 'pitch', text: '' };
      const intro = normalizeLegacyScenarioIntro(rawIntro, mission.scenarioId || (S.mission && S.mission.scenarioId));
      const overload = feedback.notice === 'tacticalTornado' && !feedback.rolledBack;
      const urgent = resources.hoursLeft <= 2;
      let expression = intro.emotion;
      if (intro.speaker === 'denis') {
        if (overload) expression = 'panic';
        else if (urgent && expression !== 'panic') expression = 'rush';
      }
      if (intro.speaker === 'lena' && (overload || urgent)) expression = 'urgent';
      coord.renderPortraitInto(ui.missionPortrait, intro.speaker, expression);
      ui.missionDay.textContent = isDaily
        ? t('core_mission_day_daily', { n: daily.dayNumber, cur: dailyStageNum, total: daily.totalStages })
        : run.active
          ? (run.isOvertime ? t('core_mission_day_overtime', { n: run.day }) : t('core_mission_day_run', { n: run.day }))
          : t('core_mission_day_campaign', { act: campaign.act, day: campaign.day });
      setTextIfChanged(ui.missionDomain, mission.domainLabel);
      setTextIfChanged(ui.missionSpeaker, t(`speaker_${intro.speaker}`));
      setTextIfChanged(ui.missionTitle, mission.title);
      const external = view.assignments?.find(job => job.sourceId);
      const read = external ? t('projectRead',{source:external.label,k:external.tokensK}) + ' · ' : '';
      const opening = view.project && mission.scenarioId === 'pay-checkout-setup' && !S.mission.grilled && !S.shelf.docsAgents;
      $('#bot-opening').hidden=!opening;
      const inbox = view.project && mission.scenarioId === 'wh-storm-triage';
      setTextIfChanged(ui.missionText, inbox ? t(S.mission.triaged ? 'inboxResult' : 'inboxBrief') : read + (view.project && mission.scenarioId === 'wh-flaky-bug' ? t('raceBrief') : intro.text));

      if (isDaily && daily.modifier && !isBoss) {
        coord.refreshDailyStreakForToday();
        ui.dailyModBanner.hidden = false;
        const stripHtml = daily.moveStrip
          ? `<span class="daily-strip-pill" title="${escapeHtml(t('dailyStripTitle'))}">${escapeHtml(t('dailyStripLabel', { strip: daily.moveStrip }))}</span>`
          : '';
        const streakHtml = appState.dailyHistory.streak > 0
          ? `<span class="daily-streak-pill">${escapeHtml(t('dailyStreakLabel', { days: formatUnit(appState.currentLocale, 'day', appState.dailyHistory.streak) }))}</span>`
          : '';
        const culpritHtml = daily.modifier.culprit
          ? `<span class="daily-culprit">${escapeHtml(daily.modifier.culprit)}</span>`
          : '';
        const archiveNoteHtml = isArchiveDaily
          ? `<div class="daily-archive-note" role="status"><span>${escapeHtml(t('dailyArchiveHudNote', { date: dailyFullDate }))}</span></div>`
          : '';
        const dailyExpanded = ui.dailyModBanner.classList.contains('is-mobile-expanded');
        setHtmlIfChanged(
          ui.dailyModBanner,
          `<button type="button" class="mode-mod-toggle" aria-expanded="${dailyExpanded ? 'true' : 'false'}">`
          + `<span class="daily-mod-tag">🔥 ${escapeHtml(daily.modifier.title)}</span>`
          + streakHtml
          + `<span class="mode-mod-caret" aria-hidden="true">${dailyExpanded ? '▴' : '▾'}</span>`
          + `</button>`
          + `<span class="daily-mod-desc">${escapeHtml(daily.modifier.desc)}</span>`
          + culpritHtml + stripHtml + archiveNoteHtml,
        );
      } else {
        ui.dailyModBanner.hidden = true;
        ui.dailyModBanner.classList.remove('is-mobile-expanded');
        setHtmlIfChanged(ui.dailyModBanner, '');
      }
      if (ui.dailyModRow) {
        ui.dailyModRow.hidden = ui.dailyModBanner.hidden && (!ui.archiveDayPill || ui.archiveDayPill.hidden);
      }

      // Dedicated non-clipping Overtime modifier strip (SG-PX-02)
      const otMods = (run.active && run.isOvertime && !inRunMapNow && !isBoss && Array.isArray(run.overtimeModifiers))
        ? run.overtimeModifiers
        : [];
      if (ui.overtimeModBanner) {
        if (otMods.length > 0) {
          ui.overtimeModBanner.hidden = false;
          const otExpanded = ui.overtimeModBanner.classList.contains('is-mobile-expanded');
          setHtmlIfChanged(
            ui.overtimeModBanner,
            `<button type="button" class="mode-mod-toggle" aria-expanded="${otExpanded ? 'true' : 'false'}">`
            + `<span class="overtime-mod-tag">🔥 ${escapeHtml(t('overtimePreviewHead', { n: run.day }))}</span>`
            + `<span class="overtime-mod-summary">${escapeHtml(otMods[0].text)}${otMods.length > 1 ? ` +${otMods.length - 1}` : ''}</span>`
            + `<span class="mode-mod-caret" aria-hidden="true">${otExpanded ? '▴' : '▾'}</span>`
            + `</button>`
            + `<span class="overtime-mod-pills">${otMods.map((mod) => `<span class="overtime-mod-pill">${escapeHtml(mod.text)}</span>`).join('')}</span>`,
          );
        } else {
          ui.overtimeModBanner.hidden = true;
          ui.overtimeModBanner.classList.remove('is-mobile-expanded');
          setHtmlIfChanged(ui.overtimeModBanner, '');
        }
      }

      // Mid-stage event banner (oauth_wall / jargon_burst)
      if (mission.activeMidEvent && !mission.pendingReviewChoice && !(run.active && run.phase === 'map')) {
        const ev = mission.activeMidEvent;
        const midSig = `${appState.currentLocale}|${ev.id || ''}|${ev.title}|${ev.text}|${ev.speaker}|${ev.emotion}`;
        ui.midEventBanner.hidden = false;
        if (ui.midEventBanner.dataset.sig !== midSig) {
          ui.midEventBanner.dataset.sig = midSig;
          ui.midEventBanner.innerHTML =
            `<div class="mid-event-portrait"></div>`
            + `<div class="mid-event-body"><span class="mid-event-title">⚡ ${escapeHtml(ev.title)}</span> <span>${escapeHtml(ev.text)}</span></div>`
            + `<img class="mid-event-art" src="assets/run-map/mid_event.webp" alt="" width="96" height="32" loading="lazy" decoding="async">`;
          coord.renderPortraitInto(ui.midEventBanner.querySelector('.mid-event-portrait'), ev.speaker, ev.emotion);
        }
      } else {
        ui.midEventBanner.hidden = true;
        delete ui.midEventBanner.dataset.sig;
        setHtmlIfChanged(ui.midEventBanner, '');
      }

      // Symptom badges are filtered by rules.js getVisibleSymptoms (Act 1 active, Act 2 calm new-stage symptom only in ship_week_v2, none on replays/Act 3)
      if (mission.activeSymptoms.length > 0) {
        ui.missionSymptoms.hidden = false;
        setHtmlIfChanged(
          ui.missionSymptoms,
          mission.activeSymptoms
            .map((sym) => (sym.calm
              ? `<span class="symptom-tag is-calm" data-symptom-id="${escapeHtml(sym.id)}">ⓘ ${escapeHtml(sym.label)}</span>`
              : `<span class="symptom-tag" data-symptom-id="${escapeHtml(sym.id)}">⚠ ${escapeHtml(sym.label)}</span>`))
            .join(''),
        );
      } else {
        ui.missionSymptoms.hidden = true;
        setHtmlIfChanged(ui.missionSymptoms, '');
      }
    }

    // Tutorial & Weekly Trail notes
    const notes = [];
    if (mission.tutorial && !mission.retroWindow && mission.tutorialShieldUsed && !feedback.rolledBack) {
      notes.push(`<span class="note-pill trail-warn">${escapeHtml(t(showRepoHealth ? 'tutorialShieldUsedNote' : 'tutorialShieldUsedNoteV2'))}</span>`);
    }
    const isWeeklyCampaign = !run.active && !isDaily;
    const hasAct2NoBadgesJit = !isBoss && !inRunMapNow && view.status === 'playing' && appState.activeJitCues.includes('act2_no_badges');
    if (isWeeklyCampaign && !campaign.showSymptomBadges && !mission.retroWindow && !inRunMapNow && !hasAct2NoBadgesJit) {
      notes.push(`<span class="note-pill">${escapeHtml(t('noBadgesHint'))}</span>`);
    }
    const showOtStripNow = Boolean(ui.overtimeModBanner && !ui.overtimeModBanner.hidden);
    for (const tr of (mission.trailEffects || [])) {
      if (showOtStripNow && tr && tr.id === 'overtime-escalation') continue;
      notes.push(`<span class="note-pill trail-warn">⚡ ${escapeHtml(tr.label)}</span>`);
    }
    if (!mission.retroWindow) {
      for (const comp of (mission.complications || [])) {
        if (comp && comp.label) {
          notes.push(`<span class="note-pill comp-warn" data-complication-id="${escapeHtml(comp.id || '')}">⚡ ${escapeHtml(comp.label)}</span>`);
        }
      }
    }
    if (notes.length > 0) {
      ui.missionNotes.hidden = false;
      setHtmlIfChanged(ui.missionNotes, notes.join(''));
    } else {
      ui.missionNotes.hidden = true;
      setHtmlIfChanged(ui.missionNotes, '');
    }

    // One-time non-blocking JIT event cues (strictly R14-safe, re-resolved on live RU <-> EN switch)
    if (ui.jitCueBanner) {
      const showJit = !isBoss && !inRunMapNow && view.status === 'playing' && appState.activeJitCues.length > 0;
      const smartMax = view.resources.smartMax || 100;
      const jitSig = showJit ? `${hasRankAndScore}|${appState.currentLocale}|${smartMax}|${appState.activeJitCues.join(',')}` : '';
      ui.jitCueBanner.hidden = !showJit;
      if (ui.jitCueBanner.dataset.sig !== jitSig) {
        ui.jitCueBanner.dataset.sig = jitSig;
        ui.jitCueBanner.innerHTML = '';
        if (showJit) {
          const jitParams = { smartMax };
          for (const cueId of appState.activeJitCues) {
            const item = document.createElement('div');
            item.className = `jit-cue-item${cueId === 'first_retro' ? ' is-retro-intro' : ''}`;
            item.dataset.jitCue = cueId;
            item.innerHTML =
              `<span class="jit-cue-tag">💡 ${escapeHtml(t(`jit_${cueId}_tag`, jitParams))}</span>`
              + `<span class="jit-cue-text">${escapeHtml(t(modePolicy.projectHistory && cueId === 'first_clear_prompt' ? 'workNight' : !hasRankAndScore && cueId === 'first_risk_zone' ? 'riskCampaign' : `jit_${cueId}`, jitParams))}</span>`;
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'jit-cue-close';
            closeBtn.textContent = '×';
            closeBtn.setAttribute('aria-label', t('jitCueDismissAria'));
            closeBtn.addEventListener('click', () => {
              appState.activeJitCues = appState.activeJitCues.filter((id) => id !== cueId);
              syncDOM();
            });
            item.appendChild(closeBtn);
            ui.jitCueBanner.appendChild(item);
          }
        }
      }
    }

    if (ui.modeStrip) {
      const hasAnyModeStripItem = !isBoss && !inRunMapNow && Boolean(
        (ui.dailyModRow && !ui.dailyModRow.hidden)
        || (ui.overtimeModBanner && !ui.overtimeModBanner.hidden)
        || (ui.midEventBanner && !ui.midEventBanner.hidden)
        || (ui.jitCueBanner && !ui.jitCueBanner.hidden),
      );
      ui.modeStrip.hidden = !hasAnyModeStripItem;
    }

    // 3. Feedback / Consequences Strip (#news) — single feedback source across desktop & mobile
    ui.news.toggleAttribute('data-story-line', !appState.hintData && isFocusedTablePolicy && (
      feedback.notice === 'stageTransitionClean' || feedback.notice === 'bugFixedRetro'
      || (mission.tutorial && feedback.notice === 'grillDocsDone')
    ));
    if (appState.hintData) {
      ui.news.classList.remove('is-stage-summary');
      ui.news.removeAttribute('data-ga-confirmed');
      ui.news.dataset.tone = 'hint';
      ui.news.dataset.rolledBack = 'false';
      coord.renderPortraitInto(ui.newsPortrait, appState.hintData.speaker, appState.hintData.emotion);
      const hintStamp = appState.hintData.deadline ? t('deadlineBark') : isBoss
        ? t('bossHintStamp')
        : appState.hintData.checkShiftBlocked
          ? t('mattHintCheckShiftStamp')
          : appState.hintData.level === 1
            ? t('mattHintL1Stamp')
            : t(hasRankAndScore ? 'mattHintL2Stamp' : 'mattHintL2Campaign');
      ui.newsStamp.textContent = hintStamp;
      ui.newsBark.textContent = appState.hintData.deadline ? '' : appState.hintData.bark;
      ui.newsConsequence.textContent = appState.hintData.text;
      coord.renderCascadeChips(ui.newsCascade, []);
    } else if (appState.activeMattPokeIndex !== null && !isBoss) {
      coord.renderMattPokeIntoNews(appState.activeMattPokeIndex);
    } else {
      const transitioned = S.project && feedback.notice === 'stageTransitionClean';
      const isIntroDuplicate = !mission.retroWindow && (
        transitioned
        || feedback.notice === 'opening'
        || feedback.notice === 'levelJumped'
        || (isDaily && S.turn === 0 && !S.lastAction)
        || (mission.intro && feedback.consequence && feedback.consequence === mission.intro.text)
      );
      if (isIntroDuplicate) {
        ui.news.removeAttribute('data-ga-confirmed');
        ui.news.dataset.tone = 'neutral';
        ui.news.dataset.rolledBack = 'false';
        coord.renderPortraitInto(ui.newsPortrait, 'matt', 'calm');
        if (modePolicy.projectHistory && mission.stageSummary && !isDaily && !run.active) {
          ui.news.classList.add('is-stage-summary');
          ui.newsStamp.textContent = transitioned
            ? t('stageStampShort', { n: campaign.stageNum })
            : (mission.tutorial && isFocusedTablePolicy)
              ? t('firstMoveStamp')
              : ((shift && shift.id === 'night') ? t('shiftGuideNight') : t('shiftGuideDay'));
          ui.newsBark.textContent = t('stageSummaryKicker');
          const expanded = ui.news.classList.contains('is-expanded');
          setHtmlIfChanged(
            ui.newsConsequence,
            `<span class="news-summary-row is-situation"><strong class="news-summary-label">${escapeHtml(t('stageSummarySituationLabel'))}</strong> ${escapeHtml(mission.stageSummary.situation)}</span>`
            + `<br class="news-summary-break">`
            + `<span class="news-summary-row is-goal"><strong class="news-summary-label">${escapeHtml(t('stageSummaryGoalLabel'))}</strong> ${escapeHtml(mission.stageSummary.goal)}</span>`
            + `<button type="button" class="news-details-cue" id="news-details-cue" aria-expanded="${expanded ? 'true' : 'false'}">${escapeHtml(t(expanded ? 'newsDetailsCollapse' : 'newsDetailsExpand'))}</button>`,
          );
        } else {
          ui.news.classList.remove('is-stage-summary');
          if (transitioned) {
            const inbox=mission.scenarioId==='wh-storm-triage';
            ui.newsStamp.textContent = t('stageStampShort',{n:campaign.stageNum});
            ui.newsBark.textContent = t(inbox?'inboxMail':'stageStartBark');
            ui.newsConsequence.textContent = inbox?t('inboxOpener'):'';
          } else if (isDaily) {
            ui.newsStamp.textContent = t('dailyBadge', { n: daily.dayNumber });
            ui.newsBark.textContent = t('notice_daily_start_bark');
            ui.newsConsequence.textContent = t('notice_daily_start_consequence', {
              cur: dailyStageNum,
              total: daily.totalStages,
              mod: daily.modifier ? daily.modifier.title : '',
            });
          } else if (run.active) {
            ui.newsStamp.textContent = run.isOvertime
              ? t('runBadgeOvertime', { n: run.day })
              : t('runBadgeDay', { n: run.day });
            if (run.phase === 'map') {
              ui.newsBark.textContent = t('notice_run_map_bark');
              ui.newsConsequence.textContent = t('notice_run_map_consequence');
            } else {
              ui.newsBark.textContent = t('stageStartBark');
              ui.newsConsequence.textContent = run.isOvertime
                ? t('notice_run_overtime_start', { day: run.day })
                : t('notice_run_day_start', { day: run.day });
            }
          } else if (mission.tutorial && isFocusedTablePolicy) {
            ui.newsStamp.textContent = t('firstMoveStamp');
            ui.newsBark.textContent = t('firstMoveBark');
            ui.newsConsequence.textContent = t('firstMoveGoal');
          } else {
            ui.newsStamp.textContent = (shift && shift.id === 'night') ? t('shiftGuideNight') : t('shiftGuideDay');
            ui.newsBark.textContent = t('stageStartBark');
            ui.newsConsequence.textContent = t('stageStartConsequence', { n: campaign.stageNum });
          }
        }
        coord.renderCascadeChips(ui.newsCascade, []);
      } else {
        ui.news.classList.remove('is-stage-summary');
        const bark = feedback.bark || { speaker: 'matt', emotion: feedback.notice === 'retroUpgraded' ? 'approve' : 'calm', text: '' };
        const isShield = Boolean(feedback.rolledBack);
        const tone = computeFeedbackTone(feedback);
        const mattEmotion = bark.speaker === 'matt'
          ? bark.emotion
          : (tone === 'danger' ? 'skeptic' : tone === 'success' ? 'approve' : 'explain');
        ui.news.dataset.tone = tone;
        ui.news.dataset.rolledBack = isShield ? 'true' : 'false';
        if (S.lastAction) ui.news.setAttribute('data-ga-confirmed', `${S.stepSeq ?? S.turn}:${S.lastAction}`);
        else ui.news.removeAttribute('data-ga-confirmed');
        coord.renderPortraitInto(ui.newsPortrait, 'matt', mattEmotion);
        const resolvedStamp = feedback.stamp || (isDaily ? t('dailyBadge', { n: daily.dayNumber }) : run.active ? t('runBadgeDay', { n: run.day }) : t('stageStampShort', { n: campaign.stageNum }));
        const resolvedConseq = feedback.consequence || '';
        const speakerKey = bark.speaker ? `speaker_${bark.speaker}` : '';
        const speakerLabel = speakerKey && appState.dict[speakerKey] ? t(speakerKey) : '';
        const resolvedBarkText = (bark.text && bark.speaker && bark.speaker !== 'matt' && speakerLabel)
          ? t('newsAttributedQuote', { speaker: speakerLabel, text: bark.text })
          : (bark.text || '');
        ui.newsStamp.textContent = resolvedStamp;
        ui.newsBark.textContent = resolvedBarkText;
        ui.newsConsequence.textContent = resolvedConseq;
        coord.renderCascadeChips(ui.newsCascade, feedback.cascade);
      }
    }

    const proof = $('#diagnosis-proof');
    const diagnosis = mission.retroWindow && view.project?.materials.findLast(item=>item.name==='diagnosis' && item.task===mission.scenarioId);
    proof.hidden = !diagnosis;
    if (diagnosis) {
      proof.replaceChildren();
      const race = diagnosis.task === 'wh-flaky-bug';
      if (race) {
        proof.append('E42 ∥ E42');
        for (const [cls,mark,key] of [['failed','× ','traceTwo'],['passed','→ ✓ ','traceOne']]) {
          const badge = document.createElement('span');
          badge.className = cls;
          badge.textContent = mark+t(key);
          proof.append(badge);
        }
        if (S.lastAction==='diagnose' && !appState.hintData) {
          ui.newsBark.textContent = t('speaker_denis')+' — '+t('raceDenis')+' '+t('speaker_bot')+' — '+t('raceTwice');
          ui.newsConsequence.textContent = t('traceCause');
        }
      } else proof.append('✓ regression.test');
      proof.append(' ⓘ');
      proof.title = t('raceTrace');
      proof.setAttribute('aria-label',t('raceTrace')+' · '+proof.innerText);
      proof.onclick = () => {
        const openProof = (mod) => {
          coord.setJournalChrome('proof', proof);
          $('#project-title').textContent = t('raceTrace');
          const box = $('#project-body');
          box.replaceChildren();
          mod.diagnosisTrace(box, view.project, diagnosis, t);
          coord.journal.showModal();
          coord.syncAudioMood();
          coord.journal.scrollTop = 0;
        };
        if (appState.workshopUiMod) {
          openProof(appState.workshopUiMod);
        } else if (!appState.lazyInFlight.has('proof')) {
          appState.lazyInFlight.add('proof');
          coord.loadWorkshopUi()
            .then((mod) => {
              appState.lazyInFlight.delete('proof');
              if (!kernel.S || coord.journal.open) return;
              openProof(mod);
            })
            .catch(() => {
              appState.lazyInFlight.delete('proof');
              coord.showLazyLoadErrorToast(() => proof.click());
            });
        }
      };
    }

    // 3a. Compact on-demand R18 debrief button inside transition strip after a non-/retro stage with mistakes/bounces/Tornado/L2
    if (ui.transitionDebriefBtn) {
      const lastDeb = view.lastStageDebrief;
      const curStageMoves = (view.debrief && Array.isArray(view.debrief.entries)) ? view.debrief.entries.length : 0;
      const showTransitionDebrief = Boolean(
        isCampaignRetro
        && !mission.retroWindow
        && !isBoss
        && !inRunMapNow
        && view.status === 'playing'
        && curStageMoves === 0
        && lastDeb
        && lastDeb.withoutRetro
        && lastDeb.hadEvents
        && lastDeb.count > 0,
      );
      ui.transitionDebriefBtn.hidden = !showTransitionDebrief;
      if (showTransitionDebrief) {
        ui.transitionDebriefBtn.textContent = t('retroDebriefBtn', { n: lastDeb.count });
      }
    }

    // 3b. Compact collapsible history of the last 3–5 moves of the current stage
    if (ui.moveHistoryDetails && ui.moveHistorySummary && ui.moveHistoryList) {
      const stageEntries = (view.debrief && Array.isArray(view.debrief.entries)) ? view.debrief.entries : [];
      const isRunMapNow = Boolean(run && run.active && run.phase === 'map');
      const isBossNow = Boolean(boss && boss.active);
      const showHistory = !isRunMapNow && !isBossNow && stageEntries.length > 0;
      ui.moveHistoryDetails.hidden = !showHistory;
      if (!showHistory) {
        ui.moveHistoryDetails.open = false;
        ui.moveHistoryList.innerHTML = '';
      } else {
        const recent = stageEntries.slice(-5);
        ui.moveHistorySummary.textContent = t('moveHistorySummary', { n: recent.length });
        ui.moveHistoryList.innerHTML = recent.map((entry) => {
          const mark = entry.ok ? '✓' : '✗';
          const cls = entry.ok ? 'mh-ok' : 'mh-bad';
          const conseq = entry.consequence ? ` — <span class="mh-conseq">${escapeHtml(entry.consequence)}</span>` : '';
          return `<li class="${cls}"><span class="mh-mark">${mark}</span><span class="mh-body"><span class="mh-cmd">${escapeHtml(entry.actionCmd || entry.action)}</span>${conseq}</span></li>`;
        }).join('');
      }
    }

    // 4. Context Stack (#stack-space)
    coord.renderPortraitInto(ui.botPortrait, 'bot', bot.emotion);
    ui.botZonePill.textContent = resources.zone.label;
    ui.stackTokens.textContent = !isMobileM2Viewport()
      ? zoneHudValue : resources.tokensLabel;
    ui.stackZoneFill.style.width = `${contextPct}%`;

    ui.stackBlocks.innerHTML = '';
    if (ui.flaskMiniBars) ui.flaskMiniBars.innerHTML = '';
    if (ui.flaskWrap) {
      ui.flaskWrap.removeAttribute('role');
      ui.flaskWrap.removeAttribute('tabindex');
      ui.flaskWrap.removeAttribute('aria-label');
    }
    if (ui.mobileFlaskOpener) {
      const mobileFlaskActive = isMobileM2Viewport();
      ui.mobileFlaskOpener.hidden = !mobileFlaskActive;
      ui.mobileFlaskOpener.setAttribute('aria-label', t('mobileFlaskOpenAria'));
      ui.mobileFlaskOpener.setAttribute('aria-expanded', String(appState.activeMobileSheet === 'stack'));
    }
    if (ui.mobileStackSheetTitle && appState.activeMobileSheet === 'stack') {
      ui.mobileStackSheetTitle.textContent = `${t('stackTitle')} (${resources.tokensLabel})`;
    }
    const isStackEmpty = !stack.length;
    ui.stackBlocks.classList.toggle('is-empty', isStackEmpty);
    if (ui.stackBlocksSheetWrap) ui.stackBlocksSheetWrap.classList.toggle('is-empty', isStackEmpty);
    if (isStackEmpty) {
      ui.stackBlocks.innerHTML = `<div class="stack-empty">${escapeHtml(t('stackEmpty'))}</div>`;
    } else {
      for (const blk of stack) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'stack-block info-disclosure-btn';
        btn.dataset.blockId = blk.id;
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-controls', 'card-info');
        const isDebtBlock = blk.kind === 'debt' || /debt|bomb/i.test(blk.msgKey || '');
        let segKindCls = '';
        if (blk.compacted) { btn.classList.add('is-compacted'); segKindCls = 'is-compacted'; }
        else if (blk.kind === 'tornado') { btn.classList.add('is-tornado'); segKindCls = 'is-tornado'; }
        else if (isDebtBlock) { btn.classList.add('is-debt'); segKindCls = 'is-debt'; }
        else if (blk.clarified) {
          btn.classList.add('is-clarified');
          if (S.lastAction === 'wait-what') btn.classList.add('is-clarify-flash');
          segKindCls = 'is-clarified';
        }
        else if (blk.jargon) { btn.classList.add('is-jargon'); segKindCls = 'is-jargon'; }
        else if (blk.noise) { btn.classList.add('is-noise'); segKindCls = 'is-noise'; }

        const blkTokens = Number(blk.tokensK) || 8;
        const blkPct = Math.max(10, Math.min(78, (blkTokens / 172) * 100));
        btn.dataset.tokensK = String(blkTokens);
        btn.style.setProperty('--blk-pct', `${blkPct.toFixed(2)}%`);
        btn.style.setProperty('--blk-k', String(blkTokens));

        if (ui.flaskMiniBars) {
          const seg = document.createElement('div');
          seg.className = `flask-mini-seg${segKindCls ? ` ${segKindCls}` : ''}`;
          seg.style.setProperty('--blk-pct', `${Math.max(5, Math.min(78, ((Number(blk.tokensK) || 8) / 172) * 100)).toFixed(2)}%`);
          ui.flaskMiniBars.appendChild(seg);
        }

        const tags = [];
        if (blk.compacted) tags.push(`<span class="block-tag tag-compacted">${escapeHtml(t('stackTagCompacted'))}</span>`);
        if (blk.kind === 'tornado') tags.push(`<span class="block-tag tag-tornado">${escapeHtml(t('stackTagTornado'))}</span>`);
        if (blk.jargon && !blk.clarified) tags.push(`<span class="block-tag tag-jargon">${escapeHtml(t('stackTagJargon'))}</span>`);
        if (blk.clarified) tags.push(`<span class="block-tag tag-clarified">${escapeHtml(t('stackTagClarified'))}</span>`);
        if (blk.noise && !blk.jargon && blk.kind !== 'tornado' && !blk.compacted) {
          tags.push(`<span class="block-tag tag-noise">${escapeHtml(t('stackTagNoise'))}</span>`);
        }

        btn.innerHTML =
          `<div class="block-left"><span class="block-label">${escapeHtml(blk.label)}</span>${tags.join('')}</div>`
          + `<span class="block-right"><span class="block-k">${escapeHtml(formatTokens(blk.tokensK))}</span><span class="block-cue" aria-hidden="true">ⓘ</span></span>`;
        coord.bindDisclosureTrigger(
          btn,
          () => {
            if (!kernel.S) return null;
            const liveBlk = (getViewModel(kernel.S, appState.currentLocale).stack || []).find((b) => b.id === blk.id);
            return liveBlk ? coord.buildStackBlockDisclosurePayload(liveBlk) : null;
          },
          { type: 'stack-block', id: blk.id },
        );
        ui.stackBlocks.appendChild(btn);
      }
    }
    const clearStageKey = `${modePolicy.id}:${campaign.stageNum}:${mission.scenarioId || ''}`;
    if (clearStageKey !== appState.lastStackClearStageKey) {
      appState.lastStackClearStageKey = clearStageKey;
      appState.stackClearPreviewExpanded = false;
    }
    const clearForecast = !mission.retroWindow && S.contextK > 0 && view.actions.all.some((a) => a.id === 'clear')
      ? coord.buildActionForecast('clear') : null;
    ui.stackClearPreview.hidden = !(clearForecast && (clearForecast.lossWarning || clearForecast.clearSummary));
    if (!ui.stackClearPreview.hidden) {
      const isEarlyStage1 = Boolean(mission.tutorial && (Number(S.goodMoves) || 0) === 0);
      const isCollapsibleByDefault = !isFocusedTablePolicy || isEarlyStage1;
      const isCollapsed = isCollapsibleByDefault && !appState.stackClearPreviewExpanded;
      ui.stackClearPreview.classList.toggle('is-early-collapsed', isCollapsed);
      if (ui.stackClearToggle) {
        ui.stackClearToggle.hidden = !isCollapsibleByDefault;
        if (isCollapsibleByDefault) {
          ui.stackClearToggle.setAttribute('aria-expanded', String(appState.stackClearPreviewExpanded));
          const curK = Math.round(Number(S.contextK) || 0);
          ui.stackClearToggle.textContent = `/clear · ${curK}k → 0k ${appState.stackClearPreviewExpanded ? '▴' : '▾'}`;
        }
      }
      ui.stackClearTitle.textContent = `/clear · ${clearForecast.text}`;
      ui.stackClearDetail.textContent = clearForecast.lossWarning || '';
      coord.renderClearSummary(ui.stackClearPreview, ui.stackClearTitle, ui.stackClearDetail, clearForecast.clearSummary);
    } else if (ui.stackClearToggle) {
      ui.stackClearToggle.hidden = true;
      ui.stackClearPreview.classList.remove('is-early-collapsed');
    }
    syncFlaskProportions();

    // 5. Repo Shelf (#shelf-space) — stage prep progress + dynamic debtTaxK (+6k or +3k with deep_modules!)
    const trackerTicket = shelf.find(item=>item.scope==='tracker');
    $('#shelf-heading').textContent = t(trackerTicket ? 'shelfWithTracker' : 'shelfTitle');
    const prep = mission.prepProgress || { done: 0, total: 0 };
    if (ui.shelfPrepBadge) {
      if (!mission.retroWindow && mission.stage10Milestones && mission.stage10Milestones.badgeLabel) {
        const allDone = mission.stage10Milestones.steps.every((st) => st.done);
        ui.shelfPrepBadge.hidden = false;
        ui.shelfPrepBadge.classList.toggle('is-done', allDone);
        coord.setDisclosurePillText(ui.shelfPrepBadge, mission.stage10Milestones.badgeLabel);
      } else if (!mission.retroWindow && mission.stageGoals && mission.stageGoals.badgeLabel) {
        const goalsDone = mission.stageGoals.done >= mission.stageGoals.total;
        ui.shelfPrepBadge.hidden = false;
        ui.shelfPrepBadge.classList.toggle('is-done', goalsDone);
        coord.setDisclosurePillText(ui.shelfPrepBadge, goalsDone
          ? `✓ ${mission.stageGoals.badgeLabel}`
          : mission.stageGoals.badgeLabel);
      } else if (!mission.retroWindow && mission.autoShelfTrack && mission.autoShelfTrack.badgeLabel) {
        const goalsDone = mission.autoShelfTrack.done >= mission.autoShelfTrack.total;
        ui.shelfPrepBadge.hidden = false;
        ui.shelfPrepBadge.classList.toggle('is-done', goalsDone);
        coord.setDisclosurePillText(ui.shelfPrepBadge, goalsDone
          ? `✓ ${mission.autoShelfTrack.badgeLabel}`
          : mission.autoShelfTrack.badgeLabel);
      } else if (!mission.retroWindow && prep.total > 0) {
        const prepDone = prep.done >= prep.total;
        ui.shelfPrepBadge.hidden = false;
        ui.shelfPrepBadge.classList.toggle('is-done', prepDone);
        coord.setDisclosurePillText(ui.shelfPrepBadge, prepDone
          ? `✓ ${t('shelfPrepDone', { total: prep.total })}`
          : t('shelfPrepBadge', { done: prep.done, total: prep.total }));
      } else {
        ui.shelfPrepBadge.hidden = true;
      }
    }

    const debtCleared = Boolean(S.shelf && S.shelf.archDebtCleared);
    const activeMud = Boolean(S.mission && S.mission.mudDebt && !S.mission.archRefactored);
    const trailDebt = Boolean(view.trail && view.trail.unresolvedDebt > 0 && !debtCleared);
    const taxK = resources.debtTaxK || 6;

    if ((mission.billing || mission.reusesIsolation) && trailDebt) {
      ui.shelfDebtBadge.hidden = false;
      coord.setDisclosurePillText(ui.shelfDebtBadge,t('billDebt'));
    } else if (activeMud) {
      ui.shelfDebtBadge.hidden = false;
      ui.shelfDebtBadge.classList.toggle('clean', false);
      coord.setDisclosurePillText(ui.shelfDebtBadge, t('shelfDebtBadge', { k: taxK }));
    } else if (trailDebt) {
      ui.shelfDebtBadge.hidden = false;
      ui.shelfDebtBadge.classList.toggle('clean', false);
      coord.setDisclosurePillText(ui.shelfDebtBadge, t('shelfTrailDebtBadge', { k: taxK }));
    } else if (debtCleared) {
      ui.shelfDebtBadge.hidden = false;
      ui.shelfDebtBadge.classList.toggle('clean', true);
      coord.setDisclosurePillText(ui.shelfDebtBadge, `✓ ${t('shelfDebtCleared')}`);
    } else {
      ui.shelfDebtBadge.hidden = true;
    }

    if (ui.shelfTrack) {
      const isMilestonesTrack = Boolean(mission.stage10Milestones && Array.isArray(mission.stage10Milestones.steps));
      const isAutoShelfTrack = Boolean(!isMilestonesTrack && !mission.stageGoals && mission.autoShelfTrack && Array.isArray(mission.autoShelfTrack.steps));
      const isStageGoalsTrack = Boolean(!isMilestonesTrack && ((mission.stageGoals && Array.isArray(mission.stageGoals.steps)) || isAutoShelfTrack));
      const track = isMilestonesTrack
        ? mission.stage10Milestones
        : (mission.stageGoals && Array.isArray(mission.stageGoals.steps)
          ? mission.stageGoals
          : (isAutoShelfTrack ? mission.autoShelfTrack : mission.shelfTrack));
      const prepTrack = Boolean(track && !isMilestonesTrack && !isStageGoalsTrack && isFocusedTablePolicy);
      ui.shelfTrack.classList.toggle('is-prep-track', prepTrack);
      ui.shelfTrack.classList.toggle('is-stage-goals', isStageGoalsTrack);
      ui.shelfTrack.classList.toggle('goals-rail', isStageGoalsTrack);
      ui.shelfTrack.classList.toggle('is-stage10-milestones', isMilestonesTrack);
      if (track && Array.isArray(track.steps) && track.steps.length) {
        ui.shelfTrack.hidden = false;
        ui.shelfTrack.setAttribute('aria-label', track.ariaLabel || '');
        ui.shelfTrack.innerHTML = '';
        const leadEl = document.createElement('span');
        leadEl.className = 'shelf-track-lead';
        leadEl.textContent = prepTrack ? t('prepTogether') : (track.lead || '');
        const stepsWrap = document.createElement('div');
        stepsWrap.className = 'shelf-track-steps';
        const prepGroup = prepTrack ? document.createElement('div') : null;
        if (prepGroup) {
          prepGroup.className = 'prep-pair';
          prepGroup.appendChild(leadEl);
          stepsWrap.appendChild(prepGroup);
        } else {
          ui.shelfTrack.appendChild(leadEl);
        }
        track.steps.forEach((stp, idx) => {
          const row = prepGroup && idx < 2 ? prepGroup : stepsWrap;
          if (idx > 0) {
            const sep = document.createElement('span');
            sep.className = 'shelf-track-sep';
            sep.setAttribute('aria-hidden', 'true');
            sep.textContent = prepTrack && idx === 1 ? '+' : '→';
            row.appendChild(sep);
          }
          const goalMeta = coord.getGoalStatusMeta(stp);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `shelf-track-step info-disclosure-btn is-${goalMeta.status}`;
          btn.dataset.trackId = stp.id;
          const prepLabel = prepTrack && idx < 2 ? t(idx === 0 ? 'prepTracker' : 'prepRules') : '';
          const statusWord = isStageGoalsTrack ? goalMeta.label : '';
          btn.setAttribute('aria-label', [prepLabel, stp.code, stp.label, statusWord].filter(Boolean).join(' — '));
          btn.setAttribute('aria-expanded', 'false');
          const displayLabel = isMilestonesTrack
            ? `${stp.code}. ${stp.label}`
            : (isStageGoalsTrack ? stp.label : stp.code);
          btn.innerHTML = `<span class="shelf-track-dot" aria-hidden="true">${goalMeta.glyph}</span>`
            + (prepLabel ? `<span class="prep-name">${escapeHtml(prepLabel)}</span>` : '')
            + `<span class="shelf-track-code">${escapeHtml(displayLabel)}</span>`;
          coord.bindDisclosureTrigger(
            btn,
            () => coord.buildShelfTrackDisclosurePayload(stp),
            { type: 'shelf-track', id: stp.id },
          );
          row.appendChild(btn);
        });
        ui.shelfTrack.appendChild(stepsWrap);
      } else {
        ui.shelfTrack.hidden = true;
        ui.shelfTrack.innerHTML = '';
      }
    }

    const fileArtifacts = isCampaignRetro
      ? shelf.slice()
      : shelf.filter((item) => !item.id.startsWith('chip-'));

    const isStage1Campaign = Boolean(!run.active && !isDaily && !isBoss && campaign && campaign.stageNum === 1);
    if (!isStage1Campaign || fileArtifacts.length === 0) {
      appState.stage1FirstFileId = null;
    } else if (
      appState.stage1FirstFileId === null
      && fileArtifacts.length === 1
      && (fileArtifacts[0].id === 'glossary' || fileArtifacts[0].id === 'docs-agents')
    ) {
      appState.stage1FirstFileId = fileArtifacts[0].id;
    }

    ui.shelfSub.hidden = !fileArtifacts.length;
    ui.shelfSpace.classList.toggle('has-files', fileArtifacts.length > 0);
    ui.shelfItems.innerHTML = '';
    if (!fileArtifacts.length) {
      const emptyKey = mission.offRepo ? 'shelfEmptyOffRepo' : mission.tutorial ? 'shelfStart' : 'shelfEmpty';
      ui.shelfItems.innerHTML = `<div class="shelf-empty">${escapeHtml(t(emptyKey))}</div>`;
    } else {
      const hasExplicitDebtCard = fileArtifacts.some((f) => f.id === 'arch-candidate' || (f.id === 'arch-clean' && f.status === 'pending'));
      fileArtifacts.forEach((item, itemIdx) => {
        const card = document.createElement('button');
        card.type = 'button';
        const isBomb = item.status === 'bomb';
        const isGuardrail = Boolean(item.isGuardrailFile);
        const isDebtItem = item.id === 'arch-candidate' || (item.id === 'arch-clean' && item.status === 'pending');
        const isMudFolder = isDebtItem || (activeMud && !hasExplicitDebtCard && itemIdx === 0);
        const isFirstFileHighlight = Boolean(
          isStage1Campaign
          && appState.stage1FirstFileId
          && item.id === appState.stage1FirstFileId
          && (S.turn || 0) <= 2
          && typeof item.preview === 'string'
          && item.preview.trim().length > 0,
        );
        card.className = `shelf-card info-disclosure-btn scope-${item.scope} status-${item.status}`;
        if (isMudFolder) card.classList.add('is-mud');
        if (isBomb) card.classList.add('is-bomb');
        if (isGuardrail) card.classList.add('is-guardrail-file');
        if (isGuardrail && item.triggeredThisStage) card.classList.add('is-guardrail-triggered');
        if (isFirstFileHighlight) card.classList.add('is-first-file-highlight');
        if ((S.lastAction === 'implement' || S.lastAction === 'implement-spec') && (item.id === 'tickets' || item.id === 'wayfinder-map')) {
          card.classList.add('is-tickets-active');
        }
        card.dataset.shelfId = item.id;
        card.setAttribute('aria-expanded', 'false');
        card.setAttribute('aria-controls', 'card-info');
        if (item.id === 'wayfinder-map') card.classList.add('is-wayfinder');
        const interactiveMap = item.id === 'wayfinder-map' && (S.mission.billing?.map || S.mission.release?.map);

        const tabLabel = item.scope === 'tracker' ? t('projectTracker') : isBomb
          ? t('shelfTabBomb')
          : (isGuardrail
            ? t('shelfTabGuardrail')
            : (isDebtItem
              ? t('shelfTabDebt')
              : (item.scope === 'stage' ? t('shelfTabStage') : t('shelfTabRepo'))));
        const art = shelfArtwork(item);
        const safeTicketsTotal = Math.min(20, toSafeNonNegInt(S.shelf.ticketsTotal));
        const safeTicketsDone = Math.min(safeTicketsTotal, toSafeNonNegInt(S.shelf.ticketsDoneCount));
        const progress = item.id === 'tickets'
          ? `<span class="shelf-progress" aria-hidden="true">${Array.from({ length: safeTicketsTotal }, (_, i) =>
            `<i class="${i < safeTicketsDone ? 'is-filled' : ''}"></i>`).join('')}</span>`
          : '';
        let extraHtml = '';
        if (item.id === 'wayfinder-map' && Array.isArray(item.tickets)) {
          const destLabel = item.destination === 'inplace' ? t('wayfinderDestInplace') : t('wayfinderDestSpec');
          const activeFogCount = Array.isArray(item.fogOfWar) ? item.fogOfWar.filter((f) => f.status === 'fog').length : 0;
          const oosCount = Array.isArray(item.outOfScope) ? item.outOfScope.length : 0;
          const fogBadgeText = activeFogCount > 0
            ? t('wf_badge_fog', { n: activeFogCount })
            : (item.hoursSavedTotal > 0
              ? t('wf_badge_oos_saved', { n: oosCount, saved: formatUnit(appState.currentLocale, 'hour', item.hoursSavedTotal) })
              : t('wf_badge_oos', { n: oosCount }));
          const fogMeta = `<span class="wf-fog-badge${activeFogCount > 0 ? '' : ' is-cleared'}">${escapeHtml(fogBadgeText)}</span>`;
          extraHtml = `<div class="shelf-label">${escapeHtml(destLabel)}</div>`
            + `<div class="wf-tickets">`
            + item.tickets.map((tk) => {
              const cls = tk.status === 'auto_resolved' ? 'wf-ticket done is-auto' : (tk.resolved ? 'wf-ticket done' : 'wf-ticket');
              const glyph = tk.resolved ? '✓ ' : '○ ';
              const typeLabel = tk.typeLabel || tk.type || '';
              const typePill = typeLabel ? `<span class="wf-branch-type">${escapeHtml(typeLabel)}</span>` : '';
              return `<span class="${cls}">${glyph}${typePill}${escapeHtml(tk.title)}</span>`;
            }).join('')
            + `</div>`
            + `<div class="wf-meta-row">${fogMeta}</div>`;
        }

        if (isFirstFileHighlight) {
          const previewLines = item.preview.split('\n').map((l) => l.trim()).filter(Boolean);
          const contentLine = previewLines.find((l) => !l.startsWith('#')) || previewLines[0] || '';
          if (contentLine) {
            extraHtml += `<div class="shelf-first-line" data-shelf-highlight="1">${escapeHtml(contentLine)}</div>`;
          }
        }

        card.innerHTML =
          `<span class="shelf-folder-tab">${escapeHtml(tabLabel)}</span>`
          + `<div class="shelf-file">`
          + `<span class="shelf-sticker" aria-hidden="true"><img src="${escapeHtml(art)}" alt="">`
          + `<span class="shelf-status-dot">${shelfStatusGlyph(item)}</span></span>`
          + `<div class="shelf-copy"><span class="shelf-code">${escapeHtml(item.code)}</span>`
          + `<div class="shelf-label">${escapeHtml(item.label)}${progress}${interactiveMap ? ' · '+escapeHtml(t('openWayfinderMap')) : ''}</div></div>`
          + `<span class="shelf-preview-cue" aria-label="${escapeHtml(t('shelfPreviewCue'))}" role="img">`
          + `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">`
          + `<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></span></div>`
          + extraHtml;
        if (interactiveMap) {
          card.removeAttribute('aria-expanded');
          card.removeAttribute('aria-controls');
          card.setAttribute('aria-haspopup','dialog');
          card.setAttribute('aria-label','wayfinder:map · '+item.label+' · '+t('openWayfinderMap'));
          card.addEventListener('click', () => {
            coord.hideCardInfo();
            soundEngine.playClick();
            coord.showWayfinderMap();
            coord.syncAudioMood();
          });
        } else {
          coord.bindDisclosureTrigger(
            card,
            () => coord.buildShelfItemDisclosurePayload(item),
            { type: 'shelf-item', id: item.id },
          );
        }
        ui.shelfItems.appendChild(card);
      });
    }

    // Round 11: 4-slot Shelf chips counter + Mobile 1-row collapsible Shelf spoiler (< 780px)!
    // Ship Week v2 (campaign_interceptors): hide 0/4 slot counter & roguelite chip bar; guardrails live in #shelf-items.
    ui.shelfChips.innerHTML = '';
    const synList = Array.isArray(synergies) ? synergies : [];
    const maxSlots = view.maxRetroSlots || 4;
    const shelfFullInRetro = Boolean(!isCampaignRetro && mission.retroWindow && synList.length >= maxSlots && view.status === 'playing');
    const hideEmptyChipsBar = isCampaignRetro || (synList.length === 0 && !mission.retroWindow && !run.active && !daily.active && campaign.stageNum === 1);
    if (ui.shelfChipsBar) {
      ui.shelfChipsBar.hidden = hideEmptyChipsBar;
      ui.shelfChipsBar.classList.toggle('is-retro-mode', shelfFullInRetro);
    }
    if (ui.shelfSpace) {
      ui.shelfSpace.classList.toggle('is-retro-mode', shelfFullInRetro);
    }
    if (ui.shelfChipsTitle && !isCampaignRetro) {
      ui.shelfChipsTitle.textContent = t('shelfChipsHeader', { cur: synList.length, max: maxSlots });
    }
    if (ui.mobileShelfToggle && ui.shelfCollapsible) {
      const compactFiles = isCampaignRetro && window.innerWidth > 780 && fileArtifacts.length >= 5;
      ui.shelfSpace.classList.toggle('compact-files', compactFiles);
      const isMob = window.innerWidth <= 780 || compactFiles;
      ui.mobileShelfToggle.hidden = !isMob;
      if (isMob) {
        const shortFiles = fileArtifacts.slice(0, 3).map(it =>
          it.id === 'tickets' ? it.label : `${it.code} ${shelfStatusGlyph(it)}`
        ).join(' · ');
        const extraFiles = fileArtifacts.length > 3 ? ` +${fileArtifacts.length - 3}` : '';
        const fileCount = t('fileCount', { n: fileArtifacts.length - (trackerTicket ? 1 : 0) });
        const summary = compactFiles ? fileCount : isCampaignRetro
          ? `${shortFiles || t('mobileShelfEmpty')}${extraFiles}`
          : `${shortFiles || t('mobileShelfEmpty')}${extraFiles} · ${t('mobileShelfChips', { cur: synList.length, max: maxSlots })}`;
        const effectiveExpanded = appState.mobileShelfExpanded;
        const arrow = effectiveExpanded ? '▴' : '▾';
        const toggleLabel = t('mobileShelfToggleLabel', { summary, arrow });
        ui.mobileShelfToggle.setAttribute('aria-label', toggleLabel);
        if (fileArtifacts.length && isCampaignRetro) {
          const featured = trackerTicket || fileArtifacts.find(it => it.id === 'tickets') || fileArtifacts.at(-1);
          const detail = featured.id === 'tickets' ? featured.label : featured.code;
          const thumbs = fileArtifacts.slice(-3).map(it =>
            `<img src="${escapeHtml(shelfArtwork(it))}" alt="">`
          ).join('');
          ui.mobileShelfToggle.innerHTML =
            `<span class="shelf-stack">${thumbs}</span>`
            + `<span>${escapeHtml(fileCount)}</span>`
            + (compactFiles ? '' : `<span class="shelf-latest">${escapeHtml(detail)}</span>`)
            + `<span aria-hidden="true">${arrow}</span>`;
        } else {
          ui.mobileShelfToggle.textContent = toggleLabel;
        }
        ui.mobileShelfToggle.setAttribute('aria-expanded', String(effectiveExpanded));
        ui.shelfCollapsible.classList.toggle('is-collapsed', !effectiveExpanded && !compactFiles);
        ui.shelfSpace?.classList.toggle('is-mobile-collapsed', !effectiveExpanded);
      } else {
        ui.shelfCollapsible.classList.remove('is-collapsed');
        ui.shelfSpace?.classList.remove('is-mobile-collapsed');
      }
    }
    if (!synList.length) {
      if (ui.shelfChipsBar) ui.shelfChipsBar.classList.remove('is-replace-picking');
      if (ui.shelfSpace) ui.shelfSpace.classList.remove('is-replace-picking');
      ui.shelfChips.innerHTML = `<span class="retro-chips-empty">${escapeHtml(t('shelfChipsEmpty'))}</span>`;
    } else {
      const validPendingReplace = Boolean(
        shelfFullInRetro
        && !isMobileM2Viewport()
        && appState.pendingRetroReplaceChoice
        && (actions.retro || []).some((a) => a.id === appState.pendingRetroReplaceChoice && !a.id.startsWith('retro-salvage-')),
      );
      if (ui.shelfChipsBar) {
        ui.shelfChipsBar.classList.toggle('is-replace-picking', validPendingReplace);
      }
      if (ui.shelfSpace) {
        ui.shelfSpace.classList.toggle('is-replace-picking', validPendingReplace);
      }
      synList.forEach((syn, si) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'retro-chip-pill info-disclosure-btn';
        pill.dataset.chipId = syn.id;
        pill.setAttribute('aria-expanded', 'false');
        if (syn.rarity === 'rare') pill.classList.add('is-rare');
        if (syn.rarity === 'cursed') pill.classList.add('is-cursed');
        if (syn.ot6Shifted) pill.classList.add('is-ot6-shift');
        if (syn.triggeredThisStep) pill.classList.add('is-triggered');
        else if (syn.perStageUses > 0 && syn.usesLeft <= 0) pill.classList.add('is-spent');
        const rareBadge = coord.getRetroChipRarityBadge(syn.rarity);
        const rareHtml = rareBadge
          ? `<span class="${syn.rarity === 'cursed' ? 'syn-cursed-tag' : 'syn-rare-tag'}">${escapeHtml(rareBadge)}</span>`
          : '';
        const ot6Html = syn.ot6Shifted
          ? `<span class="syn-ot6-tag" title="${escapeHtml(syn.ot6EffectNote || '')}">${escapeHtml(t('preOt6ShiftTag'))}</span>`
          : '';
        const usesHtml = syn.perStageUses > 0 ? `<span class="syn-uses-tag">${syn.usesLeft}/${syn.perStageUses}</span>` : '';
        if (validPendingReplace) {
          pill.classList.add('is-replace-target');
          pill.dataset.replaceSlot = String(si);
          pill.dataset.slot = String(si);
          pill.setAttribute('aria-label', t('retroReplaceSlotBtn', { slot: si + 1, name: syn.name }));
          pill.innerHTML = `<span class="retro-slot-key">[${si + 1}]</span> ★ ${escapeHtml(syn.name)}${rareHtml}${ot6Html}${usesHtml}`;
          pill.addEventListener('click', () => {
            coord.stepAction(appState.pendingRetroReplaceChoice, { replaceSlot: si });
          });
        } else {
          pill.innerHTML = `★ ${escapeHtml(syn.name)}${rareHtml}${ot6Html}${usesHtml}`;
          coord.bindDisclosureTrigger(
            pill,
            () => coord.buildShelfChipDisclosurePayload(syn),
            { type: 'shelf-chip', id: syn.id },
          );
        }
        ui.shelfChips.appendChild(pill);
      });
    }
    if (ui.retroCursedBanner) {
      const hasCursedEquipped = synList.some((syn) => syn && (syn.rarity === 'cursed' || syn.cursed));
      const hasCursedOffer = Boolean(
        mission.retroWindow
        && Array.isArray(mission.retroChoices)
        && mission.retroChoices.some((ch) => ch && (ch.cursed || ch.rarity === 'cursed')),
      );
      const showCursedBanner = hasCursedEquipped || hasCursedOffer;
      ui.retroCursedBanner.hidden = !showCursedBanner;
      if (showCursedBanner) {
        const cursedBannerSig = `${appState.currentLocale}|${hasCursedOffer ? 'offer' : 'equipped'}`;
        if (ui.retroCursedBanner.dataset.sig !== cursedBannerSig) {
          ui.retroCursedBanner.dataset.sig = cursedBannerSig;
          ui.retroCursedBanner.innerHTML =
            `<img class="retro-cursed-art" src="assets/run-map/cursed_upgrade.webp" alt="" width="96" height="32" loading="lazy" decoding="async">`
            + `<span class="retro-cursed-copy"><strong>${escapeHtml(t('synergyCursedBadge'))}</strong> · ${escapeHtml(t('retroCursedLockWarning'))}</span>`;
        }
      } else {
        delete ui.retroCursedBanner.dataset.sig;
      }
    }

    // 6. Boss Fighting Arena vs Free Run Map vs Active Stage Board & Deck
    const inRunMap = Boolean(!isBoss && run.active && run.phase === 'map' && view.status === 'playing');
    if (ui.storyRow) ui.storyRow.hidden = (isBoss && !appState.hintData) || inRunMap;
    if (ui.missionBox) ui.missionBox.hidden = isBoss || inRunMap;
    ui.bossArena.hidden = !isBoss;
    ui.runMapPanel.hidden = isBoss || !inRunMap;
    if (ui.botWorld) ui.botWorld.hidden = isBoss;
    if (ui.runBuildSummary) ui.runBuildSummary.hidden = !inRunMap;
    ui.board.hidden = isBoss || inRunMap;
    ui.objects.hidden = isBoss || inRunMap;

    const tourAvailable = coord.canRunBoardTour(view);
    if (ui.guideTourBtn) {
      ui.guideTourBtn.hidden = !tourAvailable;
      ui.guideTourBtn.disabled = !tourAvailable;
    }
    if (appState.activeTour && !tourAvailable) {
      appState.activeTour = null;
      coord.restoreTourMobileShelf();
      ui.tourOverlay.hidden = true;
    }

    if (isBoss) {
      closeMobileSheet({ clearRetro: false });
      coord.renderBossArena(view);
    } else if (inRunMap) {
      closeMobileSheet({ clearRetro: false });
      coord.renderRunMap(view);
    } else {
      renderDeck(view);
    }
    renderMobileConfirmDock(view);

    syncModalsAndFocus(view);
    coord.syncArtStageSnapshot();
  }

  function syncModalsAndFocus(precomputedView = null) {
    const S = kernel.S;
    if (!S || appState.isBooting) return;
    const view = precomputedView || getViewModel(S, appState.currentLocale);
    const isBoss = Boolean(view.boss && view.boss.active);
    const hasDesk = isMainCampaignState(S) && !(S.campaignStart > 1) && !appState.activeDuelChallenge;
    const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');

    // Keep unseen trophies badge current when opening/closing trophies modal without rebuilding deck
    syncUnseenTrophiesUI();

    // 7. Settings, Review Choice, Overtime & Modals
    // Show actual saved profile state in personal Campaign/Run/Daily; show active fight/isolated state in Boss or isolated sessions.
    ui.toggleHideBadges.checked = isBoss
      ? Boolean(S.settings && S.settings.hideBadgesFromAct1)
      : (!coord.canRecordPersonalProfile()
        ? Boolean(S.settings && S.settings.hideBadgesFromAct1)
        : Boolean(appState.meta.hideBadgesFromAct1));
    if (ui.toggleHideBadgesModeNote) {
      ui.toggleHideBadgesModeNote.hidden = false;
      ui.toggleHideBadgesModeNote.textContent = t('hideBadgesAlwaysOnModeNote');
    }
    coord.syncAudioButtonsUI();
    coord.rebindPinnedInfoAnchor();

    ui.menu.hidden = appState.activeModal !== 'pause';
    ui.guide.hidden = appState.activeModal !== 'guide';
    ui.levelsModal.hidden = appState.activeModal !== 'levels';
    ui.comicsModal.hidden = appState.activeModal !== 'comics';
    ui.modesModal.hidden = appState.activeModal !== 'modes' || !appState.modesUiMod;
    ui.codexModal.hidden = appState.activeModal !== 'codex';
    if (ui.trophiesModal) ui.trophiesModal.hidden = appState.activeModal !== 'trophies';
    if (appState.activeModal === 'pause') {
      if (hasDesk) coord.loadDeskMod().catch(() => {});
      const retry = $('#retry-deadline');
      retry.hidden = !isCampaignRetro || !buildDeadline(S)?.fatal;
      retry.textContent = t('retryStageBtn', { n: S.mission.num });
    } else {
      $('#diagnostic-result').textContent = '';
    }
    ui.debriefModal.hidden = appState.activeModal !== 'debrief';
    if (ui.sceneModal) ui.sceneModal.hidden = appState.activeModal !== 'scene';
    ui.confirmModal.hidden = appState.activeModal !== 'confirm';

    if (appState.activeModal === 'levels') coord.renderLevelsModal(view);
    if (appState.activeModal === 'comics') coord.renderComicsModal(view);
    if (appState.activeModal === 'modes') coord.renderModesModal(view);
    if (appState.activeModal === 'codex') coord.renderCodexModal();
    if (appState.activeModal === 'trophies') coord.renderTrophiesModal();
    if (appState.activeModal === 'scene') coord.renderSceneModal(view);
    const isStageResult = appState.activeModal === 'debrief' && appState.debriefModalSource === 'transition' && Boolean(view.lastStageDebrief);
    ui.debriefModal.classList.toggle('is-stage-result', isStageResult);
    $('#result-desk').hidden = !hasDesk || appState.activeModal !== 'debrief';
    if (appState.activeModal === 'debrief') {
      if (hasDesk) coord.loadDeskMod().catch(() => {});
      if (isStageResult) {
        coord.renderStageResult(view);
      } else if (appState.debriefModalSource === 'full-week') {
        ui.debriefTitle.textContent = t('debriefFullTitle');
        if (ui.debriefClose) ui.debriefClose.textContent = t('closeBtn');
        coord.renderDebriefInto(ui.debriefBody, S, { source: 'full-week' });
      } else {
        const isLastStage = appState.debriefModalSource === 'last-stage' && Boolean(view.lastStageDebrief);
        const debSource = isLastStage ? view.lastStageDebrief : view.debrief;
        ui.debriefTitle.textContent = (debSource && debSource.title) || t('debriefTitle', { n: S.mission.num });
        if (ui.debriefClose) {
          ui.debriefClose.textContent = isCampaignRetro
            ? t(isLastStage ? 'closeBtn' : 'debriefCloseOnDemandBtn')
            : t('debriefCloseBtn');
        }
        coord.renderDebriefInto(ui.debriefBody, S, {
          source: isLastStage ? 'last-stage' : 'stage',
          showAllMoves: isCampaignRetro,
        });
      }
      const stage = appState.debriefModalSource === 'full-week' ? undefined
        : isStageResult || appState.debriefModalSource === 'last-stage' ? view.lastStageDebrief?.stageNum : S.mission.num;
      coord.addStageReview(ui.debriefBody, stage);
    }
    coord.syncResetAllBtn();

    coord.renderReviewChoiceModal(view);
    coord.renderGlossaryChoiceModal(view);
    coord.renderWayfinderChoiceModal(view);
    coord.renderOvertimeModal(view);

    // 8. End Modal, Backdrop & Dialog Focus/Inert (F7)
    coord.renderEndModal(view);
    if (!ui.end.hidden && supportsCodexProgression(S)) {
      ui.endDebrief.querySelector('.book-review')?.remove();
      coord.addStageReview(ui.endDebrief);
    }
    const anyModalVisible = appState.activeModal !== null
      || !ui.end.hidden
      || !ui.reviewChoiceModal.hidden
      || Boolean(ui.glossaryChoiceModal && !ui.glossaryChoiceModal.hidden)
      || Boolean(ui.wayfinderChoiceModal && !ui.wayfinderChoiceModal.hidden)
      || !ui.overtimeModal.hidden;
    ui.modalBackdrop.hidden = !anyModalVisible;
    if (anyModalVisible) coord.hideCardInfo();
    coord.syncAudioMood();
    coord.syncDialogFocusAndInert();
    coord.resetIdle();
  }

  function addCardCodexLink(slot, action) {
    const entry = codexEntryForAction(action.baseId || action.id);
    if (!entry) return;
    const link = document.createElement('button');
    link.type = 'button';
    link.id = 'codex-for-' + action.id;
    link.className = 'card-codex-link';
    link.dataset.book = 'card/' + entry.id;
    link.title = t('bookOpen', {cmd:entry.cmd});
    link.setAttribute('aria-label', link.title);
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-controls','codex-modal');
    link.innerHTML = `<svg aria-hidden="true" viewBox="0 0 32 38" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
      <path fill="var(--bookmark-paper)" d="M2 2H30V36L16 30L2 36Z"/>
      <path fill="#fff" opacity=".45" stroke="none" d="M3 3H29V6H3Z"/>
      <path fill="#fff9e3" d="M16 12Q11 9 6 10V23Q11 22 16 25Q21 22 26 23V10Q21 9 16 12V25"/>
      <path fill="#a1254f" stroke="none" d="M9 11v8l2-1.7 2 1.7v-7.3Z"/>
    </svg>`;
    link.addEventListener('click', () => {
      soundEngine.playClick();
      link.focus({preventScroll:true});
      coord.showBookPage(link.dataset.book);
    });
    slot.appendChild(link);
  }

  function getWorkshopActionIds(view, legalNow) {
    const ids = new Set();
    if (!view || view.mission?.retroWindow || !kernel.S || !view.policy?.projectHistory || !Array.isArray(legalNow)) {
      return ids;
    }
    for (const legalAct of legalNow) {
      if (legalAct.workshop && Array.isArray(legalAct.targets) && legalAct.targets.length > 0) {
        ids.add(legalAct.id);
      } else if (
        kernel.S.project
        && kernel.S.mission.num <= 3
        && ['grill', 'triage', 'diagnose'].includes(legalAct.id)
        && Array.isArray(legalAct.targets)
        && legalAct.targets.length > 0
      ) {
        ids.add(legalAct.id);
      }
    }
    return ids;
  }

  function renderMoreDrawerSection(view, deckForecasts, isFocusedTable, isPlaying, workshopActionIds = new Set()) {
    if (!ui.moreActionsWrap || !ui.moreToggleBtn || !ui.moreDrawer) return;
    const { actions } = view;
    const moreSkills = isFocusedTable ? (actions.moreSkills || []) : [];
    const moreBoundaries = isFocusedTable ? (actions.moreBoundaries || []) : [];
    const totalMore = moreSkills.length + moreBoundaries.length;
    const showMoreWrap = Boolean(isFocusedTable && isPlaying && totalMore > 0);
    ui.moreActionsWrap.hidden = !showMoreWrap;
    if (!showMoreWrap) {
      appState.moreDrawerOpen = false;
      ui.moreDrawer.hidden = true;
      ui.moreDrawer.replaceChildren();
      ui.moreToggleBtn.setAttribute('aria-expanded', 'false');
      return;
    }
    ui.moreToggleBtn.setAttribute('aria-expanded', String(appState.moreDrawerOpen));
    if (ui.moreToggleLabel) {
      ui.moreToggleLabel.textContent = appState.moreDrawerOpen
        ? t('moreActionsBtnOpen', { n: totalMore })
        : t('moreActionsBtn', { n: totalMore });
    }
    if (ui.moreToggleCaret) {
      ui.moreToggleCaret.textContent = appState.moreDrawerOpen ? '▴' : '▾';
    }
    ui.moreDrawer.hidden = !appState.moreDrawerOpen;
    if (!appState.moreDrawerOpen) {
      ui.moreDrawer.replaceChildren();
      return;
    }
    const frag = document.createDocumentFragment();
    const buildMoreGroup = (titleText, items, isBoundaryGroup) => {
      if (!items.length) return;
      const groupEl = document.createElement('div');
      groupEl.className = `more-group${isBoundaryGroup ? ' is-boundary-group' : ' is-skill-group'}`;
      groupEl.style.setProperty('--columns', Math.min(items.length, isBoundaryGroup ? 1 : 3));
      groupEl.dataset.moreGroup = isBoundaryGroup ? 'boundaries' : 'skills';
      const headEl = document.createElement('div');
      headEl.className = 'more-group-head';
      headEl.textContent = titleText;
      groupEl.appendChild(headEl);
      const gridEl = document.createElement('div');
      gridEl.className = 'more-grid';
      for (const item of items) {
        const itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = `more-item-btn${isBoundaryGroup ? ' is-boundary-item' : ''}${item.unaffordable ? ' is-unaffordable' : ''}`;
        itemBtn.dataset.gaAction = item.id;
        if (isBoundaryGroup) itemBtn.dataset.boundary = item.id;
        const mobileInspectable = Boolean(item.unaffordable && usesCardConfirmation());
        itemBtn.disabled = !isPlaying || (Boolean(item.unaffordable) && !mobileInspectable);
        const itemFc = !item.unaffordable ? deckForecasts[item.id] : null;
        const hrText = formatUnit(appState.currentLocale, 'hour', item.hourCost);
        const tokText = isBoundaryGroup && itemFc && itemFc.badge
          ? itemFc.badge.tokLabel
          : `+${item.tokenCost}k`;
        const hkBadge = isBoundaryGroup && BOUNDARY_HOTKEY[item.id]
          ? `<span class="hk-pill is-boundary-hk">${BOUNDARY_HOTKEY[item.id]}</span>`
          : '';
        const verbLabel = item.focusLabel || item.label || item.cmd;
        const art = getCodexCardArtPath(item.baseId || item.id, view.shift.id);
        itemBtn.innerHTML =
          `<img class="more-item-art" src="${escapeHtml(art)}" alt="" decoding="async">`
          + `<span class="more-item-top"><span class="more-item-cost">${escapeHtml(hrText)} <b>${escapeHtml(tokText)}</b></span>${hkBadge}</span>`
          + `<span class="more-item-verb">${escapeHtml(verbLabel)}</span>`
          + `<span class="more-item-cmd">${escapeHtml(item.cmd)}</span>`;
        const isMoreWorkshop = !isBoundaryGroup && !item.unaffordable && workshopActionIds.has(item.id);
        itemBtn.addEventListener('click', () => {
          if (usesCardConfirmation() && !isMoreWorkshop) {
            focusMobileAction(isBoundaryGroup ? 'boundary' : 'card', item.id);
            return;
          }
          if (item.unaffordable) return;
          if (usesCardConfirmation() && isMoreWorkshop) {
            appState.mobileFocusedAction = null;
            clearStackHoverPreview();
            renderMobileConfirmDock(getViewModel(kernel.S, appState.currentLocale));
            itemBtn.focus({ preventScroll: true });
          }
          appState.moreDrawerOpen = false;
          coord.hideCardInfo();
          coord.stepAction(item.id);
        });
        coord.attachHoverTip(itemBtn, item.id);
        const slot = document.createElement('div');
        slot.className = 'more-card-slot';
        slot.appendChild(itemBtn);
        addCardCodexLink(slot, item);
        gridEl.appendChild(slot);
      }
      groupEl.appendChild(gridEl);
      frag.appendChild(groupEl);
    };
    buildMoreGroup(t('moreSkillsGroupTitle', { n: moreSkills.length }), moreSkills, false);
    buildMoreGroup(t('moreBoundariesGroupTitle', { n: moreBoundaries.length }), moreBoundaries, true);
    ui.moreDrawer.replaceChildren(frag);
  }

  function renderInspRestKeys(view, isFocusedTable, handListOrLen) {
    if (!ui.inspRestKeys) return;
    const { actions, mission } = view;
    let maxSlot = 0;
    if (Array.isArray(handListOrLen)) {
      handListOrLen.forEach((act, idx) => {
        if (act && !act.empty) {
          const slotNum = Number.isInteger(act.slotIndex) ? act.slotIndex + 1 : idx + 1;
          if (slotNum > maxSlot) maxSlot = slotNum;
        }
      });
    } else {
      maxSlot = Math.max(0, Number(handListOrLen) || 0);
    }
    const playLabel = maxSlot === 1
      ? t('deckPlaySingle')
      : (maxSlot > 1 ? t('deckPlay', { n: maxSlot }) : '');
    const boundaryKeys = (actions.boundaries || [])
      .filter(({ id }) => BOUNDARY_HOTKEY[id])
      .map(({ id, cmd }) => (id === 'clear' ? t('deckClear') : `${BOUNDARY_HOTKEY[id]} ${cmd}`));
    const hasHack = Boolean(!mission.retroWindow && view.denisHack);
    ui.inspRestKeys.innerHTML = [
      playLabel,
      hasHack && t('deckHack'),
      !ui.moreActionsWrap.hidden && t('deckMore'),
      ...boundaryKeys,
      t(appState.moreDrawerOpen ? 'deckClose' : 'deckMenu'),
    ].filter(Boolean).map((label) => {
      const [key, ...action] = label.split(' ');
      return `<span><kbd>${escapeHtml(key)}</kbd> ${escapeHtml(action.join(' '))}</span>`;
    }).join(' · ');
  }

  function renderDeck(view) {
    appState.renderDeckCount += 1;
    appState.activeTiltCard = null;
    appState.activeTiltBox = null;
    const { resources, campaign, mission, actions, status } = view;
    const isPlaying = status === 'playing';
    const recHintId = (appState.hintData && appState.hintData.actionId && appState.hintData.level === 2) ? appState.hintData.actionId : '';
    const activeDilemmas = mission.activeDilemmas || [];
    const dilemmaActionIds = new Set();
    for (const d of activeDilemmas) {
      dilemmaActionIds.add(d.left);
      dilemmaActionIds.add(d.right);
    }
    const newlyIntroduced = new Set(INTRODUCES[campaign.stageNum] || []);
    if (view.project) {
      newlyIntroduced.delete('implement-spec');
      if (campaign.stageNum === 4) newlyIntroduced.add('implement-spec');
    }
    const isCompactOrTouch = coord.isTouchPrimary() || window.innerWidth <= 780;
    const playedSet = new Set(Array.isArray(kernel.S && kernel.S.playedSkills) ? kernel.S.playedSkills : []);

    ui.deckHint.textContent = isCompactOrTouch ? t('deckHintTouch') : t('deckHintMouse');

    const isFocusedTable = Boolean(view.policy && view.policy.focusedTable && !mission.retroWindow && Array.isArray(actions.focused));
    const isRogueliteSlots = Boolean(!view.policy || view.policy.retroMode === 'roguelite_slots');

    if (mission.retroWindow) {
      ui.handHeading.textContent = mission.retroCleared ? t('retroLogHandHeading') : t('retroHandHeading');
      if (ui.handQueuePill) ui.handQueuePill.hidden = true;
      ui.dilemmaBanner.hidden = true;
    } else {
      ui.handHeading.textContent = isFocusedTable ? t('focusedHandHeading') : t('handHeading');
      const qCount = isFocusedTable ? 0 : Number(actions.queuedCount || 0);
      if (ui.handQueuePill) {
        ui.handQueuePill.hidden = qCount <= 0;
        if (qCount > 0) {
          coord.setDisclosurePillText(ui.handQueuePill, t('handQueueBadge', { n: qCount }));
        }
      }
      if (activeDilemmas.length > 0) {
        ui.dilemmaBanner.hidden = false;
        coord.setDisclosurePillText(ui.dilemmaBanner, t('dilemmaBannerText', { label: t('dilemmaLabel'), title: activeDilemmas[0].title }));
        ui.dilemmaBanner.removeAttribute('title');
      } else {
        ui.dilemmaBanner.hidden = true;
      }
    }

    if (ui.handSkillIntro) {
      const goodMoves = kernel.S ? (Number(kernel.S.goodMoves) || 0) : 0;
      const showSkillIntro = Boolean(mission.tutorial && !mission.retroWindow && isPlaying && goodMoves < (view.policy.focusedTable ? 1 : 2));
      ui.handSkillIntro.hidden = !showSkillIntro;
      if (showSkillIntro) {
        ui.handSkillIntro.textContent = t('handSkillIntro');
      }
    }

    // Hand cards (F6: pinned 1..5 slots in normal play so surviving cards never jump!)
    const focusedHandAction = (
      !appState.activeMobileSheet
      && !coord.getActiveDialogEl()
      && document.activeElement instanceof HTMLElement
      && ui.handCards.contains(document.activeElement)
      && document.activeElement.classList.contains('playing-card')
    ) ? (document.activeElement.dataset.gaAction || null) : null;
    ui.handCards.innerHTML = '';
    const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
    const handList = mission.retroWindow
      ? actions.retro.filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip')
      : (isFocusedTable
        ? actions.focused
        : (Array.isArray(actions.skillSlots) && actions.skillSlots.length ? actions.skillSlots : actions.skills));
    const shelfFull = Boolean(!isCampaignRetro && isRogueliteSlots && mission.retroWindow && (view.synergies || []).length >= (view.maxRetroSlots || 4));
    ui.handCards.style.setProperty('--card-count', String(Math.max(1, handList.length)));
    ui.handCards.classList.toggle('is-focused-row', isFocusedTable);
    ui.handCards.classList.toggle('is-retro-hand', Boolean(mission.retroWindow));
    ui.stage.classList.toggle('in-retro-window', Boolean(mission.retroWindow));

    const shouldDealAnimate = Boolean(appState.pendingHandDeal && !coord.isMotionReduced());
    appState.pendingHandDeal = false;

    const legalNow = (!mission.retroWindow && kernel.S) ? G.legalActions() : null;
    const deckForecastIds = (!mission.retroWindow && kernel.S)
      ? [
        ...handList.filter((a) => a && !a.empty && !a.unaffordable).map((a) => a.id),
        ...(isFocusedTable ? (actions.moreSkills || []).filter((a) => a && !a.unaffordable).map((a) => a.id) : []),
        ...(isFocusedTable ? (actions.moreBoundaries || []).filter((a) => a && !a.unaffordable).map((a) => a.id) : []),
        ...(actions.boundaries || []).filter((b) => b && b.affordable !== false && !b.unaffordable).map((b) => b.id),
      ]
      : [];
    const deckForecasts = deckForecastIds.length
      ? getHandForecastMap(GAME_RULES, kernel.S, deckForecastIds, {
        locale: appState.currentLocale,
        sessionChange: coord.sessionChange,
        legalActions: legalNow,
      })
      : {};
    const workshopActionIds = getWorkshopActionIds(view, legalNow);

    handList.forEach((act, idx) => {
      const slotNum = Number.isInteger(act.slotIndex) ? act.slotIndex + 1 : idx + 1;
      const isFifthSlot = idx === 4 || slotNum === 5;
      if (act.empty) {
        const emptySlot = document.createElement('div');
        emptySlot.className = `card-slot is-empty-slot${isFifthSlot ? ' is-slot-5' : ''}`;
        emptySlot.dataset.slotIndex = String(slotNum - 1);
        emptySlot.setAttribute('aria-hidden', 'true');
        emptySlot.innerHTML = `<div class="empty-slot-box"><span class="empty-slot-label">${escapeHtml(t('emptySlotLabel'))}</span><span class="hk-pill">${slotNum}</span></div>`;
        ui.handCards.appendChild(emptySlot);
        return;
      }

      const baseActId = act.baseId || (String(act.id).startsWith('wayfinder_pick_') ? 'wayfinder' : act.id);
      const cm = CARD_META[baseActId] || CARD_META[act.id] || { suit: act.suit || 'flow', tagKey: 'cardTag_default', icon: 'spark', art: 'retro.webp' };
      const isBoundaryCard = Boolean(isFocusedTable && (act.isBoundary || cm.isBoundary));
      const isWfBranchCard = Boolean(String(act.id).startsWith('wayfinder_pick_'));
      const cardTagLabel = t(cm.tagKey || 'cardTag_default');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ga-button playing-card suit-${cm.suit}${isBoundaryCard ? ' is-boundary-card' : ''}${isWfBranchCard ? ' is-wayfinder-branch-card' : ''}`;
      btn.dataset.gaAction = act.id;
      btn.dataset.suit = cm.suit;
      if (isBoundaryCard) btn.dataset.boundary = act.id;
      btn.dataset.cardTag = cardTagLabel;
      btn.dataset.cardIdx = String(idx);
      if (['implement-spec', 'wayfinder', 'wizard', 'handoff'].includes(baseActId) || mission.retroWindow) btn.classList.add('is-foil');

      // Subtle fan arc across non-overlapping desktop row
      const midIdx = (handList.length - 1) / 2;
      const distFromCenter = idx - midIdx;
      const arcDeg = handList.length > 1 ? Math.max(-1.2, Math.min(1.2, distFromCenter * 0.55)) : 0;
      const arcY = handList.length > 1 ? Math.round(Math.abs(distFromCenter) * 1.4) : 0;
      btn.style.setProperty('--arc-r', `${arcDeg.toFixed(2)}deg`);
      btn.style.setProperty('--arc-y', `${arcY}px`);

      const isUnaffordable = Boolean(act.unaffordable);
      const mobileInspectable = isUnaffordable && usesCardConfirmation();
      btn.disabled = !isPlaying || (isUnaffordable && !mobileInspectable);
      if (isUnaffordable) {
        btn.classList.add('is-unaffordable');
        if (mobileInspectable) {
          btn.setAttribute('aria-label', t('mobileUnaffordableCardAria', {
            cmd: act.cmd,
            hours: formatUnit(appState.currentLocale, 'hour', act.hourCost),
          }));
        } else {
          btn.setAttribute('aria-disabled', 'true');
        }
      }

      const unifiedFc = (!mission.retroWindow && !isUnaffordable) ? deckForecasts[act.id] : null;
      const fcBadge = unifiedFc && unifiedFc.badge;
      const rawAfterK = Math.max(0, resources.contextK + act.tokenCost);
      const afterK = fcBadge ? fcBadge.afterK : rawAfterK;
      const afterZoneId = fcBadge
        ? fcBadge.afterZone
        : (afterK > resources.riskMax ? 'dumb' : afterK > resources.smartMax ? 'risk' : 'smart');
      const willTornado = !mission.retroWindow && !isUnaffordable && (fcBadge ? fcBadge.willTornado : afterK > resources.riskMax);
      const isReliefToken = !mission.retroWindow && !isUnaffordable && (
        fcBadge ? fcBadge.isRelief : (act.tokenCost < 0 || (resources.zone.id !== 'smart' && afterZoneId === 'smart'))
      );
      const isDilemma = !mission.retroWindow && dilemmaActionIds.has(act.id);
      const isHinted = !isUnaffordable && recHintId === act.id;
      const isNew = typeof act.isNew === 'boolean'
        ? act.isNew
        : (!mission.retroWindow && campaign.stageNum > 1 && newlyIntroduced.has(act.id) && !playedSet.has(act.id));

      if (isDilemma) btn.classList.add('is-dilemma');
      if (willTornado) btn.classList.add('risk-hot');
      if (isReliefToken) btn.classList.add('forecast-relief');
      if (isHinted) btn.classList.add('hinted');

      const hoursLabel = mission.retroWindow
        ? formatUnit(appState.currentLocale, 'hour', 0)
        : formatUnit(appState.currentLocale, 'hour', act.hourCost);
      const tokLabel = mission.retroWindow
        ? '0k'
        : (fcBadge
          ? fcBadge.tokLabel
          : (act.tokenCost < 0 ? `−${Math.abs(act.tokenCost)}k` : `+${act.tokenCost}k`));
      const tokCls = willTornado ? 'cost-hot' : (isReliefToken ? 'cost-relief' : '');
      const medalHtml =
        `<span class="c-medal">`
        + `<span class="c-cost cost-hr">${escapeHtml(hoursLabel)}</span>`
        + `<span class="c-cost cost-tok ${tokCls}">${escapeHtml(tokLabel)}</span>`
        + `</span>`;

      // Unified card anatomy (Variant C): human action headline on top, calm /command below in ALL modes
      let cmdText = act.cmd;
      let ruText = act.focusLabel || act.label || t(`act_${baseActId}_ru`);
      let retroEffectHtml = '';
      const shiftSuffix = (view.shift && view.shift.id === 'night') ? 'night' : 'day';
      let artSrc = cm.isBoundary || isBoundaryCard
        ? `assets/boundaries/${act.id}-${shiftSuffix}.webp`
        : `assets/cards/${cm.art || 'retro.webp'}`;

      if (act.id === 'retro-a' || act.id === 'retro-b' || act.id === 'retro-c') {
        const cIdx = act.id === 'retro-c' ? 2 : (act.id === 'retro-b' ? 1 : 0);
        const chip = mission.retroChoices[cIdx];
        if (chip) {
          if (isCampaignRetro) {
            cmdText = chip.envFile || `/retro · ${chip.name}`;
            ruText = chip.name;
            const principleHtml = chip.principle
              ? `<div class="c-retro-principle">${escapeHtml(chip.principle)}</div>`
              : '';

            retroEffectHtml = `<div class="c-retro-effect">${escapeHtml(chip.effect)}${principleHtml}</div>`;
            artSrc = `assets/cards/${getRetroCardArtFile(act.id, chip)}`;
            btn.dataset.retroChipId = chip.id;
          } else {
            const raritySub = chip.cursed
              ? t('retroCardCursed')
              : (chip.rarity === 'rare' ? t('retroCardRare') : t('retroCardActive'));
            ruText = chip.name;
            cmdText = `/retro · ${raritySub}`;
            if (chip.cursed) btn.classList.add('is-cursed-card');
            const cursedWarnHtml = chip.cursed ? `<div class="c-retro-warn">${escapeHtml(t('retroCursedLockWarning'))}</div>` : '';
            const effectBodyHtml = (chip.cursed && chip.tradeoff && chip.benefit)
              ? `<span class="c-retro-benefit">${escapeHtml(chip.benefit)}</span><span class="c-retro-tradeoff">⚠ ${escapeHtml(chip.tradeoff)}</span>`
              : escapeHtml(chip.effect);
            retroEffectHtml = `<div class="c-retro-effect">${effectBodyHtml}${cursedWarnHtml}</div>`;
            artSrc = `assets/cards/${getRetroCardArtFile(act.id, chip)}`;
            btn.dataset.retroChipId = chip.id;
          }
        }
      } else if (act.id === 'retro-log') {
        ruText = t('retroLogSub');
        cmdText = t('retroLogCmd');

        retroEffectHtml = `<div class="c-retro-effect">${escapeHtml(t('retroLogEffect'))}</div>`;
        artSrc = `assets/cards/${getRetroCardArtFile(act.id)}`;
      }

      const isWorkshopCard = !mission.retroWindow && !isUnaffordable && workshopActionIds.has(act.id);
      btn.dataset.cardKind = isWorkshopCard ? 'workshop' : 'instant';
      if (isWorkshopCard) btn.classList.add('is-workshop-card');
      // Prioritized <=2 non-overlapping badges on every card face (Variant C)
      const urgentBadges = [];
      const forecastBadges = [];
      const metaBadges = [];
      if (isUnaffordable) {
        urgentBadges.push(`<span class="c-pill pill-tornado">${escapeHtml(t('cardUnaffordable'))}</span>`);
      }
      if (!willTornado && act.reviewRisk > 0) {
        const warning = act.id === 'diagnose' && isFocusedTable
          ? t('diagnoseRiskBadge', { risk: act.reviewRisk, n: DIAGNOSE_FIX_HOURS })
          : t('riskReviewBadge', { n: act.reviewRisk });
        urgentBadges.push(`<span class="c-pill pill-risk">⚠ ${escapeHtml(warning)}</span>`);
      } else if (
        !willTornado
        && !mission.retroWindow
        && (act.id === 'grill' || act.id === 'grill-me' || act.id === 'to-spec' || act.id === 'to-tickets')
        && afterK > resources.smartMax
        && afterK <= resources.riskMax
      ) {
        urgentBadges.push(`<span class="c-pill pill-risk">⚠ ${escapeHtml(t('noisySpecBadge'))}</span>`);
      }
      if (!mission.retroWindow && !isUnaffordable && !(isFocusedTable && isBoundaryCard && act.id === 'clear')) {
        const forecastKey = afterZoneId === 'dumb'
          ? 'cardForecastDumb'
          : afterZoneId === 'risk'
            ? 'cardForecastRisk'
            : 'cardForecastSmart';
        const forecastCls = afterZoneId === 'dumb'
          ? 'c-pill c-forecast pill-tornado is-dumb'
          : afterZoneId === 'risk'
            ? 'c-pill c-forecast is-risk'
            : 'c-pill c-forecast is-smart';
        forecastBadges.push(
          `<span class="${forecastCls}" data-forecast-k="${afterK}" data-forecast-zone="${afterZoneId}">${escapeHtml(t(afterZoneId === 'smart' ? 'stackAfter' : forecastKey, { k: afterK }))}</span>`,
        );
      }
      if (isWorkshopCard) {
        metaBadges.push(`<span class="c-pill pill-workshop">${escapeHtml(t('cardWorkshopBadge'))}</span>`);
      }
      if (isBoundaryCard) {
        metaBadges.push(`<span class="c-pill pill-boundary">${escapeHtml(t('focusedBoundaryBadge'))}</span>`);
      }
      if (isWfBranchCard && act.branchTypeLabel) {
        metaBadges.push(`<span class="c-pill pill-wf-branch">${escapeHtml(act.branchTypeLabel)}</span>`);
        if (act.hasFogLink) metaBadges.push(`<span class="c-pill pill-wf-branch">${escapeHtml(t('wfBonus'))}</span>`);
      }
      if (isDilemma) {
        metaBadges.push(`<span class="c-pill pill-dilemma">⚖ ${escapeHtml(t('dilemmaLabel'))}</span>`);
      }
      if (isNew) {
        metaBadges.push(`<span class="c-pill pill-new">${escapeHtml(t('newBadge'))}</span>`);
      }
      if (act.modelInvoked) {
        metaBadges.push(`<span class="c-pill pill-model" title="${escapeHtml(t('modelInvokedTip'))}">${escapeHtml(t('modelInvokedBadge'))}</span>`);
      }
      const badges = [...urgentBadges, ...forecastBadges, ...metaBadges].slice(0, 2);

      const artLoading = (!appState.standaloneCodex && (act.id === 'setup' || act.id === 'grill' || act.id === 'implement')) ? 'eager' : 'lazy';
      const bKeyPill = isBoundaryCard && BOUNDARY_HOTKEY[act.id]
        ? `<span class="hk-pill is-boundary-hk">${BOUNDARY_HOTKEY[act.id]}</span>`
        : '';
      const effectKey = INTRO_EFFECTS[baseActId];
      const introEffect = mission.tutorial && effectKey && mission.prepProgress?.done === 0
        ? `<div class="c-intro-effect">${escapeHtml(t(effectKey))}</div>`
        : (act.cardEffect ? `<div class="c-stage-effect">${escapeHtml(act.cardEffect)}</div>` : '');
      const cardBodyHtml =
        (badges.length ? `<div class="c-badges">${badges.join('')}</div>` : '')
        + `<div class="c-ru is-focus-verb">${escapeHtml(ruText)}</div>`
        + introEffect
        + `<div class="c-cmd-row"><div class="c-cmd">${escapeHtml(cmdText)}</div><span class="c-suit-dot" aria-hidden="true"></span></div>`
        + retroEffectHtml;
      btn.innerHTML =
        medalHtml
        + `<div class="c-fullart">`
        + `<img class="c-art-img" src="${escapeHtml(artSrc)}" alt="" loading="${artLoading}" decoding="async">`
        + `<span class="c-vignette" aria-hidden="true"></span>`
        + `<div class="c-top-right">`
        + (isHinted ? `<span class="foot-hint-tag">${escapeHtml(t('cardHintTag'))}</span>` : '')
        + bKeyPill
        + `<span class="hk-pill">${slotNum}</span>`
        + `</div>`
        + `<div class="c-body">`
        + cardBodyHtml
        + `</div>`
        + `</div>`;

      btn.addEventListener('click', () => {
        if (usesCardConfirmation() && !isWorkshopCard) {
          focusMobileAction(mission.retroWindow ? 'retro' : (isBoundaryCard ? 'boundary' : 'card'), act.id);
          return;
        }
        if (isUnaffordable) return;
        if (usesCardConfirmation() && isWorkshopCard) {
          appState.mobileFocusedAction = null;
          clearStackHoverPreview();
          renderMobileConfirmDock(getViewModel(kernel.S, appState.currentLocale));
          btn.focus({ preventScroll: true });
        }
        if (mission.retroWindow) {
          coord.selectRetroCard(act.id, shelfFull);
          return;
        }
        coord.hideCardInfo();
        coord.stepAction(act.id);
      });
      btn.addEventListener('pointerenter', () => {
        coord.spreadHandNeighbors(idx);
        if (btn.parentElement) {
          appState.activeTiltCard = btn;
          appState.activeTiltBox = btn.parentElement.getBoundingClientRect();
        }
        if (ui.botPortrait && coord.isElementRendered(ui.botPortrait)) {
          appState.cachedBotPortraitCenter = coord.getElCenter(ui.botPortrait);
        }
      });
      btn.addEventListener('pointerleave', () => {
        coord.spreadHandNeighbors(null);
        if (appState.activeTiltCard === btn) {
          appState.activeTiltCard = null;
          appState.activeTiltBox = null;
        }
      });
      btn.addEventListener('focus', () => coord.spreadHandNeighbors(idx));
      btn.addEventListener('blur', () => coord.spreadHandNeighbors(null));
      coord.attachHoverTip(btn, act.id);

      const slot = document.createElement('div');
      slot.className = `card-slot${isFifthSlot ? ' is-slot-5' : ''}${shouldDealAnimate ? ' is-dealing' : ''}`;
      slot.dataset.slotIndex = String(slotNum - 1);
      if (shouldDealAnimate) {
        slot.style.setProperty('--deal-idx', String(idx));
        slot.style.setProperty('--fan', String(distFromCenter));
      }
      slot.appendChild(btn);

      if (appState.dict[`learn_${baseActId}_when`]) {
        slot.appendChild(coord.createInfoTriggerButton(act.id, act.cmd));
      }

      addCardCodexLink(slot, act);
      ui.handCards.appendChild(slot);
    });

    // Inline 2nd row "More actions (N)" (Hybrid B+C, ship_week_v2 only)
    renderMoreDrawerSection(view, deckForecasts, isFocusedTable, isPlaying, workshopActionIds);

    if (!appState.moreDrawerOpen && appState.deskScrollBeforeDrawer !== null) {
      resetScrollAfterDrawerClose();
    }

    if (focusedHandAction && !appState.activeMobileSheet && !coord.getActiveDialogEl()) {
      const restoredCard = ui.handCards.querySelector(`.playing-card[data-ga-action="${CSS.escape(focusedHandAction)}"]`);
      if (restoredCard && !restoredCard.disabled && !restoredCard.closest('[hidden]') && !restoredCard.closest('[inert]')) {
        restoredCard.focus({ preventScroll: true });
      }
    }

    // Explicit 1-click Skip /retro button across ALL modes (Ship Week, Open Run, Daily Grill)
    if (ui.retroSkipBar) {
      const skipAct = mission.retroWindow && isPlaying
        ? (actions.retro || []).find((a) => a.id === 'retro_skip')
        : null;
      if (skipAct) {
        ui.retroSkipBar.hidden = false;

        ui.retroSkipBar.innerHTML =
          `<button type="button" class="ga-button tab-btn retro-skip-btn" data-ga-action="retro_skip">${escapeHtml(skipAct.label || t('retroSkipCampaignBtn'))}</button>`;
        const skipBtn = ui.retroSkipBar.querySelector('[data-ga-action="retro_skip"]');
        if (skipBtn) {
          skipBtn.addEventListener('click', () => {
            coord.hideCardInfo();
            coord.stepAction('retro_skip');
          });
        }
      } else {
        ui.retroSkipBar.hidden = true;
        ui.retroSkipBar.innerHTML = '';
      }
    }

    // Mobile M2: optional quick trigger for /retro Replace/Salvage Sheet when Guardrail shelf is full
    let openRetroBtn = ui.objects ? ui.objects.querySelector('#mobile-retro-sheet-trigger') : null;
    if (isMobileM2Viewport() && shelfFull && isPlaying && ui.objects) {
      const ownedCount = (view.synergies || []).length;
      const maxSlotsCount = view.maxRetroSlots || 4;
      if (!openRetroBtn) {
        openRetroBtn = document.createElement('button');
        openRetroBtn.type = 'button';
        openRetroBtn.className = 'rsb-mobile-open-btn';
        openRetroBtn.id = 'mobile-retro-sheet-trigger';
        openRetroBtn.setAttribute('aria-controls', 'retro-salvage-bar');
        openRetroBtn.addEventListener('click', () => {
          soundEngine.playClick();
          openMobileSheet('retro');
          syncDOM();
        });
        ui.objects.appendChild(openRetroBtn);
      }
      openRetroBtn.textContent = t('mobileRetroOpenBtn', { cur: ownedCount, max: maxSlotsCount });
      openRetroBtn.setAttribute('aria-expanded', String(appState.activeMobileSheet === 'retro'));
    } else if (openRetroBtn) {
      openRetroBtn.remove();
    }

    // SG-PX-11: Visible Pre-OT6 Overtime Pit-Stop banner before OT6 (Day 11)
    const pitStop = mission.retroWindow && isPlaying ? mission.preOt6PitStop : null;
    if (ui.shelfSpace) ui.shelfSpace.classList.toggle('is-pitstop', Boolean(pitStop));
    if (ui.shelfChipsBar) ui.shelfChipsBar.classList.toggle('is-pitstop', Boolean(pitStop));
    if (ui.retroPitstopBanner) {
      if (pitStop) {
        ui.retroPitstopBanner.hidden = false;
        const shiftIds = (pitStop.shiftingChips || []).map((c) => c.id).join(',');
        const pitSig = `${appState.currentLocale}|${pitStop.nextDay}|${shiftIds}`;
        if (ui.retroPitstopBanner.dataset.sig !== pitSig) {
          ui.retroPitstopBanner.dataset.sig = pitSig;
          const modsHtml = (pitStop.nextModifiers || [])
            .filter((mod) => mod.isMilestone || mod.key === 'ot_mod_free_cap_0' || mod.key === 'ot_mod_budget' || mod.key === 'ot_mod_smart_cap')
            .map((mod) => `<span class="pitstop-mod-pill${mod.isMilestone ? ' is-milestone' : ''}">${escapeHtml(mod.text)}</span>`)
            .join('');
          const shiftHtml = (pitStop.shiftingChips && pitStop.shiftingChips.length > 0)
            ? `<div class="pitstop-shift-list">`
              + `<span class="pitstop-shift-head">${escapeHtml(t('preOt6PitstopShiftingHead'))}</span>`
              + pitStop.shiftingChips
                .map((c) => `<span class="pitstop-shift-item" title="${escapeHtml(c.ot6Note)}">${escapeHtml(c.name)}</span>`)
                .join('')
              + `</div>`
            : `<div class="pitstop-shift-clean">${escapeHtml(t('preOt6PitstopNoShift'))}</div>`;
          ui.retroPitstopBanner.innerHTML =
            `<div class="pitstop-head">`
            + `<span class="pitstop-badge">${escapeHtml(t('preOt6PitstopBadge'))}</span>`
            + `<strong class="pitstop-title">${escapeHtml(t('preOt6PitstopTitle', { day: pitStop.nextDay, ot: pitStop.nextOvertimeDay }))}</strong>`
            + `</div>`
            + `<div class="pitstop-mods">${modsHtml}</div>`
            + shiftHtml;
        }
      } else {
        ui.retroPitstopBanner.hidden = true;
        ui.retroPitstopBanner.innerHTML = '';
        delete ui.retroPitstopBanner.dataset.sig;
      }
    }

    // Round 11 (Q1-A / Q9-A): 4-Slot (or 5-Slot Lena) Shelf Replace / Salvage bar (inline on desktop, unified Bottom Sheet on mobile M2!)
    if (ui.retroSalvageBar) {
      const mobileRetroActive = isMobileM2Viewport();
      const showRetroBar = Boolean(shelfFull && isPlaying && (!mobileRetroActive || appState.activeMobileSheet === 'retro'));
      if (showRetroBar) {
        ui.retroSalvageBar.hidden = false;
        const owned = view.synergies || [];
        const maxSlotsCount = view.maxRetroSlots || 4;
        const salvageHealPct = mission.retroSalvageHealPct ?? 15;
        const salvageHealLabel = mission.retroSalvageRestoresS
          ? t('retroSalvageHealDefuseSBtn', { pct: salvageHealPct })
          : (mission.retroSalvageDefusesBomb
            ? t('retroSalvageHealDefuseBtn', { pct: salvageHealPct })
            : t('retroSalvageHealBtn', { pct: salvageHealPct }));
        const resolvePendingRetroCard = () => {
          if (!appState.pendingRetroReplaceChoice) return null;
          const act = handList.find((a) => a.id === appState.pendingRetroReplaceChoice);
          if (!act) return null;
          if (act.id === 'retro-a' || act.id === 'retro-b' || act.id === 'retro-c') {
            const cIdx = act.id === 'retro-c' ? 2 : (act.id === 'retro-b' ? 1 : 0);
            const chip = (mission.retroChoices || [])[cIdx];
            return { id: act.id, name: (chip && chip.name) || act.cmd || act.id };
          }
          if (act.id === 'retro-log') {
            return { id: act.id, name: t('retroLogCmd') };
          }
          return { id: act.id, name: act.cmd || act.id };
        };
        const pendingCard = resolvePendingRetroCard();
        if (appState.pendingRetroReplaceChoice && !pendingCard) {
          appState.pendingRetroReplaceChoice = null;
        }
        if (isMobileM2Viewport()) {
          const slotsHtml = owned.map((syn, si) =>
            `<button type="button" class="ga-button tab-btn rsb-slot-btn${syn.rarity === 'cursed' ? ' is-cursed' : ''}" data-slot="${si}"${pendingCard ? '' : ' disabled aria-disabled="true"'}>${escapeHtml(t('retroReplaceSlotBtn', { slot: si + 1, name: syn.name }))}</button>`,
          ).join('');
          const titleText = pendingCard
            ? t('retroShelfFullPick', { cur: owned.length, max: maxSlotsCount, name: pendingCard.name })
            : t('mobileRetroPickCardFirst', { cur: owned.length, max: maxSlotsCount });
          ui.retroSalvageBar.innerHTML =
            `<div class="mobile-sheet-grabber" aria-hidden="true"></div>`
            + `<div class="mobile-sheet-head-row">`
            + `<span class="mobile-sheet-title" id="rsb-sheet-title">${escapeHtml(t('mobileRetroSheetTitle', { cur: owned.length, max: maxSlotsCount }))}</span>`
            + `<button type="button" class="mobile-sheet-close" id="rsb-sheet-close" aria-label="${escapeHtml(t('closeBtn'))}">×</button>`
            + `</div>`
            + `<div class="rsb-title">${escapeHtml(titleText)}</div>`
            + `<div class="rsb-slots-scroll">${slotsHtml}</div>`
            + `<div class="rsb-sticky-foot">`
            + `<div class="rsb-salvage-row">`
            + `<button type="button" class="ga-button tab-btn" id="rsb-hours">${escapeHtml(t('retroSalvageHoursBtn'))}</button>`
            + `<button type="button" class="ga-button tab-btn${mission.retroSalvageDefusesBomb ? ' is-rehab' : ''}" id="rsb-heal">${escapeHtml(salvageHealLabel)}</button>`
            + `</div>`
            + `<button type="button" class="ga-button tab-btn" id="rsb-cancel">${escapeHtml(t('mobileBackBtn'))}</button>`
            + `</div>`;
          if (pendingCard) {
            ui.retroSalvageBar.querySelectorAll('.rsb-slot-btn').forEach((sb) => {
              sb.addEventListener('click', () => coord.stepAction(pendingCard.id, { replaceSlot: Number(sb.dataset.slot) }));
            });
          }
          const hBtn = ui.retroSalvageBar.querySelector('#rsb-hours');
          const hpBtn = ui.retroSalvageBar.querySelector('#rsb-heal');
          const cancelBtn = ui.retroSalvageBar.querySelector('#rsb-cancel');
          const closeBtn = ui.retroSalvageBar.querySelector('#rsb-sheet-close');
          if (hBtn) hBtn.addEventListener('click', () => coord.stepAction('retro-salvage-hours'));
          if (hpBtn) hpBtn.addEventListener('click', () => coord.stepAction('retro-salvage-heal'));
          const dismissRetroSheet = () => {
            appState.pendingRetroReplaceChoice = null;
            closeMobileSheet({ clearRetro: true });
            syncDOM();
          };
          if (cancelBtn) cancelBtn.addEventListener('click', dismissRetroSheet);
          if (closeBtn) closeBtn.addEventListener('click', dismissRetroSheet);
        } else if (pendingCard) {
          ui.retroSalvageBar.innerHTML =
            `<div class="rsb-title">${escapeHtml(t('retroShelfFullPick', { cur: owned.length, max: maxSlotsCount, name: pendingCard.name }))}</div>`
            + `<div class="rsb-btns">`
            + `<button type="button" class="ga-button tab-btn" id="rsb-cancel">${escapeHtml(t('retroCancelBtn'))}</button>`
            + `<button type="button" class="ga-button tab-btn" id="rsb-hours">${escapeHtml(t('retroSalvageHoursBtn'))}</button>`
            + `<button type="button" class="ga-button tab-btn${mission.retroSalvageDefusesBomb ? ' is-rehab' : ''}" id="rsb-heal">${escapeHtml(salvageHealLabel)}</button>`
            + `</div>`;
          const cancelBtn = ui.retroSalvageBar.querySelector('#rsb-cancel');
          const hBtn = ui.retroSalvageBar.querySelector('#rsb-hours');
          const hpBtn = ui.retroSalvageBar.querySelector('#rsb-heal');
          if (cancelBtn) cancelBtn.addEventListener('click', () => { appState.pendingRetroReplaceChoice = null; syncDOM(); });
          if (hBtn) hBtn.addEventListener('click', () => coord.stepAction('retro-salvage-hours'));
          if (hpBtn) hpBtn.addEventListener('click', () => coord.stepAction('retro-salvage-heal'));
        } else {
          ui.retroSalvageBar.innerHTML =
            `<div class="rsb-title">${escapeHtml(t('retroShelfFullHint', { cur: owned.length, max: maxSlotsCount }))}</div>`
            + `<div class="rsb-btns">`
            + `<button type="button" class="ga-button tab-btn" id="rsb-hours">${escapeHtml(t('retroSalvageHoursBtn'))}</button>`
            + `<button type="button" class="ga-button tab-btn${mission.retroSalvageDefusesBomb ? ' is-rehab' : ''}" id="rsb-heal">${escapeHtml(salvageHealLabel)}</button>`
            + `</div>`;
          const hBtn = ui.retroSalvageBar.querySelector('#rsb-hours');
          const hpBtn = ui.retroSalvageBar.querySelector('#rsb-heal');
          if (hBtn) hBtn.addEventListener('click', () => coord.stepAction('retro-salvage-hours'));
          if (hpBtn) hpBtn.addEventListener('click', () => coord.stepAction('retro-salvage-heal'));
        }
      } else {
        ui.retroSalvageBar.hidden = true;
        ui.retroSalvageBar.innerHTML = '';
        if (appState.activeMobileSheet === 'retro') closeMobileSheet({ clearRetro: true });
      }
    }

    // Round 11 (Q2-A / Q10-A): Denis's Temptation Hack Card in separate purple pocket!
    if (ui.denisHackPocket) {
      const hack = !mission.retroWindow && isPlaying ? view.denisHack : null;
      ui.denisHackPocket.hidden = !hack;
      if (hack) {
        const S = kernel.S;
        const hackCost = S ? GAME_RULES.tokenCost(S, 'denis_hack') : 0;
        const willTornado = hackCost > 0 && (((S && S.contextK) || 0) + hackCost > resources.riskMax);
        const hpBadge = `<span class="c-pill pill-risk">${escapeHtml(t('denisHackHpBadge', { hp: hack.immediateHpLoss || 10 }))}</span>`;
        const canRehabSingle = Boolean(hack.canRehabilitate && (hack.unrehabilitatedHacks || 0) === 0);
        const noSBadge = canRehabSingle
          ? `<span class="c-pill pill-rehab">${escapeHtml(t('denisHackNoSRehabBadge'))}</span>`
          : `<span class="c-pill pill-risk">${escapeHtml(t('denisHackNoSBadge'))}</span>`;
        const tornadoBadge = willTornado
          ? `<span class="c-pill pill-tornado">⚡ ${escapeHtml(t('riskTornadoBadge'))}</span>`
          : '';
        const finalRiskPct = Number(hack.finalStageRiskPct || 25);
        const finalWarnText = hack.finalStageEffect === 'noise'
          ? t('denisHackFinalStageWarn_noise')
          : (hack.finalStageEffect === 'jargon'
            ? t('denisHackFinalStageWarn_jargon')
            : (finalRiskPct === 25 ? t('denisHackFinalStageWarn') : t('denisHackFinalStageWarn_pct', { pct: finalRiskPct })));
        const finalStageBadge = (hack.isFinalStage && hack.finalStageEffect !== 'none')
          ? `<span class="c-pill pill-tornado dh-final-warn">⚠ ${escapeHtml(finalWarnText)}</span>`
          : '';
        const denisBadges = [tornadoBadge, finalStageBadge, hpBadge, noSBadge].filter(Boolean).slice(0, 2);
        const badgesHtml = `<span class="dh-badges">${denisBadges.join('')}</span>`;
        const hackAria = t('denisHackBtnAria', { cmd: hack.cmd, title: hack.title, key: 'D' });
        ui.denisHackPocket.innerHTML =
          `<div class="denis-hack-slot">`
          + `<div class="dh-head">`
          + `<span class="dh-head-title"><span aria-hidden="true">😈 </span>${escapeHtml(t('denisHackStickerHead'))}</span>`
          + `<span class="hk-pill dh-hk-pill" aria-hidden="true">D</span>`
          + `<button type="button" class="c-info-trigger boundary-info-trigger info-disclosure-btn denis-hack-info-trigger" title="${escapeHtml(t('cardInfoBtnTitle'))}" aria-label="${escapeHtml(t('cardInfoBtnAria', { cmd: hack.cmd }))}" aria-expanded="false" aria-controls="card-info">ⓘ</button>`
          + `</div>`
          + `<button type="button" class="ga-button denis-hack-btn" data-ga-action="denis_hack" aria-keyshortcuts="D" aria-label="${escapeHtml(hackAria)}">`
          + `<span class="dh-art" aria-hidden="true"><img src="assets/cards/denis-hack.webp" alt="" loading="lazy" decoding="async"></span>`
          + `<span class="dh-body">`
          + `<span class="dh-left">`
          + `${badgesHtml}`
          + `<span class="dh-gain">${escapeHtml(hack.title)}</span>`
          + `<strong class="dh-cmd">${escapeHtml(hack.cmd)}</strong>`
          + `<span class="dh-cost">${escapeHtml(hack.costText)}</span>`
          + `</span>`
          + `</span>`
          + `</button>`
          + `</div>`;
        const dBtn = ui.denisHackPocket.querySelector('.denis-hack-btn');
        const infoBtn = ui.denisHackPocket.querySelector('.denis-hack-info-trigger');
        if (dBtn) {
          dBtn.addEventListener('click', () => {
            if (isMobileM2Viewport()) {
              focusMobileAction('denis', 'denis_hack');
              return;
            }
            coord.hideCardInfo();
            coord.stepAction('denis_hack');
          });
          dBtn.addEventListener('pointerenter', (e) => {
            showStackHoverPreview('denis_hack');
            if (!coord.canUseHoverTooltip(e)) return;
            const payload = coord.buildDenisHackDisclosurePayload(hack);
            if (payload) coord.showCustomInfo(payload, dBtn, { pin: false, anchorMeta: { type: 'denis-hack' } });
          });
          dBtn.addEventListener('pointerleave', () => {
            clearStackHoverPreview();
            if (!appState.infoPinned && appState.infoOwner === dBtn) coord.hideCardInfo();
          });
          dBtn.addEventListener('focus', () => {
            showStackHoverPreview('denis_hack');
            if (coord.isDesktopAnchoredInspector() && !appState.infoPinned && !appState.activeModal && !appState.activeTour && !appState.activeComic && !appState.pendingRetroReplaceChoice) {
              const payload = coord.buildDenisHackDisclosurePayload(hack);
              if (payload) coord.showCustomInfo(payload, dBtn, { pin: false, anchorMeta: { type: 'denis-hack' } });
            }
          });
          dBtn.addEventListener('blur', () => {
            clearStackHoverPreview();
            if (!appState.infoPinned && appState.infoOwner === dBtn) coord.hideCardInfo();
          });
        }
        if (infoBtn) {
          coord.bindDisclosureTrigger(infoBtn, () => coord.buildDenisHackDisclosurePayload(hack), { type: 'denis-hack' });
        }
      } else {
        ui.denisHackPocket.innerHTML = '';
      }
    }

    // Phase Boundary Panel (/clear, /handoff, Subagent, /compact) + Mobile M2 triggers
    const hasClearBoundary = (actions.boundaries || []).some((b) => b.id === 'clear' && b.affordable !== false && !b.unaffordable);
    if (ui.mobileClearSelect) {
      const showClearBtn = Boolean(!isFocusedTable && isMobileM2Viewport() && isPlaying && hasClearBoundary);
      ui.mobileClearSelect.hidden = !showClearBtn;
      ui.mobileClearSelect.setAttribute('aria-label', t('mobileClearSelectAria'));
    }
    if (ui.mobilePhaseTrigger) {
      const showPhaseBtn = Boolean(!isFocusedTable && isMobileM2Viewport() && isPlaying && actions.boundaries.length > 0);
      ui.mobilePhaseTrigger.hidden = !showPhaseBtn;
      if (showPhaseBtn) {
        ui.mobilePhaseTrigger.textContent = t('mobilePhaseTrigger', { n: actions.boundaries.length });
        ui.mobilePhaseTrigger.classList.toggle('is-urgent', resources.zone.id !== 'smart');
        ui.mobilePhaseTrigger.setAttribute('aria-expanded', String(appState.activeMobileSheet === 'boundaries'));
      }
    }
    ui.boundaryControls.innerHTML = '';
    renderInspRestKeys(view, isFocusedTable, handList);
    if (appState.activeModal === 'guide') {
      coord.syncGuideCurrentRoute(view);
    }
    if (isFocusedTable) {
      if (ui.phaseTree) ui.phaseTree.hidden = true;
      return;
    }
    if (actions.boundaries.length < 2) {
      ui.phaseTree.hidden = true;
    } else {
      ui.phaseTree.hidden = false;
      const unlockedNames = actions.boundaries.map((b) => b.cmd).join(' → ');
      ui.phaseTree.textContent = t('phaseTreeContinue', { list: unlockedNames });
    }
    if (!actions.boundaries.length) {
      ui.boundaryControls.innerHTML = `<div class="phase-empty">${escapeHtml(t('phaseEmpty'))}</div>`;
    } else {
      for (const b of actions.boundaries) {
        const slot = document.createElement('div');
        slot.className = 'boundary-slot';
        slot.dataset.boundaryId = b.id;

        const isUnaffordable = b.affordable === false || Boolean(b.unaffordable);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ga-button phase-switch is-${b.id}`;
        btn.dataset.gaAction = b.id;
        btn.dataset.boundary = b.id;
        btn.disabled = !isPlaying || isUnaffordable;

        const isHinted = !isUnaffordable && recHintId === b.id;
        const isDilemma = !mission.retroWindow && !isUnaffordable && dilemmaActionIds.has(b.id);
        const isNew = !mission.retroWindow && Boolean(b.isNew);
        const willTornado = Boolean(!mission.retroWindow && !isUnaffordable && b.willTornado);
        const bFc = (!mission.retroWindow && !isUnaffordable) ? deckForecasts[b.id] : null;
        const bBadge = bFc && bFc.badge;
        const bAfterK = bBadge ? bBadge.afterK : Math.max(0, resources.contextK + (b.tokenCost || 0));
        const isBoundaryRelief = Boolean(!mission.retroWindow && !isUnaffordable && !willTornado && bBadge && bBadge.isRelief);
        if (isUnaffordable) btn.classList.add('is-unaffordable');
        if (isHinted) btn.classList.add('hinted');
        if (isDilemma) btn.classList.add('is-dilemma');
        if (isNew) btn.classList.add('is-new');
        if (willTornado) btn.classList.add('risk-hot');
        if (isBoundaryRelief) {
          btn.classList.add('forecast-relief');
          btn.dataset.relief = '1';
          btn.dataset.forecastK = String(bAfterK);
        }

        const BOUNDARY_SHORT_KEY = {
          clear: 'pb_short_clear',
          handoff: 'pb_short_handoff',
          subagent: 'pb_short_subagent',
          compact: 'pb_short_compact',
        };
        const shortKey = BOUNDARY_SHORT_KEY[b.id];
        const isDefaultLabel = !b.label || b.label === t(`act_${b.id}_ru`);
        let subLabel = (isDefaultLabel && shortKey && appState.dict[shortKey]) ? t(shortKey) : (b.label || t(`act_${b.id}_ru`));
        if (mission.retroWindow && b.id === 'clear') {
          subLabel = coord.getRetroClearLabel(mission);
        } else if (b.tokenCost > 0) {
          subLabel = `${subLabel} +${b.tokenCost}k`;
        }

        const costText = b.hourCost === 0 ? t('freeCost') : formatUnit(appState.currentLocale, 'hour', b.hourCost);
        const costClass = `${b.hourCost === 0 ? 'p-cost is-free' : 'p-cost'}${isBoundaryRelief ? ' cost-relief' : ''}`;
        const newBadgeHtml = isNew ? `<span class="c-pill pill-new">${escapeHtml(t('newBadge'))}</span>` : '';
        const unaffordableBadgeHtml = isUnaffordable
          ? `<span class="c-pill pill-tornado">${escapeHtml(t('cardUnaffordable'))}</span>`
          : '';
        const tornadoBadgeHtml = willTornado
          ? `<span class="c-pill pill-tornado">⚡ ${escapeHtml(t('riskTornadoBadge'))}</span>`
          : '';

        const boundaryForecast = !mission.retroWindow
          ? (bFc ? bFc.tooltip : coord.buildActionForecast(b.id))
          : (b.id === 'clear'
            ? {
              zone: (mission.retroCleared || !(mission.retroChoices && mission.retroChoices.length)) ? 'dumb' : 'risk',
              text: coord.getRetroClearLabel(mission),
            }
            : null);
        const boundaryForecastHtml = boundaryForecast && boundaryForecast.text
          ? `<span class="p-forecast is-${escapeHtml(boundaryForecast.zone || 'smart')}">${escapeHtml(boundaryForecast.text)}</span>`
          : '';

        btn.innerHTML =
          `<span class="pb-led-strip" aria-hidden="true"></span>`
          + `<span class="pb-body">`
          + `<span class="p-head">`
          + `<span class="p-left"><span class="c-cmd">${escapeHtml(b.cmd)}</span><span class="hk-pill">${BOUNDARY_HOTKEY[b.id] || ''}</span></span>`
          + `<span class="p-right"><span class="${costClass}">${escapeHtml(costText)}</span></span>`
          + `</span>`
          + `<span class="p-meta">${unaffordableBadgeHtml}${newBadgeHtml}${tornadoBadgeHtml}<span class="c-ru">${escapeHtml(subLabel)}</span></span>`
          + boundaryForecastHtml
          + `</span>`;

        btn.addEventListener('click', () => {
          if (isUnaffordable) return;
          coord.hideCardInfo();
          coord.stepAction(b.id);
        });
        coord.attachHoverTip(btn, b.id);
        slot.appendChild(btn);

        if (appState.dict[`learn_${b.id}_when`]) {
          slot.appendChild(coord.createInfoTriggerButton(b.id, b.cmd, 'boundary-info-trigger'));
        }

        ui.boundaryControls.appendChild(slot);
      }
    }
  }

  function resetScrollAfterDrawerClose() {
    const targetScroll = appState.deskScrollBeforeDrawer !== null ? appState.deskScrollBeforeDrawer : 0;
    appState.deskScrollBeforeDrawer = null;
    const desk = ui.deskWorld && ui.deskWorld.querySelector('.desk-content');
    if (desk) desk.scrollTop = targetScroll;
    if (ui.stage && ui.stage.scrollTop > 0) ui.stage.scrollTop = 0;
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function toggleMoreDrawer() {
    appState.moreDrawerOpen = !appState.moreDrawerOpen;
    const S = kernel.S;
    if (!S) return;
    const view = getViewModel(S, appState.currentLocale);
    const { mission, actions, status } = view;
    const isPlaying = status === 'playing';
    const isFocusedTable = Boolean(view.policy && view.policy.focusedTable && !mission.retroWindow && Array.isArray(actions.focused));
    const moreIds = appState.moreDrawerOpen && isFocusedTable
      ? [
        ...(actions.moreSkills || []).filter((a) => a && !a.unaffordable).map((a) => a.id),
        ...(actions.moreBoundaries || []).filter((a) => a && !a.unaffordable).map((a) => a.id),
      ]
      : [];
    const deckForecasts = moreIds.length
      ? getHandForecastMap(GAME_RULES, S, moreIds, { locale: appState.currentLocale, sessionChange: coord.sessionChange })
      : {};
    const legalNow = (!mission.retroWindow && kernel.S) ? G.legalActions() : null;
    const workshopActionIds = getWorkshopActionIds(view, legalNow);
    renderMoreDrawerSection(view, deckForecasts, isFocusedTable, isPlaying, workshopActionIds);
    const handList = mission.retroWindow
      ? actions.retro.filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip')
      : (isFocusedTable ? actions.focused : (Array.isArray(actions.skillSlots) && actions.skillSlots.length ? actions.skillSlots : actions.skills));
    renderInspRestKeys(view, isFocusedTable, handList);
    if (ui.mcdIdle && !appState.mobileFocusedAction) {
      ui.mcdIdle.textContent = appState.moreDrawerOpen ? t('mobileMoreIdle') : t('mobileConfirmIdle');
    }
    if (!appState.moreDrawerOpen) {
      coord.hideCardInfo();
      resetScrollAfterDrawerClose();
      return;
    }
    // Batch layout reads after the single DOM write commit to avoid interleaved read/write thrashing.
    requestAnimationFrame(() => {
      if (!appState.moreDrawerOpen) return;
      const desk = ui.deskWorld.querySelector('.desk-content');
      if (!ui.moreDrawer || ui.moreDrawer.hidden || !desk || !desk.clientHeight) return;
      const drawerRect = ui.moreDrawer.getBoundingClientRect();
      const deskRect = desk.getBoundingClientRect();
      const prevScrollTop = desk.scrollTop;
      const overflow = drawerRect.bottom + 10 - deskRect.bottom;
      if (overflow > 0) {
        appState.deskScrollBeforeDrawer = prevScrollTop;
        desk.scrollTop = prevScrollTop + overflow;
      }
    });
  }

  function applyHideBadgesToggle(checked) {
    if (coord.canRecordPersonalProfile() && !appState.staleSession) {
      coord.saveMeta({ hideBadgesFromAct1: checked });
    }
    if (kernel.S && !(kernel.S.run && kernel.S.run.active) && !(kernel.S.daily && kernel.S.daily.active)) {
      setSettings(kernel.S, { hideBadgesFromAct1: checked });
      if (!checked && appState.levelEntrySnapshot) {
        coord.enforceMonotonicCleanRunForfeit(appState.levelEntrySnapshot, kernel.S);
      }
      coord.persistActiveState();
    }
    soundEngine.playClick();
    syncDOM();
  }

  function matchKeyCode(e, code, fallbackKeys) {
    if (e.code) return e.code === code;
    return fallbackKeys.includes(e.key);
  }

  function getDigitShortcut(e) {
    if (e.shiftKey) return null;
    if (e.key >= '1' && e.key <= '9') return e.key;
    if (e.code && /^Digit[1-9]$/.test(e.code)) return e.code.slice(5);
    return null;
  }

  function isPlayAreaShortcutTarget(target) {
    if (!target || target === window || target === document || target === document.body || target === document.documentElement) {
      return true;
    }
    if (!(target instanceof Element)) return true;
    if (target.closest('#skip-cards, #mast, #mission-callout, #news, #card-info, #mobile-confirm-dock, #duel-challenge-banner, #mobile-sticky-bar')) {
      return false;
    }
    return true;
  }

  function bindListeners() {
    if (ui.mobileShelfToggle) {
      ui.mobileShelfToggle.addEventListener('click', () => {
        soundEngine.playClick();
        appState.mobileShelfExpanded = !appState.mobileShelfExpanded;
        syncDOM();
      });
    }
    const openStackSheetFromFlask = (e) => {
      if (!isMobileM2Viewport() || appState.activeModal || appState.activeComic || appState.activeTour || appState.activeMobileSheet) return;
      if (e && e.target && e.target.closest && e.target.closest('#stack-blocks-sheet-wrap')) return;
      soundEngine.playClick();
      openMobileSheet('stack');
    };
    if (ui.mobileFlaskOpener) {
      ui.mobileFlaskOpener.addEventListener('click', openStackSheetFromFlask);
    }
    if (ui.flaskWrap) {
      ui.flaskWrap.addEventListener('click', (e) => {
        if (e.target === ui.mobileFlaskOpener) return;
        openStackSheetFromFlask(e);
      });
    }
    if (ui.mobileClearSelect) {
      ui.mobileClearSelect.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!isMobileM2Viewport()) return;
        focusMobileAction('boundary', 'clear');
      });
    }
    if (ui.mobilePhaseTrigger) {
      ui.mobilePhaseTrigger.addEventListener('click', () => {
        if (!isMobileM2Viewport()) return;
        soundEngine.playClick();
        if (appState.activeMobileSheet === 'boundaries') {
          coord.hideCardInfo();
          closeMobileSheet();
        } else {
          openMobileSheet('boundaries');
        }
      });
    }
    const dismissMobileSheetHandler = () => {
      soundEngine.playClick();
      coord.hideCardInfo();
      closeMobileSheet({ clearRetro: true });
      if (kernel.S) syncDOM();
    };
    if (ui.mobilePhaseClose) ui.mobilePhaseClose.addEventListener('click', dismissMobileSheetHandler);
    if (ui.mobileStackClose) ui.mobileStackClose.addEventListener('click', dismissMobileSheetHandler);
    if (ui.mobileSheetBackdrop) ui.mobileSheetBackdrop.addEventListener('click', dismissMobileSheetHandler);
    if (ui.mobileConfirmPlay) {
      ui.mobileConfirmPlay.addEventListener('click', () => {
        commitMobileFocusedAction();
      });
    }
    if (ui.mobileConfirmCancel) {
      ui.mobileConfirmCancel.addEventListener('click', () => {
        soundEngine.playClick();
        appState.mobileFocusedAction = null;
        clearStackHoverPreview();
        coord.hideCardInfo();
        if (kernel.S) renderMobileConfirmDock(getViewModel(kernel.S, appState.currentLocale));
      });
    }
    if (ui.moreToggleBtn) {
      ui.moreToggleBtn.addEventListener('click', () => {
        if (!kernel.S) return;
        soundEngine.playClick();
        toggleMoreDrawer();
      });
    }
    if (ui.news) {
      ui.news.addEventListener('click', (e) => {
        if (!(isMobileM2Viewport() || isMobileLandscapeViewport())) return;
        const cueBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('#news-details-cue') : null;
        if (!cueBtn && e.target && typeof e.target.closest === 'function' && e.target.closest('button, details, summary, a')) return;
        const expanded = ui.news.classList.toggle('is-expanded');
        const cue = ui.news.querySelector('#news-details-cue');
        if (cue) {
          cue.setAttribute('aria-expanded', expanded ? 'true' : 'false');
          cue.textContent = t(expanded ? 'newsDetailsCollapse' : 'newsDetailsExpand');
        }
      });
    }
    if (ui.missionBox) {
      ui.missionBox.addEventListener('click', (e) => {
        if (!(isMobileM2Viewport() || isMobileLandscapeViewport())) return;
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('button, details, summary, a')) return;
        ui.missionBox.classList.toggle('is-expanded');
      });
    }
    for (const modBanner of [ui.dailyModBanner, ui.overtimeModBanner]) {
      if (!modBanner) continue;
      modBanner.addEventListener('click', (e) => {
        if (!isMobileM2Viewport()) return;
        const toggleBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.mode-mod-toggle') : null;
        if (!toggleBtn) return;
        soundEngine.playClick();
        const expanded = modBanner.classList.toggle('is-mobile-expanded');
        toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        const caret = toggleBtn.querySelector('.mode-mod-caret');
        if (caret) caret.textContent = expanded ? '▴' : '▾';
      });
    }
    if (ui.mobileConfirmInfo) {
      ui.mobileConfirmInfo.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });
      ui.mobileConfirmInfo.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!appState.mobileFocusedAction || !kernel.S) return;
        if (appState.infoPinned && appState.infoOwner === ui.mobileConfirmInfo && !ui.cardInfo.hidden) {
          coord.hideCardInfo();
          return;
        }
        soundEngine.playClick();
        if (appState.mobileFocusedAction.id === 'denis_hack') {
          const view = getViewModel(kernel.S, appState.currentLocale);
          const payload = view.denisHack ? coord.buildDenisHackDisclosurePayload(view.denisHack) : null;
          if (payload) coord.showCustomInfo(payload, ui.mobileConfirmInfo, { pin: true, anchorMeta: { type: 'denis-hack' } });
          return;
        }
        if (appState.mobileFocusedAction.type === 'retro') {
          const view = getViewModel(kernel.S, appState.currentLocale);
          const resolved = coord.resolveCustomDisclosureFromMeta({ type: 'retro-offer', actId: appState.mobileFocusedAction.id }, view);
          if (resolved && resolved.payload) {
            coord.showCustomInfo(resolved.payload, ui.mobileConfirmInfo, { pin: true, anchorMeta: { type: 'retro-offer', actId: appState.mobileFocusedAction.id } });
            return;
          }
        }
        coord.showCardInfo(appState.mobileFocusedAction.id, ui.mobileConfirmInfo, { pin: true });
      });
    }
    if (ui.endBodyScroll) {
      ui.endBodyScroll.addEventListener('scroll', coord.updateEndScrollHint);
      ui.endBodyScroll.addEventListener('toggle', () => {
        requestAnimationFrame(coord.updateEndScrollHint);
      }, true);
    }
    ui.toggleHideBadges.addEventListener('change', () => {
      const checked = ui.toggleHideBadges.checked;
      const S = kernel.S;
      const isQualifiedActiveRun = Boolean(
        !checked
        && S
        && G.status() === 'playing'
        && S.hardcoreQualified === true
        && !(S.run && S.run.active)
        && !(S.daily && S.daily.active)
      );
      if (isQualifiedActiveRun) {
        ui.toggleHideBadges.checked = true;
        soundEngine.playClick();
        appState.pendingConfirm = {
          run: () => applyHideBadgesToggle(false),
          titleKey: 'confirmForfeitCleanRunTitle',
          textKey: 'confirmForfeitCleanRunText',
          yesKey: 'confirmForfeitCleanRunYes',
          noKey: 'confirmForfeitCleanRunNo',
        };
        coord.applyConfirmModalCopy(appState.pendingConfirm);
        coord.setModal('confirm');
        return;
      }
      applyHideBadgesToggle(checked);
    });
    if (ui.stackClearToggle) {
      ui.stackClearToggle.addEventListener('click', () => {
        soundEngine.playClick();
        appState.stackClearPreviewExpanded = !appState.stackClearPreviewExpanded;
        if (kernel.S) syncDOM();
      });
    }
    if (typeof ResizeObserver !== 'undefined' && ui.flaskTube) {
      const flaskRO = new ResizeObserver(() => {
        syncFlaskProportions();
      });
      flaskRO.observe(ui.flaskTube);
    }
    document.addEventListener('focusin', (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (!ui.mobileConfirmDock || ui.mobileConfirmDock.hidden) return;
      if (ui.mobileConfirmDock.contains(el)) return;
      if (coord.getActiveDialogEl() || getActiveMobileSheetEl()) return;
      if (el.closest('dialog[open]')) return;
      const dockRect = ui.mobileConfirmDock.getBoundingClientRect();
      if (dockRect.height <= 0) return;
      const elRect = el.getBoundingClientRect();
      const stickyRect = (ui.mobileStickyBar && !ui.mobileStickyBar.hidden)
        ? ui.mobileStickyBar.getBoundingClientRect()
        : { bottom: 0 };
      const safeTop = Math.max(0, stickyRect.bottom) + 8;
      const safeBottom = dockRect.top - 8;
      if (elRect.bottom > safeBottom) {
        window.scrollBy({ top: elRect.bottom - safeBottom + 12, behavior: 'instant' });
      } else if (elRect.top < safeTop) {
        window.scrollBy({ top: elRect.top - safeTop - 12, behavior: 'instant' });
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!kernel || !kernel.S) return;

      const isEditableTarget = Boolean(
        e.target && typeof e.target.closest === 'function' && e.target.closest('input, textarea, select, [contenteditable="true"]'),
      );

      // Universal M master mute hotkey (layout-independent via e.code): works inside #project-journal, #workshop, #week-desk, comic & tour overlays
      if (
        !isEditableTarget
        && !e.repeat
        && matchKeyCode(e, 'KeyM', ['m', 'M', 'ь', 'Ь'])
      ) {
        e.preventDefault();
        coord.handleQuickMuteToggle({ showToast: true });
        return;
      }

      // Native dialogs (#project-journal, #workshop, #week-desk) own their own Tab / Escape / shortcuts.
      if ($('#project-journal').open || $('#workshop')?.open || coord.weekDesk.open) return;
      if (ui.objects && ui.objects.classList.contains('is-retro-defer')) {
        ui.objects.classList.remove('is-retro-defer');
      }
      // Contain Tab / Shift+Tab inside any open modal dialog or mobile bottom sheet (F7 / F1)
      if (e.key === 'Tab') {
        const activeDialog = coord.getActiveDialogEl();
        const activeSheet = activeDialog ? null : getActiveMobileSheetEl();
        const activeTrap = activeDialog || activeSheet;
        if (activeTrap) {
          const focusables = activeSheet && appState.infoPinned && ui.cardInfo && !ui.cardInfo.hidden
            ? [...coord.getFocusableIn(activeTrap), ...coord.getFocusableIn(ui.cardInfo)]
            : coord.getFocusableIn(activeTrap);
          if (focusables.length === 0) {
            e.preventDefault();
            return;
          }
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const cur = document.activeElement;
          const inTrap = activeTrap.contains(cur) || Boolean(activeSheet && appState.infoPinned && ui.cardInfo && !ui.cardInfo.hidden && ui.cardInfo.contains(cur));
          if (!inTrap) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
            return;
          }
          if (e.shiftKey && cur === first) {
            e.preventDefault();
            last.focus();
            return;
          }
          if (!e.shiftKey && cur === last) {
            e.preventDefault();
            first.focus();
            return;
          }
          if (activeSheet && appState.infoPinned && ui.cardInfo && !ui.cardInfo.hidden) {
            const curIdx = focusables.indexOf(cur);
            if (curIdx >= 0) {
              const nextIdx = e.shiftKey
                ? (curIdx - 1 + focusables.length) % focusables.length
                : (curIdx + 1) % focusables.length;
              e.preventDefault();
              focusables[nextIdx].focus();
              return;
            }
          }
          return;
        }
      }

      const isInteractiveKeyTarget = (target) => Boolean(
        target && typeof target.closest === 'function' && target.closest('button, a, [role="button"]'),
      );

      if (appState.activeTour) {
        if (e.key === 'Escape') { e.preventDefault(); coord.closeSpotlightTour(); return; }
        if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
          if (isInteractiveKeyTarget(e.target)) return;
          e.preventDefault();
          coord.advanceTourStep(1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          coord.advanceTourStep(1);
          return;
        }
        if (e.key === 'ArrowLeft') { e.preventDefault(); coord.advanceTourStep(-1); return; }
        return;
      }

      if (appState.activeComic) {
        if (e.key === 'Escape') { e.preventDefault(); coord.closeComicStrip(); return; }
        if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
          if (isInteractiveKeyTarget(e.target)) return;
          e.preventDefault();
          coord.advanceComicPanel(1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          coord.advanceComicPanel(1);
          return;
        }
        if (e.key === 'ArrowLeft') { e.preventDefault(); coord.advanceComicPanel(-1); return; }
        return;
      }

      if (appState.activeModal === 'scene') {
        if (e.repeat) {
          if (e.key === ' ' || e.code === 'Space' || e.key === 'Escape') e.preventDefault();
          return;
        }
        if (e.key === 'Escape') { e.preventDefault(); coord.closeSceneModal(); return; }
        if (e.key === ' ' || e.code === 'Space') {
          if (e.target && e.target.closest && e.target.closest('[data-ga-locale-switch]')) return;
          e.preventDefault();
          coord.closeSceneModal();
          return;
        }
        return;
      }

      const blockingModal = coord.hasBlockingModalOpen();

      if (e.key === 'Escape') {
        if ((appState.activeModal === 'codex' || appState.activeModal === 'guide') && appState.bookHistory.length) {
          e.preventDefault();
          coord.backInBook();
          return;
        }
        if (appState.activeModal === 'confirm') {
          e.preventDefault();
          appState.pendingConfirm = null;
          coord.setModal(null);
          return;
        }
        if (appState.activeModal === 'debrief') {
          e.preventDefault();
          coord.setModal(null);
          return;
        }
        if (blockingModal) return;
        if (appState.infoPinned && !ui.cardInfo.hidden) { e.preventDefault(); coord.hideCardInfo({ restoreFocus: true }); return; }
        if (appState.moreDrawerOpen && !appState.activeModal) {
          e.preventDefault();
          appState.moreDrawerOpen = false;
          coord.hideCardInfo();
          resetScrollAfterDrawerClose();
          syncDOM();
          if (ui.moreToggleBtn && !ui.moreToggleBtn.hidden) ui.moreToggleBtn.focus({ preventScroll: true });
          return;
        }
        if (appState.activeMobileSheet) { closeMobileSheet({ clearRetro: true }); syncDOM(); return; }
        if (appState.pendingRetroReplaceChoice) { appState.pendingRetroReplaceChoice = null; syncDOM(); return; }
        if (appState.activeModal !== null) { coord.setModal(null); return; }
        if (G.status() === 'playing') { coord.setModal('pause'); return; }
        return;
      }
      if (isEditableTarget) return;
      if (e.repeat) {
        if ((e.key >= '1' && e.key <= '9') || e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
        } else if (
          (e.key === 'Enter' || e.code === 'NumpadEnter')
          && e.target
          && typeof e.target.closest === 'function'
          && e.target.closest('#stage button, #stage [role="button"]')
        ) {
          e.preventDefault();
        }
        return;
      }
      if (appState.activeMobileSheet) {
        if (
          appState.activeMobileSheet === 'retro'
          && appState.pendingRetroReplaceChoice
          && !blockingModal
          && appState.activeModal === null
          && G.status() === 'playing'
        ) {
          const view = getViewModel(kernel.S, appState.currentLocale);
          const maxSlots = view.maxRetroSlots || 4;
          const shelfFull = (view.synergies || []).length >= maxSlots;
          if (view.mission.retroWindow && shelfFull && e.key >= '1' && e.key <= String(maxSlots)) {
            const slotIdx = Number(e.key) - 1;
            if (slotIdx < (view.synergies || []).length) {
              e.preventDefault();
              coord.stepAction({ id: appState.pendingRetroReplaceChoice, replaceSlot: slotIdx });
            }
          }
        }
        return;
      }
      if (e.key === '?' || e.key === '？' || (e.shiftKey && (e.key === '/' || e.code === 'Slash'))) {
        if (blockingModal || G.status() !== 'playing') return;
        e.preventDefault();
        coord.setModal(appState.activeModal === 'guide' ? null : 'guide');
        return;
      }
      if (matchKeyCode(e, 'KeyL', ['l', 'L', 'д', 'Д'])) {
        if (blockingModal || G.status() !== 'playing') return;
        const targetModal = coord.getStageBadgeModalTarget();
        coord.setModal(appState.activeModal === targetModal ? null : targetModal);
        return;
      }
      if (matchKeyCode(e, 'KeyP', ['p', 'P', 'з', 'З'])) {
        if (blockingModal || coord.isInFreeRunMap()) return;
        coord.toggleAskMatt();
        return;
      }
      if (appState.activeModal !== null || G.status() !== 'playing') return;
      if (!isPlayAreaShortcutTarget(e.target)) return;

      const digitKey = getDigitShortcut(e);
      const view = getViewModel(kernel.S, appState.currentLocale);
      if (view.boss && view.boss.active) {
        if (e.key === ' ' || e.code === 'Space') {
          if (isInteractiveKeyTarget(e.target)) return;
          if (view.boss.superCharge >= 100) {
            e.preventDefault();
            coord.stepAction('boss_super');
          }
          return;
        }
        if (matchKeyCode(e, 'KeyE', ['e', 'E', 'у', 'У'])) {
          if (isInteractiveKeyTarget(e.target)) return;
          if (view.boss.superCharge >= 50) {
            e.preventDefault();
            coord.stepAction('boss_ex');
          }
          return;
        }
        const moveByKey = digitKey && (view.boss.moves || []).find((mv) => mv.key === digitKey && !mv.locked);
        if (moveByKey) {
          e.preventDefault();
          coord.stepAction(moveByKey.id);
        }
        return;
      }
      if (view.mission.pendingReviewChoice) {
        const fixHours = view.mission.pendingReviewChoice.fixHours ?? 1;
        const allowReviewPush = view.policy ? Boolean(view.policy.allowReviewPush) : true;
        if (digitKey === '1' && view.resources.hoursLeft >= fixHours) { e.preventDefault(); coord.stepAction('review_fix'); }
        else if (digitKey === '2' && allowReviewPush) { e.preventDefault(); coord.stepAction('review_push'); }
        return;
      }
      if (view.mission.pendingGlossaryChoice) {
        const opts = view.mission.pendingGlossaryChoice.options || [];
        if (digitKey === '1' && opts[0]) { e.preventDefault(); coord.stepAction(opts[0].id); }
        else if (digitKey === '2' && opts[1]) { e.preventDefault(); coord.stepAction(opts[1].id); }
        return;
      }
      if (view.mission.pendingWayfinderChoice) {
        const opts = view.mission.pendingWayfinderChoice.options || [];
        const idx = digitKey ? Number(digitKey) - 1 : -1;
        if (idx >= 0 && idx < opts.length) {
          e.preventDefault();
          coord.stepAction(opts[idx].id);
        }
        return;
      }
      if (view.run.active && view.run.phase === 'map') {
        if (digitKey === '1') { e.preventDefault(); coord.stepAction('choose_node_0'); }
        else if (digitKey === '2') { e.preventDefault(); coord.stepAction('choose_node_1'); }
        return;
      }
      if (view.run.active && view.run.phase === 'overtime_choice') {
        if (digitKey === '1') { e.preventDefault(); coord.stepAction('finish_run'); }
        else if (digitKey === '2') { e.preventDefault(); coord.stepAction('enter_overtime'); }
        return;
      }

      if (view.mission.retroWindow) {
        const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
        const maxSlots = view.maxRetroSlots || 4;
        const shelfFull = !isCampaignRetro && (view.synergies || []).length >= maxSlots;
        if (appState.pendingRetroReplaceChoice && shelfFull && digitKey && Number(digitKey) <= maxSlots) {
          const slotIdx = Number(digitKey) - 1;
          if (slotIdx < (view.synergies || []).length) {
            e.preventDefault();
            coord.stepAction({ id: appState.pendingRetroReplaceChoice, replaceSlot: slotIdx });
          }
          return;
        }
        const retroCards = view.actions.retro.filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip');
        if (digitKey && Number(digitKey) <= 5) {
          const target = retroCards[Number(digitKey) - 1];
          if (target) {
            e.preventDefault();
            coord.selectRetroCard(target.id, shelfFull);
          }
          return;
        }
      } else if (
        matchKeyCode(e, 'KeyE', ['e', 'E', 'у', 'У'])
        && view.policy
        && view.policy.focusedTable
        && !view.mission.retroWindow
        && ((view.actions.moreSkills || []).length + (view.actions.moreBoundaries || []).length) > 0
      ) {
        e.preventDefault();
        toggleMoreDrawer();
        return;
      } else if (digitKey && Number(digitKey) <= 5) {
        const isFocused = Boolean(view.policy && view.policy.focusedTable && Array.isArray(view.actions.focused));
        const slots = isFocused
          ? view.actions.focused
          : ((Array.isArray(view.actions.skillSlots) && view.actions.skillSlots.length)
            ? view.actions.skillSlots
            : view.actions.skills);
        const target = slots[Number(digitKey) - 1];
        if (target && !target.empty && !target.unaffordable) {
          e.preventDefault();
          coord.stepAction(target.id);
        }
        return;
      }
      const tryBoundaryHotkey = (id) => {
        const target = (view.actions.boundaries || []).find((b) => b.id === id);
        if (target && target.affordable !== false && !target.unaffordable) {
          coord.stepAction(id);
        }
      };
      if (matchKeyCode(e, 'KeyC', ['c', 'C', 'с', 'С'])) {
        tryBoundaryHotkey('clear');
      } else if (matchKeyCode(e, 'KeyH', ['h', 'H', 'р', 'Р'])) {
        tryBoundaryHotkey('handoff');
      } else if (matchKeyCode(e, 'KeyS', ['s', 'S', 'ы', 'Ы'])) {
        tryBoundaryHotkey('subagent');
      } else if (matchKeyCode(e, 'KeyK', ['k', 'K', 'л', 'Л'])) {
        tryBoundaryHotkey('compact');
      } else if (!view.mission.retroWindow && matchKeyCode(e, 'KeyD', ['d', 'D', 'в', 'В'])) {
        if (view.denisHack) {
          e.preventDefault();
          if (isMobileM2Viewport()) {
            focusMobileAction('denis', 'denis_hack');
          } else {
            coord.hideCardInfo();
            coord.stepAction('denis_hack');
          }
        }
      }
    });
  }

  return {
    applyHideBadgesToggle,
    clearMobileSheetInert,
    clearStackHoverPreview,
    closeMobileSheet,
    commitMobileFocusedAction,
    focusMobileAction,
    getActiveMobileSheetEl,
    isMobileLandscapeViewport,
    isMobileM2Viewport,
    openMobileSheet,
    renderDeck,
    renderMobileConfirmDock,
    showStackHoverPreview,
    syncDOM,
    syncFlaskProportions,
    syncMobileFocusVisuals,
    syncMobileSheetInert,
    syncModalsAndFocus,
    syncUnseenTrophiesUI,
    toggleMoreDrawer,
    usesCardConfirmation,
    bindListeners,
  };
}
