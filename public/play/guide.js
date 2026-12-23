// Read-only projections. No solver, simulation, or writes to the run snapshot.
import { getCodexCardArtPath, toBareAgentPrompt } from './codex.js';

export const groups = {
  memory: ['clear', 'compact', 'handoff'],
  build: ['implement', 'implement-spec'],
};
export const pilot = ['clear', 'grill', 'handoff'];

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
    if (view.policy.twoStepDiagnose && S.mission.twoStepDiagnose) add('Reproduce', S.mission.diagnoseRedTestReady || S.mission.bugFixed);
    add('Fix', S.mission.bugFixed);
    add('Test', S.mission.bugFixed);
  } else if (m.offRepo) {
    add('Interview', S.mission.grilled);
    add('Result', false);
  } else {
    if (m.epicScale) {
      const map = files.wayfinderMap;
      add('Map', map);
      add('Branches', S.mission.wayfound, map ? `${map.resolved}/${map.total}` : '');
      if (map?.destination === 'spec') add('Plan', files.spec && files.tickets);
      else if (map) add('Direct', S.mission.wayfound);
    } else if (m.multiTicket) {
      if (!S.mission.preloadedOwnTicket) add('Spec', files.spec);
      add('Tickets', files.tickets);
    } else if (S.mission.needsGrill) add('Scope', S.mission.grilled);
    const total = m.ticketsTotal || 1;
    add('Build', files.ticketsDoneCount >= total, view.project && !m.ticketsTotal ? '' : `${files.ticketsDoneCount}/${total}`);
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

const completed = new Set(['ticketDoneMoreLeft', 'stageTransitionClean', 'prMergedSingle', 'prMergedParallel', 'sprintWon']);

// Only call on an accepted campaign step. A restored log never awards historical moves.
export function confirmations(log) {
  const last = log.at(-1);
  if (!valid(last) || !Number.isInteger(last.stageNum) || last.stageNum < 1 || last.stageNum > 10) return [];
  const stage = last.stageNum;
  const events = log.filter(e => e.stageNum === stage && valid(e));
  const credits = [];
  function credit(id, ...decisions) {
    credits.push({ id, stage, solo: decisions.every(e => e.usedDirectHint === false) });
  }
  if (last.notice === 'handoffBack' && last.action === 'handoff') {
    const start = events.findLastIndex(e => e.notice === 'handoffReady');
    const prototype = events.findLastIndex(e => e.notice === 'prototypeDone');
    if (start >= 0 && prototype > start) credit('handoff', events[start], events[prototype], last);
  }
  if (!completed.has(last.notice) || !['implement', 'implement-spec', 'review_fix'].includes(last.action)) return credits;
  const clear = events.findLastIndex(e => e.notice === 'clearClean' && e.action === 'clear');
  const plan = events.findLastIndex((e, i) => i < events.length - 1
    && ['ticketsDone', 'ticketDoneMoreLeft', 'specDone', 'grillDocsDone', 'archGrilledIntoFlow'].includes(e.notice));
  if (clear > plan && plan >= 0) credit('clear', events[clear]);
  const grill = events.findLast(e => e.action === 'grill' && ['grillDocsDone', 'archGrilledIntoFlow'].includes(e.notice));
  const wording = events.findLast(e => e.notice === 'glossaryWordingChosen');
  if (grill && !events.some(mismatch) && (!wording || wording.action === 'glossary_precise')) {
    credit('grill', grill, ...(wording ? [wording] : []));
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
        if (!Number.isInteger(n) || n < 1 || n > 10) continue;
        applied.add(n);
        if (record.solo.includes(n)) solo.add(n);
      }
    }
    result.skills[id] = { applied: [...applied].sort((a,b) => a-b), solo: [...solo].sort((a,b) => a-b) };
  }
  return result;
}

// A story can cover several cards. The coupon is an extra worked example after the check.
export const lessons = {
  clear: ['lena-pitch', 'bot-focus', 'lena-urgent'],
  compact: ['lena-urgent', 'bot-strained', 'matt-skeptic'],
  handoff: ['lena-skeptic', 'bot-focus', 'matt-approve'],
  grill: ['lena-pitch', 'bot-focus', 'lena-urgent'],
  'grill-me': ['lena-pitch', 'bot-smart', 'lena-happy'],
  'to-spec': ['denis-cocky', 'bot-strained', 'lena-skeptic'],
  'to-tickets': ['denis-rush', 'lena-skeptic', 'matt-explain'],
  implement: ['denis-cocky', 'bot-strained', 'matt-calm'],
  'implement-spec': ['denis-cocky', 'bot-tornado', 'matt-skeptic'],
  diagnose: ['lena-urgent', 'bot-strained', 'matt-explain'],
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
  ['clearWipedGrillMe', 'grill-me'], ['offRepoUseGrillMe', 'grill-me'],
  ['clearWipedRedTest', 'diagnose'], ['needDiagnose', 'diagnose'],
  ['compactEarly', 'compact'], ['misalignment', 'grill'],
  ['needHandoffFirst', 'handoff'], ['needHandoffBack', 'handoff'], ['uiFogBlocked', 'handoff'],
  ['needSpecFirst', 'to-spec'], ['needSpecAndTickets', 'to-spec'],
  ['needTicketsFirst', 'to-tickets'], ['ticketsRepeated', 'to-tickets'],
  ['needClearBetweenTickets', 'implement'], ['useImplementForSingle', 'implement'],
  ['wayfinderNeedClear', 'wayfinder'], ['needWayfinder', 'wayfinder'],
]);

// Only cite resolved, observed events. The fictional example is separate from the player's log.
export function lessonReview(log, stage) {
  let latest = null;
  const counts = new Map();
  for (const [index, entry] of log.entries()) {
    if (!entry?.stageNum || (stage && entry.stageNum !== stage) || entry.rolledBack) continue;
    let id = entry.ok === false ? topics.get(entry.notice) : null;
    if (entry.action === 'review_fix' && valid(entry)) {
      const reason = log[index - 1];
      if (reason?.stageNum !== entry.stageNum || !valid(reason)) continue;
      if (mismatch(reason)) {
        const coupon = couponReview(log, entry.stageNum);
        if (coupon) latest = { ...coupon, id: 'coupon', index };
        continue;
      }
      if (['review_defect_d4_conflict_text', 'review_defect_d4_conflict_cut_text'].includes(reason.consequence?.key)) {
        latest = { id: 'implement-spec', stage: entry.stageNum, index: index - 1 };
      }
      continue;
    }
    if (!id) continue;
    const key = entry.stageNum + '/' + entry.notice;
    counts.set(key, (counts.get(key) || 0) + 1);
    if (latest?.stage === entry.stageNum && latest.id === 'coupon') continue;
    if (counts.get(key) > 1) id = 'retro';
    latest = { id, stage: entry.stageNum, index };
  }
  return latest;
}

export function createGuideCopy(t, escape) {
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
        <span>${done ? '✓' : i+1}</span><b>${text('book'+name+(done ? 'Done' : ''))} ${count}</b>
        ${i===index ? `<strong>${text('guideRouteNow')}</strong>` : ''}</li>`).join('')}</ol>
      ${files.length ? `<p>${text('bookSaved')} <b>${files.join(' · ')}</b></p>` : ''}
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
      return `<article><header><img alt="" src="${getCodexCardArtPath(id, shift)}">${cardLink(card)}</header>
        ${criteria.map((key,i) => `<div data-row="${i}"><b>${text('book'+key)}</b>
          ${text('compare_'+id+'_'+key, { cap })}</div>`).join('')}</article>`;
    });
    return `<div class="book-pills">${Object.keys(groups).map(id =>
      selector(id, 'book_'+id, 'compare', id===group)).join('')}</div>
      <h3>${text(group==='build' ? 'bookBuildTitle' : 'bookMemoryTitle')}</h3>
      <div class="book-pills book-axis">${criteria.map((key,i) => selector(i, 'book'+key, 'axis', i===axis)).join('')}</div>
      <div class="book-matrix" style="--columns:${columns.length}" data-criterion="${axis}">${columns.join('')}</div>`;
  }
  function status(id, seen, profile) {
    const record = profile.skills[id];
    if (!seen) return { label: t('codexUnseenBadge'), why: t('bookPreview') };
    if (record?.solo.length >= 2) return { label: t('bookMastered'), why: t('bookSolo', { stages: record.solo.join(', ') }) };
    if (record?.applied.length) return { label: t('bookUsed'), why: t('bookUsed_'+id) };
    return { label: t('codexSeenBadge'), why: t('bookDiscovered') };
  }
  function collection(cards, shift, seen, profile) {
    return `<h3>${text('bookCollection')}</h3><p>${text('bookMasteryRule')}</p>
      <div class="book-tiles">${pilot.map(id => {
        const card = cards.find(c => c.id === id);
        const mark = status(id,seen.has(id),profile);
        return `<article><img src="${getCodexCardArtPath(id, shift)}" alt=""><strong>${escape(mark.label)}</strong>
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
  function review(record, cards, entry) {
    const card = lessonCards(record.id, cards)[0];
    const body = record.id === 'coupon'
      ? `<p>${text('bookReview')}</p><blockquote>${text('glossary_choice_cart_vague_line').replaceAll('**','').replace(/^- /,'')}</blockquote>
        <p><b>700 ≠ 800</b> · ${text('bookMismatch')} ${record.hours === null ? '' : text('bookFixHours',{n:record.hours})}</p>
        <p>${text('bookCheck')}</p>`
      : `<p><b>${escape(entry.actionCmd)}</b> ${escape(entry.consequence)}</p>
        <p>${text('lessonRelated')} · <b>${text('lessons.' + record.id + '.title')}</b></p>`;
    return `<details class="book-review"><summary>${text('bookRepeat')} · ${text('debriefStageBadge',{n:record.stage})}</summary>
      ${body}<div class="book-actions">${lessonLink(record.id, card.cmd)}${cardLink(card)}</div></details>`;
  }
  function gallery(cards, shift, ids, viewed, onlyViewed) {
    const count = ids.filter(id => viewed.has(id)).length;
    const tiles = ids.filter(id => !onlyViewed || viewed.has(id)).map(id => {
      const commands = lessonCards(id, cards).map(card => card.cmd).join(' · ');
      const art = getCodexCardArtPath(id === 'coupon' ? 'grill' : id, shift);
      return `<button type="button" class="lesson-tile" data-book="lesson/${id}">
        <img alt="" src="${art}"><span><small>${escape(commands)}</small>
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
  function prompts(id, card) {
    return {
      example: id === 'coupon' ? t('lessons.coupon.prompt') : toBareAgentPrompt(card.promptExample),
      template: id ? t('lessons.' + id + '.template') : null,
    };
  }
  function comic(id, cards) {
    const copy = field => text('lessons.' + id + '.' + field);
    const { example, template } = prompts(id, cards.find(card => card.id === id));
    const math = id === 'coupon' ? ['', '1 000 − 100 − 200 = 700', '1 000 − 200 = 800'] : [];
    const panels = lessons[id].map((who,i) =>
      `<article><header><img src="assets/characters/${who}.webp" alt=""><b>${copy('tag'+i)}</b></header>
        <strong>0${i+1} · ${text('speaker_' + who.split('-')[0])}</strong><p>${copy('line'+i)}</p>
        ${math[i] ? `<b>${math[i]}</b>` : ''}</article>`);
    return `<div class="lesson-heading"><h3>${copy('title')}</h3>${galleryLink()}</div>
      <div class="book-tiles book-comic">${panels.join('')}</div>
      <div class="lesson-summary"><div><b>${text('lessonRule')}</b><p>${copy('rule')}</p>
        <div class="book-actions">${lessonCards(id, cards).map(cardLink).join('')}</div></div>
        <div class="lesson-prompt" data-prompt="example"><b>${text('lessonPrompt')}</b><p>${escape(example)}</p></div>
        <div class="lesson-prompt" data-prompt="template"><b>${text('lessonTemplate')}</b><p>${escape(template)}</p></div></div>`;
  }
  return { link, cardLink, route, comparison, status, collection, review, lessonLink, galleryLink, gallery, comic, prompts };
}
