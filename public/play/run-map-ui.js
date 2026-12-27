// Run Map board, fork nodes, build bar disclosures, and Overtime choice modal UI.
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

export function renderRunMap({ elements, data, commands }) {
  const {
    panel,
    title,
    seedPill,
    recordPill,
    personaPill,
    daysTrack,
    overtimeStrip,
    forkGrid,
    buildBar,
  } = elements;
  const { view, locale, t, runBestDays } = data;
  const {
    renderPortraitInto,
    bindDisclosureTrigger,
    onChooseNode,
    getPersonaDisclosure,
    getFilesDisclosure,
    getGuardrailsDisclosure,
  } = commands;

  const { run, shelf, synergies } = view;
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
    const pName = view.persona && view.persona.name ? view.persona.name : '';
    personaPill.hidden = !pName;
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

  // Tier 3: Bottom build card tray (#run-map-build-bar) with Class B inspectors (NO .ga-button)
  const repoFiles = shelf.filter((i) => i.scope === 'repo' && !i.id.startsWith('chip-')).map((i) => i.code);
  const synList = synergies || [];
  const synNames = synList.map((s) => s.name);
  const maxSlots = view.maxRetroSlots || 4;
  buildBar.innerHTML = '';

  const makeBuildBtn = (kind, labelText, valueText, getPayload, metaType, { portrait = null, countBadge = '' } = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'run-build-chip info-disclosure-btn';
    b.dataset.runBuild = kind;
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'card-info');
    if (portrait) {
      const pWrap = document.createElement('span');
      pWrap.className = 'run-build-avatar';
      pWrap.setAttribute('aria-hidden', 'true');
      renderPortraitInto(pWrap, portrait.speaker, portrait.emotion);
      b.appendChild(pWrap);
    }
    const copy = document.createElement('span');
    copy.className = 'run-build-copy';
    copy.innerHTML =
      `<span class="run-build-label">${escapeHtml(labelText.replace(/^·\s*/, ''))}`
      + (countBadge ? ` <span class="run-build-count">${escapeHtml(countBadge)}</span>` : '')
      + `</span>`
      + `<b class="run-build-value">${escapeHtml(valueText)}</b>`;
    b.appendChild(copy);
    bindDisclosureTrigger(b, getPayload, { type: metaType });
    return b;
  };

  if (view.persona) {
    const pArt = PERSONA_PORTRAIT_MAP[view.persona.id] || PERSONA_PORTRAIT_MAP.default;
    buildBar.appendChild(makeBuildBtn(
      'persona',
      t('runMapBuildPersona'),
      view.persona.name,
      getPersonaDisclosure,
      'run-map-persona',
      { portrait: pArt },
    ));
  }
  buildBar.appendChild(makeBuildBtn(
    'files',
    t('runMapBuildShelf'),
    repoFiles.join(', ') || 'docs/agents',
    getFilesDisclosure,
    'run-map-files',
    { countBadge: String(repoFiles.length || 1) },
  ));
  buildBar.appendChild(makeBuildBtn(
    'guardrails',
    t('runMapBuildSynergies'),
    synNames.length ? synNames.join(', ') : t('runMapBuildNone'),
    getGuardrailsDisclosure,
    'run-map-guardrails',
    { countBadge: `${synList.length}/${maxSlots}` },
  ));
  if ((run.bonusHoursCarry || 0) > 0) {
    const bonusEl = document.createElement('span');
    bonusEl.className = 'run-map-bonus-pill';
    bonusEl.textContent = `⏱ ${t('runMapBuildBonusHours', { n: run.bonusHoursCarry })}`;
    buildBar.appendChild(bonusEl);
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
      : '')
    + `<div class="tally-item">${escapeHtml(t('meterRepoHealth'))}<strong>${snapHp}%</strong></div>`
    + `<div class="tally-item">${escapeHtml(t('tallyRetroSynergies'))}<strong>${(synergies || []).length}</strong></div>`
    + `<div class="tally-item">${escapeHtml(t('tallyRunSeed'))}<strong>#${run.seed}</strong></div>`;
  finishBtn.textContent = t('overtimeFinishBtn');
  enterBtn.textContent = t('overtimeEnterBtn', { n: run.day + 1 });
}
