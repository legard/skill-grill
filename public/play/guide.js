// Read-only projections. No solver, simulation, or writes to the run snapshot.
import { formatCodexPrompt, getCodexCardArtPath } from './codex.js';
import { formatRub } from './i18n/plural.js';

export const groups = {
  memory: ['clear', 'compact', 'handoff', 'subagent'],
  build: ['implement', 'implement-spec'],
  scope: ['grill', 'grill-me', 'wayfinder'],
  diag: ['triage', 'diagnose', 'arch'],
};

const GROUP_TITLES = {
  memory: 'bookMemoryTitle',
  build: 'bookBuildTitle',
  scope: 'bookScopeTitle',
  diag: 'bookDiagTitle',
};
export const pilot = [
  'clear',
  'compact',
  'handoff',
  'subagent',
  'grill',
  'grill-me',
  'to-spec',
  'to-tickets',
  'implement',
  'implement-spec',
  'diagnose',
  'wayfinder',
];

function safeRouteCount(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.min(999, Math.floor(n)) : fallback;
}

export function currentRoute(view, S) {
  const m = view.mission;
  if (!m || view.status !== 'playing' || m.retroWindow || view.boss.active
      || (view.run.active && S.run.phase !== 'stage')) return null;
  const id = m.offRepo ? 'off_repo' : m.bugOnly ? 'bug' : m.epicScale ? 'epic' : m.multiTicket ? 'multi' : 'single';
  const nodes = [];
  const add = (name, done, count = '') => nodes.push({ name, done: Boolean(done), count });
  const files = S.shelf;
  const prep = m.prepItems.filter(item => {
    if (item.id === 'diagnose') return !m.bugOnly;
    if (item.id === 'grill') return m.multiTicket && !m.epicScale;
    return item.id !== 'wayfinder';
  });
  const ready = prep.filter(item => item.done).length;
  if (prep.length) add('Prep', ready === prep.length, `${ready}/${prep.length}`);
  if (m.billing) {
    add('Map', files.wayfinderMap);
    add('Branches', S.mission.wayfound);
    add('Spec', files.spec);
  } else if (m.bugOnly) {
    add('Fix', S.mission.bugFixed);
    add('Test', S.mission.bugFixed);
  } else if (m.offRepo) {
    add('Interview', S.mission.grilled);
    add('Result', false);
  } else {
    if (m.epicScale) {
      const map = files.wayfinderMap;
      add('Map', map);
      add('Branches', S.mission.wayfound, map ? `${safeRouteCount(map.resolved)}/${safeRouteCount(map.total)}` : '');
      if (map?.destination === 'spec') add('Plan', files.spec && files.tickets);
      else if (map) add('Direct', S.mission.wayfound);
    } else if (m.multiTicket) {
      if (!S.mission.preloadedOwnTicket) add('Spec', files.spec);
      add('Tickets', files.tickets);
    } else if (S.mission.needsGrill) add('Scope', S.mission.grilled);
    const total = safeRouteCount(m.ticketsTotal, 1) || 1;
    const doneCount = safeRouteCount(files.ticketsDoneCount, 0);
    add('Build', doneCount >= total, view.project && !m.ticketsTotal ? '' : `${doneCount}/${total}`);
    add('Result', false);
  }
  // Fold a completed group, or defer the final result until preparation is complete.
  if (nodes.length > 5) nodes.splice(nodes[0].done ? 0 : 5, 1);
  return { id, nodes, files: [files.glossary && 'GLOSSARY.md', files.spec && 'SPEC.md',
    files.tickets && 'TICKETS'].filter(Boolean) };
}

const mismatch = entry => [
  'glossary_proof_mismatch_text', 'glossary_proof_mismatch_with_guardrail_text',
  'review_defect_combined_standards_text', 'review_defect_combined_cut_text', 'review_defect_combined_text',
]
  .includes(entry.consequence?.key);
const valid = entry => entry?.ok && !entry.rolledBack;

export function couponReview(log, stage) {
  // Match the actual choice and the paid fix, never a pending review or a generic bounce.
  const events = log.filter(e => e.stageNum === stage && valid(e));
  const decision = events.findLastIndex(e => ['glossary_vague', 'glossary_precise'].includes(e.action));
  if (events[decision]?.action !== 'glossary_vague') return null;
  const index = events.findLastIndex(mismatch);
  if (index <= decision || events[index + 1]?.action !== 'review_fix') return null;
  // A combined bounce contains the total cost of several changes.
  const hours = events[index].consequence.key.startsWith('glossary_')
    ? events[index].consequence.params?.hours?.n : null;
  return { stage, hours: Number.isFinite(hours) ? hours : null };
}

const STAGE_END_NOTICES = new Set([
  'stageTransitionClean', 'sprintWon', 'dailyWon', 'runBossCleared', 'runOvertimeCleared',
  'prMergedSingle', 'prMergedParallel', 'bugFixedRetro', 'grillMeOffRepo', 'denisHackOffRepo',
  'retroDebtLocked',
]);
const completed = new Set([
  'ticketDoneMoreLeft', 'stageTransitionClean', 'prMergedSingle', 'prMergedParallel',
  'sprintWon', 'dailyWon', 'runBossCleared', 'runOvertimeCleared', 'retroDebtLocked',
  'releaseBuilt',
]);

const RUN_MASTERY_RE = /^run:d([1-9]\d*)$/;
const DAILY_MASTERY_RE = /^daily:(?:(\d{4}-\d{2}-\d{2}):)?s([12])$/;

export function isValidMasteryStage(token) {
  if (Number.isInteger(token)) return token >= 1 && token <= 10;
  if (typeof token !== 'string') return false;
  return RUN_MASTERY_RE.test(token) || DAILY_MASTERY_RE.test(token);
}

function compareMasteryStage(a, b) {
  const rank = (v) => (typeof v === 'number' ? 0 : (String(v).startsWith('run:') ? 1 : 2));
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return a - b;
  if (ra === 1) return Number(RUN_MASTERY_RE.exec(a)[1]) - Number(RUN_MASTERY_RE.exec(b)[1]);
  return String(a).localeCompare(String(b));
}

function stageTitleKey(entry) {
  const title = entry?.stageTitle;
  if (!title) return '';
  if (typeof title === 'string') return title;
  if (typeof title === 'object' && typeof title.key === 'string') return title.key;
  return '';
}

function currentStageEvents(log) {
  const last = log.at(-1);
  const lastStage = last.stageNum;
  const lastMasteryStage = last.masteryStage;
  const lastTitle = stageTitleKey(last);
  const events = [last];
  for (let i = log.length - 2; i >= 0; i -= 1) {
    const entry = log[i];
    if (!entry) continue;
    if (lastMasteryStage !== undefined && entry.masteryStage !== undefined && entry.masteryStage !== lastMasteryStage) break;
    if (entry.stageNum !== lastStage) break;
    if (valid(entry) && STAGE_END_NOTICES.has(entry.notice)) break;
    const title = stageTitleKey(entry);
    if (lastTitle && title && title !== lastTitle) break;
    if (valid(entry)) events.push(entry);
  }
  return events.reverse();
}

export function masteryStageIdForState(S) {
  if (!S || (S.boss && S.boss.active)) return null;
  if (S.run && S.run.active) {
    const day = (S.run.phase === 'map' || S.run.phase === 'overtime_choice')
      ? (S.run.completedNodes?.at(-1)?.day || S.run.day)
      : S.run.day;
    return Number.isInteger(day) && day >= 1 ? `run:d${day}` : null;
  }
  if (S.daily && S.daily.active) {
    const last = Array.isArray(S.runLog) ? S.runLog.at(-1) : null;
    const justFinished = Boolean(valid(last) && STAGE_END_NOTICES.has(last.notice) && !S.mission?.retroWindow);
    const stageIdx = justFinished
      ? Math.max(1, Math.min(2, Number(S.stagesCleared) || 1))
      : Math.max(1, Math.min(2, (Number(S.stage) || 0) + 1));
    const date = typeof S.daily.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(S.daily.dateStr)
      ? S.daily.dateStr
      : '';
    return date ? `daily:${date}:s${stageIdx}` : `daily:s${stageIdx}`;
  }
  const last = Array.isArray(S.runLog) ? S.runLog.at(-1) : null;
  const num = last?.stageNum ?? S.mission?.num;
  return Number.isInteger(num) && num >= 1 && num <= 10 ? num : null;
}

// Only call on an accepted gameplay step. A restored log never awards historical moves.
export function confirmations(log, { stageId, lastLogSeq } = {}) {
  if (!Array.isArray(log) || !log.length) return [];
  const last = log.at(-1);
  if (!valid(last)) return [];
  if (lastLogSeq !== undefined && !(Number(last.logSeq) > Number(lastLogSeq))) return [];
  const stage = stageId !== undefined
    ? stageId
    : (last.masteryStage !== undefined ? last.masteryStage : last.stageNum);
  if (!isValidMasteryStage(stage)) return [];
  const events = currentStageEvents(log);
  const credits = [];
  const creditedIds = new Set();
  function credit(id, ...decisions) {
    if (creditedIds.has(id)) return;
    creditedIds.add(id);
    credits.push({ id, stage, solo: decisions.every(e => e.usedDirectHint === false) });
  }
  if (last.notice === 'handoffBack' && last.action === 'handoff') {
    const start = events.findLastIndex(e => e.notice === 'handoffReady');
    const prototype = events.findLastIndex(e => e.notice === 'prototypeDone');
    if (start >= 0 && prototype > start) credit('handoff', events[start], events[prototype], last);
  }
  if (last.action === 'handoff' && last.notice === 'handoffExternalDone') {
    credit('handoff', last);
  }
  if (last.action === 'compact' && ['compactSaved', 'compactClean'].includes(last.notice)) {
    credit('compact', last);
  }
  if (last.action === 'subagent' && last.notice === 'subagentDone') {
    credit('subagent', last);
  }
  if (last.action === 'grill-me' && ['grillMeOffRepo', 'grillMeDone', 'grillMePitch'].includes(last.notice)) {
    credit('grill-me', last);
  }
  if (last.action === 'to-spec' && last.notice === 'specDone') {
    credit('to-spec', last);
  }
  if (last.action === 'to-tickets' && last.notice === 'ticketsDone') {
    credit('to-tickets', last);
  }
  if (last.action === 'diagnose' && ['bugFixedRetro', 'stageTransitionClean', 'bugFixed'].includes(last.notice)) {
    credit('diagnose', last);
  }
  if ((last.action === 'wayfinder' && ['wayfinderCharted', 'wayfinder'].includes(last.notice))
    || (String(last.action || '').startsWith('wayfinder_pick_') && last.notice === 'wayfinderCleared')) {
    credit('wayfinder', last);
  }
  if (!completed.has(last.notice) || !['implement', 'implement-spec', 'review_fix'].includes(last.action)) return credits;
  const clear = events.findLastIndex(e => e.action === 'clear' && (e.notice === 'clearClean' || e.notice === 'clearWayfinder'));
  const plan = events.findLastIndex((e, i) => i < events.length - 1
    && ['ticketsDone', 'ticketDoneMoreLeft', 'specDone', 'grillDocsDone', 'archGrilledIntoFlow', 'wayfinderCharted', 'wayfinderCleared', 'wayfinderTicketDone'].includes(e.notice));
  if (clear > plan && plan >= 0) credit('clear', events[clear]);
  const grill = events.findLast(e => e.action === 'grill' && ['grillDocsDone', 'archGrilledIntoFlow'].includes(e.notice));
  const wording = events.findLast(e => e.notice === 'glossaryWordingChosen');
  if (grill && !events.some(mismatch) && (!wording || wording.action === 'glossary_precise')) {
    credit('grill', grill, ...(wording ? [wording] : []));
  }
  if (last.action === 'implement') {
    credit('implement', last);
  } else if (last.action === 'implement-spec') {
    credit('implement-spec', last);
  }
  return credits;
}

export function mergeMastery(generation, ...profiles) {
  const result = { generation, skills: {} };
  for (const id of pilot) {
    const applied = new Set();
    const solo = new Set();
    for (const profile of profiles) {
      if (profile?.generation !== generation) continue;
      const record = profile.skills?.[id];
      if (!Array.isArray(record?.applied) || !Array.isArray(record.solo)) continue;
      for (const n of record.applied) {
        if (!isValidMasteryStage(n)) continue;
        applied.add(n);
        if (record.solo.includes(n)) solo.add(n);
      }
    }
    result.skills[id] = {
      applied: [...applied].sort(compareMasteryStage),
      solo: [...solo].sort(compareMasteryStage),
    };
  }
  return result;
}

// A story can cover several cards. The coupon is an extra worked example after the check.
export const lessons = {
  clear: ['lena-pitch', 'bot-focus', 'lena-urgent'],
  compact: ['lena-urgent', 'bot-strained', 'matt-skeptic'],
  handoff: ['lena-skeptic', 'bot-focus', 'matt-approve'],
  subagent: ['denis-rush', 'bot-strained', 'matt-approve'],
  grill: ['lena-pitch', 'bot-focus', 'lena-urgent'],
  'grill-me': ['lena-pitch', 'bot-smart', 'lena-happy'],
  'to-spec': ['denis-cocky', 'bot-strained', 'lena-skeptic'],
  'to-tickets': ['denis-rush', 'lena-skeptic', 'matt-explain'],
  implement: ['denis-cocky', 'bot-strained', 'matt-calm'],
  'implement-spec': ['denis-cocky', 'bot-tornado', 'matt-skeptic'],
  triage: ['lena-urgent', 'denis-rush', 'matt-explain'],
  diagnose: ['lena-urgent', 'bot-strained', 'matt-explain'],
  research: ['denis-cocky', 'bot-strained', 'matt-calm'],
  'wait-what': ['denis-cocky', 'lena-skeptic', 'bot-smart'],
  arch: ['denis-rush', 'bot-strained', 'matt-explain'],
  wayfinder: ['lena-pitch', 'bot-tornado', 'matt-calm'],
  retro: ['lena-skeptic', 'bot-strained', 'matt-approve'],
  coupon: ['lena-pitch', 'bot-strained', 'matt-explain'],
};

export function lessonForCard(id) {
  if (id === 'prototype') return 'handoff';
  return Object.hasOwn(lessons, id) && id !== 'coupon' ? id : null;
}

function lessonCards(id, cards) {
  return cards.filter(card => lessonForCard(card.id) === (id === 'coupon' ? 'grill' : id));
}

export function couponAvailable(S) {
  if (S.mission.pendingGlossaryChoice || S.mission.pendingReviewChoice) return false;
  return Boolean(S.mission.glossaryProofResult || S.runLog.some(entry => valid(entry)
    && (mismatch(entry) || ['notice_glossary_proof_clean', 'notice_glossary_proof_clean_v2'].includes(entry.consequence?.key))));
}

const topics = new Map([
  ['clearTooEarly', 'clear'], ['clearLostThread', 'clear'], ['clearLostThreadCompact', 'clear'],
  ['tacticalTornado', 'clear'], ['riskZoneCollapseFatal', 'clear'],
  ['subagentUnneeded', 'subagent'],
  ['clearWipedGrillMe', 'grill-me'], ['offRepoUseGrillMe', 'grill-me'],
  ['needTriage', 'triage'], ['triageOwnTickets', 'triage'], ['triageUnneeded', 'triage'],
  ['clearWipedRedTest', 'diagnose'], ['needDiagnose', 'diagnose'],
  ['needResearch', 'research'], ['researchUnneeded', 'research'],
  ['needWaitWhat', 'wait-what'], ['waitWhatUnneeded', 'wait-what'],
  ['archUnneeded', 'arch'], ['debt_spike', 'arch'],
  ['compactEarly', 'compact'], ['compactCollapseFatal', 'compact'],
  ['misalignment', 'grill'],
  ['needHandoffFirst', 'handoff'], ['needHandoffBack', 'handoff'], ['uiFogBlocked', 'handoff'],
  ['needSpecFirst', 'to-spec'], ['needSpecAndTickets', 'to-spec'],
  ['needTicketsFirst', 'to-tickets'], ['ticketsRepeated', 'to-tickets'],
  ['needClearBetweenTickets', 'implement'], ['useImplementForSingle', 'implement'],
  ['reviewPushFatal', 'implement-spec'],
  ['wayfinderNeedClear', 'wayfinder'], ['needWayfinder', 'wayfinder'],
]);

// Only cite resolved, observed events. The fictional example is separate from the player's log.
export function lessonReview(log, stage) {
  if (!Array.isArray(log) || !log.length) return null;
  let latest = null;
  let latestSegment = -1;
  let segment = 0;
  let prevStage = null;
  let prevTitle = '';
  let prevEndedStage = false;
  const counts = new Map();
  for (const [index, entry] of log.entries()) {
    if (!entry || entry.rolledBack) continue;
    const entryStage = Number.isInteger(entry.stageNum) && entry.stageNum > 0
      ? entry.stageNum
      : (Number.isInteger(entry.day) && entry.day > 0 ? entry.day : null);
    if (!entryStage) continue;
    const title = stageTitleKey(entry);
    if (
      prevEndedStage
      || (prevStage !== null && entryStage !== prevStage)
      || (prevTitle && title && title !== prevTitle)
    ) {
      segment += 1;
    }
    prevStage = entryStage;
    if (title) prevTitle = title;
    prevEndedStage = valid(entry) && STAGE_END_NOTICES.has(entry.notice);

    if (stage && entryStage !== stage) continue;
    let id = entry.ok === false ? topics.get(entry.notice) : null;
    if (entry.action === 'review_fix' && valid(entry)) {
      const reason = log[index - 1];
      const reasonStage = Number.isInteger(reason?.stageNum) && reason.stageNum > 0
        ? reason.stageNum
        : (Number.isInteger(reason?.day) && reason.day > 0 ? reason.day : null);
      if (reasonStage !== entryStage || !valid(reason)) continue;
      if (mismatch(reason)) {
        const coupon = couponReview(log, entryStage);
        if (coupon) {
          latest = { ...coupon, id: 'coupon', index };
          latestSegment = segment;
        }
        continue;
      }
      if (['review_defect_d4_conflict_text', 'review_defect_d4_conflict_cut_text'].includes(reason.consequence?.key)) {
        latest = { id: 'implement-spec', stage: entryStage, index: index - 1 };
        latestSegment = segment;
      }
      continue;
    }
    if (!id) continue;
    const key = `${segment}/${entryStage}/${entry.notice}`;
    counts.set(key, (counts.get(key) || 0) + 1);
    if (latestSegment === segment && latest?.stage === entryStage && latest.id === 'coupon') continue;
    if (counts.get(key) > 1) id = 'retro';
    latest = { id, stage: entryStage, index };
    latestSegment = segment;
  }
  return latest;
}

export function createGuideCopy(t, escape, getLocale = null) {
  const resolveLocale = () => (typeof getLocale === 'function' ? getLocale() : getLocale)
    || (typeof document !== 'undefined' && document.documentElement?.lang)
    || 'en';
  const text = (key, vars) => escape(t(key, vars));
  const link = (page, label, aria = label) =>
    `<button type="button" class="book-link" data-book="${page}" aria-label="${escape(aria)}">${escape(label)} <span aria-hidden="true">↗</span></button>`;
  function cardLink(card) {
    return link('card/'+card.id, card.cmd, t('bookOpen', { cmd: card.cmd }));
  }
  function route(model, view) {
    const { nodes, files } = model;
    const { resources: r, mission } = view;
    const index = nodes.findIndex(n => !n.done);
    return `<div class="book-path">
      <div class="book-stats"><b>${escape(r.hoursLabel)}</b><b>${escape(r.tokensLabel)} · ${escape(r.zone.label)}</b></div>
      <h3>${escape(mission.title)}</h3>
      <ol>${nodes.map(({name,done,count},i) => `<li ${done ? 'class="done"' : i === index ? 'aria-current="step"' : ''}>
        <span>${done ? '✓' : i+1}</span><b>${text('book'+name+(done ? 'Done' : ''))} ${escape(String(count ?? ''))}</b>
        ${i===index ? `<strong>${text('guideRouteNow')}</strong>` : ''}</li>`).join('')}</ol>
      ${files.length ? `<p>${text('bookSaved')} <b>${files.map((f) => escape(String(f))).join(' · ')}</b></p>` : ''}
      <div class="book-actions">${link('memory',t('bookMemoryQuestion'))}
        ${mission.multiTicket ? link('build',t('bookBuildQuestion')) : ''}</div>
    </div>`;
  }
  function comparison(group, cards, shift, cap, axis) {
    const criteria = ['When', 'Result', 'Limits'];
    const selector = (id, label, attr, selected) =>
      `<button type="button" data-${attr}="${id}" aria-pressed="${selected}">${text(label)}</button>`;
    const columns = groups[group].map(id => {
      const card = cards.find(c => c.id === id);
      return `<article><header><img alt="" src="${getCodexCardArtPath(id, shift)}" loading="lazy" decoding="async">${cardLink(card)}</header>
        ${criteria.map((key,i) => `<div data-row="${i}"><b>${text('book'+key)}</b>
          ${text('compare_'+id+'_'+key, { cap })}</div>`).join('')}</article>`;
    });
    return `<div class="book-pills">${Object.keys(groups).map(id =>
      selector(id, 'book_'+id, 'compare', id===group)).join('')}</div>
      <h3>${text(GROUP_TITLES[group] || 'bookMemoryTitle')}</h3>
      <div class="book-pills book-axis">${criteria.map((key,i) => selector(i, 'book'+key, 'axis', i===axis)).join('')}</div>
      <div class="book-matrix" style="--columns:${columns.length}" data-criterion="${axis}">${columns.join('')}</div>`;
  }
  function formatStageMark(token) {
    if (typeof token === 'number') return String(token);
    const runMatch = typeof token === 'string' && RUN_MASTERY_RE.exec(token);
    if (runMatch) return t('runDay_generic', { day: Number(runMatch[1]) });
    const dailyMatch = typeof token === 'string' && DAILY_MASTERY_RE.exec(token);
    if (dailyMatch) return t(dailyMatch[2] === '2' ? 'daily_slot_stage_2' : 'daily_slot_stage_1');
    return String(token);
  }
  function status(id, seen, profile) {
    const record = profile.skills[id];
    if (!seen) return { label: t('codexUnseenBadge'), why: t('bookPreview') };
    if (record?.solo.length >= 2) {
      const stages = [];
      for (const token of record.solo) {
        const label = formatStageMark(token);
        if (!stages.includes(label)) stages.push(label);
      }
      return { label: t('bookMastered'), why: t('bookSolo', { stages: stages.join(', ') }) };
    }
    if (record?.applied.length) return { label: t('bookUsed'), why: t('bookUsed_'+id) };
    return { label: t('codexSeenBadge'), why: t('bookDiscovered') };
  }
  function collection(cards, shift, seen, profile) {
    return `<h3>${text('bookCollection')}</h3><p>${text('bookMasteryRule')}</p>
      <div class="book-tiles">${pilot.map(id => {
        const card = cards.find(c => c.id === id);
        const mark = status(id,seen.has(id),profile);
        return `<article><img src="${getCodexCardArtPath(id, shift)}" alt="" loading="lazy" decoding="async"><strong>${escape(mark.label)}</strong>
          <p>${escape(mark.why)}</p>${cardLink(card)}</article>`;
      }).join('')}</div>`;
  }
  const comicIcon = '<span class="lesson-icon" aria-hidden="true"></span>';
  function lessonLink(id, cmd) {
    return `<button type="button" class="book-link lesson-open" data-book="lesson/${id}"
      aria-label="${text('lessonSee', { cmd })}">${comicIcon}${text('bookComic')}</button>`;
  }
  function galleryLink() {
    return `<button type="button" class="book-link lesson-open" data-book="gallery">${comicIcon}${text('lessonGallery')}</button>`;
  }
  function review(record, cards, entry, stageLabel = null) {
    const card = lessonCards(record.id, cards)[0];
    const body = record.id === 'coupon'
      ? `<p>${text('bookReview')}</p><blockquote>${text('glossary_choice_cart_vague_line').replaceAll('**','').replace(/^- /,'')}</blockquote>
        <p><b>700 ≠ 800</b> · ${text('bookMismatch')} ${record.hours === null ? '' : text('bookFixHours',{n:record.hours})}</p>
        <p>${text('bookCheck')}</p>`
      : `<p><b>${escape(entry.actionCmd)}</b> ${escape(entry.consequence)}</p>
        <p>${text('lessonRelated')} · <b>${text('lessons.' + record.id + '.title')}</b></p>`;
    const badge = stageLabel ? escape(stageLabel) : text('debriefStageBadge', { n: record.stage });
    return `<details class="book-review"><summary>${text('bookRepeat')} · ${badge}</summary>
      ${body}<div class="book-actions">${lessonLink(record.id, card.cmd)}${cardLink(card)}</div></details>`;
  }
  function gallery(cards, shift, ids, viewed, onlyViewed) {
    const count = ids.filter(id => viewed.has(id)).length;
    const tiles = ids.filter(id => !onlyViewed || viewed.has(id)).map(id => {
      const commands = lessonCards(id, cards).map(card => card.cmd).join(' · ');
      const art = getCodexCardArtPath(id === 'coupon' ? 'grill' : id, shift);
      return `<button type="button" class="lesson-tile" data-book="lesson/${id}">
        <img alt="" src="${art}" loading="lazy" decoding="async"><span><small>${escape(commands)}</small>
        <b>${text('lessons.' + id + '.title')}</b></span>
        ${viewed.has(id) ? `<span class="lesson-tick" aria-label="${text('lessonRead')}" role="img">✓</span>` : ''}</button>`;
    });
    return `<div class="lesson-heading"><h3>${text('lessonGallery')}</h3>
      <span>${text('lessonReadCount', { seen: count, total: ids.length })}</span></div>
      <div class="book-pills">
        <button type="button" data-viewed="all" aria-pressed="${!onlyViewed}">${text('lessonAll')}</button>
        <button type="button" data-viewed="read" aria-pressed="${onlyViewed}">${text('lessonRead')}</button>
      </div>
      ${tiles.length ? `<div class="lesson-shelf">${tiles.join('')}</div>` : `<p role="status">${text('lessonEmpty')}</p>`}`;
  }
  function formatToggleHtml(format = 'plain') {
    const isSlash = format === 'slash';
    return `<div class="codex-format-toggle is-inline" role="group" aria-label="${text('codexFormatAria')}">`
      + `<button type="button" class="codex-format-btn" data-prompt-format="plain" aria-pressed="${!isSlash}">${text('codexFormatPlain')}</button>`
      + `<button type="button" class="codex-format-btn" data-prompt-format="slash" aria-pressed="${isSlash}">${text('codexFormatSlash')}</button>`
      + `</div>`;
  }
  function prompts(id, card, format = 'plain') {
    const rawExample = id === 'coupon' ? t('lessons.coupon.prompt') : card.promptExample;
    const rawTemplate = id ? t('lessons.' + id + '.template') : null;
    return {
      example: formatCodexPrompt(card, rawExample, { format }),
      template: rawTemplate ? formatCodexPrompt(card, rawTemplate, { format }) : null,
    };
  }
  function comic(id, cards, format = 'plain') {
    const copy = field => text('lessons.' + id + '.' + field);
    const primaryCard = cards.find(card => card.id === (id === 'coupon' ? 'grill' : id));
    const { example, template } = prompts(id, primaryCard, format);
    const loc = resolveLocale();
    const math = id === 'coupon'
      ? [
        '',
        `${formatRub(loc, 1000)} − ${formatRub(loc, 100)} − ${formatRub(loc, 200)} = ${formatRub(loc, 700)}`,
        `${formatRub(loc, 1000)} − ${formatRub(loc, 200)} = ${formatRub(loc, 800)}`,
      ]
      : [];
    const panels = lessons[id].map((who,i) =>
      `<article><header><img src="assets/characters/${who}.webp" alt="" loading="lazy" decoding="async"><b>${copy('tag'+i)}</b></header>
        <strong>0${i+1} · ${text('speaker_' + who.split('-')[0])}</strong><p>${copy('line'+i)}</p>
        ${math[i] ? `<b>${math[i]}</b>` : ''}</article>`);
    return `<div class="lesson-heading"><h3>${copy('title')}</h3><div class="lesson-heading-tools">${formatToggleHtml(format)}${galleryLink()}</div></div>
      <div class="book-tiles book-comic">${panels.join('')}</div>
      <div class="lesson-summary"><div><b>${text('lessonRule')}</b><p>${copy('rule')}</p>
        <div class="book-actions">${lessonCards(id, cards).map(cardLink).join('')}</div></div>
        <div class="lesson-prompt" data-prompt="example"><b>${text('lessonPrompt')}</b><p>${escape(example)}</p></div>
        <div class="lesson-prompt" data-prompt="template"><b>${text('lessonTemplate')}</b><p>${escape(template)}</p></div></div>`;
  }
  return { link, cardLink, route, comparison, status, collection, review, lessonLink, galleryLink, gallery, comic, prompts, formatToggleHtml };
}
