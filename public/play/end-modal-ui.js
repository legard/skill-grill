// Unified End Modal (#end) renderer across Ship Week, Run Mode, Daily Grill, and Dark Matt Boss,
// plus Release Pass 760x440 PNG Canvas export helpers. Zero circular imports with main.js.

import GAME_RULES, {
  CAMPAIGN_RETRO_FILE_BY_ID,
  MODE_POLICIES,
  buildDailyShareText,
  buildDuelVerdictData,
  buildReleasePassData,
  getModePolicy,
} from './rules.js';
import { getDailyInfo } from './scenarios.js';
import { buildTomorrowPlan, getCodexCardArtPath } from './codex.js';
import { formatUnit } from './i18n/plural.js';

export function fitCanvasText(ctx, text, maxWidth, { weight = 700, maxSize = 24, minSize = 12, family = 'system-ui, sans-serif' } = {}) {
  const str = String(text || '');
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(str).width <= maxWidth) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  if (ctx.measureText(str).width <= maxWidth) return str;
  const ellipsis = '…';
  let trimmed = str;
  while (trimmed.length > 1 && ctx.measureText(trimmed + ellipsis).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}${ellipsis}`;
}

export function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
  const str = String(text || '').trim();
  if (!str) return [''];
  if (ctx.measureText(str).width <= maxWidth) return [str];

  const words = str.split(/\s+/);
  const lines = [];
  let current = '';

  const pushTruncated = (line) => {
    let out = line;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    lines.push(`${out.trimEnd()}…`);
  };

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      if (lines.length === maxLines - 1) {
        pushTruncated(candidate);
        return lines;
      }
      lines.push(current);
      current = word;
    } else {
      // Single long unbroken token (e.g. emoji move strip)
      if (lines.length === maxLines - 1) {
        pushTruncated(word);
        return lines;
      }
      let chunk = '';
      for (const ch of Array.from(word)) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          break;
        }
      }
      if (!chunk) chunk = Array.from(word)[0] || '';
      lines.push(chunk);
      current = word.slice(chunk.length);
    }
  }
  if (current) {
    if (lines.length >= maxLines) {
      lines[maxLines - 1] = fitCanvasText(ctx, `${lines[maxLines - 1]} ${current}`, maxWidth);
    } else if (ctx.measureText(current).width > maxWidth) {
      pushTruncated(current);
    } else {
      lines.push(current);
    }
  }
  return lines.slice(0, maxLines);
}

export async function generateAndShareResultPng(view, locale) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'failed';

  const pass = buildReleasePassData(view, locale);
  const displayFont = '"Oswald", system-ui, sans-serif';
  const uiFont = '"Onest", system-ui, -apple-system, sans-serif';
  const monoFont = '"IBM Plex Mono", ui-monospace, monospace';

  // Hybrid F flat Bold Comic Release Pass card (strict 760x440)
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(0, 0, 760, 440);

  // Subtle flat comic halftone dot pattern
  ctx.fillStyle = 'rgba(36, 31, 58, 0.055)';
  for (let y = 104; y < 422; y += 16) {
    for (let x = 24; x < 738; x += 16) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Crisp outer ink frame
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 6;
  ctx.strokeRect(11, 11, 738, 418);

  // Flat header banner
  ctx.fillStyle = pass.headerColor || '#241f3a';
  ctx.fillRect(14, 14, 732, 70);
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(14, 84, 732, 4);

  ctx.fillStyle = '#ffe174';
  ctx.textAlign = 'left';
  const headerText = fitCanvasText(ctx, pass.header, 688, {
    weight: 700,
    maxSize: 30,
    minSize: 18,
    family: displayFont,
  });
  ctx.fillText(headerText, 36, 61);

  // Rank / KO flat stamp (right side, rank-aware Hybrid F palette)
  const rankKey = String(pass.stampValue || '').toUpperCase();
  const stampBg = pass.stampHighlight || rankKey === 'S' || rankKey === 'KO' || rankKey === 'K.O.'
    ? '#ffe174'
    : (rankKey === 'A' ? '#dff4ec' : (rankKey === 'B' ? '#fff5cc' : '#ffe5e7'));
  const stampAccent = (rankKey === 'C') ? '#a7353a' : (rankKey === 'A' ? '#20584d' : '#842950');

  ctx.save();
  ctx.translate(646, 178);
  ctx.rotate(-0.1);
  // Flat hard ink shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(-58, -48, 124, 106);
  // Stamp body
  ctx.fillStyle = stampBg;
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 4;
  ctx.fillRect(-64, -54, 124, 106);
  ctx.strokeRect(-64, -54, 124, 106);
  ctx.strokeStyle = stampAccent;
  ctx.lineWidth = 2;
  ctx.strokeRect(-58, -48, 112, 94);
  ctx.fillStyle = stampAccent;
  ctx.textAlign = 'center';
  const stampMainText = fitCanvasText(ctx, pass.stampValue, 106, {
    weight: 700,
    maxSize: 48,
    minSize: 26,
    family: displayFont,
  });
  ctx.fillText(stampMainText, -2, 12);
  ctx.fillStyle = '#241f3a';
  const stampSub = fitCanvasText(ctx, pass.stampLabel, 106, {
    weight: 700,
    maxSize: 12,
    minSize: 9,
    family: uiFont,
  });
  ctx.fillText(stampSub, -2, 36);
  ctx.restore();

  // Headline & subtitle (clear of tilted stamp at x≈576)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#241f3a';
  const titleText = fitCanvasText(ctx, pass.title, 520, {
    weight: 700,
    maxSize: 28,
    minSize: 18,
    family: displayFont,
  });
  ctx.fillText(titleText, 36, 136);

  ctx.fillStyle = '#4b3d63';
  const subText = fitCanvasText(ctx, pass.subtitle, 520, {
    weight: 600,
    maxSize: 16,
    minSize: 12,
    family: uiFont,
  });
  ctx.fillText(subText, 36, 172);

  // Framed flat details card with hard comic shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(41, 207, 516, 142);
  ctx.fillStyle = '#fff5cc';
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 3;
  ctx.fillRect(36, 202, 516, 142);
  ctx.strokeRect(36, 202, 516, 142);

  ctx.font = `600 14.5px ${uiFont}`;
  const lines1 = wrapCanvasText(ctx, pass.detailsLine1, 484, 2);
  const lines2 = wrapCanvasText(ctx, pass.detailsLine2, 484, 2);
  const lineH = 22;
  let cursorY = lines1.length + lines2.length <= 2 ? 250 : 234;

  ctx.fillStyle = '#241f3a';
  for (const ln of lines1) {
    ctx.fillText(ln, 52, cursorY);
    cursorY += lineH;
  }
  cursorY += lines1.length + lines2.length <= 2 ? 16 : 12;
  ctx.fillStyle = '#20584d';
  ctx.font = `700 14px ${monoFont}`;
  for (const ln of lines2) {
    ctx.fillText(ln, 52, cursorY);
    cursorY += lineH;
  }

  // Clean bottom footer strip
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(14, 372, 732, 54);
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(14, 372, 732, 3);
  ctx.fillStyle = '#4b3d63';
  const footerText = fitCanvasText(ctx, pass.footer, 688, {
    weight: 600,
    maxSize: 13.5,
    minSize: 11,
    family: uiFont,
  });
  ctx.fillText(footerText, 36, 405);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return 'failed';
  const file = new File([blob], pass.filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ title: pass.shareTitle, text: pass.shareText, files: [file] });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Technical share error -> fall back to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pass.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

export function updateEndScrollHint(ui) {
  if (!ui.endScrollHint || !ui.endBodyScroll || ui.end.hidden) return;
  const hasMore = ui.endBodyScroll.scrollHeight - ui.endBodyScroll.clientHeight - ui.endBodyScroll.scrollTop > 18;
  ui.endScrollHint.hidden = !hasMore;
}

function renderTallyItems(tallyEl, items, escapeHtml) {
  tallyEl.innerHTML = (items || [])
    .map((item) => `<div class="tally-item">${escapeHtml(item.label)}<strong>${escapeHtml(String(item.value))}</strong></div>`)
    .join('');
}

function setEndHeadSummary(ui, escapeHtml, rankGlyph, metrics, { factual = false, stampSub = '', stampCode = '' } = {}) {
  if (ui.endRankStamp) {
    ui.endRankStamp.classList.toggle('is-factual', Boolean(factual));
    if (factual) {
      ui.endRankStamp.dataset.rank = String(stampCode || 'SHIPPED').toUpperCase();
      ui.endRankStamp.innerHTML =
        `<span class="end-stamp-main">${escapeHtml(String(rankGlyph || ''))}</span>`
        + (stampSub ? `<span class="end-stamp-sub">${escapeHtml(String(stampSub))}</span>` : '');
    } else {
      const normalized = String(rankGlyph || 'C').toUpperCase();
      ui.endRankStamp.textContent = normalized;
      ui.endRankStamp.dataset.rank = normalized;
    }
  }
  if (ui.endHeadMetrics) {
    ui.endHeadMetrics.innerHTML = (metrics || [])
      .map((m) => `<span class="end-head-metric"><span>${escapeHtml(m.label)}</span><strong>${escapeHtml(m.value)}</strong></span>`)
      .join('');
  }
}

function applyEndFooterButtons(ui, cfg) {
  const buttons = [
    ui.endBossBtn,
    ui.endDailyBtn,
    ui.endArchiveBtn,
    ui.endFreeRunBtn,
    ui.endCodexBtn,
    ui.endSameSeedBtn,
    ui.watchEpilogueBtn,
    ui.retryLevelBtn,
    ui.endResumeCampaignBtn,
    ui.restartBtn,
  ];
  for (const btn of buttons) {
    if (btn) btn.removeAttribute('data-primary');
  }

  ui.endBossBtn.hidden = !cfg.showBossBtn;
  if (cfg.bossBtnText !== undefined) ui.endBossBtn.textContent = cfg.bossBtnText;

  ui.endDailyBtn.hidden = !cfg.showDailyBtn;

  ui.endArchiveBtn.hidden = !cfg.showArchiveBtn;
  if (cfg.archiveBtnText !== undefined) ui.endArchiveBtn.textContent = cfg.archiveBtnText;

  ui.endFreeRunBtn.hidden = !cfg.showFreeRunBtn;
  if (cfg.freeRunBtnText !== undefined) ui.endFreeRunBtn.textContent = cfg.freeRunBtnText;

  ui.endCodexBtn.hidden = !cfg.showCodexBtn;

  ui.endSameSeedBtn.hidden = !cfg.showSameSeedBtn;
  if (cfg.sameSeedBtnText !== undefined) ui.endSameSeedBtn.textContent = cfg.sameSeedBtnText;

  ui.watchEpilogueBtn.hidden = !cfg.showWatchEpilogueBtn;
  if (cfg.watchEpilogueText !== undefined) ui.watchEpilogueBtn.textContent = cfg.watchEpilogueText;

  ui.retryLevelBtn.hidden = !cfg.showRetryLevelBtn;
  if (cfg.retryLevelText !== undefined) ui.retryLevelBtn.textContent = cfg.retryLevelText;

  ui.endResumeCampaignBtn.hidden = !cfg.showResumeCampaignBtn;
  if (cfg.resumeCampaignText !== undefined) ui.endResumeCampaignBtn.textContent = cfg.resumeCampaignText;

  ui.restartBtn.hidden = cfg.showRestartBtn === false;
  if (cfg.restartBtnText !== undefined) ui.restartBtn.textContent = cfg.restartBtnText;

  const primaryEl = cfg.primaryBtn ? ui[cfg.primaryBtn] : null;
  if (primaryEl) primaryEl.setAttribute('data-primary', '');
}

function buildBossEndSpec(view, ctx, { won }) {
  const { ui, t, escapeHtml, soundEngine, copyToClipboard } = ctx;
  const { boss, campaign } = view;
  const bossRank = (view.rank && view.rank.rank) || (won ? 'S' : 'C');
  const bossScore = Math.round((view.rank && view.rank.score) ?? campaign.score ?? 0);

  return {
    showTomorrowPlan: false,
    portrait: { speaker: 'matt', emotion: won ? 'approve' : 'boss' },
    seal: t(won ? 'boss_end_seal_win' : 'boss_end_seal_lose'),
    title: won ? t('bossEndWinTitle') : t('bossEndLoseTitle'),
    archetype: won
      ? t('boss_end_sub_win')
      : t('boss_end_sub_lose', { round: boss.round, hp: boss.bossHp }),
    cause: won ? t('bossEndWinCause') : t('bossEndLoseCause'),
    factsList: [
      t('boss_end_fact_rounds', { rounds: boss.round, maxCombo: boss.maxCombo }),
      t(won ? 'boss_end_fact_win' : 'boss_end_fact_lose'),
    ],
    headSummary: {
      rankGlyph: bossRank,
      metrics: [
        { label: t('boss_tally_score'), value: String(bossScore) },
        { label: t('boss_tally_max_combo'), value: `×${boss.maxCombo}` },
      ],
    },
    tallyItems: [
      { label: t('boss_tally_rank'), value: bossRank },
      { label: t('boss_tally_score'), value: String(bossScore) },
      { label: t('boss_tally_bot_hp'), value: `${boss.playerHp}/${boss.playerMaxHp}` },
      { label: t('boss_tally_matt_hp'), value: `${boss.bossHp}/${boss.bossMaxHp}` },
      { label: t('boss_tally_max_combo'), value: `×${boss.maxCombo}` },
    ],
    debriefMode: 'none',
    afterRender: () => {
      if (won && boss.certificateJson && ui.bossCertBox) {
        ui.bossCertBox.hidden = false;
        ui.bossCertBox.innerHTML =
          `<div class="boss-cert-head"><span>${escapeHtml(t('boss_cert_box_head'))}</span></div>`
          + `<pre class="boss-cert-pre">${escapeHtml(boss.certificateJson)}</pre>`
          + `<button type="button" class="ga-button codex-copy-btn" id="boss-cert-copy-btn">${escapeHtml(t('bossCertCopyBtn'))}</button>`;
        const cb = ui.bossCertBox.querySelector('#boss-cert-copy-btn');
        if (cb) {
          cb.addEventListener('click', async () => {
            soundEngine.playClick();
            const ok = await copyToClipboard(boss.certificateJson);
            cb.textContent = ok ? t('bossCertCopied') : t('copyFailedBtn');
            setTimeout(() => { cb.textContent = t('bossCertCopyBtn'); }, 2200);
          });
        }
      }
    },
    footer: {
      showBossBtn: false,
      showDailyBtn: true,
      showArchiveBtn: false,
      showFreeRunBtn: true,
      freeRunBtnText: t('toFreeRunCta'),
      showCodexBtn: true,
      showSameSeedBtn: false,
      showWatchEpilogueBtn: won,
      watchEpilogueText: t('bossWatchTwistBtn'),
      showRetryLevelBtn: false,
      showResumeCampaignBtn: true,
      resumeCampaignText: t('runToCampaignBtn'),
      showRestartBtn: true,
      restartBtnText: t('bossEndReplayBtn'),
      primaryBtn: 'restartBtn',
    },
  };
}

function buildDailyEndSpec(view, ctx, { won }) {
  const {
    ui,
    t,
    currentLocale,
    dailyHistory,
    toSafeNonNegInt,
    refreshDailyStreakForToday,
    hasTrophy,
    S,
  } = ctx;
  const { daily, resources, feedback, rank } = view;
  const dailyRank = (rank && rank.rank) || (won ? 'A' : 'C');
  const safeDailyStages = toSafeNonNegInt(daily.stagesCleared);
  const safeDailyTotal = toSafeNonNegInt(daily.totalStages);
  const safeDailyPeak = toSafeNonNegInt(daily.peakContextK);
  const safeDailyTornado = toSafeNonNegInt(daily.tornadoCount);
  const safeDailyHealth = toSafeNonNegInt(resources.repoHealth);

  return {
    showTomorrowPlan: true,
    portrait: {
      speaker: won ? 'matt' : (feedback.cause === 'tornado' ? 'bot' : 'matt'),
      emotion: won ? 'approve' : (feedback.cause === 'tornado' ? 'tornado' : 'skeptic'),
    },
    seal: won ? t('dailyEndSealWon', { n: daily.dayNumber }) : t('dailyEndSealLost', { n: daily.dayNumber }),
    title: won ? t('dailyWonTitle', { n: daily.dayNumber }) : t('dailyLostTitle', { n: daily.dayNumber }),
    archetype: t('dailyEndArchetype', { date: daily.dateStr, mod: daily.modifier.title }),
    cause: won
      ? t('dailyEndCauseWon')
      : (feedback.cause === 'tornado'
        ? t('causeTornado')
        : (feedback.cause === 'deadline'
          ? t('dailyEndCauseDeadline', { cur: daily.stagesCleared + 1, total: daily.totalStages })
          : t('causeRepoHealth'))),
    factsList: null,
    headSummary: {
      rankGlyph: dailyRank,
      metrics: [
        { label: t('tallyStages'), value: `${daily.stagesCleared}/${daily.totalStages}` },
        { label: t('meterRepoHealth'), value: `${resources.repoHealth}%` },
      ],
    },
    tallyItems: [
      { label: t('tallyStages'), value: `${safeDailyStages}/${safeDailyTotal}` },
      { label: t('tallyPeakContext'), value: `${safeDailyPeak}k` },
      { label: t('tallyTornado'), value: String(safeDailyTornado) },
      { label: t('meterRepoHealth'), value: `${safeDailyHealth}%` },
    ],
    debriefMode: 'full-run',
    afterRender: () => {
      const shareUrl = `${location.origin}${location.pathname}?mode=daily&date=${daily.dateStr}`;
      const shareText = buildDailyShareText(S, shareUrl, currentLocale);
      refreshDailyStreakForToday();
      ui.dailyShareBox.hidden = false;
      ui.dailyEndStreak.textContent = t('dailyEndStreak', {
        days: formatUnit(currentLocale, 'day', dailyHistory.streak),
        wins: dailyHistory.wins,
      });
      ui.dailySharePreview.textContent = shareText;
      ui.dailyShareCopyBtn.dataset.shareText = shareText;
      ui.dailyShareCopyBtn.textContent = t('dailyShareCopyBtn');
    },
    footer: {
      showBossBtn: false,
      showDailyBtn: false,
      showArchiveBtn: hasTrophy('daily_streak_3'),
      archiveBtnText: t('openDailyArchiveBtn'),
      showFreeRunBtn: true,
      freeRunBtnText: t('toFreeRunCta'),
      showCodexBtn: true,
      showSameSeedBtn: false,
      showWatchEpilogueBtn: false,
      watchEpilogueText: t('watchEpilogueBtn'),
      showRetryLevelBtn: false,
      showResumeCampaignBtn: true,
      resumeCampaignText: t('runToCampaignBtn'),
      showRestartBtn: true,
      restartBtnText: t('dailyReplayBtn'),
      primaryBtn: 'restartBtn',
    },
  };
}

function buildRunEndSpec(view, ctx, { won, effectiveWin, overtimeStopped }) {
  const { t, currentLocale, runRecord, toSafeNonNegInt } = ctx;
  const { run, resources, synergies, feedback, rank } = view;
  const daysDone = (run.completedNodes || []).length;
  const otCleared = typeof run.overtimeCleared === 'number'
    ? run.overtimeCleared
    : ((run.mapDays || []).some((d) => d && (d.overtimeDay || 0) > 0)
      ? (run.mapDays || []).filter((d) => d && d.completed && (d.overtimeDay || 0) > 0).length
      : Math.max(0, daysDone - 5));
  const daysDoneFmt = formatUnit(currentLocale, 'day', daysDone);
  const bestDaysFmt = formatUnit(currentLocale, 'day', Math.max(daysDone, runRecord.bestDays));
  const synNames = (synergies || []).map((s) => s.name);
  const runRank = (rank && rank.rank) || (effectiveWin ? 'A' : 'C');

  let causeText;
  if (won) {
    causeText = otCleared > 0
      ? t('runEndCauseOvertime', { days: formatUnit(currentLocale, 'day', otCleared) })
      : t('runEndCauseWon');
  } else {
    const causeMap = {
      tornado: t('causeTornado'),
      misalignment: t('causeMisalignment'),
      deadline: t('runEndCauseDeadline', { n: run.day }),
      repoHealth: t('causeRepoHealth'),
    };
    const rawCause = causeMap[feedback.cause] || t('causeRepoHealth');
    causeText = overtimeStopped
      ? t('runEndCauseOvertimeStop', { reason: rawCause })
      : rawCause;
  }

  return {
    showTomorrowPlan: true,
    portrait: {
      speaker: effectiveWin ? 'matt' : (feedback.cause === 'tornado' ? 'bot' : 'matt'),
      emotion: effectiveWin ? 'approve' : (feedback.cause === 'tornado' ? 'tornado' : 'skeptic'),
    },
    seal: won
      ? (otCleared > 0 ? t('runEndSealOvertime', { days: daysDoneFmt.toUpperCase() }) : t('runEndSealWon'))
      : (overtimeStopped ? t('runEndSealOvertimeStop', { n: run.day }) : t('runEndSealLost', { n: run.day })),
    title: won
      ? t('runWonTitle')
      : (overtimeStopped ? t('runOvertimeStopTitle', { n: run.day }) : t('runLostTitle')),
    archetype: t('runEndArchetype', { seed: run.seed, days: bestDaysFmt }),
    cause: causeText,
    factsList: [
      otCleared > 0
        ? t('runEndFactNodesOt', { days: daysDoneFmt, ot: formatUnit(currentLocale, 'day', otCleared) })
        : t('runEndFactNodes', { days: daysDoneFmt }),
      synNames.length ? t('runEndFactSynergies', { list: synNames.join(', ') }) : t('runEndFactNoSynergies'),
      t('runEndFactRecord', { days: bestDaysFmt, seed: runRecord.bestSeed || run.seed }),
    ],
    headSummary: {
      rankGlyph: runRank,
      metrics: [
        { label: t('tallyDaysCleared'), value: daysDoneFmt },
        { label: t('meterRepoHealth'), value: `${resources.repoHealth}%` },
      ],
    },
    tallyItems: [
      { label: t('tallyDaysCleared'), value: daysDoneFmt },
      { label: t('meterRepoHealth'), value: `${toSafeNonNegInt(resources.repoHealth)}%` },
      { label: t('tallyRetroSynergies'), value: String((synergies || []).length) },
      { label: t('tallyRunSeed'), value: `#${run.seed}` },
    ],
    debriefMode: 'full-run',
    footer: {
      showBossBtn: false,
      showDailyBtn: true,
      showArchiveBtn: false,
      showFreeRunBtn: false,
      showCodexBtn: true,
      showSameSeedBtn: true,
      sameSeedBtnText: t('runSameSeedBtn', { seed: run.seed }),
      showWatchEpilogueBtn: false,
      watchEpilogueText: t('watchEpilogueBtn'),
      showRetryLevelBtn: false,
      showResumeCampaignBtn: true,
      resumeCampaignText: t('runToCampaignBtn'),
      showRestartBtn: true,
      restartBtnText: t('runNewSeedBtn'),
      primaryBtn: 'restartBtn',
    },
  };
}

function buildCampaignEndSpec(view, ctx, { won }) {
  const {
    ui,
    t,
    escapeHtml,
    currentLocale,
    toSafeNonNegInt,
    getTodayDateStr,
    illustratedNotes,
    PORTRAIT_FALLBACK_EMOTIONS,
    soundEngine,
    openComicStrip,
    S,
  } = ctx;
  const { campaign, resources, synergies, feedback, trail, epilogueTeamFates } = view;
  const partialWeek = campaign.startStage > 1;
  const stageRetries = toSafeNonNegInt(campaign.stageRetries);
  const weekL1 = toSafeNonNegInt(campaign.symptomHintsUsed);
  const weekL2 = toSafeNonNegInt(campaign.directHintsUsed);
  const autonomyFor = (l1, l2) => (l2 > 0
    ? t('autonomy_l2_used', { n: l2 })
    : (l1 > 0 ? t('autonomy_l1_only', { k: l1 }) : t('autonomy_no_hints')));

  const peakK = toSafeNonNegInt(campaign.peakContextK ?? S.peakTokens ?? resources.contextK);
  const peakStage = campaign.peakContextStage;
  const stagePeakK = toSafeNonNegInt((view.mission && view.mission.stagePeakTokens) ?? resources.contextK);
  const stageHoursLost = toSafeNonNegInt(view.mission && view.mission.stageHoursLostOnMistakes);
  const stageBounces = toSafeNonNegInt(view.mission && view.mission.stageReviewBounces);
  const riskEntries = toSafeNonNegInt(trail && trail.riskZoneEntries);
  const riskBuilds = toSafeNonNegInt(trail && trail.riskBuilds);
  const tornadoHits = toSafeNonNegInt(trail && trail.tornadoHits);
  const reviewBounces = toSafeNonNegInt(trail && trail.reviewBounces);
  const intercepts = toSafeNonNegInt(trail && trail.guardrailIntercepts);
  const installedCount = (synergies || []).length;
  const ep = campaign.epilogue;

  let portrait;
  let seal;
  let title;
  let archetype = null;
  let cause;
  let factsList = null;
  let factsText = null;
  let headSummary;
  let tallyItems;
  let afterRender = null;

  if (won) {
    portrait = { speaker: ep ? ep.speaker : 'lena', emotion: ep ? ep.emotion : 'happy' };
    seal = t('endSealCampaignWon');
    title = t('wonTitle');

    if (ep && !partialWeek) {
      archetype = t('endArchetypeLine', { title: ep.title, badge: ep.badge });
      cause = ep.summary;
    } else {
      cause = partialWeek ? t('lateStartFinish', { n: campaign.startStage }) : t('causeWin');
    }

    if (!partialWeek) {
      const contextFact = riskEntries === 0
        ? t('endFactContextClean')
        : (riskBuilds === 0
          ? t('endFactContextClearedBeforeCode', { e: riskEntries })
          : t('endFactContextRiskBuilds', { b: riskBuilds, r: reviewBounces }));

      const interceptCounts = (trail && trail.guardrailInterceptCounts && typeof trail.guardrailInterceptCounts === 'object')
        ? trail.guardrailInterceptCounts
        : {};
      const interceptedFiles = Object.entries(interceptCounts)
        .filter(([, cnt]) => Number(cnt) > 0)
        .map(([id]) => CAMPAIGN_RETRO_FILE_BY_ID[id] || id);
      const installedFiles = (synergies || [])
        .map((s) => s.envFile || CAMPAIGN_RETRO_FILE_BY_ID[s.id] || s.name)
        .filter(Boolean);
      const guardrailFact = interceptedFiles.length > 0
        ? t('endFactGuardrailsIntercepted', { files: interceptedFiles.join(', ') })
        : (installedFiles.length > 0
          ? t('endFactGuardrailsInstalled', { files: installedFiles.join(', ') })
          : t('endFactGuardrailsNone'));

      const hygieneFact = t(GAME_RULES.getEndHygieneFactKey(S));
      const saving = trail?.bestSaving;
      const highlight = saving?.origin
        ? t('bestSaving', { ...saving, file: CAMPAIGN_RETRO_FILE_BY_ID[saving.chipId] })
        : S.runLog?.some((e) => e.action === 'glossary_precise' && e.ok) && S.runLog.some((e) => e.consequence?.key === 'notice_glossary_proof_clean_v2')
          ? t('bestGlossary') : guardrailFact;
      factsList = [highlight, contextFact, hygieneFact];

      afterRender = () => {
        const { title: modTitle, desc: modDesc } = getDailyInfo(getTodayDateStr(), currentLocale).modifier;
        const nextModesEl = document.querySelector('#next-modes');
        if (nextModesEl) {
          nextModesEl.hidden = false;
          nextModesEl.innerHTML = illustratedNotes([
            { art: getCodexCardArtPath('grill'), title: t('nextDaily', { title: modTitle }), text: modDesc },
            { art: 'assets/run-map/wayfinder_epic.webp', title: t('nextFree'), text: t('nextFreeDesc') },
            { art: 'assets/run-map/product_feature.webp', title: t('nextReplay'), text: t('nextReplayDesc') },
          ]);
        }

        if (ui.endTeamFates && Array.isArray(epilogueTeamFates)) {
          ui.endTeamFates.hidden = false;
          ui.endTeamFates.innerHTML =
            `<div class="fates-title">${escapeHtml(t('epilogueTeamFatesTitle'))}</div>`
            + `<div class="fates-grid">`
            + epilogueTeamFates.map((f) => `<div class="fate-item">`
              + `<img src="assets/characters/${f.speaker}-${PORTRAIT_FALLBACK_EMOTIONS[f.speaker][0]}.webp" alt="">`
              + `<div><strong>${escapeHtml(t(`speaker_${f.speaker}`))}:</strong> ${escapeHtml(f.text)}</div></div>`).join('')
            + `</div>`
            + `<div class="eval-glitch-line">${escapeHtml(t('epilogueEvalGlitchLine'))}</div>`
            + `<button type="button" class="end-inline-link" id="end-epilogue-comic-btn">${escapeHtml(t('watchEpilogueBtn'))}</button>`;
          const comicLink = ui.endTeamFates.querySelector('#end-epilogue-comic-btn');
          if (comicLink) {
            comicLink.addEventListener('click', () => {
              soundEngine.playClick();
              const arch = ep ? ep.id : 'architect';
              openComicStrip('strip_victory_epilogue', { archetypeId: arch, isRewatch: true });
            });
          }
        }
      };
    } else {
      factsText = t('fullWeekRewards');
    }

    headSummary = {
      rankGlyph: `${campaign.stagesCleared}/${campaign.totalStages}`,
      metrics: [
        {
          label: t('endHeadAttemptsLabel'),
          value: stageRetries === 0 ? t('endHeadFirstTry') : t('endHeadRetries', { n: stageRetries }),
        },
        { label: t('endHeadAutonomyLabel'), value: autonomyFor(weekL1, weekL2) },
      ],
      opts: {
        factual: true,
        stampSub: t(campaign.ending?.stampKey || 'endStampShippedSub'),
        stampCode: campaign.ending?.outcome === 'stopped' ? 'HOLD' : 'SHIPPED',
      },
    };
    const peakTileVal = peakStage ? t('tallyPeakStageVal', { peak: peakK, s: peakStage }) : `${peakK}k`;
    tallyItems = [
      { label: t('tallyPeakStack'), value: peakTileVal },
      { label: t('tallyRiskAndTornado'), value: `${riskBuilds} · ${tornadoHits}` },
      { label: t('tallyGuardrails'), value: t('tallyGuardrailsVal', { installed: installedCount, n: intercepts }) },
      { label: t('tallyMattHints'), value: t('tallyMattUsage', { hints: weekL1, direct: weekL2 }) },
    ];
  } else {
    portrait = {
      speaker: feedback.cause === 'tornado' ? 'bot' : 'matt',
      emotion: feedback.cause === 'tornado' ? 'tornado' : 'skeptic',
    };
    seal = t('endSealStageLost', { n: campaign.stageNum });
    title = t('lostTitle');
    const causeMap = {
      tornado: t('causeTornado'),
      misalignment: t('causeMisalignment'),
      deadline: t('causeDeadline', { n: campaign.stageNum }),
      repoHealth: t('causeRepoHealth'),
    };
    cause = causeMap[feedback.cause] || t('causeDeadline', { n: campaign.stageNum });
    const errors = (view.debrief?.entries || []).filter((e) => e.hoursLost && !e.rolledBack);
    const decision = errors.find((e) => ['specUnneeded', 'ticketsRepeated', 'needSpecFirst'].includes(e.notice)) || errors[0];
    if (decision) {
      const reason = decision.notice === 'needSpecFirst' ? t('earlySlices') : decision.consequence;
      cause += ` ${t('retryDecision', { cmd: decision.actionCmd, hours: decision.hoursLost, reason })}`;
    }

    headSummary = {
      rankGlyph: t('endStampStageMain', { n: campaign.stageNum }),
      metrics: [
        { label: t('endHeadDeadlineLabel'), value: t('endHeadDeadlineMissed') },
        { label: t('endHeadAutonomyLabel'), value: autonomyFor(weekL1, weekL2) },
      ],
      opts: {
        factual: true,
        stampSub: t('endStampDeadlineSub'),
        stampCode: 'DEADLINE',
      },
    };
    tallyItems = [
      { label: t('tallyPeakStackStage'), value: `${stagePeakK}k` },
      { label: t('tallyMistakeHours'), value: formatUnit(currentLocale, 'hour', stageHoursLost) },
      { label: t('tallyReviewBounces'), value: String(stageBounces) },
      { label: t('tallyGuardrails'), value: `${installedCount}/5` },
    ];
  }

  if (campaign.ending) {
    const end = campaign.ending;
    title = end.title;
    seal = t(end.stampKey);
    cause = end.next + (won ? '' : ` ${cause}`);
  }

  const showSecretBoss = won && !partialWeek;
  return {
    showTomorrowPlan: true,
    portrait,
    seal,
    title,
    archetype,
    cause,
    factsList,
    factsText,
    headSummary,
    tallyItems,
    debriefMode: won ? 'end-campaign-win' : 'end-stage-defeat',
    afterRender,
    footer: {
      showBossBtn: showSecretBoss,
      bossBtnText: t('bossModeBtn'),
      showDailyBtn: showSecretBoss,
      showArchiveBtn: false,
      showFreeRunBtn: showSecretBoss,
      freeRunBtnText: t('toFreeRunCta'),
      showCodexBtn: false,
      showSameSeedBtn: false,
      showWatchEpilogueBtn: false,
      watchEpilogueText: t('watchEpilogueBtn'),
      showRetryLevelBtn: !won,
      retryLevelText: !won ? t('retryStageBtn', { n: campaign.stageNum }) : undefined,
      showResumeCampaignBtn: false,
      showRestartBtn: true,
      restartBtnText: won ? t('endNewWeekShortBtn') : t('endRestartStage1Btn'),
      primaryBtn: showSecretBoss ? 'endDailyBtn' : (won ? 'restartBtn' : 'retryLevelBtn'),
    },
  };
}

export function renderEndModal(view, ctx) {
  const {
    ui,
    t,
    escapeHtml,
    currentLocale,
    activeComic,
    activeModal,
    activeDuelChallenge,
    lastRunEarnedTrophies,
    getEndWasVisible,
    setEndWasVisible,
    unlockTrophy,
    syncUnseenTrophiesUI,
    soundEngine,
    setModal,
    renderPortraitInto,
    renderTomorrowPlanInto,
    renderDebriefInto,
    S,
  } = ctx;

  const { status, campaign, run, daily, boss } = view;
  const shouldShow = status !== 'playing' && !activeComic && activeModal === null;
  ui.end.hidden = !shouldShow;

  if (!shouldShow) {
    setEndWasVisible(false);
    return;
  }

  const won = status === 'won';
  const isDaily = Boolean(daily && daily.active);
  const isBoss = Boolean(boss && boss.active);
  const isRun = Boolean(run && run.active);
  const overtimeStopped = Boolean(isRun && !won && (run.overtimeStopped || run.victoryLocked));
  const effectiveWin = won || overtimeStopped;
  const isShipWeekEnd = !isBoss && !isDaily && !isRun;
  const wasVisible = getEndWasVisible();

  const fold = document.querySelector('#plan-fold');
  if (fold) {
    fold.hidden = isBoss;
    fold.classList.toggle('can-fold', isShipWeekEnd && !won);
    if (!wasVisible || effectiveWin) fold.open = !(isShipWeekEnd && !won);
  }
  const nextModes = document.querySelector('#next-modes');
  if (nextModes) nextModes.hidden = true;

  ui.end.classList.toggle('lost', !effectiveWin);
  ui.end.classList.toggle('is-boss-win', Boolean(isBoss && won));
  ui.end.classList.toggle('is-boss-defeat', Boolean(isBoss && !won));
  ui.end.classList.toggle('is-ship-week-v2', isShipWeekEnd);

  // Reset optional mode-specific blocks before filling
  if (ui.restartBtn) ui.restartBtn.hidden = false;
  if (ui.endTeamFates) { ui.endTeamFates.hidden = true; ui.endTeamFates.innerHTML = ''; }
  if (ui.bossCertBox) { ui.bossCertBox.hidden = true; ui.bossCertBox.innerHTML = ''; }
  if (ui.endDuelVerdict) { ui.endDuelVerdict.hidden = true; ui.endDuelVerdict.innerHTML = ''; }
  ui.dailyShareBox.hidden = true;

  if (ui.endViralBar) {
    const showViral = effectiveWin && !(isShipWeekEnd && campaign && campaign.startStage > 1);
    ui.endViralBar.hidden = !showViral;
    if (ui.endSharePngBtn) ui.endSharePngBtn.hidden = !showViral;
    if (ui.endDuelBtn) ui.endDuelBtn.hidden = !(effectiveWin && (isDaily || isRun));
  }

  // Duel verdict comparison when playing a colleague's ?challenge=<base64> or ?duel=<base64>
  if (ui.endDuelVerdict && activeDuelChallenge) {
    const verdict = buildDuelVerdictData(activeDuelChallenge, view, currentLocale);
    if (verdict.visible) {
      ui.endDuelVerdict.hidden = false;
      const verdictClass = verdict.outcome === 'beat'
        ? 'is-beat'
        : verdict.outcome === 'draw'
          ? 'is-draw'
          : 'is-behind';
      ui.endDuelVerdict.className = `end-duel-verdict ${verdictClass}`;
      ui.endDuelVerdict.dataset.outcome = verdict.outcome || 'behind';
      ui.endDuelVerdict.textContent = verdict.text;
      if (verdict.validFinish && unlockTrophy('duel_challenger')) {
        if (!lastRunEarnedTrophies.includes('duel_challenger')) {
          lastRunEarnedTrophies.push('duel_challenger');
        }
        syncUnseenTrophiesUI();
      }
    }
  }

  // Newly unlocked trophies banner on end screen (visible across all modes)
  if (ui.endTrophiesBox) {
    if (lastRunEarnedTrophies.length > 0) {
      ui.endTrophiesBox.hidden = false;
      const itemsHtml = lastRunEarnedTrophies.map((id) => (
        `<li class="end-trophy-item"><span class="end-trophy-lead"><img class="end-trophy-art" src="assets/trophies/${escapeHtml(id)}.webp" alt="" loading="lazy" decoding="async" width="24" height="24"><strong>${escapeHtml(t(`trophy_${id}_title`))}</strong></span><span class="end-trophy-reward">— ${escapeHtml(t(`trophy_${id}_reward`))}</span></li>`
      )).join('');
      ui.endTrophiesBox.innerHTML =
        `<div class="end-trophies-head">`
        + `<span class="end-trophies-title">🏆 ${escapeHtml(t('endTrophiesTitle'))}</span>`
        + `</div>`
        + `<ul class="end-trophies-list">${itemsHtml}</ul>`
        + `<button type="button" class="ga-button tab-btn" id="end-trophies-btn">${escapeHtml(t('endTrophiesBtn'))}</button>`;
      const openBtn = ui.endTrophiesBox.querySelector('#end-trophies-btn');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          soundEngine.playClick();
          setModal('trophies');
        });
      }
    } else {
      ui.endTrophiesBox.hidden = true;
      ui.endTrophiesBox.innerHTML = '';
    }
  }

  const flags = { won, effectiveWin, overtimeStopped };
  const spec = isBoss
    ? buildBossEndSpec(view, ctx, flags)
    : isDaily
      ? buildDailyEndSpec(view, ctx, flags)
      : isRun
        ? buildRunEndSpec(view, ctx, flags)
        : buildCampaignEndSpec(view, ctx, flags);

  // Tomorrow's Plan on both victory (incl. locked Overtime stop) and defeat across Ship Week / Run / Daily
  if (spec.showTomorrowPlan) {
    const activePlanPolicy = S ? getModePolicy(S) : MODE_POLICIES.ship_week_v2;
    const localizedPlan = buildTomorrowPlan(S, currentLocale, activePlanPolicy);
    renderTomorrowPlanInto(ui.tomorrowPlanBox, localizedPlan);
  } else {
    renderTomorrowPlanInto(ui.tomorrowPlanBox, null);
  }

  // Shared header, portrait, cause, facts, tally & debrief rendering
  renderPortraitInto(ui.endPortrait, spec.portrait.speaker, spec.portrait.emotion);
  ui.endSeal.textContent = spec.seal;
  ui.endTitle.textContent = spec.title;
  if (spec.archetype) {
    ui.endArchetype.hidden = false;
    ui.endArchetype.textContent = spec.archetype;
  } else {
    ui.endArchetype.hidden = true;
  }
  ui.endCause.textContent = spec.cause;

  if (Array.isArray(spec.factsList) && spec.factsList.length > 0) {
    ui.endFacts.hidden = false;
    ui.endFacts.innerHTML = spec.factsList.map((f) => `<li>${escapeHtml(f)}</li>`).join('');
  } else if (spec.factsText) {
    ui.endFacts.hidden = false;
    ui.endFacts.textContent = spec.factsText;
  } else {
    ui.endFacts.hidden = true;
    ui.endFacts.innerHTML = '';
  }

  setEndHeadSummary(ui, escapeHtml, spec.headSummary.rankGlyph, spec.headSummary.metrics, spec.headSummary.opts);
  renderTallyItems(ui.tally, spec.tallyItems, escapeHtml);

  if (spec.debriefMode === 'none') {
    ui.endDebrief.innerHTML = '';
  } else if (spec.debriefMode === 'full-run') {
    renderDebriefInto(ui.endDebrief, S, { useFullRunLog: true });
  } else {
    renderDebriefInto(ui.endDebrief, S, { source: spec.debriefMode });
  }

  if (typeof spec.afterRender === 'function') {
    spec.afterRender();
  }

  applyEndFooterButtons(ui, spec.footer);

  if (!wasVisible) {
    setEndWasVisible(true);
    if (ui.endBodyScroll) ui.endBodyScroll.scrollTop = 0;
    ui.end.scrollTop = 0;
    const primary = ui.end.querySelector('button[data-primary]:not([hidden])') || ui.end.querySelector('button:not([hidden])');
    if (primary) primary.focus({ preventScroll: true });
  }
  requestAnimationFrame(() => updateEndScrollHint(ui));
}
