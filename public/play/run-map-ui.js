// Run Map board, fork nodes, left-rail Run Build Summary, route-tradeoff hint, and Overtime choice modal UI.
// Narrow { elements, data, commands } contract — zero global ui bag, zero raw kernel.S, zero circular imports.

import { formatUnit } from './i18n/plural.js';
import {
  PERSONA_PORTRAIT_MAP,
  escapeHtml,
  normalizeLegacyScenarioIntro,
} from './ui-shared.js';

export { PERSONA_PORTRAIT_MAP };

export const RUN_MAP_ART_TYPES = new Set([
  'prod_bug',
  'debt_audit',
  'wayfinder_epic',
  'product_feature',
  'friday_boss',
]);

export function buildRunMapRouteHint(view, locale, t) {
  const run = view && view.run ? view.run : {};
  const choices = Array.isArray(run.currentChoices) ? run.currentChoices : [];
  const hp = Math.max(0, Math.min(100, Math.round(Number(view?.resources?.repoHealth ?? 100) || 0)));
  const synCount = Array.isArray(view?.synergies) ? view.synergies.length : 0;
  const maxSlots = Number(view?.maxRetroSlots) || 4;
  const debtTaxK = Number(view?.trail?.debtTaxK) || 0;

  if (choices.length <= 1) {
    return {
      title: t('runMapHintTitle'),
      advice: t('runMapHintBoss', { hp, have: synCount, max: maxSlots }),
      compareLine: '',
    };
  }

  const [c0, c1] = choices;
  const name0 = c0.scenarioTitle || c0.title || t(`runNode_${c0.type}`);
  const name1 = c1.scenarioTitle || c1.title || t(`runNode_${c1.type}`);
  const h0 = typeof c0.hoursBudget === 'number' ? formatUnit(locale, 'hour', c0.hoursBudget) : '—';
  const h1 = typeof c1.hoursBudget === 'number' ? formatUnit(locale, 'hour', c1.hoursBudget) : '—';
  const r0 = t(c0.hasRetro ? 'runNodeRetroYes' : 'runNodeRetroNo');
  const r1 = t(c1.hasRetro ? 'runNodeRetroYes' : 'runNodeRetroNo');
  const haz0 = Array.isArray(c0.hazards) ? c0.hazards.length : 0;
  const haz1 = Array.isArray(c1.hazards) ? c1.hazards.length : 0;

  const hazLabel = (count) => (count > 0
    ? t('runMapHintHazardsCount', { threats: formatUnit(locale, 'threat', count) })
    : t('runMapHintCleanNode'));

  let advice;
  const auditIdx = c0.type === 'debt_audit' ? 0 : (c1.type === 'debt_audit' ? 1 : -1);
  if (auditIdx !== -1 && (hp <= 70 || debtTaxK > 0)) {
    const pick = auditIdx + 1;
    const other = auditIdx === 0 ? 2 : 1;
    advice = t('runMapHintLowHpAudit', {
      hp,
      pick,
      pickName: auditIdx === 0 ? name0 : name1,
      other,
      otherName: auditIdx === 0 ? name1 : name0,
    });
  } else if (Boolean(c0.hasRetro) !== Boolean(c1.hasRetro) && synCount < maxSlots) {
    const retroIdx = c0.hasRetro ? 0 : 1;
    const pick = retroIdx + 1;
    const other = retroIdx === 0 ? 2 : 1;
    advice = t('runMapHintGuardrailVsTempo', {
      have: synCount,
      max: maxSlots,
      pick,
      pickName: retroIdx === 0 ? name0 : name1,
      other,
      otherName: retroIdx === 0 ? name1 : name0,
    });
  } else {
    const score0 = (Number(c0.hoursBudget) || 0) - haz0 * 1.5;
    const score1 = (Number(c1.hoursBudget) || 0) - haz1 * 1.5;
    const saferIdx = score0 >= score1 ? 0 : 1;
    const pick = saferIdx + 1;
    const other = saferIdx === 0 ? 2 : 1;
    advice = t('runMapHintHoursCompare', {
      hp,
      pick,
      pickName: saferIdx === 0 ? name0 : name1,
      pickHours: saferIdx === 0 ? h0 : h1,
      pickHazards: hazLabel(saferIdx === 0 ? haz0 : haz1),
      other,
      otherName: saferIdx === 0 ? name1 : name0,
      otherHours: saferIdx === 0 ? h1 : h0,
      otherHazards: hazLabel(saferIdx === 0 ? haz1 : haz0),
    });
  }

  return {
    title: t('runMapHintTitle'),
    advice,
    compareLine: t('runMapHintCompareRow', {
      n1: name0,
      h1: h0,
      r1: r0,
      n2: name1,
      h2: h1,
      r2: r1,
    }),
  };
}

export function renderRunMap({ elements, data, commands }) {
  const {
    panel,
    title,
    seedPill,
    recordPill,
    personaPill,
    daysTrack,
    overtimeStrip,
    hintBanner,
    forkGrid,
    buildBar,
    buildSummary,
  } = elements;
  const { view, locale, t, runBestDays, mapHintOpen } = data;
  const {
    renderPortraitInto,
    bindDisclosureTrigger,
    onChooseNode,
    onDismissMapHint,
    getPersonaDisclosure,
    getHealthDisclosure,
    getFilesDisclosure,
    getGuardrailsDisclosure,
  } = commands;

  const { run, shelf, synergies, resources } = view;
  const isOvertime = Boolean(run.isOvertime || (run.overtimeDay || 0) > 0 || (run.day || 1) > 5);
  panel.classList.toggle('is-overtime', isOvertime);
  title.textContent = isOvertime
    ? t('runMapOvertimeTitle', { n: run.day })
    : t('runMapTitle');
  seedPill.textContent = t('runMapSeed', { seed: run.seed });
  if (runBestDays > 0) {
    recordPill.hidden = false;
    recordPill.textContent = t('runMapRecord', { days: formatUnit(locale, 'day', runBestDays) });
  } else {
    recordPill.hidden = true;
  }
  if (personaPill) {
    // Persona lives in the left-rail Run Build Summary; hide duplicate header pill when rail is present.
    const pName = view.persona && view.persona.name ? view.persona.name : '';
    personaPill.hidden = Boolean(buildSummary) || !pName;
    if (pName) personaPill.textContent = `👤 ${pName}`;
  }

  // Tier 1: Visual 5-day route graph (collapses to golden stamp + fiery Overtime track on Day 6+)
  const completedTypeByDay = new Map();
  for (const cn of (run.completedNodes || [])) {
    if (cn && typeof cn.day === 'number' && cn.type) {
      completedTypeByDay.set(cn.day, cn.type);
    }
  }
  daysTrack.innerHTML = '';
  daysTrack.classList.toggle('is-overtime-track', isOvertime);

  const makeRouteNode = ({ label, state, nodeType = '', isBossDay = false, isOtDay = false, isWeekStamp = false }) => {
    const step = document.createElement('div');
    step.className = 'run-day-step';
    if (isWeekStamp) step.classList.add('is-week-done');
    if (state === 'done') step.classList.add('done');
    else if (state === 'current') step.classList.add('current');
    else step.classList.add('upcoming');
    if (isBossDay) step.classList.add('is-boss-day');
    if (isOtDay) step.classList.add('overtime');
    if (nodeType && RUN_MAP_ART_TYPES.has(nodeType)) step.classList.add(`type-${nodeType}`);
    const badgeHtml = isWeekStamp
      ? ''
      : state === 'done'
        ? '<span class="run-day-dot is-done" aria-hidden="true">✓</span>'
        : state === 'current'
          ? '<span class="run-day-dot is-current" aria-hidden="true"></span>'
          : `<span class="run-day-dot" aria-hidden="true">${isBossDay ? '★' : '·'}</span>`;
    step.innerHTML = `${badgeHtml}<span class="run-day-label">${escapeHtml(label)}</span>`;
    return step;
  };

  if (isOvertime) {
    daysTrack.appendChild(makeRouteNode({
      label: t('runMapWeekDoneStamp'),
      state: 'done',
      isWeekStamp: true,
    }));
    const otDays = (run.mapDays || []).filter((d) => d && (d.day > 5 || (d.overtimeDay || 0) > 0));
    const hasCurrentOt = otDays.some((d) => d.day === run.day);
    const trackDays = hasCurrentOt
      ? otDays
      : [...otDays, { day: run.day, completed: false, label: t('runMapDay_overtime', { day: run.day }) }];
    trackDays.forEach((d) => {
      const state = d.completed ? 'done' : d.day === run.day ? 'current' : 'upcoming';
      daysTrack.appendChild(makeRouteNode({
        label: d.label || t('runMapDay_overtime', { day: d.day }),
        state,
        nodeType: completedTypeByDay.get(d.day) || '',
        isOtDay: true,
      }));
    });
  } else {
    for (const d of (run.mapDays || [])) {
      const state = d.completed ? 'done' : d.day === run.day ? 'current' : 'upcoming';
      daysTrack.appendChild(makeRouteNode({
        label: d.label,
        state,
        nodeType: completedTypeByDay.get(d.day) || '',
        isBossDay: Boolean(d.isBoss || d.day === 5),
        isOtDay: d.day > 5,
      }));
    }
  }

  // Overtime current-day active modifiers strip (strictly above #run-fork-grid)
  if (overtimeStrip) {
    const otMods = Array.isArray(run.overtimeModifiers) ? run.overtimeModifiers : [];
    if (run.overtimeDay > 0 && otMods.length > 0) {
      overtimeStrip.hidden = false;
      overtimeStrip.innerHTML =
        `<img class="run-map-overtime-art" src="assets/run-map/overtime_fire.webp" alt="" width="108" height="36" loading="lazy" decoding="async">`
        + `<div class="run-map-overtime-copy">`
        + `<span class="run-map-overtime-head">🔥 ${escapeHtml(t('overtimePreviewHead', { n: run.day }))}</span>`
        + `<div class="run-map-overtime-pills">`
        + otMods.map((mod) => `<span class="run-map-overtime-pill${mod.isMilestone ? ' is-milestone' : ''}">${escapeHtml(mod.text)}</span>`).join('')
        + `</div>`
        + `</div>`;
    } else {
      overtimeStrip.hidden = true;
      overtimeStrip.innerHTML = '';
    }
  }

  // Optional inline Ask Matt route-tradeoff hint banner (no rank penalty)
  if (hintBanner) {
    if (mapHintOpen) {
      const hint = buildRunMapRouteHint(view, locale, t);
      const hintSig = `${locale}|${hint.title}|${hint.advice}|${hint.compareLine}`;
      hintBanner.hidden = false;
      if (hintBanner.dataset.sig !== hintSig) {
        hintBanner.dataset.sig = hintSig;
        hintBanner.innerHTML =
          `<div class="run-map-hint-portrait" aria-hidden="true"></div>`
          + `<div class="run-map-hint-copy">`
          + `<span class="run-map-hint-head">${escapeHtml(hint.title)}</span>`
          + `<p class="run-map-hint-text">${escapeHtml(hint.advice)}</p>`
          + (hint.compareLine ? `<div class="run-map-hint-compare">${escapeHtml(hint.compareLine)}</div>` : '')
          + `</div>`
          + `<button type="button" class="run-map-hint-close" aria-label="${escapeHtml(t('closeBtn'))}">×</button>`;
        const portEl = hintBanner.querySelector('.run-map-hint-portrait');
        if (portEl) renderPortraitInto(portEl, 'matt', 'explain');
        const closeBtn = hintBanner.querySelector('.run-map-hint-close');
        if (closeBtn && typeof onDismissMapHint === 'function') {
          closeBtn.addEventListener('click', () => onDismissMapHint());
        }
      }
    } else {
      hintBanner.hidden = true;
      delete hintBanner.dataset.sig;
      hintBanner.innerHTML = '';
    }
  }

  const safeHealth = Math.max(0, Math.min(100, Math.round(Number(resources?.repoHealth ?? 100) || 0)));
  const healthLevel = safeHealth <= 35 ? 'danger' : safeHealth <= 60 ? 'warn' : 'ok';
  const debtTaxK = Number(view?.trail?.debtTaxK) || 0;

  // Compact mobile Repo Health strip surfaced directly above route cards on <= 780px
  if (panel && forkGrid) {
    let mobileHealthBtn = panel.querySelector('#run-map-mobile-health');
    if (!mobileHealthBtn) {
      mobileHealthBtn = document.createElement('button');
      mobileHealthBtn.type = 'button';
      mobileHealthBtn.id = 'run-map-mobile-health';
      mobileHealthBtn.className = 'run-map-mobile-health info-disclosure-btn';
      mobileHealthBtn.dataset.statId = 'health';
      mobileHealthBtn.setAttribute('aria-expanded', 'false');
      mobileHealthBtn.setAttribute('aria-controls', 'card-info');
      if (typeof getHealthDisclosure === 'function') {
        bindDisclosureTrigger(mobileHealthBtn, getHealthDisclosure, { type: 'stat', id: 'health' });
      }
      panel.insertBefore(mobileHealthBtn, forkGrid);
    }
    mobileHealthBtn.dataset.gaLevel = healthLevel;
    const carryPill = (run.bonusHoursCarry || 0) > 0
      ? `<span class="run-map-bonus-pill">⏱ ${escapeHtml(t('runMapBuildBonusHours', { n: run.bonusHoursCarry }))}</span>`
      : '';
    const debtPill = debtTaxK > 0
      ? `<span class="run-build-debt-pill">⚠ ${escapeHtml(t('runBuildDebtPill'))}</span>`
      : '';
    const mobHealthSig = `${locale}|${safeHealth}|${healthLevel}|${run.bonusHoursCarry || 0}|${debtTaxK}`;
    if (mobileHealthBtn.dataset.sig !== mobHealthSig) {
      mobileHealthBtn.dataset.sig = mobHealthSig;
      mobileHealthBtn.innerHTML =
        `<span class="rmmh-main">`
        + `<span class="rmmh-label">${escapeHtml(t('meterRepoHealth'))}</span>`
        + `<strong class="rmmh-val is-${healthLevel}">${safeHealth}%</strong>`
        + `<span class="measure-bar rmmh-bar" aria-hidden="true"><span class="measure-fill ${healthLevel === 'danger' ? 'danger' : healthLevel === 'warn' ? 'risk' : ''}" style="width:${safeHealth}%"></span></span>`
        + `<span class="disc-cue" aria-hidden="true">ⓘ</span>`
        + `</span>`
        + ((carryPill || debtPill) ? `<span class="rmmh-pills">${carryPill}${debtPill}</span>` : '');
    }
  }

  // Tier 2: Two equal-weight fork cards with WebP banners and Class A buttons (NO data-primary on choose_node_0)
  forkGrid.innerHTML = '';
  const choices = run.currentChoices || [];
  choices.forEach((node, idx) => {
    const actId = idx === 1 ? 'choose_node_1' : 'choose_node_0';
    const artType = RUN_MAP_ART_TYPES.has(node.type) ? node.type : 'product_feature';
    const card = document.createElement('article');
    card.className = `run-node-card type-${artType}`;

    const banner = document.createElement('div');
    banner.className = 'run-node-banner';
    banner.innerHTML =
      `<img class="run-node-art" src="assets/run-map/${artType}.webp" alt="" loading="lazy" decoding="async">`
      + `<div class="run-node-banner-pills">`
      + `<span class="run-type-pill">${escapeHtml(t(`runNode_${node.type}`))}</span>`
      + (typeof node.hoursBudget === 'number'
        ? `<span class="run-hours-pill">⏱ ${escapeHtml(formatUnit(locale, 'hour', node.hoursBudget))}</span>`
        : '')
      + `<span class="run-retro-pill ${node.hasRetro ? 'is-yes' : 'is-no'}">${escapeHtml(t(node.hasRetro ? 'runNodeRetroYes' : 'runNodeRetroNo'))}</span>`
      + `</div>`;

    const body = document.createElement('div');
    body.className = 'run-node-body';

    const head = document.createElement('div');
    head.className = 'run-node-head';
    const port = document.createElement('div');
    port.className = 'portrait-frame portrait-sm';
    const nodePortrait = normalizeLegacyScenarioIntro(
      { speaker: node.speaker || 'lena', emotion: node.emotion || 'pitch' },
      node.scenarioId,
    );
    renderPortraitInto(port, nodePortrait.speaker || 'lena', nodePortrait.emotion || 'pitch');

    const titleWrap = document.createElement('div');
    titleWrap.className = 'run-node-title-wrap';
    titleWrap.innerHTML =
      `<div class="run-node-meta">`
      + `<span class="mission-domain">${escapeHtml(node.domainLabel || '')}</span>`
      + `</div>`
      + `<h3 class="run-node-title">${escapeHtml(node.scenarioTitle || node.title)}</h3>`;
    head.append(port, titleWrap);

    const sub = document.createElement('p');
    sub.className = 'run-node-sub';
    sub.textContent = node.subtitle || '';

    const hazList = Array.isArray(node.hazards) ? node.hazards : [];
    const hazRow = hazList.length > 0 ? document.createElement('div') : null;
    if (hazRow) {
      hazRow.className = 'run-node-hazards';
      hazRow.innerHTML =
        `<span class="run-hazards-label">${escapeHtml(t('runNodeHazardsLabel'))}</span>`
        + hazList.map((h) => `<span class="run-hazard-pill">${escapeHtml(h.label)}</span>`).join('');
    }

    const trade = document.createElement('div');
    trade.className = 'run-trade-rows';
    trade.innerHTML =
      `<div class="run-trade-pill risk"><strong>${escapeHtml(t('runRiskLabel'))}</strong> <span>${escapeHtml(node.riskLabel)}</span></div>`
      + `<div class="run-trade-pill reward"><strong>${escapeHtml(t('runRewardLabel'))}</strong> <span>${escapeHtml(node.rewardLabel)}</span></div>`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ga-button run-node-btn type-${artType}`;
    btn.dataset.gaAction = actId;
    btn.textContent = `${t('runChooseNode')} (${idx + 1})`;
    btn.addEventListener('click', () => onChooseNode(actId));

    if (hazRow) body.append(head, sub, hazRow, trade, btn);
    else body.append(head, sub, trade, btn);
    card.append(banner, body);
    forkGrid.appendChild(card);
  });

  // Left-rail Run Build Summary inside #bot-world (replaces redundant bottom #run-map-build-bar)
  const repoFiles = (shelf || []).filter((i) => i.scope === 'repo' && !i.id.startsWith('chip-')).map((i) => i.code);
  const synList = synergies || [];
  const maxSlots = view.maxRetroSlots || 4;

  if (buildBar) {
    buildBar.hidden = true;
    buildBar.innerHTML = '';
  }

  if (buildSummary) {
    const lockedRank = run.fiveDayRank && run.fiveDayRank.rank ? run.fiveDayRank.rank : '';
    const otCleared = Number(run.overtimeCleared) || 0;
    const otDayNum = Number(run.overtimeDay) || Math.max(1, (run.day || 6) - 5);
    const summarySig = [
      locale,
      isOvertime ? 'ot' : 'reg',
      run.day || 1,
      otDayNum,
      otCleared,
      lockedRank,
      view.persona ? `${view.persona.id}:${view.persona.name}` : '',
      safeHealth,
      run.bonusHoursCarry || 0,
      debtTaxK,
      repoFiles.join(','),
      synList.map((s) => `${s.id}:${s.name}:${s.cursed ? 1 : 0}`).join(','),
      maxSlots,
    ].join('|');
    buildSummary.classList.toggle('is-overtime', isOvertime);
    if (buildSummary.dataset.sig !== summarySig) {
      buildSummary.dataset.sig = summarySig;
      buildSummary.innerHTML = '';

      // Rail header matching .bot-top-bar chrome
      const railTop = document.createElement('div');
      railTop.className = 'run-build-top';
      railTop.innerHTML =
        `<div class="bot-world-label">`
        + `<span class="bot-led" aria-hidden="true"></span>`
        + `<span class="bot-world-title">${escapeHtml(t('runBuildSummaryTitle'))}</span>`
        + `</div>`
        + `<span class="run-build-phase-pill ${isOvertime ? 'is-overtime' : ''}">`
        + escapeHtml(isOvertime ? t('runBuildOtPill', { n: otDayNum }) : t('runBuildDayPill', { n: run.day || 1 }))
        + `</span>`;
      buildSummary.appendChild(railTop);

      const makeRailChip = (kind, getPayload, metaType) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'run-build-chip info-disclosure-btn';
        b.dataset.runBuild = kind;
        b.setAttribute('aria-expanded', 'false');
        b.setAttribute('aria-controls', 'card-info');
        if (typeof getPayload === 'function') {
          bindDisclosureTrigger(b, getPayload, { type: metaType, id: kind });
        }
        return b;
      };

      // 1. Active Persona card (portrait + name + bonus)
      if (view.persona) {
        const pArt = PERSONA_PORTRAIT_MAP[view.persona.id] || PERSONA_PORTRAIT_MAP.default;
        const personaBtn = makeRailChip('persona', getPersonaDisclosure, 'run-map-persona');
        const pWrap = document.createElement('span');
        pWrap.className = 'run-build-avatar is-lg';
        pWrap.setAttribute('aria-hidden', 'true');
        const copy = document.createElement('span');
        copy.className = 'run-build-copy';
        copy.innerHTML =
          `<span class="run-build-label">${escapeHtml(t('runMapBuildPersona').replace(/:\s*$/, ''))}`
          + (view.persona.role ? ` <span class="run-build-count">${escapeHtml(view.persona.role)}</span>` : '')
          + `</span>`
          + `<b class="run-build-value">${escapeHtml(view.persona.name)}</b>`
          + (view.persona.bonus ? `<span class="run-build-sub">${escapeHtml(view.persona.bonus)}</span>` : '');
        personaBtn.append(pWrap, copy);
        buildSummary.appendChild(personaBtn);
        renderPortraitInto(pWrap, pArt.speaker, pArt.emotion);
      }

      // 2. Repo Health meter + carry hours / debt tax badges
      const healthBtn = makeRailChip('health', getHealthDisclosure, 'stat');
      healthBtn.dataset.statId = 'health';
      healthBtn.dataset.gaLevel = healthLevel;
      const carryPillHtml = (run.bonusHoursCarry || 0) > 0
        ? `<span class="run-map-bonus-pill">⏱ ${escapeHtml(t('runMapBuildBonusHours', { n: run.bonusHoursCarry }))}</span>`
        : '';
      const debtPillHtml = debtTaxK > 0
        ? `<span class="run-build-debt-pill">⚠ ${escapeHtml(t('runBuildDebtPill'))}</span>`
        : '';
      healthBtn.innerHTML =
        `<span class="run-build-health-head">`
        + `<span class="run-build-label">${escapeHtml(t('meterRepoHealth'))}</span>`
        + `<b class="run-build-health-val is-${healthLevel}">${safeHealth}%</b>`
        + `</span>`
        + `<span class="measure-bar" aria-hidden="true"><span class="measure-fill ${healthLevel === 'danger' ? 'danger' : healthLevel === 'warn' ? 'risk' : ''}" style="width:${safeHealth}%"></span></span>`
        + ((carryPillHtml || debtPillHtml) ? `<span class="run-build-meta-pills">${carryPillHtml}${debtPillHtml}</span>` : '');
      buildSummary.appendChild(healthBtn);

      // 3. Overtime status / milestone block (when in Overtime)
      if (isOvertime) {
        const otCard = document.createElement('div');
        otCard.className = 'run-build-ot-card';
        const milestoneText = otDayNum >= 6 ? t('runBuildOtMilestoneActive') : t('runBuildOtMilestoneNext');
        otCard.innerHTML =
          `<div class="run-build-ot-head">`
          + `<span class="run-build-ot-title">🔥 ${escapeHtml(t('runBuildOtStatusTitle'))}</span>`
          + (lockedRank ? `<span class="run-build-ot-rank">★ ${escapeHtml(t('runBuildOtRankLocked', { rank: lockedRank }))}</span>` : '')
          + `</div>`
          + `<div class="run-build-ot-meta">`
          + `<span>${escapeHtml(t('runBuildOtCleared', { days: formatUnit(locale, 'day', otCleared) }))}</span>`
          + `<span class="run-build-ot-milestone">${escapeHtml(milestoneText)}</span>`
          + `</div>`;
        buildSummary.appendChild(otCard);
      }

      // 4. Repo Files summary
      const filesBtn = makeRailChip('files', getFilesDisclosure, 'run-map-files');
      const displayFiles = repoFiles.length ? repoFiles : ['docs/agents'];
      filesBtn.innerHTML =
        `<span class="run-build-section-head">`
        + `<span class="run-build-label">${escapeHtml(t('runMapBuildShelf').replace(/:\s*$/, ''))}</span>`
        + `<span class="run-build-count">${escapeHtml(String(displayFiles.length))}</span>`
        + `</span>`
        + `<span class="run-build-file-tags">`
        + displayFiles.map((code) => `<span class="run-build-file-tag">${escapeHtml(code)}</span>`).join('')
        + `</span>`;
      buildSummary.appendChild(filesBtn);

      // 5. Env Guardrails slot grid (filled + empty slots)
      const guardBtn = makeRailChip('guardrails', getGuardrailsDisclosure, 'run-map-guardrails');
      const slotItems = [];
      for (let i = 0; i < maxSlots; i += 1) {
        const syn = synList[i];
        if (syn) {
          const isCursed = Boolean(syn.cursed || syn.rarity === 'cursed');
          slotItems.push(
            `<span class="run-build-slot is-filled${isCursed ? ' is-cursed' : ''}">${isCursed ? '☠ ' : '★ '}${escapeHtml(syn.name)}</span>`,
          );
        } else {
          slotItems.push(`<span class="run-build-slot is-empty">${escapeHtml(t('runBuildSlotEmpty'))}</span>`);
        }
      }
      guardBtn.innerHTML =
        `<span class="run-build-section-head">`
        + `<span class="run-build-label">${escapeHtml(t('runMapBuildSynergies').replace(/^·\s*/, '').replace(/:\s*$/, ''))}</span>`
        + `<span class="run-build-count">${escapeHtml(`${synList.length}/${maxSlots}`)}</span>`
        + `</span>`
        + `<span class="run-build-slots-grid">${slotItems.join('')}</span>`;
      buildSummary.appendChild(guardBtn);
    }
  }
}

export function renderOvertimeModal({ elements, data, commands }) {
  const {
    modal,
    portrait,
    seal,
    title,
    desc,
    lockedNote,
    preview,
    tally,
    finishBtn,
    enterBtn,
  } = elements;
  const { view, locale, t, visible } = data;
  const { renderPortraitInto } = commands;

  modal.hidden = !visible;
  if (!visible) return;

  const { run, resources, synergies } = view;
  renderPortraitInto(portrait, 'lena', 'happy');
  seal.textContent = run.isOvertime
    ? t('overtimeSealContinue', { n: run.day })
    : t('overtimeSealBoss');
  if (seal && seal.parentElement) {
    let seedBadge = seal.parentElement.querySelector('#overtime-seed-pill');
    if (!seedBadge) {
      seedBadge = document.createElement('span');
      seedBadge.id = 'overtime-seed-pill';
      seedBadge.className = 'run-seed-pill overtime-seed-pill';
      seal.insertAdjacentElement('afterend', seedBadge);
    }
    seedBadge.textContent = t('runMapSeed', { seed: run.seed });
  }
  title.textContent = run.isOvertime
    ? t('overtimeContinueTitle', { n: run.day })
    : t('overtimeTitle');
  desc.textContent = t('overtimeDesc');
  const lockedRankGlyph = (run.fiveDayRank && run.fiveDayRank.rank) || (view.rank && view.rank.rank) || '';
  if (lockedNote) {
    lockedNote.textContent = lockedRankGlyph
      ? t('overtimeVictoryLockedNoteRank', { rank: lockedRankGlyph })
      : t('overtimeVictoryLockedNote');
  }
  if (preview) {
    const nextPrev = run.nextOvertimePreview;
    if (nextPrev && Array.isArray(nextPrev.modifiers) && nextPrev.modifiers.length > 0) {
      preview.hidden = false;
      preview.innerHTML =
        `<div class="overtime-preview-head">${escapeHtml(t('overtimePreviewHead', { n: nextPrev.day }))}</div>`
        + `<ul class="overtime-preview-list">${nextPrev.modifiers.map((m) => `<li${m.isMilestone ? ' class="is-milestone"' : ''}>${escapeHtml(m.text)}</li>`).join('')}</ul>`;
    } else {
      preview.hidden = true;
      preview.innerHTML = '';
    }
  }
  const snapHp = (run.lastClosedSnapshot && typeof run.lastClosedSnapshot.repoHealth === 'number')
    ? run.lastClosedSnapshot.repoHealth
    : resources.repoHealth;
  tally.innerHTML =
    `<div class="tally-item">${escapeHtml(t('tallyDaysCleared'))}<strong>${escapeHtml(formatUnit(locale, 'day', (run.completedNodes || []).length))}</strong></div>`
    + (lockedRankGlyph
      ? `<div class="tally-item">${escapeHtml(t('tallyFiveDayRankLocked'))}<strong>${escapeHtml(lockedRankGlyph)}</strong></div>`
      : `<div class="tally-item">${escapeHtml(t('tallyRunSeed'))}<strong>#${run.seed}</strong></div>`)
    + `<div class="tally-item">${escapeHtml(t('meterRepoHealth'))}<strong>${snapHp}%</strong></div>`
    + `<div class="tally-item">${escapeHtml(t('tallyRetroSynergies'))}<strong>${(synergies || []).length}</strong></div>`;
  finishBtn.textContent = t('overtimeFinishBtn');
  enterBtn.textContent = t('overtimeEnterBtn', { n: run.day + 1 });
}
