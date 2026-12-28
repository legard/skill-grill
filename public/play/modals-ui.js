// Modals & overlays: Codex, Debrief, Boss Arena, Project Dossier/Journal, Guide/Book, Comics, Office Scenes, Trophies, Levels, Choice modals.

import GAME_RULES, {
  MODE_POLICIES,
  SKILLS,
  TROPHIES,
  buildAgentsMdSnippet,
  buildDuelShareText,
  buildReleasePassData,
  getHandoffCapK,
  getModePolicy,
  getViewModel,
} from './rules.js';
import {
  soundEngine,
} from './sound.js';
import {
  formatTokens,
  formatUnit,
} from './i18n/plural.js';
import {
  authSession,
  guestAttempt,
} from './thursday.js';
import {
  checkoutSamples,
} from './project.js';
import {
  couponAvailable,
  createGuideCopy,
  currentRoute,
  groups,
  lessonForCard,
  lessonReview,
  lessons,
} from './guide.js';
import {
  INSTALL_SKILLS_CMD,
  buildTomorrowPlanBundle,
  formatCodexProgress,
  formatPromptWithTask,
  getCodex,
  getCodexCardArtPath,
  getCodexSymptomChips,
  getPhaseBoundaryTree,
  getTomorrowTaskPresets,
  searchCodexCards,
} from './codex.js';
import {
  buildUnifiedActionForecast,
  canShowCodexForecast,
} from './forecast.js';
import {
  ACTS,
  COMIC_STRIPS,
} from './scenarios.js';
import {
  ASSET_RETRY_DELAYS_MS,
  BUILD_ID,
  GUIDE_V2_HTML_MAP,
  GUIDE_V2_TEXT_MAP,
  clearAssetCooldown,
  copyToClipboard,
  escapeHtml,
  isAssetCoolingDown,
  isMainCampaignState,
  makePanelFallbackSvg,
  markAssetCooldown,
  selectElementText,
  setHtmlIfChanged,
  stripTouchHotkeyHints,
  supportsCodexProgression,
  toSafeNonNegInt,
  withRetryQuery,
} from './ui-shared.js';

export const EPILOGUE_PANEL3_ART = {
  architect: 'assets/cutscenes/strip_victory_epilogue-p3-architect.webp',
  night_sprinter: 'assets/cutscenes/strip_victory_epilogue-p3-night_sprinter.webp',
  adrenaline_firefighter: 'assets/cutscenes/strip_victory_epilogue-p3-adrenaline_firefighter.webp',
  king_of_duct_tape: 'assets/cutscenes/strip_victory_epilogue-p3-king_of_duct_tape.webp',
};

export const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([hidden])',
  'a[href]:not([hidden])',
  'input:not([disabled]):not([hidden])',
  'select:not([disabled]):not([hidden])',
  'textarea:not([disabled]):not([hidden])',
  'summary:not([hidden])',
  '[tabindex]:not([tabindex="-1"]):not([disabled]):not([hidden])',
].join(', ');

export const TEAM_STICKERS = [
  ['zen_master', 'bot-smart', 'stickerZen'],
  ['run_winner', 'lena-happy', 'stickerLena'],
  ['king_duct_tape', 'denis-respect', 'stickerDenis'],
  ['survived_vibecode', 'bot-tornado', 'stickerBot'],
];

export function createModalsUi({ ui, appState, kernel, G, t, coord }) {
  const $ = (sel) => document.querySelector(sel);

  function syncGuideForPolicy(policy) {
    if (!ui.guide) return;
    const isV2 = !policy || policy.focusedTable;
    const isProjectHistory = Boolean(policy?.projectHistory);
    appState.lastGuidePolicyId = policy?.id || 'ship_week_v3';
    ui.guide.dataset.modePolicy = appState.lastGuidePolicyId;
    ui.guide.querySelectorAll('[data-i18n]').forEach((el) => {
      const baseKey = el.getAttribute('data-i18n');
      if (!baseKey || !GUIDE_V2_TEXT_MAP[baseKey]) return;
      el.textContent = t(isV2 ? GUIDE_V2_TEXT_MAP[baseKey] : baseKey);
    });
    const projectHtmlOverrides = isProjectHistory
      ? {
        guideRouteMultiPath: () => escapeHtml(t('graphChoose')),
        guideRulesS3Li8: () => escapeHtml(t('graphRun')),
        guideRulesS4Li4: () => escapeHtml(t('graphTime')),
        guideConflict: () => escapeHtml(t('graphRisk')),
        guideRulesS3Li11: () => escapeHtml(t('billCodex')),
        guideRouteBugPath: () => `<code>/diagnosing-bugs</code> · ${escapeHtml(t('projectDiagnostic'))}`,
        guideRulesS5Li3: () => `<code>/handoff</code> · ${escapeHtml(t('kitWhen'))} ${escapeHtml(t('kitSession'))}`,
        guideRulesS2Li4: () => `<b>${escapeHtml(t('workBudget'))}</b> · ${escapeHtml(t('workPhases'))}`,
        guideCheckCost: () => `<b>${escapeHtml(t('workBudget'))}</b> · ${escapeHtml(t('workPhases'))}`,
      }
      : null;
    const dailyRankBreakdown = (!isV2 && kernel.S?.daily?.active)
      ? GAME_RULES.computeRank(kernel.S, appState.currentLocale).breakdown
      : null;
    ui.guide.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const baseKey = el.getAttribute('data-i18n-html');
      if (!baseKey) return;
      if (projectHtmlOverrides && Object.hasOwn(projectHtmlOverrides, baseKey)) {
        el.innerHTML = projectHtmlOverrides[baseKey]();
        return;
      }
      if (baseKey === 'guideRef4Score' && dailyRankBreakdown) {
        el.innerHTML = t('guideRef4ScoreDaily', {
          sMin: dailyRankBreakdown.sThreshold,
          aMin: dailyRankBreakdown.aThreshold,
        });
        return;
      }
      const targetKey = (isV2 && GUIDE_V2_HTML_MAP[baseKey]) ? GUIDE_V2_HTML_MAP[baseKey] : baseKey;
      const htmlVal = t(targetKey);
      el.innerHTML = baseKey === 'guideQuickHelp4' ? stripTouchHotkeyHints(htmlVal) : htmlVal;
    });
    if (ui.guideResHealthLi) ui.guideResHealthLi.hidden = isV2;
    if (ui.guideRefScoreSection) ui.guideRefScoreSection.hidden = isV2;
    $('#guide-conflict').hidden = !isV2;
  }

  function applyConfirmModalCopy(pending) {
    if (!pending) return;
    if (ui.confirmTitle) ui.confirmTitle.textContent = t(pending.titleKey || 'confirmTitle', pending.titleParams || {});
    if (ui.confirmText) ui.confirmText.textContent = t(pending.textKey || 'confirmNewCampaign', pending.textParams || {});
    if (ui.confirmYes) ui.confirmYes.textContent = t(pending.yesKey || 'confirmYes');
    if (ui.confirmNo) ui.confirmNo.textContent = t(pending.noKey || 'confirmNo');
  }

  function openConfirmModal({ titleKey, titleParams = {}, textKey, textParams = {}, yesKey = 'confirmYes', noKey = 'confirmNo', run }) {
    appState.pendingConfirm = { titleKey, titleParams, textKey, textParams, yesKey, noKey, run };
    applyConfirmModalCopy(appState.pendingConfirm);
    setModal('confirm');
  }

  function buildComicPanels(stripId, archetypeId = 'architect') {
    const stripDict = appState.dict.strips && appState.dict.strips[stripId];
    if (!stripDict) return null;
    const panels = (stripDict.panels || []).map((p) => ({
      ...p,
      imgUrl: `assets/cutscenes/${stripId}-p${p.num}.webp`,
    }));
    if (stripId === 'strip_victory_epilogue' && kernel.S?.mission.release?.decision?.outcome) {
      const end=getViewModel(kernel.S,appState.currentLocale).campaign.ending;
      const art=['lena-pitch','bot-smart','denis-respect','matt-approve'];
      return {stripId,title:end.title,day:stripDict.day,panels:end.comic.map(({speaker,text},i)=>({
        num:i+1,imgUrl:'assets/characters/'+art[i]+'.webp',caption:t('speaker_'+speaker),
        bubbles:[{speaker,text,tail:'center'}],
      }))};
    }
    if (stripId === 'strip_victory_epilogue' && stripDict.endings) {
      const endKey = stripDict.endings[archetypeId] ? archetypeId : 'architect';
      const ep = stripDict.endings[endKey];
      panels.push({
        ...ep,
        imgUrl: EPILOGUE_PANEL3_ART[endKey] || EPILOGUE_PANEL3_ART.architect,
      });
    }
    return {
      stripId,
      title: stripDict.title || stripId,
      day: stripDict.day || '',
      panels,
    };
  }

  function openComicStrip(stripId, { archetypeId = 'architect', isRewatch = false, fromGallery = false, autoOpened = false, suppressCue = false } = {}) {
    const data = buildComicPanels(stripId, archetypeId);
    if (!data || !data.panels.length) return;
    coord.unlockStrip(stripId);
    appState.activeComic = {
      ...data,
      archetypeId,
      isRewatch,
      fromGallery: Boolean(fromGallery),
      currentIdx: isRewatch ? data.panels.length - 1 : 0,
    };
    if (!autoOpened && !suppressCue) {
      soundEngine.playCue('comic');
    }
    renderComicOverlay();
    coord.syncAudioMood();
    syncDialogFocusAndInert();
    coord.syncArtStageSnapshot();
    coord.resetIdle();
  }

  function closeComicStrip() {
    if (!appState.activeComic) return;
    const closedStripId = appState.activeComic.stripId;
    const wasRewatch = Boolean(appState.activeComic.isRewatch);
    const fromGallery = Boolean(appState.activeComic.fromGallery);
    coord.markStripSeen(closedStripId);
    appState.activeComic = null;
    ui.comicOverlay.hidden = true;
    coord.syncModalsAndFocus();
    if (!wasRewatch && closedStripId === 'strip_victory_epilogue' && G.status() === 'won') {
      coord.playVictory(getViewModel(kernel.S, appState.currentLocale), false);
    } else if (!wasRewatch) coord.playTeamPose(ui.missionPortrait);
    if (closedStripId === 'strip_boss_matt_intro' && !wasRewatch) {
      soundEngine.playCue('boss_round');
    }
    if (kernel.S && coord.shouldOfferTourChoice && coord.shouldOfferTourChoice(closedStripId, wasRewatch, fromGallery, getViewModel(kernel.S, appState.currentLocale))) {
      coord.showTourChoiceBar();
    }
  }

  function advanceComicPanel(delta = 1) {
    if (!appState.activeComic) return;
    const next = appState.activeComic.currentIdx + delta;
    if (next < 0) return;
    if (next >= appState.activeComic.panels.length) {
      closeComicStrip();
      return;
    }
    appState.activeComic.currentIdx = next;
    if (appState.activeComic.stripId === 'strip_boss_matt_twist' && next === appState.activeComic.panels.length - 1) {
      soundEngine.playCue('twist_crown');
    } else {
      soundEngine.playCue('comic');
    }
    renderComicOverlay();
    coord.syncAudioMood();
  }

  function maybeOpenStripForCurrentState() {
    const S = kernel.S;
    if (!S || (S.run && S.run.active) || (S.daily && S.daily.active)) return;
    const view = getViewModel(S, appState.currentLocale);
    const strip = view.campaign.activeStrip;
    if (!strip || !strip.id) return;
    coord.unlockStrip(strip.id);

    // Strict anti-boredom auto-show rules: ONLY on first playthrough (checked against run's starting campaignRunCount, F4),
    // never in Free Run, Daily Grill, Boss, standalone Codex (?codex=1), or fast mode!
    if (
      appState.fastMode
      || appState.standaloneCodex
      || appState.query.get('codex') === '1'
      || appState.query.has('level')
      || appState.query.get('mode') === 'run'
      || appState.query.get('mode') === 'daily'
      || appState.query.get('mode') === 'boss'
    ) return;
    const runStartCount = Number(view.campaign.campaignRunCount ?? S.campaignRunCount ?? 0) || 0;
    if (runStartCount > 0) return;
    if (appState.seenStrips.has(strip.id)) return;

    const arch = view.campaign.epilogue ? view.campaign.epilogue.id : 'architect';
    openComicStrip(strip.id, { archetypeId: arch, isRewatch: false, autoOpened: true });
  }

  function findSceneInView(view, { stageNum = null, sceneId = null, sceneIds = [] } = {}) {
    const scenes = view && view.project && Array.isArray(view.project.scenes) ? view.project.scenes : [];
    if (!scenes.length) return null;
    if (sceneId) {
      const exact = scenes.find((sc) => sc.id === sceneId);
      if (exact) return exact;
    }
    if (Array.isArray(sceneIds) && sceneIds.length) {
      for (const id of sceneIds) {
        const hit = scenes.find((sc) => sc.id === id);
        if (hit) return hit;
      }
    }
    if (stageNum != null) {
      const opener = scenes.find((sc) => sc.stage === stageNum && sc.isOpener);
      if (opener) return opener;
      const anyForStage = scenes.find((sc) => sc.stage === stageNum);
      if (anyForStage) return anyForStage;
    }
    return view.project.openerScene || null;
  }

  function renderSceneModal(view) {
    if (!ui.sceneModal || !appState.activeSceneState || !view) return;
    const scene = findSceneInView(view, { stageNum: appState.activeSceneState.stage, sceneId: appState.activeSceneState.id });
    if (!scene) {
      appState.activeSceneState = null;
      if (appState.activeModal === 'scene') setModal(null);
      return;
    }
    ui.sceneModal.dataset.sceneId = scene.id;
    if (ui.sceneKicker) ui.sceneKicker.textContent = scene.kicker || '';
    if (ui.sceneTitle) ui.sceneTitle.textContent = scene.title || '';
    if (ui.sceneLocaleBtn) {
      coord.updateLocaleButtons();
    }
    if (ui.sceneFootHint) ui.sceneFootHint.textContent = t('sceneFootHint');
    if (ui.sceneOkBtn) ui.sceneOkBtn.textContent = scene.cta || t('sceneCtaBoard');
    if (ui.sceneBody) {
      ui.sceneBody.innerHTML = (scene.lines || []).map((line) => {
        let avatarHtml;
        if (line.visual === 'bot-back') {
          avatarHtml = `<div class="dl-avatar is-bot-back" data-scene-visual="bot-back" aria-hidden="true"><span class="dl-bot-back-head"></span><span class="dl-bot-back-label">${escapeHtml(t('sceneBotBackLabel'))}</span></div>`;
        } else if (line.avatar) {
          avatarHtml = `<div class="dl-avatar" aria-hidden="true"><img src="${escapeHtml(line.avatar)}" alt="" width="58" height="58"></div>`;
        } else {
          avatarHtml = `<div class="dl-avatar is-initials" aria-hidden="true">${escapeHtml(line.initials || '•')}</div>`;
        }
        return `
          <div class="dialogue-line${line.right ? ' is-right' : ''}" data-speaker="${escapeHtml(line.author || '')}">
            ${avatarHtml}
            <div class="dl-bubble">
              <div class="dl-speaker">${escapeHtml(line.speaker || '')}</div>
              <p class="dl-text">${escapeHtml(line.text || '')}</p>
            </div>
          </div>`;
      }).join('');
    }
  }

  function openSceneModal(scene, { isManual = false, opener = null, returnToJournal = null } = {}) {
    if (!scene || !scene.id || !ui.sceneModal) return false;
    appState.activeSceneState = {
      id: scene.id,
      stage: scene.stage,
      isManual: Boolean(isManual),
      returnToJournal: returnToJournal || null,
    };
    setModal('scene');
    if (opener instanceof HTMLElement && !returnToJournal) {
      appState.lastFocusedEl = opener;
      appState.lastFocusedMeta = captureControlDescriptor(opener);
    }
    return true;
  }

  function closeSceneModal() {
    if (appState.activeModal !== 'scene') return;
    setModal(null);
  }

  function canAutoOpenScene({ allowLevelQuery = false } = {}) {
    const S = kernel.S;
    if (!S || !getModePolicy(S).projectHistory) return false;
    if ((S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) return false;
    if (G.status() !== 'playing') return false;
    if (appState.fastMode || (!allowLevelQuery && appState.query.has('level'))) return false;
    if (appState.activeComic !== null || appState.activeTour !== null || (appState.activeModal !== null && appState.activeModal !== 'scene')) return false;
    return true;
  }

  function maybeOpenSceneForCurrentState({ allowLevelQuery = false } = {}) {
    if (!canAutoOpenScene({ allowLevelQuery })) return false;
    const view = getViewModel(kernel.S, appState.currentLocale);
    const scene = view.project && view.project.openerScene;
    if (!scene || !scene.id) return false;
    const replay = coord.loadPlainObject(coord.REPLAY_KEY);
    if (replay[`scene/${scene.id}`] === true) return false;
    return openSceneModal(scene, { isManual: false });
  }

  function maybeOpenPayoffScene(sceneId) {
    if (!sceneId || !canAutoOpenScene({ allowLevelQuery: true })) return false;
    const replay = coord.loadPlainObject(coord.REPLAY_KEY);
    if (replay[`scene/${sceneId}`] === true) return false;
    const view = getViewModel(kernel.S, appState.currentLocale);
    const scene = view.project?.scenes?.find((sc) => sc.id === sceneId);
    if (!scene) return false;
    return openSceneModal(scene, { isManual: false });
  }

  function openSceneReplay({ stageNum = null, sceneId = null, sceneIds = [], opener = null } = {}) {
    if (!kernel.S || !getModePolicy(kernel.S).projectHistory) return false;
    const view = getViewModel(kernel.S, appState.currentLocale);
    const scene = findSceneInView(view, { stageNum, sceneId, sceneIds });
    if (!scene) return false;
    let returnToJournal = null;
    if (journal && journal.open && appState.journalMode === 'dossier') {
      returnToJournal = { tab: appState.journalActiveTab, opener: appState.journalOpener, stageNum };
      appState.journalOpener = null;
      journal.close();
    }
    return openSceneModal(scene, { isManual: true, opener, returnToJournal });
  }

  function renderComicOverlay() {
    if (!appState.activeComic) {
      ui.comicOverlay.hidden = true;
      return;
    }
    ui.comicOverlay.hidden = false;
    ui.comicDay.textContent = appState.activeComic.day;
    ui.comicTitle.textContent = appState.activeComic.title;
    const total = appState.activeComic.panels.length;
    const cur = appState.activeComic.currentIdx;
    ui.comicCounter.textContent = t('comicPanelOf', { n: cur + 1, total });
    ui.comicPrev.disabled = cur <= 0;
    const startWeek = appState.activeComic.stripId === 'strip_act1_open' && !appState.activeComic.fromGallery && !appState.activeComic.isRewatch;
    const summary = appState.activeComic.stripId === 'strip_victory_epilogue' && !appState.activeComic.fromGallery && kernel.S?.mission.release?.decision;
    ui.comicNext.textContent = cur < total - 1 ? t('comicNext') : t(summary ? 'comicSummary' : startWeek ? 'comicStartWeek' : 'comicFinish');

    ui.comicPanels.innerHTML = '';
    ui.comicPanels.dataset.count = String(total);
    ui.comicPanels.setAttribute('role', 'region');
    ui.comicPanels.setAttribute('aria-label', appState.activeComic.title || '');
    appState.activeComic.panels.forEach((panel, idx) => {
      const card = document.createElement('article');
      card.className = 'comic-panel';
      if (idx === cur) {
        card.classList.add('is-active');
        card.setAttribute('aria-current', 'step');
        card.removeAttribute('aria-hidden');
        card.inert = false;
      } else {
        if (idx > cur) card.classList.add('is-future');
        card.removeAttribute('aria-current');
        card.setAttribute('aria-hidden', 'true');
        card.inert = true;
      }

      const art = document.createElement('div');
      art.className = 'comic-art-box';
      const numBadge = document.createElement('span');
      numBadge.className = 'comic-panel-num';
      numBadge.textContent = String(idx + 1);
      art.appendChild(numBadge);

      if (panel.slug) {
        const slugBox = document.createElement('span');
        slugBox.className = 'comic-slug-box';
        slugBox.textContent = panel.slug;
        art.appendChild(slugBox);
      }

      if (isAssetCoolingDown(panel.imgUrl)) {
        const wrap = document.createElement('div');
        wrap.style.width = '100%';
        wrap.style.height = '100%';
        wrap.innerHTML = makePanelFallbackSvg(panel);
        art.appendChild(wrap);
      } else {
        const mountPanelImg = (retryIdx) => {
          if (retryIdx > 0 && (!art.isConnected || !appState.activeComic)) return;
          const prevImg = art.querySelector('img');
          if (prevImg) prevImg.remove();
          const img = document.createElement('img');
          img.alt = panel.caption || appState.activeComic.title;
          img.decoding = 'async';
          img.onload = () => {
            clearAssetCooldown(panel.imgUrl);
          };
          img.onerror = () => {
            if (!img.isConnected || !art.isConnected) return;
            if (retryIdx < ASSET_RETRY_DELAYS_MS.length) {
              setTimeout(() => mountPanelImg(retryIdx + 1), ASSET_RETRY_DELAYS_MS[retryIdx]);
              return;
            }
            markAssetCooldown(panel.imgUrl);
            img.remove();
            const wrap = document.createElement('div');
            wrap.style.width = '100%';
            wrap.style.height = '100%';
            wrap.innerHTML = makePanelFallbackSvg(panel);
            art.appendChild(wrap);
          };
          img.src = withRetryQuery(panel.imgUrl, retryIdx);
          art.appendChild(img);
        };
        mountPanelImg(0);
      }

      if (panel.sfx) {
        const sfxEl = document.createElement('span');
        sfxEl.className = 'comic-sfx-burst';
        sfxEl.setAttribute('aria-hidden', 'true');
        sfxEl.textContent = panel.sfx;
        art.appendChild(sfxEl);
      }

      const bubblesWrap = document.createElement('div');
      bubblesWrap.className = 'comic-bubbles';
      (panel.bubbles || []).forEach((b, bIdx) => {
        const bub = document.createElement('div');
        const tailPos = b.tail || 'left';
        bub.className = `speech-bubble speaker-${b.speaker}${bIdx === 0 ? ` has-tail tail-${tailPos}` : ''}`;
        const body = document.createElement('div');
        body.className = 'bubble-content';
        const speakerLabel = b.role
          ? `${t('speaker_' + b.speaker)} · ${b.role}`
          : t('speaker_' + b.speaker);
        body.innerHTML =
          `<span class="bubble-speaker">${escapeHtml(speakerLabel)}</span>`
          + `<p class="bubble-text">${escapeHtml(b.text)}</p>`;
        bub.append(body);
        bubblesWrap.appendChild(bub);
      });

      card.append(art, bubblesWrap);
      ui.comicPanels.appendChild(card);
    });
    const activePanelEl = ui.comicPanels.querySelector('.comic-panel.is-active');
    if (activePanelEl && typeof activePanelEl.scrollIntoView === 'function') {
      activePanelEl.scrollIntoView({ block: 'nearest', behavior: appState.reducedMotion.matches ? 'auto' : 'smooth' });
    }
    const activePanelData = appState.activeComic.panels[cur];
    if (activePanelData) {
      const speech = (activePanelData.bubbles || [])
        .map((b) => `${t('speaker_' + b.speaker)}: ${b.text}`)
        .join(' ');
      const summary = [ui.comicCounter.textContent, activePanelData.slug || '', speech || activePanelData.caption || '']
        .filter(Boolean)
        .join(' — ');
      coord.announceSr(summary);
    }
  }

  function resultReplayKey() {
    const last=kernel.S.lastStageDebrief;
    const task=kernel.S.project?.materials.find(item=>item.stage===last.stageNum)?.task;
    return 'result/'+last.stageNum+'/'+(task || last.entries[0]?.stageTitle?.key || '');
  }

  function buildDebriefListItemHtml(e, { showStageBadge = false } = {}) {
    const cmd = e.actionCmd || (SKILLS[e.action] ? SKILLS[e.action].cmd : e.action);
    const recCmd = !e.ok ? (e.recCmd || (e.rec && SKILLS[e.rec] ? SKILLS[e.rec].cmd : e.rec)) : '';
    const stageBadgeHtml = showStageBadge
      ? `<span class="db-stage-badge">${escapeHtml(e.stageNum ? t('debriefStageBadge', { n: e.stageNum }) : t('debriefArchiveBadge'))}</span>`
      : '';
    const extra = e.forecast && coord.formatBudgetForecast(e.forecast, {includeBalance:false});
    const hoursLostHtml = (!e.ok && e.hoursLost > 0)
      ? `<span class="db-hours-lost">(−${escapeHtml(formatUnit(appState.currentLocale, 'hour', e.hoursLost))})</span>`
      : '';
    const consequenceHtml = e.consequence
      ? `<div class="db-consequence">${escapeHtml(e.consequence)}</div>`
      : '';
    const forecastSpent = toSafeNonNegInt(e.spentHours);
    const forecastLeft = e.forecast
      ? Math.max(0, toSafeNonNegInt(e.forecast.hoursAfter) + toSafeNonNegInt(e.forecast.hours) - forecastSpent)
      : 0;
    const safeReviewRisk = e.forecast ? Math.min(100, toSafeNonNegInt(e.forecast.reviewRisk)) : 0;
    const riskSegment = safeReviewRisk > 0
      ? ` · ${escapeHtml(t('debriefReviewRisk', { pct: safeReviewRisk }))}`
      : '';
    return (
      `<span class="db-mark">${e.ok ? '✓' : '✗'}</span>`
      + `<div>${stageBadgeHtml}<span class="db-cmd">${escapeHtml(cmd)}</span>`
      + (e.forecast ? `<div class="db-consequence">${escapeHtml(t('workSpent', {
          cost: formatUnit(appState.currentLocale, 'hour', forecastSpent),
          left: formatUnit(appState.currentLocale, 'hour', forecastLeft),
        }))}${riskSegment}${extra ? ' · ' + escapeHtml(extra) : ''}</div>` : hoursLostHtml)
      + (recCmd ? ` · <span class="db-better">${escapeHtml(t('debriefBetter'))} ${escapeHtml(recCmd)}</span>` : '')
      + (e.usedDirectHint ? ` <span class="db-hint-tag">(${escapeHtml(t('debriefWithMattHint'))})</span>` : '')
      + (e.rolledBack ? ` <span class="db-undone">(${escapeHtml(t('debriefUndone'))})</span>` : '')
      + consequenceHtml
      + `</div>`
    );
  }

  function finishStrip(last) {
    const resultKey = kernel.S.lastStageDebrief?.result?.key;
    const pr = resultKey === 'stageResultPr';
    const build = pr || resultKey === 'stageResultBranch';
    const clean = !last.hadEvents && last.entries.every(e => e.ok && !e.rolledBack);
    const firstPass = pr && !last.entries.some(e => e.notice === 'reviewDefectChoice' || e.action === 'review_fix' || e.action === 'review_push');
    const badges = [pr ? 'finishPr' : 'finishDone'];
    if (clean) badges.push(build ? 'finishCleanBuild' : 'finishClean');
    else if (firstPass) badges.push('finishReview');
    if (last.hoursLeft <= 1) badges.push('finishClose');
    return `<div class="finish-strip${clean ? ' clean' : ''}">
      <span class="finish-team" aria-hidden="true">
        <img src="assets/characters/lena-happy.webp" alt=""><img src="assets/characters/denis-respect.webp" alt="">
      </span>${badges.map(key => `<b>${escapeHtml(t(key))}</b>`).join('')}
    </div>`;
  }

  function renderGuest(parent,access,onScene) {
    if (!appState.workshopUiMod) return null;
    return appState.workshopUiMod.guestConsole(parent,access,t,() => {
      if (!guestAttempt(kernel.S)) return false;
      coord.persistActiveState();
      onScene?.();
      return true;
    },kernel.S.project.churn);
  }

  function renderStageResult(view) {
    const { lastStageDebrief: last, campaign, mission, resources } = view;
    const { entries, stageNum } = last;
    const safeHoursLeft = toSafeNonNegInt(last.hoursLeft);
    const safeHoursLimit = toSafeNonNegInt(last.hoursLimit);
    const safeTotalStages = Math.max(1, Math.min(20, toSafeNonNegInt(campaign.totalStages) || 1));
    const mistakes = entries.filter((entry) => !entry.ok).length;
    const stat = (key, value) => `<div><dt>${escapeHtml(t(key))}</dt><dd>${escapeHtml(String(value))}</dd></div>`;
    const wheel = [3, 2, 1, 0].map(i =>
      `<span data-value="${Math.max(0, safeHoursLeft - i)}"></span>`).join('');
    const logOpen = ui.debriefBody.querySelector('.result-history')?.open;
    const replay = coord.loadPlainObject(coord.REPLAY_KEY)[resultReplayKey()] === true;
    const storyOpen = ui.debriefBody.querySelector('.result-story')?.open;
    const retroRecord = stageNum === 3 && view.project?.materials.findLast(item => item.stage === 3 && item.action === 'retro');
    const diagnosis = retroRecord && view.project.materials.findLast(item=>item.name === 'diagnosis');
    const needsWorkshopForResult = Boolean(
      view.project?.materials.some(item => item.stage === stageNum && ['PR', 'branch'].includes(item.name) && item.jobs)
      || ([6, 8].includes(stageNum) && (view.project?.access || view.project?.churn)),
    );
    if (needsWorkshopForResult && !appState.workshopUiMod && !appState.lazyInFlight.has('stage-result-workshop')) {
      appState.lazyInFlight.add('stage-result-workshop');
      const startRunToken = appState.currentRunToken;
      const startResetGen = appState.localResetGeneration;
      const rerenderStageResult = () => {
        if (startRunToken !== appState.currentRunToken || startResetGen !== appState.localResetGeneration) return;
        if (appState.activeModal === 'debrief' && appState.debriefModalSource === 'transition' && kernel.S) {
          const reviewWasOpen = Boolean(ui.debriefBody.querySelector('.book-review')?.open);
          const nextView = getViewModel(kernel.S, appState.currentLocale);
          renderStageResult(nextView);
          addStageReview(ui.debriefBody, nextView.lastStageDebrief?.stageNum);
          const nextReview = ui.debriefBody.querySelector('.book-review');
          if (reviewWasOpen && nextReview) nextReview.open = true;
        }
      };
      coord.loadWorkshopUi().then(() => {
        appState.lazyInFlight.delete('stage-result-workshop');
        rerenderStageResult();
      }).catch(() => {
        appState.lazyInFlight.delete('stage-result-workshop');
        if (startRunToken === appState.currentRunToken && startResetGen === appState.localResetGeneration) {
          coord.showLazyLoadErrorToast(rerenderStageResult);
        }
      });
    }
    const integrationHtml = appState.workshopUiMod ? appState.workshopUiMod.integrationResult(view, stageNum, t, escapeHtml) : '';
    ui.debriefTitle.textContent = `✓ ${t('stamp_stage_transition', { n: stageNum })}`;
    ui.debriefBody.innerHTML = `
      <div class="result-progress" aria-hidden="true">
        ${Array.from({ length: safeTotalStages }, (_, i) => `<span class="${i >= campaign.startStage - 1 && i < stageNum ? 'done' : ''}"></span>`).join('')}
      </div>
      <div class="result-task">
        <div class="portrait-frame" aria-hidden="true"></div>
        <div><h3>${escapeHtml(entries[0].stageTitle)}</h3><p>${escapeHtml(last.result)}</p></div>
      </div>
      ${finishStrip(last)}
      ${stageNum === 1 && view.project?.materials.some(item => item.task === 'pay-checkout-setup' && item.name === 'PR') ? `
        <div class="result-dialogue">
          <p><strong>${escapeHtml(t('speaker_lena'))}</strong> — ${escapeHtml(t('payThree'))}</p>
          <p><strong>${escapeHtml(t('speaker_bot'))}</strong> — ${escapeHtml(t('payOne'))} <b>×3 → 🧾 ×1</b></p>
          <p><strong>${escapeHtml(t('speaker_matt'))}</strong> — ${escapeHtml(t('payTwenty'))}</p>
          <p><strong>${escapeHtml(t('speaker_denis'))}</strong> — ${escapeHtml(t('payTired'))}</p>
          <button type="button" disabled class="ga-button">🔒 /implement-spec</button>
          <p><strong>${escapeHtml(t('speaker_matt'))}</strong> — ${escapeHtml(t('payLater'))}</p>
        </div>` : ''}
      ${stageNum === 2 && view.project?.materials.some(item => item.name === 'HOOKS-202' && item.status === 'verified') ? `
        <div class="result-dialogue">
          <p>${escapeHtml(t('inboxResult'))}</p>
          <p>✓ HOOKS-201 · ${escapeHtml(t('inboxQueue'))}</p>
          <p>✓ HOOKS-202 · ${escapeHtml(t('inboxRetry'))}</p>
          <p>${escapeHtml(t('inboxConcurrent'))}</p>
        </div>` : ''}
      ${diagnosis ? `
        <div class="result-dialogue">
          <p><strong>/diagnosing-bugs · ${escapeHtml(t(diagnosis.reader === 'helper' ? 'projectHelper' : 'speaker_bot'))}</strong></p>
          <p>${escapeHtml(diagnosis.detail)}</p>
          <p>✓ regression.test · ${escapeHtml(t(diagnosis.task==='wh-flaky-bug' ? 'raceGreen' : 'raceRecheck'))}</p>
          <p><strong>${escapeHtml(retroRecord.name)}</strong> · ${escapeHtml(retroRecord.detail)}</p>
        </div>` : ''}
      ${integrationHtml}
      ${last.couponVerified ? `
        <div class="result-dialogue">
          <p><strong>${escapeHtml(t('speaker_lena'))}</strong> — ${escapeHtml(t('couponCheckQuestion'))}</p>
          <p><strong>${escapeHtml(t('speaker_denis'))}</strong> — ${escapeHtml(t('bark_coupon_coffee'))}</p>
        </div>` : ''}
      ${last.closeBark && last.closeBark.text ? `
        <div class="result-close-bark" data-speaker="${escapeHtml(last.closeBark.speaker)}">
          <div class="rcb-portrait" aria-hidden="true"></div>
          <p><strong>${escapeHtml(last.closeBark.speakerName || t('speaker_' + last.closeBark.speaker))}</strong> — ${escapeHtml(last.closeBark.text)}</p>
        </div>` : ''}
      <dl class="result-stats">
        ${stat('stageResultMoves', last.count)}
        ${stat('stageResultMistakes', mistakes)}
        <div><dt>${escapeHtml(t('stageResultHours'))}</dt><dd><span class="hours-wheel"><span class="wheel-track" aria-hidden="true">${wheel}</span><span class="wheel-value">${escapeHtml(String(safeHoursLeft))}</span></span> / ${escapeHtml(String(safeHoursLimit))}</dd></div>
      </dl>
      <details class="result-history"${logOpen ? ' open' : ''}>
        <summary>${escapeHtml(t('debriefStageAllToggle', { n: last.count }))}</summary>
        <ul class="debrief-list">${entries.map((e) => `<li class="${e.ok ? 'db-ok' : 'db-bad'}">${buildDebriefListItemHtml(e)}</li>`).join('')}</ul>
      </details>
      <div class="result-next">
        <strong>${escapeHtml(t('debriefStageBadge', { n: campaign.stageNum }))} · ${escapeHtml(resources.hoursLabel)}</strong>
        <h3>${escapeHtml(mission.title)}</h3>
      </div>`;
    if (stageNum===1 && campaign.stageNum===2 && kernel.S.project) {
      const samples=document.createElement('fieldset');
      samples.className='checkout-samples';
      const heading=document.createElement('legend');
      heading.textContent=t('checkoutKeep');
      const hint=document.createElement('p');
      hint.className='checkout-samples-hint';
      hint.textContent=t('checkoutKeepHint');
      samples.append(heading, hint);
      const project=kernel.S.project;
      for (const [id,n] of Object.entries(checkoutSamples)) {
        const option=document.createElement('button');
        option.type='button';
        option.dataset.sample=id;
        option.textContent=t(id==='triage'?'checkout_triage':'checkout_diagnose',{n});
        option.setAttribute('aria-pressed',String(project.checkoutSample===id));
        option.onclick=()=>{
          if (project!==kernel.S.project || kernel.S.mission.num!==2) return;
          if (project.checkoutSample===id) delete project.checkoutSample;
          else project.checkoutSample=id;
          for (const button of samples.querySelectorAll('button')) {
            button.setAttribute('aria-pressed',String(button.dataset.sample===project.checkoutSample));
          }
          appState.levelEntrySnapshot=G.snapshot();
          coord.persistActiveState();
        };
        samples.append(option);
      }
      ui.debriefBody.querySelector('.result-stats').before(samples);
    }
    if ([6,8].includes(stageNum) && (view.project?.access || view.project?.churn)) {
      const guest = renderGuest(ui.debriefBody,view.project.access || kernel.S.project.reportAccess);
      if (guest) ui.debriefBody.querySelector('.result-next').before(guest);
    }
    if (replay) {
      const parts = ui.debriefBody.querySelectorAll(':scope > :is(.result-dialogue,.result-close-bark,.graph-result,p)');
      if (parts.length) {
        const story=document.createElement('details');
        story.className='result-story';
        story.open=Boolean(storyOpen);
        const summary=document.createElement('summary');
        summary.textContent=t('againResult');
        parts[0].before(story);
        story.append(summary,...parts);
      }
    }
    const rcbPortrait = ui.debriefBody.querySelector('.result-close-bark .rcb-portrait');
    if (rcbPortrait && last.closeBark) {
      coord.renderPortraitInto(rcbPortrait, last.closeBark.speaker, last.closeBark.emotion || 'calm');
    }
    coord.renderPortraitInto(ui.debriefBody.querySelector('.portrait-frame'), 'bot', 'smart');
    ui.debriefClose.textContent = t('stageResultNext', { n: campaign.stageNum });
  }

  function renderDebriefInto(container, S, { useFullRunLog = false, source = 'stage', showAllMoves = false } = {}) {
    container.innerHTML = '';
    const vm = S ? getViewModel(S, appState.currentLocale) : null;

    // Ship Week v2 Full 1–10 Debrief Modal (grouped by stage + filter toggle)
    if (source === 'full-week') {
      const deb = vm && vm.debrief ? vm.debrief : null;
      const entries = deb && Array.isArray(deb.runEntries) && deb.runEntries.length > 0
        ? deb.runEntries
        : ((deb && deb.entries) || []);
      if (!entries.length) return;
      const bad = entries.filter((e) => !e.ok);
      const l2Count = entries.filter((e) => e.usedDirectHint).length;

      const sum = document.createElement('p');
      sum.className = 'debrief-summary';
      sum.textContent = t('endDebriefSummaryV2', {
        moves: formatUnit(appState.currentLocale, 'move', entries.length),
        mistakes: formatUnit(appState.currentLocale, 'mistake', bad.length),
        hints: Math.max(l2Count, Number((vm && vm.campaign && vm.campaign.directHintsUsed) || 0)),
      });
      container.appendChild(sum);

      const tabs = document.createElement('div');
      tabs.className = 'debrief-filter-tabs';
      tabs.setAttribute('role', 'tablist');
      const mkTab = (modeId, labelKey) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'debrief-filter-btn';
        btn.setAttribute('role', 'tab');
        btn.dataset.debriefFilter = modeId;
        btn.setAttribute('aria-selected', appState.debriefFullWeekMode === modeId ? 'true' : 'false');
        btn.textContent = t(labelKey);
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          appState.debriefFullWeekMode = modeId;
          renderDebriefInto(container, S, { source: 'full-week' });
        });
        return btn;
      };
      tabs.append(mkTab('issues', 'debriefFilterIssues'), mkTab('all', 'debriefFilterAll'));
      container.appendChild(tabs);

      const filtered = appState.debriefFullWeekMode === 'all'
        ? entries
        : entries.filter((e) => !e.ok || e.usedDirectHint);

      if (filtered.length === 0) {
        const clean = document.createElement('p');
        clean.className = 'debrief-clean';
        clean.textContent = t('endDebriefCleanV2');
        container.appendChild(clean);
        return;
      }

      const groups = new Map();
      for (const e of filtered) {
        const key = e.stageNum === null ? 'archive' : String(e.stageNum);
        if (!groups.has(key)) {
          groups.set(key, {
            stageNum: e.stageNum,
            stageTitle: e.stageTitle || '',
            items: [],
          });
        }
        groups.get(key).items.push(e);
      }

      const orderedKeys = [...groups.keys()].sort((a, b) => {
        if (a === 'archive') return -1;
        if (b === 'archive') return 1;
        return Number(a) - Number(b);
      });

      for (const key of orderedKeys) {
        const grp = groups.get(key);
        const sec = document.createElement('div');
        sec.className = 'debrief-stage-group';
        sec.dataset.stageGroup = key;
        const head = document.createElement('div');
        head.className = 'debrief-stage-head';
        const badgeText = grp.stageNum === null ? t('debriefArchiveBadge') : t('debriefStageBadge', { n: grp.stageNum });
        const titleText = grp.stageTitle || (grp.stageNum === null ? t('debriefArchiveGroupTitle') : '');
        head.innerHTML = `<span class="db-stage-badge">${escapeHtml(badgeText)}</span><span>${escapeHtml(titleText)}</span>`;
        sec.appendChild(head);

        const ul = document.createElement('ul');
        ul.className = 'debrief-list';
        for (const e of grp.items) {
          const li = document.createElement('li');
          li.className = e.ok ? 'db-ok' : 'db-bad';
          li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
          ul.appendChild(li);
        }
        sec.appendChild(ul);
        container.appendChild(sec);
      }
      return;
    }

    // Ship Week v2 Campaign Victory End Screen Preview (up to 3 key moments + Full 1–10 Debrief button)
    if (source === 'end-campaign-win') {
      const deb = vm && vm.debrief ? vm.debrief : null;
      const entries = deb && Array.isArray(deb.runEntries) && deb.runEntries.length > 0
        ? deb.runEntries
        : ((deb && deb.entries) || []);
      if (!entries.length) return;
      const bad = entries.filter((e) => !e.ok);
      const keyMoments = entries.filter((e) => !e.ok || e.usedDirectHint);
      const l2Total = Math.max(
        entries.filter((e) => e.usedDirectHint).length,
        Number((vm && vm.campaign && vm.campaign.directHintsUsed) || 0),
      );

      const sum = document.createElement('p');
      sum.className = 'debrief-summary';
      sum.textContent = t('endDebriefSummaryV2', {
        moves: formatUnit(appState.currentLocale, 'move', entries.length),
        mistakes: formatUnit(appState.currentLocale, 'mistake', bad.length),
        hints: l2Total,
      });
      container.appendChild(sum);

      if (keyMoments.length === 0) {
        const clean = document.createElement('p');
        clean.className = 'debrief-clean';
        clean.textContent = t('endDebriefCleanV2');
        container.appendChild(clean);
      } else {
        const ul = document.createElement('ul');
        ul.className = 'debrief-list';
        for (const e of keyMoments.slice(-3)) {
          const li = document.createElement('li');
          li.className = e.ok ? 'db-ok' : 'db-bad';
          li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: true });
          ul.appendChild(li);
        }
        container.appendChild(ul);
      }

      const fullBtn = document.createElement('button');
      fullBtn.type = 'button';
      fullBtn.id = 'end-full-debrief-btn';
      fullBtn.className = 'ga-button tab-btn end-debrief-full-btn';
      fullBtn.textContent = t('endDebriefFullBtn');
      fullBtn.addEventListener('click', () => {
        soundEngine.playClick();
        appState.debriefModalSource = 'full-week';
        appState.debriefFullWeekMode = 'issues';
        setModal('debrief');
      });
      container.appendChild(fullBtn);
      return;
    }

    // Ship Week v2 Stage Defeat / Campaign End Screen Debrief (immediate stage breakdown + collapsible all moves)
    if (source === 'end-stage-defeat') {
      const deb = vm && vm.debrief ? vm.debrief : null;
      const entries = (deb && Array.isArray(deb.entries) && deb.entries.length > 0)
        ? deb.entries
        : ((deb && deb.runEntries) || []);
      if (!entries.length) return;
      const bad = entries.filter((e) => !e.ok);
      const l2Stage = Math.max(
        entries.filter((e) => e.usedDirectHint).length,
        Number((vm && vm.mission && vm.mission.directHintsUsed) || 0),
      );
      const sum = document.createElement('p');
      sum.className = 'debrief-summary';
      sum.textContent = t('endDebriefSummaryV2', {
        moves: formatUnit(appState.currentLocale, 'move', entries.length),
        mistakes: formatUnit(appState.currentLocale, 'mistake', bad.length),
        hints: l2Stage,
      });
      container.appendChild(sum);

      if (bad.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'debrief-list';
        for (const e of bad.slice(-4)) {
          const li = document.createElement('li');
          li.className = 'db-bad';
          li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
          ul.appendChild(li);
        }
        container.appendChild(ul);
      } else {
        const clean = document.createElement('p');
        clean.className = 'debrief-clean';
        clean.textContent = t('debriefClean');
        container.appendChild(clean);
      }

      const allDet = document.createElement('details');
      allDet.className = 'debrief-all-details';
      const allSum = document.createElement('summary');
      allSum.textContent = t('debriefStageAllToggle', { n: entries.length });
      allDet.appendChild(allSum);
      const allUl = document.createElement('ul');
      allUl.className = 'debrief-list';
      for (const e of entries) {
        const li = document.createElement('li');
        li.className = e.ok ? 'db-ok' : 'db-bad';
        li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
        allUl.appendChild(li);
      }
      allDet.appendChild(allUl);
      container.appendChild(allDet);
      return;
    }

    const deb = source === 'last-stage'
      ? (vm && vm.lastStageDebrief ? vm.lastStageDebrief : null)
      : (vm && vm.debrief ? vm.debrief : null);
    const entries = deb
      ? (useFullRunLog && Array.isArray(deb.runEntries) && deb.runEntries.length > 0 ? deb.runEntries : (deb.entries || []))
      : [];
    if (!entries.length) return;
    const bad = entries.filter((e) => !e.ok);
    const sum = document.createElement('p');
    sum.className = 'debrief-summary';
    sum.textContent = t('debriefSummary', {
      moves: formatUnit(appState.currentLocale, 'move', entries.length),
      mistakes: formatUnit(appState.currentLocale, 'mistake', bad.length),
      hints: source === 'last-stage'
        ? Number((deb && deb.directHintsUsed) || 0)
        : (useFullRunLog ? appState.runHintsUsed : appState.hintsUsed),
    });
    container.appendChild(sum);

    if (showAllMoves) {
      const ul = document.createElement('ul');
      ul.className = 'debrief-list';
      for (const e of entries) {
        const li = document.createElement('li');
        li.className = e.ok ? 'db-ok' : 'db-bad';
        li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
        ul.appendChild(li);
      }
      container.appendChild(ul);
      return;
    }

    if (bad.length === 0) {
      const clean = document.createElement('p');
      clean.className = 'debrief-clean';
      clean.textContent = t('debriefClean');
      container.appendChild(clean);
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'debrief-list';
    for (const e of bad.slice(-4)) {
      const li = document.createElement('li');
      li.className = 'db-bad';
      li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
      ul.appendChild(li);
    }
    container.appendChild(ul);
    if (bad.length > 4) {
      const truncated = document.createElement('p');
      truncated.className = 'debrief-truncated';
      truncated.textContent = t('debriefTruncated', { shown: 4, total: bad.length });
      container.appendChild(truncated);
    }
  }

  function getActiveDialogEl() {
    if (appState.activeTour && !ui.tourOverlay.hidden) return ui.tourOverlay;
    if (appState.activeComic && !ui.comicOverlay.hidden) return ui.comicOverlay;
    if (appState.activeModal) {
      const hosts = {
        pause: ui.menu,
        guide: ui.guide,
        levels: ui.levelsModal,
        comics: ui.comicsModal,
        modes: ui.modesModal,
        codex: ui.codexModal,
        trophies: ui.trophiesModal,
        debrief: ui.debriefModal,
        scene: ui.sceneModal,
        confirm: ui.confirmModal,
      };
      const host = hosts[appState.activeModal];
      if (host && !host.hidden) return host;
    }
    if (!ui.end.hidden) return ui.end;
    if (!ui.reviewChoiceModal.hidden) return ui.reviewChoiceModal;
    if (ui.glossaryChoiceModal && !ui.glossaryChoiceModal.hidden) return ui.glossaryChoiceModal;
    if (ui.wayfinderChoiceModal && !ui.wayfinderChoiceModal.hidden) return ui.wayfinderChoiceModal;
    if (!ui.overtimeModal.hidden) return ui.overtimeModal;
    return null;
  }

  function getFocusableIn(container) {
    if (!container) return [];
    return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter((el) => {
      if (el.closest('[hidden]') || el.closest('[inert]')) return false;
      return el.offsetParent !== null || el === document.activeElement;
    });
  }

  function captureControlDescriptor(el) {
    if (!(el instanceof HTMLElement)) return null;
    return {
      id: el.id || '',
      action: (el.dataset && el.dataset.gaAction) || '',
      shelfId: (el.dataset && el.dataset.shelfId) || '',
      trackId: (el.dataset && el.dataset.trackId) || '',
      cascadeId: (el.dataset && el.dataset.cascadeId) || '',
    };
  }

  function resolveControlDescriptor(el, desc) {
    const isUsable = (node) => Boolean(
      node && node.isConnected && !node.disabled && !node.closest('[hidden]') && !node.closest('[inert]'),
    );
    if (isUsable(el)) return el;
    if (!desc) return null;
    const candidates = [];
    if (desc.action) candidates.push(document.querySelector(`[data-ga-action="${CSS.escape(desc.action)}"]`));
    if (desc.shelfId) candidates.push(document.querySelector(`.shelf-card[data-shelf-id="${CSS.escape(desc.shelfId)}"]`));
    if (desc.trackId) candidates.push(document.querySelector(`.shelf-track-step[data-track-id="${CSS.escape(desc.trackId)}"]`));
    if (desc.cascadeId) candidates.push(document.querySelector(`.cascade-chip-btn[data-cascade-id="${CSS.escape(desc.cascadeId)}"]`));
    if (desc.id) candidates.push(document.getElementById(desc.id));
    for (const c of candidates) {
      if (isUsable(c)) return c;
    }
    return null;
  }

  function syncDialogFocusAndInert() {
    const activeDialog = getActiveDialogEl();
    const allDialogs = [
      ui.tourOverlay,
      ui.comicOverlay,
      ui.reviewChoiceModal,
      ui.glossaryChoiceModal,
      ui.wayfinderChoiceModal,
      ui.overtimeModal,
      ui.end,
      ui.menu,
      ui.guide,
      ui.levelsModal,
      ui.comicsModal,
      ui.modesModal,
      ui.codexModal,
      ui.trophiesModal,
      ui.debriefModal,
      ui.sceneModal,
      ui.confirmModal,
    ];

    coord.clearMobileSheetInert();
    if (ui.skipCards) {
      ui.skipCards.inert = Boolean(activeDialog);
      if (activeDialog) ui.skipCards.setAttribute('aria-hidden', 'true');
      else ui.skipCards.removeAttribute('aria-hidden');
    }
    if (ui.appShell) {
      ui.appShell.inert = Boolean(activeDialog);
      if (activeDialog) ui.appShell.setAttribute('aria-hidden', 'true');
      else ui.appShell.removeAttribute('aria-hidden');
    }
    if (ui.mobileConfirmDock) {
      ui.mobileConfirmDock.inert = Boolean(activeDialog);
      if (activeDialog) ui.mobileConfirmDock.setAttribute('aria-hidden', 'true');
      else ui.mobileConfirmDock.removeAttribute('aria-hidden');
    }
    for (const dlg of allDialogs) {
      if (!dlg) continue;
      dlg.inert = Boolean(activeDialog && dlg !== activeDialog);
    }

    if (activeDialog !== appState.lastActiveDialogEl) {
      const prevDialog = appState.lastActiveDialogEl;
      appState.lastActiveDialogEl = activeDialog;
      if (activeDialog) {
        const inShellOrDock = !ui.appShell
          || ui.appShell.contains(document.activeElement)
          || (ui.mobileConfirmDock && ui.mobileConfirmDock.contains(document.activeElement));
        if (!prevDialog && document.activeElement instanceof HTMLElement && inShellOrDock) {
          appState.lastFocusedEl = document.activeElement;
          appState.lastFocusedMeta = captureControlDescriptor(document.activeElement);
        }
        const focusables = getFocusableIn(activeDialog);
        const preferred = activeDialog.querySelector('button[data-primary]:not([disabled]):not([hidden])');
        const target = (preferred && focusables.includes(preferred)) ? preferred : focusables[0];
        if (target) target.focus({ preventScroll: true });
      } else if (prevDialog) {
        const restored = resolveControlDescriptor(appState.lastFocusedEl, appState.lastFocusedMeta);
        if (restored) {
          restored.focus({ preventScroll: true });
        } else {
          const fallback = ui.appShell && getFocusableIn(ui.appShell)[0];
          if (fallback) fallback.focus({ preventScroll: true });
        }
        appState.lastFocusedEl = null;
        appState.lastFocusedMeta = null;
      }
    }
    coord.syncMobileSheetInert();
  }

  const book = createGuideCopy(t, escapeHtml, () => appState.currentLocale);

  function bookPosition(trigger) {
    const root = getActiveDialogEl();
    const pane = {
      guide: ui.panelRules, codex: ui.codexScroll, comics: ui.comicsList, debrief: ui.debriefBody,
    }[appState.activeModal] || ui.end;
    const selector = trigger.dataset.book ? `[data-book="${CSS.escape(trigger.dataset.book)}"]` : null;
    const links = selector ? [...root.querySelectorAll(selector)] : [];
    return {
      page: appState.activeModal === 'codex' ? appState.bookPage : appState.activeModal || 'end',
      pane, top: pane.scrollTop, axis: appState.bookAxis, tab: appState.activeGuideTab, onlyViewed: appState.onlyViewed,
      query: ui.codexSearch.value, category: appState.codexActiveCategory, showAll: ui.codexShowAll.checked,
      trigger, selector, link: links.indexOf(trigger),
      expanded: [...root.querySelectorAll('details')].map(el => el.open),
    };
  }

  function showBookPage(page, state) {
    appState.bookPage = page;
    appState.bookAxis = state?.axis ?? 0;
    appState.onlyViewed = state?.onlyViewed ?? false;
    if (state) {
      ui.codexSearch.value = state.query;
      appState.codexActiveCategory = state.category;
      ui.codexShowAll.checked = state.showAll;
    } else if (page === 'catalog') ui.codexSearch.value = '';
    const modal = ['guide', 'debrief', 'comics', 'end'].includes(page) ? page === 'end' ? null : page : 'codex';
    if (appState.activeModal !== modal) setModal(modal, { navigating: true });
    else renderCodexModal();
    if (modal === 'guide') setGuideTab(state?.tab);
    const root = getActiveDialogEl();
    if (!state) {
      ui.codexScroll.scrollTop = 0;
      (modal === 'guide' ? ui.guideTabQuick : ui.codexClose).focus({ preventScroll: true });
      return;
    }
    root.querySelectorAll('details').forEach((el,i) => { el.open = Boolean(state.expanded[i]); });
    state.pane.scrollTop = state.top;
    const fallback = state.selector && root.querySelectorAll(state.selector)[state.link];
    const target = state.trigger?.isConnected ? state.trigger : fallback;
    const focusTarget = (target && target.offsetParent)
      ? target
      : (state.selector ? [...root.querySelectorAll(state.selector)].find((el) => el.offsetParent) : null);
    if (focusTarget) {
      focusTarget.focus({ preventScroll: true });
      focusTarget.scrollIntoView({ block: 'nearest' });
    } else getFocusableIn(root)[0]?.focus();
    if (modal === 'guide') updateGuideScrollHint();
  }

  function followBookLink(page, trigger) {
    const previous = appState.bookHistory.findIndex(state => state.page === page);
    if (previous >= 0) {
      showBookPage(page, appState.bookHistory.splice(previous)[0]);
      return;
    }
    appState.bookHistory.push(bookPosition(trigger));
    showBookPage(page);
  }

  function backInBook() {
    const state = appState.bookHistory.pop();
    if (state) showBookPage(state.page, state);
    else setModal(null);
  }

  function bookLinks(root) {
    const cards = getCodex(appState.currentLocale, getModePolicy(kernel.S)).cards;
    const byCommand = new Map(cards.map(card => [card.cmd, card]));
    for (const code of root.querySelectorAll('code')) {
      if (code.querySelector('button')) continue;
      const card = byCommand.get(code.textContent.trim());
      if (card) code.innerHTML = book.cardLink(card);
    }
  }

  function addStageReview(container, stage) {
    const S = kernel.S;
    if (!supportsCodexProgression(S) || S.mission?.pendingReviewChoice) return;
    const isCampaign = isMainCampaignState(S);
    const useCurrentStageLog = !isCampaign && stage !== undefined;
    const sourceLog = useCurrentStageLog ? (S.levelLog || []) : (S.runLog || []);
    const record = lessonReview(sourceLog, isCampaign ? stage : undefined);
    if (!record) return;
    const view = getViewModel(S, appState.currentLocale);
    const entries = useCurrentStageLog ? view.debrief.entries : view.debrief.runEntries;
    const entry = entries[record.index];
    if (!entry) return;
    let stageLabel = null;
    if (!isCampaign) {
      stageLabel = entry.stageTitle
        || (S.daily?.active
          ? t((S.stage || 0) >= 1 ? 'daily_slot_stage_2' : 'daily_slot_stage_1')
          : (S.run?.active ? t('runDay_generic', { day: S.run.day || 1 }) : null));
    }
    const html = book.review(record, getCodex(appState.currentLocale, getModePolicy(S)).cards, entry, stageLabel);
    const next = container.querySelector('.result-next');
    if (next) next.insertAdjacentHTML('beforebegin', html);
    else container.insertAdjacentHTML('beforeend', html);
  }

  function renderBookPages(codex, standalone, policy) {
    const catalog = appState.bookPage === 'catalog';
    const single = appState.bookPage.startsWith('card/');
    const shift = ui.stage.dataset.shift;
    const S = kernel.S;
    const page = $('#book-page');
    const tools = $('#book-tools');
    const reviewOpen = page.querySelector('.book-review')?.open;
    ui.codexModal.classList.toggle('book-reading', !catalog);
    ui.codexModal.classList.toggle('book-single', single);
    ui.codexModal.querySelectorAll('.codex-toolbar,.codex-filters,.codex-symptom-chips,.codex-legend').forEach(el => { el.hidden = !catalog; });
    ui.codexGrid.hidden = !catalog && !single;
    ui.codexClose.textContent = t(appState.bookHistory.length ? 'bookBack' : 'closeBtn');
    tools.hidden = !catalog;
    tools.innerHTML = book.link('memory', t('bookCompare')) + book.link('collection', t('bookCollection'));
    page.replaceChildren();
    if (catalog) {
      tools.insertAdjacentHTML('beforeend', book.galleryLink());
      if (!standalone && !S.mission.pendingGlossaryChoice) {
        addStageReview(page);
        if (reviewOpen && page.firstChild) page.firstChild.open = true;
      }
    } else if (appState.bookPage === 'gallery' || appState.bookPage.startsWith('lesson/')) {
      const ids = Object.keys(lessons).filter(id => id !== 'coupon' || standalone || couponAvailable(S));
      const id = appState.bookPage.split('/')[1];
      if (!ids.includes(id)) {
        page.innerHTML = book.gallery(codex.cards, shift, ids, appState.viewedLessons, appState.onlyViewed);
      } else {
        page.innerHTML = book.comic(id, codex.cards, appState.codexPromptFormat);
        for (const prompt of page.querySelectorAll('.lesson-prompt')) {
          appendPromptCopy(prompt, prompt.querySelector('p'), prompt.dataset.prompt === 'template');
        }
        coord.markLessonViewed(id);
      }
    } else if (appState.bookPage === 'collection') {
      const effectiveSeen = new Set(appState.codexSeen);
      for (const [skillId, rec] of Object.entries((appState.mastery && appState.mastery.skills) || {})) {
        if (rec && Array.isArray(rec.applied) && rec.applied.length > 0) effectiveSeen.add(skillId);
      }
      page.innerHTML = book.collection(codex.cards, shift, effectiveSeen, appState.mastery);
    } else if (groups[appState.bookPage]) {
      page.innerHTML = book.comparison(appState.bookPage, codex.cards, shift, getHandoffCapK(standalone ? 'campaign' : S), appState.bookAxis);
    }
    if (single) {
      const id = appState.bookPage.slice(5);
      const group = Object.keys(groups).find(key => groups[key].includes(id));
      const lesson = cardLesson(id);
      const cmd = codex.cards.find(card => card.id === id).cmd;
      page.innerHTML = `<div class="book-actions">${lesson ? book.lessonLink(lesson, cmd) : ''}
        ${group ? book.link(group, t('bookCompare')) : ''}${book.formatToggleHtml(appState.codexPromptFormat)}</div>`;
      if (!standalone && canShowCodexForecast(GAME_RULES, S, id)) {
        const unified = buildUnifiedActionForecast(GAME_RULES, S, id, {
          locale: appState.currentLocale,
          sessionChange,
        });
        if (unified && unified.codex && unified.codex.available && unified.codex.text) {
          page.insertAdjacentHTML('beforeend', `<p class="book-forecast"><b>${escapeHtml(t('bookNow'))}</b>
            ${escapeHtml(unified.codex.text)}</p>`);
        }
      }
    }
  }

  function setGuideTab(tabId, { focus = false } = {}) {
    appState.activeGuideTab = tabId === 'ref' ? 'ref' : 'quick';
    const isQuick = appState.activeGuideTab === 'quick';
    if (ui.guideTabQuick) {
      ui.guideTabQuick.classList.toggle('is-active', isQuick);
      ui.guideTabQuick.setAttribute('aria-selected', String(isQuick));
      ui.guideTabQuick.tabIndex = isQuick ? 0 : -1;
      if (focus && isQuick) ui.guideTabQuick.focus();
    }
    if (ui.guideTabRef) {
      ui.guideTabRef.classList.toggle('is-active', !isQuick);
      ui.guideTabRef.setAttribute('aria-selected', String(!isQuick));
      ui.guideTabRef.tabIndex = !isQuick ? 0 : -1;
      if (focus && !isQuick) ui.guideTabRef.focus();
    }
    if (ui.guidePanelQuick) ui.guidePanelQuick.hidden = !isQuick;
    if (ui.guidePanelRef) ui.guidePanelRef.hidden = isQuick;
    if (ui.panelRules) ui.panelRules.scrollTop = 0;
    requestAnimationFrame(updateGuideScrollHint);
  }

  function syncGuideCurrentRoute(view) {
    if (!ui.guideRoutesGrid) return;
    const { contextK, smartMax, riskMax } = view.resources;
    $('#guide-context').textContent = formatTokens(contextK);
    $('#guide-smart').textContent = `0–${smartMax}k`;
    $('#guide-risk').textContent = `${smartMax + 1}–${riskMax}k`;
    $('#guide-danger').textContent = `> ${riskMax}k`;
    const currentZone = contextK > riskMax ? 2 : contextK > smartMax ? 1 : 0;
    ui.guide.querySelectorAll('.guide-zones > div').forEach((zone, i) => {
      zone.setAttribute('aria-current', String(i === currentZone));
    });
    const m = view && view.mission;
    const needsSetup = m?.prepItems?.some((item) => item.id === 'setup' && !item.done);
    $('#guide-setup').hidden = !needsSetup;
    $('#guide-read-brief').hidden = Boolean(needsSetup);
    const model = appState.standaloneCodex ? null : currentRoute(view, kernel.S);
    const routeId = model?.id;
    const route = $('#book-route');
    route.hidden = !model;
    setHtmlIfChanged(route, model ? book.route(model, view) : '');
    if (!model) $('#book-routes').open = true;
    $('#book-routes summary').textContent = t(model ? 'guideOtherRoutes' : 'guideRoutesTitle');
    bookLinks(ui.panelRules);
    ui.guideHeaderClose.textContent = t(appState.bookHistory.length ? 'bookBack' : 'closeBtn');
    ui.guideRoutesGrid.querySelectorAll('.guide-route-card').forEach((card) => {
      const match = Boolean(routeId && card.dataset.route === routeId);
      card.classList.toggle('is-current', match);
      const badge = card.querySelector('.guide-route-now');
      if (badge) badge.hidden = !match;
    });
  }

  function setDisclosurePillText(el, text) {
    if (!el) return;
    setHtmlIfChanged(el, `<span class="disc-label">${escapeHtml(text)}</span> <span class="disc-cue" aria-hidden="true">ⓘ</span>`);
  }

  function setModal(next, { skipSync = false, navigating = false } = {}) {
    const prev = appState.activeModal;
    if (prev === next) return;
    const leavingDebrief = appState.bookHistory.some(state => state.page === 'debrief');
    const wasStandaloneCodex = appState.standaloneCodex;
    if (!navigating) {
      appState.standaloneCodex = false;
      appState.bookHistory.length = 0;
      appState.bookPage = 'catalog';
      appState.bookAxis = 0;
      if (wasStandaloneCodex) {
        const isSeeded = appState.sessionScope === 'seeded';
        const isDuel = Boolean(appState.activeDuelChallenge || appState.sessionScope === 'duel');
        coord.clearOneShotUrlParams({
          keepChallenge: isDuel,
          keepSeed: isSeeded,
          keepMode: isSeeded,
          keepDate: isSeeded,
          keepCodex: false,
        });
      }
    }
    const startNextStage = (prev === 'debrief' || leavingDebrief) && appState.debriefModalSource === 'transition' && next === null;
    if (startNextStage) {
      if (kernel.S.lastStageDebrief) coord.rememberReplay(resultReplayKey(),true);
      coord.clearVfxTimers();
      soundEngine.cancelScheduledCues('turn');
      appState.debriefModalSource = 'stage';
      ui.debriefBody.replaceChildren();
      ui.deskWorld.querySelector('.desk-content').scrollTop = 0;
      if (coord.isMobileM2Viewport() || coord.isMobileLandscapeViewport()) ui.stage.scrollTop = 0;
    }
    if (prev === 'pause') coord.disarmResetAll();
    if (prev === 'modes' || next === 'modes') appState.previewPersonaId = null;
    if (prev === 'modes' && next !== 'modes') appState.modesDetailTab = null;
    if (prev === 'trophies' && next !== 'trophies') appState.trophyBossCertOpen = false;
    if (prev === 'confirm') appState.pendingConfirm = null;
    let sceneReturnJournal = null;
    if (prev === 'scene' && next !== 'scene') {
      if (appState.activeSceneState && appState.activeSceneState.id) {
        coord.rememberReplay(`scene/${appState.activeSceneState.id}`, true);
      }
      sceneReturnJournal = appState.activeSceneState ? appState.activeSceneState.returnToJournal : null;
      appState.activeSceneState = null;
    }
    coord.hideCardInfo();
    coord.hideTourChoiceBar?.();
    coord.hideMobileToast();
    if (next !== null) coord.closeMobileSheet({ clearRetro: false, restoreFocus: false });
    if (!prev && next && document.activeElement instanceof HTMLElement) {
      appState.lastFocusedEl = document.activeElement;
      appState.lastFocusedMeta = captureControlDescriptor(document.activeElement);
    }
    appState.activeModal = next;
    if (next === 'codex' && !navigating) {
      ui.codexSearch.value = '';
      ui.codexScroll.scrollTop = 0;
      const hasAnyMastered = Object.values((appState.mastery && appState.mastery.skills) || {})
        .some((rec) => rec && Array.isArray(rec.applied) && rec.applied.length > 0);
      if (appState.standaloneCodex || (appState.codexSeen.size === 0 && !hasAnyMastered)) {
        ui.codexShowAll.checked = true;
      }
    }
    if (next === 'trophies' && Array.isArray(appState.meta.unseenTrophies) && appState.meta.unseenTrophies.length > 0 && coord.canRecordPersonalProfile() && !appState.staleSession) {
      coord.saveMeta({ unseenTrophies: [] });
    }
    if (wasStandaloneCodex && next === null && typeof coord.hydrateDeferredPortraits === 'function') {
      coord.hydrateDeferredPortraits();
    }
    if (!skipSync) coord.syncModalsAndFocus();
    if (sceneReturnJournal && next === null) {
      const ret = sceneReturnJournal;
      setTimeout(() => {
        if (appState.activeModal === null && !appState.activeComic && kernel.S) {
          openProjectDetails({ tab: ret.tab, opener: ret.opener });
        }
      }, 0);
    }
    if (startNextStage) {
      maybeOpenStripForCurrentState();
      if (!appState.activeComic) maybeOpenSceneForCurrentState({ allowLevelQuery: true });
      if (!appState.activeComic && appState.activeModal !== 'scene') coord.playTeamPose(ui.missionPortrait);
    }
    if (appState.activeModal === 'guide') {
      if (ui.guide) {
        for (const img of ui.guide.querySelectorAll('img[loading="lazy"]')) {
          img.loading = 'eager';
        }
      }
      if (kernel.S) syncGuideForPolicy(getModePolicy(kernel.S));
      if (!navigating) $('#book-routes').open = false;
      setGuideTab('quick');
      if (kernel.S) syncGuideCurrentRoute(getViewModel(kernel.S, appState.currentLocale));
      updateGuideScrollHint();
    }
  }

  function renderLevelsModal(view) {
    const saved = coord.loadSavedCampaign();
    const inOtherMode = Boolean(
      (view.run && view.run.active)
      || (view.daily && view.daily.active)
      || (view.boss && view.boss.active)
    );
    const canResume = Boolean(saved && (appState.campaignAutosaveBlocked || inOtherMode || view.status !== 'playing'));
    ui.resumeCampaignBtn.hidden = !canResume;
    if (canResume) {
      ui.resumeCampaignBtn.textContent = t('resumeCampaignBtn', { n: saved.state.mission.num });
    }
    ui.startCampaignBtn.textContent = appState.meta.campaignRunCount > 0 ? t('startReplayBtn') : t('startCampaignBtn');

    ui.levelsGrid.innerHTML = '';
    for (const act of ACTS) {
      const h = document.createElement('div');
      h.className = 'act-group-heading';
      h.textContent = `${t(`act_${act.id}_title`)} — ${t(`act_${act.id}_subtitle`)}`;
      ui.levelsGrid.appendChild(h);

      const slots = GAME_RULES.config.campaignStageSlots.filter((s) => s.act === act.act);
      for (const slot of slots) {
        const isCurrent = !inOtherMode && slot.num === view.campaign.stageNum;
        const isCleared = appState.clearedStages.has(slot.num);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ga-button lvl-card';
        if (isCurrent) btn.classList.add('current');
        if (isCleared) btn.classList.add('cleared');

        const badgeText = isCurrent
          ? t('levelsBadgeCurrent')
          : (isCleared ? t('levelsBadgeCleared') : t('levelsBadgeOpen'));

        const scenario = (GAME_RULES.config.scenarios || []).find((sc) => sc.id === slot.curatedScenarioId);
        const name = scenario?.id === 'auth-middleware-debt' ? t('authTitle') : scenario ? t(`sc_${scenario.id}_title`) : slot.id;
        const dayLabel = t(`slot_${slot.id}_day`);
        const previewTokens = (scenario && scenario.offRepo && Array.isArray(scenario.stackBlocks))
          ? scenario.stackBlocks.reduce((sum, b) => sum + (Number(b.tokensK) || 0), 0)
          : slot.startTokens;
        const previewHours = (scenario && scenario.offRepo && Number.isFinite(scenario.hoursBudget))
          ? scenario.hoursBudget
          : slot.hoursBudget;
        const tags = `${dayLabel} · ${formatTokens(previewTokens)} · ${formatUnit(appState.currentLocale, 'hour', previewHours)}`;

        btn.innerHTML =
          `<div class="lvl-left">`
          + `<span class="lvl-num">${slot.num}</span>`
          + `<div class="lvl-info"><div class="lvl-name">${escapeHtml(name)}</div><div class="lvl-tags">${escapeHtml(tags)}</div></div>`
          + `</div>`
          + `<span class="lvl-badge">${escapeHtml(badgeText)}</span>`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          coord.guardIsolatedLeave(() => {
            coord.chooseCampaignStage(slot.num - 1, (kernel.S ? kernel.S.seed : appState.initialSeed) + slot.num, { fromLevelsMenu: true });
          });
        });
        ui.levelsGrid.appendChild(btn);
      }
    }
  }

  function renderComicsModal(view) {
    ui.comicsList.innerHTML = '';
    const ordered = [
      'strip_act1_open',
      'strip_act2_shift',
      'strip_act3_wayfinder',
      'strip_friday_boss',
      'strip_victory_epilogue',
    ];
    if (appState.unlockedStrips.has('strip_boss_matt_intro') || appState.meta.bossDefeated) {
      ordered.push('strip_boss_matt_intro');
    }
    if (appState.unlockedStrips.has('strip_boss_matt_twist') || appState.meta.bossDefeated) {
      ordered.push('strip_boss_matt_twist');
    }
    const epilogueArch = view.campaign.epilogue ? view.campaign.epilogue.id : 'architect';

    for (const id of ordered) {
      const metaStrip = COMIC_STRIPS[id];
      const dictStrip = appState.dict.strips && appState.dict.strips[id];
      if (!metaStrip || !dictStrip) continue;

      // Unlock strips up to current stage or already unlocked in storage
      const unlocked = appState.unlockedStrips.has(id)
        || (metaStrip.trigger === 'stage_start' && view.campaign.stageNum >= metaStrip.stageNum)
        || (metaStrip.trigger === 'campaign_won' && (view.status === 'won' || appState.meta.campaignRunCount > 0))
        || (metaStrip.trigger === 'boss_start' && Boolean(appState.meta.bossDefeated))
        || (metaStrip.trigger === 'boss_won' && Boolean(appState.meta.bossDefeated));

      const row = document.createElement('div');
      row.className = 'comic-row-item' + (unlocked ? '' : ' locked');

      const thumb = document.createElement('div');
      thumb.className = 'comic-row-thumb';
      const thumbImg = document.createElement('img');
      thumbImg.src = `assets/cutscenes/${id}-p1.webp`;
      thumbImg.alt = dictStrip.title;
      thumbImg.decoding = 'async';
      thumbImg.onerror = () => { thumbImg.remove(); };
      thumb.appendChild(thumbImg);

      const info = document.createElement('div');
      info.className = 'comic-row-meta';
      const subMeta = (id === 'strip_boss_matt_intro' || id === 'strip_boss_matt_twist')
        ? dictStrip.day
        : t('comicsRowMetaStage', { day: dictStrip.day, n: metaStrip.stageNum });
      info.innerHTML = `<strong>${escapeHtml(dictStrip.title)}</strong><span>${escapeHtml(subMeta)}</span>`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ga-button tab-btn comic-watch-btn';
      if (unlocked) {
        btn.dataset.primary = '';
        btn.textContent = t('comicsWatch');
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          setModal(null);
          openComicStrip(id, { archetypeId: epilogueArch, isRewatch: appState.seenStrips.has(id), fromGallery: true });
        });
      } else {
        btn.disabled = true;
        btn.textContent = t('comicsLocked', { n: metaStrip.stageNum });
      }

      row.append(thumb, info, btn);
      ui.comicsList.appendChild(row);
    }
  }

  function getEquippedBadgeLabel(badge = appState.meta.equippedBadge) {
    if (!badge || !badge.id || !coord.hasTrophy(badge.id)) return '';
    if (badge.kind === 'sticker') {
      const entry = TEAM_STICKERS.find(([id]) => id === badge.id);
      if (entry) return t(entry[2]);
    }
    return t(`trophy_${badge.id}_title`);
  }

  function getTrophyProgress(trophyId, done) {
    const S = kernel.S;
    const liveCleared = S && isMainCampaignState(S) ? Math.max(0, Number(S.stagesCleared) || 0) : 0;
    const clearedStages = Math.min(10, Math.max(appState.clearedStages.size, liveCleared, appState.meta.campaignRunCount > 0 ? 10 : 0));
    const liveRunDays = S && S.run && S.run.active && Array.isArray(S.run.completedNodes) ? S.run.completedNodes.length : 0;
    const bestDays = Math.max(appState.runRecord.bestDays || 0, liveRunDays);
    const liveClean = S && S.trail ? (Number(S.trail.maxCleanBoundaryStreak) || 0) : 0;
    const bestClean = Math.max(appState.meta.bestCleanBoundaryStreak || 0, liveClean);
    const liveRunHacks = S && S.run && S.run.active && S.trail ? (Number(S.trail.denisHacksUsed) || 0) : 0;
    const bestRunHacks = Math.max(appState.meta.bestRunDenisHacks || 0, liveRunHacks);
    const dailyLiveWins = typeof appState.dailyHistory.liveWins === 'number'
      ? appState.dailyHistory.liveWins
      : (appState.dailyHistory.wins || 0);
    const dailyBest = Math.max(dailyLiveWins, appState.dailyHistory.streak || 0);
    const bossUnlocked = Boolean(appState.meta.bossUnlocked || appState.meta.campaignRunCount > 0 || appState.meta.bossDefeated);

    let current;
    let target;
    switch (trophyId) {
      case 'zen_master':
        target = 10;
        current = done ? 10 : clearedStages;
        break;
      case 'run_winner':
        target = 5;
        current = done ? 5 : Math.min(5, bestDays);
        break;
      case 'boss_ko':
        if (done) {
          current = 1;
          target = 1;
        } else if (bossUnlocked) {
          current = 0;
          target = 1;
        } else {
          current = clearedStages;
          target = 10;
        }
        break;
      case 'daily_streak_3':
        target = 3;
        current = done ? 3 : Math.min(3, dailyBest);
        break;
      case 'clean_boundary':
        target = 3;
        current = done ? 3 : Math.min(3, bestClean);
        break;
      case 'king_duct_tape':
        target = 2;
        current = done ? 2 : Math.min(2, bestRunHacks);
        break;
      case 'overtime_8':
        target = 8;
        current = done ? 8 : Math.min(8, bestDays);
        break;
      default:
        target = 1;
        current = done ? 1 : 0;
        break;
    }
    const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
    return { current, target, pct };
  }

  function getSavedBossCertificateJson() {
    if (appState.meta.bossCertificateJson) return appState.meta.bossCertificateJson;
    if (!coord.hasTrophy('boss_ko') && !appState.meta.bossDefeated) return '';
    return JSON.stringify({
      verdict: 'PROMOTED_TO_PROD',
      title: t('boss_cert_title'),
      opponent: t('boss_cert_opponent'),
      rank: coord.hasTrophy('s_rank') ? 'S' : 'A',
      vibecode_traps_dodged: !coord.hasTrophy('survived_vibecode'),
      red_team_hardcore: coord.hasTrophy('no_badges_clear'),
    }, null, 2);
  }

  function toggleEquipBadge(kind, id) {
    if (!id || !coord.hasTrophy(id)) return;
    const cur = appState.meta.equippedBadge;
    const isSame = Boolean(cur && cur.kind === kind && cur.id === id);
    coord.saveMeta({ equippedBadge: isSame ? null : { kind, id } });
    renderTrophiesModal();
    if (appState.activeModal === 'modes' && kernel.S) {
      coord.renderModesModal(getViewModel(kernel.S, appState.currentLocale));
    }
  }

  function renderStickerBook() {
    const book = document.createElement('section');
    book.className = 'sticker-book is-visible';
    const n = TEAM_STICKERS.filter(([id]) => coord.hasTrophy(id)).length;
    const title = t('teamStickers', { n });
    book.setAttribute('aria-label', title);
    const equipped = appState.meta.equippedBadge;
    const items = TEAM_STICKERS.map(([id, face, key]) => {
      const earned = coord.hasTrophy(id);
      const isEquipped = Boolean(earned && equipped && equipped.kind === 'sticker' && equipped.id === id);
      const caption = t(earned ? 'teamStickerEarned' : 'teamStickerLocked', { name: t(`trophy_${id}_title`) });
      const equipBtnHtml = earned
        ? `<button type="button" class="ga-button tab-btn sticker-equip-btn${isEquipped ? ' is-equipped' : ''}" data-equip-kind="sticker" data-equip-id="${escapeHtml(id)}" aria-pressed="${isEquipped ? 'true' : 'false'}">${escapeHtml(t(isEquipped ? 'trophyEquippedBtn' : 'trophyEquipStickerBtn'))}</button>`
        : '';
      return `<figure class="team-sticker${earned ? ' earned' : ''}${isEquipped ? ' is-equipped' : ''}">
        <div><img src="assets/characters/${face}.webp" alt="" loading="eager" decoding="async">
        <b aria-hidden="true">${earned ? '★' : '?'}</b></div>
        <strong>${escapeHtml(t(key))}</strong><figcaption>${escapeHtml(caption)}</figcaption>${equipBtnHtml}</figure>`;
    });
    book.innerHTML = `<div class="sticker-book-head"><span class="sticker-book-title">${escapeHtml(title)}</span></div><div class="sticker-row">${items.join('')}</div>`;
    book.querySelectorAll('.sticker-equip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        toggleEquipBadge('sticker', btn.dataset.equipId);
      });
    });
    return book;
  }

  function renderTrophiesModal() {
    if (!ui.trophiesGrid) return;
    const unlockedCount = TROPHIES.filter((tr) => coord.hasTrophy(tr.id)).length;
    if (ui.menuTrophiesBtn) {
      ui.menuTrophiesBtn.textContent = t('menuTrophiesBtn', { done: unlockedCount, total: TROPHIES.length });
    }

    const equipped = appState.meta.equippedBadge;
    const equippedLabel = getEquippedBadgeLabel(equipped);
    const bossCertJson = getSavedBossCertificateJson();
    const showBossCert = Boolean(appState.trophyBossCertOpen && bossCertJson && coord.hasTrophy('boss_ko'));

    // Rewards bar: Golden Bot skin + Equipped badge + 7-Day Daily Archive + optional reopened Boss Certificate
    if (ui.trophiesRewardsBar) {
      const hasGolden = coord.hasTrophy('survived_vibecode');
      const goldenText = hasGolden
        ? t(appState.meta.goldenBot ? 'trophyRewardGoldenOn' : 'trophyRewardGoldenOff')
        : t('trophyRewardGoldenLocked');
      const equippedSummaryHtml = equippedLabel
        ? `<span class="equipped-badge-pill is-active">✨ ${escapeHtml(t('trophyEquippedSummary', { name: equippedLabel }))}</span>`
          + `<button type="button" class="ga-button tab-btn equipped-clear-btn" id="clear-equipped-badge">${escapeHtml(t('trophyUnequipBtn'))}</button>`
        : `<span class="equipped-badge-pill">${escapeHtml(t('trophyEquippedEmpty'))}</span>`;
      const certPanelHtml = showBossCert
        ? `<div class="boss-cert-box trophy-cert-panel" id="trophy-boss-cert-panel">`
          + `<div class="trophy-cert-head">`
          + `<strong>${escapeHtml(t('boss_cert_box_head'))}</strong>`
          + `<button type="button" class="ga-button tab-btn" id="trophy-cert-close-btn">${escapeHtml(t('closeBtn'))}</button>`
          + `</div>`
          + `<pre class="boss-cert-pre" id="trophy-boss-cert-pre">${escapeHtml(bossCertJson)}</pre>`
          + `<button type="button" class="ga-button" id="trophy-cert-copy-btn">${escapeHtml(t('bossCertCopyBtn'))}</button>`
          + `</div>`
        : '';

      ui.trophiesRewardsBar.innerHTML =
        `<div class="reward-row">`
        + `<button type="button" class="ga-button tab-btn${hasGolden && appState.meta.goldenBot ? ' is-golden-active' : ''}" id="toggle-golden-bot" ${hasGolden ? '' : 'disabled'}>`
        + `${escapeHtml(goldenText)}`
        + `</button>`
        + `<div class="equipped-badge-bar">${equippedSummaryHtml}</div>`
        + `</div>`
        + `<div class="archive-row is-unlocked">`
        + `<img class="archive-row-art" src="assets/run-map/archive_trophy.webp" alt="" width="84" height="28" loading="lazy" decoding="async">`
        + `<span class="archive-status">${escapeHtml(t('trophyRewardArchiveUnlocked'))}</span>`
        + `<button type="button" class="ga-button tab-btn" id="trophies-open-archive-btn">${escapeHtml(t('openDailyArchiveBtn'))}</button>`
        + `</div>`
        + certPanelHtml;

      const gBtn = ui.trophiesRewardsBar.querySelector('#toggle-golden-bot');
      if (gBtn && hasGolden) {
        gBtn.addEventListener('click', () => {
          soundEngine.playClick();
          coord.saveMeta({ goldenBot: !appState.meta.goldenBot });
          renderTrophiesModal();
          coord.syncDOM();
        });
      }
      const clearEqBtn = ui.trophiesRewardsBar.querySelector('#clear-equipped-badge');
      if (clearEqBtn) {
        clearEqBtn.addEventListener('click', () => {
          soundEngine.playClick();
          coord.saveMeta({ equippedBadge: null });
          renderTrophiesModal();
        });
      }
      const openArchBtn = ui.trophiesRewardsBar.querySelector('#trophies-open-archive-btn');
      if (openArchBtn) {
        openArchBtn.addEventListener('click', () => {
          soundEngine.playClick();
          coord.openDailyArchiveInModes();
        });
      }
      const closeCertBtn = ui.trophiesRewardsBar.querySelector('#trophy-cert-close-btn');
      if (closeCertBtn) {
        closeCertBtn.addEventListener('click', () => {
          soundEngine.playClick();
          appState.trophyBossCertOpen = false;
          renderTrophiesModal();
        });
      }
      const copyCertBtn = ui.trophiesRewardsBar.querySelector('#trophy-cert-copy-btn');
      if (copyCertBtn) {
        copyCertBtn.addEventListener('click', async () => {
          soundEngine.playClick();
          const ok = await copyToClipboard(bossCertJson);
          if (ok) {
            copyCertBtn.textContent = t('bossCertCopied');
          } else {
            const pre = ui.trophiesRewardsBar.querySelector('#trophy-boss-cert-pre');
            if (pre) selectElementText(pre);
            copyCertBtn.textContent = t('copyFailedBtn');
          }
          setTimeout(() => { copyCertBtn.textContent = t('bossCertCopyBtn'); }, 2200);
        });
      }
    }

    const book = renderStickerBook();
    ui.trophiesGrid.replaceChildren(book);
    for (const tr of TROPHIES) {
      const done = coord.hasTrophy(tr.id);
      const prog = getTrophyProgress(tr.id, done);
      const isEquipped = Boolean(done && equipped && equipped.kind === 'trophy' && equipped.id === tr.id);
      const card = document.createElement('article');
      card.className = `trophy-card${done ? ' is-unlocked' : ' is-locked'}${isEquipped ? ' is-equipped' : ''}`;
      card.dataset.trophyId = tr.id;
      const artSrc = `assets/trophies/${tr.id}.webp`;
      const progressText = `${prog.current}/${prog.target}`;
      card.innerHTML =
        `<div class="trophy-head">`
        + `<div class="trophy-art-frame${done ? ' is-unlocked' : ' is-locked'}">`
        + `<img class="trophy-art" src="${escapeHtml(artSrc)}" alt="" loading="eager" decoding="async" width="56" height="56">`
        + `</div>`
        + `<div class="trophy-title-wrap">`
        + `<strong>${escapeHtml(t(`trophy_${tr.id}_title`))}</strong>`
        + `<span class="trophy-status-tag" data-progress="${escapeHtml(progressText)}">${done ? '✓ ' : ''}${escapeHtml(progressText)}</span>`
        + `</div>`
        + `</div>`
        + `<div class="trophy-progress-bar" aria-hidden="true"><span class="trophy-progress-fill" style="width:${prog.pct}%"></span></div>`
        + `<p class="trophy-desc">${escapeHtml(t(`trophy_${tr.id}_desc`))}</p>`
        + `<div class="trophy-reward">${done ? '✓ ' : ''}${escapeHtml(t(`trophy_${tr.id}_reward`))}</div>`;

      if (done) {
        const actions = document.createElement('div');
        actions.className = 'trophy-card-actions';

        const eqBtn = document.createElement('button');
        eqBtn.type = 'button';
        eqBtn.className = `ga-button tab-btn trophy-equip-btn${isEquipped ? ' is-equipped' : ''}`;
        eqBtn.dataset.equipKind = 'trophy';
        eqBtn.dataset.equipId = tr.id;
        eqBtn.setAttribute('aria-pressed', String(isEquipped));
        eqBtn.textContent = t(isEquipped ? 'trophyEquippedBtn' : 'trophyEquipTitleBtn');
        eqBtn.addEventListener('click', () => {
          soundEngine.playClick();
          toggleEquipBadge('trophy', tr.id);
        });
        actions.appendChild(eqBtn);

        if (tr.id === 'boss_ko') {
          const certBtn = document.createElement('button');
          certBtn.type = 'button';
          certBtn.id = 'trophy-open-boss-cert';
          certBtn.className = 'ga-button tab-btn trophy-cert-btn';
          certBtn.dataset.trophyAction = 'open-cert';
          certBtn.textContent = t(showBossCert ? 'trophyHideCertBtn' : 'trophyViewCertBtn');
          certBtn.addEventListener('click', () => {
            soundEngine.playClick();
            appState.trophyBossCertOpen = !appState.trophyBossCertOpen;
            renderTrophiesModal();
            if (appState.trophyBossCertOpen && ui.trophiesRewardsBar) {
              ui.trophiesRewardsBar.scrollTop = ui.trophiesRewardsBar.scrollHeight;
            }
          });
          actions.appendChild(certBtn);
        }

        card.appendChild(actions);
      }

      ui.trophiesGrid.appendChild(card);
    }
  }

  function buildCopySkillButton({ cmd, promptExample, getPayload, copiesExample = true, fallbackElFn, copyCmdLabel, copyExampleLabel }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ga-button codex-copy-btn';
    const useExample = Boolean(copiesExample);
    const formatLabel = (exampleLbl, cmdLbl) => (useExample ? exampleLbl : `${cmdLbl}: ${cmd}`);
    btn.textContent = formatLabel(copyExampleLabel || t('copyExampleBtn'), copyCmdLabel || t('copyCmdBtn'));
    btn.addEventListener('click', async () => {
      soundEngine.playClick();
      const payload = typeof getPayload === 'function'
        ? getPayload()
        : (useExample ? promptExample : cmd);
      const ok = await copyToClipboard(payload);
      if (ok) {
        btn.textContent = t('copiedCmdBtn');
      } else {
        if (typeof fallbackElFn === 'function') selectElementText(fallbackElFn());
        btn.textContent = t('copyFailedBtn');
      }
      setTimeout(() => {
        btn.textContent = formatLabel(copyExampleLabel || t('copyExampleBtn'), copyCmdLabel || t('copyCmdBtn'));
      }, 2200);
    });
    return btn;
  }

  function appendPromptCopy(container, source, template) {
    container.append(buildCopySkillButton({
      promptExample: source.textContent,
      copyExampleLabel: t(template ? 'lessonCopyTemplate' : 'copyExampleBtn'),
      fallbackElFn: () => source,
    }));
  }

  function cardLesson(id) {
    // The bonus example only follows a direct visit from the unlocked comic.
    if (id === 'grill' && appState.bookPage === 'card/grill' && appState.bookHistory.at(-1)?.page === 'lesson/coupon') return 'coupon';
    return lessonForCard(id);
  }

  function renderCodexModal() {
    const isStandaloneCodex = appState.standaloneCodex;
    const codexPolicy = isStandaloneCodex
      ? MODE_POLICIES.ship_week_v3
      : (kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v3);
    const codex = getCodex(appState.currentLocale, codexPolicy);
    const showAll = ui.codexShowAll.checked;
    ui.codexSearch.placeholder = t('codexSearch');
    const search = ui.codexSearch.value.trim().toLowerCase();
    if (ui.codexDoneBtn) {
      ui.codexDoneBtn.textContent = isStandaloneCodex ? codex.labels.startShipWeekBtn : codex.labels.doneBtn;
    }
    if (ui.codexFormatToggle) {
      for (const btn of ui.codexFormatToggle.querySelectorAll('[data-prompt-format]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.promptFormat === appState.codexPromptFormat));
      }
    }
    if (ui.codexSymptomChips) {
      const chips = getCodexSymptomChips(appState.currentLocale);
      ui.codexSymptomChips.innerHTML = chips.map((chip) => {
        const pressed = search === chip.query.toLowerCase();
        return `<button type="button" class="codex-symptom-chip" data-symptom-query="${escapeHtml(chip.query)}" aria-pressed="${pressed}">${escapeHtml(chip.label)}</button>`;
      }).join('');
    }
    if (ui.codexModeFootnote) {
      const showFootnote = isStandaloneCodex || codexPolicy.focusedTable;
      ui.codexModeFootnote.hidden = !showFootnote;
      if (showFootnote) ui.codexModeFootnote.textContent = codex.labels.sideModeFootnote;
    }
    if (ui.codexProgress) {
      ui.codexProgress.textContent = formatCodexProgress(appState.codexSeen, appState.currentLocale);
    }

    renderBookPages(codex, isStandaloneCodex, codexPolicy);
    const single = appState.bookPage.startsWith('card/');
    if (ui.codexGrid.hidden) {
      ui.codexGrid.replaceChildren();
      return;
    }
    const tabs = [
      { id: 'all', label: codex.labels.tabAll },
      ...codex.categories,
    ];
    const existingBtns = [...ui.codexTabs.querySelectorAll('.codex-tab-btn')];
    const needsTabBuild = existingBtns.length !== tabs.length
      || tabs.some((tab, idx) => existingBtns[idx]?.dataset?.codexCat !== tab.id);

    const activateCodexTab = (tabId, { focus = false } = {}) => {
      appState.codexActiveCategory = tabId;
      ui.codexScroll.scrollTop = 0;
      renderCodexModal();
      if (focus) {
        const targetBtn = ui.codexTabs.querySelector(`.codex-tab-btn[data-codex-cat="${CSS.escape(tabId)}"]`);
        if (targetBtn) targetBtn.focus({ preventScroll: true });
      }
    };

    if (needsTabBuild) {
      ui.codexTabs.innerHTML = '';
      for (const tab of tabs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ga-button codex-tab-btn';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-controls', 'codex-grid');
        btn.dataset.codexCat = tab.id;
        btn.id = `codex-tab-${tab.id}`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          activateCodexTab(tab.id, { focus: true });
        });
        btn.addEventListener('keydown', (ev) => {
          if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) return;
          if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
          const allBtns = [...ui.codexTabs.querySelectorAll('.codex-tab-btn')];
          const curIdx = allBtns.indexOf(btn);
          if (curIdx < 0) return;
          let nextIdx = -1;
          if (ev.key === 'ArrowRight') nextIdx = (curIdx + 1) % allBtns.length;
          else if (ev.key === 'ArrowLeft') nextIdx = (curIdx - 1 + allBtns.length) % allBtns.length;
          else if (ev.key === 'Home') nextIdx = 0;
          else if (ev.key === 'End') nextIdx = allBtns.length - 1;
          if (nextIdx >= 0) {
            ev.preventDefault();
            const nextTab = allBtns[nextIdx];
            if (nextTab && nextTab.dataset.codexCat) {
              soundEngine.playClick();
              activateCodexTab(nextTab.dataset.codexCat, { focus: true });
            }
          }
        });
        ui.codexTabs.appendChild(btn);
      }
    }

    const tabBtns = [...ui.codexTabs.querySelectorAll('.codex-tab-btn')];
    tabs.forEach((tab, idx) => {
      const btn = tabBtns[idx];
      if (!btn) return;
      const selected = appState.codexActiveCategory === tab.id;
      if (selected) ui.codexGrid.setAttribute('aria-labelledby', btn.id);
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
      if (selected) btn.dataset.primary = '';
      else delete btn.dataset.primary;
      if (btn.textContent !== tab.label) btn.textContent = tab.label;
    });

    const matches = searchCodexCards(codex.cards, ui.codexSearch.value, {
      category: appState.codexActiveCategory,
    });
    const isCardSeenOrMastered = (id) => appState.codexSeen.has(id) || Boolean(appState.mastery?.skills?.[id]?.applied?.length);
    const list = single ? codex.cards.filter(item => item.id === appState.bookPage.slice(5))
      : matches.filter((item) => showAll || isCardSeenOrMastered(item.id));
    ui.codexCount.textContent = t('codexCount', { n: list.length });

    const expanded = new Set([...ui.codexGrid.querySelectorAll('details[open]')]
      .map((el) => el.closest('.codex-card').dataset.codexId));
    ui.codexGrid.innerHTML = '';
    if (!list.length) {
      const noMatch = matches.length === 0;
      const emptyMsg = noMatch ? t('codexTryAgain')
        : (appState.codexSeen.size === 0 ? codex.labels.emptyInitial : codex.labels.emptyCategory);
      ui.codexGrid.innerHTML = `<div class="codex-empty">
        <img src="assets/characters/${noMatch ? 'bot-strained' : 'bot-focus'}.webp" alt="" loading="lazy" decoding="async">
        <div><h3>${escapeHtml(t(noMatch ? 'codexNoMatch' : 'codexBrowse'))}</h3>
        <p>${escapeHtml(emptyMsg)}</p>
        <button class="ga-button" type="button" data-primary>${escapeHtml(noMatch ? t('codexReset') : codex.labels.showAll)}</button></div>
      </div>`;
      ui.codexGrid.querySelector('button').addEventListener('click', () => {
        soundEngine.playClick();
        ui.codexShowAll.checked = true;
        if (noMatch) ui.codexSearch.value = '';
        activateCodexTab('all', { focus: true });
      });
      return;
    }

    const activeShift = (ui.stage && ui.stage.dataset.shift === 'night') ? 'night' : 'day';
    for (const item of list) {
      const seen = appState.codexSeen.has(item.id) || Boolean(appState.mastery?.skills?.[item.id]?.applied?.length);
      const card = document.createElement('article');
      card.className = `codex-card${seen ? '' : ' is-unseen'}`;
      card.dataset.codexId = item.id;
      card.dataset.category = item.category;
      const mark = book.status(item.id, seen, appState.mastery);
      const badges = [
        `<span class="codex-badge ${seen ? 'seen' : ''}">${escapeHtml(mark.label)}</span>`,
      ];
      if (item.cascadeOnly) badges.push(`<span class="codex-badge cascade">${escapeHtml(codex.labels.cascadeBadge)}</span>`);
      else if (item.modelInvoked) badges.push(`<span class="codex-badge model">${escapeHtml(codex.labels.modelInvokedBadge)}</span>`);
      if (item.requiresSetup) badges.push(`<span class="codex-badge setup">${escapeHtml(codex.labels.setupBadge)}</span>`);

      const artSrc = getCodexCardArtPath(item.id, activeShift);
      const lesson = cardLesson(item.id);
      const { example: barePrompt, template } = book.prompts(lesson, item, appState.codexPromptFormat);
      const exampleTitle = lesson ? t('lessons.' + lesson + '.title') : item.flavor;
      const effectLabel = item.writesToShelf === false ? codex.labels.fieldResult : codex.labels.fieldShelf;
      card.innerHTML =
        `<div class="codex-card-head">`
        + (artSrc
          ? `<div class="codex-art-thumb"><img src="${escapeHtml(artSrc)}" alt="" loading="lazy" decoding="async" width="84" height="63"></div>`
          : '')
        + `<div class="codex-head-copy"><div class="codex-cmd">${escapeHtml(item.cmd)}</div><div class="codex-title">${escapeHtml(item.title)}</div><div class="codex-badges">${badges.join('')}</div></div>`
        + `</div>`
        + `<div class="codex-advice">`
        + (single ? `<p class="book-why">${escapeHtml(mark.why)}</p>` : '')
        + `<p class="codex-field"><strong>${escapeHtml(codex.labels.fieldSymptom)}</strong> ${escapeHtml(item.symptom)}</p>`
        + `<p class="codex-field"><strong>${escapeHtml(effectLabel)}</strong> ${escapeHtml(item.shelfEffect)}</p>`
        + `<p class="codex-field"><strong>${escapeHtml(codex.labels.fieldAvoid)}</strong> ${escapeHtml(item.avoidWhen)}</p>`
        + `</div>`
        + `<details class="codex-example"${expanded.has(item.id) ? ' open' : ''}>`
        + `<summary class="codex-field codex-prompt-label"><strong>${escapeHtml(codex.labels.fieldPrompt)}</strong></summary>`
        + (exampleTitle ? `<p class="codex-flavor">${escapeHtml(exampleTitle)}</p>` : '')
        + `<pre class="codex-prompt">${escapeHtml(barePrompt)}</pre></details>`;

      const copyBtn = buildCopySkillButton({
        cmd: item.cmd,
        promptExample: barePrompt,
        copiesExample: item.copiesExample,
        fallbackElFn: () => card.querySelector('.codex-prompt') || card.querySelector('.codex-cmd'),
        copyCmdLabel: codex.labels.copyCmdBtn,
        copyExampleLabel: codex.labels.copyExampleBtn,
      });
      const examples = card.querySelector('.codex-example');
      examples.appendChild(copyBtn);
      if (template) {
        examples.insertAdjacentHTML('beforeend', `<p class="codex-flavor"><b>${escapeHtml(t('lessonTemplate'))}</b></p>
          <pre class="codex-prompt codex-template">${escapeHtml(template)}</pre>`);
        appendPromptCopy(examples, examples.querySelector('.codex-template'), true);
      }
      if (!single) {
        const group = Object.keys(groups).find(key => groups[key].includes(item.id));
        if (lesson || group) {
          card.insertAdjacentHTML('beforeend', `<div class="book-actions">
            ${lesson ? book.lessonLink(lesson, item.cmd) : ''}
            ${group ? book.link(group, t('bookCompare')) : ''}</div>`);
        }
        const command = card.querySelector('.codex-cmd');
        const open = document.createElement('button');
        open.type = 'button';
        open.dataset.book = 'card/' + item.id;
        open.className = 'book-command';
        open.textContent = item.cmd;
        open.setAttribute('aria-label', t('bookOpen', { cmd: item.cmd }));
        command.replaceChildren(open);
      }
      ui.codexGrid.appendChild(card);
    }
  }

  function renderTomorrowPlanInto(container, plan) {
    if (!plan) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    const wasSecondOpen = Boolean(container.querySelector('.tp-second-step-details')?.open);
    const wasBoundaryOpen = Boolean(container.querySelector('.boundary-cheat')?.open);
    const wasAgentsOpen = Boolean(container.querySelector('.tp-agents-details')?.open);
    container.hidden = false;
    container.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'tp-head';
    const hCopy = document.createElement('div');
    hCopy.className = 'tp-head-copy';
    hCopy.innerHTML = `<h3>${escapeHtml(t('tomorrowPlanTitle'))}</h3><p class="tp-summary">${escapeHtml(plan.summary)}</p>`;
    head.append(hCopy);
    container.appendChild(head);

    // Optional 1-line local task input: substitutes into displayed & copied prompts without sending data anywhere
    const taskField = document.createElement('div');
    taskField.className = 'tp-task-field';
    const taskLabel = document.createElement('label');
    taskLabel.className = 'tp-task-label';
    taskLabel.setAttribute('for', 'tp-task-input');
    taskLabel.textContent = t('tpTaskLabel');
    const taskInput = document.createElement('input');
    taskInput.id = 'tp-task-input';
    taskInput.className = 'tp-task-input';
    taskInput.type = 'text';
    taskInput.autocomplete = 'off';
    taskInput.spellcheck = false;
    taskInput.maxLength = 120;
    taskInput.placeholder = t('tpTaskInputPlaceholder');
    taskInput.value = appState.tomorrowTaskDraft;
    const taskHint = document.createElement('small');
    taskHint.className = 'tp-task-hint';
    taskHint.textContent = t('tpTaskHint');

    // Clickable realistic dev task presets (localized EN/ZH/RU)
    const presetsWrap = document.createElement('div');
    presetsWrap.className = 'tp-task-presets';
    presetsWrap.setAttribute('role', 'group');
    presetsWrap.setAttribute('aria-label', t('tpPresetsAria'));
    const presets = getTomorrowTaskPresets(appState.currentLocale);
    const presetButtons = [];
    const syncPresetStates = () => {
      const cur = appState.tomorrowTaskDraft.trim();
      for (const btn of presetButtons) {
        btn.setAttribute('aria-pressed', String(cur === btn.dataset.presetValue));
      }
    };
    const promptNodes = [];
    const syncPromptPreviews = () => {
      for (const node of promptNodes) {
        node.el.textContent = formatPromptWithTask(node.basePrompt, appState.tomorrowTaskDraft, appState.currentLocale);
      }
    };
    presets.forEach((presetText, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'tp-preset-chip';
      chip.dataset.presetIdx = String(idx);
      chip.dataset.presetValue = presetText;
      chip.textContent = presetText;
      chip.addEventListener('click', () => {
        soundEngine.playClick();
        const isSame = appState.tomorrowTaskDraft.trim() === presetText;
        appState.tomorrowTaskDraft = isSame ? '' : presetText;
        taskInput.value = appState.tomorrowTaskDraft;
        syncPresetStates();
        syncPromptPreviews();
      });
      presetButtons.push(chip);
      presetsWrap.appendChild(chip);
    });
    syncPresetStates();

    taskField.append(taskLabel, taskInput, presetsWrap, taskHint);
    container.appendChild(taskField);

    const buildRecCardEl = (rec) => {
      const rc = document.createElement('div');
      rc.className = 'tp-rec-card';
      const basePrompt = rec.transferPrompt || rec.promptExample;
      const initialPrompt = formatPromptWithTask(basePrompt, appState.tomorrowTaskDraft, appState.currentLocale);
      const art = getCodexCardArtPath(rec.id);
      rc.innerHTML =
        `<div class="tp-rec-cmd">${art ? `<img src="${escapeHtml(art)}" alt="">` : ''}${escapeHtml(rec.cmd)} — ${escapeHtml(rec.title)}</div>`
        + `<p class="tp-rec-reason">${escapeHtml(rec.reason)}</p>`
        + `<p class="codex-field codex-prompt-label"><strong>${escapeHtml(t('codexFieldPrompt'))}</strong></p>`
        + `<pre class="codex-prompt">${escapeHtml(initialPrompt)}</pre>`;
      const preEl = rc.querySelector('.codex-prompt');
      if (preEl) promptNodes.push({ el: preEl, basePrompt });
      const cBtn = buildCopySkillButton({
        cmd: rec.cmd,
        promptExample: initialPrompt,
        getPayload: () => formatPromptWithTask(basePrompt, appState.tomorrowTaskDraft, appState.currentLocale),
        copiesExample: true,
        fallbackElFn: () => rc.querySelector('.codex-prompt') || rc.querySelector('.tp-rec-cmd'),
      });
      rc.appendChild(cBtn);
      return rc;
    };

    const recs = Array.isArray(plan.recommendations) ? plan.recommendations : [];
    const primaryRec = recs[0] || null;
    const secondaryRec = recs[1] || null;

    // 1. Exactly ONE open primary prompt card
    const recsWrap = document.createElement('div');
    recsWrap.className = 'tp-recs';
    if (primaryRec) {
      recsWrap.appendChild(buildRecCardEl(primaryRec));
    }
    container.appendChild(recsWrap);

    // One-click "Copy all" bundle button (plan + both prompts + install cmd + AGENTS.md)
    const copyAllBtn = document.createElement('button');
    copyAllBtn.type = 'button';
    copyAllBtn.id = 'tp-copy-all-btn';
    copyAllBtn.className = 'ga-button codex-copy-btn tp-copy-all-btn';
    copyAllBtn.textContent = t('tpCopyAllBtn');
    copyAllBtn.addEventListener('click', async () => {
      soundEngine.playClick();
      const bundle = buildTomorrowPlanBundle(plan, kernel.S, appState.tomorrowTaskDraft, appState.currentLocale);
      const ok = await copyToClipboard(bundle);
      copyAllBtn.textContent = ok ? t('tpCopyAllDone') : t('copyFailedBtn');
      setTimeout(() => { copyAllBtn.textContent = t('tpCopyAllBtn'); }, 2400);
    });
    container.appendChild(copyAllBtn);

    taskInput.addEventListener('input', () => {
      appState.tomorrowTaskDraft = taskInput.value;
      syncPresetStates();
      syncPromptPreviews();
    });

    // 2. Compact 2-minute install block for mattpocock/skills with copyable CLI command
    const installBox = document.createElement('div');
    installBox.className = 'tp-install-box';
    installBox.innerHTML =
      `<div class="tp-install-head"><strong>${escapeHtml(t('tpInstallTitle'))}</strong>`
      + `<a class="tp-install-link" href="https://github.com/mattpocock/skills" target="_blank" rel="noopener noreferrer">${escapeHtml(t('tpInstallLinkLabel'))}</a></div>`
      + `<p class="tp-install-body">${escapeHtml(t('tpInstallBody'))}</p>`
      + `<div class="tp-install-cmd-row">`
      + `<code class="tp-install-cmd">${escapeHtml(INSTALL_SKILLS_CMD)}</code>`
      + `<button type="button" class="ga-button codex-copy-btn tp-install-copy-btn">${escapeHtml(t('tpInstallCopyBtn'))}</button>`
      + `</div>`;
    const installCopyBtn = installBox.querySelector('.tp-install-copy-btn');
    const installCmdEl = installBox.querySelector('.tp-install-cmd');
    if (installCopyBtn) {
      installCopyBtn.addEventListener('click', async () => {
        soundEngine.playClick();
        const ok = await copyToClipboard(INSTALL_SKILLS_CMD);
        if (ok) {
          installCopyBtn.textContent = t('copiedCmdBtn');
        } else {
          selectElementText(installCmdEl);
          installCopyBtn.textContent = t('copyFailedBtn');
        }
        setTimeout(() => { installCopyBtn.textContent = t('tpInstallCopyBtn'); }, 2200);
      });
    }
    container.appendChild(installBox);

    // 3a. Collapsible <details #1>: Second step for later (same live task substitution & copy)
    if (secondaryRec) {
      const secondDet = document.createElement('details');
      secondDet.className = 'tp-second-step-details';
      if (wasSecondOpen) secondDet.open = true;
      const secondSum = document.createElement('summary');
      secondSum.textContent = t('tpSecondStepSummary', { cmd: secondaryRec.cmd, title: secondaryRec.title });
      secondDet.append(secondSum, buildRecCardEl(secondaryRec));
      container.appendChild(secondDet);
    }

    // 3b. Collapsible <details #2>: AGENTS.md template (clean of ~100k game threshold)
    const agentsDet = document.createElement('details');
    agentsDet.className = 'tp-agents-details';
    if (wasAgentsOpen) agentsDet.open = true;
    const agentsSummary = document.createElement('summary');
    agentsSummary.textContent = t('tpAgentsSummary');
    const agentsPre = document.createElement('pre');
    agentsPre.className = 'codex-prompt tp-agents-pre';
    agentsPre.textContent = buildAgentsMdSnippet(plan, kernel.S, appState.currentLocale);
    const agentsBtn = document.createElement('button');
    agentsBtn.type = 'button';
    agentsBtn.className = 'ga-button codex-copy-btn tp-agents-btn';
    agentsBtn.textContent = t('copyAgentsMdBtn');
    agentsBtn.addEventListener('click', async () => {
      soundEngine.playClick();
      const md = buildAgentsMdSnippet(plan, kernel.S, appState.currentLocale);
      const ok = await copyToClipboard(md);
      agentsBtn.textContent = ok ? t('copyAgentsMdDone') : t('copyFailedBtn');
      setTimeout(() => { agentsBtn.textContent = t('copyAgentsMdBtn'); }, 2400);
    });
    agentsDet.append(agentsSummary, agentsPre, agentsBtn);
    container.appendChild(agentsDet);

    // 3c. Collapsible <details #3>: 5-transition Phase Boundary tree
    const det = document.createElement('details');
    det.className = 'boundary-cheat';
    if (wasBoundaryOpen) det.open = true;
    const activeTreePolicy = kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v3;
    const treeSteps = (plan.boundaryTree && plan.boundaryTree.length) ? plan.boundaryTree : getPhaseBoundaryTree(appState.currentLocale, activeTreePolicy);
    det.innerHTML =
      `<summary>${escapeHtml(t('boundaryTreeSummary'))}</summary>`
      + `<ol class="boundary-tree-list">`
      + treeSteps.map((st) => `<li><img src="${getCodexCardArtPath(st.id)}" alt="">`
        + `<div><b>${escapeHtml(st.cmd)}</b> (${escapeHtml(st.title)})<br>${escapeHtml(st.whenYes)}</div></li>`).join('')
      + `</ol>`;
    container.appendChild(det);

    // 4. Compact Skill Codex link in the Tomorrow's Plan footer
    const tpFooter = document.createElement('div');
    tpFooter.className = 'tp-footer-links';
    const codexLink = document.createElement('button');
    codexLink.type = 'button';
    codexLink.id = 'tp-codex-btn';
    codexLink.className = 'tp-codex-link';
    codexLink.textContent = t('openCodexCta');
    codexLink.addEventListener('click', () => {
      soundEngine.playClick();
      setModal('codex');
    });
    tpFooter.appendChild(codexLink);
    container.appendChild(tpFooter);
  }

  const BOSS_MOVE_ICON_MAP = {
    boss_clear: 'assets/boundaries/clear-night.webp',
    boss_wait_what: 'assets/cards/wait-what.webp',
    boss_grill: 'assets/cards/grill.webp',
    boss_subagent: 'assets/boundaries/subagent-night.webp',
    boss_wizard: 'assets/cards/wizard.webp',
    boss_guard: 'assets/trophies/clean_boundary.webp',
    boss_vibecode: 'assets/cards/denis-hack.webp',
    boss_vibecode_disguised: 'assets/cards/implement.webp',
    boss_super: 'assets/cards/implement-spec.webp',
    boss_super_charger: 'assets/cards/retro.webp',
    boss_ex: 'assets/cards/retro/spec_fanout.webp',
  };

  function stripLeadingBossEmoji(label) {
    return String(label || '')
      .replace(/^(?:[\p{Extended_Pictographic}\u2600-\u27BF](?:\uFE0F|\u200D[\p{Extended_Pictographic}\u2600-\u27BF])*)+\s*/gu, '')
      .trim();
  }

  function getBossMoveIconSrc(mv) {
    if (!mv) return BOSS_MOVE_ICON_MAP.boss_super_charger;
    if (mv.disguised) return BOSS_MOVE_ICON_MAP.boss_vibecode_disguised;
    return BOSS_MOVE_ICON_MAP[mv.id] || BOSS_MOVE_ICON_MAP.boss_super_charger;
  }

  function renderBossArena(view) {
    const b = view.boss;
    if (!b || !b.active) {
      ui.bossArena.hidden = true;
      appState.lastBossPhase = 0;
      if (appState.bossPhaseBannerTimer) {
        clearTimeout(appState.bossPhaseBannerTimer);
        appState.bossPhaseBannerTimer = null;
      }
      if (ui.bossPhaseBanner) {
        ui.bossPhaseBanner.hidden = true;
        ui.bossPhaseBanner.classList.remove('is-reduced-static');
      }
      ui.bossArena.classList.remove('is-phase-transition');
      delete ui.bossArena.dataset.reducedAccent;
      return;
    }
    const curPhase = Number(b.phase || 1);
    ui.bossArena.hidden = false;
    ui.bossArena.dataset.bossPhase = String(curPhase);
    ui.bossArena.classList.toggle('is-emerald-grid', Boolean(b.emeraldGridFlash || curPhase >= 2));
    ui.bossArena.classList.toggle('is-hardcore', Boolean(b.hideSpoilerBadges));

    if (ui.bossBgImg) {
      const desiredBg = curPhase >= 2 ? 'assets/arena/boss-phase-2.webp' : 'assets/arena/boss-phase-1.webp';
      if (ui.bossBgImg.getAttribute('src') !== desiredBg) {
        ui.bossBgImg.setAttribute('src', desiredBg);
      }
    }

    ui.bossPlayerHpNum.textContent = `${b.playerHp}/${b.playerMaxHp}`;
    ui.bossPlayerHpFill.style.width = `${Math.max(0, Math.round((b.playerHp / b.playerMaxHp) * 100))}%`;
    ui.bossEnemyHpNum.textContent = `${b.bossHp}/${b.bossMaxHp}`;
    ui.bossEnemyHpFill.style.width = `${Math.max(0, Math.round((b.bossHp / b.bossMaxHp) * 100))}%`;

    const superPct = Math.min(100, Math.max(0, Math.round(Number(b.superCharge) || 0)));
    ui.bossSuperFill.style.width = `${superPct}%`;
    ui.bossSuperFill.classList.toggle('is-full', superPct >= 100);
    if (ui.bossSuperPct) {
      ui.bossSuperPct.textContent = `${superPct}%`;
    }
    if (b.combo >= 2) {
      ui.bossComboPill.hidden = false;
      ui.bossComboPill.textContent = t('boss_hud_combo', { n: b.combo, bonus: b.comboBonus ?? 0 });
    } else {
      ui.bossComboPill.hidden = true;
    }

    // Phase 1 -> Phase 2 transition beat (~1.5s hold; static readable fallback under prefers-reduced-motion)
    const enteredPhase2Now = appState.lastBossPhase === 1 && curPhase >= 2;
    appState.lastBossPhase = curPhase;
    if (enteredPhase2Now && ui.bossPhaseBanner) {
      if (!appState.fastMode) {
        const reducedBanner = Boolean(appState.reducedMotion.matches);
        ui.bossPhaseBanner.textContent = t('boss_phase2_banner');
        ui.bossPhaseBanner.hidden = false;
        ui.bossPhaseBanner.classList.toggle('is-reduced-static', reducedBanner);
        if (reducedBanner) {
          ui.bossArena.classList.remove('is-phase-transition');
        } else {
          coord.triggerOverlayAnim(ui.bossArena, 'is-phase-transition', 1500);
        }
        if (appState.bossPhaseBannerTimer) clearTimeout(appState.bossPhaseBannerTimer);
        appState.bossPhaseBannerTimer = setTimeout(() => {
          appState.bossPhaseBannerTimer = null;
          ui.bossArena.classList.remove('is-phase-transition');
          if (ui.bossPhaseBanner) {
            ui.bossPhaseBanner.hidden = true;
            ui.bossPhaseBanner.classList.remove('is-reduced-static');
          }
        }, 1500);
      } else {
        ui.bossArena.classList.remove('is-phase-transition');
        ui.bossPhaseBanner.hidden = true;
        ui.bossPhaseBanner.classList.remove('is-reduced-static');
      }
    } else if (curPhase < 2 && ui.bossPhaseBanner) {
      ui.bossPhaseBanner.hidden = true;
      ui.bossPhaseBanner.classList.remove('is-reduced-static');
    }

    ui.bossRoundPill.textContent = t('boss_hud_round', { n: b.round });
    ui.bossPhasePill.textContent = t(curPhase >= 2 ? 'boss_phase_2_pill' : 'boss_phase_1_pill');
    if (ui.bossPatternPill) {
      const activePattern = b.pattern || 'standard';
      const showPatternBadge = activePattern !== 'standard' || Number(b.rematchCount || 0) > 0;
      ui.bossPatternPill.hidden = !showPatternBadge;
      if (showPatternBadge) {
        ui.bossPatternPill.dataset.pattern = activePattern;
        ui.bossPatternPill.textContent = b.patternLabel || t(`boss_pattern_${activePattern}_badge`);
        ui.bossPatternPill.title = b.patternTip || t(`boss_pattern_${activePattern}_tip`);
      }
    }
    if (ui.bossMasteryRow) {
      const mItems = b.mastery && Array.isArray(b.mastery.items) ? b.mastery.items : [];
      ui.bossMasteryRow.hidden = mItems.length === 0;
      if (mItems.length > 0) {
        ui.bossMasteryRow.innerHTML = mItems.map((it) => (
          `<span class="boss-mastery-pill${it.done ? ' is-done' : ''}" data-mastery-id="${escapeHtml(it.id)}">`
          + `${it.done ? '✓ ' : '○ '}${escapeHtml(it.label)}</span>`
        )).join('');
      }
    }
    const touchBoss = coord.isTouchPrimary() || window.innerWidth <= 780;
    if (ui.bossControlsTitle) {
      ui.bossControlsTitle.textContent = t(touchBoss ? 'boss_controls_title_touch' : 'boss_controls_title_desktop');
    }

    coord.renderPortraitInto(ui.bossPlayerPortrait, 'bot', view.bot.emotion || 'focus');
    coord.renderPortraitInto(ui.bossEnemyPortrait, 'matt', b.bossHp <= 0 ? 'approve' : 'boss');

    const ex = b.lastExchange || { kind: 'intro', callout: t('boss_callout_intro'), seq: 0 };
    ui.bossCalloutBurst.dataset.kind = ex.kind || 'intro';
    ui.bossCalloutBurst.textContent = ex.callout || t('boss_callout_intro');

    if (ex.seq !== appState.lastBossExchangeSeq) {
      appState.lastBossExchangeSeq = ex.seq;
      if (appState.reducedMotion.matches || appState.fastMode) {
        ui.bossArena.classList.remove('fx-shake');
        ui.fighterPlayer.classList.remove('fx-lunge-right', 'fx-hurt');
        ui.fighterBoss.classList.remove('fx-lunge-left', 'fx-hurt');
      } else {
        if (ex.seq && b.bossHp > 0) {
          const hit = ex.kind === 'hit' || ex.kind === 'trap';
          coord.reactToMove(ui.bossPlayerPortrait, hit ? 'strained' : view.bot.emotion, {
            built: ex.kind === 'counter' || ex.kind === 'super',
          });
          coord.playPortrait(ui.bossEnemyPortrait, 'dark', curPhase >= 2 ? 3 : 0, {
            color: hit ? '#ff9189' : '#74e6ef',
          });
        }
        if (ex.kind === 'counter' || ex.kind === 'super' || ex.kind === 'ko') {
          ui.fighterPlayer.classList.remove('fx-hurt');
          ui.fighterBoss.classList.remove('fx-lunge-left');
          coord.triggerOverlayAnim(ui.fighterPlayer, 'fx-lunge-right', 420);
          coord.triggerOverlayAnim(ui.fighterBoss, 'fx-hurt', 420);
          coord.triggerOverlayAnim(ui.bossArena, 'fx-shake', 420);
        } else if (ex.kind === 'hit' || ex.kind === 'trap') {
          ui.fighterPlayer.classList.remove('fx-lunge-right');
          ui.fighterBoss.classList.remove('fx-hurt');
          if (ex.kind === 'hit') coord.triggerOverlayAnim(ui.fighterBoss, 'fx-lunge-left', 420);
          else ui.fighterBoss.classList.remove('fx-lunge-left');
          coord.triggerOverlayAnim(ui.fighterPlayer, 'fx-hurt', 420);
          coord.triggerOverlayAnim(ui.bossArena, 'fx-shake', 420);
        } else if (ex.kind === 'guard') {
          ui.fighterPlayer.classList.remove('fx-lunge-right', 'fx-hurt');
          ui.fighterBoss.classList.remove('fx-hurt');
          ui.bossArena.classList.remove('fx-shake');
          coord.triggerOverlayAnim(ui.fighterBoss, 'fx-lunge-left', 420);
        } else {
          ui.bossArena.classList.remove('fx-shake');
          ui.fighterPlayer.classList.remove('fx-lunge-right', 'fx-hurt');
          ui.fighterBoss.classList.remove('fx-lunge-left', 'fx-hurt');
        }
      }
    }

    const atk = b.currentAttack || { name: '', badge: '', telegraph: '' };
    const telegraphCard = document.getElementById('boss-telegraph-card');
    if (telegraphCard) telegraphCard.classList.toggle('is-feint', Boolean(atk.isFeint && !b.hideSpoilerBadges));
    ui.bossAttackBadge.hidden = Boolean(b.hideSpoilerBadges);
    ui.bossAttackBadge.textContent = b.hideSpoilerBadges ? '' : (atk.badge || '');
    ui.bossAttackName.textContent = atk.name || '';
    ui.bossAttackText.textContent = atk.telegraph || '';
    if (b.taunt) {
      ui.bossTauntLine.hidden = false;
      ui.bossTauntLine.innerHTML = `<span class="boss-taunt-speaker">${escapeHtml(t('boss_taunt_speaker'))}</span>${escapeHtml(t('boss_taunt_quote', { text: b.taunt }))}`;
    } else {
      ui.bossTauntLine.hidden = true;
      ui.bossTauntLine.innerHTML = '';
    }

    const recHintId = (appState.hintData && appState.hintData.actionId && appState.hintData.level === 2) ? appState.hintData.actionId : '';
    const isPlaying = view.status === 'playing';
    ui.bossMovesGrid.innerHTML = '';
    const moves = Array.isArray(b.moves) ? b.moves : [];
    let hasActiveSuper = false;

    for (const mv of moves) {
      const isSuperMove = mv.id === 'boss_super';
      const isExMove = mv.id === 'boss_ex';
      const isTactical = isSuperMove || isExMove || Boolean(mv.guard) || Boolean(mv.trap);
      if (isSuperMove) hasActiveSuper = true;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ga-button boss-move-btn ${isTactical ? 'is-tactical-slot' : 'is-counter-slot'}`;
      if (isSuperMove) btn.classList.add('is-super', 'is-super-ready');
      if (mv.feintWarn) btn.classList.add('is-feint-warn');
      if (isExMove) btn.classList.add('is-ex', mv.exCharging ? 'is-ex-charging' : 'is-ex-ready');
      if (mv.guard) btn.classList.add('is-guard');
      if (mv.trap && !mv.disguised) btn.classList.add('is-trap');
      if (mv.disguised) btn.classList.add('is-disguised-mimic');
      if (mv.phaseLocked) btn.classList.add('is-phase-locked');
      if (mv.locked) btn.classList.add('is-locked');
      if (enteredPhase2Now && mv.id === 'boss_wizard' && !appState.reducedMotion.matches && !appState.fastMode) {
        btn.classList.add('fx-unlock');
      }
      if (recHintId && recHintId === mv.id && !mv.locked) btn.classList.add('is-hint');
      btn.dataset.gaAction = mv.id;
      btn.disabled = !isPlaying || Boolean(mv.locked);

      // Permanent visible hotkey pill (never overwritten by lock/cooldown status!)
      const hkClasses = `hk-pill${(mv.phaseLocked || mv.locked) ? ' is-muted' : ''}`;
      const hkHtml = `<span class="${hkClasses}">${escapeHtml(mv.key)}</span>`;
      const statusBadgeHtml = mv.phaseLocked
        ? `<span class="boss-status-badge is-phase-lock">${escapeHtml(t('boss_pill_phase2_lock'))}</span>`
        : mv.exCharging
          ? `<span class="boss-status-badge is-charger-pct">${superPct}/50%</span>`
          : isExMove
            ? `<span class="boss-status-badge is-ex-ready-badge">${escapeHtml(t('boss_ex_ready_badge'))}</span>`
            : mv.locked
              ? `<span class="boss-status-badge is-cd-lock">${escapeHtml(t('boss_pill_cd_lock'))}</span>`
              : mv.feintWarn
                ? `<span class="boss-status-badge is-feint-warn-badge">${escapeHtml(t('boss_super_feint_warn_badge'))}</span>`
                : isSuperMove
                  ? `<span class="boss-status-badge is-super-ready-badge">${escapeHtml(t('boss_super_ready_badge'))}</span>`
                  : '';
      const subText = mv.phaseLocked
        ? t('boss_move_phase2_lock_sub', { hp: b.phase2Threshold || (b.hideSpoilerBadges ? 180 : 160) })
        : mv.exCharging
          ? t('boss_move_boss_ex_charging_sub', { pct: superPct })
          : mv.locked
            ? t('boss_move_cd_lock_sub')
            : mv.sub;
      const showFlavor = Boolean(mv.flavor && !mv.locked && !mv.disguised && !mv.feintWarn);
      const cleanLabel = stripLeadingBossEmoji(mv.label) || mv.label;
      const iconSrc = getBossMoveIconSrc(mv);
      btn.innerHTML =
        `<div class="boss-move-top">`
        + `<span class="boss-move-label-wrap"><img class="boss-move-icon" src="${escapeHtml(iconSrc)}" alt="" width="24" height="24" decoding="async"><span class="boss-move-label">${escapeHtml(cleanLabel)}</span></span>`
        + `<span class="boss-move-badges">${statusBadgeHtml}${hkHtml}</span>`
        + `</div>`
        + `<span class="boss-move-sub">${escapeHtml(subText)}</span>`
        + (showFlavor ? `<span class="boss-move-flavor">${escapeHtml(mv.flavor)}</span>` : '');
      btn.addEventListener('click', () => coord.stepAction(mv.id));
      ui.bossMovesGrid.appendChild(btn);
    }

    // 8th slot: Space Super charger while superCharge < 100% (STRICTLY NO data-ga-action="boss_super")
    if (!hasActiveSuper) {
      const charger = document.createElement('button');
      charger.type = 'button';
      charger.className = 'ga-button boss-move-btn is-tactical-slot is-super-charger';
      charger.disabled = true;
      charger.setAttribute('aria-disabled', 'true');
      const chargerLabel = stripLeadingBossEmoji(t('boss_super_charger_label')) || t('boss_super_charger_label');
      charger.innerHTML =
        `<div class="boss-move-top">`
        + `<span class="boss-move-label-wrap"><img class="boss-move-icon" src="${BOSS_MOVE_ICON_MAP.boss_super_charger}" alt="" width="24" height="24" decoding="async"><span class="boss-move-label">${escapeHtml(chargerLabel)}</span></span>`
        + `<span class="boss-move-badges"><span class="boss-status-badge is-charger-pct">${superPct}%</span><span class="hk-pill is-muted">Space</span></span>`
        + `</div>`
        + `<div class="boss-charger-meter" aria-hidden="true"><div class="boss-charger-fill" style="width:${superPct}%"></div><div class="boss-charger-segs"><span></span><span></span><span></span><span></span></div></div>`
        + `<span class="boss-move-sub">${escapeHtml(t('boss_super_charger_sub', { pct: superPct }))}</span>`;
      ui.bossMovesGrid.appendChild(charger);
    }
  }

  function formatReviewHpReasons(pc) {
    const hpReasons = [];
    if (pc.fixRiskZoneHpLoss > 0) hpReasons.push(t('forecastReasonRiskZone'));
    if (pc.fixCompactedCloseHpLoss > 0) hpReasons.push(t('forecastReasonCompact'));
    if (pc.fixDebtHpLoss > 0) hpReasons.push(t('forecastReasonDebt'));
    return hpReasons.join(' + ');
  }

  function renderReviewChoiceModal(view) {
    const pc = view.mission.pendingReviewChoice;
    const shouldShow = Boolean(
      view.status === 'playing'
      && pc
      && appState.activeModal === null
      && !appState.activeComic
      && !appState.activeTour
    );
    ui.reviewChoiceModal.hidden = !shouldShow;
    if (!shouldShow) return;

    coord.renderPortraitInto(ui.reviewChoicePortrait, pc.speaker || 'matt', pc.emotion || 'skeptic');
    const isV2Review = view.policy?.focusedTable;
    const isDiagnosis = isV2Review && pc.sourceAction === 'diagnose';
    const isCoupon = pc.id === 'glossary_mismatch' || pc.glossaryMismatch;
    ui.reviewVectorPill.textContent = isDiagnosis
      ? t('diagnoseReviewLabel')
      : `/code-review [${pc.vectorLabel || pc.vector}]`;
    ui.reviewChoiceTitle.textContent = pc.title || t('review_choice_default_title');
    ui.reviewChoiceText.textContent = pc.text || '';
    if (isDiagnosis) {
      ui.reviewHelpSummary.textContent = `ⓘ ${t('diagnoseReviewHelp')}`;
      ui.reviewHelpBody.textContent = view.project ? t('projectDiagnosisReview') : t('diagnoseReviewTip', { stack: view.resources.tokensLabel, limit: formatTokens(view.resources.smartMax) });
    } else if (isCoupon) {
      ui.reviewHelpSummary.textContent = t('reviewCouponHelp');
      ui.reviewHelpBody.textContent = t('reviewCouponTip');
    } else {
      ui.reviewHelpSummary.textContent = t(isV2Review ? 'reviewHelpTitleV2' : 'choiceModalHelpSummary');
      ui.reviewHelpBody.textContent = t(isV2Review ? 'reviewChoiceHelpBodyV2' : 'reviewChoiceHelpBody');
    }

    const tddShieldReady = (view.synergies || []).some((s) => s.id === 'tdd_seams' && s.usesLeft > 0);
    const fixHours = pc.fixHours ?? 1;
    const canAffordFix = view.resources.hoursLeft >= fixHours;
    const isFatalFix = Boolean(canAffordFix && pc.fixCausesDeadlineLoss);
    const isFanoutOnlyFix = Boolean(canAffordFix && !isFatalFix && pc.fixLeavesFanoutOnly);
    const fixHoursAfterLabel = formatUnit(appState.currentLocale, 'hour', pc.fixHoursAfter ?? Math.max(0, view.resources.hoursLeft - fixHours));
    const fixHpLoss = Number(pc.fixGuaranteedHpLoss || 0);
    const fixHpReason = formatReviewHpReasons(pc);
    const pushReviewHit = tddShieldReady ? 0 : (pc.pushDamage || 12);
    const pushTotalHpLoss = pushReviewHit + fixHpLoss;
    const pushSurvivable = view.resources.repoHealth > pushTotalHpLoss;
    ui.reviewChoiceActions.innerHTML = '';

    const fixBtn = document.createElement('button');
    fixBtn.type = 'button';
    fixBtn.className = 'ga-button review-opt-btn' + (isFatalFix ? ' is-fatal-fix' : '');
    if (canAffordFix && !isFatalFix) fixBtn.dataset.primary = '';
    fixBtn.disabled = !canAffordFix;
    fixBtn.dataset.gaAction = 'review_fix';
    const fixHoursAfterNum = pc.fixHoursAfter ?? Math.max(0, view.resources.hoursLeft - fixHours);
    const fixTitle = pc.glossaryMismatch ? 'reviewFixBoth'
      : isCoupon ? 'reviewFixCoupon' : isV2Review ? 'reviewConfirmFix' : 'reviewChoiceFix';
    const nextStep = pc.opensRetro ? 'reviewNextRetro'
      : pc.sourceMeta?.multiTicketTicketOnly ? 'reviewFixTicket' : 'reviewChoiceFixSubV2';
    const fixSummary = isV2Review ? t(nextStep, { hours: fixHoursAfterLabel }) : t('reviewChoiceFixSub');
    const fixSubText = !canAffordFix
      ? t('reviewChoiceFixNoHours')
      : (isFatalFix
        ? (fixHoursAfterNum > 0
          ? t('reviewChoiceFixFatalShort', { hours: fixHoursAfterLabel })
          : t('reviewChoiceFixFatal'))
        : (isFanoutOnlyFix
          ? (fixHpLoss > 0
            ? t('reviewChoiceFixFanoutOnlyWithHp', { hours: fixHoursAfterLabel, hp: fixHpLoss, reason: fixHpReason })
            : t('reviewChoiceFixFanoutOnly', { hours: fixHoursAfterLabel }))
          : (fixHpLoss > 0
            ? t('reviewChoiceFixSubWithHp', { hp: fixHpLoss, reason: fixHpReason })
            : fixSummary)));
    const fixCostLabel = fixHours === 0 ? t('freeCost') : `−${formatUnit(appState.currentLocale, 'hour', fixHours)}`;
    fixBtn.innerHTML =
      `<div class="review-opt-top"><span class="review-opt-cost">${escapeHtml(fixCostLabel)}</span><span class="hk-pill">1</span></div>`
      + `<span class="review-opt-title">${escapeHtml(t(fixTitle))}</span>`
      + `<span class="review-opt-sub">${escapeHtml(fixSubText)}</span>`;
    fixBtn.addEventListener('click', () => {
      if (canAffordFix) coord.stepAction('review_fix');
    });

    const allowReviewPush = view.policy ? Boolean(view.policy.allowReviewPush) : true;
    if (allowReviewPush) {
      const pushBtn = document.createElement('button');
      pushBtn.type = 'button';
      pushBtn.className = 'ga-button review-opt-btn';
      if (!canAffordFix || (isFatalFix && pushSurvivable)) pushBtn.dataset.primary = '';
      pushBtn.dataset.gaAction = 'review_push';
      const pushSubText = tddShieldReady
        ? (fixHpLoss > 0
          ? t('reviewChoicePushShieldedWithHp', { hp: fixHpLoss, reason: fixHpReason })
          : t('reviewChoicePushShielded'))
        : (fixHpLoss > 0
          ? t('reviewChoicePushSubWithHp', { dmg: pushReviewHit, hp: fixHpLoss, reason: fixHpReason, total: pushTotalHpLoss })
          : t('reviewChoicePushSub', { dmg: pushReviewHit }));
      pushBtn.innerHTML =
        `<div class="review-opt-top"><span class="review-opt-cost">${escapeHtml(t('freeCost'))}</span><span class="hk-pill">2</span></div>`
        + `<span class="review-opt-title">${escapeHtml(t('reviewChoicePush'))}</span>`
        + `<span class="review-opt-sub">${escapeHtml(pushSubText)}</span>`;
      pushBtn.addEventListener('click', () => coord.stepAction('review_push'));

      ui.reviewChoiceActions.append(fixBtn, pushBtn);
    } else {
      ui.reviewChoiceActions.append(fixBtn);
      if (view.mission.release) for (const id of ['limit-demo','record-blocker']) {
        const button=document.createElement('button');
        button.type='button';
        button.className='ga-button review-opt-btn';
        button.dataset.gaAction=id;
        button.textContent=t('act_'+id+'_ru');
        button.onclick=()=>coord.stepAction(id);
        ui.reviewChoiceActions.append(button);
      }
    }
  }

  function renderGlossaryChoiceModal(view) {
    if (!ui.glossaryChoiceModal) return;
    const gc = view.mission.pendingGlossaryChoice;
    const shouldShow = Boolean(
      view.status === 'playing'
      && gc
      && appState.activeModal === null
      && !appState.activeComic
      && !appState.activeTour
    );
    ui.glossaryChoiceModal.hidden = !shouldShow;
    if (!shouldShow) return;

    const isNeutralV2 = Boolean(view.policy && view.policy.declarativeForecast);
    coord.renderPortraitInto(ui.glossaryChoicePortrait, gc.speaker || 'matt', gc.emotion || 'explain');
    ui.glossaryChoiceTitle.textContent = gc.title || '';
    ui.glossaryChoiceText.textContent = gc.prompt || '';
    ui.glossaryImpact.hidden = !gc.impact;
    ui.glossaryImpact.textContent = gc.impact || '';
    if (ui.glossaryChoiceHelpBody) {
      ui.glossaryChoiceHelpBody.textContent = t(view.policy.projectHistory ? 'couponRead' : 'glossaryChoiceHelpBody');
    }
    ui.glossaryChoiceActions.innerHTML = '';

    (gc.options || []).forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ga-button review-opt-btn';
      if (!isNeutralV2 && idx === 0) btn.dataset.primary = '';
      btn.dataset.gaAction = opt.id;
      btn.innerHTML =
        `<div class="review-opt-top"><span class="review-opt-cost">${escapeHtml(t('freeCost'))}</span><span class="hk-pill">${idx + 1}</span></div>`
        + `<span class="review-opt-title">${escapeHtml(opt.title)}</span>`
        + `<span class="review-opt-sub glossary-opt-line">${escapeHtml(opt.line)}</span>`;
      btn.addEventListener('click', () => coord.stepAction(opt.id));
      ui.glossaryChoiceActions.appendChild(btn);
    });
  }

  function renderWayfinderChoiceModal(view) {
    if (!ui.wayfinderChoiceModal) return;
    if (view.policy && view.policy.directWayfinderBranchCards) {
      ui.wayfinderChoiceModal.hidden = true;
      return;
    }
    const wc = view.mission.pendingWayfinderChoice;
    const shouldShow = Boolean(
      view.status === 'playing'
      && wc
      && appState.activeModal === null
      && !appState.activeComic
      && !appState.activeTour
    );
    ui.wayfinderChoiceModal.hidden = !shouldShow;
    if (!shouldShow) return;

    coord.renderPortraitInto(ui.wayfinderChoicePortrait, wc.speaker || 'matt', wc.emotion || 'explain');
    if (ui.wayfinderChoiceDest) {
      ui.wayfinderChoiceDest.textContent = `/wayfinder · ${wc.destinationLabel || ''}`;
    }
    ui.wayfinderChoiceTitle.textContent = wc.title || '';
    ui.wayfinderChoiceText.textContent = wc.prompt || '';
    ui.wayfinderChoiceActions.innerHTML = '';

    (wc.options || []).forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ga-button review-opt-btn';
      if (idx === 0) btn.dataset.primary = '';
      btn.dataset.gaAction = opt.id;
      const typeLabel = opt.typeLabel || opt.type || 'task';
      btn.innerHTML =
        `<div class="review-opt-top"><span class="review-opt-cost wf-opt-type">[${escapeHtml(typeLabel)}]</span><span class="hk-pill">${idx + 1}</span></div>`
        + `<span class="review-opt-title">${escapeHtml(opt.title)}</span>`
        + `<span class="review-opt-sub">${escapeHtml(opt.fogHint || t('wfNoBonus'))}</span>`;
      btn.addEventListener('click', () => coord.stepAction(opt.id));
      ui.wayfinderChoiceActions.appendChild(btn);
    });
  }

  function hasBlockingModalOpen() {
    if (appState.activeModal === 'debrief' || appState.activeModal === 'confirm') return true;
    if (kernel.S && kernel.S.mission && (kernel.S.mission.pendingReviewChoice || kernel.S.mission.pendingGlossaryChoice || kernel.S.mission.pendingWayfinderChoice)) return true;
    if (kernel.S && kernel.S.run && kernel.S.run.active && kernel.S.run.phase === 'overtime_choice') return true;
    if (G.status() !== 'playing' && ui.end && !ui.end.hidden && appState.activeModal === null) return true;
    return false;
  }

  function updateGuideScrollHint() {
    const activePanel = ui.panelRules;
    if (!activePanel || ui.guide.hidden) {
      ui.guideScrollHint.hidden = true;
      return;
    }
    const hasMore = activePanel.scrollHeight - activePanel.clientHeight - activePanel.scrollTop > 12;
    ui.guideScrollHint.hidden = !hasMore;
  }

  function scrollContainerByStep(container, onAfterScroll) {
    if (!container) return;
    soundEngine.playClick();
    const step = Math.max(180, Math.round(container.clientHeight * 0.75));
    container.scrollTop = Math.min(
      Math.max(0, container.scrollHeight - container.clientHeight),
      container.scrollTop + step,
    );
    if (typeof onAfterScroll === 'function') onAfterScroll();
  }

  const journal = $('#project-journal');

  const journalKicker = $('#project-kicker');

  const journalLocaleBtn = $('#project-locale-btn');

  const journalTabsBar = $('#project-tabs');

  const journalTabDossier = $('#project-tab-dossier');

  const journalTabWeek = $('#project-tab-week');

  const journalStamp = $('#project-stamp');

  const journalFooter = $('#project-footer');

  const journalFootHint = $('#project-foot-hint');

  const journalOkBtn = $('#project-ok-btn');

  function setJournalChrome(mode, opener) {
    const isDossier = mode === 'dossier';
    if (!journal.open || appState.journalMode !== mode) {
      if (opener instanceof HTMLElement) appState.journalOpener = opener;
    }
    appState.journalMode = mode;
    journal.dataset.mode = mode || '';
    if (journalKicker) journalKicker.hidden = !isDossier;
    if (journalLocaleBtn) journalLocaleBtn.hidden = !isDossier;
    if (journalTabsBar) journalTabsBar.hidden = !isDossier;
    if (journalFooter) journalFooter.hidden = !isDossier;
    const body = $('#project-body');
    if (body) {
      if (isDossier) body.setAttribute('role', 'tabpanel');
      else {
        body.removeAttribute('role');
        body.removeAttribute('aria-labelledby');
      }
    }
  }

  function restoreJournalOpener(target) {
    if (!target || !target.isConnected || target.hidden || target.offsetWidth <= 0) return;
    const cur = document.activeElement;
    if (!cur || cur === document.body || cur === document.documentElement || journal.contains(cur)) {
      target.focus();
    }
  }

  function closeProjectJournal() {
    const target = appState.journalOpener;
    appState.journalMode = null;
    appState.journalOpener = null;
    journal.dataset.mode = '';
    if (journal.open) journal.close();
    restoreJournalOpener(target);
  }

  function activateDossierTab(tab, { focusTab = false } = {}) {
    const nextTab = tab === 'week' ? 'week' : 'dossier';
    appState.journalActiveTab = nextTab;
    openProjectDetails({ tab: nextTab, preserveTab: true });
    if (focusTab) {
      const targetBtn = nextTab === 'week' ? journalTabWeek : journalTabDossier;
      if (targetBtn) targetBtn.focus();
    }
  }

  function resolveDossierGoals(view) {
    const m = view && view.mission;
    if (!m) return [];
    if (m.stageGoals && Array.isArray(m.stageGoals.steps) && m.stageGoals.steps.length) {
      return m.stageGoals.steps.map((s) => ({
        id: s.id,
        label: s.label,
        status: s.status || (s.done ? 'done' : (s.active ? 'active' : 'pending')),
      }));
    }
    if (m.shelfTrack && Array.isArray(m.shelfTrack.steps) && m.shelfTrack.steps.length) {
      let activeAssigned = false;
      return m.shelfTrack.steps.map((s) => {
        const done = Boolean(s.done);
        let status = 'pending';
        if (done) status = 'done';
        else if (!activeAssigned) {
          status = 'active';
          activeAssigned = true;
        }
        return { id: s.id, label: s.label || s.code, status };
      });
    }
    if (m.stage10Milestones && Array.isArray(m.stage10Milestones.steps) && m.stage10Milestones.steps.length) {
      return m.stage10Milestones.steps.map((item) => ({
        id: item.id,
        label: item.code ? `${item.code}. ${item.label}` : item.label,
        status: item.done ? 'done' : (item.active ? 'active' : 'pending'),
      }));
    }
    if (Array.isArray(m.prepItems) && m.prepItems.length) {
      let activeAssigned = false;
      return m.prepItems.map((item) => {
        const done = Boolean(item.done);
        let status = 'pending';
        if (done) status = 'done';
        else if (!activeAssigned) {
          status = 'active';
          activeAssigned = true;
        }
        return { id: item.id, label: item.label, status };
      });
    }
    return [];
  }

  function triggerDossierSceneReplay({ stageNum, sceneIds = [], fallbackStatusEl = null } = {}) {
    const sceneId = sceneIds[0] || null;
    const ev = new CustomEvent('ga:replay-scene', {
      detail: { stageNum, sceneId, sceneIds },
      cancelable: true,
    });
    window.dispatchEvent(ev);
    if (ev.defaultPrevented) return;
    if (typeof window.__GA_REPLAY_SCENE__ === 'function') {
      const handled = window.__GA_REPLAY_SCENE__({ stageNum, sceneId, sceneIds });
      if (handled !== false) return;
    }
    if (appState.journalActiveTab !== 'dossier') {
      activateDossierTab('dossier');
    }
    const targetDetails = journal.querySelector(`details[data-scene-stage="${stageNum}"]`);
    if (targetDetails) {
      targetDetails.open = true;
      targetDetails.scrollIntoView?.({ block: 'nearest' });
    } else if (fallbackStatusEl) {
      fallbackStatusEl.textContent = t('dossierReplayFallback');
      fallbackStatusEl.hidden = false;
    }
  }

  function openProjectDetails({ tab, opener, preserveTab = false, preserveViewState = false } = {}) {
    coord.hideCardInfo();
    const view = getViewModel(kernel.S, appState.currentLocale);
    const resolvedOpener = opener || (!journal.open ? document.activeElement : null);
    const activeTab = tab ? (tab === 'week' ? 'week' : 'dossier') : (preserveTab ? appState.journalActiveTab : 'dossier');
    appState.journalActiveTab = activeTab;

    const dossier = view.project?.dossier || null;
    setJournalChrome(dossier ? 'dossier' : 'picker', resolvedOpener);

    const box = $('#project-body');
    const shouldRestoreView = Boolean(preserveViewState && journal.open);
    const savedSearchValue = shouldRestoreView ? (box.querySelector('#project-search')?.value || '') : '';
    const savedJournalScrollTop = shouldRestoreView ? journal.scrollTop : 0;
    const savedBodyScrollTop = shouldRestoreView ? box.scrollTop : 0;
    const savedOpenKeys = new Set();
    if (shouldRestoreView) {
      for (const det of box.querySelectorAll('details[open]')) {
        if (det.dataset.dossierKey) savedOpenKeys.add(det.dataset.dossierKey);
      }
    }
    const registerDetails = (det, key) => {
      if (!det || !key) return det;
      det.dataset.dossierKey = key;
      if (savedOpenKeys.has(key)) det.open = true;
      return det;
    };
    const add = (tag, text, parent = box) => {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    };
    box.replaceChildren();

    if (!view.project || !dossier) {
      $('#project-title').textContent = view.mission.taskCode || view.mission.title;
      add('strong', view.campaign.day + ' · ' + t('workBudget') + ' · ' + view.resources.hoursLabel);
      add('p', t('projectOld'));
      if (!journal.open) journal.showModal();
      journal.scrollTop = shouldRestoreView ? savedJournalScrollTop : 0;
      if (shouldRestoreView) box.scrollTop = savedBodyScrollTop;
      coord.syncAudioMood();
      return;
    }

    // Header, tabs, stamp & footer copy
    if (journalKicker) journalKicker.textContent = dossier.kicker;
    $('#project-title').textContent = dossier.title;
    if (journalLocaleBtn) {
      coord.updateLocaleButtons();
    }
    if (journalStamp) journalStamp.textContent = dossier.stamp;
    if (journalTabDossier) {
      journalTabDossier.textContent = t('dossierTabStage');
      journalTabDossier.classList.toggle('is-active', activeTab === 'dossier');
      journalTabDossier.setAttribute('aria-selected', String(activeTab === 'dossier'));
      journalTabDossier.tabIndex = activeTab === 'dossier' ? 0 : -1;
    }
    if (journalTabWeek) {
      journalTabWeek.textContent = t('dossierTabWeek', { n: dossier.stageNum });
      journalTabWeek.classList.toggle('is-active', activeTab === 'week');
      journalTabWeek.setAttribute('aria-selected', String(activeTab === 'week'));
      journalTabWeek.tabIndex = activeTab === 'week' ? 0 : -1;
    }
    box.setAttribute('aria-labelledby', activeTab === 'week' ? 'project-tab-week' : 'project-tab-dossier');
    if (journalFootHint) journalFootHint.textContent = t('dossierFootHint');
    if (journalOkBtn) journalOkBtn.textContent = t('dossierBackBtn');

    if (activeTab === 'week') {
      const grid = add('div', '', box);
      grid.className = 'week-grid';
      for (const node of dossier.weekMap) {
        const card = add('article', '', grid);
        card.className = `week-node is-${node.status}`;
        card.dataset.stage = String(node.num);

        const head = add('div', '', card);
        head.className = 'wn-head';
        const dayEl = add('span', t('dossierWeekStage', { n: node.num, day: node.day }), head);
        dayEl.className = 'wn-day';
        const stampKey = node.status === 'done'
          ? 'dossierWeekDone'
          : (node.status === 'current' ? 'dossierWeekCurrent' : 'dossierWeekLocked');
        const stampEl = add('span', t(stampKey), head);
        stampEl.className = 'wn-stamp';

        const titleEl = add('h3', node.title, card);
        titleEl.className = 'wn-title';
        const outEl = add('p', node.summary, card);
        outEl.className = 'wn-outcome';

        const foot = add('div', '', card);
        foot.className = 'wn-foot';
        const artEl = add('span', node.artifact, foot);
        artEl.className = 'wn-artifact';

        if (node.status !== 'future' && node.hasScene) {
          const sceneBtn = add('button', t('dossierReplaySceneShort'), foot);
          sceneBtn.type = 'button';
          sceneBtn.className = 'wn-scene-btn';
          sceneBtn.dataset.dossierReplayScene = String(node.num);
          if (node.sceneIds[0]) sceneBtn.dataset.sceneId = node.sceneIds[0];
          sceneBtn.onclick = () => triggerDossierSceneReplay({ stageNum: node.num, sceneIds: node.sceneIds });
        }
      }
      if (!journal.open) journal.showModal();
      journal.scrollTop = shouldRestoreView ? savedJournalScrollTop : 0;
      if (shouldRestoreView) box.scrollTop = savedBodyScrollTop;
      coord.syncAudioMood();
      return;
    }

    // --- TAB 1: Stage Dossier ("Дело этапа") ---
    const board = add('div', '', box);
    board.className = 'dossier-board';

    // 1. Cast strip ("Кто в деле") + Replay stage scene button
    const castSection = add('section', '', board);
    castSection.className = 'dossier-section dossier-cast';
    const castHead = add('div', '', castSection);
    castHead.className = 'dossier-block-label';
    add('span', t('dossierCastTitle'), castHead);
    const replayFallbackNote = add('p', '', castSection);
    replayFallbackNote.className = 'dossier-replay-note';
    replayFallbackNote.setAttribute('role', 'status');
    replayFallbackNote.hidden = true;
    const replayBtn = add('button', t('dossierReplayScene'), castHead);
    replayBtn.type = 'button';
    replayBtn.className = 'wn-scene-btn';
    replayBtn.dataset.dossierReplayScene = String(dossier.stageNum);
    if (dossier.sceneIds[0]) replayBtn.dataset.sceneId = dossier.sceneIds[0];
    replayBtn.onclick = () => triggerDossierSceneReplay({
      stageNum: dossier.stageNum,
      sceneIds: dossier.sceneIds,
      fallbackStatusEl: replayFallbackNote,
    });
    const stagePayoffs = (view.project.scenes || []).filter((sc) => sc.stage === dossier.stageNum && !sc.isOpener && sc.id !== dossier.sceneIds[0]);
    if (stagePayoffs.length) {
      const payoffBar = add('div', '', castSection);
      payoffBar.className = 'dossier-payoff-bar';
      for (const sc of stagePayoffs) {
        const pBtn = add('button', `💬 ${sc.title}`, payoffBar);
        pBtn.type = 'button';
        pBtn.className = 'wn-scene-btn is-payoff';
        pBtn.dataset.dossierReplayScene = String(dossier.stageNum);
        pBtn.dataset.sceneId = sc.id;
        pBtn.onclick = () => triggerDossierSceneReplay({
          stageNum: dossier.stageNum,
          sceneIds: [sc.id],
          fallbackStatusEl: replayFallbackNote,
        });
      }
    }

    const castGrid = add('div', '', castSection);
    castGrid.className = 'cast-grid';
    for (const person of dossier.cast) {
      const card = add('div', '', castGrid);
      card.className = 'cast-card';
      const ava = add('div', '', card);
      ava.className = person.avatar ? 'cast-ava' : 'cast-ava cast-ava-initials';
      if (person.avatar) {
        const img = document.createElement('img');
        img.src = person.avatar;
        img.alt = person.name;
        img.width = 46;
        img.height = 46;
        ava.append(img);
      } else {
        ava.textContent = person.initials || '•';
      }
      const info = add('div', '', card);
      info.className = 'cast-info';
      const nameEl = add('div', person.name, info);
      nameEl.className = 'cast-name';
      const roleEl = add('div', person.role, info);
      roleEl.className = 'cast-role';
      const stanceEl = add('div', person.stance, info);
      stanceEl.className = 'cast-stance';
    }

    // 2. Two-column Evidence & Goals Board
    const split = add('div', '', board);
    split.className = 'board-split';

    const cluesPanel = add('section', '', split);
    cluesPanel.className = 'pin-board is-alert dossier-clues';
    const cluesLabel = add('div', '', cluesPanel);
    cluesLabel.className = 'dossier-block-label';
    add('span', t('dossierCluesTitle'), cluesLabel);
    for (const clue of dossier.clues) {
      const cCard = add('div', '', cluesPanel);
      cCard.className = `clue-card is-${clue.tone}`;
      const ico = add('div', clue.icon, cCard);
      ico.className = 'clue-ico';
      ico.setAttribute('aria-hidden', 'true');
      const cBody = add('div', '', cCard);
      cBody.className = 'clue-body';
      const cHead = add('div', '', cBody);
      cHead.className = 'clue-head';
      add('span', clue.title, cHead);
      const metricEl = add('span', clue.metric, cHead);
      metricEl.className = 'clue-metric';
      const descEl = add('div', clue.desc, cBody);
      descEl.className = 'clue-desc';
    }

    const goalsList = resolveDossierGoals(view);
    const doneGoals = goalsList.filter((g) => g.status === 'done').length;
    const goalsPanel = add('section', '', split);
    goalsPanel.className = 'pin-board is-goals dossier-goals';
    const goalsLabel = add('div', '', goalsPanel);
    goalsLabel.className = 'dossier-block-label';
    add('span', t('dossierGoalsTitle', { done: doneGoals, total: goalsList.length }), goalsLabel);
    for (const g of goalsList) {
      const goalMeta = coord.getGoalStatusMeta(g, { dossier: true });
      const tile = add('div', '', goalsPanel);
      tile.className = `goal-tile${goalMeta.status === 'done' ? ' is-done' : (goalMeta.status === 'active' ? ' is-active' : '')}`;
      add('span', `${goalMeta.glyph} ${g.label}`, tile);
      const tag = add('span', goalMeta.label, tile);
      tag.className = 'goal-status-tag';
    }

    // 3. Stack X-Ray ("Рентген Стека Бота")
    const tokensK = Math.max(0, Number(view.resources.contextK) || 0);
    const smartMax = Math.max(1, Number(view.resources.smartMax) || 100);
    const barScale = Math.max(smartMax, tokensK);
    const freeK = Math.max(0, smartMax - tokensK);

    const xray = add('section', '', board);
    xray.className = 'stack-xray';
    const xrayHead = add('div', '', xray);
    xrayHead.className = 'dossier-block-label';
    add('span', t('dossierXrayTitle', { tokens: tokensK, max: smartMax }), xrayHead);
    add('span', t('dossierXraySub'), xrayHead);

    const xrayBar = add('div', '', xray);
    xrayBar.className = 'xray-bar';
    if (!view.stack.length) {
      const emptySeg = add('div', t('dossierXrayEmpty', { max: smartMax }), xrayBar);
      emptySeg.className = 'xray-seg kind-free';
      emptySeg.style.flex = '1';
    } else {
      for (const blk of view.stack) {
        const kNum = Math.max(1, Number(blk.tokensK) || 0);
        const isJargon = Boolean(blk.jargon && !blk.clarified);
        const kind = isJargon ? 'jargon' : (blk.noise ? 'noise' : 'brief');
        const tagText = isJargon ? t('dossierXrayTagJargon') : (blk.noise ? t('dossierXrayTagNoise') : '');
        const seg = add('div', `${kNum}k${tagText ? ' · ' + tagText : ''}`, xrayBar);
        seg.className = `xray-seg kind-${kind}`;
        seg.style.width = `${Math.max(10, Math.round((kNum / barScale) * 100))}%`;
        seg.title = `${blk.label} (${kNum}k)`;
      }
      if (freeK > 0) {
        const freeSeg = add('div', t('dossierXrayFree', { k: freeK }), xrayBar);
        freeSeg.className = 'xray-seg kind-free';
        freeSeg.style.flex = '1';
      }
    }

    const xrayLegend = add('div', '', xray);
    xrayLegend.className = 'xray-legend';
    if (!view.stack.length) {
      add('span', t('dossierXrayEmpty', { max: smartMax }), xrayLegend);
    } else {
      for (const blk of view.stack) {
        const item = add('div', '', xrayLegend);
        item.className = 'xray-legend-item';
        const isJargon = Boolean(blk.jargon && !blk.clarified);
        const tagText = isJargon ? t('dossierXrayTagJargon') : (blk.noise ? t('dossierXrayTagNoise') : '');
        add('strong', `${blk.label} (${blk.tokensK}k)${tagText ? ' · ' + tagText : ''}`, item);
        if (blk.story) add('span', blk.story, item);
      }
    }

    // --- Preserved special-stage interactive panels & searchable archive ---
    const { materials, scenes } = view.project;
    const byId = new Map(materials.map(item => [item.id, item]));
    const name = item => item.label + ' v' + item.version;
    const reference = id => {
      const item = byId.get(id);
      return item ? item.title + ' · ' + name(item) + ' · ' + item.authorName : t('relMissing');
    };
    const deferredJournalHydrators = [];
    if (view.mission.release?.candidate) {
      if (appState.workshopUiMod) {
        appState.workshopUiMod.releaseResult(box, view.mission.release, view.project.materials, t);
      } else {
        const slot = document.createElement('div');
        box.append(slot);
        deferredJournalHydrators.push((mod) => {
          if (!slot.isConnected) return;
          mod.releaseResult(slot, view.mission.release, view.project.materials, t);
        });
      }
    }
    if (view.mission.release?.mapView || view.mission.billing?.id) {
      const link = add('button', 'wayfinder:map · ' + t('openWayfinderMap'));
      link.setAttribute('aria-haspopup', 'dialog');
      link.onclick = () => {
        appState.journalOpener = null;
        journal.close();
        if (appState.activeModal === 'pause') setModal(null);
        coord.showWayfinderMap();
      };
    }
    if (view.project.readiness) {
      const rBoard = add('section', '');
      rBoard.id = 'readiness';
      add('h3', t('relReady'), rBoard);
      if (view.mission.release) {
        const r = view.mission.release;
        add('p', t('relEpic'), rBoard);
        add('p', t(r.api ? 'relFacts' : 'relBrief'), rBoard);
        for (const item of view.project.materials.filter(x => x.answers && x.stage === 10)) add('p', item.detail, rBoard);
        if (r.pending || !r.permissions.audience) add('b', t(r.pending ? 'relWaiting' : 'relUnknown'), rBoard);
      }
      for (const result of view.project.readiness) {
        const row = registerDetails(add('details', '', rBoard), `readiness:${result.stage}`);
        add('summary', result.stage + ' · ' + result.title, row);
        if (result.limit) add('b', result.limit, row);
        if (!result.records.length) add('p', t('relMissing'), row);
        for (const item of result.records) {
          add('strong', [item.label + ' v' + item.version, item.authorName, item.stateLabel || item.statusLabel].join(' · '), row);
          add('p', item.detail, row);
          if (item.source) add('small', t('projectSource') + ' · ' + reference(item.source), row);
          if (item.checks.length) add('p', item.checks.join(' · '), row);
          if (item.limits.length) add('p', item.limits.join(' · '), row);
        }
        add('p', result.checkedOn || t('relCheck'), row);
      }
    }
    if (view.mission.taskCode === 'ANALYTICS-108') add('p', t('churnNeed'));
    if (view.project.access || view.project.churn) {
      const guestAccess = view.project.access || kernel.S.project.reportAccess;
      const onGuestScene = () => {
        addScenes(getViewModel(kernel.S, appState.currentLocale).project.scenes);
        search.oninput();
      };
      if (appState.workshopUiMod) {
        registerDetails(renderGuest(box, guestAccess, onGuestScene), 'guest-console');
      } else {
        const guestSlot = document.createElement('div');
        box.append(guestSlot);
        deferredJournalHydrators.push(() => {
          if (!guestSlot.isConnected) return;
          registerDetails(renderGuest(guestSlot, guestAccess, onGuestScene), 'guest-console');
        });
      }
    }
    if (view.mission.auth) {
      const auth = view.mission.auth;
      const authBox = add('section', '', box);
      authBox.className = 'dossier-special-panel';
      add('h3', 'AUTH-42 · ' + t('authTitle'), authBox);
      add('strong', t('speaker_denis') + ' · ' + t('authReady'), authBox);
      add('p', t('authCriteria'), authBox);
      add('p', t(auth.research ? 'authFacts' : 'authQuestion'), authBox);
      if (auth.report) {
        add('strong', 'arch-report.html · ' + t('authAlternatives'), authBox);
        for (const site of view.project.materials.find(x => x.id === auth.report).sites) {
          const row = registerDetails(add('details', '', authBox), `auth-site:${site}`);
          add('summary', site + '.js', row);
          add('p', t('auth_' + site), row);
        }
        add('p', t('authCompare'), authBox);
        if (auth.adr) add('p', t('authADR'), authBox);
      }
    }

    const archiveWrap = add('section', '', box);
    archiveWrap.className = 'dossier-archive-wrap';
    add('h3', t('dossierArchiveHeading'), archiveWrap);
    add('p', t('projectInspect'), archiveWrap);
    const search = add('input', '', archiveWrap);
    search.type = 'search';
    search.id = 'project-search';
    search.placeholder = t('projectSearch');
    search.setAttribute('aria-label', search.placeholder);
    const empty = add('p', t('projectNoMatch'), archiveWrap);
    empty.setAttribute('role', 'status');
    empty.hidden = true;
    const archive = add('div', '', archiveWrap);
    archive.className = 'project-archive';
    const stack = registerDetails(add('details', '', archive), 'archive-stack');
    add('summary', t('projectStack') + ' · ' + view.resources.tokensLabel, stack);
    for (const b of view.stack) add('p', b.label + ' · ' + b.tokensK + 'k', stack);
    for (const [loc, key] of Object.entries({ link: 'projectLinks', repo: 'shelfTitle', tracker: 'projectTracker', history: 'projectTitle' })) {
      const group = add('section', '', archive);
      add('h3', t(key), group);
      const records = materials.filter(item => item.location === loc).reverse();
      if (!records.length) add('p', t('projectEmpty'), group);
      for (const item of records) {
        const row = registerDetails(add('details', '', group), `material:${item.id}`);
        const source = byId.get(item.source);
        const summary = add('summary', '', row);
        add('code', name(item), summary);
        add('small', t('debriefStageBadge', { n: item.stage }) + ' · ' + item.authorName + ' · ' + item.statusLabel + (item.tokensK ? ' · ' + item.tokensK + 'k' : ''), summary);
        add('b', item.title, row);
        if (item.order) {
          if (appState.workshopUiMod) {
            appState.workshopUiMod.diagnosisTrace(row, view.project, item, t);
          } else {
            const traceSlot = document.createElement('div');
            row.append(traceSlot);
            deferredJournalHydrators.push((mod) => {
              if (!traceSlot.isConnected) return;
              mod.diagnosisTrace(traceSlot, view.project, item, t);
            });
          }
        }
        if (item.job) {
          if (appState.workshopUiMod) {
            add('p', appState.workshopUiMod.jobLine(item.job, t), row);
          } else {
            const p = add('p', '', row);
            deferredJournalHydrators.push((mod) => {
              if (p.isConnected) p.textContent = mod.jobLine(item.job, t);
            });
          }
        }
        if (item.jobs) {
          for (const job of item.jobs) {
            if (appState.workshopUiMod) {
              add('p', appState.workshopUiMod.jobLine(job, t), row);
            } else {
              const p = add('p', '', row);
              deferredJournalHydrators.push((mod) => {
                if (p.isConnected) p.textContent = mod.jobLine(job, t);
              });
            }
          }
        }
        if (item.needs?.length) add('p', t('graphWait') + ' ' + item.needs.join(' + '), row);
        for (const ref of item.references || []) add('p', reference(ref), row);
        if (item.reports) add('p', item.reports.join(' · '), row);
        if (item.stateLabel) add('b', ' · ' + item.stateLabel, row);
        if (!item.order) add('p', item.detail, row);
        if (source) add('p', t('projectSource') + ' · ' + name(source) + ' · ' + source.authorName, row);
        if (item.checks.length) add('p', item.checks.join(' → '), row);
        if (item.limits.length) add('p', '⚠ ' + item.limits.join(' · '), row);
      }
    }
    const sceneGroup = add('section', '', archive);
    add('h3', t('projectDialogs'), sceneGroup);
    const displayed = new Set();
    function addScenes(list) {
      for (const scene of list) {
        if (displayed.has(scene.id)) continue;
        displayed.add(scene.id);
        const row = registerDetails(add('details', '', sceneGroup), `scene:${scene.id}`);
        row.dataset.sceneId = scene.id;
        row.dataset.sceneStage = String(scene.stage);
        const summaryText = scene.title
          ? `${t('debriefStageBadge', { n: scene.stage })} · ${scene.title}`
          : t('debriefStageBadge', { n: scene.stage });
        add('summary', summaryText, row);
        for (const line of scene.lines) add('p', line.speaker + ' · ' + line.text, row);
        const openBtn = add('button', t('dossierReplaySceneShort'), row);
        openBtn.type = 'button';
        openBtn.className = 'wn-scene-btn archive-scene-replay';
        openBtn.dataset.dossierReplayScene = String(scene.stage);
        openBtn.dataset.sceneId = scene.id;
        openBtn.onclick = () => triggerDossierSceneReplay({ stageNum: scene.stage, sceneIds: [scene.id] });
      }
    }
    addScenes(scenes);
    sceneGroup.hidden = !scenes.length;
    const compare = registerDetails(add('details', '', archive), 'archive-compare');
    add('summary', t('projectCompare'), compare);
    add('p', t('projectContinue') + ' · ' + view.resources.tokensLabel, compare);
    for (const id of ['clear', 'compact', 'handoff']) {
      const forecast = view.actions.all.some(a => a.id === id) && coord.buildActionForecast(id);
      add('b', '/' + id, compare);
      add('p', forecast ? forecast.text : t('projectUnavailable'), compare);
      if (forecast?.lossWarning) add('p', forecast.lossWarning, compare);
    }
    if (!view.assignments.length) add('p', t('projectNoJob'), compare);
    // Filter only the reading archive, leaving any current task controls intact.
    const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim();
    search.oninput = () => {
      const query = normalize(search.value);
      const entries = [...archive.querySelectorAll(':scope > details, :scope > section > details')];
      for (const row of entries) row.hidden = !normalize(row.textContent).includes(query);
      for (const group of archive.querySelectorAll('section')) {
        group.hidden = (group === sceneGroup || !!query) && !group.querySelector(':scope > details:not([hidden])');
      }
      empty.hidden = entries.some(row => !row.hidden);
    };
    if (savedSearchValue) {
      search.value = savedSearchValue;
      search.oninput();
    }
    if (!journal.open) journal.showModal();
    journal.scrollTop = shouldRestoreView ? savedJournalScrollTop : 0;
    if (shouldRestoreView) box.scrollTop = savedBodyScrollTop;
    coord.syncAudioMood();
    if (deferredJournalHydrators.length && !appState.lazyInFlight.has('journal-workshop')) {
      appState.lazyInFlight.add('journal-workshop');
      coord.loadWorkshopUi().then((mod) => {
        appState.lazyInFlight.delete('journal-workshop');
        if (!journal.open) return;
        for (const hydrate of deferredJournalHydrators) hydrate(mod);
        if (search.value) search.oninput();
      }).catch(() => {
        appState.lazyInFlight.delete('journal-workshop');
        coord.showLazyLoadErrorToast(() => {
          if (journal.open && appState.journalMode === 'dossier' && kernel.S) {
            openProjectDetails({ preserveTab: true, preserveViewState: true });
          }
        });
      });
    }
  }

  function sessionChange(id) {
    const S = kernel.S;
    if (S.mission.auth && id === 'clear' && !authSession(S,id)) return t(S.mission.auth.adr ? 'authReadPolicy' : 'authReadTask');
    if (S.mission.questionnaire?.answer && id === 'handoff') return t('churnExclude');
    if (id === 'clear' && S.mission.questionnaire?.answer && S.mission.wizardDone && !S.mission.grilled) return t('surveyRestore');
    if (S.mission.billing?.map && id === 'clear') return t('billRestore');
    if (authSession(S,id)) return t(authSession(S,id));
    if (id === 'clear' && S.mission.num === 2 && S.mission.triaged && S.stack.some(x=>x.kind==='summary-triage')) return t('inboxDone');
    if (id === 'clear' && S.mission.scenarioId === 'pay-checkout-setup' && S.mission.grilled && !S.mission.ticketsDone) return t(S.shelf.spec ? 'paySaved' : 'payLost');
    if (['clear','compact'].includes(id)) {
      const {restoreInputs}=GAME_RULES.campaignForecast(S,id);
      if (restoreInputs) {
        const missing=restoreInputs.map(x=>t(x.msgKey)+' +'+x.tokensK+'k');
        return [t(id==='compact'?'projectCompact':'projectReset'),t('projectMissing'),...missing].join(' · ');
      }
    }
    if (id === 'clear') return t('projectClear',{k:S.project.materials.find(x => x.id === S.mission.briefId)?.tokensK || 0});
    if (id === 'compact') return t('projectCompact');
    if (id !== 'handoff') return '';
    const dir = GAME_RULES.getHandoffPreview(S).dir;
    return t({out:'projectOut',back:'projectBack',external:'projectExternal',none:'projectNone'}[dir]);
  }

  const weekDesk = $('#week-desk');

  function syncDeskShortcutBadge() {
    const S = kernel.S;
    const newCount = (S && isMainCampaignState(S) && S.stagesCleared > 0 && !(S.campaignStart > 1) && !appState.activeDuelChallenge && coord.canRecordPersonalProfile())
      ? Math.max(0, Number(appState.meta.deskNewItems) || 0)
      : 0;
    const menuDesk = $('#menu-desk');
    if (menuDesk) {
      menuDesk.classList.toggle('has-new-item', newCount > 0);
      if (newCount > 0) menuDesk.dataset.newItems = t('deskNewItemPill', { items: formatUnit(appState.currentLocale, 'item', newCount) });
      else delete menuDesk.dataset.newItems;
    }
    const shortcut = ui.stats ? ui.stats.querySelector('.desk-shortcut') : null;
    if (!shortcut) return;
    let lbl = shortcut.querySelector('.desk-shortcut-label');
    if (!lbl) {
      lbl = document.createElement('span');
      lbl.className = 'desk-shortcut-label';
      lbl.setAttribute('aria-hidden', 'true');
      shortcut.appendChild(lbl);
    }
    lbl.textContent = t('deskShortLabel');
    shortcut.classList.toggle('has-new-item', newCount > 0);
    let badge = shortcut.querySelector('.desk-new-badge');
    if (newCount > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'desk-new-badge';
        badge.setAttribute('aria-hidden', 'true');
        shortcut.appendChild(badge);
      }
      badge.dataset.newItems = String(newCount);
      badge.textContent = t('deskNewItemBadge', { n: newCount });
      const newLabel = t('deskOpenNew', { items: formatUnit(appState.currentLocale, 'newItem', newCount) });
      shortcut.setAttribute('title', newLabel);
      shortcut.setAttribute('aria-label', newLabel);
    } else {
      if (badge) badge.remove();
      const baseLabel = t('deskOpen');
      shortcut.setAttribute('title', baseLabel);
      shortcut.setAttribute('aria-label', baseLabel);
    }
  }

  function showWeekDesk(button, item) {
    const S = kernel.S;
    if (!isMainCampaignState(S) || S.campaignStart > 1 || appState.activeDuelChallenge) return;
    if (weekDesk.open || appState.lazyInFlight.has('desk')) return;
    if ((appState.meta.deskNewItems || 0) > 0 && coord.canRecordPersonalProfile() && !appState.staleSession) {
      coord.saveMeta({ deskNewItems: 0 });
      syncDeskShortcutBadge();
    }
    coord.hideCardInfo();
    const startRunToken = appState.currentRunToken;
    const startResetGen = appState.localResetGeneration;
    const startModal = appState.activeModal;
    const startComic = appState.activeComic;
    const startTour = appState.activeTour;
    const launch = (mod) => {
      if (weekDesk.open) return;
      if (appState.currentRunToken !== startRunToken || appState.localResetGeneration !== startResetGen) return;
      if (appState.activeModal !== startModal || appState.activeComic !== startComic || appState.activeTour !== startTour) return;
      if (document.querySelector('dialog[open]')) return;
      if (!appState.openWeekDeskFn) {
        appState.openWeekDeskFn = mod.createDesk(weekDesk, t, escapeHtml, () => soundEngine.playClick(), (chosen) => coord.switchLocale(chosen));
      }
      const curS = kernel.S;
      if (!curS || !isMainCampaignState(curS) || curS.campaignStart > 1 || appState.activeDuelChallenge) return;
      appState.openWeekDeskFn(curS, formatUnit(appState.currentLocale, 'hour', curS.hoursLeft), button, item);
      coord.syncAudioMood();
    };
    if (appState.deskMod) {
      launch(appState.deskMod);
    } else {
      appState.lazyInFlight.add('desk');
      coord.loadDeskMod().then((mod) => {
        appState.lazyInFlight.delete('desk');
        appState.deskPrefetchFailed = false;
        launch(mod);
      }).catch(() => {
        appState.lazyInFlight.delete('desk');
        if (appState.currentRunToken === startRunToken && appState.localResetGeneration === startResetGen) {
          coord.showLazyLoadErrorToast(() => showWeekDesk(button, item));
        }
      });
    }
  }

  function clearEndFallbackState() {
    if (!ui.end) return;
    delete ui.end.dataset.fallback;
    ui.end.querySelector('#end-fallback-modes-btn')?.remove();
    ui.end.querySelector('#end-fallback-retry-btn')?.remove();
    for (const el of ui.end.querySelectorAll('[data-fallback-hidden]')) {
      el.hidden = false;
      delete el.dataset.fallbackHidden;
    }
    for (const el of [$('#plan-fold'), ui.endRankStamp, ui.endHeadMetrics, ui.tally, ui.endDebrief]) {
      if (el) el.hidden = false;
    }
  }

  function renderEndFallbackModal(view, onRetryLoad) {
    if (!ui.end || !view) return;
    clearEndFallbackState();
    const won = view.status === 'won';
    const isBoss = Boolean(view.boss && view.boss.active);
    const isDaily = Boolean(view.daily && view.daily.active);
    const isRun = Boolean(view.run && view.run.active);
    const overtimeStopped = Boolean(isRun && !won && (view.run.overtimeStopped || view.run.victoryLocked));
    const effectiveWin = won || overtimeStopped;
    const isCampaign = !isBoss && !isDaily && !isRun;

    ui.end.dataset.fallback = '1';
    ui.end.classList.toggle('lost', !effectiveWin);
    if (ui.endSeal) {
      ui.endSeal.textContent = isRun && overtimeStopped
        ? t('runEndSealOvertimeStop', { n: view.run.day || 1 })
        : effectiveWin
          ? t('endSealCampaignWon')
          : t('endSealStageLost', { n: (view.campaign && view.campaign.stageNum) || 1 });
    }
    if (ui.endTitle) {
      ui.endTitle.textContent = isBoss
        ? t(won ? 'bossEndWinTitle' : 'bossEndLoseTitle')
        : isDaily
          ? t(won ? 'dailyWonTitle' : 'dailyLostTitle', { n: view.daily.dayNumber || 1 })
          : isRun
            ? (won ? t('runWonTitle') : (overtimeStopped ? t('runOvertimeStopTitle', { n: view.run.day || 1 }) : t('runLostTitle')))
            : t(won ? 'wonTitle' : 'lostTitle');
    }
    if (ui.endCause) {
      ui.endCause.textContent = t('endFallbackOfflineNote');
    }
    const hideEls = [
      $('#plan-fold'),
      ui.endArchetype,
      ui.endRankStamp,
      ui.endHeadMetrics,
      ui.bossCertBox,
      ui.endDuelVerdict,
      ui.endRankBreakdown,
      ui.endFacts,
      $('#end-desk'),
      ui.endTrophiesBox,
      $('#next-modes'),
      ui.endTeamFates,
      ui.tally,
      ui.endViralBar,
      ui.dailyShareBox,
      ui.endWorkflowBox,
      ui.endDebrief,
      ui.endScrollHint,
      ui.endCodexBtn,
      ui.watchEpilogueBtn,
      ui.endDailyBtn,
      ui.endArchiveBtn,
      ui.endFreeRunBtn,
      ui.endSameSeedBtn,
      ui.endResumeCampaignBtn,
      ui.endBossBtn,
      ui.endBossHardcoreBtn,
    ];
    for (const el of hideEls) {
      if (el) {
        if (!el.hidden) el.dataset.fallbackHidden = '1';
        el.hidden = true;
      }
    }
    if (ui.retryLevelBtn) {
      ui.retryLevelBtn.hidden = !(isCampaign && !won);
      if (isCampaign && !won) {
        ui.retryLevelBtn.textContent = t('retryStageBtn', { n: view.campaign.stageNum || 1 });
      }
    }
    if (ui.restartBtn) {
      ui.restartBtn.hidden = false;
      ui.restartBtn.textContent = isBoss
        ? t('bossEndReplayBtn')
        : isDaily
          ? t('dailyReplayBtn')
          : isRun
            ? t('runNewSeedBtn')
            : t(won ? 'endNewWeekShortBtn' : 'startCampaignBtn');
    }
    const primaryBar = ui.end.querySelector('.end-actions-primary');
    if (primaryBar) {
      const modesBtn = document.createElement('button');
      modesBtn.type = 'button';
      modesBtn.id = 'end-fallback-modes-btn';
      modesBtn.className = 'ga-button';
      modesBtn.textContent = t('endFallbackSwitchModeBtn');
      modesBtn.addEventListener('click', () => {
        soundEngine.playClick();
        setModal('modes');
      });
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.id = 'end-fallback-retry-btn';
      retryBtn.className = 'ga-button';
      retryBtn.textContent = t('endFallbackRetryBtn');
      retryBtn.addEventListener('click', () => {
        soundEngine.playClick();
        if (typeof onRetryLoad === 'function') onRetryLoad();
      });
      primaryBar.prepend(modesBtn, retryBtn);
    }
    ui.end.hidden = false;
    ui.modalBackdrop.hidden = false;
    appState.endWasVisible = true;
    coord.hideCardInfo();
    syncDialogFocusAndInert();
  }

  function getLazyModulePrefetchLoaders() {
    const mode = kernel.S ? GAME_RULES.resolveMode(kernel.S) : 'campaign';
    if (mode === 'campaign') {
      return [coord.loadModesUi, coord.loadEndUi, coord.loadWorkshopUi, coord.loadDeskMod];
    }
    // Free Run, Daily Grill, and Dark Matt never open Ship Week workshops or the Week Desk.
    return [coord.loadModesUi, coord.loadEndUi];
  }

  function scheduleLazyModulePrefetch() {
    if (appState.standaloneCodex || appState.fastMode) return;
    if (typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData) return;
    const startAfterDelay = () => {
      if (appState.standaloneCodex || appState.fastMode) return;
      if (typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData) return;
      const runNext = (idx) => {
        if (appState.standaloneCodex || appState.fastMode) return;
        if (typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData) return;
        const loaders = getLazyModulePrefetchLoaders();
        if (idx >= loaders.length) return;
        const scheduleIdle = typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
          ? (cb) => window.requestIdleCallback(cb, { timeout: 2500 })
          : (cb) => setTimeout(cb, 120);
        scheduleIdle(() => {
          const activeLoaders = getLazyModulePrefetchLoaders();
          if (idx >= activeLoaders.length) return;
          Promise.resolve().then(() => activeLoaders[idx]()).catch(() => {}).finally(() => {
            runNext(idx + 1);
          });
        });
      };
      setTimeout(() => runNext(0), 3000);
    };
    if (typeof document !== 'undefined' && document.readyState !== 'complete' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('load', startAfterDelay, { once: true });
      return;
    }
    startAfterDelay();
  }

  function bindListeners() {
    window.__GA_REPLAY_SCENE__ = (detail) => openSceneReplay(detail || {});
    ui.modesClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    for (const root of [ui.guide, ui.codexModal, ui.comicsModal, ui.debriefBody, ui.endDebrief]) {
      root.addEventListener('click', ev => {
        const button = ev.target.closest('button[data-book], button[data-compare], button[data-axis], button[data-viewed]');
        if (!button) return;
        soundEngine.playClick();
        const { book: destination, compare, axis } = button.dataset;
        if (destination) followBookLink(destination, button);
        else if (button.dataset.viewed) {
          appState.onlyViewed = button.dataset.viewed === 'read';
          renderCodexModal();
          $('#book-page [data-viewed][aria-pressed=true]').focus();
        } else if (compare) {
          appState.bookPage = compare;
          renderCodexModal();
          $('#book-page').querySelector('[data-compare][aria-pressed="true"]').focus();
        } else {
          appState.bookAxis = Number(axis);
          $('#book-page .book-matrix').dataset.criterion = axis;
          $('#book-page').querySelectorAll('[data-axis]').forEach(el => el.setAttribute('aria-pressed', String(el === button)));
        }
      });
    }
    ui.codexModal.addEventListener('click', (ev) => {
      const fmtBtn = ev.target.closest('[data-prompt-format]');
      if (fmtBtn) {
        const nextFmt = fmtBtn.dataset.promptFormat === 'slash' ? 'slash' : 'plain';
        if (appState.codexPromptFormat !== nextFmt) {
          soundEngine.playClick();
          appState.codexPromptFormat = nextFmt;
          renderCodexModal();
        }
        return;
      }
      const chipBtn = ev.target.closest('[data-symptom-query]');
      if (chipBtn) {
        soundEngine.playClick();
        const nextQ = chipBtn.dataset.symptomQuery || '';
        const same = ui.codexSearch.value.trim().toLowerCase() === nextQ.toLowerCase();
        ui.codexSearch.value = same ? '' : nextQ;
        if (!same) {
          if (appState.codexSeen.size === 0) ui.codexShowAll.checked = true;
          const codexPolicy = appState.standaloneCodex
            ? MODE_POLICIES.ship_week_v3
            : (kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v3);
          const codex = getCodex(appState.currentLocale, codexPolicy);
          if (appState.codexActiveCategory !== 'all'
            && searchCodexCards(codex.cards, nextQ, { category: appState.codexActiveCategory }).length === 0) {
            appState.codexActiveCategory = 'all';
          }
        }
        ui.codexScroll.scrollTop = 0;
        renderCodexModal();
      }
    });
    ui.codexClose.addEventListener('click', () => { soundEngine.playClick(); backInBook(); });
    ui.codexDoneBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    ui.codexComicsBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('comics'); });
    $('#codex-guide-btn').addEventListener('click', ev => { soundEngine.playClick(); followBookLink('guide', ev.currentTarget); });
    ui.codexShowAll.addEventListener('change', () => {
      soundEngine.playClick();
      ui.codexScroll.scrollTop = 0;
      renderCodexModal();
    });
    ui.codexSearch.addEventListener('input', (ev) => {
      if (ev && ev.isComposing) return;
      if (ui.codexSearch.value.trim() && appState.codexSeen.size === 0) ui.codexShowAll.checked = true;
      ui.codexScroll.scrollTop = 0;
      renderCodexModal();
    });
    ui.codexSearch.addEventListener('compositionend', () => {
      if (ui.codexSearch.value.trim() && appState.codexSeen.size === 0) ui.codexShowAll.checked = true;
      ui.codexScroll.scrollTop = 0;
      renderCodexModal();
    });
    ui.codexSearch.addEventListener('keydown', (ev) => {
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === 'Escape' && ui.codexSearch.value) {
        ev.preventDefault();
        ev.stopPropagation();
        ui.codexSearch.value = '';
        ui.codexSearch.dispatchEvent(new Event('input'));
      }
    });
    ui.codexGrid.addEventListener('toggle', (ev) => {
      const example = ev.target;
      if (example.open && example.classList.contains('codex-example') && !ui.codexModal.hidden) {
        example.scrollIntoView({ block: example.offsetHeight > ui.codexScroll.clientHeight ? 'start' : 'nearest' });
      }
    }, true);
    ui.dailyShareCopyBtn.addEventListener('click', async () => {
      soundEngine.playClick();
      const startResetGen = appState.localResetGeneration;
      const startRunToken = appState.currentRunToken;
      const txt = ui.dailyShareCopyBtn.dataset.shareText || ui.dailySharePreview.textContent || '';
      const ok = await copyToClipboard(txt);
      if (startResetGen !== appState.localResetGeneration || startRunToken !== appState.currentRunToken || coord.isResetGenerationStale()) return;
      if (ok) {
        ui.dailyShareCopyBtn.textContent = t('dailyShareCopied');
      } else {
        selectElementText(ui.dailySharePreview);
        ui.dailyShareCopyBtn.textContent = t('copyFailedBtn');
      }
      setTimeout(() => {
        if (startResetGen === appState.localResetGeneration && startRunToken === appState.currentRunToken) {
          ui.dailyShareCopyBtn.textContent = t('dailyShareCopyBtn');
        }
      }, 2400);
    });
    ui.comicPanels.addEventListener('click', () => advanceComicPanel(1));
    ui.comicPrev.addEventListener('click', () => advanceComicPanel(-1));
    ui.comicNext.addEventListener('click', () => advanceComicPanel(1));
    ui.comicSkip.addEventListener('click', () => { soundEngine.playClick(); closeComicStrip(); });
    ui.menuClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    ui.resumeBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    if (ui.menuModesBtn) ui.menuModesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('modes'); });
    ui.menuLevelsBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('levels'); });
    ui.menuCodexBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('codex'); });
    if (ui.menuTrophiesBtn) ui.menuTrophiesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('trophies'); });
    if (ui.modesTrophiesBtn) ui.modesTrophiesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('trophies'); });
    if (ui.menuGuideBtn) ui.menuGuideBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('guide'); });
    if (ui.trophiesClose) ui.trophiesClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    if (ui.comicsClose) ui.comicsClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    if (ui.levelsClose) ui.levelsClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    if (ui.endScrollHint) {
      ui.endScrollHint.addEventListener('click', () => {
        scrollContainerByStep(ui.endBodyScroll, coord.updateEndScrollHint);
      });
    }
    if (ui.endDuelNickInput) {
      ui.endDuelNickInput.addEventListener('input', () => {
        coord.saveMeta({ duelNickname: ui.endDuelNickInput.value }, { allowIsolated: true });
        const S = kernel.S;
        if (S && S.daily && S.daily.active && G.status() === 'won' && ui.dailySharePreview && ui.dailyShareCopyBtn) {
          const view = getViewModel(S, appState.currentLocale);
          const url = coord.buildDuelUrl(view);
          const refreshed = GAME_RULES.buildDailyShareText(S, url, appState.currentLocale);
          ui.dailySharePreview.textContent = refreshed;
          ui.dailyShareCopyBtn.dataset.shareText = refreshed;
        }
      });
    }
    if (ui.endSharePngBtn) {
      ui.endSharePngBtn.addEventListener('click', async () => {
        soundEngine.playClick();
        const startResetGen = appState.localResetGeneration;
        const startRunToken = appState.currentRunToken;
        const view = getViewModel(kernel.S, appState.currentLocale);
        const pass = buildReleasePassData(view, appState.currentLocale, {
          equippedBadge: appState.meta.equippedBadge || null,
          goldenBot: Boolean(appState.meta.goldenBot && coord.hasTrophy('survived_vibecode')),
        });
        const res = await coord.generateAndShareResultPng(view);
        if (startResetGen !== appState.localResetGeneration || startRunToken !== appState.currentRunToken || coord.isResetGenerationStale()) return;
        if (res === 'shared' || res === 'downloaded') {
          ui.endSharePngBtn.textContent = pass.readyStatus;
          setTimeout(() => {
            if (startResetGen === appState.localResetGeneration && startRunToken === appState.currentRunToken) {
              ui.endSharePngBtn.textContent = t('sharePngBtn');
            }
          }, 2200);
        } else if (res === 'failed') {
          ui.endSharePngBtn.textContent = pass.failedStatus;
          setTimeout(() => {
            if (startResetGen === appState.localResetGeneration && startRunToken === appState.currentRunToken) {
              ui.endSharePngBtn.textContent = t('sharePngBtn');
            }
          }, 2200);
        }
      });
    }
    if (ui.endDuelBtn) {
      ui.endDuelBtn.addEventListener('click', async () => {
        soundEngine.playClick();
        const startResetGen = appState.localResetGeneration;
        const startRunToken = appState.currentRunToken;
        const view = getViewModel(kernel.S, appState.currentLocale);
        const url = coord.buildDuelUrl(view);
        const shareText = buildDuelShareText(view, url, appState.currentLocale);
        const ok = await copyToClipboard(shareText);
        if (startResetGen !== appState.localResetGeneration || startRunToken !== appState.currentRunToken || coord.isResetGenerationStale()) return;
        ui.endDuelBtn.textContent = ok ? t('duelChallengeCopied') : t('copyFailedBtn');
        setTimeout(() => {
          if (startResetGen === appState.localResetGeneration && startRunToken === appState.currentRunToken) {
            ui.endDuelBtn.textContent = t('duelChallengeBtn');
          }
        }, 2400);
      });
    }
    ui.menuComicsBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('comics'); });
    ui.resetBtn.addEventListener('click', () => {
      soundEngine.playClick();
      coord.guardIsolatedLeave(() => coord.requestFreshCampaign((kernel.S ? kernel.S.seed : appState.initialSeed) + 1));
    });
    if (ui.menuResetAllBtn) {
      ui.menuResetAllBtn.addEventListener('click', () => {
        soundEngine.playClick();
        if (!appState.resetAllArmed) {
          appState.resetAllArmed = true;
          coord.syncResetAllBtn();
          appState.resetAllArmTimer = setTimeout(() => { coord.disarmResetAll(); }, 5000);
          return;
        }
        coord.resetAllProgress();
      });
    }
    ui.resumeCampaignBtn.addEventListener('click', () => {
      soundEngine.playClick();
      coord.guardIsolatedLeave(() => { coord.resumeSavedCampaign(); });
    });
    ui.startCampaignBtn.addEventListener('click', () => {
      soundEngine.playClick();
      coord.guardIsolatedLeave(() => { coord.requestFreshCampaign((kernel.S ? kernel.S.seed : appState.initialSeed) + 1); });
    });
    ui.guideCodexBtn.addEventListener('click', () => { soundEngine.playClick(); followBookLink('catalog', ui.guideCodexBtn); });
    ui.guideClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    if (ui.guideHeaderClose) {
      ui.guideHeaderClose.addEventListener('click', () => { soundEngine.playClick(); backInBook(); });
    }
    ui.guideTourBtn.addEventListener('click', () => { soundEngine.playClick(); coord.startSpotlightTour(); });
    if (ui.guideTabQuick && ui.guideTabRef) {
      ui.guideTabQuick.addEventListener('click', () => { soundEngine.playClick(); setGuideTab('quick'); });
      ui.guideTabRef.addEventListener('click', () => { soundEngine.playClick(); setGuideTab('ref'); });
      const handleGuideTabKey = (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          soundEngine.playClick();
          setGuideTab(appState.activeGuideTab === 'quick' ? 'ref' : 'quick', { focus: true });
        } else if (e.key === 'Home') {
          e.preventDefault();
          soundEngine.playClick();
          setGuideTab('quick', { focus: true });
        } else if (e.key === 'End') {
          e.preventDefault();
          soundEngine.playClick();
          setGuideTab('ref', { focus: true });
        }
      };
      ui.guideTabQuick.addEventListener('keydown', handleGuideTabKey);
      ui.guideTabRef.addEventListener('keydown', handleGuideTabKey);
    }
    journal.addEventListener('close', () => {
      const restoreEl = appState.journalOpener;
      appState.journalMode = null;
      appState.journalOpener = null;
      journal.dataset.mode = '';
      restoreJournalOpener(restoreEl);
      coord.syncAudioMood();
    });
    coord.bindNativeDialogAudioSync(journal);
    for (const el of [ui.missionScalePill, ui.missionDetails]) el.addEventListener('click', event => {
      if (!kernel.S || !getModePolicy(kernel.S).projectHistory) return;
      if (el === ui.missionDetails && ui.missionScalePill && ui.missionScalePill.offsetWidth > 0) return;
      event.stopImmediatePropagation();
      openProjectDetails({ opener: el });
    }, true);
    if (ui.missionBriefBtn) {
      ui.missionBriefBtn.addEventListener('click', () => {
        soundEngine.playClick();
        openProjectDetails({ opener: ui.missionBriefBtn });
      });
    }
    if (ui.missionSceneBtn) {
      ui.missionSceneBtn.addEventListener('click', () => {
        if (!kernel.S || !getModePolicy(kernel.S).projectHistory) return;
        soundEngine.playClick();
        const view = getViewModel(kernel.S, appState.currentLocale);
        const stageNum = view.campaign?.stageNum || kernel.S.mission?.num || 1;
        const sceneIds = view.project?.dossier?.sceneIds || [];
        openSceneReplay({ stageNum, sceneId: view.project?.openerScene?.id || sceneIds[0] || null, sceneIds, opener: ui.missionSceneBtn });
      });
    }
    if (ui.sceneOkBtn) {
      ui.sceneOkBtn.addEventListener('click', () => { soundEngine.playClick(); closeSceneModal(); });
    }
    if (ui.sceneCloseX) {
      ui.sceneCloseX.addEventListener('click', () => { soundEngine.playClick(); closeSceneModal(); });
    }
    if (ui.sceneLocaleBtn) {
      ui.sceneLocaleBtn.addEventListener('click', coord.handleLocaleButtonClick);
    }
    $('#project-close').onclick = () => closeProjectJournal();
    if (journalOkBtn) journalOkBtn.onclick = () => closeProjectJournal();
    if (journalLocaleBtn) {
      journalLocaleBtn.onclick = coord.handleLocaleButtonClick;
    }
    for (const tabBtn of [journalTabDossier, journalTabWeek].filter(Boolean)) {
      tabBtn.addEventListener('click', () => activateDossierTab(tabBtn.dataset.dossierTab));
    }
    if (journalTabsBar) {
      journalTabsBar.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        const tabs = [journalTabDossier, journalTabWeek].filter(Boolean);
        const idx = tabs.indexOf(document.activeElement);
        if (idx === -1) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          let nextIdx = idx;
          if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = tabs.length - 1;
          activateDossierTab(tabs[nextIdx].dataset.dossierTab, { focusTab: true });
        }
      });
    }
    if (typeof MutationObserver === 'function' && document.body) {
      const workshopBodyObserver = new MutationObserver((mutations) => {
        let workshopChanged = false;
        for (const mut of mutations) {
          for (const node of mut.addedNodes) {
            if (node && node.id === 'workshop') {
              coord.bindNativeDialogAudioSync(node);
              workshopChanged = true;
            }
          }
          for (const node of mut.removedNodes) {
            if (node && node.id === 'workshop') {
              workshopChanged = true;
            }
          }
        }
        if (workshopChanged) coord.syncAudioMood();
      });
      workshopBodyObserver.observe(document.body, { childList: true });
    }
    for (const button of document.querySelectorAll('.desk-open')) {
      button.addEventListener('click', () => showWeekDesk(button));
    }
    ui.debriefClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
    if (ui.retroDebriefBtn) {
      ui.retroDebriefBtn.addEventListener('click', () => {
        soundEngine.playClick();
        appState.debriefModalSource = 'stage';
        setModal('debrief');
      });
    }
    if (ui.transitionDebriefBtn) {
      ui.transitionDebriefBtn.addEventListener('click', () => {
        soundEngine.playClick();
        appState.debriefModalSource = 'last-stage';
        setModal('debrief');
      });
    }
    ui.confirmNo.addEventListener('click', () => { soundEngine.playClick(); appState.pendingConfirm = null; setModal(null); });
    ui.confirmYes.addEventListener('click', () => {
      soundEngine.playClick();
      const pending = appState.pendingConfirm;
      appState.pendingConfirm = null;
      setModal(null);
      if (typeof pending === 'function') pending();
      else if (pending && typeof pending.run === 'function') pending.run();
    });
    ui.watchEpilogueBtn.addEventListener('click', () => {
      soundEngine.playClick();
      const view = getViewModel(kernel.S, appState.currentLocale);
      if (view.boss && view.boss.active) {
        openComicStrip('strip_boss_matt_twist', { isRewatch: true });
        return;
      }
      const arch = view.campaign.epilogue ? view.campaign.epilogue.id : 'architect';
      openComicStrip('strip_victory_epilogue', { archetypeId: arch, isRewatch: true });
    });
    $('#skip-cards').addEventListener('click', () => {
      const target =
        (!ui.runMapPanel?.hidden && ui.runMapPanel.querySelector('.run-node-btn:not(:disabled), button:not(:disabled)'))
        || (!ui.bossArena?.hidden && ui.bossArena.querySelector('.boss-move-btn:not(:disabled), button:not(:disabled)'))
        || $('#hand-cards .playing-card:not(:disabled)')
        || $('#boundary-controls button:not(:disabled)');
      if (target) {
        target.focus();
        if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' });
      }
    });
    $('#copy-diagnostics').addEventListener('click', async () => {
      const S = kernel.S;
      const report = JSON.stringify({
        version: BUILD_ID, mode: GAME_RULES.resolveMode(S), stage: S.mission.num,
        seed: Number(S.seed), language: appState.currentLocale, viewport: [innerWidth, innerHeight],
      });
      $('#diagnostic-result').textContent = await copyToClipboard(report) ? t('diagnosticDone') : report;
    });
    $('#retry-deadline').addEventListener('click', () => {
      setModal(null);
      coord.retryCurrentStage();
    });
    ui.panelRules.addEventListener('scroll', updateGuideScrollHint);
    if (ui.guide) {
      ui.guide.addEventListener('toggle', () => {
        requestAnimationFrame(updateGuideScrollHint);
      }, true);
    }
    if (ui.guideScrollHint) {
      ui.guideScrollHint.addEventListener('click', () => {
        scrollContainerByStep(ui.panelRules, updateGuideScrollHint);
      });
    }
    ui.modalBackdrop.addEventListener('click', () => {
      if (appState.activeModal === 'debrief' && appState.debriefModalSource === 'transition') return;
      if (appState.activeModal) {
        if (appState.activeModal === 'confirm') appState.pendingConfirm = null;
        soundEngine.playClick();
        setModal(null);
      }
    });
  }

  return {
    addStageReview,
    advanceComicPanel,
    applyConfirmModalCopy,
    backInBook,
    buildComicPanels,
    clearEndFallbackState,
    closeComicStrip,
    closeProjectJournal,
    closeSceneModal,
    followBookLink,
    getActiveDialogEl,
    getFocusableIn,
    hasBlockingModalOpen,
    journal,
    maybeOpenPayoffScene,
    maybeOpenSceneForCurrentState,
    maybeOpenStripForCurrentState,
    openComicStrip,
    openConfirmModal,
    openProjectDetails,
    openSceneModal,
    openSceneReplay,
    renderBookPages,
    renderBossArena,
    renderCodexModal,
    renderComicOverlay,
    renderComicsModal,
    renderDebriefInto,
    renderEndFallbackModal,
    renderGlossaryChoiceModal,
    renderLevelsModal,
    renderReviewChoiceModal,
    getEquippedBadgeLabel,
    renderSceneModal,
    renderStageResult,
    renderTomorrowPlanInto,
    renderTrophiesModal,
    renderWayfinderChoiceModal,
    resultReplayKey,
    scheduleLazyModulePrefetch,
    sessionChange,
    setDisclosurePillText,
    setGuideTab,
    setJournalChrome,
    setModal,
    showBookPage,
    showWeekDesk,
    syncDeskShortcutBadge,
    syncDialogFocusAndInert,
    syncGuideCurrentRoute,
    syncGuideForPolicy,
    updateGuideScrollHint,
    weekDesk,
    bindListeners,
  };
}
