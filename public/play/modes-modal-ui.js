// Modes modal (#modes-modal), Persona picker & details, Daily Grill / 7-day Archive UI,
// and mode launch/entry helpers. Zero circular imports, zero localStorage access during render.

import { PERSONAS } from './rules.js';
import { formatDate, formatUnit } from './i18n/plural.js';
import { PERSONA_AVATARS, escapeHtml } from './ui-shared.js';

export { PERSONA_AVATARS };

export function openDailyArchiveInModes({ openModesModal }) {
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

export function openFreeRunEntry({ container, unlockedPersonaCount, openModesModal, onStartFreeRun }) {
  if (unlockedPersonaCount >= 2) {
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
    campaign,
    run,
    daily,
    boss,
    focusPersonaId = null,
  } = data;

  const {
    playClick,
    onPlayCampaign,
    onReplaySameProject,
    onPlayRun,
    onStartNewRun,
    onPlayDaily,
    onStartNewDaily,
    onPlayArchiveDaily,
    onPlayBoss,
    onSelectPersona,
  } = commands;

  const inCampaign = activeMode === 'campaign';
  const inRun = activeMode === 'run';
  const inDaily = activeMode === 'daily';
  const inBoss = activeMode === 'boss';

  container.innerHTML = '';

  const cards = [
    {
      cls: 'mode-campaign',
      headerArt: 'assets/cutscenes/strip_act1_open-p1.webp',
      active: inCampaign,
      badge: t('modesCampaignBadge'),
      title: t('modesCampaignTitle'),
      desc: t('modesCampaignDesc'),
      meta: campaign.savedStageNum
        ? t('modesCampaignMetaSaved', { n: campaign.savedStageNum })
        : t('modesCampaignMetaCleared', { n: campaign.clearedCount }),
      btnText: campaign.savedStageNum && !inCampaign
        ? t('resumeCampaignBtn', { n: campaign.savedStageNum })
        : t('modesPlayCampaign'),
      onClick: onPlayCampaign,
      secondaryBtn: campaign.canReplaySameProject ? {
        text: t('modesReplaySameProjectBtn'),
        action: 'replay-same-project',
        onClick: onReplaySameProject,
      } : null,
    },
    {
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
      modDesc: dailyInfo.modifier.desc || '',
      streakLegend: t('modesDailyStreakLegend'),
      btnText: daily.hasActiveOrSaved && !daily.isOvernightPersonal
        ? t('modesContinueDaily', { n: daily.stageNum })
        : t('modesPlayDaily'),
      btnAction: daily.hasActiveOrSaved && !daily.isOvernightPersonal ? 'continue-daily' : 'start-daily',
      onClick: onPlayDaily,
      secondaryBtn: daily.hasActiveOrSaved ? {
        text: t('modesStartNewBtn'),
        action: 'new-daily',
        onClick: onStartNewDaily,
      } : null,
    },
  ];

  if (boss.unlocked || inBoss) {
    cards.push({
      cls: 'mode-boss',
      headerArt: 'assets/cutscenes/strip_boss_matt_intro-p1.webp',
      active: inBoss,
      badge: t('boss_modes_badge'),
      title: t('boss_modes_title'),
      desc: t('modesBossDesc'),
      meta: t(boss.defeated ? 'boss_modes_meta_defeated' : 'boss_modes_meta_default'),
      btnText: t('modesPlayBoss'),
      onClick: onPlayBoss,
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
      playClick();
      c.onClick();
    });

    // Persona selector + persistent 2-line Bonus/Tradeoff strip inside Run mode card
    if (c.cls === 'mode-run') {
      const pWrap = document.createElement('div');
      pWrap.className = 'persona-picker';
      const unlockedById = new Map(run.personas.map((p) => [p.id, Boolean(p.unlocked)]));
      const activePersona = PERSONAS.find((p) => p.id === run.activePersonaId && unlockedById.get(p.id)) || PERSONAS[0];
      const previewPersona = (run.previewPersonaId && PERSONAS.find((p) => p.id === run.previewPersonaId)) || activePersona;
      const previewIsLocked = !unlockedById.get(previewPersona.id);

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
      el.appendChild(strip);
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
      el.appendChild(btn);
    }
    container.appendChild(el);
  }

  if (focusPersonaId) {
    const nextBtn = container.querySelector(`.persona-btn[data-persona-id="${CSS.escape(focusPersonaId)}"]`);
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }
}
