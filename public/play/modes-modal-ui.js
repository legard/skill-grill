// Modes modal (#modes-modal), Persona picker & details, Daily Grill / 7-day Archive UI,
// and mode launch/entry helpers. Zero circular imports with main.js.

import { PERSONAS } from './rules.js';
import { buildDailyArchiveEntries, getDailyInfo, normalizeDailyDate } from './scenarios.js';
import { formatDate, formatUnit } from './i18n/plural.js';

export const PERSONA_AVATARS = {
  default: 'assets/characters/bot-smart.webp',
  denis: 'assets/characters/denis-cocky.webp',
  matt: 'assets/characters/matt-calm.webp',
  lena: 'assets/characters/lena-pitch.webp',
};

export function openDailyArchiveInModes(ctx) {
  const { setModal } = ctx;
  setModal('modes');
  requestAnimationFrame(() => {
    const archiveEl = document.getElementById('modes-daily-archive');
    if (archiveEl) {
      archiveEl.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const firstChip = archiveEl.querySelector('.archive-day-btn');
      if (firstChip && typeof firstChip.focus === 'function') firstChip.focus();
    }
  });
}

export function openFreeRunEntry(ctx) {
  const { ui, isPersonaUnlocked, setPreviewPersonaId, setModal, startFreeRun } = ctx;
  const unlockedCount = PERSONAS.filter((p) => isPersonaUnlocked(p)).length;
  if (unlockedCount >= 2) {
    setPreviewPersonaId(null);
    setModal('modes');
    const runCard = ui.modesGrid && ui.modesGrid.querySelector('.mode-run');
    if (runCard) {
      runCard.classList.add('is-focused');
      runCard.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const playBtn = runCard.querySelector('.mode-run-play-btn');
      if (playBtn) playBtn.focus({ preventScroll: true });
    }
    return;
  }
  startFreeRun();
}

export function renderModesModal(view, { focusPersonaId = null } = {}, ctx) {
  const {
    ui,
    t,
    escapeHtml,
    currentLocale,
    meta,
    runRecord,
    dailyHistory,
    clearedStages,
    isolatedSession,
    initialSeed,
    soundEngine,
    getKernelState,
    getGameStatus,
    getCurrentView,
    getPreviewPersonaId,
    setPreviewPersonaId,
    getTodayDateStr,
    refreshDailyStreakForToday,
    loadSavedCampaign,
    loadSavedFreeRun,
    loadSavedDaily,
    hasTrophy,
    isPersonaUnlocked,
    saveMeta,
    setModal,
    guardIsolatedLeave,
    openConfirmModal,
    resumeSavedCampaign,
    startFreshCampaign,
    resumeSavedFreeRun,
    startFreeRun,
    resumeSavedDaily,
    startDailyGrill,
    startBossFight,
  } = ctx;

  refreshDailyStreakForToday();
  const today = getTodayDateStr();
  const dailyInfo = getDailyInfo(today, currentLocale);
  const inDaily = Boolean(view.daily && view.daily.active);
  const inRun = Boolean(view.run && view.run.active);
  const inBoss = Boolean(view.boss && view.boss.active);
  const inCampaign = !inDaily && !inRun && !inBoss;
  const saved = loadSavedCampaign();
  const savedRun = loadSavedFreeRun();
  const savedDaily = loadSavedDaily(today);
  const isPlaying = getGameStatus() === 'playing';
  const S = getKernelState();
  const inPersonalRun = Boolean(inRun && !isolatedSession && isPlaying);
  const inPersonalDaily = Boolean(
    inDaily
    && !isolatedSession
    && isPlaying
    && S
    && S.daily
    && normalizeDailyDate(S.daily.dateStr) === today
  );

  const runStateRef = inPersonalRun ? S : (savedRun ? savedRun.state : null);
  const hasActiveOrSavedRun = Boolean(runStateRef);
  const runDayNum = runStateRef && runStateRef.run ? (runStateRef.run.day || 1) : 1;
  const runHasProgress = Boolean(
    runStateRef
    && (
      runStateRef.turn > 0
      || runStateRef.stagesCleared > 0
      || runDayNum > 1
      || (runStateRef.run && (runStateRef.run.phase !== 'map' || (Array.isArray(runStateRef.run.completedNodes) && runStateRef.run.completedNodes.length > 0)))
    )
  );

  const dailyStateRef = inPersonalDaily ? S : (savedDaily ? savedDaily.state : null);
  const hasActiveOrSavedDaily = Boolean(dailyStateRef);
  const dailyStageNum = dailyStateRef ? Math.min((dailyStateRef.stage || 0) + 1, dailyStateRef.totalStages || 2) : 1;
  const dailyHasProgress = Boolean(dailyStateRef && (dailyStateRef.turn > 0 || dailyStateRef.stagesCleared > 0));

  ui.modesGrid.innerHTML = '';

  const cards = [
    {
      cls: 'mode-campaign',
      headerArt: 'assets/cutscenes/strip_act1_open-p1.webp',
      active: inCampaign,
      badge: t('modesCampaignBadge'),
      title: t('modesCampaignTitle'),
      desc: t('modesCampaignDesc'),
      meta: saved
        ? t('modesCampaignMetaSaved', { n: saved.state.mission.num })
        : t('modesCampaignMetaCleared', { n: clearedStages.size }),
      btnText: saved && !inCampaign ? t('resumeCampaignBtn', { n: saved.state.mission.num }) : t('modesPlayCampaign'),
      onClick: () => {
        if (inCampaign && !isolatedSession) {
          setModal(null);
          return;
        }
        guardIsolatedLeave(() => {
          setModal(null);
          if (!resumeSavedCampaign()) startFreshCampaign(initialSeed);
        });
      },
    },
    {
      cls: 'mode-run',
      headerArt: 'assets/cutscenes/strip_act3_wayfinder-p1.webp',
      active: inRun,
      badge: t('modesRunBadge'),
      title: t('modesRunTitle'),
      desc: t('modesRunDesc'),
      meta: runRecord.bestDays > 0
        ? t('modesRunMetaRecord', { days: formatUnit(currentLocale, 'day', runRecord.bestDays), seed: runRecord.bestSeed })
        : t('modesRunMetaDefault'),
      btnText: hasActiveOrSavedRun ? t('modesContinueRun', { n: runDayNum }) : t('modesPlayRun'),
      btnAction: hasActiveOrSavedRun ? 'continue-run' : 'start-run',
      onClick: () => {
        if (hasActiveOrSavedRun) {
          if (inPersonalRun) {
            setModal(null);
            return;
          }
          guardIsolatedLeave(() => {
            setModal(null);
            if (!resumeSavedFreeRun()) startFreeRun();
          });
          return;
        }
        guardIsolatedLeave(() => startFreeRun());
      },
      secondaryBtn: hasActiveOrSavedRun ? {
        text: t('modesStartNewBtn'),
        action: 'new-run',
        onClick: () => {
          if (runHasProgress) {
            openConfirmModal({
              titleKey: 'confirmRunTitle',
              textKey: 'confirmNewRun',
              textParams: { n: runDayNum },
              yesKey: 'confirmYes',
              noKey: 'confirmStay',
              run: () => startFreeRun(),
            });
            return;
          }
          guardIsolatedLeave(() => startFreeRun());
        },
      } : null,
    },
    {
      cls: 'mode-daily',
      headerArt: 'assets/cutscenes/strip_friday_boss-p1.webp',
      active: inDaily,
      badge: t('modesDailyBadge', { n: dailyInfo.dayNumber, date: formatDate(currentLocale, today, { month: 'short', day: 'numeric' }) }),
      title: t('modesDailyTitle'),
      desc: t('modesDailyDesc', { date: formatDate(currentLocale, today) }),
      meta: dailyHistory.streak > 0
        ? `${t('modesDailyMetaMod', { mod: dailyInfo.modifier.title })} · ${t('modesDailyMetaStreak', { days: formatUnit(currentLocale, 'day', dailyHistory.streak), wins: dailyHistory.wins })}`
        : `${t('modesDailyMetaMod', { mod: dailyInfo.modifier.title })} · ${t('modesDailyMetaWins', { wins: dailyHistory.wins })}`,
      modDesc: dailyInfo.modifier.desc || '',
      streakLegend: t('modesDailyStreakLegend'),
      btnText: hasActiveOrSavedDaily ? t('modesContinueDaily', { n: dailyStageNum }) : t('modesPlayDaily'),
      btnAction: hasActiveOrSavedDaily ? 'continue-daily' : 'start-daily',
      onClick: () => {
        const liveToday = getTodayDateStr();
        if (liveToday !== today) {
          renderModesModal(getCurrentView(), {}, ctx);
          return;
        }
        if (hasActiveOrSavedDaily) {
          if (inPersonalDaily) {
            setModal(null);
            return;
          }
          guardIsolatedLeave(() => {
            const confirmToday = getTodayDateStr();
            if (confirmToday !== today) {
              setModal('modes');
              return;
            }
            setModal(null);
            if (!resumeSavedDaily(confirmToday)) startDailyGrill(confirmToday);
          });
          return;
        }
        guardIsolatedLeave(() => {
          const confirmToday = getTodayDateStr();
          if (confirmToday !== today) {
            setModal('modes');
            return;
          }
          startDailyGrill(confirmToday);
        });
      },
      secondaryBtn: hasActiveOrSavedDaily ? {
        text: t('modesStartNewBtn'),
        action: 'new-daily',
        onClick: () => {
          const liveToday = getTodayDateStr();
          if (liveToday !== today) {
            renderModesModal(getCurrentView(), {}, ctx);
            return;
          }
          if (dailyHasProgress) {
            openConfirmModal({
              titleKey: 'confirmDailyTitle',
              textKey: 'confirmNewDaily',
              textParams: { n: dailyStageNum },
              yesKey: 'confirmYes',
              noKey: 'confirmStay',
              run: () => {
                const confirmToday = getTodayDateStr();
                if (confirmToday !== today) {
                  setModal('modes');
                  return;
                }
                startDailyGrill(confirmToday);
              },
            });
            return;
          }
          guardIsolatedLeave(() => {
            const confirmToday = getTodayDateStr();
            if (confirmToday !== today) {
              setModal('modes');
              return;
            }
            startDailyGrill(confirmToday);
          });
        },
      } : null,
    },
  ];

  if (meta.campaignRunCount > 0 || meta.bossDefeated || inBoss) {
    cards.push({
      cls: 'mode-boss',
      headerArt: 'assets/cutscenes/strip_boss_matt_intro-p1.webp',
      active: inBoss,
      badge: t('boss_modes_badge'),
      title: t('boss_modes_title'),
      desc: t('modesBossDesc'),
      meta: t(meta.bossDefeated ? 'boss_modes_meta_defeated' : 'boss_modes_meta_default'),
      btnText: t('modesPlayBoss'),
      onClick: () => guardIsolatedLeave(() => startBossFight()),
    });
  }

  for (const c of cards) {
    const el = document.createElement('article');
    el.className = `mode-card ${c.cls}${c.active ? ' is-active' : ''}`;
    el.innerHTML =
      `<div class="mode-card-cover">`
      + `<img class="mode-card-cover-img" src="${escapeHtml(c.headerArt)}" alt="" loading="lazy" decoding="async" width="768" height="432">`
      + `<span class="mode-card-badge">${escapeHtml(c.badge)}</span>`
      + `</div>`
      + `<h3>${escapeHtml(c.title)}</h3>`
      + `<p>${escapeHtml(c.desc)}</p>`
      + `<div class="mode-card-meta">${escapeHtml(c.meta)}</div>`
      + (c.modDesc
        ? (c.cls === 'mode-daily'
          ? `<div class="mode-daily-mod-box">`
            + `<img class="mode-daily-mod-art" src="assets/run-map/daily_grill.webp" alt="" width="108" height="36" loading="lazy" decoding="async">`
            + `<div class="mode-card-mod-desc">${escapeHtml(c.modDesc)}</div>`
            + `</div>`
          : `<div class="mode-card-mod-desc">${escapeHtml(c.modDesc)}</div>`)
        : '')
      + (c.streakLegend ? `<div class="mode-card-legend">${escapeHtml(c.streakLegend)}</div>` : '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = c.cls === 'mode-run' ? 'ga-button mode-run-play-btn' : 'ga-button';
    if (c.cls === 'mode-daily') btn.dataset.primary = '';
    if (c.btnAction) btn.dataset.modeAction = c.btnAction;
    btn.textContent = c.btnText;
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      c.onClick();
    });

    // Persona selector + persistent 2-line Bonus/Tradeoff strip inside Run mode card
    if (c.cls === 'mode-run') {
      const pWrap = document.createElement('div');
      pWrap.className = 'persona-picker';
      const activePersona = PERSONAS.find((p) => p.id === meta.selectedPersona && isPersonaUnlocked(p)) || PERSONAS[0];
      const previewPersonaId = getPreviewPersonaId();
      const previewPersona = (previewPersonaId && PERSONAS.find((p) => p.id === previewPersonaId)) || activePersona;
      const previewIsLocked = !isPersonaUnlocked(previewPersona);
      for (const p of PERSONAS) {
        const unlocked = isPersonaUnlocked(p);
        const pName = t(`persona_${p.id}_name`);
        const pRole = t(`persona_${p.id}_role`);
        const pUnlockHint = t(`persona_${p.id}_unlockHint`);
        const isSelected = activePersona.id === p.id;
        const isPreviewing = previewPersona.id === p.id && !isSelected;
        const avatarSrc = PERSONA_AVATARS[p.id] || `assets/characters/${p.speaker}-${p.emotion}.webp`;
        const stampText = isSelected ? '✓' : (!unlocked ? '🔒' : '');
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.dataset.personaId = p.id;
        pb.className = `ga-button persona-btn${isSelected ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}${isPreviewing ? ' is-previewing' : ''}`;
        if (!unlocked) pb.dataset.locked = 'true';
        pb.setAttribute('aria-pressed', String(isSelected));
        pb.innerHTML =
          `<img class="pb-avatar" src="${escapeHtml(avatarSrc)}" alt="" loading="lazy" decoding="async" width="32" height="32">`
          + `<span class="pb-copy"><span class="pb-name">${escapeHtml(pName)}</span><span class="pb-sub">${escapeHtml(unlocked ? pRole : pUnlockHint)}</span></span>`
          + (stampText ? `<span class="pb-stamp" aria-hidden="true">${stampText}</span>` : '');
        pb.addEventListener('click', (e) => {
          e.stopPropagation();
          soundEngine.playClick();
          if (!unlocked) {
            setPreviewPersonaId(p.id);
            renderModesModal(view, { focusPersonaId: p.id }, ctx);
            return;
          }
          setPreviewPersonaId(null);
          saveMeta({ selectedPersona: p.id });
          renderModesModal(view, { focusPersonaId: p.id }, ctx);
        });
        pWrap.appendChild(pb);
      }
      el.appendChild(pWrap);

      const pDetails = document.createElement('div');
      pDetails.id = 'persona-details';
      pDetails.className = 'persona-details';
      pDetails.setAttribute('role', 'region');
      pDetails.setAttribute('aria-label', t('personaCardAria'));
      pDetails.innerHTML =
        `<div class="persona-detail-row is-bonus"><strong>${escapeHtml(t('personaBonusLabel'))}</strong> ${escapeHtml(t(`persona_${previewPersona.id}_bonus`))}</div>`
        + `<div class="persona-detail-row is-tradeoff"><strong>${escapeHtml(t('personaTradeoffLabel'))}</strong> ${escapeHtml(t(`persona_${previewPersona.id}_tradeoff`))}</div>`
        + (previewIsLocked
          ? `<div class="persona-detail-row is-unlock"><strong>${escapeHtml(t('personaUnlockLabel'))}</strong> ${escapeHtml(t(`persona_${previewPersona.id}_unlockHint`))}</div>`
          : '');
      el.appendChild(pDetails);
    }

    if (c.cls === 'mode-daily') {
      const hasArchive = hasTrophy('daily_streak_3');
      if (hasArchive) {
        const archiveEntries = buildDailyArchiveEntries(today, dailyHistory.playedDates, currentLocale, 7);
        const strip = document.createElement('div');
        strip.id = 'modes-daily-archive';
        strip.className = 'daily-archive-strip';
        strip.innerHTML =
          `<div class="daily-archive-banner">`
          + `<img class="daily-archive-art" src="assets/run-map/archive_trophy.webp" alt="" width="108" height="36" loading="lazy" decoding="async">`
          + `<div class="daily-archive-head">${escapeHtml(t('trophyRewardArchiveLabel'))}</div>`
          + `</div>`
          + `<div class="daily-archive-chips">`
          + archiveEntries.map((entry) => {
            const statusText = t(entry.cleared ? 'trophyArchiveStatusCleared' : 'trophyArchiveStatusOpen');
            const shortDateLabel = formatDate(currentLocale, entry.dateStr, { month: 'short', day: 'numeric', year: undefined });
            const fullDateLabel = formatDate(currentLocale, entry.dateStr);
            const tip = `${fullDateLabel} · ${entry.modifierTitle} (${statusText})`;
            return `<button type="button" class="ga-button tab-btn archive-day-btn${entry.cleared ? ' is-cleared' : ''}" data-daily-date="${entry.dateStr}" data-cleared="${entry.cleared ? '1' : '0'}" title="${escapeHtml(tip)}">`
              + `<span class="archive-day-top">`
              + `<span class="archive-day-date">${entry.cleared ? '✓ ' : '○ '}${escapeHtml(shortDateLabel)}</span>`
              + `<span class="archive-day-status">${escapeHtml(statusText)}</span>`
              + `</span>`
              + `<span class="archive-day-mod">${escapeHtml(entry.modifierTitle)}</span>`
              + `</button>`;
          }).join('')
          + `</div>`;
        strip.querySelectorAll('.archive-day-btn').forEach((ab) => {
          ab.addEventListener('click', () => {
            soundEngine.playClick();
            guardIsolatedLeave(() => startDailyGrill(ab.dataset.dailyDate));
          });
        });
        el.appendChild(strip);
      } else {
        const done = Math.min(3, Math.max(0, typeof dailyHistory.liveWins === 'number' ? dailyHistory.liveWins : dailyHistory.wins));
        const remaining = Math.max(1, 3 - done);
        const prog = document.createElement('div');
        prog.className = 'daily-archive-progress';
        prog.textContent = t('modesDailyArchiveProgress', {
          done,
          left: formatUnit(currentLocale, 'win', remaining),
        });
        el.appendChild(prog);
      }
    }

    if (c.secondaryBtn) {
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'mode-card-actions';
      actionsWrap.appendChild(btn);
      const secBtn = document.createElement('button');
      secBtn.type = 'button';
      secBtn.className = 'ga-button tab-btn mode-secondary-btn';
      secBtn.dataset.modeAction = c.secondaryBtn.action;
      secBtn.textContent = c.secondaryBtn.text;
      secBtn.addEventListener('click', () => {
        soundEngine.playClick();
        c.secondaryBtn.onClick();
      });
      actionsWrap.appendChild(secBtn);
      el.appendChild(actionsWrap);
    } else {
      el.appendChild(btn);
    }
    ui.modesGrid.appendChild(el);
  }
  if (focusPersonaId) {
    const nextBtn = ui.modesGrid.querySelector(`.persona-btn[data-persona-id="${CSS.escape(focusPersonaId)}"]`);
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }
}
