// Modes modal (#modes-modal): 4 above-the-fold mode cards (Ship Week, Free Run, Daily Grill,
// and Dark Matt milestone beacon), shared contextual lower detail pane (Personas, 7-day Daily Archive,
// Ship Week & Dark Matt progress), and 1-line collection summary.
// Zero circular imports, zero localStorage access during render.

import { PERSONAS } from './rules.js';
import { formatDate, formatUnit } from './i18n/plural.js';
import { PERSONA_AVATARS, escapeHtml } from './ui-shared.js';

export { PERSONA_AVATARS };

const DETAIL_TABS = ['campaign', 'run', 'daily', 'boss'];

export function openDailyArchiveInModes({ openModesModal, selectDetailTab }) {
  if (typeof selectDetailTab === 'function') selectDetailTab('daily');
  openModesModal();
  requestAnimationFrame(() => {
    const archiveEl = document.getElementById('modes-daily-archive');
    if (archiveEl) {
      archiveEl.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const firstChip = archiveEl.querySelector('.archive-day-btn');
      if (firstChip && typeof firstChip.focus === 'function') firstChip.focus();
    }
  });
}

export function openFreeRunEntry({ container, unlockedPersonaCount, openModesModal, selectDetailTab, onStartFreeRun }) {
  if (unlockedPersonaCount >= 2) {
    if (typeof selectDetailTab === 'function') selectDetailTab('run');
    openModesModal();
    const runCard = container && container.querySelector('.mode-run');
    if (runCard) {
      runCard.classList.add('is-focused');
      runCard.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const playBtn = runCard.querySelector('.mode-run-play-btn');
      if (playBtn) playBtn.focus({ preventScroll: true });
    }
    return;
  }
  onStartFreeRun();
}

export function renderModesModal({ container, data, commands }) {
  const {
    t,
    locale,
    today,
    dailyInfo,
    archiveEntries,
    activeMode,
    detailTab = null,
    campaign,
    run,
    daily,
    boss,
    collection = null,
    focusPersonaId = null,
  } = data;

  const {
    playClick,
    onPlayCampaign,
    onReplaySameProject,
    onPlayRun,
    onStartNewRun,
    onPlayDaily,
    onResumeOvernightDaily,
    onStartNewDaily,
    onPlayArchiveDaily,
    onPlayBoss,
    onSelectPersona,
    onSelectDetailTab,
    onOpenTrophies,
    onUpdateDuelNickname,
    onCopyTodayDailyShare,
    onExportTodayDailyPng,
    onCopyTodayDailyDuel,
  } = commands;

  const inCampaign = activeMode === 'campaign';
  const inRun = activeMode === 'run';
  const inDaily = activeMode === 'daily';
  const inBoss = activeMode === 'boss';
  const selectedTab = DETAIL_TABS.includes(detailTab)
    ? detailTab
    : (DETAIL_TABS.includes(activeMode) ? activeMode : 'campaign');

  const clearedCount = Math.max(0, Math.min(10, Number(campaign.clearedCount) || 0));
  const bossUnlocked = Boolean(boss.unlocked || inBoss);
  const unlockedById = new Map((run.personas || []).map((p) => [p.id, Boolean(p.unlocked)]));
  const activePersona = PERSONAS.find((p) => p.id === run.activePersonaId && unlockedById.get(p.id)) || PERSONAS[0];
  const previewPersona = (run.previewPersonaId && PERSONAS.find((p) => p.id === run.previewPersonaId)) || activePersona;
  const previewIsLocked = !unlockedById.get(previewPersona.id);

  container.innerHTML = '';

  // 1. Compact 4-card top row (all 4 launch buttons above the fold at 1280x800 & 1440x900)
  const cardsRow = document.createElement('div');
  cardsRow.className = 'modes-cards-row';

  const cards = [
    {
      id: 'campaign',
      cls: 'mode-campaign',
      headerArt: 'assets/cutscenes/strip_act1_open-p1.webp',
      active: inCampaign,
      badge: t('modesCampaignBadge'),
      title: t('modesCampaignTitle'),
      desc: t('modesCampaignDesc'),
      meta: campaign.savedStageNum
        ? t('modesCampaignMetaSaved', { n: campaign.savedStageNum })
        : t('modesCampaignMetaCleared', { n: clearedCount }),
      btnText: campaign.savedStageNum && !inCampaign
        ? t('resumeCampaignBtn', { n: campaign.savedStageNum })
        : t('modesPlayCampaign'),
      btnAction: 'play-campaign',
      onClick: onPlayCampaign,
      secondaryBtn: campaign.canReplaySameProject ? {
        text: t('modesReplaySameProjectBtn'),
        action: 'replay-same-project',
        onClick: onReplaySameProject,
      } : null,
    },
    {
      id: 'run',
      cls: 'mode-run',
      headerArt: 'assets/cutscenes/strip_act3_wayfinder-p1.webp',
      active: inRun,
      badge: t('modesRunBadge'),
      title: t('modesRunTitle'),
      desc: t('modesRunDesc'),
      meta: run.bestDays > 0
        ? t('modesRunMetaRecord', { days: formatUnit(locale, 'day', run.bestDays), seed: run.bestSeed })
        : t('modesRunMetaDefault'),
      btnText: run.hasActiveOrSaved ? t('modesContinueRun', { n: run.dayNum }) : t('modesPlayRun'),
      btnAction: run.hasActiveOrSaved ? 'continue-run' : 'start-run',
      onClick: onPlayRun,
      secondaryBtn: run.hasActiveOrSaved ? {
        text: t('modesStartNewBtn'),
        action: 'new-run',
        onClick: onStartNewRun,
      } : null,
    },
    {
      id: 'daily',
      cls: 'mode-daily',
      headerArt: 'assets/cutscenes/strip_friday_boss-p1.webp',
      active: inDaily,
      badge: t('modesDailyBadge', {
        n: dailyInfo.dayNumber,
        date: formatDate(locale, today, { month: 'short', day: 'numeric' }),
      }),
      title: t('modesDailyTitle'),
      desc: t('modesDailyDesc', { date: formatDate(locale, today) }),
      meta: daily.streak > 0
        ? `${t('modesDailyMetaMod', { mod: dailyInfo.modifier.title })} · ${t('modesDailyMetaStreak', { days: formatUnit(locale, 'day', daily.streak), wins: daily.wins })}`
        : `${t('modesDailyMetaMod', { mod: dailyInfo.modifier.title })} · ${t('modesDailyMetaWins', { wins: daily.wins })}`,
      btnText: daily.hasActiveOrSaved && !daily.isOvernightPersonal
        ? t('modesContinueDaily', { n: daily.stageNum })
        : t('modesPlayDaily'),
      btnAction: daily.hasActiveOrSaved && !daily.isOvernightPersonal ? 'continue-daily' : 'start-daily',
      onClick: onPlayDaily,
      secondaryBtn: daily.todayShare
        ? {
            text: t('modesDailyReopenShareBtn'),
            action: 'reopen-daily-share',
            onClick: () => {
              activateDetailTab('daily');
              const shareBox = container.querySelector('#modes-daily-share-card');
              if (shareBox) {
                shareBox.hidden = false;
                shareBox.classList.add('is-highlighted');
                shareBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                const copyBtn = shareBox.querySelector('#modes-daily-copy-share-btn');
                if (copyBtn && typeof copyBtn.focus === 'function') copyBtn.focus({ preventScroll: true });
              }
            },
          }
        : (daily.isOvernightPersonal && !inDaily && typeof onResumeOvernightDaily === 'function'
          ? {
              text: t('modesContinueDaily', { n: daily.stageNum }),
              action: 'continue-overnight-daily',
              onClick: onResumeOvernightDaily,
            }
          : (daily.hasActiveOrSaved && !daily.isOvernightPersonal
            ? {
                text: t('modesStartNewBtn'),
                action: 'new-daily',
                onClick: onStartNewDaily,
              }
            : null)),
    },
    {
      id: 'boss',
      cls: 'mode-boss',
      headerArt: 'assets/cutscenes/strip_boss_matt_intro-p1.webp',
      active: inBoss,
      locked: !bossUnlocked,
      badge: bossUnlocked ? t('boss_modes_badge') : t('modesBossLockedBadge', { n: clearedCount }),
      title: t('boss_modes_title'),
      desc: bossUnlocked ? t('modesBossDesc') : t('modesBossLockedDesc'),
      meta: bossUnlocked
        ? t(boss.defeated ? 'boss_modes_meta_defeated' : 'boss_modes_meta_default')
        : t('modesBossMilestoneMeta', { n: clearedCount }),
      btnText: bossUnlocked ? t('modesPlayBoss') : t('modesBossLockedBtn', { n: clearedCount }),
      btnAction: bossUnlocked ? 'play-boss' : 'boss-locked',
      btnDisabled: !bossUnlocked,
      onClick: bossUnlocked ? onPlayBoss : null,
    },
  ];

  const activateDetailTab = (tabId) => {
    if (!DETAIL_TABS.includes(tabId)) return;
    if (typeof onSelectDetailTab === 'function') {
      onSelectDetailTab(tabId);
    }
    for (const cardEl of cardsRow.querySelectorAll('.mode-card')) {
      cardEl.classList.toggle('is-detail-selected', cardEl.dataset.modeId === tabId);
    }
    for (const tabBtn of detailTabsEl.querySelectorAll('.modes-detail-tab')) {
      const isSel = tabBtn.dataset.detailTab === tabId;
      tabBtn.classList.toggle('is-active', isSel);
      tabBtn.setAttribute('aria-selected', String(isSel));
      tabBtn.tabIndex = isSel ? 0 : -1;
    }
    for (const panelEl of detailPanelsWrap.querySelectorAll('.modes-detail-panel')) {
      panelEl.hidden = panelEl.dataset.detailPanel !== tabId;
    }
  };

  for (const c of cards) {
    const el = document.createElement('article');
    el.className = `mode-card ${c.cls}${c.active ? ' is-active' : ''}${c.locked ? ' is-locked' : ''}${selectedTab === c.id ? ' is-detail-selected' : ''}`;
    el.dataset.modeId = c.id;
    el.innerHTML =
      `<div class="mode-card-cover">`
      + `<img class="mode-card-cover-img" src="${escapeHtml(c.headerArt)}" alt="" loading="lazy" decoding="async" width="768" height="432">`
      + `<span class="mode-card-badge">${escapeHtml(c.badge)}</span>`
      + `</div>`
      + `<h3>${escapeHtml(c.title)}</h3>`
      + `<p class="mode-card-desc">${escapeHtml(c.desc)}</p>`
      + `<div class="mode-card-meta">${escapeHtml(c.meta)}</div>`
      + (c.locked
        ? `<div class="mode-milestone-bar" aria-hidden="true"><span class="mode-milestone-fill" style="width:${clearedCount * 10}%"></span></div>`
        : '');

    el.addEventListener('click', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('button')) return;
      playClick();
      activateDetailTab(c.id);
    });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = c.cls === 'mode-run'
      ? 'ga-button mode-launch-btn mode-run-play-btn'
      : 'ga-button mode-launch-btn';
    if (c.cls === 'mode-daily') btn.dataset.primary = '';
    if (c.btnAction) btn.dataset.modeAction = c.btnAction;
    if (c.btnDisabled) btn.disabled = true;
    btn.textContent = c.btnText;
    if (c.onClick) {
      btn.addEventListener('click', () => {
        playClick();
        c.onClick();
      });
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
        playClick();
        c.secondaryBtn.onClick();
      });
      actionsWrap.appendChild(secBtn);
      el.appendChild(actionsWrap);
    } else {
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'mode-card-actions';
      actionsWrap.appendChild(btn);
      el.appendChild(actionsWrap);
    }
    cardsRow.appendChild(el);
  }
  container.appendChild(cardsRow);

  // 2. Shared Contextual Lower Pane (Ship Week progress | Free Run Personas | Daily Mod + 7-Day Archive | Dark Matt milestone)
  const detailPane = document.createElement('section');
  detailPane.className = 'modes-detail-pane';
  detailPane.setAttribute('aria-label', t('modesDetailPaneAria'));

  const detailTabsEl = document.createElement('div');
  detailTabsEl.className = 'modes-detail-tabs';
  detailTabsEl.setAttribute('role', 'tablist');

  const tabSpecs = [
    { id: 'campaign', label: t('modesDetailTabCampaign', { n: clearedCount }) },
    { id: 'run', label: t('modesDetailTabRun', { persona: t(`persona_${activePersona.id}_name`) }) },
    { id: 'daily', label: t('modesDetailTabDaily') },
    { id: 'boss', label: bossUnlocked ? t('modesDetailTabBoss') : t('modesDetailTabBossLocked', { n: clearedCount }) },
  ];
  for (const spec of tabSpecs) {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = `ga-button tab-btn modes-detail-tab${selectedTab === spec.id ? ' is-active' : ''}`;
    tb.dataset.detailTab = spec.id;
    tb.setAttribute('role', 'tab');
    tb.setAttribute('aria-selected', String(selectedTab === spec.id));
    tb.tabIndex = selectedTab === spec.id ? 0 : -1;
    tb.textContent = spec.label;
    tb.addEventListener('click', () => {
      playClick();
      activateDetailTab(spec.id);
    });
    detailTabsEl.appendChild(tb);
  }
  detailPane.appendChild(detailTabsEl);

  const detailPanelsWrap = document.createElement('div');
  detailPanelsWrap.className = 'modes-detail-panels';

  // Panel A: Ship Week campaign progress
  const campPanel = document.createElement('div');
  campPanel.className = 'modes-detail-panel modes-detail-campaign';
  campPanel.dataset.detailPanel = 'campaign';
  campPanel.hidden = selectedTab !== 'campaign';
  const campStageNote = campaign.savedStageNum
    ? t('modesCampaignMetaSaved', { n: campaign.savedStageNum })
    : t('modesCampaignMetaCleared', { n: clearedCount });
  campPanel.innerHTML =
    `<div class="modes-progress-row">`
    + `<div class="modes-progress-copy">`
    + `<strong>${escapeHtml(t('modesCampaignDetailTitle'))}</strong>`
    + `<span>${escapeHtml(campStageNote)} · ${escapeHtml(t('modesCampaignDetailHint'))}</span>`
    + `</div>`
    + `<div class="modes-progress-meter">`
    + `<div class="mode-milestone-bar"><span class="mode-milestone-fill is-campaign" style="width:${clearedCount * 10}%"></span></div>`
    + `<span class="modes-progress-count">${clearedCount}/10</span>`
    + `</div>`
    + `</div>`;
  detailPanelsWrap.appendChild(campPanel);

  // Panel B: Free Run Persona Picker & Bonus/Tradeoff Details
  const runPanel = document.createElement('div');
  runPanel.className = 'modes-detail-panel modes-detail-run';
  runPanel.dataset.detailPanel = 'run';
  runPanel.hidden = selectedTab !== 'run';

  const pWrap = document.createElement('div');
  pWrap.className = 'persona-picker';
  for (const p of PERSONAS) {
    const unlocked = Boolean(unlockedById.get(p.id));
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
      playClick();
      onSelectPersona(p.id, unlocked);
    });
    pWrap.appendChild(pb);
  }
  runPanel.appendChild(pWrap);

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
  runPanel.appendChild(pDetails);
  const runDuelNote = document.createElement('div');
  runDuelNote.className = 'modes-duel-callout';
  runDuelNote.innerHTML = `<span class="modes-duel-callout-badge">⚔️</span><span>${escapeHtml(t('modesDuelCalloutRun'))}</span>`;
  runPanel.appendChild(runDuelNote);
  detailPanelsWrap.appendChild(runPanel);

  // Panel C: Daily Grill Modifier + Persisted Today's Share Card + Duels Callout + 7-Day Daily Archive
  const dailyPanel = document.createElement('div');
  dailyPanel.className = 'modes-detail-panel modes-detail-daily';
  dailyPanel.dataset.detailPanel = 'daily';
  dailyPanel.hidden = selectedTab !== 'daily';

  const modDesc = dailyInfo.modifier.desc || '';
  if (modDesc) {
    const modBox = document.createElement('div');
    modBox.className = 'mode-daily-mod-box';
    modBox.innerHTML =
      `<img class="mode-daily-mod-art" src="assets/run-map/daily_grill.webp" alt="" width="108" height="36" loading="lazy" decoding="async">`
      + `<div class="mode-card-mod-desc"><strong>${escapeHtml(dailyInfo.modifier.title)}:</strong> ${escapeHtml(modDesc)}</div>`
      + `<div class="mode-card-legend">${escapeHtml(t('modesDailyStreakLegend'))}</div>`;
    dailyPanel.appendChild(modBox);
  }

  const dailyDuelNote = document.createElement('div');
  dailyDuelNote.className = 'modes-duel-callout';
  dailyDuelNote.innerHTML = `<span class="modes-duel-callout-badge">⚔️</span><span>${escapeHtml(t('modesDuelCalloutDaily'))}</span>`;
  dailyPanel.appendChild(dailyDuelNote);

  if (daily.todayShare) {
    const ts = daily.todayShare;
    const shareCard = document.createElement('div');
    shareCard.id = 'modes-daily-share-card';
    shareCard.className = 'modes-daily-share-card';
    shareCard.innerHTML =
      `<div class="modes-daily-share-head">`
      + `<strong>${escapeHtml(t('modesDailyTodayResultHead', { rank: ts.rank, points: formatUnit(locale, 'point', ts.score), hp: ts.repoHealth }))}</strong>`
      + `<label class="modes-daily-nick-wrap" for="modes-daily-nick-input">`
      + `<span>${escapeHtml(t('duelNickLabel'))}</span>`
      + `<input type="text" id="modes-daily-nick-input" class="end-duel-nick-input" maxlength="24" autocomplete="nickname" value="${escapeHtml(ts.nickname || '')}" placeholder="${escapeHtml(t('duelNickPlaceholder'))}">`
      + `</label>`
      + `</div>`
      + `<pre class="daily-share-preview modes-daily-share-preview" id="modes-daily-share-preview">${escapeHtml(ts.shareText || '')}</pre>`
      + `<div class="modes-daily-share-actions">`
      + `<button type="button" class="ga-button tab-btn" data-primary id="modes-daily-copy-share-btn">${escapeHtml(t('dailyShareCopyBtn'))}</button>`
      + `<button type="button" class="ga-button tab-btn" id="modes-daily-png-btn">${escapeHtml(t('sharePngBtn'))}</button>`
      + `<button type="button" class="ga-button tab-btn" id="modes-daily-duel-btn">${escapeHtml(t('duelChallengeBtn'))}</button>`
      + `</div>`;

    const nickInput = shareCard.querySelector('#modes-daily-nick-input');
    const previewEl = shareCard.querySelector('#modes-daily-share-preview');
    const copyBtn = shareCard.querySelector('#modes-daily-copy-share-btn');
    const pngBtn = shareCard.querySelector('#modes-daily-png-btn');
    const duelBtn = shareCard.querySelector('#modes-daily-duel-btn');

    if (nickInput && typeof onUpdateDuelNickname === 'function') {
      nickInput.addEventListener('input', () => {
        const refreshed = onUpdateDuelNickname(nickInput.value);
        if (previewEl && typeof refreshed === 'string') previewEl.textContent = refreshed;
      });
    }
    if (copyBtn && typeof onCopyTodayDailyShare === 'function') {
      copyBtn.addEventListener('click', async () => {
        playClick();
        const ok = await onCopyTodayDailyShare();
        copyBtn.textContent = ok ? t('dailyShareCopied') : t('copyFailedBtn');
        setTimeout(() => { copyBtn.textContent = t('dailyShareCopyBtn'); }, 2200);
      });
    }
    if (pngBtn && typeof onExportTodayDailyPng === 'function') {
      pngBtn.addEventListener('click', async () => {
        playClick();
        const statusLabel = await onExportTodayDailyPng();
        if (statusLabel) {
          pngBtn.textContent = statusLabel;
          setTimeout(() => { pngBtn.textContent = t('sharePngBtn'); }, 2200);
        }
      });
    }
    if (duelBtn && typeof onCopyTodayDailyDuel === 'function') {
      duelBtn.addEventListener('click', async () => {
        playClick();
        const ok = await onCopyTodayDailyDuel();
        duelBtn.textContent = ok ? t('duelChallengeCopied') : t('copyFailedBtn');
        setTimeout(() => { duelBtn.textContent = t('duelChallengeBtn'); }, 2200);
      });
    }
    dailyPanel.appendChild(shareCard);
  }

  const strip = document.createElement('div');
  strip.id = 'modes-daily-archive';
  strip.className = 'daily-archive-strip';
  strip.innerHTML =
    `<div class="daily-archive-banner">`
    + `<img class="daily-archive-art" src="assets/run-map/archive_trophy.webp" alt="" width="108" height="36" loading="lazy" decoding="async">`
    + `<div class="daily-archive-head">${escapeHtml(t('trophyRewardArchiveLabel'))}</div>`
    + `</div>`
    + `<div class="daily-archive-chips">`
    + (archiveEntries || []).map((entry) => {
      const baseStatusText = t(entry.cleared ? 'trophyArchiveStatusCleared' : 'trophyArchiveStatusOpen');
      const bestLabel = entry.cleared && entry.bestScore > 0
        ? (entry.bestRank ? `${entry.bestRank} · ${entry.bestScore}` : String(entry.bestScore))
        : baseStatusText;
      const shortDateLabel = formatDate(locale, entry.dateStr, { month: 'short', day: 'numeric', year: undefined });
      const fullDateLabel = formatDate(locale, entry.dateStr);
      const tip = `${fullDateLabel} · ${entry.modifierTitle} (${bestLabel})`;
      return `<button type="button" class="ga-button tab-btn archive-day-btn${entry.cleared ? ' is-cleared' : ''}" data-daily-date="${entry.dateStr}" data-cleared="${entry.cleared ? '1' : '0'}" data-best-score="${entry.bestScore || 0}" data-best-rank="${escapeHtml(entry.bestRank || '')}" title="${escapeHtml(tip)}">`
        + `<span class="archive-day-top">`
        + `<span class="archive-day-date">${entry.cleared ? '✓ ' : '○ '}${escapeHtml(shortDateLabel)}</span>`
        + `<span class="archive-day-status">${escapeHtml(bestLabel)}</span>`
        + `</span>`
        + `<span class="archive-day-mod">${escapeHtml(entry.modifierTitle)}</span>`
        + `</button>`;
    }).join('')
    + `</div>`;
  strip.querySelectorAll('.archive-day-btn').forEach((ab) => {
    ab.addEventListener('click', () => {
      playClick();
      onPlayArchiveDaily(ab.dataset.dailyDate);
    });
  });
  dailyPanel.appendChild(strip);
  detailPanelsWrap.appendChild(dailyPanel);

  // Panel D: Dark Matt milestone / boss details
  const bossPanel = document.createElement('div');
  bossPanel.className = 'modes-detail-panel modes-detail-boss';
  bossPanel.dataset.detailPanel = 'boss';
  bossPanel.hidden = selectedTab !== 'boss';
  if (bossUnlocked) {
    bossPanel.innerHTML =
      `<div class="modes-progress-row">`
      + `<div class="modes-progress-copy">`
      + `<strong>${escapeHtml(t('boss_modes_title'))}</strong>`
      + `<span>${escapeHtml(t(boss.defeated ? 'modesBossDetailDefeated' : 'modesBossDetailReady'))}</span>`
      + `</div>`
      + `</div>`;
  } else {
    bossPanel.innerHTML =
      `<div class="modes-progress-row">`
      + `<div class="modes-progress-copy">`
      + `<strong>${escapeHtml(t('modesBossDetailLockedTitle', { n: clearedCount }))}</strong>`
      + `<span>${escapeHtml(t('modesBossDetailLockedHint'))}</span>`
      + `</div>`
      + `<div class="modes-progress-meter">`
      + `<div class="mode-milestone-bar"><span class="mode-milestone-fill is-boss" style="width:${clearedCount * 10}%"></span></div>`
      + `<span class="modes-progress-count">${clearedCount}/10</span>`
      + `</div>`
      + `</div>`;
    const goCampBtn = document.createElement('button');
    goCampBtn.type = 'button';
    goCampBtn.className = 'ga-button tab-btn modes-boss-go-campaign-btn';
    goCampBtn.textContent = campaign.savedStageNum
      ? t('resumeCampaignBtn', { n: campaign.savedStageNum })
      : t('modesPlayCampaign');
    goCampBtn.addEventListener('click', () => {
      playClick();
      onPlayCampaign();
    });
    bossPanel.querySelector('.modes-progress-row')?.appendChild(goCampBtn);
  }
  detailPanelsWrap.appendChild(bossPanel);

  detailPane.appendChild(detailPanelsWrap);
  container.appendChild(detailPane);

  // 3. Concise 1-line Collection Summary (Trophies / Stickers / Desk items + Equipped badge)
  if (collection) {
    const colBar = document.createElement('div');
    colBar.className = 'modes-collection-bar';
    colBar.id = 'modes-collection-bar';
    const equippedHtml = collection.equippedLabel
      ? `<span class="modes-col-chip is-equipped">✨ ${escapeHtml(collection.equippedLabel)}</span>`
      : '';
    colBar.innerHTML =
      `<span class="modes-col-label">${escapeHtml(t('modesCollectionLabel'))}</span>`
      + `<span class="modes-col-chip">🏆 ${collection.trophiesDone}/${collection.trophiesTotal}</span>`
      + `<span class="modes-col-chip">🏷 ${collection.stickersDone}/${collection.stickersTotal}</span>`
      + `<span class="modes-col-chip">🖥 ${collection.deskDone}/10</span>`
      + equippedHtml;
    if (typeof onOpenTrophies === 'function') {
      const openTrBtn = document.createElement('button');
      openTrBtn.type = 'button';
      openTrBtn.className = 'ga-button tab-btn modes-col-open-btn';
      openTrBtn.textContent = t('modesCollectionOpenBtn');
      openTrBtn.addEventListener('click', () => {
        playClick();
        onOpenTrophies();
      });
      colBar.appendChild(openTrBtn);
    }
    container.appendChild(colBar);
  }

  if (focusPersonaId) {
    const nextBtn = container.querySelector(`.persona-btn[data-persona-id="${CSS.escape(focusPersonaId)}"]`);
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }
}
