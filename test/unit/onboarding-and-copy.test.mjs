import {
  reportParts,
  billingOptions,
  rights,
  sites,
} from '../../public/play/thursday.js';
import {
  churnQuestions,
  packageSizes,
} from '../../public/play/workshops.js';
import {
  deskFrame,
} from '../../public/play/desk.js';
import test from 'node:test';
import {
  groups,
  pilot,
} from '../../public/play/guide.js';
import assert from 'node:assert/strict';
import {
  readFileSync,
} from 'node:fs';
import {
  BOSS_ATTACKS,
  BOSS_MOVES,
  CURATED_SHELF_PREVIEW_OVERRIDES,
  DAILY_MODIFIERS,
  DOMAIN_CONFLICT_KINDS,
  GAME_RULES,
  RETRO_UPGRADES,
  SHELF_PREVIEW_ARTIFACTS,
  SKILLS,
  buildDailyShareText,
  buildDuelBannerData,
  buildDuelUrl,
  buildReleasePassData,
  buildTomorrowPlan,
  classifyReviewDefect,
  createDuelPayload,
  getContextZone,
  getDailyInfo,
  getReviewRisk,
  getViewModel,
  hasOpenWork,
  hourCost,
  observe,
  requestHint,
} from '../../public/play/rules.js';
import {
  ACTS,
  COMIC_STRIPS,
  COMPLICATIONS,
  DOMAINS,
  EPILOGUE_ARCHETYPES,
  PERSONAS,
  SCENARIO_POOL,
  STAGE_SLOTS,
  TROPHIES,
  buildCampaignQueue,
} from '../../public/play/scenarios.js';
import {
  DENIS_HACKS,
  LENA_CAPRICES,
  MID_STAGE_EVENTS,
  RUN_NODE_TYPES,
  buildRunDayFork,
  getOvertimeDayLabel,
} from '../../public/play/run.js';
import * as CODEX_MOD from '../../public/play/codex.js';
import * as DAILY_MOD from '../../public/play/daily.js';
import * as RULES_MOD from '../../public/play/rules.js';
import {
  NBSP,
  formatUnit,
  formatHours,
} from '../../public/play/i18n/plural.js';
import {
  DEFAULT_LOCALE,
  registerLocale,
  unregisterLocale,
  getLocalePack,
  t as i18nT,
} from '../../public/play/i18n/index.js';
import {
  chooseAction,
} from '../../agents/policy.mjs';
import {
  loadKernel,
  makeRng,
  startCampaign,
  startRun,
  startDaily,
  jumpV2Stage,
  jumpRogueliteStage,
  publicLegal,
} from './_helpers.mjs';

test('Onboarding Ticket 02 (Slice 2): isNew badge is always false on Stage 1 and true on Stages 2+ only for newly introduced skills & phase boundaries until first play', () => {
  const { api } = loadKernel();

  // 1. Stage 1: zero isNew badges across all skills and boundaries (before and after /setup)
  startCampaign(api, 11);
  const vm1 = getViewModel(api.state(), 'ru');
  assert.ok(vm1.actions.all.length > 0);
  for (const act of vm1.actions.all) {
    assert.equal(act.isNew, false, `Stage 1 action '${act.id}' must have isNew === false`);
  }
  api.step('setup');
  for (const act of getViewModel(api.state(), 'ru').actions.all) {
    assert.equal(act.isNew, false, `Stage 1 action '${act.id}' after /setup must still have isNew === false`);
  }

  // 2. Stage 2: /triage isNew === true until played; earlier tools are false
  jumpV2Stage(api, 11, 1);
  const vm2 = getViewModel(api.state(), 'ru');
  assert.equal(vm2.actions.skills.find((a) => a.id === 'triage').isNew, true);
  assert.equal(vm2.actions.boundaries.find((a) => a.id === 'clear').isNew, false);
  api.step('triage');
  const triageAfter = getViewModel(api.state(), 'ru').actions.skills.find((a) => a.id === 'triage');
  if (triageAfter) assert.equal(triageAfter.isNew, false);

  // 3. Stage 3: /diagnosing-bugs (skill) and Subagent (boundary) are isNew === true until played
  jumpV2Stage(api, 11, 2);
  const vm3 = getViewModel(api.state(), 'ru');
  assert.equal(vm3.actions.skills.find((a) => a.id === 'diagnose').isNew, true);
  assert.equal(vm3.actions.boundaries.find((a) => a.id === 'subagent').isNew, true);
  assert.equal(vm3.actions.boundaries.find((a) => a.id === 'clear').isNew, false);
  api.step('subagent');
  assert.ok(api.state().playedSkills.includes('subagent'));
  const subAfter3 = getViewModel(api.state(), 'ru').actions.boundaries.find((a) => a.id === 'subagent');
  if (subAfter3) assert.equal(subAfter3.isNew, false);

  // 4. Stage 4: /prototype (skill) and /handoff (boundary) are isNew === true until played (/compact unlocks at Stage 6)
  jumpV2Stage(api, 11, 3);
  const vm4 = getViewModel(api.state(), 'ru');
  assert.equal(vm4.actions.skills.find((a) => a.id === 'prototype').isNew, true);
  assert.equal(vm4.actions.boundaries.find((a) => a.id === 'handoff').isNew, true);
  const subOn4 = vm4.actions.boundaries.find((a) => a.id === 'subagent');
  if (subOn4) assert.equal(subOn4.isNew, false);
  api.step('handoff');
  assert.equal(getViewModel(api.state(), 'ru').actions.boundaries.find((a) => a.id === 'handoff').isNew, false);

  // 5. Stage 5: /grill-me, /wait-what are isNew === true; /grill-with-docs is false (/research unlocks at Stage 6)
  jumpV2Stage(api, 11, 4);
  const vm5Before = getViewModel(api.state(), 'ru');
  assert.equal(vm5Before.actions.skills.find((a) => a.id === 'wait-what').isNew, true);
  assert.equal(vm5Before.actions.skills.find((a) => a.id === 'grill-me').isNew, true, '/grill-me must be marked isNew on Stage 5');
  assert.equal(vm5Before.actions.skills.find((a) => a.id === 'grill').isNew, false, '/grill-with-docs must NOT be isNew on Stage 5');

  // Stage 6 introduces /research, /arch, and /compact
  jumpV2Stage(api, 11, 5);
  const vm6Before = getViewModel(api.state(), 'ru');
  assert.equal(vm6Before.actions.skills.find((a) => a.id === 'research').isNew, true);
  assert.equal(vm6Before.actions.skills.find((a) => a.id === 'arch').isNew, true);
  assert.equal(vm6Before.actions.boundaries.find((a) => a.id === 'compact').isNew, true);

  // Playing /grill-me on an in-repo Stage 5 state clears isNew even after /clear returns it to hand
  jumpV2Stage(api, 11, 4, { campaignRunCount: 1, recentScenarios: ['lena-pitch-offrepo'] });
  const s5 = api.state();
  delete s5.mission.pitch;
  s5.mission.offRepo = false;
  s5.mission.externalUnknown = false;
  s5.mission.researched = true;
  s5.mission.jargonFog = false;
  s5.mission.jargonCleared = true;
  api.restore(s5);
  assert.equal(getViewModel(api.state(), 'ru').actions.skills.find((a) => a.id === 'grill-me').isNew, true);
  api.step('grill-me');
  assert.ok(api.state().playedSkills.includes('grill-me'));
  api.step('clear'); // wipes ephemeral grill-me so it returns to hand — must NO LONGER be isNew!
  assert.equal(getViewModel(api.state(), 'ru').actions.skills.find((a) => a.id === 'grill-me').isNew, false);

  // 6. Free Run and Daily Grill never show isNew (Clean Run hideBadgesFromAct1 is Boss-only in ship_week_v2)
  startRun(api, 11);
  api.step('choose_node_0');
  for (const act of getViewModel(api.state(), 'ru').actions.all) {
    assert.equal(act.isNew, false, 'Free Run must disable isNew');
  }
  startDaily(api, '2026-01-02');
  for (const act of getViewModel(api.state(), 'ru').actions.all) {
    assert.equal(act.isNew, false, 'Daily Grill must disable isNew');
  }
});

test('Onboarding Ticket 02 (Slice 3): Passive tutorial Shelf track updates across all 5 milestones on Stage 1 only, and Stage 1 Lena briefs have no order spoilers in RU & EN', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Stage 1 tutorial returns 5-milestone shelfTrack in RU and EN (0 Cyrillic in EN)
  startCampaign(api, 11);
  const vmRu0 = getViewModel(api.state(), 'ru');
  const vmEn0 = getViewModel(api.state(), 'en');
  assert.ok(vmRu0.mission.shelfTrack, 'Tutorial Stage 1 must expose mission.shelfTrack in RU');
  assert.ok(vmEn0.mission.shelfTrack, 'Tutorial Stage 1 must expose mission.shelfTrack in EN');
  assert.notEqual(vmRu0.mission.shelfTrack.lead, vmEn0.mission.shelfTrack.lead);
  assert.notEqual(vmRu0.mission.shelfTrack.ariaLabel, vmEn0.mission.shelfTrack.ariaLabel);
  assert.equal(cyrillicRe.test(vmEn0.mission.shelfTrack.lead), false);
  assert.equal(cyrillicRe.test(vmEn0.mission.shelfTrack.ariaLabel), false);

  const expectedIds = ['docs-agents', 'glossary', 'spec', 'tickets', 'pr'];
  const expectedCodes = ['docs/agents', 'GLOSSARY', 'SPEC', 'TICKETS', 'PR'];
  assert.deepEqual(vmRu0.mission.shelfTrack.steps.map((s) => s.id), expectedIds);
  assert.deepEqual(vmRu0.mission.shelfTrack.steps.map((s) => s.code), expectedCodes);
  assert.deepEqual(vmEn0.mission.shelfTrack.steps.map((s) => s.code), expectedCodes);
  assert.deepEqual(vmRu0.mission.shelfTrack.steps.map((s) => s.done), [false, false, false, false, false]);
  for (const stp of vmEn0.mission.shelfTrack.steps) {
    assert.ok(stp.label && !cyrillicRe.test(stp.label), `EN shelfTrack step '${stp.id}' must be localized with 0 Cyrillic`);
  }

  // Track reflects each artifact independently (even when /grill-with-docs is played before /setup)
  api.step('grill');
  assert.deepEqual(
    getViewModel(api.state(), 'ru').mission.shelfTrack.steps.map((s) => s.done),
    [false, true, false, false, false],
    'Playing /grill-with-docs before /setup must mark GLOSSARY done while docs/agents stays pending',
  );
  api.step('setup');
  assert.deepEqual(
    getViewModel(api.state(), 'ru').mission.shelfTrack.steps.map((s) => s.done),
    [true, true, false, false, false],
  );
  api.step('to-spec');
  assert.deepEqual(
    getViewModel(api.state(), 'ru').mission.shelfTrack.steps.map((s) => s.done),
    [true, true, true, false, false],
  );
  api.step('to-tickets');
  assert.deepEqual(
    getViewModel(api.state(), 'ru').mission.shelfTrack.steps.map((s) => s.done),
    [true, true, true, true, false],
  );
  api.step('clear');
  api.step('implement');
  api.step('clear');
  api.step('implement');
  assert.equal(api.state().stagesCleared, 1, 'Completing Stage 1 PR must clear Stage 1 directly into Stage 2 without /retro');
  assert.equal(api.state().mission.num, 2);
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null, 'Stage 2 must not render Stage 1 shelfTrack');

  // 2. shelfTrack is strictly null on Stage 2+, repeat Stage 1, Free Run, Daily Grill, and Boss
  jumpV2Stage(api, 11, 1); // Stage 2
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);
  startCampaign(api, 11, { campaignRunCount: 1 }); // Non-tutorial repeat Stage 1
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);
  startRun(api, 11);
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);
  api.step('choose_node_0');
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);
  startDaily(api, '2026-01-02');
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);
  api.restore({ _rng: 11, seed: 11, turn: 0, log: [], ...GAME_RULES.makeBossState(11, { rand: () => 0.5 }) });
  assert.equal(getViewModel(api.state(), 'ru').mission.shelfTrack, null);

  // 3. Stage 1 Lena briefs in RU & EN contain no step-order spoilers and respect 110-char budget
  const spoilerRuRe = /(по порядку|сначала|потом|начни\s+с|с\s+настройки\s+и\s+прожарки|настрой\s+правила|свяжи\s+трекер)/i;
  const spoilerEnRe = /(start clean\s*[—-]\s*set up|wire the tracker first|set up repo rules and lock|first,\s*grill|then\s+slice)/i;
  for (const id of ['pay-checkout-setup', 'auth-passkey-setup', 'cart-promo-setup']) {
    const sc = SCENARIO_POOL.find((item) => item.id === id);
    assert.ok(sc, `Missing Stage 1 scenario ${id}`);
    const ruMission = i18nT('ru', `sc_${id}_mission`);
    const enMission = i18nT('en', `sc_${id}_mission`);
    assert.ok(ruMission.length > 20 && ruMission.length <= 110, `RU brief length out of budget for ${id}: ${ruMission.length}`);
    assert.ok(enMission.length > 20 && enMission.length <= 110, `EN brief length out of budget for ${id}: ${enMission.length}`);
    assert.equal(cyrillicRe.test(enMission), false, `EN brief must have 0 Cyrillic for ${id}`);
    assert.equal(spoilerRuRe.test(ruMission), false, `RU Stage 1 brief for ${id} must not spoil action order: ${ruMission}`);
    assert.equal(spoilerEnRe.test(enMission), false, `EN Stage 1 brief for ${id} must not spoil action order: ${enMission}`);
  }
});

// =========================================================
// Onboarding Ticket 06: Progressive Skill Codex (20 skills + 5 phase boundaries)
// =========================================================

test('Onboarding Ticket 06 (Slice 1): DEFAULT_CODEX_SEEN starts empty and sanitizeCodexSeen strips junk service IDs while preserving valid earned IDs', () => {
  assert.deepEqual(CODEX_MOD.DEFAULT_CODEX_SEEN, [], 'Fresh profile must start with 0 unlocked Codex cards');
  assert.equal(typeof CODEX_MOD.sanitizeCodexSeen, 'function', 'codex.js must export sanitizeCodexSeen');

  const dirtySave = [
    'setup',
    'wait',
    'denis_hack',
    'review_fix',
    'review_push',
    'choose_node_0',
    'choose_node_1',
    'finish_run',
    'enter_overtime',
    'retro-a',
    'retro-b',
    'retro-log',
    'boss_clear',
    'boss_super',
    'grilling',
    'domain-modeling',
    'grill',
    'tdd',
    'continue',
    'clear',
    'retro',
    'setup', // duplicate
    '',
    null,
    42,
  ];
  assert.deepEqual(
    CODEX_MOD.sanitizeCodexSeen(dirtySave),
    ['setup', 'grill', 'tdd', 'continue', 'clear', 'retro'],
    'sanitizeCodexSeen must preserve valid 25-card IDs in order, deduplicate, and strip junk/service keys'
  );
  assert.deepEqual(CODEX_MOD.sanitizeCodexSeen(null), []);
  assert.deepEqual(CODEX_MOD.sanitizeCodexSeen(undefined), []);
});

test('Onboarding Ticket 06 (Slice 2): collectCodexUnlocks unlocks strictly on real play, cascades & consecutive same-window moves (Continue)', () => {
  assert.equal(typeof CODEX_MOD.collectCodexUnlocks, 'function', 'codex.js must export collectCodexUnlocks');

  // 1. Live Stage 1 campaign trace: frame 0 -> rollback error -> setup -> wait -> grill (Continue!) -> to-spec -> to-tickets -> clear -> implement-spec -> retro
  const { api } = loadKernel();
  startCampaign(api, 11);
  api.legalActions();

  // Frame 0: no action played -> nothing unlocked despite cards dealt in hand
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), ''), []);

  // Move 1: error rolled back by Tutorial Shield still unlocks the attempted skill, NOT 'continue'
  assert.equal(api.step('to-spec'), true);
  assert.equal(api.state().rolledBack, true);
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), 'to-spec'), ['to-spec']);

  // Move 2: setup (first non-rolled-back move in this window) -> unlocks 'setup', NOT 'continue'
  assert.equal(api.step('setup'), true);
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), 'setup'), ['setup']);

  // Service action 'wait' -> unlocks nothing
  assert.equal(api.step('wait'), true);
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), 'wait'), []);

  // Move 3: grill in same window after setup -> unlocks 'grill' AND 'continue' (no non-25 cascade tags)
  assert.equal(api.step('grill'), true);
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), 'grill'), ['grill', 'continue']);

  // Finish Stage 1 through implement cascade + retro pick (implement-spec unlocks on Stage 9)
  assert.equal(api.step('to-spec'), true);
  assert.equal(api.step('to-tickets'), true);
  assert.equal(api.step('clear'), true);
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), 'clear'), ['clear']);

  assert.equal(api.step('implement'), true);
  const implUnlocks = CODEX_MOD.collectCodexUnlocks(api.state(), 'implement');
  assert.ok(implUnlocks.includes('implement'));
  assert.ok(implUnlocks.includes('tdd'));
  assert.ok(implUnlocks.includes('code-review'));
  assert.equal(implUnlocks.includes('continue'), false, 'First skill right after /clear must NOT unlock Continue');
  assert.equal(api.step('clear'), true);
  assert.equal(api.step('implement'), true);

  if (api.state().mission.retroWindow) {
    assert.equal(api.step('retro-a'), true);
    assert.deepEqual(CODEX_MOD.collectCodexUnlocks(api.state(), 'retro-a'), ['retro']);
  }

  // 2. Clear resets the window: setup -> clear -> grill does NOT unlock Continue; next skill does
  const afterClearFirstSkill = {
    ok: true,
    rolledBack: false,
    lastCascade: [],
    levelLog: [
      { action: 'setup', ok: true, rolledBack: false },
      { action: 'clear', ok: true, rolledBack: false },
      { action: 'grill', ok: true, rolledBack: false },
    ],
  };
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(afterClearFirstSkill, 'grill'), ['grill']);

  const afterClearSecondSkill = {
    ok: true,
    rolledBack: false,
    lastCascade: [],
    levelLog: [
      ...afterClearFirstSkill.levelLog,
      { action: 'to-spec', ok: true, rolledBack: false },
    ],
  };
  assert.deepEqual(CODEX_MOD.collectCodexUnlocks(afterClearSecondSkill, 'to-spec'), ['to-spec', 'continue']);

  // 3. Service/junk actions ignored; cascades mapped cleanly (diagnosing-bugs -> diagnose, review_fix -> cascade only)
  for (const junkId of ['wait', 'denis_hack', 'choose_node_0', 'choose_node_1', 'finish_run', 'enter_overtime', 'boss_clear']) {
    assert.deepEqual(CODEX_MOD.collectCodexUnlocks({ ok: true, rolledBack: false, lastCascade: [], levelLog: [] }, junkId), []);
  }
  assert.deepEqual(
    CODEX_MOD.collectCodexUnlocks({ ok: true, rolledBack: false, lastCascade: ['tdd', 'code-review', 'pr'], levelLog: [] }, 'review_fix'),
    ['tdd', 'code-review', 'pr']
  );
  assert.deepEqual(
    CODEX_MOD.collectCodexUnlocks({ ok: true, rolledBack: false, lastCascade: ['diagnosing-bugs', 'regression-test'], levelLog: [] }, 'diagnose'),
    ['diagnose']
  );
  assert.deepEqual(
    CODEX_MOD.collectCodexUnlocks({ ok: true, rolledBack: false, lastCascade: [], levelLog: [] }, 'retro-log'),
    ['retro']
  );
});

test('Onboarding Ticket 06 (Slice 3): getCodex & formatCodexProgress expose 20+5 header, X/25 counter, and empty-start invitation in RU and EN', () => {
  assert.equal(typeof CODEX_MOD.formatCodexProgress, 'function', 'codex.js must export formatCodexProgress');

  const ru = CODEX_MOD.getCodex('ru');
  const en = CODEX_MOD.getCodex('en');

  assert.ok(ru.labels.modalTitle.includes('20 скиллов + 5 границ фазы'), `RU codex title must state 20+5 split: ${ru.labels.modalTitle}`);
  assert.ok(en.labels.modalTitle.includes('20 skills + 5 phase boundaries'), `EN codex title must state 20+5 split: ${en.labels.modalTitle}`);
  assert.ok(typeof ru.labels.emptyInitial === 'string' && ru.labels.emptyInitial.includes('Показать все 25'));
  assert.ok(typeof en.labels.emptyInitial === 'string' && en.labels.emptyInitial.includes('Show all 25'));
  assert.equal(/[А-Яа-яЁё]/.test(en.labels.emptyInitial), false);

  assert.equal(CODEX_MOD.formatCodexProgress([], 'ru'), 'Открыто 0/25');
  assert.equal(CODEX_MOD.formatCodexProgress([], 'en'), 'Unlocked 0/25');
  assert.equal(CODEX_MOD.formatCodexProgress(['setup', 'wait', 'grill', 'denis_hack'], 'ru'), 'Открыто 2/25');
  assert.equal(CODEX_MOD.formatCodexProgress(new Set(['setup', 'clear', 'boss_clear']), 'en'), 'Unlocked 2/25');
});

test('Onboarding Ticket 04: Phase Boundary isNew (Stage 3 & 4) and dynamic /handoff return label in RU/EN', () => {
  const { api } = loadKernel();
  const hasCyrillic = (val) => /[А-Яа-яЁё]/.test(JSON.stringify(val));

  // Stage 3: Subagent is newly introduced -> isNew === true until first play
  jumpV2Stage(api, 11, 2);
  const vm3Before = getViewModel(api.state(), 'ru');
  const subBefore = vm3Before.actions.boundaries.find((b) => b.id === 'subagent');
  const clearBefore3 = vm3Before.actions.boundaries.find((b) => b.id === 'clear');
  assert.ok(subBefore, 'Stage 3 must expose Subagent boundary');
  assert.equal(subBefore.isNew, true, 'Stage 3 Subagent must have isNew === true before first use');
  assert.equal(clearBefore3.isNew, false, 'Stage 3 /clear was introduced earlier and must not have isNew === true');

  api.step('subagent');
  assert.ok(api.state().playedSkills.includes('subagent'));
  const vm3After = getViewModel(api.state(), 'ru');
  const subAfter = vm3After.actions.boundaries.find((b) => b.id === 'subagent');
  if (subAfter) assert.equal(subAfter.isNew, false, 'Stage 3 Subagent isNew must clear after first use');

  // Stage 4: /handoff is newly introduced -> isNew === true until first play
  jumpV2Stage(api, 11, 3);
  const st4Init = api.state();
  const vm4RuInit = getViewModel(st4Init, 'ru');
  const vm4EnInit = getViewModel(st4Init, 'en');
  assert.equal(hasCyrillic(vm4EnInit.actions.boundaries), false, 'Stage 4 EN boundaries must have 0 Cyrillic');

  const handoffRuInit = vm4RuInit.actions.boundaries.find((b) => b.id === 'handoff');
  const handoffEnInit = vm4EnInit.actions.boundaries.find((b) => b.id === 'handoff');
  assert.equal(handoffRuInit.isNew, true, 'Stage 4 /handoff must start with isNew === true');
  assert.equal(handoffRuInit.label, 'Передать контекст');
  assert.equal(handoffEnInit.label, 'Handoff file');

  // Step 1: /handoff out -> clears isNew on /handoff; label stays default until /prototype finishes
  assert.equal(api.step('handoff'), true);
  assert.equal(api.state().ok, true);
  const vm4AfterOutRu = getViewModel(api.state(), 'ru');
  const vm4AfterOutEn = getViewModel(api.state(), 'en');
  assert.equal(vm4AfterOutRu.actions.boundaries.find((b) => b.id === 'handoff').isNew, false);
  assert.equal(vm4AfterOutRu.actions.boundaries.find((b) => b.id === 'handoff').label, 'Передать контекст');
  assert.equal(vm4AfterOutEn.actions.boundaries.find((b) => b.id === 'handoff').label, 'Handoff file');

  // Step 2: /prototype -> /handoff dynamically switches to return label in RU and EN (locale-agnostic S)
  assert.equal(api.step('prototype'), true);
  assert.equal(api.state().ok, true);
  const stAfterProto = api.state();
  const stSnapshot = JSON.stringify(stAfterProto);
  const vmReturnRu = getViewModel(stAfterProto, 'ru');
  const vmReturnEn = getViewModel(stAfterProto, 'en');
  assert.equal(JSON.stringify(stAfterProto), stSnapshot, 'getViewModel must not mutate S');
  assert.equal(hasCyrillic(vmReturnEn.actions.boundaries), false, 'Stage 4 EN boundaries after /prototype must have 0 Cyrillic');
  assert.equal(
    vmReturnRu.actions.boundaries.find((b) => b.id === 'handoff').label,
    'Вернуть выводы в main',
    'RU /handoff label must switch to return label after /handoff -> /prototype'
  );
  assert.equal(
    vmReturnEn.actions.boundaries.find((b) => b.id === 'handoff').label,
    'Return findings to main',
    'EN /handoff label must switch to return label after /handoff -> /prototype'
  );

  // Step 3: reverse /handoff -> label reverts to default in RU and EN
  assert.equal(api.step('handoff'), true);
  assert.equal(api.state().ok, true);
  const vmRevertedRu = getViewModel(api.state(), 'ru');
  const vmRevertedEn = getViewModel(api.state(), 'en');
  assert.equal(
    vmRevertedRu.actions.boundaries.find((b) => b.id === 'handoff').label,
    'Передать контекст',
    'RU /handoff label must revert to default after reverse /handoff'
  );
  assert.equal(
    vmRevertedEn.actions.boundaries.find((b) => b.id === 'handoff').label,
    'Handoff file',
    'EN /handoff label must revert to default after reverse /handoff'
  );
});

test('Onboarding Ticket 03 (Slice 1): Distinct cascades & honest RU/EN copy for /grill-with-docs vs /grill-me across Codex, tooltips, Dilemmas, hints, feedback & knowledge.json', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  const setupInRepoClean = () => {
    jumpRogueliteStage(api, 11, 7); // In-repo stage with Dilemma 1
    const st = api.state();
    st.shelf.glossary = false;
    st.shelf.adrCount = 0;
    st.mission.stakeholderBlocked = false;
    st.mission.questionnaireDone = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    api.restore(st);
  };

  // 1. /grill-with-docs -> cascade ['grilling', 'domain-modeling'] + GLOSSARY.md & ADR on Shelf
  setupInRepoClean();
  assert.equal(api.step('grill'), true);
  const stDocs = api.state();
  assert.equal(stDocs.ok, true);
  assert.deepEqual([...stDocs.lastCascade], ['grilling', 'domain-modeling']);
  assert.equal(stDocs.shelf.glossary, true);
  assert.equal(stDocs.shelf.adrCount, 1);

  // 2. /grill-me -> cascade ['grilling'] ONLY, Shelf untouched, comparative Matt feedback, burns on /clear
  setupInRepoClean();
  assert.equal(api.step('grill-me'), true);
  const stMe = api.state();
  assert.equal(stMe.ok, true);
  assert.deepEqual([...stMe.lastCascade], ['grilling'], '/grill-me must emit ONLY grilling cascade');
  assert.equal(stMe.shelf.glossary, false, '/grill-me must not write GLOSSARY.md to Shelf');
  assert.equal(stMe.shelf.adrCount, 0, '/grill-me must not write ADR to Shelf');
  const vmMeRu = getViewModel(stMe, 'ru');
  const vmMeEn = getViewModel(stMe, 'en');
  assert.ok(vmMeRu.feedback.consequence.includes('/grill-with-docs') && vmMeRu.feedback.consequence.includes('/clear'), `RU /grill-me feedback must compare against /grill-with-docs and warn about /clear: ${vmMeRu.feedback.consequence}`);
  assert.ok(vmMeEn.feedback.consequence.includes('/grill-with-docs') && vmMeEn.feedback.consequence.includes('/clear'), `EN /grill-me feedback must compare against /grill-with-docs and warn about /clear: ${vmMeEn.feedback.consequence}`);
  assert.equal(cyrillicRe.test(vmMeEn.feedback.consequence), false);
  assert.equal(/быстрее на час|faster and cheaper|saved an hour/i.test(vmMeRu.feedback.consequence + ' ' + vmMeEn.feedback.consequence), false, '/grill-me feedback must not frame it as a 1h shortcut');

  assert.equal(api.step('clear'), true);
  const stCleared = api.state();
  assert.equal(stCleared.lastNotice, 'clearWipedGrillMe');
  assert.equal(stCleared.mission.grilled, false);
  assert.equal(stCleared.mission.grillSource, null);

  // 3. Honest copy across RU & EN i18n catalogs (no false "1h faster/cheaper" framing, explicit in-repo vs off-repo rule)
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');

  assert.equal(/быстрее и дешевле|быстрый гриль|1 час/i.test(`${ru['act_grill-me_ru']} ${ru['learn_grill-me_when']} ${ru['dilemma_grill-vs-docs_summary']}`), false, 'RU copy must drop false 1h shortcut framing');
  assert.equal(/faster and cheaper|quick grill|1 hour|faster,/i.test(`${en['act_grill-me_ru']} ${en['learn_grill-me_when']} ${en['dilemma_grill-vs-docs_summary']}`), false, 'EN copy must drop false 1h shortcut framing');

  assert.match(ru['learn_grill-me_when'], /вне репозитор|без кода|без записи файлов/i, 'RU learn_grill-me_when must state off-repo / no-files purpose');
  assert.match(en['learn_grill-me_when'], /outside a repo|no codebase|no files/i, 'EN learn_grill-me_when must state off-repo / no-files purpose');
  assert.match(ru['learn_grill_when'], /репозитори|domain-modeling/i, 'RU learn_grill_when must state in-repo + domain-modeling');
  assert.match(en['learn_grill_when'], /inside a repo|domain-modeling/i, 'EN learn_grill_when must state in-repo + domain-modeling');
  assert.match(ru['hint_grill-me'], /вне репозитор|без записи файлов/i);
  assert.match(en['hint_grill-me'], /outside a repo|no files/i);
  assert.match(ru.guideRulesS4Li1, /вне репо/i);
  assert.match(en.guideRulesS4Li1, /outside a repo/i);

  // 4. Codex cards for grill & grill-me faithfully describe cascades and in-repo vs off-repo distinction
  const codexRu = CODEX_MOD.getCodex('ru');
  const codexEn = CODEX_MOD.getCodex('en');
  const grillRu = codexRu.cards.find((c) => c.id === 'grill');
  const grillMeRu = codexRu.cards.find((c) => c.id === 'grill-me');
  const grillEn = codexEn.cards.find((c) => c.id === 'grill');
  const grillMeEn = codexEn.cards.find((c) => c.id === 'grill-me');

  assert.match(grillRu.shelfEffect, /grilling.*domain-modeling/i);
  assert.match(grillEn.shelfEffect, /grilling.*domain-modeling/i);
  assert.match(grillMeRu.symptom, /вне кодовой базы|питч|без записи/i);
  assert.match(grillMeEn.symptom, /outside a codebase|pitch|no files/i);
  assert.match(grillMeRu.shelfEffect, /только grilling/i);
  assert.match(grillMeEn.shelfEffect, /grilling only/i);
  assert.equal(/быстрая прожарка|на час дешевле/i.test(`${grillMeRu.title} ${grillMeRu.symptom} ${grillMeRu.flavor}`), false);
  assert.equal(/quick session-only|an hour cheaper|saving time/i.test(`${grillMeEn.title} ${grillMeEn.symptom} ${grillMeEn.flavor}`), false);

  // 5. D1 & K2 reflect Matt's authentic in-repo vs off-repo distinction
  const knowledge = JSON.parse(readFileSync(new URL('../fixtures/knowledge.json', import.meta.url), 'utf8'));
  const d1 = knowledge.dilemmas.find((d) => d.id === 'D1');
  const k2 = knowledge.rules.find((r) => r.id === 'K2');
  assert.ok(d1 && k2);
  assert.match(d1.tradeoff, /вне репозитор|без кодовой базы/i, 'knowledge.json D1 must describe off-repo /grill-me rule');
  assert.match(k2.statement, /domain-modeling/i, 'knowledge.json K2 statement must mention domain-modeling');
  assert.match(k2.statement, /вне репозитор|без состояния/i, 'knowledge.json K2 statement must mention off-repo / stateless /grill-me');
});

test('Onboarding Ticket 03 (Slice 2): Curated Stage 5 off-repo scenario teaches /wait-what + /research + /grill-me, supports all action orders, and guards skippedGlossary & jargon-spike', () => {
  const { api, rules } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Curated Stage 5 first-run scenario is lena-pitch-offrepo (pay-3ds-research stays in SCENARIO_POOL for replay)
  assert.equal(STAGE_SLOTS[4].curatedScenarioId, 'lena-pitch-offrepo');
  const offSc = SCENARIO_POOL.find((sc) => sc.id === 'lena-pitch-offrepo');
  const paySc = SCENARIO_POOL.find((sc) => sc.id === 'pay-3ds-research');
  assert.ok(offSc && offSc.offRepo === true, 'SCENARIO_POOL must include offRepo: true lena-pitch-offrepo');
  assert.ok(paySc && !paySc.offRepo, 'pay-3ds-research must remain in SCENARIO_POOL for replay/Free Run');

  jumpV2Stage(api, 17, 4); // Curated Stage 5 (stageIndex 4)
  const st0 = api.state();
  st0.shelf.glossary = false;
  st0.shelf.adrCount = 0;
  api.restore(st0);

  const stInit = api.state();
  assert.equal(stInit.mission.scenarioId, 'lena-pitch-offrepo');
  assert.equal(stInit.mission.offRepo, true);
  assert.equal(stInit.mission.jargonFog, true, 'Curated Stage 5 off-repo must still teach /wait-what');
  assert.equal(stInit.mission.externalUnknown, false, 'ship_week_v2 Stage 5 isolates off-repo /wait-what + /grill-me (externalUnknown moves to Stage 6)');
  assert.equal(stInit.mission.multiTicket, false);
  assert.equal(stInit.mission.publishPr, false);
  assert.equal(rules.env.observe(stInit).offRepo, true, 'observe(S) must expose offRepo: true');

  const vmInitRu = getViewModel(stInit, 'ru');
  const vmInitEn = getViewModel(stInit, 'en');
  assert.equal(vmInitRu.mission.offRepo, true);
  assert.equal(vmInitEn.mission.offRepo, true);
  assert.equal(cyrillicRe.test(JSON.stringify(vmInitEn.mission)), false, 'EN off-repo mission view must have 0 Cyrillic');
  assert.ok(vmInitRu.mission.allSymptoms.some((s) => s.id === 'off-repo'), 'off-repo symptom must be present');
  assert.ok(vmInitRu.mission.activeDilemmas.some((d) => d.id === 'grill-vs-docs'), 'Dilemma 1 must be active on off-repo scenario');

  const legal0 = api.legalActions();
  const legalIds0 = legal0.map((a) => a.id);
  for (const reqId of ['wait-what', 'grill', 'grill-me']) {
    assert.ok(legalIds0.includes(reqId), `Curated Stage 5 hand must include ${reqId}`);
  }

  // Standard order on ship_week_v2 Stage 5: /wait-what -> /grill-me
  assert.equal(rules.recommendAction(stInit, legal0), 'wait-what');
  assert.equal(api.step('wait-what'), true);
  assert.equal(api.state().ok, true);
  assert.equal(api.state().mission.jargonCleared, true);

  const stReady = api.state();
  const legalReady = api.legalActions();
  // 2. recommendAction, agents/policy.mjs, and requestHint all recommend /grill-me on offRepo
  assert.equal(rules.recommendAction(stReady, legalReady), 'grill-me', 'recommendAction must choose /grill-me on offRepo');
  assert.equal(
    chooseAction({}, { observation: rules.env.observe(stReady), legal: publicLegal(api) }),
    'grill-me',
    'agents/policy.mjs must choose /grill-me on offRepo',
  );
  const hintRu = requestHint(stReady, 'ru');
  const hintEn = requestHint(stReady, 'en');
  assert.equal(hintRu.actionId, 'grill-me');
  assert.equal(hintEn.actionId, 'grill-me');
  assert.match(hintRu.text, /вне репозитор/i);
  assert.match(hintEn.text, /outside a repo/i);
  assert.equal(cyrillicRe.test(hintEn.text), false);

  // 3. Trying /grill-with-docs on offRepo explains gently without touching Repo Shelf or damaging Repo Health
  const hpBefore = stReady.repoHealth;
  assert.equal(api.step('grill'), true);
  const stAfterDocs = api.state();
  assert.equal(stAfterDocs.ok, false);
  assert.equal(stAfterDocs.lastNotice, 'offRepoUseGrillMe');
  assert.equal(stAfterDocs.repoHealth, hpBefore, 'Off-repo /grill-with-docs must not damage Repo Health (no repo exists)');
  assert.equal(stAfterDocs.shelf.glossary, false, 'Off-repo /grill-with-docs must not add GLOSSARY.md');
  assert.equal(stAfterDocs.shelf.adrCount, 0, 'Off-repo /grill-with-docs must not add ADR');
  assert.equal(stAfterDocs.mission.grilled, false);
  const fbDocsRu = getViewModel(stAfterDocs, 'ru').feedback;
  const fbDocsEn = getViewModel(stAfterDocs, 'en').feedback;
  assert.ok(fbDocsRu.consequence.includes('/grill-me') && fbDocsRu.consequence.length <= 120);
  assert.ok(fbDocsEn.consequence.includes('/grill-me') && !cyrillicRe.test(fbDocsEn.consequence));

  // 4. Playing /grill-me -> deliver-plan on offRepo is optimal: cascade ['grilling'], Shelf untouched, skippedGlossary untouched, completes cleanly without /retro in ship_week_v3
  assert.equal(api.step('grill-me'), true);
  const stAfterMe = api.state();
  assert.equal(stAfterMe.ok, true);
  assert.deepEqual([...stAfterMe.lastCascade], ['grilling'], 'Off-repo /grill-me must emit ONLY grilling cascade');
  assert.equal(stAfterMe.shelf.glossary, false, 'Off-repo /grill-me must leave GLOSSARY.md untouched');
  assert.equal(stAfterMe.shelf.adrCount, 0, 'Off-repo /grill-me must leave ADR count untouched');
  assert.equal(stAfterMe.trail.skippedGlossary, false, 'Off-repo /grill-me must NOT mark skippedGlossary');
  assert.equal(api.step('deliver-plan'), true);
  const stAfterDeliver = api.state();
  assert.equal(stAfterDeliver.mission.retroWindow, false, 'ship_week_v3 off-repo Stage 5 must complete directly without /retro');
  assert.equal(stAfterDeliver.mission.num, 6);
  const fbMeRu = getViewModel(stAfterDeliver, 'ru').feedback;
  const fbMeEn = getViewModel(stAfterDeliver, 'en').feedback;
  assert.ok(fbMeRu.consequence.length <= 120 && fbMeRu.stamp.length <= 45);
  assert.equal(cyrillicRe.test(`${fbMeEn.stamp} ${fbMeEn.consequence} ${fbMeEn.bark?.text || ''}`), false);

  // 5. All valid completion orders on generic offRepo: clearing jargonFog, externalUnknown, or stakeholderBlocked AFTER m.grilled === true completes cleanly (0 deadlock)
  {
    // Order A: m.grilled already true + jargonFog open -> /wait-what finishes cleanly via offRepoFinish
    jumpRogueliteStage(api, 17, 4, { runDay: 3 });
    const st = api.state();
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.grilled = true;
    st.mission.grillSource = 'stack';
    st.mission.jargonFog = true;
    st.mission.jargonCleared = false;
    api.restore(st);
    assert.equal(api.step('wait-what'), true);
    assert.equal(api.state().ok, true);
    assert.equal(api.state().mission.retroWindow, true, 'wait-what clearing last open work on offRepo must complete cleanly');
  }
  {
    // Order B: m.grilled already true + externalUnknown open -> /research finishes cleanly via offRepoFinish
    jumpRogueliteStage(api, 17, 4, { runDay: 3 });
    const st = api.state();
    st.mission.num = 6; // /research unlocked
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.grilled = true;
    st.mission.grillSource = 'stack';
    st.mission.externalUnknown = true;
    st.mission.researched = false;
    api.restore(st);
    assert.equal(api.step('research'), true);
    assert.equal(api.state().ok, true);
    assert.equal(api.state().mission.retroWindow, true, 'research clearing last open work on offRepo must complete cleanly');
  }
  {
    // Order C: /grill-me first while stakeholderBlocked is open, then /to-questionnaire finishes cleanly via offRepoFinish
    jumpRogueliteStage(api, 17, 4, { runDay: 3 });
    const st = api.state();
    st.mission.num = 8; // questionnaire unlocked
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.stakeholderBlocked = true;
    st.mission.questionnaireDone = false;
    api.restore(st);
    assert.equal(api.step('grill-me'), true);
    assert.equal(api.state().mission.grilled, true);
    assert.equal(api.state().mission.retroWindow, false);
    assert.equal(api.step('questionnaire'), true);
    assert.equal(api.state().ok, true);
    assert.equal(api.state().mission.retroWindow, true, 'questionnaire clearing last open work on offRepo must complete cleanly');
  }

  // 6. Spec c3: skippedGlossary trail and jargon-spike complication are guarded on offRepo: true
  {
    startCampaign(api, 11, { campaignRunCount: 0 });
    const st = api.state();
    // Advance directly to Stage 4 retro window with skippedGlossary=true, no GLOSSARY.md, and next stage = offRepo without jargon
    st.stage = 3;
    st.stagesCleared = 3;
    st.shelf.glossary = false;
    st.trail.skippedGlossary = true;
    const nextOff = st.future.find((m) => m.scenarioId === 'lena-pitch-offrepo');
    assert.ok(nextOff && nextOff.offRepo === true, 'Curated campaign future must include lena-pitch-offrepo');
    nextOff.jargonFog = false;
    nextOff.jargonCleared = true;
    st.future = [nextOff];
    st.mission.retroWindow = true;
    st.mission.retroCleared = false;
    st.mission.retroChoices = ['fresh_glossary', 'double_review'];
    api.restore(st);
    api.step('retro_skip'); // advance into nextOff
    const entered = api.state();
    assert.equal(entered.mission.offRepo, true);
    assert.equal(entered.mission.jargonFog, false, 'skippedGlossary trail must NOT inject jargonFog into offRepo stage');
    assert.equal(
      (entered.mission.trailEffects || []).some((tr) => tr.id === 'missing-glossary-jargon'),
      false,
      'offRepo stage must NOT receive missing-glossary-jargon trail effect',
    );
  }
  {
    // jargon-spike complication never attaches to offRepo scenarios
    const jargonComp = COMPLICATIONS.find((c) => c.id === 'jargon-spike');
    assert.ok(jargonComp);
    assert.equal(jargonComp.compatible({ jargonFog: false, offRepo: true }), false, 'jargon-spike must be incompatible with offRepo: true');
    for (let seed = 1; seed <= 40; seed++) {
      const rng = makeRng(seed);
      const q = buildCampaignQueue(
        { totalStages: 10, extraHours: 0, tokenJitter: 4 },
        () => rng.rand(),
        { campaignRunCount: 2, recentScenarios: [] },
      );
      for (const m of q) {
        if (m.offRepo) {
          assert.equal(
            (m.complications || []).some((c) => c.id === 'jargon-spike'),
            false,
            `seed ${seed}: jargon-spike complication must never attach to offRepo scenario`,
          );
        }
      }
    }
  }

  // 7. Standards #4: canonical EN Cascade badge term in en.json
  const enCatalog = getLocalePack('en');
  assert.equal(enCatalog.jit_first_auto_skill_cascade_tag, 'Cascade badges');
  assert.match(enCatalog.jit_first_auto_skill_cascade, /Cascade badges/i);

  // 8. buildTomorrowPlan maps offRepoUseGrillMe to dedicated off_repo_grill_me pattern (Ticket 08)
  const plan = buildTomorrowPlan([{ action: 'grill', ok: false, notice: 'offRepoUseGrillMe' }], 'en');
  assert.equal(plan.topPattern, 'off_repo_grill_me');
});

test('Onboarding Ticket 07 + ADR 0005: 4-step top-to-bottom tourStepsV2, concise handSkillIntro, and 4-panel strip_act1_open parity in RU & EN', () => {
  const hasCyrillic = (v) => /[А-Яа-яЁё]/.test(typeof v === 'string' ? v : JSON.stringify(v));
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');
  const disclosuresSrc = readFileSync(new URL('../../public/play/disclosures.js', import.meta.url), 'utf8');

  // 1. 4-step top-to-bottom Spotlight Tour (tourStepsV2 + TOUR_TARGETS)
  assert.equal(Array.isArray(ru.tourStepsV2), true);
  assert.equal(Array.isArray(en.tourStepsV2), true);
  assert.equal(ru.tourStepsV2.length, 4, 'RU tourStepsV2 must have 4 top-to-bottom steps');
  assert.equal(en.tourStepsV2.length, 4, 'EN tourStepsV2 must have 4 top-to-bottom steps');

  for (const target of ['#mission-callout', '#bot-world', '#shelf-space', '#objects']) {
    assert.ok(disclosuresSrc.includes(`'${target}'`), `disclosures.js TOUR_TARGETS must include ${target}`);
  }
  for (let i = 0; i < 4; i += 1) {
    assert.ok(ru.tourStepsV2[i].title && ru.tourStepsV2[i].text);
    assert.ok(en.tourStepsV2[i].title && en.tourStepsV2[i].text);
    assert.equal(hasCyrillic(en.tourStepsV2[i]), false, `EN tour step ${i + 1} leaked Cyrillic`);
  }

  // Step 1: Mission goal; Step 2 (#bot-world): Bot, Hours to Ship, Context Stack in tokens
  assert.match(`${ru.tourStepsV2[0].title} ${ru.tourStepsV2[0].text}`, /цель|задач/i);
  assert.match(`${en.tourStepsV2[0].title} ${en.tourStepsV2[0].text}`, /mission|ship/i);
  assert.match(`${ru.tourStepsV2[1].title} ${ru.tourStepsV2[1].text}`, /Час/i);
  assert.match(`${en.tourStepsV2[1].title} ${en.tourStepsV2[1].text}`, /Hours/i);

  // Step 2: Bot's Context Stack in tokens
  assert.match(`${ru.tourStepsV2[1].title} ${ru.tourStepsV2[1].text}`, /Стек/i);
  assert.match(`${ru.tourStepsV2[1].title} ${ru.tourStepsV2[1].text}`, /токен/i);
  assert.match(`${ru.tourStepsV2[1].title} ${ru.tourStepsV2[1].text}`, /\/clear/i);
  assert.match(`${en.tourStepsV2[1].title} ${en.tourStepsV2[1].text}`, /Stack/i);
  assert.match(`${en.tourStepsV2[1].title} ${en.tourStepsV2[1].text}`, /token/i);
  assert.match(`${en.tourStepsV2[1].title} ${en.tourStepsV2[1].text}`, /\/clear/i);

  // Step 3: Repo Files
  assert.match(`${ru.tourStepsV2[2].title} ${ru.tourStepsV2[2].text}`, /Файлы репо/i);
  assert.match(`${ru.tourStepsV2[2].title} ${ru.tourStepsV2[2].text}`, /\/clear/i);
  assert.match(`${en.tourStepsV2[2].title} ${en.tourStepsV2[2].text}`, /Repo Files/i);
  assert.match(`${en.tourStepsV2[2].title} ${en.tourStepsV2[2].text}`, /\/clear/i);

  // Step 4: Focused table, More, Matt & Help
  assert.match(`${ru.tourStepsV2[3].title} ${ru.tourStepsV2[3].text}`, /скилл|стол/i);
  assert.match(`${ru.tourStepsV2[3].title} ${ru.tourStepsV2[3].text}`, /Мэтт/i);
  assert.match(`${ru.tourStepsV2[3].title} ${ru.tourStepsV2[3].text}`, /\?/);
  assert.match(`${en.tourStepsV2[3].title} ${en.tourStepsV2[3].text}`, /skill|table/i);
  assert.match(`${en.tourStepsV2[3].title} ${en.tourStepsV2[3].text}`, /Matt/i);
  assert.match(`${en.tourStepsV2[3].title} ${en.tourStepsV2[3].text}`, /\?/);

  // 2. Concise 1-line Skill metaphor caption above Stage 1 hand
  assert.equal(typeof ru.handSkillIntro, 'string');
  assert.equal(typeof en.handSkillIntro, 'string');
  assert.ok(ru.handSkillIntro.length > 10 && ru.handSkillIntro.length <= 95, `RU handSkillIntro too long (${ru.handSkillIntro.length}): ${ru.handSkillIntro}`);
  assert.ok(en.handSkillIntro.length > 10 && en.handSkillIntro.length <= 95, `EN handSkillIntro too long (${en.handSkillIntro.length}): ${en.handSkillIntro}`);
  assert.match(ru.handSkillIntro, /Скилл/i);
  assert.match(ru.handSkillIntro, /\//);
  assert.match(en.handSkillIntro, /Skill/i);
  assert.match(en.handSkillIntro, /\//);
  assert.equal(hasCyrillic(en.handSkillIntro), false, 'EN handSkillIntro must have 0 Cyrillic');

  // 3. Full 4-panel intro comic strip remains intact in both locales for on-demand gallery viewing
  assert.ok(COMIC_STRIPS.strip_act1_open);
  assert.equal(ru.strips.strip_act1_open.panels.length, 4);
  assert.equal(en.strips.strip_act1_open.panels.length, 4);
});

test('Orca Review Regressions (F1, F3, F4, F5, F6, F7, F8, F10): Daily/Overtime off-repo guards, Shelf & synergy isolation, Codex continue, Denis shortcut, cascade cue & R19', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;

  // --- F1: 2026-12-15 Daily Grill (ship stage 1 with unresolved arch debt -> complete stage 2 with 0 deadlock) ---
  {
    const { api, rules } = loadKernel();
    // No Daily Grill date across 60 days ever picks an offRepo scenario
    for (let day = 1; day <= 60; day++) {
      const dt = new Date(Date.UTC(2026, 10, day));
      const dateStr = dt.toISOString().slice(0, 10);
      const info = getDailyInfo(dateStr, 'en');
      for (const stg of info.stagePreview) {
        const sc = SCENARIO_POOL.find((s) => s.id === stg.scenarioId);
        assert.equal(Boolean(sc && sc.offRepo), false, `Daily ${dateStr} stage ${stg.stageNum} must not pick offRepo scenario (${stg.scenarioId})`);
      }
    }

    startDaily(api, '2026-01-02'); // denis_mud day: Stage 1 has mudDebt so skipping /arch carries unresolvedDebt to Stage 2
    // Ship Stage 1 deliberately skipping /improve-codebase-architecture so unresolvedDebt > 0 carries to Stage 2
    let guard = 0;
    while (api.status() === 'playing' && api.state().stage === 0 && guard < 40) {
      guard += 1;
      const st = api.state();
      const legalNoArch = api.legalActions().filter((a) => a.id !== 'arch');
      const act = rules.recommendAction(st, legalNoArch);
      assert.equal(api.step(act), true, `2026-01-02 stage 1 step ${act} failed`);
    }
    assert.equal(api.state().stage, 1, '2026-01-02 Daily Grill must advance to stage 2');
    assert.equal(api.state().mission.offRepo, false, '2026-01-02 Daily Grill stage 2 must not be offRepo');
    assert.ok((api.state().trail.unresolvedDebt || 0) >= 1, 'Stage 1 should carry unresolved debt into Stage 2');

    while (api.status() === 'playing' && guard < 100) {
      guard += 1;
      const act = rules.recommendAction(api.state(), api.legalActions());
      assert.equal(api.step(act), true, `2026-01-02 stage 2 step ${act} failed`);
    }
    assert.equal(api.status(), 'won', '2026-01-02 Daily Grill must finish cleanly without deadlock');

    // F1 defense-in-depth A: offRepo mission entering num === 10 with unresolvedDebt does NOT get debt-echo-bug
    startCampaign(api, 11, { campaignRunCount: 0 });
    const stDebt = api.state();
    stDebt.stage = 3;
    stDebt.stagesCleared = 3;
    stDebt.trail.unresolvedDebt = 2;
    stDebt.shelf.archDebtCleared = false;
    const nextOff = stDebt.future.find((m) => m.scenarioId === 'lena-pitch-offrepo');
    assert.ok(nextOff && nextOff.offRepo === true);
    nextOff.num = 10;
    stDebt.future = [nextOff];
    stDebt.mission.retroWindow = true;
    stDebt.mission.retroCleared = false;
    stDebt.mission.retroChoices = ['fresh_glossary', 'double_review'];
    api.restore(stDebt);
    api.step('retro_skip');
    const afterEnter = api.state();
    assert.equal(afterEnter.mission.offRepo, true);
    assert.equal(afterEnter.mission.bugActive, false, 'debt-echo-bug must NOT inject into an offRepo mission');

    // F1 defense-in-depth B: diagnose clearing last open bug on an already-grilled offRepo mission completes cleanly
    jumpV2Stage(api, 17, 4);
    const stBug = api.state();
    stBug.mission.jargonFog = false;
    stBug.mission.jargonCleared = true;
    stBug.mission.externalUnknown = false;
    stBug.mission.researched = true;
    stBug.mission.grilled = true;
    stBug.mission.grillSource = 'stack';
    stBug.mission.bugActive = true;
    stBug.mission.bugFixed = false;
    stBug.mission.redLoopBuilt = false;
    api.restore(stBug);
    assert.equal(api.step('diagnose'), true);
    assert.equal(api.state().ok, true);
    assert.equal(api.state().mission.num, 6, 'diagnose clearing final bug on offRepo must complete cleanly');
  }

  // --- F3: Off-repo pitch never writes research.md to Repo Shelf and skips build/review/PR synergies ---
  {
    const { api } = loadKernel();
    // Case A: clean Shelf with double_review & clean_pr equipped (roguelite_v1 off-repo stage with externalUnknown)
    jumpRogueliteStage(api, 17, 4, { runDay: 3 });
    const st0 = api.state();
    st0.shelf.glossary = false;
    st0.shelf.adrCount = 0;
    st0.shelf.researchDoc = false;
    st0.synergies = ['double_review', 'clean_pr'];
    api.restore(st0);

    assert.equal(api.step('wait-what'), true);
    assert.equal(api.step('research'), true);
    const afterResearch = api.state();
    assert.equal(afterResearch.ok, true);
    assert.equal(afterResearch.shelf.researchDoc, false, 'Off-repo /research must NOT write research.md to Repo Shelf');
    const resFbRu = getViewModel(afterResearch, 'ru').feedback;
    const resFbEn = getViewModel(afterResearch, 'en').feedback;
    assert.match(resFbRu.consequence, /без записи в Файлы репо/i);
    assert.match(resFbEn.consequence, /nothing written to Repo Files/i);
    assert.equal(cyrillicRe.test(resFbEn.consequence), false);
    if (afterResearch.mission.jargonFog && !afterResearch.mission.jargonCleared) {
      assert.equal(api.step('wait-what'), true);
    }

    assert.equal(api.step('grill-me'), true);
    const stDoneA = api.state();
    assert.equal(stDoneA.ok, true);
    assert.equal(stDoneA.mission.retroWindow, true);
    assert.equal(stDoneA.shelf.researchDoc, false);
    assert.equal(stDoneA.shelf.glossary, false);
    assert.equal(stDoneA.shelf.adrCount, 0);
    assert.equal(stDoneA.mission.prMerged, false, 'Off-repo pitch must NOT set prMerged = true');
    assert.equal(stDoneA.synergyState.triggeredThisStep.includes('double_review'), false);
    assert.equal(stDoneA.synergyState.triggeredThisStep.includes('clean_pr'), false);
    assert.equal(stDoneA.synergyState.triggeredThisStep.includes('spec_fanout'), false);

    // Case B: carried-over GLOSSARY.md + noise block + double_review & clean_pr equipped -> neither synergy fires
    jumpRogueliteStage(api, 17, 4, { runDay: 3 });
    const stB = api.state();
    stB.shelf.glossary = true;
    stB.shelf.researchDoc = false;
    stB.synergies = ['double_review', 'clean_pr'];
    stB.nextStageBonusHours = 0;
    api.restore(stB);

    assert.equal(api.step('wait-what'), true);
    assert.equal(api.step('research'), true);
    if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) {
      assert.equal(api.step('wait-what'), true);
    }
    const noiseCountBefore = api.state().stack.filter((b) => b.noise).length;
    assert.equal(api.step('grill-me'), true);
    const stDoneB = api.state();
    assert.equal(stDoneB.shelf.researchDoc, false);
    assert.equal(stDoneB.mission.prMerged, false);
    assert.equal(stDoneB.synergyState.triggeredThisStep.includes('double_review'), false, 'double_review must NOT fire on off-repo pitch');
    assert.equal(stDoneB.synergyState.triggeredThisStep.includes('clean_pr'), false, 'clean_pr must NOT fire on off-repo pitch');
    assert.equal(stDoneB.nextStageBonusHours, 0, 'clean_pr bonus hour must NOT trigger on off-repo pitch');
    assert.equal(stDoneB.stack.filter((b) => b.noise).length, noiseCountBefore, 'double_review must NOT delete stack noise on off-repo pitch');
  }

  // --- F4: Clicking /grill-with-docs as VERY FIRST move on Stage 5 arrival returns offRepoUseGrillMe with 0 Repo Health loss ---
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 17, 4);
    assert.equal(api.state().mission.jargonFog, true);
    assert.equal(api.state().mission.jargonCleared, false);
    assert.equal(api.state().repoHealth, 100);

    assert.equal(api.step('grill'), true);
    const st = api.state();
    assert.equal(st.ok, false);
    assert.equal(st.lastNotice, 'offRepoUseGrillMe', 'First-move /grill-with-docs on Stage 5 must return offRepoUseGrillMe, not needWaitWhat');
    assert.equal(st.repoHealth, 100, 'First-move /grill-with-docs on Stage 5 must deal 0 Repo Health damage');
  }

  // --- F5: Codex continue unlocks across shielded rollback clear, but NOT across penalized (non-rolled-back) clear ---
  {
    const { api } = loadKernel();
    // Path A: setup -> clear (shielded rollback) -> grill => 'continue' DOES unlock
    startCampaign(api, 11, { campaignRunCount: 0 });
    assert.equal(api.step('setup'), true);
    assert.equal(api.step('clear'), true);
    assert.equal(api.state().rolledBack, true);
    assert.equal(api.step('grill'), true);
    assert.equal(api.state().ok, true);
    const unlocksA = CODEX_MOD.collectCodexUnlocks(api.state(), 'grill');
    assert.equal(unlocksA.includes('continue'), true, 'Rolled-back clear did not reset window, so continue must unlock');

    // Path B: setup -> clear (shielded rollback) -> clear (penalized ok:false) -> grill => 'continue' MUST NOT unlock
    startCampaign(api, 11, { campaignRunCount: 0 });
    assert.equal(api.step('setup'), true);
    assert.equal(api.step('clear'), true);
    assert.equal(api.state().rolledBack, true);
    assert.equal(api.step('clear'), true);
    assert.equal(api.state().ok, false);
    assert.equal(api.state().rolledBack, false, 'Repeat clear must be penalized and actually clear context');
    assert.equal(api.state().contextK, 0);
    assert.equal(api.step('grill'), true);
    assert.equal(api.state().ok, true);
    const unlocksB = CODEX_MOD.collectCodexUnlocks(api.state(), 'grill');
    assert.equal(unlocksB.includes('continue'), false, `Penalized clear emptied context so continue must NOT unlock (got ${unlocksB.join(',')})`);
  }

  // --- F6: Free Run / Overtime excludes offRepo and guarantees Overtime Day 6 curse fires ---
  {
    // No Free Run fork across seeds 1..40 ever offers an offRepo scenario
    for (let seed = 1; seed <= 40; seed++) {
      for (let day = 1; day <= 7; day++) {
        const fork = buildRunDayFork(seed, day, [], day > 5 ? day - 5 : 0);
        for (const node of fork) {
          const sc = SCENARIO_POOL.find((s) => s.id === node.scenarioId);
          assert.equal(Boolean(sc && sc.offRepo), false, `Free Run seed ${seed} day ${day} must not offer offRepo (${node.scenarioId})`);
        }
      }
    }

    // Reproduce Free Run seed 19: node 0 on Days 1..4, beat Friday Boss, enter Overtime, pick 2nd node on Day 6
    const { api, rules } = loadKernel();
    startRun(api, 19);
    let steps = 0;
    let day6StageSeen = false;
    let day6Events = null;
    while (api.status() === 'playing' && steps < 250) {
      steps += 1;
      const st = api.state();
      if (st.run.phase === 'map') {
        const pick = st.run.day === 6 ? 'choose_node_1' : 'choose_node_0';
        assert.equal(api.step(pick), true, `Map choice ${pick} on day ${st.run.day} failed`);
        if (st.run.day === 6) {
          day6StageSeen = true;
          assert.equal(api.state().mission.offRepo, false, 'Overtime Day 6 node must not be offRepo');
          assert.equal(api.state().mission.overtimeGuaranteedEvent, true);
        }
        continue;
      }
      if (st.run.phase === 'overtime_choice') {
        if (day6StageSeen) break;
        assert.equal(api.step('enter_overtime'), true);
        continue;
      }
      if (day6StageSeen && st.run.day === 6) {
        if (st.mission.retroWindow) {
          day6Events = [...st.mission.midEventsFired];
          break;
        }
      }
      const act = rules.recommendAction(st, api.legalActions());
      assert.equal(api.step(act), true, `Run step ${act} on day ${st.run.day} failed`);
      if (day6StageSeen && api.state().run.day > 6 && day6Events === null) {
        // Completed directly if all chips owned
        day6Events = [...st.mission.midEventsFired];
        break;
      }
    }
    assert.equal(day6StageSeen, true, 'Free Run seed 19 must reach Overtime Day 6 node 2');
    assert.ok(Array.isArray(day6Events) && day6Events.length > 0, `Overtime Day 6 node must fire guaranteed curse, got ${JSON.stringify(day6Events)}`);

    // Defense-in-depth: even if an offRepo mission in roguelite_v1 has overtimeGuaranteedEvent=true, jargon_burst fires
    jumpRogueliteStage(api, 17, 4);
    const stOt = api.state();
    stOt.mission.overtimeGuaranteedEvent = true;
    stOt.mission.midEventsFired = [];
    api.restore(stOt);
    assert.equal(api.step('wait-what'), true);
    assert.equal(api.step('research'), true);
    assert.ok(api.state().mission.midEventsFired.includes('jargon_burst'), 'offRepo overtime defense-in-depth must trigger jargon_burst');
  }

  // --- F7: Denis hack_make_pretty finishing off-repo (roguelite_v1) records denis_hack once with [] cascade & distinct copy ---
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 17, 4, { runDay: 3 });
    assert.equal(api.step('wait-what'), true);
    assert.equal(api.step('research'), true);
    if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) {
      assert.equal(api.step('wait-what'), true);
    }
    assert.equal(api.step('subagent'), true);
    while (api.state().hoursLeft > 7) {
      assert.equal(api.step('wait'), true);
    }
    const availHack = GAME_RULES.getAvailableDenisHack(api.state());
    assert.ok(availHack && availHack.id === 'hack_make_pretty', `Expected hack_make_pretty, got ${availHack?.id}`);
    const prevLogLen = api.state().levelLog.length;
    const prevGoodMoves = api.state().goodMoves;

    assert.equal(api.step('denis_hack'), true);
    const afterHack = api.state();
    assert.equal(afterHack.mission.retroWindow, true, 'hack_make_pretty on off-repo must complete to /retro');
    assert.equal(afterHack.lastAction, 'denis_hack', 'lastAction must remain denis_hack, not grill-me');
    assert.equal(afterHack.lastNotice, 'denisHackOffRepo');
    assert.deepEqual([...afterHack.lastCascade], [], 'Denis shortcut must emit empty cascade []');
    assert.equal(afterHack.levelLog.length, prevLogLen + 1, 'Denis shortcut must append 1 levelLog entry, not 2');
    assert.equal(afterHack.goodMoves, prevGoodMoves + 1, 'Denis shortcut must increment goodMoves by 1, not 2');

    const fbRu = getViewModel(afterHack, 'ru').feedback;
    const fbEn = getViewModel(afterHack, 'en').feedback;
    assert.match(fbRu.stamp, /ДЕНИС/i);
    assert.match(fbEn.stamp, /DENIS/i);
    assert.equal(fbRu.bark.speaker, 'denis');
    assert.equal(fbEn.bark.speaker, 'denis');
    assert.ok(fbRu.stamp.length <= 45 && fbRu.consequence.length <= 120);
    assert.ok(fbEn.stamp.length <= 45 && fbEn.consequence.length <= 120);
    assert.equal(cyrillicRe.test(`${fbEn.stamp} ${fbEn.consequence} ${fbEn.bark?.text || ''}`), false);
  }

  // --- F8 (unit): hasAutoSkillCascade ignores self-echo / Phase Boundary chips and triggers on real auto-skills ---
  {
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'subagent', cascade: ['subagent'] }), false);
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'research', cascade: ['research'] }), false);
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'clear', cascade: ['clear'] }), false);
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'grill', cascade: ['grilling', 'domain-modeling'] }), true);
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'grill-me', cascade: ['grilling'] }), true);
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'diagnose', cascade: ['diagnosing-bugs', 'regression-test'] }), true);
    assert.equal(CODEX_MOD.hasAutoSkillCascade({ action: 'setup', cascade: [] }), false);
    assert.equal(CODEX_MOD.hasAutoSkillCascade(null), false);

    // Verify getViewModel exposes feedback.action so main.js hasAutoSkillCascade(view.feedback) works end-to-end
    const { api } = loadKernel();
    startCampaign(api, 17, { stageIndex: 2 }); // Stage 3 has active Subagent source assignment
    assert.equal(api.step('subagent'), true);
    const subVm = getViewModel(api.state(), 'en');
    assert.equal(subVm.feedback.action, 'subagent');
    assert.equal(CODEX_MOD.hasAutoSkillCascade(subVm.feedback), false);
  }

});

// =========================================================================
// Text Clarity Ticket 01: i18n Foundation, DEFAULT_LOCALE = 'en', Placeholders & Parity
// =========================================================================

test('Text Clarity T01 (Slice 1): DEFAULT_LOCALE=en across plural, i18n loader, engine formatters, visible missing placeholders, and RU/EN key+placeholder parity', () => {
  assert.equal(DEFAULT_LOCALE, 'en');

  // 1. t() preserves visible {placeholder} markers when params are omitted or undefined
  assert.equal(i18nT('en', 'stageBadgeCampaign', { n: 3 }), 'STAGE 3/{total}');
  assert.equal(i18nT('en', 'stageBadgeCampaign', {}), 'STAGE {n}/{total}');
  assert.equal(i18nT('ru', 'stageBadgeCampaign', { total: 10 }), 'ЭТАП {n}/10');
  assert.equal(i18nT('en', 'tickSmartTitle', {}), 'Smart Zone limit: {k}k tokens');

  // 2. getLocalePack() falls back to DEFAULT_LOCALE ('en') before 'zh' and 'ru'
  const savedRu = getLocalePack('ru');
  const savedZh = getLocalePack('zh');
  const savedEn = getLocalePack('en');
  try {
    assert.equal(getLocalePack().title, 'Skill Grill');
    assert.equal(getLocalePack('unknown').title, 'Skill Grill');
    unregisterLocale('ru');
    assert.equal(getLocalePack('ru').title, 'Skill Grill', 'Missing requested pack should fall back to EN');
    registerLocale('ru', savedRu);
    unregisterLocale('en');
    unregisterLocale('zh');
    assert.equal(getLocalePack('en').title, 'Скилл-Гриль', 'When EN and ZH are absent, fallback should still find RU');
  } finally {
    registerLocale('ru', savedRu);
    registerLocale('zh', savedZh);
    registerLocale('en', savedEn);
  }

  // 3. plural.js formatHours defaults to DEFAULT_LOCALE ('en') and formatUnit handles all canonical units
  assert.equal(formatHours(1), `1${NBSP}hour`);
  assert.equal(formatHours(4), `4${NBSP}hours`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'ticket', 2), `2${NBSP}tickets`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'mistake', 1), `1${NBSP}mistake`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'block', 3), `3${NBSP}blocks`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'chip', 1), `1${NBSP}guardrail`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'stage', 2), `2${NBSP}stages`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'branch', 2), `2${NBSP}branches`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'day', 1), `1${NBSP}day`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'move', 5), `5${NBSP}moves`);
  assert.equal(formatUnit(DEFAULT_LOCALE, 'session', 2), `2${NBSP}sessions`);

  // 4. Engine formatters & view builders default to 'en' (0 Cyrillic) when locale is omitted
  const cyrillicRe = /[А-Яа-яЁё]/;
  const { api } = loadKernel();
  startCampaign(api, 11);
  const vmDefault = getViewModel(api.state());
  assert.equal(vmDefault.locale, 'en');
  assert.equal(cyrillicRe.test(vmDefault.mission.title), false, `Default getViewModel mission.title should be EN: ${vmDefault.mission.title}`);
  assert.equal(cyrillicRe.test(getContextZone(50).label), false, 'getContextZone default should be EN');
  assert.equal(cyrillicRe.test(requestHint(api.state()).text), false, 'requestHint default should be EN');
  assert.equal(cyrillicRe.test(getOvertimeDayLabel(6, 1)), false, 'getOvertimeDayLabel default should be EN');
  assert.equal(cyrillicRe.test(getDailyInfo('2026-01-06').modifier.title), false, 'getDailyInfo default should be EN');
  assert.equal(cyrillicRe.test(CODEX_MOD.formatCodexProgress(['setup'])), false, 'formatCodexProgress default should be EN');
  assert.equal(CODEX_MOD.getCodex().locale, 'en');
  assert.equal(CODEX_MOD.buildTomorrowPlan(api.state()).locale, 'en');
  assert.equal(cyrillicRe.test(buildDailyShareText(api.state(), 'https://example.com/')), false, 'buildDailyShareText default should be EN');
  assert.equal(cyrillicRe.test(buildReleasePassData(api.state()).header), false, 'buildReleasePassData default should be EN');

  // 5. Baseline parity gate for RU <-> EN keys and placeholder names
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const collectLeaves = (obj, pfx = '', out = new Map()) => {
    if (Array.isArray(obj)) {
      obj.forEach((v, i) => collectLeaves(v, `${pfx}[${i}]`, out));
    } else if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) collectLeaves(v, pfx ? `${pfx}.${k}` : k, out);
    } else {
      out.set(pfx, obj);
    }
    return out;
  };
  const ruLeaves = collectLeaves(ru);
  const enLeaves = collectLeaves(en);
  assert.deepEqual([...ruLeaves.keys()].sort(), [...enLeaves.keys()].sort(), 'RU and EN catalogs must have identical leaf key sets');
  for (const [k, ruVal] of ruLeaves.entries()) {
    const enVal = enLeaves.get(k);
    assert.equal(typeof enVal, typeof ruVal, `Type mismatch at ${k}`);
    if (typeof ruVal === 'string') {
      const ruVars = [...new Set([...ruVal.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
      const enVars = [...new Set([...enVal.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
      assert.deepEqual(enVars, ruVars, `Placeholder name mismatch at ${k}: RU=${JSON.stringify(ruVars)} EN=${JSON.stringify(enVars)}`);
    }
  }
});

test('Text Clarity T01 (Slice 2): menuLangBtn avoids RU/EN duplicate, static index.html is EN-first with 0 Cyrillic FOUC, and tick-100 binds data-i18n-title', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');

  // 1. menuLangBtn must not repeat "RU / EN" next to the language pill
  assert.equal(ru.menuLangBtn, 'Язык');
  assert.equal(en.menuLangBtn, 'Language');
  assert.equal(/RU|EN/i.test(ru.menuLangBtn), false);
  assert.equal(/RU|EN/i.test(en.menuLangBtn), false);

  // 2. index.html static default is EN with zero Cyrillic (no RU FOUC before JS loads en.json)
  assert.ok(/<html\s+lang="en"(?=\s|>)/.test(html), 'index.html must declare <html lang="en">');
  assert.equal(/[А-Яа-яЁё]/.test(html), false, 'index.html must contain 0 Cyrillic characters to prevent RU FOUC on EN load');

  // 3. tick-100 binds data-i18n-title="tickSmartTitle" with a clean EN static fallback title
  const tick100Match = html.match(/<span[^>]*class="[^"]*\btick-100\b[^"]*"[^>]*>/);
  assert.ok(tick100Match, 'index.html must contain .tick-100 element');
  assert.ok(tick100Match[0].includes('data-i18n-title="tickSmartTitle"'), `.tick-100 must bind data-i18n-title="tickSmartTitle": ${tick100Match[0]}`);
  assert.ok(tick100Match[0].includes('100k') && !tick100Match[0].includes('{k}'), `.tick-100 static title must be resolved (100k): ${tick100Match[0]}`);

  // 4. Default language switcher button targets 'zh' (cycling en -> zh -> ru -> en)
  assert.ok(/id="locale-btn"[^>]*data-ga-locale-switch="zh"/.test(html), '#locale-btn static default should switch to zh');
});

test('Text Clarity T05 (Slice 1): Stages 6, 8, and 9 accurately reflect required steps, Stage 6 mudDebt open-work /compact check, and unplanned survey notice', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const { api } = loadKernel();

  // 1. Stage 6 Turn 0 (< 75k): mudDebt counts as open work so /compact does NOT falsely print notice_compact_night
  jumpV2Stage(api, 11, 5); // Stage 6 (act2_thursday_debt, mudDebt: true, needsGrill: false)
  const stS6Early = api.state();
  stS6Early.stack = [{ id: 's6-light', kind: 'task', label: 'Debt', tokensK: 60, noise: false, jargon: false, ephemeral: true }];
  stS6Early.contextK = 60;
  api.restore(stS6Early);
  assert.equal(GAME_RULES.hasOpenWork(api.state()), true, 'Stage 6 with active mudDebt must report hasOpenWork === true before archPlanned');
  api.step('compact');
  const afterCompactS6 = api.state();
  const compactRu = getViewModel(afterCompactS6, 'ru').feedback.consequence;
  const compactEn = getViewModel(afterCompactS6, 'en').feedback.consequence;
  assert.notEqual(compactRu, ru.notice_compact_night, `Stage 6 Turn-0 /compact must not print notice_compact_night: ${compactRu}`);
  assert.notEqual(compactEn, en.notice_compact_night, `Stage 6 Turn-0 /compact must not print notice_compact_night: ${compactEn}`);
  assert.ok(compactRu.includes('75k') && compactEn.includes('75k'), `Stage 6 Turn-0 /compact should explain threshold: ${compactRu} | ${compactEn}`);

  // 2. Stage 6 (roguelite_v1 generic mudDebt): /improve-codebase-architecture -> /implement (without /grill-with-docs) emits dedicated notice_close_debt_unplanned
  jumpRogueliteStage(api, 11, 5, { runDay: 3 });
  const stS6Arch = api.state();
  stS6Arch.mission.externalUnknown = false;
  stS6Arch.mission.researched = true;
  stS6Arch.stack = [{ id: 's6-clean', kind: 'task', label: 'Debt', tokensK: 40, noise: false, jargon: false, ephemeral: true }];
  stS6Arch.contextK = 40;
  api.restore(stS6Arch);
  api.step('arch');
  const archRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const archEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.ok(archRu.includes('/grill-with-docs') && archRu.includes('/implement'), `RU notice_arch_surveyed must name full chain: ${archRu}`);
  assert.ok(archEn.includes('/grill-with-docs') && archEn.includes('/implement'), `EN notice_arch_surveyed must name full chain: ${archEn}`);
  assert.ok(archRu.length <= 120 && archEn.length <= 120, `notice_arch_surveyed out of budget: RU=${archRu.length}, EN=${archEn.length}`);

  api.step('implement');
  const afterUnplanned = api.state();
  assert.equal(afterUnplanned.shelf.archDebtCleared, false, 'Survey without /grill-with-docs must NOT clear debt');
  const unpRu = getViewModel(afterUnplanned, 'ru').feedback.consequence;
  const unpEn = getViewModel(afterUnplanned, 'en').feedback.consequence;
  assert.ok(typeof ru.notice_close_debt_unplanned === 'string' && typeof en.notice_close_debt_unplanned === 'string', 'notice_close_debt_unplanned key must exist in RU and EN');
  assert.equal(unpRu, ru.notice_close_debt_unplanned, `Expected RU notice_close_debt_unplanned, got: ${unpRu}`);
  assert.equal(unpEn, en.notice_close_debt_unplanned, `Expected EN notice_close_debt_unplanned, got: ${unpEn}`);
  assert.ok(unpRu.includes('/grill-with-docs') && unpEn.includes('/grill-with-docs'), `Unplanned debt notice must explain missing /grill-with-docs: ${unpRu} | ${unpEn}`);
  assert.ok(unpRu.length <= 120 && unpEn.length <= 120, `notice_close_debt_unplanned out of budget: RU=${unpRu.length}, EN=${unpEn.length}`);

  // Direct skip (without survey) still emits notice_close_debt_skipped
  jumpRogueliteStage(api, 11, 5, { runDay: 3 });
  const stS6Skip = api.state();
  stS6Skip.mission.externalUnknown = false;
  stS6Skip.mission.researched = true;
  stS6Skip.stack = [{ id: 's6-clean2', kind: 'task', label: 'Debt', tokensK: 40, noise: false, jargon: false, ephemeral: true }];
  stS6Skip.contextK = 40;
  api.restore(stS6Skip);
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) {
    api.step('review_fix');
  } else {
    assert.equal(getViewModel(api.state(), 'ru').feedback.consequence, ru.notice_close_debt_skipped);
    assert.equal(getViewModel(api.state(), 'en').feedback.consequence, en.notice_close_debt_skipped);
  }

  // Dilemma debt-vs-speed names the exact chain
  for (const [loc, pack] of [['ru', ru], ['en', en]]) {
    const sum = pack['dilemma_debt-vs-speed_summary'];
    assert.ok(
      sum.includes('/improve-codebase-architecture') && sum.includes('/grill-with-docs') && sum.includes('/implement'),
      `${loc} dilemma_debt-vs-speed_summary must name exact chain: ${sum}`,
    );
  }

  // 3. Stage 8 missions describe symptoms & locking rules in repo without spoiling slash commands (ADR 0006 strict R14)
  for (const key of ['sc_ana-oauth-wall_mission', 'sc_pay-kyc-wall_mission']) {
    assert.equal(ru[key].includes('/grill-with-docs'), false, `RU ${key} must not spoil /grill-with-docs: ${ru[key]}`);
    assert.equal(en[key].includes('/grill-with-docs'), false, `EN ${key} must not spoil /grill-with-docs: ${en[key]}`);
    assert.ok(/репо/i.test(ru[key]) && ru[key].length <= 110, `RU ${key} must mention locking rules in repo and <=110 (${ru[key].length}): ${ru[key]}`);
    assert.ok(/repo/i.test(en[key]) && en[key].length <= 110, `EN ${key} must mention locking rules in repo and <=110 (${en[key].length}): ${en[key]}`);
  }
  assert.ok(ru.notice_questionnaire_done.includes('/grill-with-docs') && ru.notice_questionnaire_done.length <= 120, `RU notice_questionnaire_done: ${ru.notice_questionnaire_done}`);
  assert.ok(en.notice_questionnaire_done.includes('/grill-with-docs') && en.notice_questionnaire_done.length <= 120, `EN notice_questionnaire_done: ${en.notice_questionnaire_done}`);

  // 4. Stage 9 missions explicitly mention Day Shift plan before Night Shift
  for (const key of ['sc_pay-nightshift-pack_mission', 'sc_cart-nightshift-pack_mission']) {
    assert.ok(/дневн/i.test(ru[key]) && /ночн/i.test(ru[key]) && ru[key].length <= 110, `RU ${key} must mention Day Shift plan before Night Shift (${ru[key].length}): ${ru[key]}`);
    assert.ok(/day shift/i.test(en[key]) && /night shift/i.test(en[key]) && en[key].length <= 110, `EN ${key} must mention Day Shift plan before Night Shift (${en[key].length}): ${en[key]}`);
  }
});

test('Text Clarity T05 (Slice 2): Dilemmas, Lena Stretch Goals, Denis @ts-ignore, resource errors, and defeat causes match actual mechanics and never advise locked skills', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const { api } = loadKernel();

  // 1. Dilemmas copy accuracy
  assert.equal(/жёлт/i.test(ru['dilemma_risk-vs-clear_title']), false, `RU dilemma_risk-vs-clear_title must not use Avoid term: ${ru['dilemma_risk-vs-clear_title']}`);
  assert.ok(
    ru['dilemma_risk-vs-clear_summary'].includes('Subagent') && /дневн/i.test(ru['dilemma_risk-vs-clear_summary']) && /ночн/i.test(ru['dilemma_risk-vs-clear_summary']),
    `RU dilemma_risk-vs-clear_summary must mention Subagent + Day /compact + Night /clear: ${ru['dilemma_risk-vs-clear_summary']}`,
  );
  assert.ok(
    en['dilemma_risk-vs-clear_summary'].includes('Subagent') && /day shift/i.test(en['dilemma_risk-vs-clear_summary']) && /night shift/i.test(en['dilemma_risk-vs-clear_summary']),
    `EN dilemma_risk-vs-clear_summary must mention Subagent + Day /compact + Night /clear: ${en['dilemma_risk-vs-clear_summary']}`,
  );
  assert.ok(ru['dilemma_serial-vs-parallel_summary'].includes('GLOSSARY.md') && en['dilemma_serial-vs-parallel_summary'].includes('GLOSSARY.md'));

  // 2. All 4 Lena Stretch Goals honestly explain expanding /retro choice to 3 guardrails (when at 2)
  for (const cid of ['no_compact', 'spare_4h', 'clean_smart', 'zero_mistakes']) {
    const key = `caprice_${cid}_desc`;
    assert.ok(ru[key].includes('/retro') && /до 3\u00A0защит.*если было 2/i.test(ru[key]),
      `RU ${key} must honestly state expanding /retro choice to 3 guardrails (when at 2): ${ru[key]}`);
    assert.ok(en[key].includes('/retro') && /to 3 guardrails.*when at 2/i.test(en[key]),
      `EN ${key} must honestly state expanding /retro choice to 3 guardrails (when at 2): ${en[key]}`);
    assert.equal(ru[key].includes('+1'), false, `RU ${key} must not claim +1 for Lena who already starts at 3: ${ru[key]}`);
    assert.equal(en[key].includes('+1'), false, `EN ${key} must not claim +1 for Lena who already starts at 3: ${en[key]}`);
  }

  // 3. Denis // @ts-ignore: honest scope (bug/noise, NOT review), full-run horizon, no duplicate speaker prefix in barks
  assert.equal(/ревью/i.test(ru.denisHack_hack_ts_ignore_title), false, `RU @ts-ignore title must not falsely promise silencing review: ${ru.denisHack_hack_ts_ignore_title}`);
  assert.equal(/review/i.test(en.denisHack_hack_ts_ignore_title), false, `EN @ts-ignore title must not falsely promise silencing review: ${en.denisHack_hack_ts_ignore_title}`);
  assert.ok(/шум/i.test(ru.denisHack_hack_ts_ignore_title) && /noise/i.test(en.denisHack_hack_ts_ignore_title));
  assert.ok(ru.denisHack_hack_ts_ignore_bombDesc.includes('весь забег') && !ru.denisHack_hack_ts_ignore_bombDesc.includes('до конца недели'));
  assert.ok(/entire run/i.test(en.denisHack_hack_ts_ignore_bombDesc) && !/all week/i.test(en.denisHack_hack_ts_ignore_bombDesc));
  assert.ok(ru.notice_hack_ts_ignore.includes('весь забег') && /entire run/i.test(en.notice_hack_ts_ignore));
  for (const hid of ['hack_ts_ignore', 'hack_copypaste', 'hack_make_pretty']) {
    const bk = `denisHack_${hid}_bark`;
    assert.equal(/^Денис:/i.test(ru[bk]), false, `RU ${bk} must not duplicate speaker prefix: ${ru[bk]}`);
    assert.equal(/^Denis:/i.test(en[bk]), false, `EN ${bk} must not duplicate speaker prefix: ${en[bk]}`);
    assert.ok(ru[bk].length <= 45 && en[bk].length <= 45, `${bk} exceeds 45 chars`);
  }

  // 4. Resource errors accurately state Repo Health penalties & don't advise locked skills
  assert.ok(ru.notice_clear_unneeded.includes('−5%') && en.notice_clear_unneeded.includes('−5%'));
  assert.equal(/умной зоне/i.test(ru.notice_clear_lost_continue), false, `RU notice_clear_lost_continue must not falsely assume Smart Zone: ${ru.notice_clear_lost_continue}`);
  assert.equal(/smart zone/i.test(en.notice_clear_lost_continue), false, `EN notice_clear_lost_continue must not falsely assume Smart Zone: ${en.notice_clear_lost_continue}`);
  assert.ok(/здоровь/i.test(ru.notice_clear_lost_continue) && /repo health/i.test(en.notice_clear_lost_continue));
  assert.ok(ru.notice_research_unneeded.includes('−6%') && en.notice_research_unneeded.includes('−6%'));
  assert.ok(ru.notice_wait_what_unneeded.includes('−6%') && en.notice_wait_what_unneeded.includes('−6%'));
  assert.equal(ru.notice_setup_done.includes('/triage'), false, `Stage 1 notice_setup_done must not advise locked /triage: ${ru.notice_setup_done}`);
  assert.equal(en.notice_setup_done.includes('/triage'), false, `Stage 1 notice_setup_done must not advise locked /triage: ${en.notice_setup_done}`);

  // Tactical Tornado on Stage 2 (before /compact unlocks at Stage 4) must NOT advise locked /compact
  jumpV2Stage(api, 11, 1); // Stage 2
  const stEarlyTornado = api.state();
  stEarlyTornado.stack = [{ id: 'force-risk', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 138, noise: true, ephemeral: true }];
  stEarlyTornado.contextK = 138;
  api.restore(stEarlyTornado);
  const earlyMove = api.legalActions().find((a) => ['triage', 'grill', 'setup'].includes(a.id))?.id || 'grill';
  api.step(earlyMove);
  assert.equal(api.state().lastNotice, 'tacticalTornado', 'Stage 2 move past 145k must trigger tacticalTornado');
  const tEarlyRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const tEarlyEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.equal(tEarlyRu.includes('/compact'), false, `Stage 2 tornado notice must not advise locked /compact: ${tEarlyRu}`);
  assert.equal(tEarlyEn.includes('/compact'), false, `Stage 2 tornado notice must not advise locked /compact: ${tEarlyEn}`);
  assert.ok(tEarlyRu.includes('/clear') && tEarlyEn.includes('/clear'), `Stage 2 tornado should advise /clear: ${tEarlyRu} | ${tEarlyEn}`);

  // Tactical Tornado on Stage 4+ (where /compact IS unlocked) advises /clear or /compact
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4
  const stLateTornado = api.state();
  stLateTornado.stack = [{ id: 'force-risk-4', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 138, noise: true, ephemeral: true }];
  stLateTornado.contextK = 138;
  api.restore(stLateTornado);
  const lateMove = api.legalActions().find((a) => ['grill', 'prototype', 'to-spec'].includes(a.id))?.id || 'grill';
  api.step(lateMove);
  assert.equal(api.state().lastNotice, 'tacticalTornado', 'Stage 4 move past 145k must trigger tacticalTornado');
  const tLateRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const tLateEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.ok(tLateRu.includes('/compact') && tLateEn.includes('/compact'), `Stage 4+ tornado should mention /compact: ${tLateRu} | ${tLateEn}`);

  // 5. Defeat causes name resources & concrete available levers (never non-playable /tdd)
  assert.ok(/часы до релиза/i.test(ru.causeDeadline) && /hours to ship/i.test(en.causeDeadline));
  assert.ok(/здоровье репо/i.test(ru.causeRepoHealth) && !ru.causeRepoHealth.includes('/tdd'));
  assert.ok(/repo health/i.test(en.causeRepoHealth) && !en.causeRepoHealth.includes('/tdd'));
  assert.ok(ru.causeTornado.includes('Тактический торнадо') && ru.causeTornado.includes('/clear'));
  assert.ok(en.causeTornado.includes('Tactical Tornado') && en.causeTornado.includes('/clear'));
});

test('Text Clarity T05 (Slice 3): Retro Chip descriptions match simulation, unified +15% all-chips reward (no stale 10), Risky Chip vs Stage Incident, Persona & complication copy', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const { api } = loadKernel();

  // 1. All 5 Retro Chip descriptions match rules.js simulation
  assert.ok(ru.synergy_spec_fanout_effect.includes('/implement-spec') && ru.synergy_spec_fanout_effect.includes('−8k'), `RU spec_fanout must name /implement-spec and −8k: ${ru.synergy_spec_fanout_effect}`);
  assert.ok(en.synergy_spec_fanout_effect.includes('/implement-spec') && en.synergy_spec_fanout_effect.includes('−8k'), `EN spec_fanout must name /implement-spec and −8k: ${en.synergy_spec_fanout_effect}`);

  assert.ok(
    ru.synergy_yolo_deploy_effect.includes('−6k') && ru.synergy_yolo_deploy_effect.includes('×1.5') && ru.synergy_yolo_deploy_effect.includes('−10%'),
    `RU yolo_deploy must clarify −6k in Risk Zone, −10% Risk Zone build, and ×1.5 error/Tornado damage: ${ru.synergy_yolo_deploy_effect}`,
  );
  assert.ok(
    en.synergy_yolo_deploy_effect.includes('−6k') && en.synergy_yolo_deploy_effect.includes('×1.5') && en.synergy_yolo_deploy_effect.includes('−10%'),
    `EN yolo_deploy must clarify −6k in Risk Zone, −10% Risk Zone build, and ×1.5 error/Tornado damage: ${en.synergy_yolo_deploy_effect}`,
  );

  assert.ok(ru.synergy_deep_modules_effect.includes('/improve-codebase-architecture') && ru.synergy_deep_modules_effect.includes('+4%'));
  assert.ok(en.synergy_deep_modules_effect.includes('/improve-codebase-architecture') && en.synergy_deep_modules_effect.includes('+4%'));

  assert.ok(ru.synergy_smart_compact_effect.includes('34%') && ru.synergy_smart_compact_effect.includes('+6%'));
  assert.ok(en.synergy_smart_compact_effect.includes('34%') && en.synergy_smart_compact_effect.includes('+6%'));

  assert.ok(ru.synergy_iron_lint_effect.includes('/wayfinder') && ru.synergy_iron_lint_effect.includes('0%'));
  assert.ok(en.synergy_iron_lint_effect.includes('/wayfinder') && en.synergy_iron_lint_effect.includes('0%'));

  // 2. Stale "10" and removed "+15% HP / +50 pts" all-chips promise absent from Overtime copy
  assert.equal(/\b10\b/.test(ru.notice_overtime_all_chips), false, `RU notice_overtime_all_chips has stale 10: ${ru.notice_overtime_all_chips}`);
  assert.equal(/\b10\b/.test(en.notice_overtime_all_chips), false, `EN notice_overtime_all_chips has stale 10: ${en.notice_overtime_all_chips}`);
  assert.equal(ru.notice_overtime_all_chips.includes('+15%'), false);
  assert.equal(en.notice_overtime_all_chips.includes('+15%'), false);
  assert.equal(ru.runNode_allChipsReward.includes('+15%'), false);
  assert.equal(en.runNode_allChipsReward.includes('+15%'), false);

  // Behavioral check (F4): Collect all 15 distinct Retro Chips via normal slot-capped /retro installations (<= 4 equipped at all times),
  // verify enter_overtime map surfaces allChipsOwned reward label AND Overtime day > 5 pays out +15% Repo Health & +50 pts!
  startRun(api, 21);
  // Install 15 distinct chips sequentially through genuine retro-a moves (slot replacement after 4th chip)
  for (let i = 0; i < RETRO_UPGRADES.length; i += 1) {
    const stInstall = api.state();
    stInstall.run.phase = 'stage';
    stInstall.run.day = 4;
    stInstall.mission.retroWindow = true;
    stInstall.mission.retroCleared = false;
    stInstall.mission.retroChoices = [];
    api.restore(stInstall);
    const legalRetro = api.legalActions().map((a) => a.id);
    assert.ok(legalRetro.includes('retro-a'), `F4: chip #${i + 1} of ${RETRO_UPGRADES.length} must still offer retro-a`);
    const stepPayload = stInstall.shelf.retroChips.length >= 4 ? { id: 'retro-a', replaceSlot: i % 4 } : 'retro-a';
    assert.equal(api.step(stepPayload), true, `F4: installing chip #${i + 1} must succeed`);
    const afterInstall = api.state();
    assert.ok(afterInstall.shelf.retroChips.length <= 4, `F4: equipped chips must never exceed 4 slots (got ${afterInstall.shelf.retroChips.length})`);
    assert.equal(afterInstall.shelf.collectedRetroChips.length, i + 1, `F4: collectedRetroChips should track ${i + 1} distinct chips`);
  }

  // Enter Overtime from overtime_choice: map nodes must show allChipsOwned (+15% Repo Health + 50 pts)
  const stBeforeOt = api.state();
  stBeforeOt.run.phase = 'overtime_choice';
  stBeforeOt.run.day = 5;
  stBeforeOt.run.overtimeDay = 0;
  stBeforeOt.run.bossDefeated = true;
  api.restore(stBeforeOt);
  api.step('enter_overtime');
  const vmOtMapEn = getViewModel(api.state(), 'en');
  const vmOtMapRu = getViewModel(api.state(), 'ru');
  assert.ok(vmOtMapEn.run.currentChoices.length >= 2, 'F4: enter_overtime must produce fork nodes');
  assert.ok(api.state().run.currentChoices.every((ch) => ch.allChipsOwned === true), 'F4: enter_overtime fork nodes must have allChipsOwned=true once all 15 distinct chips were collected');
  const chipNodesEn = vmOtMapEn.run.currentChoices.filter((ch) => {
    const def = RUN_NODE_TYPES[ch.type];
    return def && (def.grantsChip || def.rareRetro);
  });
  const chipNodesRu = vmOtMapRu.run.currentChoices.filter((ch) => {
    const def = RUN_NODE_TYPES[ch.type];
    return def && (def.grantsChip || def.rareRetro);
  });
  assert.ok(chipNodesEn.length >= 1, 'F4: seed 21 Overtime fork should include a chip-reward node');
  for (const ch of chipNodesEn) {
    assert.equal(ch.rewardLabel, en.runNode_allChipsReward, `F4: EN Overtime chip node must show all-chips reward: ${ch.rewardLabel}`);
  }
  for (const ch of chipNodesRu) {
    assert.equal(ch.rewardLabel, ru.runNode_allChipsReward, `F4: RU Overtime chip node must show all-chips reward: ${ch.rewardLabel}`);
  }

  // Now clear Overtime Day 6 with <= 4 equipped chips and all 15 collected -> automatic +15% HP and +50 pts payout!
  api.step('choose_node_0');
  const stOt = api.state();
  assert.equal(stOt.shelf.retroChips.length, 4, 'F4: player enters Overtime stage with normal 4 equipped chips');
  assert.equal(stOt.shelf.collectedRetroChips.length, RETRO_UPGRADES.length, 'F4: all 15 distinct chips remain recorded');
  stOt.shelf.glossary = true;
  stOt.mission.tutorial = false;
  stOt.mission.multiTicket = false;
  stOt.mission.bugOnly = false;
  stOt.mission.offRepo = false;
  stOt.mission.jargonFog = false;
  stOt.mission.jargonCleared = true;
  stOt.mission.backlogChaos = false;
  stOt.mission.triaged = true;
  stOt.mission.bugActive = false;
  stOt.mission.bugFixed = true;
  stOt.mission.externalUnknown = false;
  stOt.mission.researched = true;
  stOt.mission.stakeholderBlocked = false;
  stOt.mission.questionnaireDone = true;
  stOt.mission.epicScale = false;
  stOt.mission.wayfound = true;
  stOt.mission.uiFog = false;
  stOt.mission.prototypeReturned = true;
  stOt.mission.humanWall = false;
  stOt.mission.wizardDone = true;
  stOt.mission.mudDebt = false;
  stOt.mission.grilled = true;
  stOt.mission.grillSource = 'shelf';
  stOt.mission.publishPr = false;
  stOt.mission.reviewBouncedOnce = true;
  stOt.stack = [];
  stOt.contextK = 20;
  stOt.repoHealth = 60;
  stOt.hoursLeft = 8;
  const scoreBeforeOt = stOt.score;
  api.restore(stOt);
  api.step('implement');
  const afterOt = api.state();
  assert.equal(afterOt.lastNotice, 'runOvertimeCleared');
  // ADR 0008: zero passive auto-heal & zero all-chips bonus heal
  assert.equal(afterOt.repoHealth, 60, `Expected 0 passive auto-heal on all-chips Overtime clear (60), got ${afterOt.repoHealth}`);
  assert.ok(afterOt.score >= scoreBeforeOt + 100, `Expected honest stage close score (before=${scoreBeforeOt}, after=${afterOt.score})`);

  // 3. Risky Guardrail vs Stage Incident separation
  assert.equal(ru.synergyCursedBadge, 'Рисковая защита');
  assert.equal(en.synergyCursedBadge, 'Risky Guardrail');
  assert.ok(ru.retroCardCursed.includes('Рисковая защита') && !/проклят/i.test(ru.retroCardCursed));
  assert.ok(en.retroCardCursed.includes('Risky Guardrail') && !/cursed/i.test(en.retroCardCursed));
  for (const k of ['ot_mod_budget', 'ot_mod_max_events', 'midEvent_oauth_wall_title', 'midEvent_oauth_wall_bark', 'midEvent_jargon_burst_title', 'midEvent_debt_spike_title']) {
    assert.equal(/проклят/i.test(ru[k]), false, `RU ${k} must use ЧП instead of Проклятие: ${ru[k]}`);
    assert.equal(/curse/i.test(en[k]), false, `EN ${k} must use Stage Incident instead of curse: ${en[k]}`);
  }

  // 4. Persona copy & tight-deadline complication copy
  assert.equal(ru.persona_matt_bonus.includes('ADR 1'), false, `RU persona_matt_bonus must explain ADR instead of "ADR 1": ${ru.persona_matt_bonus}`);
  assert.equal(en.persona_matt_bonus.includes('ADR 1'), false, `EN persona_matt_bonus must explain ADR instead of "ADR 1": ${en.persona_matt_bonus}`);
  assert.ok(/5\s+слотов защит \/retro/.test(ru.persona_lena_bonus), `RU persona_lena_bonus must specify 5 /retro guardrail slots: ${ru.persona_lena_bonus}`);
  assert.ok(en.persona_lena_bonus.includes('5 /retro guardrail slots'), `EN persona_lena_bonus must specify 5 /retro guardrail slots: ${en.persona_lena_bonus}`);
  assert.ok(ru.personaBonusLabel && en.personaBonusLabel && ru.personaTradeoffLabel && en.personaTradeoffLabel);
  assert.ok(/−2\s+ч/.test(ru['comp_tight-deadline_label']) && en['comp_tight-deadline_label'].includes('−2h'));
  assert.equal(en['comp_manual-env-wall_label'].includes('Manual CI Wall'), false);
});

test('Text Clarity T02 (Slice 1): strip_act1_open panels 3–4 connect the coffee joke to the checkout question, introduce grilling, Repo Shelf, and Day/Night shifts without wizards/slop (<= 90 chars)', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');
  const ruPanels = ru.strips.strip_act1_open.panels;
  const enPanels = en.strips.strip_act1_open.panels;
  assert.equal(ruPanels.length, 4);
  assert.equal(enPanels.length, 4);

  const ruP3 = ruPanels[2].bubbles[0].text;
  const ruP4 = ruPanels[3].bubbles[0].text;
  const enP3 = enPanels[2].bubbles[0].text;
  const enP4 = enPanels[3].bubbles[0].text;

  // Budget <= 90 chars on every bubble in strip_act1_open (RU & EN)
  for (const [loc, panels] of [['ru', ruPanels], ['en', enPanels]]) {
    for (const p of panels) {
      for (const b of p.bubbles) {
        assert.ok(b.text.length <= 90, `${loc} strip_act1_open panel ${p.num} bubble > 90 chars (${b.text.length}): ${b.text}`);
      }
    }
  }

  // Panel 3: The coffee joke sets up a specific question the player can resolve with the visible card.
  assert.match(ruPanels[1].bubbles[1].text, /кофе.*оплат/i);
  assert.match(ruP3, /Лене прожарку/i, `RU P3 must introduce Lena's grilling: ${ruP3}`);
  assert.match(ruP3, /Уточнить правила.*второй клик/i, `RU P3 must name the card and question: ${ruP3}`);
  assert.match(enPanels[1].bubbles[1].text, /coffee.*checkout/i);
  assert.match(enP3, /grill/i, `EN P3 must introduce grill: ${enP3}`);
  assert.match(enP3, /Clarify rules.*second click/i, `EN P3 must name the card and question: ${enP3}`);

  // Panel 4: Repo Files + Day/Night Shift
  assert.match(ruP4, /Файлы\s+репо/i, `RU P4 must introduce Repo Files: ${ruP4}`);
  assert.match(ruP4, /Дневн\S*\s+смен/i, `RU P4 must introduce Day Shift: ${ruP4}`);
  assert.match(ruP4, /Ночн\S*\s+смен/i, `RU P4 must introduce Night Shift: ${ruP4}`);
  assert.match(enP4, /Repo Files/i, `EN P4 must introduce Repo Files: ${enP4}`);
  assert.match(enP4, /Day Shift/i, `EN P4 must introduce Day Shift: ${enP4}`);
  assert.match(enP4, /Night Shift/i, `EN P4 must introduce Night Shift: ${enP4}`);

  // No wizards / slop / Tornado insider jargon in opening strip
  const ruCombined = `${ruP3} ${ruP4}`;
  const enCombined = `${enP3} ${enP4}`;
  assert.equal(/волшебник|слоп|торнадо/i.test(ruCombined), false, `RU strip_act1_open P3–P4 must not contain wizards/slop/tornado: ${ruCombined}`);
  assert.equal(/wizard|slop|tornado/i.test(enCombined), false, `EN strip_act1_open P3–P4 must not contain wizards/slop/tornado: ${enCombined}`);
});

test('Text Clarity T02 (Slice 2): HUD, Tour, Rules, and static index.html explicitly name Stack (Стек) and tokens (токены)', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');
  const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');

  // Panel title & subtitle
  assert.match(ru.stackTitle, /Стек/i, `RU stackTitle must name Стек: ${ru.stackTitle}`);
  assert.match(en.stackTitle, /Stack/i, `EN stackTitle must name Stack: ${en.stackTitle}`);
  assert.match(ru.stackSubtitle, /токен/i, `RU stackSubtitle must name tokens: ${ru.stackSubtitle}`);
  assert.match(en.stackSubtitle, /token/i, `EN stackSubtitle must name tokens: ${en.stackSubtitle}`);

  // Threshold tooltips & empty stack
  assert.match(ru.tickSmartTitle, /токен/i, `RU tickSmartTitle must name tokens: ${ru.tickSmartTitle}`);
  assert.match(en.tickSmartTitle, /token/i, `EN tickSmartTitle must name tokens: ${en.tickSmartTitle}`);
  assert.match(ru.tickDumbTitle, /токен/i, `RU tickDumbTitle must name tokens: ${ru.tickDumbTitle}`);
  assert.match(en.tickDumbTitle, /token/i, `EN tickDumbTitle must name tokens: ${en.tickDumbTitle}`);
  assert.match(ru.stackEmpty, /токен/i, `RU stackEmpty must name tokens: ${ru.stackEmpty}`);
  assert.match(en.stackEmpty, /token/i, `EN stackEmpty must name tokens: ${en.stackEmpty}`);

  // Hand intro & opening stage consequence
  assert.match(ru.handSkillIntro, /токен/i, `RU handSkillIntro must explain +Nk tokens: ${ru.handSkillIntro}`);
  assert.match(ru.handSkillIntro, /Стек/i, `RU handSkillIntro must name Стек: ${ru.handSkillIntro}`);
  assert.match(en.handSkillIntro, /token/i, `EN handSkillIntro must explain +Nk tokens: ${en.handSkillIntro}`);
  assert.match(en.handSkillIntro, /Stack/i, `EN handSkillIntro must name Stack: ${en.handSkillIntro}`);
  assert.match(ru.stageStartConsequence, /токен/i, `RU stageStartConsequence must name tokens: ${ru.stageStartConsequence}`);
  assert.match(en.stageStartConsequence, /token/i, `EN stageStartConsequence must name tokens: ${en.stageStartConsequence}`);

  // Rules (#guide)
  assert.match(ru.guideRulesS1Li1, /Стек/i, `RU guideRulesS1Li1 must name Стек: ${ru.guideRulesS1Li1}`);
  assert.match(ru.guideRulesS1Li1, /токен/i, `RU guideRulesS1Li1 must name tokens: ${ru.guideRulesS1Li1}`);
  assert.match(en.guideRulesS1Li1, /Stack/i, `EN guideRulesS1Li1 must name Stack: ${en.guideRulesS1Li1}`);
  assert.match(en.guideRulesS1Li1, /token/i, `EN guideRulesS1Li1 must name tokens: ${en.guideRulesS1Li1}`);
  for (const key of ['guideRulesS2Li1', 'guideRulesS2Li2', 'guideRulesS2Li3']) {
    assert.match(ru[key], /токен/i, `RU ${key} must name tokens: ${ru[key]}`);
    assert.match(en[key], /token/i, `EN ${key} must name tokens: ${en[key]}`);
  }

  // Tour steps (tourStepsV2)
  const ruTour = ru.tourStepsV2.map((s) => `${s.title} ${s.text}`).join(' ');
  const enTour = en.tourStepsV2.map((s) => `${s.title} ${s.text}`).join(' ');
  assert.match(ruTour, /Стек/i, `RU tourStepsV2 must name Стек: ${ruTour}`);
  assert.match(ruTour, /токен/i, `RU tourStepsV2 must name tokens: ${ruTour}`);
  assert.match(enTour, /Stack/i, `EN tourStepsV2 must name Stack: ${enTour}`);
  assert.match(enTour, /token/i, `EN tourStepsV2 must name tokens: ${enTour}`);

  // Static EN HTML defaults in index.html stay in sync (no FOUC drift)
  assert.ok(html.includes('data-i18n="stackTitle">Bot\'s Context Stack</h2>'), 'index.html stackTitle default must include Stack');
  assert.ok(/data-i18n="stackSubtitle"[^>]*>[^<]*tokens/i.test(html), 'index.html stackSubtitle default must include tokens');
  assert.ok(/tick-100[^>]*title="[^"]*100k tokens"/i.test(html), 'index.html tick-100 title default must include tokens');
  assert.ok(/tick-145[^>]*title="[^"]*145k tokens"/i.test(html), 'index.html tick-145 title default must include tokens');
});

test('Text Clarity T02 (Slice 3): Stage 1 starter cards remove circular definitions, expose docs/agents on card face, and explain glossary, ADR, seams, and slices', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');

  // /setup-matt-pocock-skills explicitly names docs/agents on card face & Shelf milestone
  assert.match(ru.act_setup_ru, /docs\/agents/i, `RU act_setup_ru must mention docs/agents: ${ru.act_setup_ru}`);
  assert.match(en.act_setup_ru, /docs\/agents/i, `EN act_setup_ru must mention docs/agents: ${en.act_setup_ru}`);
  assert.match(ru.shelfTrack_docs_agents, /docs\/agents/i, `RU shelfTrack_docs_agents should match docs/agents: ${ru.shelfTrack_docs_agents}`);
  assert.match(en.shelfTrack_docs_agents, /docs\/agents/i, `EN shelfTrack_docs_agents should match docs/agents: ${en.shelfTrack_docs_agents}`);

  // /grill-with-docs & /grill-me remove circular grilling + domain-modeling jargon and explain interview, GLOSSARY.md & ADR plainly
  assert.equal(/grilling|domain-modeling/i.test(ru.learn_grill_when), false, `RU learn_grill_when must not use circular jargon: ${ru.learn_grill_when}`);
  assert.equal(/grilling|domain-modeling/i.test(en.learn_grill_when), false, `EN learn_grill_when must not use circular jargon: ${en.learn_grill_when}`);
  assert.equal(/grilling/i.test(ru['learn_grill-me_when']), false, `RU learn_grill-me_when must not use circular jargon: ${ru['learn_grill-me_when']}`);
  assert.equal(/grilling/i.test(en['learn_grill-me_when']), false, `EN learn_grill-me_when must not use circular jargon: ${en['learn_grill-me_when']}`);
  assert.match(ru.learn_grill_when, /интервью|вопрос/i);
  assert.match(ru.learn_grill_when, /словарь.*GLOSSARY\.md/i);
  assert.match(ru.learn_grill_when, /решени.*ADR/i);
  assert.match(en.learn_grill_when, /question|interview/i);
  assert.match(en.learn_grill_when, /glossary.*GLOSSARY\.md/i);
  assert.match(en.learn_grill_when, /decision.*ADR/i);
  assert.equal(/Гриль/i.test(ru.act_grill_ru), false, `RU act_grill_ru must not repeat circular "Гриль": ${ru.act_grill_ru}`);
  assert.equal(/Grill/i.test(en.act_grill_ru), false, `EN act_grill_ru must not repeat circular "Grill": ${en.act_grill_ru}`);

  // /to-spec explains module boundaries (seams) and /to-tickets explains end-to-end tickets (vertical slices)
  assert.match(ru['learn_to-spec_when'], /границ\S*.*стык|стык.*границ/i, `RU learn_to-spec_when must explain seams: ${ru['learn_to-spec_when']}`);
  assert.match(en['learn_to-spec_when'], /seams.*boundar/i, `EN learn_to-spec_when must explain seams: ${en['learn_to-spec_when']}`);
  assert.match(ru['learn_to-tickets_when'], /сквозн\S*.*тикет/i, `RU learn_to-tickets_when must explain vertical slices: ${ru['learn_to-tickets_when']}`);
  assert.match(en['learn_to-tickets_when'], /slices.*TICKETS/i, `EN learn_to-tickets_when must explain slices: ${en['learn_to-tickets_when']}`);
});

test('Text Clarity T02 (Slice 4): JIT cascade cue uses Cascade badges (no Chips collision), cardInfo splits Cascade Step vs Auto-Invoked, and ru.json eliminates авто-скилл', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');

  // 1. Turn-2 JIT cue uses Плашки каскада / Cascade badges with zero Чипы / chips collision
  assert.match(ru.jit_first_auto_skill_cascade_tag, /Плашки каскада/i);
  assert.match(ru.jit_first_auto_skill_cascade, /Плашки каскада/i);
  assert.equal(/чип/i.test(`${ru.jit_first_auto_skill_cascade_tag} ${ru.jit_first_auto_skill_cascade}`), false, 'RU cascade JIT cue must not collide with Retro Chips');
  assert.match(en.jit_first_auto_skill_cascade_tag, /Cascade badges/i);
  assert.match(en.jit_first_auto_skill_cascade, /Cascade badges/i);
  assert.equal(/\bchips?\b/i.test(`${en.jit_first_auto_skill_cascade_tag} ${en.jit_first_auto_skill_cascade}`), false, 'EN cascade JIT cue must not collide with Retro Chips');

  // 2. Separate Cascade Step labels/descriptions vs playable Auto-Invoked hand cards
  assert.equal(ru.cardInfoCascadeLabel, 'Авто-шаг каскада:');
  assert.equal(en.cardInfoCascadeLabel, 'Cascade Step:');
  assert.match(ru.cardInfoCascadeDesc, /отдельной картой/i);
  assert.match(en.cardInfoCascadeDesc, /no separate card/i);

  assert.equal(ru.modelInvokedBadge, 'Агент берёт сам');
  assert.equal(en.modelInvokedBadge, 'Auto-Invoked');
  assert.equal(ru.cardInfoModelLabel, 'Агент берёт сам:');
  assert.equal(en.cardInfoModelLabel, 'Auto-Invoked:');
  assert.match(ru.cardInfoModelDesc, /в игре.*кликом/i);
  assert.match(en.cardInfoModelDesc, /in-game.*click/i);

  // 3. Zero occurrences of deprecated "авто-скилл" anywhere in ru.json
  const ruRaw = readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8');
  assert.equal(/авто-скилл/i.test(ruRaw), false, 'ru.json must contain zero deprecated авто-скилл strings');
});

// =========================================================================
// Text Clarity T03 — Honest Core-Loop Feedback & Trap Removal (TXT-05..07)
// =========================================================================

test('Text Clarity T03 (Slice 1): all 4 Friday boss scenarios explicitly signal all 6 mandatory blockers within <= 110 chars in RU and EN', () => {
  const { api } = loadKernel();
  const allBossIds = [
    'pay-friday-boss',
    'cart-friday-boss',
    'wh-friday-boss',
    'auth-friday-boss-rare',
    'db-friday-boss-rare',
  ];
  const targetBossIds = [
    'cart-friday-boss',
    'wh-friday-boss',
    'auth-friday-boss-rare',
    'db-friday-boss-rare',
  ];

  // Expected visible cues across mission text + starting stack blocks for all 6 mandatory blockers
  const ruChecks = {
    jargonFog: /жаргон|заум/i,
    externalUnknown: /чужой\s+(?:API|OIDC)|внешн[а-яё]*\s+(?:API|расчёт)|новый\s+CDC/i,
    stakeholderBlocked: /ответы\s+(?:коллег|партнёров|ИБ|юристов)/i,
    epicScale: /карт[а-яё]*\s+развил|развилк/i,
    uiFog: /макет|UI/i,
    humanWall: /ключ|секрет|OAuth/i,
  };
  const enChecks = {
    jargonFog: /jargon|buzzword/i,
    externalUnknown: /external\s+(?:shipping\s+)?API|new\s+(?:OIDC|CDC)/i,
    stakeholderBlocked: /(?:team|partner|SecOps|legal)\s+answers/i,
    epicScale: /fork\s+map/i,
    uiFog: /UI\s+mockup|mockup/i,
    humanWall: /keys|secrets|OAuth/i,
  };

  for (const scenarioId of targetBossIds) {
    const exclude = allBossIds.filter((id) => id !== scenarioId);
    jumpV2Stage(api, 42, 9, { campaignRunCount: 1, recentScenarios: exclude, variedEnv: true });
    const st = api.state();
    assert.equal(st.mission.scenarioId, scenarioId, `Stage 10 must load ${scenarioId}`);
    assert.equal(st.mission.jargonFog, true);
    assert.equal(st.mission.externalUnknown, true);
    assert.equal(st.mission.stakeholderBlocked, true);
    assert.equal(st.mission.epicScale, true);
    assert.equal(st.mission.uiFog, true);
    assert.equal(st.mission.humanWall, true);

    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');

    assert.ok(
      vmRu.mission.intro.text.length <= 110,
      `${scenarioId} RU mission exceeds 110 chars (${vmRu.mission.intro.text.length}): ${vmRu.mission.intro.text}`,
    );
    assert.ok(
      vmEn.mission.intro.text.length <= 110,
      `${scenarioId} EN mission exceeds 110 chars (${vmEn.mission.intro.text.length}): ${vmEn.mission.intro.text}`,
    );

    const ruSurface = `${vmRu.mission.intro.text} ${vmRu.stack.map((b) => b.label).join(' ')}`;
    const enSurface = `${vmEn.mission.intro.text} ${vmEn.stack.map((b) => b.label).join(' ')}`;

    for (const [blocker, re] of Object.entries(ruChecks)) {
      assert.match(ruSurface, re, `${scenarioId} RU must clearly signal ${blocker}: ${ruSurface}`);
    }
    for (const [blocker, re] of Object.entries(enChecks)) {
      assert.match(enSurface, re, `${scenarioId} EN must clearly signal ${blocker}: ${enSurface}`);
    }
  }
});

test('Text Clarity T03 (Slice 2): /code-review bounces report honest causes (mudDebt vs missing GLOSSARY, fragile repo / @ts-ignore vs noisy window), localize [Стандарты]/[Спека] in RU, and drop phantom 17:58', () => {
  const { api } = loadKernel();

  function triggerBounce(setupFn, actionId = 'implement') {
    for (let seed = 1; seed <= 60; seed++) {
      jumpRogueliteStage(api, seed, 5); // roguelite_v1 debt stage (non-tutorial)
      const st = api.state();
      setupFn(st, seed);
      api.restore(st);
      api.step(actionId);
      const after = api.state();
      if (after.mission.pendingReviewChoice) return after;
    }
    assert.fail(`Failed to trigger /code-review bounce for ${actionId}`);
  }

  // 2A. [Standards] with GLOSSARY.md present + active mudDebt -> MUST blame tech debt, NOT missing GLOSSARY.md
  const stDebt = triggerBounce((st) => {
    st.shelf.glossary = true;
    st.shelf.retroChips = [];
    st.shelf.denisBombs = [];
    st.mission.mudDebt = true;
    st.mission.archRefactored = false;
    st.mission.multiTicket = false;
    st.mission.grilled = true;
    st.mission.windowCompacted = false;
    st.mission.reviewBouncedOnce = false;
    st.stack = [{ id: 's1', kind: 'task', label: 'Clean', tokensK: 30, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    st.contextK = 30;
  }, 'implement');

  const vmDebtRu = getViewModel(stDebt, 'ru');
  const vmDebtEn = getViewModel(stDebt, 'en');
  assert.equal(vmDebtRu.mission.pendingReviewChoice.vector, 'Standards');
  assert.equal(vmDebtRu.mission.pendingReviewChoice.vectorLabel, 'Стандарты');
  assert.equal(vmDebtEn.mission.pendingReviewChoice.vectorLabel, 'Standards');
  assert.match(vmDebtRu.feedback.stamp, /СТАНДАРТЫ/);
  assert.match(vmDebtRu.mission.pendingReviewChoice.title, /\[Стандарты\]/);
  assert.doesNotMatch(vmDebtRu.mission.pendingReviewChoice.title, /\[Standards\]/);
  assert.match(vmDebtRu.mission.pendingReviewChoice.text, /техдолг|ком грязи/i);
  assert.doesNotMatch(`${vmDebtRu.mission.pendingReviewChoice.text} ${vmDebtRu.feedback.bark.text}`, /без GLOSSARY/i);
  assert.match(vmDebtEn.feedback.stamp, /STANDARDS/);
  assert.match(vmDebtEn.mission.pendingReviewChoice.text, /tech debt|Ball of Mud/i);
  assert.doesNotMatch(`${vmDebtEn.mission.pendingReviewChoice.text} ${vmDebtEn.feedback.bark.text}`, /no GLOSSARY|without GLOSSARY/i);
  assert.doesNotMatch(`${vmDebtRu.mission.pendingReviewChoice.title} ${vmDebtRu.mission.pendingReviewChoice.text} ${vmDebtRu.feedback.bark.text}`, /17:58/);
  assert.doesNotMatch(`${vmDebtEn.mission.pendingReviewChoice.title} ${vmDebtEn.mission.pendingReviewChoice.text} ${vmDebtEn.feedback.bark.text}`, /5:58/);

  // 2B. [Standards] with NO GLOSSARY.md -> honestly cites missing GLOSSARY.md
  const stNoGloss = triggerBounce((st) => {
    st.shelf.glossary = false;
    st.shelf.retroChips = [];
    st.shelf.denisBombs = [];
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
    st.mission.multiTicket = false;
    st.mission.grilled = true;
    st.mission.windowCompacted = false;
    st.mission.reviewBouncedOnce = false;
    st.stack = [{ id: 's2', kind: 'task', label: 'Clean', tokensK: 30, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    st.contextK = 30;
  }, 'implement');

  const vmNoGlossRu = getViewModel(stNoGloss, 'ru');
  const vmNoGlossEn = getViewModel(stNoGloss, 'en');
  assert.match(`${vmNoGlossRu.mission.pendingReviewChoice.text} ${vmNoGlossRu.feedback.bark.text}`, /GLOSSARY/);
  assert.match(`${vmNoGlossEn.mission.pendingReviewChoice.text} ${vmNoGlossEn.feedback.bark.text}`, /GLOSSARY/);
  assert.match(vmNoGlossRu.mission.pendingReviewChoice.text, /\[Стандарты\]/);

  // 2C. [Spec] with clean Smart-Zone window + fragile Repo Health (< 55%) on /implement-spec -> MUST NOT blame noisy/murky window
  const stFragile = triggerBounce((st) => {
    st.shelf.glossary = true;
    st.shelf.retroChips = [];
    st.shelf.denisBombs = [];
    st.repoHealth = 45;
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
    st.mission.multiTicket = true;
    st.mission.grilled = true;
    st.mission.specDone = true;
    st.mission.ticketsDone = true;
    st.mission.windowCompacted = false;
    st.mission.specCompacted = false;
    st.mission.reviewBouncedOnce = false;
    st.stack = [{ id: 's3', kind: 'task', label: 'Clean', tokensK: 20, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    st.contextK = 20;
  }, 'implement-spec');

  const vmFragileRu = getViewModel(stFragile, 'ru');
  const vmFragileEn = getViewModel(stFragile, 'en');
  assert.equal(vmFragileRu.mission.pendingReviewChoice.vector, 'Spec');
  assert.equal(vmFragileRu.mission.pendingReviewChoice.vectorLabel, 'Спека');
  assert.equal(vmFragileEn.mission.pendingReviewChoice.vectorLabel, 'Spec');
  assert.match(vmFragileRu.feedback.stamp, /СПЕКА/);
  assert.match(vmFragileRu.mission.pendingReviewChoice.title, /\[Спека\]/);
  assert.doesNotMatch(vmFragileRu.mission.pendingReviewChoice.title, /\[Spec\]/);
  assert.match(vmFragileRu.mission.pendingReviewChoice.text, /хрупк|55%/i);
  assert.doesNotMatch(`${vmFragileRu.mission.pendingReviewChoice.text} ${vmFragileRu.feedback.bark.text}`, /мутн|шумн/i);
  assert.match(vmFragileEn.mission.pendingReviewChoice.text, /fragile|55%/i);
  assert.doesNotMatch(`${vmFragileEn.mission.pendingReviewChoice.text} ${vmFragileEn.feedback.bark.text}`, /noisy|murky/i);

  // 2D. [Spec] with clean Smart-Zone window + Denis's // @ts-ignore bomb -> blames @ts-ignore, NOT noisy/murky window
  const stTsIgnore = triggerBounce((st) => {
    st.shelf.glossary = true;
    st.shelf.retroChips = [];
    st.shelf.denisBombs = ['hack_ts_ignore'];
    st.repoHealth = 90;
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
    st.mission.multiTicket = false;
    st.mission.grilled = true;
    st.mission.windowCompacted = false;
    st.mission.reviewBouncedOnce = false;
    st.stack = [{ id: 's4', kind: 'task', label: 'Clean', tokensK: 20, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    st.contextK = 20;
  }, 'implement');

  const vmTsRu = getViewModel(stTsIgnore, 'ru');
  const vmTsEn = getViewModel(stTsIgnore, 'en');
  assert.match(`${vmTsRu.mission.pendingReviewChoice.text} ${vmTsRu.feedback.bark.text}`, /@ts-ignore/);
  assert.doesNotMatch(`${vmTsRu.mission.pendingReviewChoice.text} ${vmTsRu.feedback.bark.text}`, /мутн|шумн/i);
  assert.match(`${vmTsEn.mission.pendingReviewChoice.text} ${vmTsEn.feedback.bark.text}`, /@ts-ignore/);
  assert.doesNotMatch(`${vmTsEn.mission.pendingReviewChoice.text} ${vmTsEn.feedback.bark.text}`, /noisy|murky/i);

  // 2E. Fixing the review bounce clears stage without phantom 17:58 / 5:58 PM in bark_close_fixed_review
  api.restore(stTsIgnore);
  api.step('review_fix');
  const vmFixedRu = getViewModel(api.state(), 'ru');
  const vmFixedEn = getViewModel(api.state(), 'en');
  assert.doesNotMatch(vmFixedRu.feedback.bark.text, /17:58/);
  assert.doesNotMatch(vmFixedEn.feedback.bark.text, /5:58/);

  // 2F. Static midEvent_review_defect_* keys also drop 17:58 / 5:58 PM and localize RU tags
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  for (const key of [
    'midEvent_review_defect_standards_title',
    'midEvent_review_defect_standards_text',
    'midEvent_review_defect_standards_bark',
    'midEvent_review_defect_spec_title',
    'midEvent_review_defect_spec_text',
    'midEvent_review_defect_spec_bark',
    'bark_close_fixed_review',
  ]) {
    assert.doesNotMatch(ru[key], /17:58|\[Standards\]|\[Spec\]/, `ru.${key} must not contain 17:58 or English review tags`);
    assert.doesNotMatch(en[key], /5:58/, `en.${key} must not contain 5:58`);
  }
});

test('Text Clarity T03 (Slice 3): off-repo Stage 5 /research uses a non-Shelf stamp and /grill-me skip error talks about external facts instead of API (RU & EN)', () => {
  const { api } = loadKernel();

  // Off-repo roguelite_v1 Stage 5 (index 4) has externalUnknown + jargonFog
  jumpRogueliteStage(api, 11, 4, { campaignRunCount: 0 });
  const initSt = api.state();
  assert.equal(initSt.mission.offRepo, true, 'Curated Stage 5 must be off-repo');
  assert.equal(initSt.mission.externalUnknown, true);

  // Clear jargon first so /grill-me hits the externalUnknown gate directly
  api.step('wait-what');
  assert.equal(api.state().ok, true);

  // 3A. Skipping /research with /grill-me on off-repo must talk about external facts, NOT "external API"
  api.step('grill-me');
  const skipSt = api.state();
  assert.equal(skipSt.ok, false);
  assert.equal(skipSt.lastNotice, 'needResearch');
  const vmSkipRu = getViewModel(skipSt, 'ru');
  const vmSkipEn = getViewModel(skipSt, 'en');
  assert.match(vmSkipRu.feedback.consequence, /внешн[а-яё]*\s+факт/i);
  assert.doesNotMatch(vmSkipRu.feedback.consequence, /API/i);
  assert.match(vmSkipEn.feedback.consequence, /external\s+facts/i);
  assert.doesNotMatch(vmSkipEn.feedback.consequence, /API/i);
  const lastBlockRu = vmSkipRu.stack[vmSkipRu.stack.length - 1];
  const lastBlockEn = vmSkipEn.stack[vmSkipEn.stack.length - 1];
  assert.doesNotMatch(lastBlockRu.label, /API/i);
  assert.doesNotMatch(lastBlockEn.label, /API/i);

  // 3B. Running /research on off-repo Stage 5 must show a dedicated non-Shelf stamp
  api.step('research');
  const resSt = api.state();
  assert.equal(resSt.ok, true);
  assert.equal(resSt.lastNotice, 'researchDone');
  const vmResRu = getViewModel(resSt, 'ru');
  const vmResEn = getViewModel(resSt, 'en');
  assert.doesNotMatch(vmResRu.feedback.stamp, /RESEARCH\.MD|ПОЛКЕ/i);
  assert.doesNotMatch(vmResEn.feedback.stamp, /RESEARCH\.MD|SHELF/i);
  assert.match(vmResRu.feedback.stamp, /ФАКТЫ|СТЕК/i);
  assert.match(vmResEn.feedback.stamp, /FACTS|STACK/i);

  // 3C. In-repo /research (roguelite_v1 Stage 10 Friday boss after /wait-what) keeps RESEARCH.MD in Repo Files stamp
  jumpRogueliteStage(api, 11, 9, { campaignRunCount: 0 });
  api.step('wait-what');
  api.step('research');
  const inRepoRes = api.state();
  assert.equal(inRepoRes.ok, true);
  assert.equal(inRepoRes.mission.offRepo, false);
  assert.match(getViewModel(inRepoRes, 'ru').feedback.stamp, /RESEARCH\.MD В РЕПО/i);
  assert.match(getViewModel(inRepoRes, 'en').feedback.stamp, /RESEARCH\.MD SAVED/i);
});

test('Text Clarity T03 (Slice 4): /to-spec before grilling reports spec-without-grilling, and Day-Shift Tornado Tutorial Shield does not advise premature /clear (RU & EN)', () => {
  const { api } = loadKernel();

  // 4A. /to-spec before grilling (Stage 3, non-tutorial, docsAgents ready)
  jumpV2Stage(api, 11, 2);
  const stBeforeSpec = api.state();
  stBeforeSpec.shelf.docsAgents = true;
  stBeforeSpec.mission.jargonFog = false;
  stBeforeSpec.mission.jargonCleared = true;
  stBeforeSpec.mission.backlogChaos = false;
  stBeforeSpec.mission.triaged = true;
  stBeforeSpec.mission.bugActive = false;
  stBeforeSpec.mission.bugFixed = true;
  stBeforeSpec.mission.externalUnknown = false;
  stBeforeSpec.mission.researched = true;
  stBeforeSpec.mission.stakeholderBlocked = false;
  stBeforeSpec.mission.questionnaireDone = true;
  stBeforeSpec.mission.epicScale = false;
  stBeforeSpec.mission.wayfound = true;
  stBeforeSpec.mission.grilled = false;
  stBeforeSpec.mission.multiTicket = true;
  api.restore(stBeforeSpec);

  api.step('to-spec');
  const afterSpec = api.state();
  assert.equal(afterSpec.ok, false);
  assert.equal(afterSpec.lastNotice, 'misalignment');
  const vmSpecRu = getViewModel(afterSpec, 'ru');
  const vmSpecEn = getViewModel(afterSpec, 'en');
  assert.match(vmSpecRu.feedback.consequence, /спека/i);
  assert.doesNotMatch(vmSpecRu.feedback.consequence, /Код пошёл/i);
  assert.match(vmSpecEn.feedback.consequence, /\bspec\b/i);
  assert.doesNotMatch(vmSpecEn.feedback.consequence, /Coding started/i);

  // 4B. Stage 1 Tutorial Shield rollback on Tactical Tornado during Day Shift (plan NOT closed -> /clear would be penalized!)
  startCampaign(api, 11);
  api.step('setup');
  const stDay = api.state();
  stDay.stack = [{ id: 'big-day', kind: 'task', label: 'Heavy Day', tokensK: 135, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  stDay.contextK = 135;
  api.restore(stDay);

  api.step('grill'); // +24k -> 159k > 145k -> tacticalTornado rolled back by Tutorial Shield
  const afterDayTornado = api.state();
  assert.equal(afterDayTornado.ok, false);
  assert.equal(afterDayTornado.lastNotice, 'tacticalTornado');
  assert.equal(afterDayTornado.rolledBack, true);
  const vmDayRu = getViewModel(afterDayTornado, 'ru');
  const vmDayEn = getViewModel(afterDayTornado, 'en');
  assert.doesNotMatch(vmDayRu.feedback.consequence, /(?:разгрузи|очисти)\s+Стек\s+через\s+\/clear/i);
  assert.match(vmDayRu.feedback.consequence, /ход\s+полегче/i);
  assert.doesNotMatch(vmDayEn.feedback.consequence, /(?:clear\s+the\s+Stack|run\s+\/clear)\s+first/i);
  assert.match(vmDayEn.feedback.consequence, /lighter\s+move/i);

  // 4C. Stage 1 Tutorial Shield rollback on Tactical Tornado during Night Shift (plan ON Shelf -> /clear IS safe!)
  startCampaign(api, 11);
  api.step('setup');
  api.step('grill');
  api.step('to-spec');
  api.step('to-tickets');
  const stNight = api.state();
  assert.equal(stNight.mission.specDone, true);
  assert.equal(stNight.mission.ticketsDone, true);
  stNight.stack = [{ id: 'big-night', kind: 'task', label: 'Heavy Night', tokensK: 135, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  stNight.contextK = 135;
  api.restore(stNight);

  api.step('implement'); // > 145k -> tacticalTornado rolled back by Tutorial Shield
  const afterNightTornado = api.state();
  assert.equal(afterNightTornado.ok, false);
  assert.equal(afterNightTornado.lastNotice, 'tacticalTornado');
  assert.equal(afterNightTornado.rolledBack, true);
  const vmNightRu = getViewModel(afterNightTornado, 'ru');
  const vmNightEn = getViewModel(afterNightTornado, 'en');
  assert.match(vmNightRu.feedback.consequence, /\/clear/);
  assert.match(vmNightRu.feedback.consequence, /Файлах репо/i);
  assert.match(vmNightEn.feedback.consequence, /\/clear/);
  assert.match(vmNightEn.feedback.consequence, /Repo Files/i);
});

test('Text Clarity T03 (Slice 5): Lena uiFog bark advises /handoff → /prototype, /handoff explains clean session <= 42k & return, and $TMPDIR is absent outside Codex (RU & EN)', () => {
  const { api } = loadKernel();

  // Stage 4 (index 3) in roguelite_v1 has generic uiFog = true (42k handoff cap)
  jumpRogueliteStage(api, 11, 3, { campaignRunCount: 0 });
  const baseSt = api.state();
  assert.equal(baseSt.mission.uiFog, true, 'Stage 4 must have uiFog');

  // 5A. Trying /to-spec before prototyping while grilled -> Lena bark must advise /handoff → /prototype
  const stForSpec = api.state();
  stForSpec.shelf.docsAgents = true;
  stForSpec.mission.jargonFog = false;
  stForSpec.mission.jargonCleared = true;
  stForSpec.mission.grilled = true;
  stForSpec.mission.prototyped = false;
  stForSpec.mission.handoffReady = false;
  stForSpec.mission.multiTicket = true;
  stForSpec.stack = [{ id: 's-ui', kind: 'task', label: 'Work', tokensK: 68, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  stForSpec.contextK = 68;
  api.restore(stForSpec);

  api.step('to-spec');
  const afterBlocked = api.state();
  assert.equal(afterBlocked.ok, false);
  assert.equal(afterBlocked.lastNotice, 'uiFogBlocked');
  const vmBlockedRu = getViewModel(afterBlocked, 'ru');
  const vmBlockedEn = getViewModel(afterBlocked, 'en');
  assert.match(vmBlockedRu.feedback.bark.text, /\/handoff\s*→\s*\/prototype/);
  assert.match(vmBlockedEn.feedback.bark.text, /\/handoff\s*→\s*\/prototype/);

  // 5B. Clicking /prototype before /handoff -> no bare $TMPDIR in bark/consequence/stamp
  api.restore(stForSpec);
  api.step('prototype');
  const afterNoHandoff = api.state();
  assert.equal(afterNoHandoff.ok, false);
  assert.equal(afterNoHandoff.lastNotice, 'needHandoffFirst');
  for (const loc of ['ru', 'en']) {
    const vm = getViewModel(afterNoHandoff, loc);
    assert.doesNotMatch(`${vm.feedback.stamp} ${vm.feedback.consequence} ${vm.feedback.bark.text}`, /\$TMPDIR/);
  }

  // 5C. requestHint for /handoff mentions <= 42k (roguelite_v1) clean session & returning findings without $TMPDIR
  api.restore(stForSpec);
  const hintRu = requestHint(api.state(), 'ru');
  const hintEn = requestHint(api.state(), 'en');
  assert.equal(hintRu.actionId, 'handoff');
  assert.match(hintRu.text, /42k/);
  assert.match(hintRu.text, /чист[а-яё]*\s+сесси/i);
  assert.doesNotMatch(hintRu.text, /\$TMPDIR/);
  assert.match(hintEn.text, /42k/);
  assert.match(hintEn.text, /clean\s+session/i);
  assert.doesNotMatch(hintEn.text, /\$TMPDIR/);

  // 5D. Running /handoff out (from 68k -> capped to 42k clean session in roguelite_v1) explicitly reports <= 42k & return without $TMPDIR
  api.step('handoff');
  const afterHandoff = api.state();
  assert.equal(afterHandoff.ok, true);
  assert.equal(afterHandoff.lastNotice, 'handoffReady');
  assert.ok(afterHandoff.contextK <= 42);
  const vmHandRu = getViewModel(afterHandoff, 'ru');
  const vmHandEn = getViewModel(afterHandoff, 'en');
  assert.match(vmHandRu.feedback.consequence, /42k/);
  assert.match(vmHandRu.feedback.consequence, /чист[а-яё]*\s+сесси/i);
  assert.match(vmHandRu.feedback.consequence, /верни\s+выводы/i);
  assert.match(vmHandEn.feedback.consequence, /42k/);
  assert.match(vmHandEn.feedback.consequence, /clean\s+session/i);
  assert.match(vmHandEn.feedback.consequence, /bring\s+findings\s+back/i);
  for (const vm of [vmHandRu, vmHandEn]) {
    assert.doesNotMatch(`${vm.feedback.stamp} ${vm.feedback.consequence} ${vm.feedback.bark.text} ${vm.stack.map((b) => b.label).join(' ')}`, /\$TMPDIR/);
  }

  // 5E. Running /handoff while jargon is active -> no bare $TMPDIR
  const stJargon = api.state();
  stJargon.mission.uiFog = true;
  stJargon.mission.prototyped = false;
  stJargon.mission.handoffReady = false;
  stJargon.mission.jargonFog = true;
  stJargon.mission.jargonCleared = false;
  api.restore(stJargon);
  api.step('handoff');
  for (const loc of ['ru', 'en']) {
    const vm = getViewModel(api.state(), loc);
    assert.doesNotMatch(`${vm.feedback.stamp} ${vm.feedback.consequence} ${vm.feedback.bark.text}`, /\$TMPDIR/);
  }

  // 5F. Guard: $TMPDIR never leaks outside Codex (codex_cards / codex_boundaries) in ru.json, en.json, or index.html
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /\$TMPDIR/, 'index.html must not contain bare $TMPDIR');
  for (const [locName, cat] of [['ru', ru], ['en', en]]) {
    for (const [k, v] of Object.entries(cat)) {
      if (k === 'codex_cards' || k === 'codex_boundaries') continue;
      assert.doesNotMatch(JSON.stringify(v), /\$TMPDIR/, `${locName}.${k} must not contain bare $TMPDIR outside Codex`);
    }
  }
});

// =========================================================================
// Text Clarity T04 — All 10 Interpolations/Pluralization, Duel & Sharing
// =========================================================================

test('Text Clarity T04 (Slice 1): /wayfinder remaining blocker uses clean localized names without lowercased exclamation stamps', () => {
  const blockerCases = [
    { flag: 'uiFog', clearedFlag: 'prototyped', expectedRu: 'туман UI', expectedEn: 'UI fog', expectedSkill: '/prototype' },
    { flag: 'bugActive', clearedFlag: 'bugFixed', expectedRu: 'баг', expectedEn: 'bug', expectedSkill: '/diagnosing-bugs' },
    { flag: 'externalUnknown', clearedFlag: 'researched', expectedRu: 'внешних фактах', expectedEn: 'external facts', expectedSkill: '/research' },
    { flag: 'stakeholderBlocked', clearedFlag: 'questionnaireDone', expectedRu: 'стейкхолдер', expectedEn: 'stakeholder', expectedSkill: '/to-questionnaire' },
    { flag: 'backlogChaos', clearedFlag: 'triaged', expectedRu: 'бэклоге', expectedEn: 'backlog chaos', expectedSkill: '/triage' },
  ];

  for (const bc of blockerCases) {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 7, 9); // Stage 10 (Friday Boss, all skills unlocked, generic wayfinder)
    const st = api.state();
    // Set up a stage with epicScale + the target remaining blocker and 1 wayfinder branch left
    st.mission.epicScale = true;
    st.mission.wayfound = false;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.backlogChaos = false;
    st.mission.bugActive = false;
    st.mission.externalUnknown = false;
    st.mission.stakeholderBlocked = false;
    st.mission.uiFog = false;
    st.mission[bc.flag] = true;
    st.mission[bc.clearedFlag] = false;
    st.hoursLeft = 10;
    st.contextK = 10;
    st.mission.wayfinderJustWorkedInWindow = false;
    st.shelf.wayfinderMap = {
      destination: 'spec',
      total: 2,
      resolved: 1,
      tickets: [
        { id: 't1', title: 'Branch 1', resolved: true },
        { id: 't2', title: 'Branch 2', resolved: false },
      ],
    };
    api.restore(st);

    api.step('wayfinder_pick_t2');
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    const ruMsg = vmRu.feedback.consequence;
    const enMsg = vmEn.feedback.consequence;

    assert.equal(ruMsg.includes('!)'), false, `RU wayfinder blocker must not interpolate exclamation stamp: ${ruMsg}`);
    assert.equal(enMsg.includes('!)'), false, `EN wayfinder blocker must not interpolate exclamation stamp: ${enMsg}`);
    assert.equal(ruMsg.includes('туман ui'), false, `RU wayfinder blocker must not lowercase UI: ${ruMsg}`);
    assert.equal(enMsg.includes('ui fog unresolved'), false, `EN wayfinder blocker must not lowercase stamp: ${enMsg}`);
    assert.ok(ruMsg.includes(bc.expectedRu) && ruMsg.includes(bc.expectedSkill), `RU wayfinder (${bc.flag}) missing clean name or skill: ${ruMsg}`);
    assert.ok(enMsg.includes(bc.expectedEn) && enMsg.includes(bc.expectedSkill), `EN wayfinder (${bc.flag}) missing clean name or skill: ${enMsg}`);
    assert.equal(/[А-Яа-яЁё]/.test(enMsg), false, `EN wayfinder message leaked Cyrillic: ${enMsg}`);
  }

  // Every /command referenced inside blocker_name_* in RU & EN must exist in SKILLS
  const validSkillCmds = new Set(Object.values(SKILLS).map((s) => s.cmd));
  for (const loc of ['ru', 'en']) {
    const pack = getLocalePack(loc);
    for (const [k, text] of Object.entries(pack)) {
      if (!k.startsWith('blocker_name_') || typeof text !== 'string') continue;
      const cmds = text.match(/\/[a-z0-9-]+/gi) || [];
      assert.ok(cmds.length > 0, `${loc}.${k} must reference at least one slash command: ${text}`);
      for (const cmd of cmds) {
        assert.ok(validSkillCmds.has(cmd), `${loc}.${k} references unknown slash command "${cmd}" (not in SKILLS): ${text}`);
      }
    }
  }
});

test('Text Clarity T04 (Slice 2): all remaining 9 interpolations and RU (1,2,5,21) / EN (1,2) plural boundaries render grammatically', () => {
  const ruCounts = [
    { n: 1, day: '1\u00A0день', chip: '1\u00A0защита', move: '1\u00A0ход' },
    { n: 2, day: '2\u00A0дня', chip: '2\u00A0защиты', move: '2\u00A0хода' },
    { n: 5, day: '5\u00A0дней', chip: '5\u00A0защит', move: '5\u00A0ходов' },
    { n: 21, day: '21\u00A0день', chip: '21\u00A0защита', move: '21\u00A0ход' },
  ];
  const enCounts = [
    { n: 1, day: '1\u00A0day', chip: '1\u00A0guardrail', move: '1\u00A0move' },
    { n: 2, day: '2\u00A0days', chip: '2\u00A0guardrails', move: '2\u00A0moves' },
  ];

  // 2–3. runEndFactNodes & runEndFactNodesOt (no "Пройдено узлов: N дней" / "Nodes cleared: N days", Overtime has unit)
  for (const c of ruCounts) {
    const daysFmt = formatUnit('ru', 'day', c.n);
    const fact = i18nT('ru', 'runEndFactNodes', { days: daysFmt });
    const factOt = i18nT('ru', 'runEndFactNodesOt', { days: daysFmt, ot: daysFmt });
    assert.equal(fact.includes('узлов'), false, `RU runEndFactNodes must not glue узлов with дней: ${fact}`);
    assert.ok(fact.includes(c.day), `RU runEndFactNodes(${c.n}) must include "${c.day}": ${fact}`);
    assert.equal(factOt.includes('узлов'), false, `RU runEndFactNodesOt must not glue узлов with дней: ${factOt}`);
    assert.ok(factOt.includes(`Овертайм: ${c.day}`), `RU runEndFactNodesOt(${c.n}) must format Overtime with unit: ${factOt}`);
  }
  for (const c of enCounts) {
    const daysFmt = formatUnit('en', 'day', c.n);
    const fact = i18nT('en', 'runEndFactNodes', { days: daysFmt });
    const factOt = i18nT('en', 'runEndFactNodesOt', { days: daysFmt, ot: daysFmt });
    assert.equal(fact.includes('Nodes cleared:'), false, `EN runEndFactNodes must not glue Nodes with days: ${fact}`);
    assert.ok(fact.includes(c.day), `EN runEndFactNodes(${c.n}) must include "${c.day}": ${fact}`);
    assert.equal(factOt.includes('Nodes cleared:'), false, `EN runEndFactNodesOt must not glue Nodes with days: ${factOt}`);
    assert.ok(factOt.includes(c.day) && factOt.includes('Overtime'), `EN runEndFactNodesOt(${c.n}) must format Overtime with unit: ${factOt}`);
  }

  // 4. notice_run_finished via real finish_run step (EN: "1 day cleared" vs "2 days cleared"; RU: 1, 2, 5, 21)
  for (const c of ruCounts) {
    const { api } = loadKernel();
    startRun(api, 42);
    const st = api.state();
    st.run.phase = 'overtime_choice';
    st.run.completedNodes = Array.from({ length: c.n }, (_, i) => ({ day: i + 1, overtimeDay: 0, nodeId: `n${i}`, type: 'prod_bug', scenarioId: 'pay-double-charge' }));
    api.restore(st);
    api.step('finish_run');
    const ruMsg = getViewModel(api.state(), 'ru').feedback.consequence;
    assert.ok(ruMsg.includes(c.day), `RU notice_run_finished(${c.n}) must include "${c.day}": ${ruMsg}`);
  }
  for (const c of enCounts) {
    const { api } = loadKernel();
    startRun(api, 42);
    const st = api.state();
    st.run.phase = 'overtime_choice';
    st.run.completedNodes = Array.from({ length: c.n }, (_, i) => ({ day: i + 1, overtimeDay: 0, nodeId: `n${i}`, type: 'prod_bug', scenarioId: 'pay-double-charge' }));
    api.restore(st);
    api.step('finish_run');
    const enMsg = getViewModel(api.state(), 'en').feedback.consequence;
    assert.equal(enMsg.includes('1 days cleared'), false, `EN notice_run_finished(1) must not say "1 days cleared": ${enMsg}`);
    assert.ok(enMsg.includes(`${c.day} cleared`), `EN notice_run_finished(${c.n}) must include "${c.day} cleared": ${enMsg}`);
  }

  // 5–6. chip pluralization & debriefSummary (RU 1, 2, 5, 21; EN 1, 2)
  for (const c of ruCounts) {
    assert.equal(formatUnit('ru', 'chip', c.n), c.chip, `RU formatUnit(chip, ${c.n})`);

    const deb = i18nT('ru', 'debriefSummary', {
      moves: formatUnit('ru', 'move', c.n),
      mistakes: formatUnit('ru', 'mistake', c.n),
      hints: 0,
    });
    assert.equal(/Сделано\s+\d+\s+ход\b/.test(deb), false, `RU debriefSummary(${c.n}) clashes neuter Сделано with singular ход: ${deb}`);
    assert.ok(deb.includes(c.move), `RU debriefSummary(${c.n}) must contain "${c.move}": ${deb}`);
  }
  for (const c of enCounts) {
    assert.equal(formatUnit('en', 'chip', c.n), c.chip, `EN formatUnit(chip, ${c.n})`);
    const deb = i18nT('en', 'debriefSummary', {
      moves: formatUnit('en', 'move', c.n),
      mistakes: formatUnit('en', 'mistake', c.n),
      hints: 0,
    });
    assert.ok(deb.includes(c.move), `EN debriefSummary(${c.n}) must contain "${c.move}": ${deb}`);
  }

  // 7–8. boss_conseq_wrong_normal & boss_hint_counter (anchored feminine noun «Атака» in RU)
  {
    const { api } = loadKernel();
    const st = { _rng: 55, seed: 55, turn: 0, log: [], ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }) };
    const deluge = BOSS_ATTACKS.find((a) => a.id === 'trace_deluge');
    assert.ok(deluge, 'trace_deluge boss attack must exist');
    st.boss.currentAttack = { ...deluge };
    api.restore(st);

    const hintRu = requestHint(api.state(), 'ru');
    assert.ok(hintRu.text.includes('атаку «') && hintRu.text.includes('Отбей её'), `RU boss_hint_counter must anchor feminine noun атаку/её: ${hintRu.text}`);
    assert.ok(hintRu.text.includes('Вайбкод*'), `RU boss_hint_counter must keep asterisk on Вайбкод*: ${hintRu.text}`);

    // Play wrong counter move -> triggers boss_conseq_wrong_normal
    const wrongMove = Object.values(BOSS_MOVES).find((m) => m.id !== deluge.counter && !m.isGuard && !m.isSuper && !m.isTrap);
    api.step(wrongMove.id);
    const conseqRu = getViewModel(api.state(), 'ru').feedback.consequence;
    assert.ok(conseqRu.includes('Атака «') && conseqRu.includes('пробила') && conseqRu.includes('Против неё'), `RU boss_conseq_wrong_normal must anchor feminine Атака/пробила/неё: ${conseqRu}`);
  }

  // 9. notice_retro_replaced & notice_retro_log_replaced (roguelite_v1 4-slot replacement)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-02');
    const st = api.state();
    st.shelf.retroChips = ['quick_clear', 'smart_compact', 'deep_modules', 'iron_lint'];
    st.mission.retroWindow = true;
    st.mission.retroCleared = false;
    st.mission.retroChoices = ['tdd_seams', 'spec_fanout'];
    api.restore(st);

    api.step('retro-a');
    const replRu = getViewModel(api.state(), 'ru').feedback;
    assert.ok(replRu.bark.text.includes(i18nT('ru', 'synergy_quick_clear_name')));
    assert.equal(replRu.consequence, i18nT('ru', 'synergy_tdd_seams_effect') + '.');

    // Session-log replacement after /clear
    const st2 = api.state();
    st2.shelf.retroChips = ['quick_clear', 'smart_compact', 'deep_modules', 'iron_lint'];
    st2.mission.retroWindow = true;
    st2.mission.retroCleared = true;
    st2.mission.retroChoices = ['tdd_seams'];
    api.restore(st2);

    api.step('retro-log');
    const logReplRu = getViewModel(api.state(), 'ru').feedback;
    assert.equal(logReplRu.bark.text, replRu.bark.text);
    assert.equal(logReplRu.consequence, replRu.consequence);
  }

  // 10. duelBannerTitleFrom (avoid uninflected «ВЫЗОВ ОТ Маша:» in RU)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06');
    const vm = getViewModel(api.state(), 'ru');
    const duel = createDuelPayload(vm, { nickname: 'Маша', archetypeId: 'architect' });
    const bannerRu = buildDuelBannerData(duel, api.state(), 'ru');
    assert.equal(bannerRu.title, 'ВЫЗОВ · Маша:', `RU duelBannerTitleFrom must avoid uninflected «ВЫЗОВ ОТ Маша:»: ${bannerRu.title}`);
    const bannerEn = buildDuelBannerData(duel, api.state(), 'en');
    assert.ok(bannerEn.title.includes('Маша') || bannerEn.title.includes('DUEL'), `EN duelBannerTitleFrom: ${bannerEn.title}`);
  }
});

test('Text Clarity T04 (Slice 3): buildDuelShareText, Daily Grill share card, and Release Pass PNG are self-explanatory in RU and EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. buildDuelShareText exists on GAME_RULES and formats Daily & Free Run invitations cleanly
  assert.equal(typeof GAME_RULES.buildDuelShareText, 'function', 'GAME_RULES.buildDuelShareText must be exported');

  // Daily Grill duel invite
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06');
    const st = api.state();
    st.score = 1280;
    st.repoHealth = 94;
    st.stagesCleared = 2;
    const url = buildDuelUrl(getViewModel(st, 'en'), 'https://example.com/skill-grill/');

    const ruInvite = GAME_RULES.buildDuelShareText(st, url, 'ru');
    const enInvite = GAME_RULES.buildDuelShareText(st, url, 'en');
    const defaultInvite = GAME_RULES.buildDuelShareText(st, url);

    assert.equal(defaultInvite, enInvite, 'buildDuelShareText must default to en');
    assert.equal(cyrillicRe.test(enInvite), false, `EN daily duel invite leaked Cyrillic: ${enInvite}`);
    assert.equal(ruInvite.startsWith('http'), false, 'RU daily duel invite must not be a bare URL');
    assert.equal(enInvite.startsWith('http'), false, 'EN daily duel invite must not be a bare URL');
    assert.ok(ruInvite.includes('Скилл-Гриль') && ruInvite.includes('ИИ-агент') && ruInvite.includes('Здоровье репо') && ruInvite.includes(url), `RU daily duel invite must explain the game and include URL: ${ruInvite}`);
    assert.equal(/\bоч\./.test(ruInvite), false, `RU daily duel invite must not use dot-abbreviation оч.: ${ruInvite}`);
    assert.ok(enInvite.includes('Skill Grill') && /AI coding agent/i.test(enInvite) && enInvite.includes('Repo Health') && enInvite.includes(url), `EN daily duel invite must explain the game and include URL: ${enInvite}`);
  }

  // Free Run duel invite
  {
    const { api } = loadKernel();
    startRun(api, 777, { personaId: 'lena' });
    const st = api.state();
    st.score = 920;
    st.run.completedNodes = [
      { day: 1, overtimeDay: 0, nodeId: 'n1', type: 'prod_bug', scenarioId: 'pay-double-charge' },
    ];
    const url = buildDuelUrl(getViewModel(st, 'en'), 'https://example.com/skill-grill/');

    const ruInvite = GAME_RULES.buildDuelShareText(st, url, 'ru');
    const enInvite = GAME_RULES.buildDuelShareText(st, url, 'en');
    assert.equal(cyrillicRe.test(enInvite), false, `EN run duel invite leaked Cyrillic: ${enInvite}`);
    assert.ok(ruInvite.includes('1\u00A0день') && ruInvite.includes('ИИ-агент') && ruInvite.includes(url), `RU run duel invite: ${ruInvite}`);
    assert.equal(/\bоч\./.test(ruInvite), false, `RU run duel invite must not use оч.: ${ruInvite}`);
    assert.ok(enInvite.includes('1\u00A0day') && /AI coding agent/i.test(enInvite) && enInvite.includes(url), `EN run duel invite: ${enInvite}`);
  }

  // 2. Daily Grill share card explains the game & decodes metrics; no-URL variant omits URL cleanly
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06');
    const st = api.state();
    st.peakTokens = 96;
    st.repoHealth = 92;
    st.trail.tornadoHits = 0;
    st.moveHistory = ['green', 'green', 'yellow'];
    st.stagesCleared = 2;
    const url = 'https://example.com/skill-grill/?mode=daily&date=2026-01-06';

    const shareRu = buildDailyShareText(st, url, 'ru');
    const shareEn = buildDailyShareText(st, url, 'en');
    const shareRuNoUrl = buildDailyShareText(st, '', 'ru');
    const shareEnNoUrl = buildDailyShareText(st, '', 'en');

    assert.equal(shareRu.split('\n').length, 5);
    assert.equal(shareEn.split('\n').length, 5);
    assert.equal(shareRuNoUrl.split('\n').length, 5);
    assert.equal(shareEnNoUrl.split('\n').length, 5);
    assert.equal(shareRuNoUrl.includes('http'), false, `RU no-URL daily share must omit URL: ${shareRuNoUrl}`);
    assert.equal(shareEnNoUrl.includes('http'), false, `EN no-URL daily share must omit URL: ${shareEnNoUrl}`);

    assert.ok(shareRu.includes('пик контекста 96k') && shareRu.includes('срывов агента: 0') && shareRu.includes('Здоровье репо: 92%'), `RU daily share must decode metrics: ${shareRu}`);
    assert.ok(shareRu.includes('ИИ-агент'), `RU daily share must explain game in 1 line: ${shareRu}`);
    assert.ok(shareEn.includes('peak context 96k') && shareEn.includes('agent meltdowns: 0') && shareEn.includes('Repo Health: 92%'), `EN daily share must decode metrics: ${shareEn}`);
    assert.ok(/AI coding agent/i.test(shareEn), `EN daily share must explain game in 1 line: ${shareEn}`);
    assert.equal(cyrillicRe.test(shareEn), false);
  }

  // 3. Release Pass PNG data replaces «Без бэкенда» / "Zero backend" and decodes metrics across all modes
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06');
    const st = api.state();
    st.peakTokens = 98;
    st.repoHealth = 92;
    st.stagesCleared = 2;
    const dailyRu = buildReleasePassData(st, 'ru');
    const dailyEn = buildReleasePassData(st, 'en');

    assert.equal(dailyRu.footer.includes('Без бэкенда'), false, `RU pass_footer must replace «Без бэкенда»: ${dailyRu.footer}`);
    assert.equal(dailyEn.footer.includes('Zero backend'), false, `EN pass_footer must replace "Zero backend": ${dailyEn.footer}`);
    assert.ok(dailyRu.footer.includes('ИИ-агент'), `RU pass_footer must explain game: ${dailyRu.footer}`);
    assert.ok(/AI coding agent/i.test(dailyEn.footer), `EN pass_footer must explain game: ${dailyEn.footer}`);
    assert.ok(dailyRu.subtitle.includes('Пик контекста: 98k') && dailyRu.subtitle.includes('Здоровье репо: 92%'), `RU daily pass subtitle must decode metrics: ${dailyRu.subtitle}`);
    assert.ok(dailyEn.subtitle.includes('Peak context: 98k') && dailyEn.subtitle.includes('Repo Health: 92%'), `EN daily pass subtitle must decode metrics: ${dailyEn.subtitle}`);

    // Campaign chips line uses canonical Retro Chips / Чипы среды
    const { api: campApi } = loadKernel();
    startCampaign(campApi, 7);
    const campSt = campApi.state();
    campSt.shelf.retroChips = ['quick_clear'];
    const campRu = buildReleasePassData(campSt, 'ru');
    const campEn = buildReleasePassData(campSt, 'en');
    assert.ok(campRu.detailsLine1.includes('Защиты среды'), `RU pass_line1_chips must use canonical Защиты среды: ${campRu.detailsLine1}`);
    assert.ok(campEn.detailsLine1.includes('Env Guardrails'), `EN pass_line1_chips must use canonical Env Guardrails: ${campEn.detailsLine1}`);

    // Boss PNG line1 is gender-neutral in RU and clarifies Vibecode* trap in RU & EN
    const bossSt = { _rng: 55, seed: 55, turn: 0, log: [], ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }) };
    bossSt.boss.bossHp = 0;
    bossSt.boss.vibecodeTriggered = false;
    const bossCleanRu = buildReleasePassData(bossSt, 'ru');
    const bossCleanEn = buildReleasePassData(bossSt, 'en');
    assert.equal(/повёлся/i.test(bossCleanRu.detailsLine1), false, `RU boss_png_line1_clean must be gender-neutral: ${bossCleanRu.detailsLine1}`);
    assert.ok(bossCleanRu.detailsLine1.includes('Ловушка') && bossCleanRu.detailsLine1.includes('Вайбкод*'), `RU boss_png_line1_clean: ${bossCleanRu.detailsLine1}`);
    assert.ok(bossCleanEn.detailsLine1.includes('Vibecode* trap'), `EN boss_png_line1_clean: ${bossCleanEn.detailsLine1}`);

    bossSt.boss.vibecodeTriggered = true;
    const bossVibeRu = buildReleasePassData(bossSt, 'ru');
    const bossVibeEn = buildReleasePassData(bossSt, 'en');
    assert.equal(/Попался|выжил/i.test(bossVibeRu.detailsLine1), false, `RU boss_png_line1_vibecode must be gender-neutral: ${bossVibeRu.detailsLine1}`);
    assert.ok(bossVibeRu.detailsLine1.includes('Ловушка') && bossVibeRu.detailsLine1.includes('Вайбкод*'), `RU boss_png_line1_vibecode: ${bossVibeRu.detailsLine1}`);
    assert.ok(bossVibeEn.detailsLine1.includes('Vibecode* trap'), `EN boss_png_line1_vibecode: ${bossVibeEn.detailsLine1}`);
  }
});

test('Text Clarity T06 (Slice 1): Codex uses neutral result label for 7 non-shelf cards, drops RU Claude Code lock-in, restores full RU /clear example, copies promptExample for Continue/Subagent, and exports lore-free AGENTS.md', () => {
  const codexRu = CODEX_MOD.getCodex('ru');
  const codexEn = CODEX_MOD.getCodex('en');
  const nonShelfIds = new Set(['clear', 'compact', 'handoff', 'subagent', 'continue', 'wait-what', 'grill-me']);

  // 1. Neutral result label & writesToShelf flags across all 25 cards (all cards copy full prompt per Ticket 08)
  assert.ok(codexRu.labels.fieldResult && !/Полку/i.test(codexRu.labels.fieldResult), `RU fieldResult must be neutral: ${codexRu.labels.fieldResult}`);
  assert.ok(codexEn.labels.fieldResult && !/Shelf/i.test(codexEn.labels.fieldResult), `EN fieldResult must be neutral: ${codexEn.labels.fieldResult}`);
  for (const card of codexRu.cards) {
    assert.equal(card.writesToShelf, !nonShelfIds.has(card.id), `RU card ${card.id} writesToShelf mismatch`);
    assert.equal(card.copiesExample, true, `RU card ${card.id} copiesExample must be true`);
  }
  for (const card of codexEn.cards) {
    assert.equal(card.writesToShelf, !nonShelfIds.has(card.id), `EN card ${card.id} writesToShelf mismatch`);
    assert.equal(card.copiesExample, true, `EN card ${card.id} copiesExample must be true`);
  }

  // 2. Neutral prompt header in RU (no Claude Code lock-in) & copyExampleBtn
  assert.equal(/Claude Code/i.test(codexRu.labels.fieldPrompt), false, `RU fieldPrompt must not mention Claude Code: ${codexRu.labels.fieldPrompt}`);
  assert.equal(codexEn.labels.fieldPrompt, 'Example prompt:');
  assert.equal(codexRu.labels.copyExampleBtn, 'Скопировать пример');
  assert.equal(codexEn.labels.copyExampleBtn, 'Copy example');

  // 3. Restored full RU /clear promptExample
  const clearRu = codexRu.cards.find((c) => c.id === 'clear');
  assert.ok(clearRu.promptExample.length >= 45 && clearRu.promptExample.includes('/clear') && clearRu.promptExample.includes('0k'), `RU /clear promptExample must be full, got: ${clearRu.promptExample}`);

  // 4. Tomorrow's Plan sets copiesExample=true for all recommendations (full working prompts)
  const tornadoPlan = CODEX_MOD.buildTomorrowPlan([{ action: 'implement', ok: false, notice: 'tacticalTornado' }], 'ru');
  const subRec = tornadoPlan.recommendations.find((r) => r.id === 'subagent');
  const clearRec = tornadoPlan.recommendations.find((r) => r.id === 'clear');
  assert.equal(subRec && subRec.copiesExample, true, 'Tomorrow Plan subagent recommendation must set copiesExample=true');
  assert.equal(clearRec && clearRec.copiesExample, true, 'Tomorrow Plan /clear recommendation must set copiesExample=true');

  // 5. Exported AGENTS.md snippet has ZERO in-game lore across ALL 16 patterns (RU & EN, with & without Denis hacks)
  const ruLoreRe = /(Умн\w+\s+зон|Полк[аеуи]|ревью к пятниц|пятниц|\bСтек[аеу]?\b|\bБот[ауе]?\b|\bДенис)/i;
  const enLoreRe = /(Smart Zone|Repo Shelf|\bShelf\b|Bot's Context|Context Stack|\bStack\b|Friday|\bBot\b|\bDenis\b)/i;
  const allPatternTriggers = [
    { runLog: [], trail: { tornadoHits: 0, unresolvedDebt: 0, denisHacksUsed: 1 }, shelf: { glossary: true } },
    { runLog: [{ action: 'implement', ok: false, notice: 'tacticalTornado' }], trail: { tornadoHits: 2, denisHacksUsed: 1 } },
    { runLog: [{ action: 'clear', ok: false, notice: 'clearTooEarly' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'to-spec', ok: false, notice: 'misalignment' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'to-spec', ok: false, notice: 'needSetup' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'wayfinder', ok: false, notice: 'wayfinderNeedClear' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'prototype', ok: false, notice: 'needHandoffFirst' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'implement', ok: false, notice: 'needDiagnose' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'implement', ok: false, notice: 'needWaitWhat' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'grill', ok: false, notice: 'needResearch' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'implement', ok: false, notice: 'needSpecFirst' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'triage', ok: false, notice: 'triageOwnTickets' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'implement', ok: false, notice: 'needWizard' }], trail: { denisHacksUsed: 1 } },
    { runLog: [], trail: { unresolvedDebt: 2, denisHacksUsed: 1 }, shelf: { glossary: true } },
    { runLog: [{ action: 'implement', ok: false, notice: 'reviewPushFatal' }], trail: { denisHacksUsed: 1 } },
    { runLog: [{ action: 'subagent', ok: false, notice: 'subagentUnneeded' }], trail: { denisHacksUsed: 1 } },
  ];

  for (const st of allPatternTriggers) {
    const mdRu = CODEX_MOD.buildAgentsMdSnippet(st, 'ru');
    const mdEn = CODEX_MOD.buildAgentsMdSnippet(st, 'en');
    assert.equal(ruLoreRe.test(mdRu), false, `RU AGENTS.md leaked in-game lore:\n${mdRu}`);
    assert.equal(enLoreRe.test(mdEn), false, `EN AGENTS.md leaked in-game lore:\n${mdEn}`);
    assert.ok(mdRu.includes('`GLOSSARY.md`') && mdRu.includes('`/clear`') && mdRu.includes('`/retro`'));
    assert.ok(mdEn.includes('`GLOSSARY.md`') && mdEn.includes('`/clear`') && mdEn.includes('`/retro`'));
  }

  // 6. copyAgentsMdBtn clearly states what is copied
  const ruCopyBtn = i18nT('ru', 'copyAgentsMdBtn');
  const enCopyBtn = i18nT('en', 'copyAgentsMdBtn');
  assert.ok(/Скопировать/i.test(ruCopyBtn) && ruCopyBtn.includes('AGENTS.md'), `RU copyAgentsMdBtn must explain what it copies: ${ruCopyBtn}`);
  assert.ok(/Copy rules/i.test(enCopyBtn) && enCopyBtn.includes('AGENTS.md'), `EN copyAgentsMdBtn must explain what it copies: ${enCopyBtn}`);
});

test('Text Clarity T06 (Slice 2): Rules #guide adds Repo Health & Stage 1 terms without boss/Ult spoilers; card/boundary labels, tags, Debrief, and /retro window remove calques and unify Retro Chips', () => {
  const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');

  // 1. #guide Repo Health + Stage 1 terms + no boss/Ult spoilers in guideKeys
  const ruS2Li5 = i18nT('ru', 'guideRulesS2Li5');
  const enS2Li5 = i18nT('en', 'guideRulesS2Li5');
  assert.ok(ruS2Li5.includes('Здоровье репо') && ruS2Li5.includes('0%'), `RU guideRulesS2Li5 must explain Repo Health: ${ruS2Li5}`);
  assert.ok(enS2Li5.includes('Repo Health') && enS2Li5.includes('0%'), `EN guideRulesS2Li5 must explain Repo Health: ${enS2Li5}`);
  assert.ok(html.includes('data-i18n-html="guideRulesS2Li5"'), 'index.html must bind guideRulesS2Li5');

  const ruS3Li9 = i18nT('ru', 'guideRulesS3Li9');
  const enS3Li9 = i18nT('en', 'guideRulesS3Li9');
  const ruS3Li10 = i18nT('ru', 'guideRulesS3Li10');
  const enS3Li10 = i18nT('en', 'guideRulesS3Li10');
  assert.ok(/Прожарка/i.test(ruS3Li9) && /сквозные тикеты/i.test(ruS3Li9), `RU guideRulesS3Li9 must explain grilling & end-to-end tickets: ${ruS3Li9}`);
  assert.ok(/Grilling/i.test(enS3Li9) && /slices/i.test(enS3Li9), `EN guideRulesS3Li9 must explain grilling & slices: ${enS3Li9}`);
  assert.ok(/Защита среды/i.test(ruS3Li10) && ruS3Li10.includes('/retro'), `RU guideRulesS3Li10 must explain Env Guardrail: ${ruS3Li10}`);
  assert.ok(/Env Guardrail/i.test(enS3Li10) && enS3Li10.includes('/retro'), `EN guideRulesS3Li10 must explain Env Guardrail: ${enS3Li10}`);
  assert.ok(html.includes('data-i18n-html="guideRulesS3Li9"') && html.includes('data-i18n-html="guideRulesS3Li10"'), 'index.html must bind guideRulesS3Li9 and guideRulesS3Li10');

  const ruKeys = i18nT('ru', 'guideKeys');
  const enKeys = i18nT('en', 'guideKeys');
  const guideKeysHtmlMatch = html.match(/data-i18n-html="guideKeys"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(guideKeysHtmlMatch, 'index.html must contain guideKeys element');
  for (const [label, txt] of [['ru', ruKeys], ['en', enKeys], ['html', guideKeysHtmlMatch[1]]]) {
    assert.equal(/(босс|boss|1–7|1-7|Ульт|Super)/i.test(txt), false, `${label} guideKeys must not spoil secret boss or Super/Ult: ${txt}`);
  }

  // 2. Card & boundary labels + category tags
  assert.equal(i18nT('ru', 'act_handoff_ru'), 'Передать контекст');
  assert.equal(/Передача файла/i.test(i18nT('ru', 'codex_boundaries.handoff.title')), false, 'RU codex_boundaries.handoff.title must not say Передача файла');
  assert.equal(i18nT('ru', 'act_subagent_ru'), 'Вынести логи и шум');
  assert.equal(i18nT('en', 'act_subagent_ru'), 'Offload heavy noise');
  assert.equal(i18nT('ru', 'act_wizard_ru'), 'Мастер ручных шагов');
  assert.equal(i18nT('en', 'act_wizard_ru'), 'Human-step wizard');
  assert.equal(i18nT('ru', 'act_implement-spec_ru'), 'Собрать тикеты веером');
  assert.equal(i18nT('en', 'act_implement-spec_ru'), 'Fan-out tickets');

  assert.equal(i18nT('ru', 'cardTag_triage'), 'РАЗБОР');
  assert.equal(i18nT('en', 'cardTag_triage'), 'TRIAGE');
  assert.equal(i18nT('ru', 'cardTag_research'), 'РАЗВЕДКА');
  assert.equal(i18nT('en', 'cardTag_research'), 'RESEARCH');
  assert.equal(i18nT('ru', 'cardTag_prototype'), 'МАКЕТ');
  assert.equal(i18nT('en', 'cardTag_prototype'), 'MOCKUP');
  assert.equal(i18nT('ru', 'cardTag_implement_spec'), 'ВЕЕРОМ');
  assert.equal(i18nT('en', 'cardTag_implement_spec'), 'PARALLEL');

  // 3. Unified Env Guardrails / Защиты среды terminology + clear Debrief & /retro warning
  assert.equal(i18nT('ru', 'shelfChipsHeader', { cur: 1, max: 4 }), 'Защиты среды /retro (1/4)');
  assert.equal(i18nT('en', 'shelfChipsHeader', { cur: 1, max: 4 }), 'Env Guardrails /retro (1/4)');
  assert.equal(html.includes('Harness Synergies'), false, 'index.html must not contain Harness Synergies');

  const retroKeys = [
    'shelfChipsHeader', 'shelfChipsEmpty',
    'retroWindowTextCleared', 'retroWindowTextLive', 'retroCardRare', 'retroCardActive',
    'retroLogSub', 'retroLogEffect', 'notice_retro_installed', 'notice_retro_default', 'notice_retro_skip',
  ];
  for (const k of retroKeys) {
    const rv = i18nT('ru', k, { cur: 1, max: 4, n: 2, name: 'X', effect: 'Y' });
    const ev = i18nT('en', k, { cur: 1, max: 4, n: 2, name: 'X', effect: 'Y' });
    assert.equal(/синерги/i.test(rv), false, `RU ${k} should unify to Защиты среды: ${rv}`);
    assert.equal(/synerg/i.test(ev), false, `EN ${k} should unify to Env Guardrails: ${ev}`);
  }

  assert.equal(i18nT('ru', 'debriefBetter'), 'Лучший ход:');
  assert.ok(/выбрать защиту \/retro/i.test(i18nT('ru', 'debriefCloseBtn')), `RU debriefCloseBtn must explain /retro reward: ${i18nT('ru', 'debriefCloseBtn')}`);
  assert.ok(/pick a \/retro guardrail/i.test(i18nT('en', 'debriefCloseBtn')), `EN debriefCloseBtn must explain /retro reward: ${i18nT('en', 'debriefCloseBtn')}`);
  assert.ok(/выбор из 2|выбора из 2/i.test(i18nT('ru', 'retroClearToLog', { n: 2 })), `RU retroClearToLog(2) must warn about losing 2-guardrail choice: ${i18nT('ru', 'retroClearToLog', { n: 2 })}`);
  assert.ok(/lose 2-guardrail choice/i.test(i18nT('en', 'retroClearToLog', { n: 2 })), `EN retroClearToLog(2) must warn about losing 2-guardrail choice: ${i18nT('en', 'retroClearToLog', { n: 2 })}`);
  assert.ok(/выбор из 3|выбора из 3/i.test(i18nT('ru', 'retroClearToLog', { n: 3 })), `RU retroClearToLog(3) must adapt to 3-guardrail choice: ${i18nT('ru', 'retroClearToLog', { n: 3 })}`);
  assert.ok(/lose 3-guardrail choice/i.test(i18nT('en', 'retroClearToLog', { n: 3 })), `EN retroClearToLog(3) must adapt to 3-guardrail choice: ${i18nT('en', 'retroClearToLog', { n: 3 })}`);

  const hintRetroRu = i18nT('ru', 'hint_retro-a');
  const hintRetroEn = i18nT('en', 'hint_retro-a');
  assert.ok(hintRetroRu.includes('защиту среды') && !/\bчек\b/i.test(hintRetroRu) && hintRetroRu.length <= 110, `RU hint_retro-a: ${hintRetroRu}`);
  assert.ok(hintRetroEn.includes('Env Guardrail') && hintRetroEn.includes('a check can fail') && hintRetroEn.length <= 110, `EN hint_retro-a: ${hintRetroEn}`);
});

test('Text Clarity T06 (Slice 3): TXT-25 polish — zero bare /setup, Stage 1 prepProgress tracks docs/agents, off-repo shelfEmptyOffRepo, per-type Tutorial Shield note, day-agnostic bark_close_no_fire, epilogueChipsZero, and dynamic {minK} in notice_clear_lost_compact', () => {
  const ruDict = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const enDict = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. Zero bare /setup (outside /setup-matt-pocock-skills) anywhere in ru.json or en.json
  const bareSetupRe = /\/setup(?![-\w])/;
  const scanLeaves = (obj, locale, prefix = '') => {
    for (const [k, v] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'string') {
        assert.equal(bareSetupRe.test(v), false, `${locale} ${path} still references nonexistent /setup: ${v}`);
      } else if (v && typeof v === 'object') {
        scanLeaves(v, locale, path);
      }
    }
  };
  scanLeaves(ruDict, 'ru');
  scanLeaves(enDict, 'en');
  assert.equal(i18nT('ru', 'codexSetupBadge'), 'Нужен docs/agents');
  assert.equal(i18nT('en', 'codexSetupBadge'), 'Needs docs/agents');
  assert.ok(i18nT('ru', 'notice_need_setup', { cmd: '/to-spec' }).includes('docs/agents') && i18nT('ru', 'notice_need_setup', { cmd: '/to-spec' }).includes('/setup-matt-pocock-skills'));
  assert.ok(i18nT('en', 'notice_need_setup', { cmd: '/to-spec' }).includes('docs/agents') && i18nT('en', 'notice_need_setup', { cmd: '/to-spec' }).includes('/setup-matt-pocock-skills'));

  // 2. Stage 1 prepProgress counts docs/agents + grilling (0/2 -> 1/2 on /setup-matt-pocock-skills -> 2/2 on /grill-with-docs)
  const { api } = loadKernel();
  startCampaign(api, 11);
  assert.deepEqual(getViewModel(api.state(), 'ru').mission.prepProgress, { done: 0, total: 2 });
  assert.equal(api.step('setup'), true);
  assert.deepEqual(getViewModel(api.state(), 'ru').mission.prepProgress, { done: 1, total: 2 });
  assert.equal(api.step('grill'), true);
  assert.deepEqual(getViewModel(api.state(), 'ru').mission.prepProgress, { done: 2, total: 2 });

  // Off-repo Stage 5 never asks for docs/agents in prepProgress even if docsAgents=false
  jumpV2Stage(api, 11, 4);
  const stOff = api.state();
  stOff.shelf.docsAgents = false;
  api.restore(stOff);
  const vmOff = getViewModel(api.state(), 'en');
  assert.equal(vmOff.mission.offRepo, true);
  assert.deepEqual(vmOff.mission.prepProgress, { done: 0, total: 2 }, 'Off-repo Stage 5 prepProgress must count only jargon/grill, never docs/agents');

  // 3. Neutral shelfEmpty + dedicated shelfEmptyOffRepo
  assert.equal(ruDict.shelfEmpty.includes('GLOSSARY.md'), false, `RU shelfEmpty should be neutral: ${ruDict.shelfEmpty}`);
  assert.equal(enDict.shelfEmpty.includes('GLOSSARY.md'), false, `EN shelfEmpty should be neutral: ${enDict.shelfEmpty}`);
  assert.ok(ruDict.shelfEmptyOffRepo && ruDict.shelfEmptyOffRepo.includes('/grill-me'), `RU shelfEmptyOffRepo: ${ruDict.shelfEmptyOffRepo}`);
  assert.ok(enDict.shelfEmptyOffRepo && enDict.shelfEmptyOffRepo.includes('/grill-me'), `EN shelfEmptyOffRepo: ${enDict.shelfEmptyOffRepo}`);

  // 4. Tutorial Shield used note clarifies per-error-type protection + phaseTreeContinue clarifies Continue in RU
  assert.ok(/первый промах каждого типа/i.test(ruDict.tutorialShieldUsedNote) && ruDict.tutorialShieldUsedNote.includes('Учебная страховка') && ruDict.tutorialShieldUsedNote.includes('Здоровье репо'));
  assert.ok(/first mistake of each type/i.test(enDict.tutorialShieldUsedNote) && enDict.tutorialShieldUsedNote.includes('Tutorial Shield') && enDict.tutorialShieldUsedNote.includes('Repo Health'));
  assert.ok(ruDict.phaseTreeContinue.includes('сыграть карту'), `RU phaseTreeContinue should clarify Continue: ${ruDict.phaseTreeContinue}`);

  // 5. bark_close_no_fire drops hardcoded Thursday tie & fits <= 45 chars
  assert.equal(/четверг/i.test(ruDict.bark_close_no_fire), false, `RU bark_close_no_fire must not hardcode Thursday: ${ruDict.bark_close_no_fire}`);
  assert.equal(/Thursday/i.test(enDict.bark_close_no_fire), false, `EN bark_close_no_fire must not hardcode Thursday: ${enDict.bark_close_no_fire}`);
  assert.ok(ruDict.bark_close_no_fire.length <= 45 && enDict.bark_close_no_fire.length <= 45);

  // 6. endFactGuardrailsNone exists and honestly reports 0 /retro guardrails
  assert.ok(ruDict.endFactGuardrailsNone && /Защиты \/retro не ставились/i.test(ruDict.endFactGuardrailsNone), `RU endFactGuardrailsNone: ${ruDict.endFactGuardrailsNone}`);
  assert.ok(enDict.endFactGuardrailsNone && /No \/retro Env Guardrails/i.test(enDict.endFactGuardrailsNone), `EN endFactGuardrailsNone: ${enDict.endFactGuardrailsNone}`);

  // 7. notice_clear_lost_compact receives dynamic {minK} from getCompactMinK(S) instead of hardcoded 85k+
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 has /compact unlocked
  const stComp = api.state();
  stComp.mission.smartZoneOverride = 80; // getCompactMinK(S) === Math.max(55, 80 - 25) === 55
  stComp.mission.grilled = false;
  stComp.mission.specDone = false;
  stComp.mission.ticketsDone = false;
  stComp.stack = [{ id: 'blk-work', kind: 'work', msgKey: 'stack_spec_work', tokensK: 78, noise: false, jargon: false, ephemeral: true }];
  stComp.contextK = 78;
  api.restore(stComp);
  assert.equal(GAME_RULES.getCompactMinK(api.state()), 55);
  assert.equal(api.step('clear'), true);
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'clearLostThreadCompact');
  const conseqRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const conseqEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.ok(conseqRu.includes('55k+') && !conseqRu.includes('85k+'), `RU notice_clear_lost_compact must use dynamic minK=55: ${conseqRu}`);
  assert.ok(conseqEn.includes('55k+') && !conseqEn.includes('85k+'), `EN notice_clear_lost_compact must use dynamic minK=55: ${conseqEn}`);
});

// =========================================================================
// Text Clarity T07 — Dark Matt Arena, Trophies & 7-Day Daily Archive
// =========================================================================

test('Text Clarity T07 (Slice 1): requestHint in Dark Matt Phase 2 distinguishes Feint vs cooldown trap in RU and EN', () => {
  const { api } = loadKernel();
  const baseBoss = { _rng: 55, seed: 55, turn: 4, log: [], ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }) };
  api.restore(baseBoss);

  // 1. Phase 2 Feint attack -> recommends boss_guard with Feint catch/punish advice
  const feintAtk = BOSS_ATTACKS.find((a) => a.id === 'feint_bait');
  assert.ok(feintAtk && feintAtk.isFeint, 'feint_bait must exist with isFeint=true');
  const stFeint = api.state();
  stFeint.boss.phase = 2;
  stFeint.boss.superCharge = 40;
  stFeint.boss.lockedMoveId = null;
  stFeint.boss.currentAttack = { ...feintAtk };
  stFeint.boss.currentAttackId = feintAtk.id;
  api.restore(stFeint);

  const feintRu = requestHint(api.state(), 'ru');
  const feintEn = requestHint(api.state(), 'en');
  assert.equal(feintRu.actionId, 'boss_guard');
  assert.equal(feintEn.actionId, 'boss_guard');
  assert.ok(/обманк/i.test(feintRu.text), `RU feint hint must identify Feint: ${feintRu.text}`);
  assert.ok(/feint/i.test(feintEn.text), `EN feint hint must identify Feint: ${feintEn.text}`);

  // 2. Phase 2 normal attack whose counter is on cooldown (and Super < 100) -> recommends boss_guard with HONEST cd_trap advice
  const normalAtk = BOSS_ATTACKS.find((a) => a.id === 'vibe_flood');
  assert.ok(normalAtk && !normalAtk.isFeint, 'vibe_flood must be a non-feint attack');
  const stCdTrap = api.state();
  stCdTrap.boss.phase = 2;
  stCdTrap.boss.superCharge = 40;
  stCdTrap.boss.lockedMoveId = normalAtk.counterId; // boss_clear is on 1-turn cooldown
  stCdTrap.boss.currentAttack = { ...normalAtk, isCdTrap: true };
  stCdTrap.boss.currentAttackId = normalAtk.id;
  api.restore(stCdTrap);

  const cdRu = requestHint(api.state(), 'ru');
  const cdEn = requestHint(api.state(), 'en');
  assert.equal(cdRu.actionId, 'boss_guard');
  assert.equal(cdEn.actionId, 'boss_guard');

  // Must NOT falsely call a normal cooldown-trapped attack a Feint or promise to stun/punish Matt
  assert.equal(/обманк|оглуш|перехват/i.test(cdRu.text), false, `RU cooldown-trap hint must NOT promise feint catch/stun: ${cdRu.text}`);
  assert.equal(/feint|punish|stun/i.test(cdEn.text), false, `EN cooldown-trap hint must NOT promise feint catch/punish: ${cdEn.text}`);

  // Must honestly explain −8 HP damage reduction, cooldown clearing, and Super charge (+10%)
  assert.ok(/−8\s+HP/.test(cdRu.text) && /перезарядк/i.test(cdRu.text) && /\+10%/.test(cdRu.text) && /Ульт/i.test(cdRu.text),
    `RU cooldown-trap hint must explain −8 HP, cooldown clear, and +10% Super: ${cdRu.text}`);
  assert.ok(cdEn.text.includes('−8 HP') && /cooldown/i.test(cdEn.text) && /\+10%/.test(cdEn.text) && /Super/i.test(cdEn.text),
    `EN cooldown-trap hint must explain −8 HP, cooldown clear, and +10% Super: ${cdEn.text}`);
  assert.equal(/[А-Яа-яЁё]/.test(cdEn.text), false, `EN cooldown-trap hint must have 0 Cyrillic: ${cdEn.text}`);
});

test('Text Clarity T07 (Slice 2): Dark Matt mechanical labels are clear without TS/fighting jargon, canonical without Pocock, EN uses SUPER, hardcore feint has a clear cue, and all Matt Pocock Easter eggs are preserved', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const indexHtml = readFileSync(new URL('index.html', gameDir), 'utf8');

  // 1. Plain mechanical labels (no TS "never" / bare "КД"/"CD" / "Телеграф")
  assert.equal(ru.boss_phase_2_pill, 'ФАЗА 2 · БЕЗ ПОВТОРОВ (перезарядка 1\u00A0ход)');
  assert.equal(en.boss_phase_2_pill, 'PHASE 2 · NO REPEATS (1-turn cooldown)');
  assert.equal(ru.boss_telegraph_eyebrow, '⚡ СЛЕДУЮЩАЯ АТАКА МЭТТА');
  assert.equal(en.boss_telegraph_eyebrow, "⚡ DARK MATT'S NEXT ATTACK");
  assert.ok(indexHtml.includes("⚡ DARK MATT'S NEXT ATTACK"), 'index.html static boss telegraph eyebrow must match EN key');
  assert.equal(/\bnever\b|\bКД\b/i.test(ru.boss_shift_pill_p2), false, `RU boss_shift_pill_p2: ${ru.boss_shift_pill_p2}`);
  assert.equal(/\bnever\b|\bCD\b/i.test(en.boss_shift_pill_p2), false, `EN boss_shift_pill_p2: ${en.boss_shift_pill_p2}`);
  assert.equal(/\bКД\b|телеграф/i.test(ru.boss_controls_tip), false, `RU boss_controls_tip: ${ru.boss_controls_tip}`);
  assert.ok(/перезарядк/i.test(ru.boss_controls_tip) && /Обманк/i.test(ru.boss_controls_tip) && ru.boss_controls_tip.includes('Вайбкод*'), `RU boss_controls_tip must explain guard & cooldown: ${ru.boss_controls_tip}`);
  assert.equal(/\bCDs?\b|telegraph/i.test(en.boss_controls_tip), false, `EN boss_controls_tip: ${en.boss_controls_tip}`);
  assert.ok(/cooldown/i.test(en.boss_controls_tip) && /Feints/i.test(en.boss_controls_tip) && en.boss_controls_tip.includes('Vibecode*'), `EN boss_controls_tip must explain guard & cooldown: ${en.boss_controls_tip}`);
  assert.equal(/\bКД\b|\bnever\b/i.test(ru.boss_move_cd_lock_sub), false);
  assert.equal(/\bCD\b|\bnever\b/i.test(en.boss_move_cd_lock_sub), false);
  assert.equal(/\bКД\b/i.test(ru.boss_move_vibecode_disguised_label), false);
  assert.equal(/\bCD\b/i.test(en.boss_move_vibecode_disguised_label), false);
  assert.equal(/телеграф/i.test(ru.bossEndLoseCause), false);
  assert.equal(/telegraph/i.test(en.bossEndLoseCause), false);

  // 2. Explicit attack name instead of «СРОЧНЫЙ СКОУП-КРИП» & unified SUPER in EN
  assert.equal(/СКОУП-КРИП/i.test(ru.boss_atk_scope_creep_name), false, `RU scope_creep name should not use opaque transliteration: ${ru.boss_atk_scope_creep_name}`);
  assert.ok(en.boss_atk_oauth_curse_name.startsWith('SUPER:'), `EN OAuth Curse must use SUPER (not ULT:): ${en.boss_atk_oauth_curse_name}`);
  assert.equal(/\bULT:/i.test(en.boss_atk_oauth_curse_name), false);

  // 3. Hardcore feint bait (hideSpoilerBadges: true) gives a fair, explicit fakeout cue in RU & EN
  const bossHardcore = {
    _rng: 55,
    seed: 55,
    turn: 5,
    log: [],
    ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }, { hideBadgesFromAct1: true }),
  };
  const feintAtk = BOSS_ATTACKS.find((a) => a.id === 'feint_bait');
  bossHardcore.boss.phase = 2;
  bossHardcore.boss.currentAttack = { ...feintAtk };
  bossHardcore.boss.currentAttackId = feintAtk.id;
  const vmHcRu = getViewModel(bossHardcore, 'ru');
  const vmHcEn = getViewModel(bossHardcore, 'en');
  assert.ok(/дифф пуст|пустой дифф|подставн|жадного удара|ловушк/i.test(vmHcRu.boss.currentAttack.telegraph),
    `RU hardcore feint telegraph must include a readable fakeout cue: ${vmHcRu.boss.currentAttack.telegraph}`);
  assert.ok(/diff is empty|empty diff|greedy swing|fakeout|bait/i.test(vmHcEn.boss.currentAttack.telegraph),
    `EN hardcore feint telegraph must include a readable fakeout cue: ${vmHcEn.boss.currentAttack.telegraph}`);

  // 4. Canonical «Тёмный Мэтт · Автор Правил» / "Dark Matt · The Rulemaker" — NO «Покок» / "Pocock" in diegetic UI/stamps/victory screens
  const diegeticBossKeys = [
    'bossModeBtn',
    'modesBossDesc',
    'boss_modes_title',
    'boss_stamp_ko',
    'bossEndWinTitle',
    'bossEndWinCause',
    'boss_end_sub_win',
    'epilogueEvalGlitchLine',
  ];
  for (const key of diegeticBossKeys) {
    assert.equal(/покок/i.test(ru[key]), false, `RU ${key} must not contain Покок: ${ru[key]}`);
    assert.equal(/pocock/i.test(en[key]), false, `EN ${key} must not contain Pocock: ${en[key]}`);
  }
  assert.ok(ru.bossModeBtn.includes('Тёмный Мэтт · Автор Правил'), `RU bossModeBtn canonical name: ${ru.bossModeBtn}`);
  assert.ok(en.bossModeBtn.includes('Dark Matt · The Rulemaker'), `EN bossModeBtn canonical name: ${en.bossModeBtn}`);
  assert.ok(ru.bossEndWinCause.includes('Тёмный Мэтт · Автор Правил') && /стресс-тест\s*\(eval\)/i.test(ru.bossEndWinCause), `RU bossEndWinCause: ${ru.bossEndWinCause}`);
  assert.ok(en.bossEndWinCause.includes('Dark Matt · The Rulemaker') && /stress-test\s*\(eval\)/i.test(en.bossEndWinCause), `EN bossEndWinCause: ${en.bossEndWinCause}`);

  // 5. All Matt Pocock Easter eggs in Dark Matt's arena are preserved in RU & EN
  assert.ok(ru.boss_atk_vibe_flood_name.includes('ЗАЛП СЛОП-ПУШКИ') && en.boss_atk_vibe_flood_name.includes('SLOP CANNON'));
  assert.ok(ru.boss_whisper_hijack_text.includes('LLM врут постоянно') && en.boss_whisper_hijack_text.includes('LLMs lie all the time'));
  assert.ok(ru.boss_atk_denis_ambush_telegraph.includes('три enum') && en.boss_atk_denis_ambush_telegraph.includes('three enums'));
  assert.ok(ru.boss_mission_intro_text.includes('издержки профессии') && en.boss_mission_intro_text.includes('for my sins'));
  assert.ok(ru.boss_taunt_ko.includes('увлёкся ролью, каюсь') && en.boss_taunt_ko.includes('folly of youth'));
  assert.ok(ru.strips.strip_boss_matt_twist.panels[1].bubbles[0].text.includes('eval') && en.strips.strip_boss_matt_twist.panels[1].bubbles[0].text.includes('eval'));
  assert.ok(ru.strips.strip_boss_matt_twist.panels[2].bubbles[0].text.includes('увидимся в следующем выпуске') && en.strips.strip_boss_matt_twist.panels[2].bubbles[0].text.includes('see you in the next one'));
});

test('Text Clarity T07 (Slice 3): Trophy Board copy, zen_master 0-tornado condition, and 7-day Daily Archive data are synchronized in RU and EN', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  // 1. Persona name synchronized everywhere: Мэтт · Анти-слоп / Matt · Zero Slop
  const mattPersona = PERSONAS.find((p) => p.id === 'matt');
  assert.equal(mattPersona.name, 'Мэтт · Анти-слоп', `scenarios.js PERSONAS matt.name must be synced: ${mattPersona.name}`);
  assert.equal(ru.persona_matt_name, 'Мэтт · Анти-слоп', `RU persona_matt_name: ${ru.persona_matt_name}`);
  assert.equal(en.persona_matt_name, 'Matt · Zero Slop', `EN persona_matt_name: ${en.persona_matt_name}`);
  assert.equal(/Строгий/i.test(ru.trophy_zen_master_reward), false);
  assert.equal(/Strict/i.test(en.trophy_zen_master_reward), false);

  // 2. Setting name synchronized with hideBadgesLabel: «Без ярлыков с Акта 1» / “No symptom badges from Act 1”
  assert.ok(ru.trophy_no_badges_clear_desc.includes(ru.hideBadgesLabel),
    `RU trophy_no_badges_clear_desc must quote exact setting "${ru.hideBadgesLabel}": ${ru.trophy_no_badges_clear_desc}`);
  assert.equal(/Без подсказок/i.test(ru.trophy_no_badges_clear_desc), false);
  assert.ok(en.trophy_no_badges_clear_desc.includes(en.hideBadgesLabel),
    `EN trophy_no_badges_clear_desc must quote exact setting "${en.hideBadgesLabel}": ${en.trophy_no_badges_clear_desc}`);

  // 3. zen_master condition & description agree: strictly requires 0 Tactical Tornado hits on full Campaign win
  assert.equal(/или закрыть все 10 этапов/i.test(ru.trophy_zen_master_desc), false, `RU trophy_zen_master_desc must not be contradictory: ${ru.trophy_zen_master_desc}`);
  assert.equal(/or clear all 10 stages/i.test(en.trophy_zen_master_desc), false, `EN trophy_zen_master_desc must not be contradictory: ${en.trophy_zen_master_desc}`);
  assert.ok(/0\s+Тактических торнадо|без.*торнадо/i.test(ru.trophy_zen_master_desc), `RU trophy_zen_master_desc: ${ru.trophy_zen_master_desc}`);
  assert.ok(/0\s+Tactical Tornado/i.test(en.trophy_zen_master_desc), `EN trophy_zen_master_desc: ${en.trophy_zen_master_desc}`);

  assert.equal(typeof RULES_MOD.evaluateOutcomeTrophies, 'function', 'rules.js must export evaluateOutcomeTrophies');
  const winClean = {
    status: 'won',
    campaign: { practiceMode: false, hardcoreQualified: false, epilogue: { id: 'architect' } },
    trail: { tornadoHits: 0, onTheEdgeCount: 0 },
    rank: { rank: 'A' },
  };
  const winWithTornado = {
    ...winClean,
    trail: { tornadoHits: 1, onTheEdgeCount: 0 },
  };
  const winLateStart = {
    ...winClean,
    campaign: { startStage: 2, hardcoreQualified: false, epilogue: null },
  };
  assert.ok(RULES_MOD.evaluateOutcomeTrophies(winClean).includes('zen_master'), '0-tornado campaign win must award zen_master');
  assert.equal(RULES_MOD.evaluateOutcomeTrophies(winWithTornado).includes('zen_master'), false, 'campaign win with >=1 tornado must NOT award zen_master');
  assert.equal(RULES_MOD.evaluateOutcomeTrophies(winLateStart).includes('zen_master'), false, 'late-stage start win (startStage > 1) must NOT award zen_master');

  // 4. Title-only trophies honestly state Trophy Board titles without fictional profile/Telegram flag/misleading PNG stamp
  for (const id of ['zen_master', 'king_duct_tape', 'no_badges_clear', 'duel_challenger', 's_rank', 'clean_boundary', 'overtime_8', 'architect_pure']) {
    const ruR = ru[`trophy_${id}_reward`];
    const enR = en[`trophy_${id}_reward`];
    assert.ok(/Титул/i.test(ruR) && /Доск[еи] трофеев/i.test(ruR), `RU trophy_${id}_reward must honestly state Trophy Board title: ${ruR}`);
    assert.ok(/Title/i.test(enR) && /Trophy Board/i.test(enR), `EN trophy_${id}_reward must honestly state Trophy Board title: ${enR}`);
    assert.equal(/профил|Telegram|флаг|PNG/i.test(ruR), false, `RU trophy_${id}_reward must not promise fictional rewards: ${ruR}`);
    assert.equal(/profile|Telegram|battle flag|PNG/i.test(enR), false, `EN trophy_${id}_reward must not promise fictional rewards: ${enR}`);
  }
  // Ensure RU TROPHIES fallback objects in scenarios.js don't retain stale strings either
  const zenTr = TROPHIES.find((t) => t.id === 'zen_master');
  const noBadgesTr = TROPHIES.find((t) => t.id === 'no_badges_clear');
  const duelTr = TROPHIES.find((t) => t.id === 'duel_challenger');
  assert.ok(/Титул/i.test(zenTr.reward) && /Доск[еи] трофеев/i.test(zenTr.reward));
  assert.ok(noBadgesTr.desc.includes('Чистый прогон (Тёмный Мэтт)'));
  assert.equal(/Telegram|профил/i.test(`${noBadgesTr.reward} ${duelTr.reward}`), false);

  // 5. 7-day Daily Archive builder exposes date, localized modifier title, and cleared status
  assert.equal(typeof DAILY_MOD.buildDailyArchiveEntries, 'function', 'daily.js must export buildDailyArchiveEntries');
  const played = {
    '2026-01-09': { won: true, moveStrip: '✅✅', peakContextK: 82, tornadoCount: 0, repoHealth: 100 },
    '2026-01-07': { won: false, moveStrip: '✅❌', peakContextK: 150, tornadoCount: 1, repoHealth: 0 },
  };
  const archiveRu = DAILY_MOD.buildDailyArchiveEntries('2026-01-10', played, 'ru', 7);
  const archiveEn = DAILY_MOD.buildDailyArchiveEntries('2026-01-10', played, 'en', 7);
  assert.equal(archiveRu.length, 7);
  assert.equal(archiveEn.length, 7);
  assert.equal(archiveRu[0].dateStr, '2026-01-09');
  assert.equal(archiveRu[0].shortDate, '01-09');
  assert.equal(archiveRu[0].cleared, true);
  assert.equal(archiveRu[0].modifierTitle, getDailyInfo('2026-01-09', 'ru').modifier.title);
  assert.equal(archiveEn[0].modifierTitle, getDailyInfo('2026-01-09', 'en').modifier.title);
  assert.equal(archiveRu[2].dateStr, '2026-01-07');
  assert.equal(archiveRu[2].cleared, false, 'Lost daily attempt must NOT be marked cleared');
  assert.equal(archiveRu[6].dateStr, '2026-01-03');
  assert.equal(archiveRu[6].cleared, false);
  assert.equal(/[А-Яа-яЁё]/.test(JSON.stringify(archiveEn)), false, 'EN archive entries must have 0 Cyrillic');
});

test('Text Clarity T08 (Slice 1): "What\'s up, wizards?" appears exactly once in strip_act2_shift P2, all 4 story comics stay <= 90 chars/bubble without Memento/Yellow Zone/Training Wheels, and strip_boss_matt_twist EN has "Bot\'s your subagent"', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // 1. "What's up, wizards?" / "Ну что, волшебники?" appears EXACTLY ONCE across each entire locale — in strip_act2_shift P2
  const ruWizards = flattenStrings(ru).filter(([, v]) => /волшебник/i.test(v));
  const enWizards = flattenStrings(en).filter(([, v]) => /wizards/i.test(v));
  assert.deepEqual(ruWizards.map(([p]) => p), ['/strips/strip_act2_shift/panels/1/bubbles/0/text'],
    `RU «волшебники» must appear ONLY in strip_act2_shift P2, found: ${JSON.stringify(ruWizards)}`);
  assert.deepEqual(enWizards.map(([p]) => p), ['/strips/strip_act2_shift/panels/1/bubbles/0/text'],
    `EN "wizards" must appear ONLY in strip_act2_shift P2, found: ${JSON.stringify(enWizards)}`);
  assert.ok(ru.strips.strip_act2_shift.panels[1].bubbles[0].text.includes('Ну что, волшебники?'));
  assert.ok(en.strips.strip_act2_shift.panels[1].bubbles[0].text.includes("What's up, wizards?"));

  // 2. strip_act2_shift title drops Avoid "Training Wheels Off" and P3 explicitly names tech debt / техдолг
  assert.equal(/Training Wheels/i.test(en.strips.strip_act2_shift.title), false, `EN strip_act2_shift title must drop Avoid: ${en.strips.strip_act2_shift.title}`);
  const act2P3Ru = ru.strips.strip_act2_shift.panels[2].bubbles.map((b) => b.text).join(' ');
  const act2P3En = en.strips.strip_act2_shift.panels[2].bubbles.map((b) => b.text).join(' ');
  assert.match(act2P3Ru, /техдолг/i, `RU strip_act2_shift P3 must explicitly mention техдолг: ${act2P3Ru}`);
  assert.match(act2P3En, /tech debt|debt tax/i, `EN strip_act2_shift P3 must explicitly mention tech debt: ${act2P3En}`);

  // 3. strip_act3_wayfinder drops insider "Помни" / "Memento" movie reference while explaining /clear amnesia + /wayfinder
  const act3Ru = ru.strips.strip_act3_wayfinder.panels.flatMap((p) => p.bubbles.map((b) => b.text)).join(' ');
  const act3En = en.strips.strip_act3_wayfinder.panels.flatMap((p) => p.bubbles.map((b) => b.text)).join(' ');
  assert.equal(/«Помни»/i.test(act3Ru), false, `RU strip_act3_wayfinder must drop Memento ref: ${act3Ru}`);
  assert.equal(/Memento/i.test(act3En), false, `EN strip_act3_wayfinder must drop Memento ref: ${act3En}`);
  assert.ok(act3Ru.includes('/wayfinder') && act3Ru.includes('/clear'));
  assert.ok(act3En.includes('/wayfinder') && act3En.includes('/clear'));
  assert.match(act3Ru, /можно.*без \/clear/i);
  assert.match(act3En, /can.*without \/clear/i);

  // 4. strip_victory_epilogue drops Avoid "Жёлтая зона" in night_sprinter ending
  const sprinterRu = ru.strips.strip_victory_epilogue.endings.night_sprinter.bubbles.map((b) => b.text).join(' ');
  assert.equal(/жёлт/i.test(sprinterRu), false, `RU night_sprinter ending must use Зона риска, not жёлтая зона: ${sprinterRu}`);
  assert.match(sprinterRu, /Зона риска/i);

  // 5. All bubbles in all 4 story comics strictly <= 90 chars in RU and EN
  for (const sid of ['strip_act2_shift', 'strip_act3_wayfinder', 'strip_friday_boss', 'strip_victory_epilogue']) {
    for (const [loc, dict] of [['ru', ru], ['en', en]]) {
      const strip = dict.strips[sid];
      const allPanels = [...(strip.panels || []), ...Object.values(strip.endings || {})];
      for (const panel of allPanels) {
        for (const b of panel.bubbles || []) {
          assert.ok(b.text.length <= 90, `${loc} ${sid} panel ${panel.num} bubble exceeds 90 chars (${b.text.length}): ${b.text}`);
        }
      }
    }
  }

  // 6. strip_boss_matt_twist P2 EN fixes missing "your" and P3 RU drops calque "в шляпе" and stays <= 90 chars
  assert.match(en.strips.strip_boss_matt_twist.panels[1].bubbles[0].text, /Bot's your subagent\./);
  assert.ok(en.strips.strip_boss_matt_twist.panels[1].bubbles[0].text.length <= 90);
  assert.equal(/в шляпе/i.test(ru.strips.strip_boss_matt_twist.panels[2].bubbles[0].text), false);
  assert.ok(ru.strips.strip_boss_matt_twist.panels[2].bubbles[0].text.length <= 90);
});

test('Text Clarity T08 (Slice 2): Denis hacks/bombs & barks stay <= 45 chars without 17:58 or hydrator-facade repetition, EN stack_tornado_5 uses mortgage, and golden surfaces stay intact', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // 1. 17:58 / 5:58 must not be repeated (at most 1 occurrence: boss_atk_feint_bait_hardcore_name)
  const ru1758 = flattenStrings(ru).filter(([, v]) => /17:58/.test(v));
  const en558 = flattenStrings(en).filter(([, v]) => /5:58/.test(v));
  assert.deepEqual(ru1758.map(([p]) => p), ['/boss_atk_feint_bait_hardcore_name'], `RU 17:58 repeated: ${JSON.stringify(ru1758)}`);
  assert.deepEqual(en558.map(([p]) => p), ['/boss_atk_feint_bait_hardcore_name'], `EN 5:58 repeated: ${JSON.stringify(en558)}`);
  assert.equal(/бродяч/i.test(ru.codex_cards['code-review'].flavor), false);

  // 2. Diversified jargon beyond tired «фасад-гидратор» / hydrator facade
  for (const key of ['midEvent_jargon_burst_text', 'boss_atk_jargon_storm_telegraph', 'sc_pay-3ds-research_mission', 'sc_pay-3ds-research_bark']) {
    assert.equal(/фасад|гидратор/i.test(ru[key]), false, `ru.${key} still recycles фасад/гидратор: ${ru[key]}`);
    assert.equal(/facade|hydrator/i.test(en[key]), false, `en.${key} still recycles facade/hydrator: ${en[key]}`);
  }
  // Golden epilogue fate callback preserved
  assert.match(ru.epilogue_fate_adrenaline_firefighter_bot, /полиморфный фасад/i);
  assert.match(en.epilogue_fate_adrenaline_firefighter_bot, /polymorphic facades/i);

  // 3. EN stack_tornado_5 matches RU mortgage punchline (lease -> mortgage), golden tornado intact
  assert.match(en.stack_tornado_5, /mortgage/i);
  assert.equal(/\blease\b/i.test(en.stack_tornado_5), false);
  assert.match(ru.stack_tornado_5, /ипотек/i);

  // 4. Every bark_* and denisHack_*_bark stays <= 45 chars in RU & EN
  const barkKeys = Object.keys(ru).filter((k) => k.startsWith('bark_') || /^denisHack_.*_bark$/.test(k));
  for (const k of barkKeys) {
    assert.ok(ru[k].length <= 45, `ru.${k} exceeds 45 chars (${ru[k].length}): ${ru[k]}`);
    assert.ok(en[k].length <= 45, `en.${k} exceeds 45 chars (${en[k].length}): ${en[k]}`);
  }

  // 5. Sharp Denis hack barks without clichés or speaker prefixes
  assert.equal(/Денис:/i.test(ru.denisHack_hack_ts_ignore_bark), false);
  assert.equal(/Denis:/i.test(en.denisHack_hack_ts_ignore_bark), false);
  assert.notEqual(ru.denisHack_hack_ts_ignore_bark, 'Типы подождут до понедельника!');
  assert.notEqual(ru.denisHack_hack_make_pretty_bark, 'Зачем гриль? И так ясно!');
  assert.equal(/в шляпе/i.test(ru.bark_close_fallback_3), false);
});

test('Text Clarity T08 (Slice 3): Asymmetric RU/EN Matt Pocock idioms, zero I-wince/Морщусь, enum/as-const restricted to Dark Matt & TS/auth, and RU calques cleaned', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // 1. Asymmetric Matt Pocock idioms: EN preserves originals, RU adapts calques naturally
  assert.match(en.bark_retro_default, /A check can fail/i);
  assert.match(ru.bark_retro_default, /Автопроверка упадёт/i);
  assert.equal(/^Чек упадёт/i.test(ru.bark_retro_default), false);

  assert.match(en.synergy_tdd_seams_bark, /outrunning its headlights/i);
  assert.match(ru.synergy_tdd_seams_bark, /гнать вслепую/i);
  assert.equal(/фары/i.test(ru.synergy_tdd_seams_bark), false);

  assert.match(en.bark_retro_log, /zero sediment/i);
  assert.match(ru.bark_retro_log, /ноль мусора в правилах/i);
  assert.equal(/(?:^|\s)ила(?=\s|[.,!?;:]|$)/i.test(ru.bark_retro_log), false);

  assert.match(en.hint_grill, /Chesterton's fence/i);
  assert.equal(/забор Честертона/i.test(ru.hint_grill), false, `RU hint_grill must replace Chesterton's fence calque: ${ru.hint_grill}`);
  assert.match(ru.hint_grill, /ADR.*смысл решений/i, `RU hint_grill must explain ADR plainly: ${ru.hint_grill}`);
  assert.ok(ru.hint_grill.length <= 110 && en.hint_grill.length <= 110);

  // 2. Zero "I wince" / "Морщусь" anywhere in EN or RU
  const ruWince = flattenStrings(ru).filter(([, v]) => /Морщусь/i.test(v));
  const enWince = flattenStrings(en).filter(([, v]) => /\bI wince\b/i.test(v));
  assert.deepEqual(ruWince, [], `RU must not contain Морщусь: ${JSON.stringify(ruWince)}`);
  assert.deepEqual(enWince, [], `EN must not contain "I wince": ${JSON.stringify(enWince)}`);

  // 3. enum / as const allowed ONLY in Dark Matt boss & TS/auth scenario
  const allowedEnumKeys = new Set([
    '/boss_atk_denis_ambush_telegraph',
    '/boss_taunt_counter_boss_grill_0',
    '/sc_auth-middleware-debt_bark',
  ]);
  for (const [loc, dict] of [['ru', ru], ['en', en]]) {
    const found = flattenStrings(dict)
      .filter(([, v]) => /\benum\b|as const/i.test(v))
      .map(([p]) => p);
    for (const p of found) {
      assert.ok(allowedEnumKeys.has(p), `${loc} ${p} uses enum/as const outside Dark Matt or TS/auth context`);
    }
  }

  // 4. Remaining TXT-24 RU calques & hint_arch Avoid fixed
  assert.equal(/в шляпе/i.test(ru.bark_wayfinder_cleared), false);
  assert.equal(/в шляпе/i.test(ru.epilogue_architect_bark), false);
  assert.equal(/сними жаргон, рынок/i.test(ru.sc_lena_pitch_offrepo_bark || ru['sc_lena-pitch-offrepo_bark']), false);
  assert.equal(/Скип/i.test(ru.denisHack_hack_make_pretty_title), false);
  assert.equal(/Грязное репо/i.test(ru.hint_arch), false);
  assert.equal(/самому/i.test(ru['hint_implement-spec']), false);
});

test('Text Clarity T08 (Slice 4): No unexplained internal terms (tracer-bullet/parent/Red-цикл/in-place), all 9 RU typos fixed, and Free Run/Menu slang & 13 RU<->EN asymmetries resolved', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };
  const allRu = flattenStrings(ru);
  const allEn = flattenStrings(en);

  // 1. No unexplained internal terms: tracer-bullet, родителя/parent /clear, Red-цикл/Red loop/Red repro, правка на месте/in-place fix
  assert.deepEqual(allRu.filter(([, v]) => /tracer-bullet/i.test(v)), []);
  assert.deepEqual(allEn.filter(([, v]) => /tracer-bullet/i.test(v)), []);
  assert.deepEqual(allRu.filter(([, v]) => /\/clear\s+родител/i.test(v)), []);
  assert.deepEqual(allEn.filter(([, v]) => /parent\s+(?:<code>)?\/clear/i.test(v)), []);
  assert.deepEqual(allRu.filter(([, v]) => /Red-цикл/i.test(v)), []);
  assert.deepEqual(allEn.filter(([, v]) => /\bRed\s+(?:loop|repro)\b/i.test(v)), []);
  assert.deepEqual(allRu.filter(([, v]) => /правка на месте/i.test(v)), []);
  assert.deepEqual(allEn.filter(([, v]) => /in-place fix/i.test(v)), []);
  assert.notEqual(ru.stamp_triage_done, 'READY-FOR-AGENT!', 'RU stamp_triage_done must be localized');
  assert.match(ru.wayfinderDestInplace, /\/implement/);
  assert.match(en.wayfinderDestInplace, /\/implement/);

  // 2. All 9 RU typos / grammar / punctuation errors fixed
  assert.deepEqual(allRu.filter(([, v]) => /энтерпразн/i.test(v)), [], 'RU must spell энтерпрайзн*');
  assert.deepEqual(allRu.filter(([, v]) => /до красна/i.test(v)), [], 'RU must spell докрасна');
  assert.deepEqual(allRu.filter(([, v]) => /ляжет чистые/i.test(v)), [], 'RU must say лягут чистые');
  assert.deepEqual(allRu.filter(([, v]) => /прилетел ревью/i.test(v)), []);
  assert.deepEqual(allRu.filter(([, v]) => /пункт назначения это/i.test(v)), []);
  assert.equal(/\.\»$/.test(ru.dailyMod_denis_mud_culprit), false, 'Period must go outside guillemets in RU');
  assert.equal(/\.\»$/.test(ru.dailyMod_no_compact_culprit), false, 'Period must go outside guillemets in RU');
  assert.equal(/жёлт/i.test(ru.epilogue_fate_night_sprinter_bot), false, 'epilogue_fate_night_sprinter_bot must use Зону риска');

  // 3. Free Run / Menu roguelike slang & Telegram leakage in generic web copy fixed
  assert.equal(ru.runChooseNode, 'Выбрать маршрут');
  assert.equal(en.runChooseNode, 'Pick this route');
  assert.match(ru.run_map_intro_day1, /код[ауе]?\s+забега|сид/i);
  assert.equal(/узел|узл/i.test(`${ru.run_map_intro_day1} ${ru.run_map_intro_day} ${ru.run_map_intro_overtime} ${ru.runMapOvertimeTitle}`), false);
  assert.equal(/Telegram/i.test(`${ru.dailyShareTitle} ${ru.dailyShareCopied} ${ru.modesDailyDesc}`), false,
    'Generic share title/copied/Daily desc must not hardcode Telegram');
  assert.equal(ru.modesDailyDesc.includes('{mod}'), false, 'modesDailyDesc must not duplicate {mod} alongside modesDailyMetaMod');
  assert.equal(en.modesDailyDesc.includes('{mod}'), false, 'EN modesDailyDesc must not duplicate {mod} alongside modesDailyMetaMod');
  assert.equal(/автопоказываются/i.test(ru.comicsModalSub), false);
  assert.match(ru.menuResetBtn, /Начать неделю заново/i);
  assert.match(ru.menuResetAllBtn, /трофеи и Кодекс/i);
  assert.match(en.menuResetBtn, /Restart Ship Week/i);
  assert.match(en.menuResetAllBtn, /Trophies & Codex/i);

  // 4. Local RU <-> EN asymmetries resolved
  assert.match(ru.dailyMod_denis_mud_desc, /\+6k\s+к\s+каждому\s+ходу/i);
  assert.match(en.dailyMod_denis_mud_desc, /\+6k\s+every\s+turn/i);
  assert.match(ru.dailyEndCauseDeadline, /Гриле дня/i);
  assert.match(ru['sc_auth-oidc-research-rare_mission'], /Бот выдал/i);
  assert.equal(/я запутался/i.test(ru['sc_auth-oidc-research-rare_mission']), false);
  assert.equal(/колод/i.test(ru.levelsSub), false);
});

test('Text Clarity T08 (Slice 5): TXT-28 scenario editorial risks resolved (Stage 2 Denis tone, non-spoiler /to-tickets notice, plain engineering words instead of WAL/DDL/KYC/ETL/SLA outside jargon blocks)', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // 1. Stage 2 Denis mission line sounds like a dubious suggestion (question), not a system command
  assert.equal(/Жми \/implement/i.test(ru['sc_pay-refunds-triage_mission']), false);
  assert.equal(/Just hit \/implement/i.test(en['sc_pay-refunds-triage_mission']), false);
  assert.ok(ru['sc_pay-refunds-triage_mission'].includes('?'), `RU Stage 2 Denis line should read as a dubious suggestion: ${ru['sc_pay-refunds-triage_mission']}`);
  assert.ok(en['sc_pay-refunds-triage_mission'].includes('?'), `EN Stage 2 Denis line should read as a dubious suggestion: ${en['sc_pay-refunds-triage_mission']}`);
  assert.ok(ru['sc_pay-refunds-triage_mission'].length <= 110 && en['sc_pay-refunds-triage_mission'].length <= 110);

  // 2. /to-tickets decoy notice does not bluntly spoil the trap, and bark_tickets_decoy_1 stays in-character
  assert.equal(/не триажь/i.test(ru.notice_tickets_done_decoy), false);
  assert.equal(/don't triage/i.test(en.notice_tickets_done_decoy), false);
  assert.equal(/по сценарию/i.test(ru.bark_tickets_decoy_1), false);
  assert.equal(/supposed to suggest/i.test(en.bark_tickets_decoy_1), false);
  assert.ok(ru.bark_tickets_decoy_1.length <= 45 && en.bark_tickets_decoy_1.length <= 45);

  // 3. Narrow domain abbreviations WAL/DDL/KYC/ETL/SLA only allowed inside intentional jargon-fog quote/block
  const allowedJargonAbbrKeys = new Set([
    '/sc_db-cdc-research-rare_mission',
    '/sc_db-cdc-research-rare_b2',
  ]);
  for (const [loc, dict] of [['ru', ru], ['en', en]]) {
    const leaks = flattenStrings(dict)
      .filter(([p, v]) => !allowedJargonAbbrKeys.has(p) && /\b(WAL|DDL|KYC|ETL|SLA)\b/.test(v));
    assert.deepEqual(leaks, [], `${loc} leaked WAL/DDL/KYC/ETL/SLA outside jargon blocks: ${JSON.stringify(leaks)}`);
  }
});

// =========================================================================
// Ticket 09 — Final ADR 0004 & GLOSSARY.md Regression Gate
// =========================================================================

test('Text Clarity T09 (Slice 1 — ADR 0004 RU Gender Neutrality): 0 masculine player-addressed forms across 100% of ru.json (all 22+2 audit keys + scenarios.js fallback)', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const scenariosSrc = readFileSync(new URL('scenarios.js', gameDir), 'utf8');

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // Explicit 2nd-person masculine past/adjective/pronoun patterns forbidden anywhere in RU player-facing copy
  const directPlayerMascRe = /(?:^|[\s«„(—–-])(ты\s+[а-яё]+(?:л|лся)|разгребай\s+сам|сам\s+будешь|самому\b|настойчивый|пожаловал|побил\s+вызов|поймал\s+(?:торнадо|мою\s+обманку)|пойман\s+на\s+обманку|повёлся|выжил\s+после|выжил,\s+но|смыл\s+всю|прибил\s+фикстуру|выкинул\s+мои|прошёл\s+капчу|думал,\s+денис|чему\s+научился)(?=[\s.,!?:;»”—–-]|$)/gi;

  const violations = [];
  for (const [ptr, text] of flattenStrings(ru)) {
    const hits = [...text.matchAll(directPlayerMascRe)].map((m) => m[1]);
    if (hits.length > 0) {
      violations.push(`${ptr}: [${hits.join(', ')}] => ${text}`);
    }
  }
  assert.deepEqual(violations, [], `RU gender-neutrality violations:\n${violations.join('\n')}`);

  // Verify the 22 direct + 2 borderline audit keys specifically
  assert.equal(/Выжил после Вайбкода/i.test(ru.trophy_survived_vibecode_title), false);
  assert.equal(/Выжил после Вайбкода/i.test(ru.trophyRewardGoldenLocked), false);
  assert.equal(/Выжил после Вайбкода/i.test(scenariosSrc), false, 'scenarios.js fallback must also drop masculine Выжил после Вайбкода*');
  assert.ok(ru.trophyRewardGoldenLocked.includes(ru.trophy_survived_vibecode_title),
    'trophyRewardGoldenLocked must quote canonical trophy_survived_vibecode_title');
});

test('Text Clarity T09 (Slice 2 — ADR 0004 & GLOSSARY Avoid Gate): 0 forbidden Avoid terms or terminology drift across 100% of RU & EN catalogs', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  const ruAvoidPatterns = [
    /жёлт[а-яё]*\s+(?:зон|стек|перегрев)|почти\s+жёлтый/i,
    /финальн[а-яё]*\s+босс/i,
    /грязн[а-яё]*\s+репо/i,
    /красн[а-яё]*\s+зон/i,
    /баг\s+ии/i,
    /шпаргалк/i,
    /хак-карт/i,
    /карточк[а-яё]*\s+png/i,
    /покок/i,
    /умная\s+рука/i,
    /выбросн/i,
    /авто-скилл/i,
    /спринт\s+скиллов/i,
    /10-уровнев[а-яё]*\s+забег/i,
    /голов[а-яё]*\s+бота/i,
    /окн[а-яё]*\s+токенов/i,
    /баз[а-яё]*\s+знаний/i,
    /зел[её]н[а-яё]*\s+полос/i,
    /спагетти-код/i,
    /языков[а-яё]*\s+барьер/i,
    /ловушк[а-яё]*\s+триажа/i,
    /очк[а-яё]*\s+действия/i,
    /ручн\./i,
    /компресси/i,
    /дефрагментац/i,
    /(?:^|[\s«„(—–-])(?:перк|бафф)(?:[а-яё]*)?(?=[\s.,!?:;»”—–-]|$)/i,
    /проклят[а-яё]*\s+чип/i,
    /фаз[а-яё]*\s+(?:проектирования|кодинга)/i,
    /в\s+шляпе/i,
    /(?:^|[\s«„(—–-])полк[аеиуой](?:ми|х|м)?(?=[\s.,!?:;»”)—–-]|$)/i,
    /(?:^|[\s«„(—–-])(?:шов|шв(?:а|у|ом|е|ы|ов|ам|ами|ах))(?=[\s.,!?:;»”)—–-]|$)/i,
    /(?:^|[\s«„(—–-])срез(?:а|у|ом|е|ы|ов|ам|ами|ах)?(?=[\s.,!?:;»”)—–-]|$)/i,
    /(?:^|[\s«„(—–-])чип(?:а|у|ом|е|ы|ов|ам|ами|ах)?(?=[\s.,!?:;»”)—–-]|$)/i,
  ];

  // Meta-assertion (F13): verify Cyrillic Avoid regexes catch every applicable banned Russian phrase from GLOSSARY.md
  const ruBannedSamples = [
    'Спринт скиллов',
    '10-уровневый забег',
    'Мэтт Покок',
    'голова Бота',
    'окно токенов',
    'база знаний',
    'фаза проектирования',
    'фаза кодинга',
    'зелёная полоса',
    'жёлтый перегрев',
    'красная зона отказа',
    'баг ИИ',
    'очки действия',
    'Авто-скилл',
    'перк',
    'бафф',
    'проклятый чип',
    'компрессия',
    'спагетти-код',
    'Ручн. шаг',
    'языковой барьер',
    'ловушка триажа',
    'финальный босс',
    'грязный репо',
    'карточка PNG',
    'Полка репозитория',
    'Полка',
    'Чип среды',
    'Рисковый чип',
    'шов',
    'швы',
    'срез',
    'срезы',
  ];
  for (const sample of ruBannedSamples) {
    assert.equal(
      ruAvoidPatterns.some((re) => re.test(sample)),
      true,
      `F13 meta-check: ruAvoidPatterns must match banned RU phrase "${sample}"`,
    );
  }

  const enAvoidPatterns = [
    /training\s+wheels/i,
    /training\s+shield/i,
    /manual\s+ci\s+wall/i,
    /\bULT:/,
    /cheat\s*sheet/i,
    /final\s+boss/i,
    /smart\s+skill\s+hand/i,
    /before\s+the\s+red\s+line/i,
    /(?<!matt-?)\bpocock\b/i,
    /\brepo\s+shelf\b/i,
    /\bshelf\b/i,
    /\bretro\s+chips?\b/i,
    /\brisky\s+chips?\b/i,
    /(?<!\{)\bchips?\b(?!\})/i,
  ];

  const ruKeySpecificAvoid = [
    ['/shelfTitle', /кэш/i],
    ['/meterRepoHealth', /стабильност/i],
    ['/meterHours', /ход(?:ы|ов)/i],
  ];

  const collectRuViolations = (catalog) => {
    const out = [];
    for (const [ptr, text] of flattenStrings(catalog)) {
      for (const re of ruAvoidPatterns) {
        const m = text.match(re);
        if (m) out.push(`[RU Avoid] "${m[0]}" at ${ptr}: ${text}`);
      }
      for (const [targetPtr, re] of ruKeySpecificAvoid) {
        if (ptr === targetPtr) {
          const m = text.match(re);
          if (m) out.push(`[RU HUD Avoid] "${m[0]}" at ${ptr}: ${text}`);
        }
      }
      // Every boss/trophy Vibecode mention must keep its asterisk *
      if (/^\/(boss|trophy|strips\/strip_boss)/.test(ptr) && /вайбкод/i.test(text) && !/вайбкод(?:а|у|ом|е| на удачу)?\*/i.test(text)) {
        out.push(`[RU Vibecode* missing *] at ${ptr}: ${text}`);
      }
    }
    return out;
  };

  const violations = [...collectRuViolations(ru)];
  for (const [ptr, text] of flattenStrings(en)) {
    if (/^\/tourSteps(?:V2)?\/\d+\/target$/.test(ptr)) continue; // DOM CSS selector, not player-facing text
    for (const re of enAvoidPatterns) {
      const m = text.match(re);
      if (m) violations.push(`[EN Avoid] "${m[0]}" at ${ptr}: ${text}`);
    }
    if (ptr !== '/comp_jargon-spike_label' && /\bspike\b/i.test(text)) {
      violations.push(`[EN spike jargon] at ${ptr}: ${text}`);
    }
    if (/^\/(boss|trophy|strips\/strip_boss)/.test(ptr) && /vibecode/i.test(text) && !/vibecode\*/i.test(text)) {
      violations.push(`[EN Vibecode* missing *] at ${ptr}: ${text}`);
    }
  }

  assert.deepEqual(violations, [], `ADR 0004 / GLOSSARY Avoid violations:\n${violations.join('\n')}`);

  // F13 catalog-level mutation regression: injecting GLOSSARY.md's verbatim "жёлтый перегрев" into ru.hint_default MUST fail
  const mutatedRuViolations = collectRuViolations({ ...ru, hint_default: 'Осторожно: жёлтый перегрев в Стеке.' });
  assert.ok(
    mutatedRuViolations.some((v) => v.includes('/hint_default')),
    `F13 catalog mutation must catch "жёлтый перегрев" in ru.hint_default, got: ${JSON.stringify(mutatedRuViolations)}`,
  );

  // F13 canonical HUD Avoid mutation regression: context-dependent GLOSSARY.md Avoid substitutions MUST fail on HUD keys
  const mutatedHudViolations = collectRuViolations({
    ...ru,
    shelfTitle: 'Кэш',
    meterRepoHealth: 'Стабильность',
    meterHours: 'Ходы',
  });
  for (const ptr of ['/shelfTitle', '/meterRepoHealth', '/meterHours']) {
    assert.ok(
      mutatedHudViolations.some((v) => v.includes(ptr)),
      `F13 HUD mutation must catch banned substitution at ${ptr}, got: ${JSON.stringify(mutatedHudViolations)}`,
    );
  }

  // Specific consistency assertions from TXT-22
  assert.match(ru.sharePngBtn, /Пропуск релиза/i);
  assert.match(ru.sharePngReady, /Пропуск релиза/i);
  assert.match(ru.sharePngFailed, /Пропуск релиза/i);
  assert.match(ru.duelBannerDaily, /Здоровье репо \{hp\}%/);
  assert.equal(ru.synergyRareBadge, 'Редкая защита');
  assert.equal(/Telegram/i.test(ru.notice_daily_won), false, 'Generic Daily win notice must not hardcode Telegram');
  assert.equal(html.includes('Smart Skill Hand'), false, 'index.html static default must not retain Smart Skill Hand');
  assert.equal(/Cheat Sheet/i.test(html), false, 'index.html static default must not retain Cheat Sheet');
  assert.equal(/Repo Shelf|Retro Chip|Risky Chip/i.test(html), false, 'index.html static default must not retain Repo Shelf / Retro Chip / Risky Chip');

  // ADR 0006: RU Codex preserves parenthetical (seams) & (vertical slices); EN UI preserves native seams & vertical slices
  const ruCodexSeamsText = JSON.stringify([ru.codex_cards['to-spec'], ru.codex_cards.tdd, ru.codex_cards['codebase-design']]);
  const ruCodexSlicesText = JSON.stringify(ru.codex_cards['to-tickets']);
  const enCodexSeamsText = JSON.stringify([en.codex_cards['to-spec'], en.codex_cards.tdd]);
  const enCodexSlicesText = JSON.stringify(en.codex_cards['to-tickets']);
  assert.ok(ruCodexSeamsText.includes('(seams)'), 'RU Skill Codex must preserve parenthetical (seams)');
  assert.ok(ruCodexSlicesText.includes('(vertical slices)'), 'RU Skill Codex must preserve parenthetical (vertical slices)');
  assert.ok(/\bseams?\b/i.test(enCodexSeamsText), 'EN Skill Codex must preserve native seams');
  assert.ok(/\bvertical\s+slices?\b/i.test(enCodexSlicesText), 'EN Skill Codex must preserve native vertical slices');
  assert.equal(ru.shelfTitle, 'Файлы репо');
  assert.equal(en.shelfTitle, 'Repo Files');
  assert.equal(ru.synergyCursedBadge, 'Рисковая защита');
  assert.equal(en.synergyCursedBadge, 'Risky Guardrail');
});

test('Text Clarity T09 (Slice 3 — ADR 0004 Budgets, Abbreviations & TXT-31 Polish): 0 RU dot-abbreviations, strict RU+EN length budgets (bark/stamp <= 45, comic <= 90, mission/hint <= 110), and TXT-31 editorial polish', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // 1. Zero forbidden RU dotted abbreviations across 100% of ru.json
  const ruAbbrRe = /(?:^|[\s(«„—–-])(след|макс|мин|оч|ручн|вм|т\.п|т\.д|т\.е|конт|док|ст|стр|др|пр|гл|см|напр)\./gi;
  const abbrViolations = [];
  for (const [ptr, text] of flattenStrings(ru)) {
    const hits = text.match(ruAbbrRe);
    if (hits) abbrViolations.push(`${ptr}: [${hits.join(', ')}] => ${text}`);
  }
  assert.deepEqual(abbrViolations, [], `RU forbidden dotted abbreviations:\n${abbrViolations.join('\n')}`);

  // 2. Strict length budgets across 100% of BOTH RU and EN catalogs
  const budgetViolations = [];
  for (const [loc, dict] of [['ru', ru], ['en', en]]) {
    for (const [ptr, text] of flattenStrings(dict)) {
      if ((/^\/(stamp_|boss_callout_|boss_stamp_)/.test(ptr) || /_stamp$/.test(ptr)) && text.length > 45) {
        budgetViolations.push(`[${loc}] Stamp > 45 (${text.length}) at ${ptr}: ${text}`);
      }
      if ((/^\/bark_/.test(ptr) || /_bark$/.test(ptr)) && text.length > 45) {
        budgetViolations.push(`[${loc}] Bark > 45 (${text.length}) at ${ptr}: ${text}`);
      }
      if ((/^\/strips\/.*\/bubbles\/\d+\/text$/.test(ptr) || /^\/lessons\/[^/]+\/line\d+$/.test(ptr)) && text.length > 90) {
        budgetViolations.push(`[${loc}] Comic bubble > 90 (${text.length}) at ${ptr}: ${text}`);
      }
      if (/^\/sc_.*_mission$/.test(ptr) && text.length > 110) {
        budgetViolations.push(`[${loc}] Mission > 110 (${text.length}) at ${ptr}: ${text}`);
      }
      if (/^\/(?:hint_|boss_hint_)/.test(ptr) && text.length > 110) {
        budgetViolations.push(`[${loc}] Hint > 110 (${text.length}) at ${ptr}: ${text}`);
      }
    }
  }
  assert.deepEqual(budgetViolations, [], `ADR 0004 length budget violations:\n${budgetViolations.join('\n')}`);

  // 3. TXT-31 minor editorial polish
  assert.match(ru.agents_md_header, /ИИ-агентом.*«Скилл-Гриля»/);
  assert.equal(ru.stamp_friday_boss_cleared, ru.stamp_run_boss_cleared, 'Friday boss cleared stamps should be unified in RU');
  assert.match(en.codex_cards.pr.flavor, /\btea\b/i, 'EN PR flavor matches British Matt tea');
  assert.equal(/\bclick(ed)?\b/i.test(`${en.boss_taunt_vibecode} ${en.boss_end_fact_lose}`), false,
    'Touch-visible boss copy should avoid desktop-only click/clicked');
  const ruAnglicismLeaks = flattenStrings(ru)
    .filter(([p, v]) => /^\/sc_/.test(p) && /(?:стейт|флоу|бэкофф)/i.test(v));
  assert.deepEqual(ruAnglicismLeaks, [], `RU scenario blocks leaked raw anglicisms: ${JSON.stringify(ruAnglicismLeaks)}`);
});

test('Text Clarity T09 (Slice 4 — TXT-29 Hygiene & Dead-Key Gate): 0 dead i18n keys across game/, 0 unused plural.js imports, and cleaned code fallbacks', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const glossarySrc = readFileSync(new URL('../fixtures/glossary.json', import.meta.url), 'utf8');

  // 1. All 12 audit/review dead keys (including F14 shelfChipsTitle) are removed from ru.json, en.json, and test/fixtures/glossary.json
  const removedDeadKeys = [
    'endScrollHint', 'campaignName', 'meterSmartZone', 'synergyTriggeredBadge',
    'modeCampaignBtn', 'modeRunBtn', 'modeRunShort', 'modeDailyBtn',
    'dailyStageLabel', 'dailyModPrefix', 'trophiesBtn', 'shelfChipsTitle',
  ];
  for (const k of removedDeadKeys) {
    assert.equal(k in ru, false, `Dead key ${k} still present in ru.json`);
    assert.equal(k in en, false, `Dead key ${k} still present in en.json`);
    assert.equal(glossarySrc.includes(`"/${k}"`), false, `Dead key /${k} still referenced in test/fixtures/glossary.json`);
  }

  // 2. Automated zero-dead-key gate (F14): derive dynamic keys strictly from exported runtime IDs (no broad wildcards!)
  const codeSources = [
    readFileSync(new URL('../landing.js', gameDir), 'utf8'),
    readFileSync(new URL('index.html', gameDir), 'utf8'),
    readFileSync(new URL('main.js', gameDir), 'utf8'),
    readFileSync(new URL('ui-shared.js', gameDir), 'utf8'),
    readFileSync(new URL('storage.js', gameDir), 'utf8'),
    readFileSync(new URL('disclosures.js', gameDir), 'utf8'),
    readFileSync(new URL('fx-bridge.js', gameDir), 'utf8'),
    readFileSync(new URL('board-ui.js', gameDir), 'utf8'),
    readFileSync(new URL('modals-ui.js', gameDir), 'utf8'),
    readFileSync(new URL('run-map-ui.js', gameDir), 'utf8'),
    readFileSync(new URL('modes-modal-ui.js', gameDir), 'utf8'),
    readFileSync(new URL('end-modal-ui.js', gameDir), 'utf8'),
    readFileSync(new URL('domain-core.js', gameDir), 'utf8'),
    readFileSync(new URL('run.js', gameDir), 'utf8'),
    readFileSync(new URL('daily.js', gameDir), 'utf8'),
    readFileSync(new URL('duels.js', gameDir), 'utf8'),
    readFileSync(new URL('boss.js', gameDir), 'utf8'),
    readFileSync(new URL('hints.js', gameDir), 'utf8'),
    readFileSync(new URL('view-model.js', gameDir), 'utf8'),
    readFileSync(new URL('rules.js', gameDir), 'utf8'),
    readFileSync(new URL('scenarios.js', gameDir), 'utf8'),
    readFileSync(new URL('codex.js', gameDir), 'utf8'),
    readFileSync(new URL('forecast.js', gameDir), 'utf8'),
    readFileSync(new URL('sound-themes.js', gameDir), 'utf8'),
    readFileSync(new URL('guide.js', gameDir), 'utf8'),
    readFileSync(new URL('desk.js', gameDir), 'utf8'),
    readFileSync(new URL('act-one.js', gameDir), 'utf8'),
    readFileSync(new URL('project.js', gameDir), 'utf8'),
    readFileSync(new URL('sources.js', gameDir), 'utf8'),
    readFileSync(new URL('receipts.js', gameDir), 'utf8'),
    readFileSync(new URL('release.js', gameDir), 'utf8'),
    readFileSync(new URL('demo.js', gameDir), 'utf8'),
    readFileSync(new URL('build-graph.js', gameDir), 'utf8'),
    readFileSync(new URL('workshops.js', gameDir), 'utf8'),
    readFileSync(new URL('thursday.js', gameDir), 'utf8'),
    readFileSync(new URL('workshop-ui.js', gameDir), 'utf8'),
    readFileSync(new URL('i18n/index.js', gameDir), 'utf8'),
    readFileSync(new URL('i18n/plural.js', gameDir), 'utf8'),
  ].join('\n');

  const allowedDynamicKeys = new Set();
  const add = (k) => allowedDynamicKeys.add(k);

  // Derive desk copy from actual frame variants, including saves without a full log.
  for (let day = 0; day < 5; day++) add(`deskDay${day}`);
  const deskLog = ['grill', 'triage', 'diagnose', 'prototype', 'grill-me', 'arch', 'wayfinder', 'wizard', 'review_fix']
    .map((action, index) => ({ action, ok: true, stageNum: index + 1 }));
  for (const state of [{}, { runLog: deskLog, trail: { archRefactors: 1 } }, { trail: { unresolvedDebt: 1 } }]) {
    for (const story of deskFrame(state, 10).stories) {
      add(`desk${story}`);
      add(`desk${story}Title`);
    }
  }

  for (const [group, ids] of Object.entries(groups)) {
    add(`book_${group}`);
    for (const axis of ['When', 'Result', 'Limits']) {
      add(`book${axis}`);
      for (const id of ids) add(`compare_${id}_${axis}`);
    }
  }
  for (const id of pilot) add(`bookUsed_${id}`);
  for (const name of ['Prep', 'Reproduce', 'Fix', 'Test', 'Interview', 'Map', 'Branches', 'Plan', 'Direct', 'Spec', 'Tickets', 'Scope', 'Build']) {
    add(`book${name}`);
    add(`book${name}Done`);
  }

  // Action, learn, hint & debrief keys derived from SKILLS + cascade-only + retro
  for (const part of reportParts) add('send_'+part);
  for (const key of [...sites,...Object.keys(rights)]) add('auth_'+key);
  for (const op of Object.keys(rights.admin)) add('authAction_'+op);
  for (const [id,choices] of Object.entries(billingOptions)) {
    if (!id.startsWith('wayfinder_pick_')) continue;
    add('billQ_'+id.slice('wayfinder_pick_'.length));
    for (const choice of choices) add('billA_'+choice);
  }
  for (const part of Object.keys(packageSizes)) add('kit_'+part);
  for (const question of churnQuestions) add('survey_'+question);
  for (const check of ['control','conversion','revenue','renewals']) add('pitchCheck_'+check);
  for (let stage=1;stage<=9;stage++) add('rel_'+stage);
  for (const id of ['billing','access','api','confirmation','visibility','audience']) add('relQ_'+id);
  for (const target of ['pilot','draft','expand','all']) {
    add('relAsk_'+target);
    add('relAnswer_'+target);
  }
  for (const id of ['demo','pilot','expand']) add('relScope_'+id);
  for (const id of ['short','request','cancel','retry','confirm']) add('relTrial_'+id);
  for (const id of ['buyer','events','partner','analytics','refund']) add('relScene_'+id);
  for (const id of ['warning','integration']) add('relBlock_'+id);
  const skillActionIds = [...Object.keys(SKILLS), 'deliver-plan', 'await-reply','begin-demo','limit-demo','record-blocker'];
  const cascadeAndExtraIds = [...CODEX_MOD.CASCADE_ONLY_SKILL_IDS, 'retro'];
  for (const id of [...skillActionIds, ...cascadeAndExtraIds]) {
    add(`act_${id}_cmd`);
    add(`act_${id}_ru`);
    add(`act_${id}_focus`);
    add(`learn_${id}_when`);
    add(`learn_${id}_not`);
    add(`debrief_cmd_${id}`);
  }
  for (const id of ['retro-a', 'retro-b', 'retro-c', 'retro-log', 'retro_skip']) add(`act_${id}_short`);
  for (const id of skillActionIds) {
    add(`hint_${id}`);
    add(`hint_l1_${id}`);
  }
  add('hint_grill-me_off_repo');
  add('hint_default');
  add('hint_l1_grill-me_off_repo');
  add('hint_l1_default');

  // Acts
  for (const a of ACTS) {
    add(`act_${a.id}_title`);
    add(`act_${a.id}_subtitle`);
    add(`act_${a.id}_days`);
  }
  // Scenarios
  for (const sc of SCENARIO_POOL) {
    add(`sc_${sc.id}_title`);
    add(`sc_${sc.id}_mission`);
    add(`sc_${sc.id}_bark`);
    add(`sc_${sc.id}_arch`);
    const blocks = Array.isArray(sc.stackBlocks) ? sc.stackBlocks.length : 0;
    for (let i = 1; i <= blocks; i += 1) add(`sc_${sc.id}_b${i}`);
    const wfTickets = (sc.wayfinder && Array.isArray(sc.wayfinder.tickets)) ? sc.wayfinder.tickets : [];
    for (let i = 1; i <= wfTickets.length; i += 1) {
      add(`sc_${sc.id}_wf_${i}`);
      add(`sc_${sc.id}_wf_${i}_out`);
    }
    for (const tk of wfTickets) {
      if (tk && tk.titleKey) add(`${tk.titleKey}_out`);
    }
  }
  // Stage slots & domains
  for (const sl of STAGE_SLOTS) add(`slot_${sl.id}_day`);
  for (const domId of Object.keys(DOMAINS)) {
    add(`domain_${domId}`);
    for (const artKey of SHELF_PREVIEW_ARTIFACTS) add(`shelf_prev_dom_${domId}_${artKey}`);
    for (const cKind of DOMAIN_CONFLICT_KINDS) add(`conflict_dom_${domId}_${cKind}`);
  }
  for (const artKey of SHELF_PREVIEW_ARTIFACTS) add(`shelf_role_${artKey}`);
  for (const [scId, arts] of Object.entries(CURATED_SHELF_PREVIEW_OVERRIDES)) {
    for (const artKey of arts) add(`shelf_prev_sc_${scId}_${artKey}`);
  }
  // Retro Chips / Synergies + Ship Week v2 5 Campaign Env Guardrails
  for (const u of RETRO_UPGRADES) {
    add(`synergy_${u.id}_name`);
    add(`synergy_${u.id}_effect`);
    add(`synergy_${u.id}_bark`);
  }
  for (const id of GAME_RULES.CAMPAIGN_RETRO_GUARDRAIL_IDS) {
    add(`campaign_guardrail_${id}_name`);
    add(`campaign_guardrail_${id}_effect`);
    add(`campaign_guardrail_${id}_principle`);
    add(`campaign_guardrail_${id}_bark`);
    add(`campaign_guardrail_${id}_toast`);
    add(`shelf_role_guardrail_${id}`);
    add(`shelf_prev_guardrail_${id}`);
  }
  // Mid-stage events, complications, Lena caprices, Denis hacks
  for (const evId of Object.keys(MID_STAGE_EVENTS)) {
    add(`midEvent_${evId}_title`);
    add(`midEvent_${evId}_text`);
    add(`midEvent_${evId}_bark`);
  }
  for (const c of COMPLICATIONS) add(`comp_${c.id}_label`);
  for (const cap of LENA_CAPRICES) {
    add(`caprice_${cap.id}_title`);
    add(`caprice_${cap.id}_desc`);
    add(`caprice_${cap.id}_desc_score_only`);
  }
  for (const h of DENIS_HACKS) {
    for (const suf of ['cmd', 'title', 'costText', 'bombLabel', 'bombDesc', 'bark']) add(`denisHack_${h.id}_${suf}`);
  }
  const toList = (col) => (Array.isArray(col) ? col : Object.values(col || {}));
  // Epilogue archetypes & cast fates
  for (const ep of toList(EPILOGUE_ARCHETYPES)) {
    for (const suf of ['title', 'badge', 'summary', 'summary_no_tornado', 'bark']) add(`epilogue_${ep.id}_${suf}`);
    for (const ch of ['lena', 'denis', 'bot', 'matt']) add(`epilogue_fate_${ep.id}_${ch}`);
    add(`boss_archetype_${ep.id}`);
  }
  // Personas, Free Run nodes & days, Daily modifiers, Trophies
  for (const p of toList(PERSONAS)) {
    for (const suf of ['name', 'role', 'unlockHint', 'bonus', 'tradeoff']) add(`persona_${p.id}_${suf}`);
  }
  for (const nId of Object.keys(RUN_NODE_TYPES)) {
    add(`runNode_${nId}`);
    for (const suf of ['title', 'subtitle', 'riskLabel', 'rewardLabel']) add(`runNode_${nId}_${suf}`);
  }
  for (let d = 1; d <= 5; d += 1) add(`runDay_${d}`);
  for (const mod of toList(DAILY_MODIFIERS)) {
    for (const suf of ['title', 'desc', 'culprit']) add(`dailyMod_${mod.id}_${suf}`);
  }
  for (const tr of toList(TROPHIES)) {
    for (const suf of ['title', 'desc', 'reward']) add(`trophy_${tr.id}_${suf}`);
  }
  // Boss attacks & moves
  for (const atk of toList(BOSS_ATTACKS)) {
    for (const suf of ['name', 'badge', 'telegraph']) add(`boss_atk_${atk.id}_${suf}`);
  }
  for (const mvId of Object.keys(BOSS_MOVES)) {
    for (const suf of ['cmd', 'label', 'counter_label', 'sub', 'flavor', 'callout', 'tag']) add(`boss_move_${mvId}_${suf}`);
  }
  // Exact runtime-enumerated small lookup tables
  for (const dId of ['grill-vs-docs', 'risk-vs-clear', 'debt-vs-speed', 'serial-vs-parallel']) {
    add(`dilemma_${dId}_title`);
    add(`dilemma_${dId}_summary`);
  }
  for (const cid of ['quick_clear', 'auto_wizard', 'async_senior', 'monorepo_steroids', 'subagent_pool', 'handoff_relay', 'smart_compact', 'blitz_grill', 'deep_modules']) {
    add(`synergy_${cid}_ot6_note`);
  }
  for (const cid of ['yolo_deploy', 'monorepo_steroids', 'async_senior', 'iron_lint', 'hotfix_gremlin', 'blitz_grill', 'glass_cannon_tdd']) {
    add(`synergy_${cid}_benefit`);
    add(`synergy_${cid}_tradeoff`);
  }
  for (const twId of ['audit_crunch', 'zero_hour_lock', 'hot_context']) {
    for (const suf of ['title', 'desc', 'reward', 'mod']) add(`ot_twist_${twId}_${suf}`);
  }
  for (const sp of ['matt', 'bot', 'lena', 'denis']) add(`speaker_${sp}`);
  for (const jitId of ['first_night_shift', 'first_clear_prompt', 'first_auto_skill_cascade', 'first_risk_zone', 'first_retro', 'act2_no_badges']) {
    add(`jit_${jitId}`);
    add(`jit_${jitId}_tag`);
  }
  for (let i = 0; i < 7; i += 1) add(`stack_tornado_${i}`);

  // Structured top-level objects accessed via getLocaleEntry/pack + explicit shared metadata keys
  const allowedStructuredOrMeta = new Set([
    'titleEn', 'strips', 'lessons', 'codex_categories', 'codex_cards', 'codex_boundaries', 'codex_symptom_chips', 'plan_patterns',
  ]);

  // Keys whose JS/HTML references were removed in #37 and whose JSON deletion is delegated to #38 (parallel file split)
  const pendingIssue38KeyDeletion = new Set([
    'wayfinderChoiceHelpBody',
    'wfNoBonus',
    'wfHelpTitle',
    'guideRouteBugPathV2',
    'guideRulesS5Li3V2',
    'guideRulesS4Li4V2',
    'core_trail_debt_echo_bug',
    'meterHoursStage',
    'cardStageFx_s10_wf_visibility',
    'glossaryChoiceHelpBodyV2',
  ]);

  const findDeadKeys = (catalog) => {
    const dead = [];
    for (const k of Object.keys(catalog)) {
      if (allowedStructuredOrMeta.has(k)) continue;
      if (allowedDynamicKeys.has(k)) continue;
      if (pendingIssue38KeyDeletion.has(k)) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const literalUse = new RegExp(`['"\`]${escaped}['"\`]`).test(codeSources)
        || new RegExp(`data-i18n(?:-[a-z]+)?="${escaped}"`).test(codeSources);
      if (literalUse) continue;
      dead.push(k);
    }
    return dead;
  };

  assert.deepEqual(findDeadKeys(ru), [], `Orphaned / dead i18n keys found in ru.json: ${findDeadKeys(ru).join(', ')}`);
  assert.deepEqual(findDeadKeys(en), [], `Orphaned / dead i18n keys found in en.json: ${findDeadKeys(en).join(', ')}`);

  // Negative fixture test (F14): injected orphan keys matching old wildcards & out-of-range scenario blocks MUST be caught!
  const orphanFixture = {
    ...ru,
    hint_removed_card: 'orphan hint',
    act_deleted_cmd: '/deleted',
    shelfChipsTitle: 'orphan',
    'sc_pay-checkout-setup_b5': 'orphan out-of-range scenario block',
  };
  const caughtOrphans = findDeadKeys(orphanFixture);
  assert.ok(caughtOrphans.includes('hint_removed_card'), `F14 negative fixture must catch hint_removed_card, got: ${caughtOrphans}`);
  assert.ok(caughtOrphans.includes('act_deleted_cmd'), `F14 negative fixture must catch act_deleted_cmd, got: ${caughtOrphans}`);
  assert.ok(caughtOrphans.includes('shelfChipsTitle'), `F14 negative fixture must catch shelfChipsTitle, got: ${caughtOrphans}`);
  assert.ok(
    caughtOrphans.includes('sc_pay-checkout-setup_b5'),
    `F14 negative fixture must catch out-of-range sc_pay-checkout-setup_b5, got: ${caughtOrphans}`,
  );

  // 3. Zero unused plural.js imports across view-model.js, forecast.js, and extracted UI modules
  for (const rel of ['view-model.js', 'forecast.js', 'board-ui.js', 'disclosures.js', 'modals-ui.js', 'modes-modal-ui.js', 'end-modal-ui.js', 'run-map-ui.js']) {
    const src = readFileSync(new URL(rel, gameDir), 'utf8');
    const m = src.match(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/i18n\/plural\.js['"]/);
    assert.ok(m, `${rel} must import from ./i18n/plural.js`);
    const syms = m[1].split(',').map((s) => s.trim()).filter(Boolean);
    const unused = syms.filter((sym) => (src.match(new RegExp(`\\b${sym}\\b`, 'g')) || []).length <= 1);
    assert.deepEqual(unused, [], `Unused plural.js imports in ${rel}: ${unused.join(', ')}`);
  }

  // 4. Stale RU/EN fallbacks cleaned in UI modules, index.html, and scenarios.js
  const uiCombinedSrc = ['main.js', 'ui-shared.js', 'disclosures.js']
    .map((f) => readFileSync(new URL(f, gameDir), 'utf8'))
    .join('\n');
  const htmlSrc = readFileSync(new URL('index.html', gameDir), 'utf8');
  const scenariosSrc = readFileSync(new URL('scenarios.js', gameDir), 'utf8');
  assert.equal(/name:\s*'(?:Мэтт|Бот|Лена|Денис)'/.test(uiCombinedSrc), false, 'SPEAKER_COLORS must not keep unused RU name fields');
  assert.equal(/title:\s*'1\. Скиллы и кнопка/.test(uiCombinedSrc), false, 'getTourSteps() fallback must not keep stale RU steps');
  assert.equal(/title:\s*'1\. Skills & the/.test(uiCombinedSrc), false, 'getTourSteps() must not duplicate hardcoded EN tourSteps from en.json');
  assert.ok(htmlSrc.includes(en.codexModelInvokedNote), 'index.html codexModelInvokedNote static EN must match en.json');
  assert.ok(htmlSrc.includes(en.guideRulesS3Li6), 'index.html guideRulesS3Li6 static EN must match en.json');
  assert.ok(htmlSrc.includes(en.guideRulesS4Li4), 'index.html guideRulesS4Li4 static EN must match en.json');
  assert.equal(/(?:до красна|жёлтую зону|почти жёлтый|В жёлтой зоне|75% HP|фасад-гидратор)/i.test(scenariosSrc), false,
    'scenarios.js fallbacks must not contain stale typos, Avoid terms, or 75% HP');
});

test('Text Clarity T09 (Slice 5 — TXT-30 Typography Gate): NBSP in RU numeric pairs, unified EN apostrophe policy', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };

  // 1. Every RU number+unit pair uses non-breaking space (\u00A0), never a plain breaking space
  const ruNumUnitPlainSpaceRe = /(\d+(?:\.\d+)?|\{(?:dmg|hp|score|target|my|n|cur|total|count|minK|hours|moves|days)\}) (ч(?=\b|[^а-яА-ЯёЁ])|час(?:а|ов)?|мин(?=\b|[^а-яА-ЯёЁ])|дн(?:я|ей)|день|ход(?:а|ов)?|тикет(?:а|ов)?|чип(?:а|ов)?|блок(?:а|ов)?|шаг(?:а|ов)?|очк(?:а|ов)|очко|раз(?:а)?|развилк(?:а|и)|развилок|ветк(?:а|и)|веток|модул(?:ь|я|ей)|файл(?:а|ов)?|этап(?:а|ов)?|слот(?:а|ов)?|ошибк(?:а|и)|ошибок|баг(?:а|ов)?|босс(?:а|ов)?|комбо|контр(?:а|ов)?|HP)/gi;
  const ruNbspViolations = [];
  let ruNbspStrings = 0;
  for (const [ptr, text] of flattenStrings(ru)) {
    if (text.includes('\u00A0')) ruNbspStrings++;
    const hits = text.match(ruNumUnitPlainSpaceRe);
    if (hits) ruNbspViolations.push(`${ptr}: [${hits.join(', ')}] => ${text}`);
  }
  assert.deepEqual(ruNbspViolations, [], `RU numeric+unit pairs missing NBSP (\\u00A0):\n${ruNbspViolations.join('\n')}`);
  assert.ok(ruNbspStrings >= 75, `Expected >= 75 RU strings with NBSP, got ${ruNbspStrings}`);

  // 2. Unified EN apostrophe rule: 100% straight ASCII apostrophe ('), 0 curly ’ (\u2019), documented in narrative.md
  const enCurlyApos = flattenStrings(en).filter(([, v]) => v.includes('\u2019'));
  assert.deepEqual(enCurlyApos, [], `EN must use uniform straight ASCII apostrophe ('): ${JSON.stringify(enCurlyApos)}`);
});

test('Orca Review F2 & F3: carried unresolvedDebt reports [Standards] debt cause, and Tornado recovery respects no_compact & Day/Night Shift with zero-penalty execution', () => {
  const { api } = loadKernel();

  // --- F2: Seed 6, clean 30k Stack, GLOSSARY.md present, 95% Repo Health, 1 carried unresolvedDebt (roguelite_v1) ---
  jumpRogueliteStage(api, 6, 7); // roguelite_v1 Stage 8
  const stF2 = api.state();
  stF2.shelf.glossary = true;
  stF2.shelf.archDebtCleared = false;
  stF2.shelf.retroChips = [];
  stF2.shelf.denisBombs = [];
  stF2.trail.unresolvedDebt = 1;
  stF2.repoHealth = 95;
  stF2.hoursLeft = 10;
  stF2.stack = [{ id: 'clean-30k', kind: 'task', msgKey: 'stack_grill_done', tokensK: 30, noise: false, ephemeral: true }];
  stF2.contextK = 30;
  stF2.mission.tutorial = false;
  stF2.mission.mudDebt = false;
  stF2.mission.archRefactored = false;
  stF2.mission.multiTicket = false;
  stF2.mission.bugOnly = false;
  stF2.mission.offRepo = false;
  stF2.mission.jargonFog = false;
  stF2.mission.jargonCleared = true;
  stF2.mission.backlogChaos = false;
  stF2.mission.triaged = true;
  stF2.mission.bugActive = false;
  stF2.mission.bugFixed = true;
  stF2.mission.externalUnknown = false;
  stF2.mission.researched = true;
  stF2.mission.stakeholderBlocked = false;
  stF2.mission.questionnaireDone = true;
  stF2.mission.epicScale = false;
  stF2.mission.wayfound = true;
  stF2.mission.uiFog = false;
  stF2.mission.prototypeReturned = true;
  stF2.mission.humanWall = false;
  stF2.mission.wizardDone = true;
  stF2.mission.handoffExternal = false;
  stF2.mission.handoffExternalDone = true;
  stF2.mission.grilled = true;
  stF2.mission.grillSource = 'shelf';
  stF2.mission.windowCompacted = false;
  stF2.mission.specCompacted = false;
  stF2.mission.reviewBouncedOnce = false;
  stF2.mission.subagentReviewed = false;
  api.restore(stF2);

  assert.equal(getReviewRisk(api.state(), 'implement'), 18, 'F2: carried unresolvedDebt must yield 18% Standards risk on clean 30k /implement');
  assert.equal(classifyReviewDefect(api.state()), 'standards', 'F2: classifyReviewDefect must classify carried unresolvedDebt as standards');

  // Force deterministic bounce on seed 6 with clean 30k Stack, 95% HP, and 1 carried unresolvedDebt
  let bounced = false;
  for (let t = 0; t < 60; t += 1) {
    const attempt = structuredClone(stF2);
    attempt.turn = t;
    api.restore(attempt);
    api.step('implement');
    if (api.state().lastNotice === 'reviewDefectChoice') {
      bounced = true;
      break;
    }
  }
  assert.equal(bounced, true, 'F2: clean 30k + 95% HP + 1 carried unresolvedDebt must trigger reviewDefectChoice');
  const vmF2Ru = getViewModel(api.state(), 'ru');
  const vmF2En = getViewModel(api.state(), 'en');
  assert.equal(vmF2En.mission.pendingReviewChoice.vector, 'Standards', 'F2: bounce vector must be Standards');
  assert.equal(vmF2En.feedback.consequence.includes('< 55%'), false, `F2: EN bounce must NOT claim < 55% Repo Health: ${vmF2En.feedback.consequence}`);
  assert.equal(vmF2Ru.feedback.consequence.includes('< 55%'), false, `F2: RU bounce must NOT claim < 55% Repo Health: ${vmF2Ru.feedback.consequence}`);
  assert.match(vmF2En.feedback.consequence, /debt|mud|architecture|refactor/i, `F2: EN bounce must cite debt cause: ${vmF2En.feedback.consequence}`);
  assert.match(vmF2Ru.feedback.consequence, /долг|техдолг|архитектур|грязи/i, `F2: RU bounce must cite debt cause: ${vmF2Ru.feedback.consequence}`);

  // --- F3 helper: execute EVERY recovery move (/clear or /compact) named in the notice and assert ok=true & zero HP loss ---
  const verifyEveryNamedRecoverySafe = (postTornadoState, label) => {
    const ruMsg = getViewModel(postTornadoState, 'ru').feedback.consequence;
    const enMsg = getViewModel(postTornadoState, 'en').feedback.consequence;
    const ruMoves = [...new Set((ruMsg.match(/\/(?:clear|compact)\b/g) || []).map((m) => m.slice(1)))];
    const enMoves = [...new Set((enMsg.match(/\/(?:clear|compact)\b/g) || []).map((m) => m.slice(1)))];
    assert.deepEqual(ruMoves.sort(), enMoves.sort(), `${label}: RU and EN tornado notices must name the same recovery moves (${ruMsg} | ${enMsg})`);
    assert.ok(enMoves.length >= 1, `${label}: tornado notice must name at least one recovery move (${enMsg})`);
    for (const moveId of enMoves) {
      api.restore(structuredClone(postTornadoState));
      const hpBefore = api.state().repoHealth;
      const legalIds = api.legalActions().map((a) => a.id);
      assert.ok(legalIds.includes(moveId), `${label}: named recovery /${moveId} must be legal (${enMsg})`);
      api.step(moveId);
      assert.equal(api.state().ok, true, `${label}: executing named recovery /${moveId} must succeed (got ${api.state().lastNotice})`);
      assert.equal(api.state().repoHealth, hpBefore, `${label}: executing named recovery /${moveId} must incur zero HP penalty`);
    }
    return { ruMsg, enMsg, moves: enMoves };
  };

  // --- F3A: Daily Grill 2026-12-01 (no_compact modifier, no Stack-only plan) must ONLY recommend /clear, and /clear has zero penalty ---
  startDaily(api, '2026-12-01');
  const stDaily = api.state();
  assert.equal(stDaily.daily.modifier.id, 'no_compact', 'F3A: 2026-12-01 Daily Grill must have no_compact modifier');
  stDaily.stack = [{ id: 'daily-144k', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 144, noise: true, ephemeral: true }];
  stDaily.contextK = 144;
  stDaily.repoHealth = 90;
  stDaily.hoursLeft = 10;
  api.restore(stDaily);
  const dailyMove = api.legalActions().find((a) => !['clear', 'compact', 'handoff', 'subagent', 'wait'].includes(a.id))?.id || 'arch';
  api.step(dailyMove);
  assert.equal(api.state().lastNotice, 'tacticalTornado', 'F3A: move at 144k must trigger Tornado');
  const f3a = verifyEveryNamedRecoverySafe(api.state(), 'F3A no_compact');
  assert.deepEqual(f3a.moves, ['clear'], `F3A: no_compact Daily tornado must recommend ONLY /clear: ${f3a.enMsg}`);

  // --- F3B: Day Shift on Stage 4+ (with /compact unlocked) recommends ONLY /compact (never /clear), and /compact succeeds with zero penalty ---
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 Day Shift (hasOpenWork === true)
  const stDay = api.state();
  stDay.stack = [{ id: 'day-140k', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 140, noise: true, ephemeral: true }];
  stDay.contextK = 140;
  stDay.repoHealth = 90;
  stDay.hoursLeft = 10;
  api.restore(stDay);
  const dayMove = api.legalActions().find((a) => ['grill', 'prototype', 'to-spec'].includes(a.id))?.id || 'grill';
  api.step(dayMove);
  assert.equal(api.state().lastNotice, 'tacticalTornado');
  const f3b = verifyEveryNamedRecoverySafe(api.state(), 'F3B Day Shift');
  assert.deepEqual(f3b.moves, ['compact'], `F3B: Day Shift tornado with /compact unlocked must recommend ONLY /compact: ${f3b.enMsg}`);

  // --- F3C: Night Shift (roguelite_v1 Stage 6 seed 11 after arch -> grill, !hasOpenWork) must recommend ONLY /clear (NOT /compact), and /clear succeeds with zero penalty ---
  jumpRogueliteStage(api, 11, 5); // roguelite_v1 Stage 6
  api.step('arch');
  api.step('grill');
  const stNight = api.state();
  assert.equal(hasOpenWork(stNight), false, 'F3C: Stage 6 after arch -> grill must be in Night Shift (!hasOpenWork)');
  stNight.stack.push({ id: 'night-pad', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: Math.max(0, 140 - stNight.contextK), noise: true, ephemeral: true });
  stNight.contextK = stNight.stack.reduce((s, b) => s + b.tokensK, 0);
  stNight.repoHealth = 90;
  stNight.hoursLeft = 8;
  api.restore(stNight);
  api.step('implement');
  assert.equal(api.state().lastNotice, 'tacticalTornado', 'F3C: /implement past 145k in Night Shift must trigger Tornado');
  const f3c = verifyEveryNamedRecoverySafe(api.state(), 'F3C Night Shift');
  assert.deepEqual(f3c.moves, ['clear'], `F3C: Night Shift tornado must recommend ONLY /clear: ${f3c.enMsg}`);

  // --- F3D: roguelite_v1 Stage 8 seed 1 (grill-me -> questionnaire -> implement past 145k, Stack-only plan + tdd_seams shield) must recommend ONLY /compact and preserve plan & full HP ---
  jumpRogueliteStage(api, 1, 7, { preloadChips: true }); // roguelite_v1 Stage 8 seed 1
  const stF3dInit = api.state();
  stF3dInit.shelf.retroChips = ['tdd_seams'];
  api.restore(stF3dInit);
  assert.equal(api.step('grill-me'), true, 'F3D: grill-me must be legal on Stage 8 seed 1');
  assert.equal(api.step('questionnaire'), true, 'F3D: questionnaire must be legal on Stage 8 seed 1');
  const padF3d = api.state();
  padF3d.mission.jargonFog = false;
  padF3d.mission.jargonCleared = true;
  if (padF3d.contextK < 140) {
    padF3d.stack.push({ id: 'f3d-pad', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 140 - padF3d.contextK, noise: true, ephemeral: true });
    padF3d.contextK = padF3d.stack.reduce((s, b) => s + b.tokensK, 0);
  }
  api.restore(padF3d);
  const hpBeforeF3d = api.state().repoHealth;
  assert.equal(api.step('implement'), true, 'F3D: implement must be legal on Stage 8 seed 1');
  const stF3d = api.state();
  assert.equal(stF3d.lastNotice, 'tacticalTornado', 'F3D: Stage 8 seed 1 sequence must trigger shielded Tactical Tornado');
  assert.equal(stF3d.repoHealth, hpBeforeF3d, `F3D: /tdd Seams shield must retain ${hpBeforeF3d} HP with 0 Tornado damage`);
  const f3d = verifyEveryNamedRecoverySafe(stF3d, 'F3D Stage 8 seed 1 Stack-only plan');
  assert.deepEqual(f3d.moves, ['compact'], `F3D: Shielded Stack-only tornado must recommend ONLY /compact (never damaging /clear): ${f3d.enMsg}`);
  assert.equal(api.state().mission.grilled, true, 'F3D: executing recommended /compact preserves Stack-only /grill-me plan');

  // --- F3E: no_compact Daily Grill with Stack-only /grill-me (!canSuggestCompact && clearWipesPlan) discloses that /clear wipes /grill-me and costs Repo Health ---
  startDaily(api, '2026-12-01');
  const stF3e = api.state();
  stF3e.mission.grilled = true;
  stF3e.mission.grillSource = 'stack';
  stF3e.shelf.spec = false;
  stF3e.stack = [{ id: 'daily-wipe-144k', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 144, noise: true, ephemeral: true }];
  stF3e.contextK = 144;
  stF3e.repoHealth = 90;
  stF3e.hoursLeft = 10;
  api.restore(stF3e);
  const f3eMove = api.legalActions().find((a) => !['clear', 'compact', 'handoff', 'subagent', 'wait'].includes(a.id))?.id || 'arch';
  api.step(f3eMove);
  assert.equal(api.state().lastNotice, 'tacticalTornado');
  const f3eRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const f3eEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.equal(f3eRu.includes('/compact'), false, `F3E: no_compact wipe notice must not suggest /compact (RU): ${f3eRu}`);
  assert.equal(f3eEn.includes('/compact'), false, `F3E: no_compact wipe notice must not suggest /compact (EN): ${f3eEn}`);
  assert.match(f3eEn, /wipes.*\/grill-me.*Repo Health/i, `F3E: EN wipe notice must disclose /clear cost: ${f3eEn}`);
  assert.match(f3eRu, /сотрёт.*\/grill-me.*Здоровье репо/i, `F3E: RU wipe notice must disclose /clear cost: ${f3eRu}`);

  // --- F3F (Round 3 repro #1): Stage 4 seed 11, 140k Stack, quick_clear equipped, 3h left -> grill triggers Tornado leaving 1h -> must recommend /clear (NOT deadline-ending /compact) ---
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4
  const stF3f = api.state();
  stF3f.shelf.retroChips = ['quick_clear'];
  stF3f.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
  stF3f.stack = [{ id: 'f3f-140k', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 140, noise: true, ephemeral: true }];
  stF3f.contextK = 140;
  stF3f.hoursLeft = 3;
  api.restore(stF3f);
  assert.equal(api.state().repoHealth, 100, 'F3F: fresh Stage 4 starts at 100 HP');
  assert.equal(api.step('grill'), true, 'F3F: /grill must be legal with 3h left');
  const afterF3fTornado = api.state();
  assert.equal(afterF3fTornado.lastNotice, 'tacticalTornado', 'F3F: /grill at 140k must trigger Tornado');
  assert.equal(afterF3fTornado.hoursLeft, 1, 'F3F: Tornado after 2h /grill leaves 1h');
  assert.equal(afterF3fTornado.repoHealth, 75, 'F3F: Tornado leaves 75 HP');
  const f3f = verifyEveryNamedRecoverySafe(afterF3fTornado, 'F3F quick_clear 1h left');
  assert.deepEqual(f3f.moves, ['clear'], `F3F: with 1h left and quick_clear, notice must recommend ONLY /clear (not deadline-ending /compact): ${f3f.enMsg}`);
  assert.equal(api.state().lastNotice, 'clearClean', 'F3F: executing recommended /clear yields clearClean');
  assert.equal(api.state().repoHealth, 75, 'F3F: executing recommended /clear preserves all 75 HP');
  assert.equal(api.state().hoursLeft, 1, 'F3F: executing free /clear keeps 1h left');
  assert.equal(api.state().lastCause, '', 'F3F: executing free /clear does not trigger deadline loss');
  assert.ok(api.legalActions().length > 0, 'F3F: game remains playable after free /clear');

  // --- F3G (Round 3 repro #2): roguelite_v1 Stage 6 Night Shift with iron_lint (clear costs 2h) and 1h left after Tornado -> notice must NOT recommend illegal /clear or /compact ---
  jumpRogueliteStage(api, 11, 5); // roguelite_v1 Stage 6
  api.step('arch');
  api.step('grill');
  const stF3g = api.state();
  assert.equal(hasOpenWork(stF3g), false, 'F3G: Stage 6 after arch -> grill is Night Shift');
  stF3g.shelf.retroChips = ['iron_lint'];
  stF3g.stack.push({ id: 'f3g-pad', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: Math.max(0, 140 - stF3g.contextK), noise: true, ephemeral: true });
  stF3g.contextK = stF3g.stack.reduce((s, b) => s + b.tokensK, 0);
  stF3g.repoHealth = 90;
  stF3g.hoursLeft = 2; // implement costs 1h -> leaves 1h; iron_lint clear costs 2h (illegal!)
  api.restore(stF3g);
  assert.equal(hourCost(api.state(), 'clear'), 2, 'F3G: iron_lint makes /clear cost 2h');
  assert.equal(api.step('implement'), true, 'F3G: /implement is legal with 2h left');
  const afterF3g = api.state();
  assert.equal(afterF3g.lastNotice, 'tacticalTornado', 'F3G: /implement past 145k triggers Tornado');
  assert.equal(afterF3g.hoursLeft, 1, 'F3G: 1h remains after Tornado');
  assert.equal(api.legalActions().some((a) => a.id === 'clear'), false, 'F3G: 2h /clear is illegal with 1h left');
  const f3gEn = getViewModel(afterF3g, 'en').feedback.consequence;
  const f3gRu = getViewModel(afterF3g, 'ru').feedback.consequence;
  assert.equal(/\/(?:clear|compact)\b/.test(f3gEn), false, `F3G: EN tight-clock tornado must NOT recommend /clear or /compact: ${f3gEn}`);
  assert.equal(/\/(?:clear|compact)\b/.test(f3gRu), false, `F3G: RU tight-clock tornado must NOT recommend /clear or /compact: ${f3gRu}`);
});

test('Orca Review F5, F6 & F7: off-repo Stage 5 /research pre-move copy & symptom, Stage 6 seed 3 unplanned debt after review_fix, and Overtime cleared-day count', () => {
  const { api } = loadKernel();

  // --- F5 & F15: roguelite_v1 Stage 5 off-repo symptom + pre-move explanation match resulting Shelf (no research.md) AND do not contradict 6k glossary-discounted cost ---
  jumpRogueliteStage(api, 11, 4); // roguelite_v1 Stage 5 (off-repo + externalUnknown)
  const vmS5En = getViewModel(api.state(), 'en');
  const vmS5Ru = getViewModel(api.state(), 'ru');
  assert.equal(vmS5En.mission.offRepo, true, 'F5: Stage 5 must be off-repo');
  const apiSymEn = vmS5En.mission.allSymptoms.find((s) => s.id === 'api');
  const apiSymRu = vmS5Ru.mission.allSymptoms.find((s) => s.id === 'api');
  assert.ok(apiSymEn && !/Unfamiliar API/i.test(apiSymEn.label) && /external facts/i.test(apiSymEn.label),
    `F5: EN off-repo Stage 5 symptom must cite external facts instead of Unfamiliar API: ${apiSymEn?.label}`);
  assert.ok(apiSymRu && !/Незнакомый API/i.test(apiSymRu.label) && /внешних фактов/i.test(apiSymRu.label),
    `F5: RU off-repo Stage 5 symptom must cite external facts instead of Незнакомый API: ${apiSymRu?.label}`);
  const learnResEn = i18nT('en', 'learn_research_when');
  const learnResRu = i18nT('ru', 'learn_research_when');
  assert.match(learnResEn, /Stack.*off-repo|off-repo.*Stack/i, `F5: EN learn_research_when must qualify off-repo Stack behavior: ${learnResEn}`);
  assert.match(learnResRu, /вне репо.*Стек/i, `F5: RU learn_research_when must qualify off-repo Stack behavior: ${learnResRu}`);
  // F15: Stage 5 with GLOSSARY.md applies discount to /research (6k), so learn_research_when must NOT hardcode contradictory 8k
  const resActEn = vmS5En.actions.skills.find((a) => a.id === 'research');
  const resActRu = vmS5Ru.actions.skills.find((a) => a.id === 'research');
  assert.equal(resActEn?.tokenCost, 6, `F15: Stage 5 /research with GLOSSARY.md must cost 6k, got ${resActEn?.tokenCost}`);
  assert.equal(/8k/i.test(learnResEn), false, `F15: EN learn_research_when must not hardcode 8k: ${learnResEn}`);
  assert.equal(/8k/i.test(learnResRu), false, `F15: RU learn_research_when must not hardcode 8k: ${learnResRu}`);
  assert.equal(/8k/i.test(resActEn?.when || ''), false, `F15: EN research action.when must not contradict 6k card cost: ${resActEn?.when}`);
  assert.equal(/8k/i.test(resActRu?.when || ''), false, `F15: RU research action.when must not contradict 6k card cost: ${resActRu?.when}`);
  // Clear jargon if present and verify F16 explicit hint before running /research
  if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) api.step('wait-what');
  const hintS5En = requestHint(api.state(), 'en');
  const hintS5Ru = requestHint(api.state(), 'ru');
  assert.equal(hintS5En.actionId, 'research', `F16: Stage 5 hint after wait-what must recommend research, got ${hintS5En.actionId}`);
  assert.equal(hintS5Ru.actionId, 'research', `F16: RU Stage 5 hint after wait-what must recommend research, got ${hintS5Ru.actionId}`);
  assert.equal(/8k/i.test(hintS5En.text), false, `F16: EN hint_research must not quote 8k when Stage 5 costs 6k: ${hintS5En.text}`);
  assert.equal(/8k/i.test(hintS5Ru.text), false, `F16: RU hint_research must not quote 8k when Stage 5 costs 6k: ${hintS5Ru.text}`);
  const contextBeforeRes = api.state().contextK;
  api.step('research');
  assert.equal(api.state().shelf.researchDoc, false, 'F5: off-repo /research must not write research.md to Shelf');
  assert.equal(api.state().contextK - contextBeforeRes, 6, 'F16: Stage 5 /research Stack delta must be 6k');
  const pushedResearchBlk = api.state().stack.find((b) => b.kind === 'research');
  assert.equal(pushedResearchBlk?.tokensK, 6, `F15/F16: Stage 5 off-repo /research block must be 6k, got ${pushedResearchBlk?.tokensK}`);

  // --- F6: roguelite_v1 Stage 6 seed 3 (arch -> implement -> review_fix) surfaces missing /grill-with-docs planning step ---
  jumpRogueliteStage(api, 3, 5, { runDay: 3 }); // roguelite_v1 Stage 6 seed 3
  api.step('arch');
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) {
    api.step('review_fix');
  }
  const stF6 = api.state();
  assert.ok((stF6.trail.unresolvedDebt || 0) >= 1, 'F6: Stage 6 seed 3 arch -> implement must leave unresolvedDebt');
  const vmF6En = getViewModel(stF6, 'en');
  const vmF6Ru = getViewModel(stF6, 'ru');
  assert.ok(vmF6En.feedback.consequence.includes('/grill-with-docs'),
    `F6: EN Stage 6 seed 3 consequence after review_fix must surface missing /grill-with-docs: ${vmF6En.feedback.consequence}`);
  assert.ok(vmF6Ru.feedback.consequence.includes('/grill-with-docs'),
    `F6: RU Stage 6 seed 3 consequence after review_fix must surface missing /grill-with-docs: ${vmF6Ru.feedback.consequence}`);

  // Also verify roguelite_v1 Stage 6 seed 11 (direct risky build without review bounce) still surfaces missing /grill-with-docs
  jumpRogueliteStage(api, 11, 5, { runDay: 3 });
  api.step('arch');
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.ok(getViewModel(api.state(), 'en').feedback.consequence.includes('/grill-with-docs'),
    'F6: Stage 6 seed 11 unplanned debt must also surface /grill-with-docs');

  // --- F7: Overtime loss counting (Day 6 loss -> 0 OT cleared; Day 7 loss after clearing Day 6 -> 1 OT cleared) ---
  const base5Nodes = Array.from({ length: 5 }, (_, i) => ({
    day: i + 1, overtimeDay: 0, nodeId: `n${i + 1}`, type: i === 4 ? 'friday_boss' : 'prod_bug', scenarioId: 'pay-double-charge',
  }));
  const base5MapDays = Array.from({ length: 5 }, (_, i) => ({
    day: i + 1, overtimeDay: 0, completed: true, choices: [], chosenNodeId: `n${i + 1}`,
  }));

  // Lose on Day 6 (Overtime Day 1 entered, not cleared)
  startRun(api, 19);
  const stLoseDay6 = api.state();
  stLoseDay6.run.day = 6;
  stLoseDay6.run.overtimeDay = 1;
  stLoseDay6.run.isOvertime = true;
  stLoseDay6.run.phase = 'stage';
  stLoseDay6.run.completedNodes = base5Nodes.slice();
  stLoseDay6.run.mapDays = [...base5MapDays, { day: 6, overtimeDay: 1, completed: false, choices: [], chosenNodeId: 'n6' }];
  stLoseDay6.repoHealth = 0;
  api.restore(stLoseDay6);
  const vmLoseDay6 = getViewModel(api.state(), 'en');
  assert.equal(vmLoseDay6.run.completedNodes.length, 5, 'F7: loss on Day 6 has 5 days cleared');
  assert.equal(vmLoseDay6.run.overtimeCleared, 0, 'F7: loss on Day 6 (failed Overtime Day 1) must report 0 Overtime days cleared');

  // Lose on Day 7 after clearing Day 6 (Overtime Day 1 cleared, Overtime Day 2 failed)
  const stLoseDay7 = structuredClone(stLoseDay6);
  stLoseDay7.run.day = 7;
  stLoseDay7.run.overtimeDay = 2;
  stLoseDay7.run.completedNodes = [...base5Nodes, { day: 6, overtimeDay: 1, nodeId: 'n6', type: 'prod_bug', scenarioId: 'pay-double-charge' }];
  stLoseDay7.run.mapDays = [
    ...base5MapDays,
    { day: 6, overtimeDay: 1, completed: true, choices: [], chosenNodeId: 'n6' },
    { day: 7, overtimeDay: 2, completed: false, choices: [], chosenNodeId: 'n7' },
  ];
  api.restore(stLoseDay7);
  const vmLoseDay7 = getViewModel(api.state(), 'en');
  assert.equal(vmLoseDay7.run.completedNodes.length, 6, 'F7: loss on Day 7 has 6 days cleared');
  assert.equal(vmLoseDay7.run.overtimeCleared, 1, 'F7: loss on Day 7 after clearing Day 6 must report 1 Overtime day cleared');
});

test('Orca Review F8, F9, F10, F11 & F12: 3-chip /retro copy, actual resource-cost notices & YOLO scope, Codex Cascade Step badge, parallel dilemma copy, and pre-branch v3 save compatibility', () => {
  const { api } = loadKernel();

  // --- F4 debt-blocked 14/15 regression: 14 collected chips missing deep_modules with Denis's starting debt must NOT trigger allChipsOwned or +15% all-chips bonus, and has zero deadlock ---
  startRun(api, 21, { personaId: 'denis' });
  const fourteenChips = RETRO_UPGRADES.map((u) => u.id).filter((cid) => cid !== 'deep_modules');
  assert.equal(fourteenChips.length, RETRO_UPGRADES.length - 1, 'F4 debt-blocked setup has 14/15 chips');
  const stDebtOt = api.state();
  stDebtOt.shelf.retroChips = fourteenChips.slice(0, 4);
  stDebtOt.shelf.collectedRetroChips = fourteenChips.slice();
  stDebtOt.shelf.archDebtCleared = false;
  stDebtOt.trail.unresolvedDebt = 1;
  stDebtOt.run.phase = 'overtime_choice';
  stDebtOt.run.day = 20;
  stDebtOt.run.overtimeDay = 15;
  stDebtOt.run.bossDefeated = true;
  api.restore(stDebtOt);
  api.step('enter_overtime');
  assert.equal(api.state().run.day, 21, 'F4 debt-blocked: entered Overtime Day 21');
  assert.equal(
    api.state().run.currentChoices.some((ch) => ch.allChipsOwned === true),
    false,
    'F4 debt-blocked: 14/15 collected chips must NEVER mark Overtime fork nodes as allChipsOwned',
  );
  assert.equal(
    api.state().run.currentChoices.every((ch) => ch.debtLockedPool === true),
    true,
    'F4 debt-blocked: 14/15 debt-locked Overtime fork nodes must carry debtLockedPool=true',
  );
  const vmDebtMapEn = getViewModel(api.state(), 'en');
  const vmDebtMapRu = getViewModel(api.state(), 'ru');
  const chipGrantingTypes = new Set(['product_feature', 'wayfinder_epic']);
  for (const ch of vmDebtMapEn.run.currentChoices) {
    assert.equal(ch.rewardLabel.includes('All chips collected'), false, `F4 debt-blocked EN node must not claim all chips collected: ${ch.rewardLabel}`);
    if (chipGrantingTypes.has(ch.type)) {
      assert.equal(/Retro Chip/i.test(ch.rewardLabel), false, `F4 debt-blocked EN chip route must NOT promise a Retro Chip: ${ch.rewardLabel}`);
      assert.match(ch.rewardLabel, /\+25\s+pts/i, `F4 debt-blocked EN chip route must preview +25 pts fallback: ${ch.rewardLabel}`);
    }
  }
  for (const ch of vmDebtMapRu.run.currentChoices) {
    assert.equal(ch.rewardLabel.includes('Все чипы собраны'), false, `F4 debt-blocked RU node must not claim all chips collected: ${ch.rewardLabel}`);
    if (chipGrantingTypes.has(ch.type)) {
      assert.equal(/чип\s+среды/i.test(ch.rewardLabel), false, `F4 debt-blocked RU chip route must NOT promise a Retro Chip: ${ch.rewardLabel}`);
      assert.match(ch.rewardLabel, /\+25[\s\u00A0]очков/i, `F4 debt-blocked RU chip route must preview +25 очков fallback: ${ch.rewardLabel}`);
    }
  }
  const debtChipChoiceIdx = api.state().run.currentChoices.findIndex((ch) => chipGrantingTypes.has(ch.type));
  assert.ok(debtChipChoiceIdx >= 0, 'F4 debt-blocked: seed 21 Day 21 must include a chip-granting route');
  api.step(debtChipChoiceIdx === 1 ? 'choose_node_1' : 'choose_node_0');
  const stDebtStage = api.state();
  stDebtStage.shelf.glossary = true;
  stDebtStage.mission.tutorial = false;
  stDebtStage.mission.multiTicket = false;
  stDebtStage.mission.bugOnly = false;
  stDebtStage.mission.offRepo = false;
  stDebtStage.mission.jargonFog = false;
  stDebtStage.mission.jargonCleared = true;
  stDebtStage.mission.backlogChaos = false;
  stDebtStage.mission.triaged = true;
  stDebtStage.mission.bugActive = false;
  stDebtStage.mission.bugFixed = true;
  stDebtStage.mission.externalUnknown = false;
  stDebtStage.mission.researched = true;
  stDebtStage.mission.stakeholderBlocked = false;
  stDebtStage.mission.questionnaireDone = true;
  stDebtStage.mission.epicScale = false;
  stDebtStage.mission.wayfound = true;
  stDebtStage.mission.uiFog = false;
  stDebtStage.mission.prototypeReturned = true;
  stDebtStage.mission.humanWall = false;
  stDebtStage.mission.wizardDone = true;
  stDebtStage.mission.mudDebt = false;
  stDebtStage.mission.grilled = true;
  stDebtStage.mission.grillSource = 'shelf';
  stDebtStage.mission.publishPr = false;
  stDebtStage.mission.reviewBouncedOnce = true;
  stDebtStage.stack = [];
  stDebtStage.contextK = 20;
  stDebtStage.repoHealth = 60;
  stDebtStage.hoursLeft = 8;
  api.restore(stDebtStage);
  api.step('implement');
  const afterDebtOt = api.state();
  assert.notEqual(afterDebtOt.lastNotice, 'runOvertimeCleared', 'F4 debt-blocked: 14/15 must NOT trigger runOvertimeCleared all-15 bonus');
  assert.equal(afterDebtOt.lastNotice, 'retroDebtLocked', 'F4 debt-blocked: 14/15 debt-blocked empty offer must trigger retroDebtLocked');
  assert.equal(afterDebtOt.repoHealth, 60, `F4 debt-blocked: must get 0 passive auto-heal (60), got ${afterDebtOt.repoHealth}`);
  assert.equal(afterDebtOt.shelf.collectedRetroChips.length, RETRO_UPGRADES.length - 1, 'F4 debt-blocked: collection remains (N-1)/N');
  assert.equal(afterDebtOt.run.phase, 'overtime_choice', 'F4 debt-blocked: must transition cleanly to overtime_choice with zero deadlock');
  const legalAfterDebtOt = api.legalActions().map((a) => a.id);
  assert.ok(legalAfterDebtOt.includes('finish_run') && legalAfterDebtOt.includes('enter_overtime'),
    `F4 debt-blocked: overtime_choice must stay playable without deadlock, got ${legalAfterDebtOt}`);
  const debtFeedbackEn = getViewModel(afterDebtOt, 'en').feedback.consequence;
  const debtFeedbackRu = getViewModel(afterDebtOt, 'ru').feedback.consequence;
  assert.match(debtFeedbackEn, /Deep Modules.*tech debt/i, `F4 debt-blocked EN feedback must explain debt lock: ${debtFeedbackEn}`);
  assert.match(debtFeedbackRu, /Глубокие модули.*техдолг/i, `F4 debt-blocked RU feedback must explain debt lock: ${debtFeedbackRu}`);
  assert.equal(/all.*chips.*collected/i.test(debtFeedbackEn), false, `F4 debt-blocked EN feedback must not claim all chips collected: ${debtFeedbackEn}`);
  assert.equal(/все\s+чипы/i.test(debtFeedbackRu), false, `F4 debt-blocked RU feedback must not claim all chips collected: ${debtFeedbackRu}`);

  // --- F8: Dynamic {n} for 1-, 2-, and 3-option /retro offers, resolved viewModel actions (no raw {n}), and accurate post-clear notice ---
  for (const n of [2, 3]) {
    assert.ok(i18nT('en', 'retroClearToLog', { n }).includes(`${n}-guardrail`), `F8: EN retroClearToLog(${n})`);
    assert.ok(i18nT('ru', 'retroClearToLog', { n }).includes(`из ${n}`), `F8: RU retroClearToLog(${n})`);
    for (const id of ['retro-a', 'retro-b']) {
      assert.ok(i18nT('en', `learn_${id}_when`, { n }).includes(`1 of ${n}`), `F8: EN learn_${id}_when(${n})`);
      assert.ok(i18nT('en', `learn_${id}_not`, { n }).includes(`${n}-guardrail`), `F8: EN learn_${id}_not(${n})`);
      assert.ok(i18nT('ru', `learn_${id}_when`, { n }).includes(`1 из ${n}`), `F8: RU learn_${id}_when(${n})`);
      assert.ok(i18nT('ru', `learn_${id}_not`, { n }).includes(`из ${n}`), `F8: RU learn_${id}_not(${n})`);
    }
  }
  // Verify Lena Free Run opens 3 choices, exported view.actions.retro[0].when has zero raw {n}, and clearing does not hardcode 2-chip
  startRun(api, 1, { personaId: 'lena' });
  api.step('choose_node_0');
  const stLena = api.state();
  stLena.mission.retroWindow = true;
  stLena.mission.retroCleared = false;
  stLena.mission.retroChoices = [];
  api.restore(stLena);
  const legalLenaRetro = api.legalActions().map((a) => a.id);
  assert.ok(legalLenaRetro.includes('retro-a') && legalLenaRetro.includes('retro-b') && legalLenaRetro.includes('retro-c'),
    'F8: Lena Free Run /retro offers 3 choices');
  const vm3En = getViewModel(api.state(), 'en');
  const vm3Ru = getViewModel(api.state(), 'ru');
  assert.equal(vm3En.actions.retro[0].when.includes('{n}'), false, `F8: EN 3-chip view.actions.retro[0].when must not leak {n}: ${vm3En.actions.retro[0].when}`);
  assert.equal(vm3Ru.actions.retro[0].when.includes('{n}'), false, `F8: RU 3-chip view.actions.retro[0].when must not leak {n}: ${vm3Ru.actions.retro[0].when}`);
  assert.ok(vm3En.actions.retro[0].when.includes('1 of 3'), `F8: EN 3-chip view.actions.retro[0].when must say 1 of 3: ${vm3En.actions.retro[0].when}`);
  assert.ok(vm3Ru.actions.retro[0].when.includes('1 из 3'), `F8: RU 3-chip view.actions.retro[0].when must say 1 из 3: ${vm3Ru.actions.retro[0].when}`);
  api.step('clear');
  const clear3En = getViewModel(api.state(), 'en').feedback.consequence;
  const clear3Ru = getViewModel(api.state(), 'ru').feedback.consequence;
  assert.equal(/2-chip|two chips/i.test(clear3En), false, `F8: EN post-clear 3-chip notice must not hardcode 2-chip: ${clear3En}`);
  assert.equal(/из двух/i.test(clear3Ru), false, `F8: RU post-clear 3-chip notice must not hardcode из двух: ${clear3Ru}`);

  // Verify 1-chip offer (14/15 collected, 1 chip remaining) resolves singular copy with zero {n} and zero 2-chip claim through /clear
  startRun(api, 1);
  api.step('choose_node_0');
  const stOneChip = api.state();
  const collected14 = RETRO_UPGRADES.map((u) => u.id).filter((cid) => cid !== 'quick_clear');
  stOneChip.shelf.retroChips = collected14.slice(0, 4);
  stOneChip.shelf.collectedRetroChips = collected14.slice();
  stOneChip.mission.retroWindow = true;
  stOneChip.mission.retroCleared = false;
  stOneChip.mission.retroChoices = ['quick_clear'];
  api.restore(stOneChip);
  const legalOneRetro = api.legalActions().map((a) => a.id);
  assert.ok(legalOneRetro.includes('retro-a') && !legalOneRetro.includes('retro-b'), `F8: 1-chip offer must only expose retro-a, got ${legalOneRetro}`);
  const vm1En = getViewModel(api.state(), 'en');
  const vm1Ru = getViewModel(api.state(), 'ru');
  assert.equal(vm1En.actions.retro[0].when.includes('{n}'), false, `F8: EN 1-chip when must not leak {n}: ${vm1En.actions.retro[0].when}`);
  assert.equal(vm1Ru.actions.retro[0].when.includes('{n}'), false, `F8: RU 1-chip when must not leak {n}: ${vm1Ru.actions.retro[0].when}`);
  assert.equal(/1 of 2|2-chip/i.test(`${vm1En.actions.retro[0].when} ${vm1En.actions.retro[0].notWhen}`), false,
    `F8: EN 1-chip card copy must not claim 2 chips: ${vm1En.actions.retro[0].when} | ${vm1En.actions.retro[0].notWhen}`);
  assert.equal(/1 из 2|из 2/i.test(`${vm1Ru.actions.retro[0].when} ${vm1Ru.actions.retro[0].notWhen}`), false,
    `F8: RU 1-chip card copy must not claim 2 chips: ${vm1Ru.actions.retro[0].when} | ${vm1Ru.actions.retro[0].notWhen}`);
  api.step('clear');
  const clear1En = getViewModel(api.state(), 'en').feedback.consequence;
  const clear1Ru = getViewModel(api.state(), 'ru').feedback.consequence;
  assert.equal(/2-chip|two chips/i.test(clear1En), false, `F8: EN post-clear 1-chip notice must not say 2-chip: ${clear1En}`);
  assert.equal(/из двух/i.test(clear1Ru), false, `F8: RU post-clear 1-chip notice must not say из двух: ${clear1Ru}`);

  // F8 (Round 3): 13/15 collected + unresolved debt (deep_modules locked, quick_clear eligible -> 1 chip offered while 2 remain) must NOT say "final" / "последний"
  startRun(api, 1, { personaId: 'denis' });
  api.step('choose_node_0');
  const st13Chips = api.state();
  const collected13 = RETRO_UPGRADES.map((u) => u.id).filter((cid) => cid !== 'quick_clear' && cid !== 'deep_modules');
  assert.equal(collected13.length, RETRO_UPGRADES.length - 2, 'F8 13/15 setup leaves 2 uncollected chips');
  st13Chips.shelf.retroChips = collected13.slice(0, 4);
  st13Chips.shelf.collectedRetroChips = collected13.slice();
  st13Chips.shelf.archDebtCleared = false;
  st13Chips.trail.unresolvedDebt = 1;
  st13Chips.mission.retroWindow = true;
  st13Chips.mission.retroCleared = false;
  st13Chips.mission.retroChoices = [];
  api.restore(st13Chips);
  const vm13En = getViewModel(api.state(), 'en');
  const vm13Ru = getViewModel(api.state(), 'ru');
  assert.deepEqual(vm13En.mission.retroChoices.map((c) => c.id), ['quick_clear'], 'F8 13/15 + debt offers only quick_clear');
  assert.equal(/\bfinal\b/i.test(i18nT('en', 'retroWindowTextLiveSingle')), false,
    `F8: EN retroWindowTextLiveSingle must not say "final": ${i18nT('en', 'retroWindowTextLiveSingle')}`);
  assert.equal(/последн/i.test(i18nT('ru', 'retroWindowTextLiveSingle')), false,
    `F8: RU retroWindowTextLiveSingle must not say "последний": ${i18nT('ru', 'retroWindowTextLiveSingle')}`);
  assert.equal(/\bfinal\b/i.test(vm13En.actions.retro[0].when), false,
    `F8: EN 1-chip offer card copy must not say "final" at 13/15: ${vm13En.actions.retro[0].when}`);
  assert.equal(/последн/i.test(vm13Ru.actions.retro[0].when), false,
    `F8: RU 1-chip offer card copy must not say "последний" at 13/15: ${vm13Ru.actions.retro[0].when}`);

  // --- F9: Actual before/after hoursLeft & repoHealth match displayed notice costs with quick_clear, iron_lint, async_senior, and yolo_deploy ---
  // Case 9A: quick_clear + yolo_deploy -> needless /clear costs 0h and -5% HP (NOT 1h, NOT x1.5 HP!)
  jumpRogueliteStage(api, 11, 5); // roguelite_v1 Stage 6
  const st9a = api.state();
  st9a.shelf.retroChips = ['quick_clear', 'yolo_deploy'];
  st9a.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
  st9a.stack = [{ id: 'tiny-10k', kind: 'task', msgKey: 'stack_grill_done', tokensK: 10, noise: false }];
  st9a.contextK = 10;
  st9a.hoursLeft = 10;
  st9a.repoHealth = 90;
  api.restore(st9a);
  api.step('clear');
  const after9a = api.state();
  assert.equal(after9a.lastNotice, 'clearUnneeded');
  assert.equal(10 - after9a.hoursLeft, 0, 'F9A: quick_clear makes needless /clear cost 0h');
  assert.equal(90 - after9a.repoHealth, 5, 'F9A: needless /clear is fixed -5% HP even with yolo_deploy');
  const msg9aEn = getViewModel(after9a, 'en').feedback.consequence;
  const msg9aRu = getViewModel(after9a, 'ru').feedback.consequence;
  assert.ok(msg9aEn.includes('0 hours') && !msg9aEn.includes('burned 1') && msg9aEn.includes('−5%'), `F9A EN: ${msg9aEn}`);
  assert.ok(msg9aRu.includes('0\u00A0часов') && !msg9aRu.includes('сжёг час') && msg9aRu.includes('−5%'), `F9A RU: ${msg9aRu}`);

  // Case 9B: iron_lint -> needless /clear costs 2h and -5% HP
  jumpRogueliteStage(api, 11, 5);
  const st9b = api.state();
  st9b.shelf.retroChips = ['iron_lint'];
  st9b.stack = [{ id: 'tiny-10k', kind: 'task', msgKey: 'stack_grill_done', tokensK: 10, noise: false }];
  st9b.contextK = 10;
  st9b.hoursLeft = 10;
  st9b.repoHealth = 90;
  api.restore(st9b);
  api.step('clear');
  const after9b = api.state();
  assert.equal(after9b.lastNotice, 'clearUnneeded');
  assert.equal(10 - after9b.hoursLeft, 2, 'F9B: iron_lint makes needless /clear cost 2h');
  assert.equal(90 - after9b.repoHealth, 5, 'F9B: needless /clear costs -5% HP');
  const msg9bEn = getViewModel(after9b, 'en').feedback.consequence;
  const msg9bRu = getViewModel(after9b, 'ru').feedback.consequence;
  assert.ok(/2[\s\u00A0]hours/.test(msg9bEn) && msg9bEn.includes('−5%'), `F9B EN must report 2 hours: ${msg9bEn}`);
  assert.ok(msg9bRu.includes('2\u00A0часа') && msg9bRu.includes('−5%'), `F9B RU must report 2 часа: ${msg9bRu}`);

  // Case 9C: async_senior -> needless /research costs 0h and -6% HP
  let foundResearchDecoy = false;
  for (let seed = 1; seed <= 40; seed += 1) {
    jumpRogueliteStage(api, seed, 5);
    const cand = api.state();
    cand.shelf.retroChips = ['async_senior'];
    cand.mission.mudDebt = false;
    cand.mission.grilled = true;
    cand.mission.externalUnknown = false;
    cand.mission.researched = true;
    cand.mission.jargonFog = false;
    cand.mission.jargonCleared = true;
    cand.handSlots = [];
    cand.stack = [];
    cand.contextK = 10;
    cand.hoursLeft = 10;
    cand.repoHealth = 90;
    api.restore(cand);
    if (api.legalActions().some((a) => a.id === 'research')) {
      foundResearchDecoy = true;
      break;
    }
  }
  assert.equal(foundResearchDecoy, true, 'F9C: should find a seed where /research is dealt as a legal decoy card');
  api.step('research');
  const after9c = api.state();
  assert.equal(after9c.lastNotice, 'researchUnneeded');
  assert.equal(10 - after9c.hoursLeft, 0, 'F9C: async_senior makes needless /research cost 0h');
  assert.equal(90 - after9c.repoHealth, 6, 'F9C: needless /research costs -6% HP');
  const msg9cEn = getViewModel(after9c, 'en').feedback.consequence;
  const msg9cRu = getViewModel(after9c, 'ru').feedback.consequence;
  assert.ok(msg9cEn.includes('0 hours') && !msg9cEn.includes('burned 1') && msg9cEn.includes('−6%'), `F9C EN: ${msg9cEn}`);
  assert.ok(msg9cRu.includes('0\u00A0часов') && !msg9cRu.includes('сжёг час') && msg9cRu.includes('−6%'), `F9C RU: ${msg9cRu}`);

  // Case 9D: YOLO Deploy effect description qualifies build failures / major mistakes (not "all mistakes")
  const yoloEn = i18nT('en', 'synergy_yolo_deploy_effect');
  const yoloRu = i18nT('ru', 'synergy_yolo_deploy_effect');
  assert.equal(/all mistakes/i.test(yoloEn), false, `F9D: EN yolo_deploy must not say "all mistakes": ${yoloEn}`);
  assert.equal(/любые ошибки/i.test(yoloRu), false, `F9D: RU yolo_deploy must not say "любые ошибки": ${yoloRu}`);
  assert.match(yoloEn, /build failures/i, `F9D: EN yolo_deploy must qualify build failures: ${yoloEn}`);
  assert.match(yoloRu, /срывы сборки/i, `F9D: RU yolo_deploy must qualify срывы сборки: ${yoloRu}`);

  // --- F10: Codex separates cascade-only entries (/tdd, /code-review, /pr) from the 4 playable model-invoked hand cards ---
  const codexEn = CODEX_MOD.getCodex('en');
  const codexRu = CODEX_MOD.getCodex('ru');
  assert.equal(codexEn.labels.cascadeBadge, 'Cascade Step');
  assert.equal(codexRu.labels.cascadeBadge, 'Авто-шаг каскада');
  assert.equal(codexEn.labels.modelInvokedBadge, 'Auto-Invoked');
  assert.equal(codexRu.labels.modelInvokedBadge, 'Агент берёт сам');
  for (const cid of ['tdd', 'code-review', 'pr']) {
    const card = codexEn.cards.find((c) => c.id === cid);
    assert.ok(card, `F10: ${cid} must exist in Codex`);
    assert.equal(card.cascadeOnly, true, `F10: ${cid} must be cascadeOnly=true`);
    assert.equal(card.modelInvoked, false, `F10: ${cid} must NOT carry playable modelInvoked=true badge`);
  }
  for (const pid of ['prototype', 'diagnose', 'research', 'wizard']) {
    const card = codexEn.cards.find((c) => c.id === pid);
    assert.ok(card, `F10: ${pid} must exist in Codex`);
    assert.equal(card.modelInvoked, true, `F10: playable hand card ${pid} must keep modelInvoked=true`);
    assert.equal(card.cascadeOnly, false, `F10: playable hand card ${pid} must have cascadeOnly=false`);
  }

  // --- F11: /implement-spec works without GLOSSARY.md (only requires tickets), and both RU & EN descriptions reflect that ---
  const d11Ru = i18nT('ru', 'dilemma_serial-vs-parallel_summary');
  const d11En = i18nT('en', 'dilemma_serial-vs-parallel_summary');
  assert.equal(/нужен GLOSSARY\.md/i.test(d11Ru), false, `F11: RU dilemma_serial-vs-parallel_summary must not claim GLOSSARY.md is required: ${d11Ru}`);
  assert.match(d11Ru, /тикеты/i, `F11: RU dilemma_serial-vs-parallel_summary should name required tickets: ${d11Ru}`);
  assert.match(d11Ru, /снижают риск/i, `F11: RU dilemma_serial-vs-parallel_summary should say GLOSSARY.md + SPEC reduce risk: ${d11Ru}`);
  assert.match(d11En, /tickets/i, `F11: EN dilemma_serial-vs-parallel_summary should name required tickets: ${d11En}`);
  assert.match(d11En, /cut review risk|reduce review risk/i, `F11: EN dilemma_serial-vs-parallel_summary should say GLOSSARY.md + SPEC cut review risk: ${d11En}`);

  // Confirm engine actually allows /implement-spec with completed tickets, clean Stack, and NO GLOSSARY.md in roguelite_v1
  jumpRogueliteStage(api, 1, 7, { runDay: 3 }); // roguelite_v1 Stage 8
  const st11 = api.state();
  st11.shelf.docsAgents = true;
  st11.shelf.glossary = false;
  st11.shelf.spec = true;
  st11.shelf.tickets = true;
  st11.mission.multiTicket = true;
  st11.mission.specDone = true;
  st11.mission.ticketsDone = true;
  st11.mission.ticketsTotal = 3;
  st11.mission.ticketsRemaining = 3;
  st11.mission.grilled = true;
  st11.mission.grillSource = 'shelf';
  st11.mission.jargonFog = false;
  st11.mission.jargonCleared = true;
  st11.mission.backlogChaos = false;
  st11.mission.triaged = true;
  st11.mission.bugActive = false;
  st11.mission.bugFixed = true;
  st11.mission.externalUnknown = false;
  st11.mission.researched = true;
  st11.mission.stakeholderBlocked = false;
  st11.mission.questionnaireDone = true;
  st11.mission.epicScale = false;
  st11.mission.wayfound = true;
  st11.mission.uiFog = false;
  st11.mission.prototypeReturned = true;
  st11.mission.humanWall = false;
  st11.mission.wizardDone = true;
  st11.mission.handoffExternal = false;
  st11.mission.handoffExternalDone = true;
  st11.mission.mudDebt = false;
  st11.mission.reviewBouncedOnce = true;
  st11.stack = [];
  st11.contextK = 10;
  st11.hoursLeft = 10;
  api.restore(st11);
  api.step('implement-spec');
  assert.equal(api.state().lastNotice, 'prMergedParallel', 'F11: /implement-spec must succeed without GLOSSARY.md when tickets exist');

  // --- F12: Pre-branch v3 save with param-less notice_clear_lost_compact renders NO raw {minK} in RU or EN (feedback + debrief history) ---
  jumpV2Stage(api, 11, 5);
  const st12 = api.state();
  st12.lastNotice = 'clearLostThreadCompact';
  st12.lastConsequence = { key: 'notice_clear_lost_compact' }; // legacy pre-branch descriptor without params.minK
  st12.levelLog = [{ action: 'clear', ok: false, notice: 'clearLostThreadCompact', rec: 'compact', rolledBack: false, consequence: { key: 'notice_clear_lost_compact' } }];
  st12.runLog = [{ action: 'clear', ok: false, notice: 'clearLostThreadCompact', rec: 'compact', rolledBack: false, consequence: { key: 'notice_clear_lost_compact' } }];
  api.restore(st12);
  for (const loc of ['en', 'ru']) {
    const vm12 = getViewModel(api.state(), loc);
    assert.equal(vm12.feedback.consequence.includes('{minK}'), false, `F12 (${loc}): feedback must not expose raw {minK}: ${vm12.feedback.consequence}`);
    assert.ok(vm12.feedback.consequence.includes('75k+'), `F12 (${loc}): feedback should backfill 75k+: ${vm12.feedback.consequence}`);
    assert.equal(vm12.debrief.entries[0].consequence.includes('{minK}'), false, `F12 (${loc}): debrief entry must not expose raw {minK}`);
    assert.equal(vm12.debrief.runEntries[0].consequence.includes('{minK}'), false, `F12 (${loc}): run debrief entry must not expose raw {minK}`);
  }
  // Also test with async_senior equipped -> backfills 60k+ (smartMax=85 -> minK=60)!
  const st12Async = structuredClone(st12);
  st12Async.shelf.retroChips = ['async_senior'];
  api.restore(st12Async);
  for (const loc of ['en', 'ru']) {
    const vm12a = getViewModel(api.state(), loc);
    assert.ok(vm12a.feedback.consequence.includes('60k+'), `F12 (${loc}) with async_senior should backfill 60k+: ${vm12a.feedback.consequence}`);
  }
});

test('ADR 0005 & RU Clarity Pass: 4-step tour HTML default + all 15 ambiguous RU copy fixes (+ EN legacy + bonus)', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');
  const scenariosSrc = readFileSync(new URL('scenarios.js', gameDir), 'utf8');

  // ADR 0005 static HTML counter default
  assert.ok(html.includes('id="tour-counter">Step 1 of 4</span>'), 'index.html #tour-counter default must be Step 1 of 4');

  // Opening assigns the release to the player. Wednesday poses a new question without spoiling the coupon rule.
  for (const [dict, role, coupon] of [[ru, /техлид/i, /купон/i], [en, /tech lead/i, /coupon/i]]) {
    assert.match(dict.strips.strip_act1_open.panels[0].bubbles[0].text, role);
    assert.match(dict.firstMoveStamp, role);
    assert.match(dict.guideQuickGoalV2, role);
    assert.match(dict.guideQuickGoal, role);
    assert.match(dict.strips.strip_act2_shift.panels[0].bubbles[0].text, coupon);
    assert.doesNotMatch(JSON.stringify(dict.strips.strip_act2_shift), /WELCOME10|SAVE20|700|800/);
    for (const strip of Object.values(dict.strips)) {
      for (const panel of [...strip.panels, ...Object.values(strip.endings || {})]) {
        for (const bubble of panel.bubbles) {
          assert.doesNotMatch(bubble.text, /легаси|legacy/i);
          assert.ok(bubble.text.length <= 90, bubble.text);
        }
      }
    }
  }
  assert.equal(ru.boss_taunt_counter_boss_subagent_0, 'Скидываешь мои ночные дампы субагенту в соседнюю комнату?! Хитрый ход!');

  // 2. «побеждает репо»
  assert.equal(ru.stageStartBark, 'Глянем в Стек и Файлы репо — к делу!');
  assert.ok(ru.stageStartBark.length <= 45);

  // 3. Хаки Дениса («в обход» instead of «срез»)
  assert.equal(ru.stamp_hack_make_pretty_off_repo, 'ХАК ДЕНИСА · ПИТЧ В ОБХОД!');
  assert.equal(ru.notice_hack_make_pretty, 'Прожарка и спека пропущены (−10% репо, Шумная спека, без ранга S)! В Файлах репо Бомба Дениса (жаргон дальше).');
  assert.equal(ru.act_denis_hack_ru, 'Мгновенный обход с бомбой в Файлах репо');
  assert.equal(ru.learn_denis_hack_when, 'Отчаянный обход Дениса: решает проблему мгновенно, но кладёт Бомбу Дениса в Файлы репо.');

  // 4. Голый «кандидат» + «поток» (/improve-codebase-architecture)
  assert.equal(ru.stamp_arch_surveyed, 'ЦЕЛЬ РЕФАКТОРА В РЕПО!');
  assert.equal(ru.notice_arch_unneeded_surveyed, 'Модуль-кандидат уже в Файлах репо — прожарь его через /grill-with-docs.');
  assert.match(ru.notice_arch_grilled, /Выбранный модуль|Цель рефактора/i);
  assert.doesNotMatch(ru.bark_arch_surveyed, /\/grill-with-docs|\/implement/);
  assert.ok(ru.bark_arch_surveyed.length <= 45);
  assert.match(ru.bark_arch_unneeded_surveyed, /Цель рефактора|Модуль/i);
  assert.ok(ru.bark_arch_unneeded_surveyed.length <= 45);
  assert.equal(/через поток/i.test(ru.learn_arch_when), false);
  assert.match(ru.learn_arch_when, /выбранный модуль.*цикл/i);
  assert.equal(/через поток/i.test(ru.guideRulesS4Li3), false);
  assert.match(ru.guideRulesS4Li3, /выбранный модуль.*цикл/i);

  // 5. «⚡ Сброс /clear»
  assert.equal(ru.boss_move_boss_clear_counter_label, '⚡ Сброс /clear');

  // 6. «весь объём работ» instead of «весь фронт»
  assert.equal(ru.codex_cards['implement-spec'].symptom, 'В Файлах репо готовы SPEC.md, GLOSSARY.md и граф тикетов — хочется закрыть весь объём работ быстрее.');

  // 7. «ключевые границы модулей» instead of «самые высокие швы»
  assert.match(ru.codex_cards['to-spec'].promptExample, /ключевые границы модулей для тестов/i);
  assert.match(ru.codex_cards.tdd.symptom, /на ключевой границе модуля \(seams\)/i);

  // 8. «закрой тестом» & «поймай падающий тест» (+ synced scenarios.js fallbacks)
  assert.equal(ru['sc_ana-etl-drift-bug-rare_mission'], 'Ровно в полночь витрина теряет 12% покупок. Поймай сбой часового пояса и закрой тестом без /clear!');
  assert.equal(ru['sc_db-deadlock-bug_mission'], 'Транзакция встаёт колом под нагрузкой, но локально не ловится. Не чини вслепую — поймай падающий тест!');
  assert.equal(/закрой регрессией|красный цикл/i.test(scenariosSrc), false, 'scenarios.js fallbacks must sync item 8 copy fixes');

  // 9. «подстроил я»
  assert.equal(ru.boss_mission_intro_text, 'Дениса и пятничный OAuth подстроил я — издержки профессии. Проверим тебя по моим правилам.');

  // 10. «Выдернул рубильник /compact» (+ synced scenarios.js fallback)
  assert.equal(ru.dailyMod_no_compact_culprit, 'Мэтт: «Выдернул рубильник /compact ради чистоты бенчмарка — выкручивайся».');
  assert.equal(/Выкрутил ручку \/compact/i.test(scenariosSrc), false, 'scenarios.js fallback must sync item 10 copy fix');

  // 11. «на выносе макета» & «Локальный долг снят»
  assert.equal(ru.plan_patterns.handoff_proto.summary, 'Спотыкания были на выносе макета (/handoff → /prototype). Завтра тестируй спорный UI в отдельной папке.');
  assert.equal(ru.shelf_arch_clean_local, 'Локальный долг снят');

  // 12. The clean chat callback references persistent files.
  assert.equal(ru.wayfinderDestSpec, 'После карты → /to-spec');
  assert.equal(ru.wayfinderDestInplace, 'После карты → сразу /implement');
  assert.match(ru.bark_clear_clean_act2_1, /файлы/i);
  assert.match(en.bark_clear_clean_act2_1, /files/i);
  assert.ok(ru.bark_clear_clean_act2_1.length <= 45 && en.bark_clear_clean_act2_1.length <= 45);

  // 13. bark_retro_default unambiguous RU
  assert.equal(ru.bark_retro_default, 'Автопроверка упадёт на баге, а дока — нет.');
  assert.ok(ru.bark_retro_default.length <= 45);

  // 14. hint_grill plain RU while EN keeps Chesterton's fence
  assert.equal(ru.hint_grill, 'В репо бери /grill-with-docs: GLOSSARY.md и ADR фиксируют смысл решений — чтобы их не сломали позже.');
  assert.match(en.hint_grill, /Chesterton's fence/i);

  // 15. strip_boss_matt_twist P1 & boss_taunt_ko RU («увлёкся ролью, каюсь») while EN keeps folly of youth
  assert.ok(ru.strips.strip_boss_matt_twist.panels[0].bubbles[0].text.includes('увлёкся ролью, каюсь'));
  assert.ok(ru.boss_taunt_ko.includes('увлёкся ролью, каюсь'));
  assert.equal(/ошибки молодости/i.test(`${ru.strips.strip_boss_matt_twist.panels[0].bubbles[0].text} ${ru.boss_taunt_ko}`), false);
  assert.ok(en.boss_taunt_ko.includes('the folly of youth, honestly'));

  // 16. Bonus: replace «Дичь полная»
  assert.equal(/Дичь полная/i.test(`${ru.boss_taunt_super_hit} ${ru.epilogue_fate_night_sprinter_matt}`), false);
  assert.ok(ru.boss_taunt_super_hit.length <= 45, `RU boss_taunt_super_hit must be <= 45 chars (${ru.boss_taunt_super_hit.length}): ${ru.boss_taunt_super_hit}`);
});

test('Ticket 04 (Slice 1): Risk Zone builds award NO score multipliers (onTheEdge / yolo_deploy)', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // Helper: compare Smart Zone clean /implement vs Risk Zone clean /implement (with & without yolo_deploy) in roguelite_v1
  function runBuildScore({ startK, chips = [] }) {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 1, { runDay: 2 }); // roguelite_v1 Stage 2 (single implement after triage + grill)
    api.step('triage');
    api.step('grill');
    const st = api.state();
    st.mission.caprice = null;
    st.shelf.retroChips = chips.slice();
    st.shelf.glossary = true;
    st.mission.reviewBouncedOnce = true; // isolate clean build score from random bounce
    st.stack = [{ id: 'pad', kind: 'task', msgKey: 'stack_grill_done', tokensK: startK, noise: false, ephemeral: true }];
    st.contextK = startK;
    st.hoursLeft = 8;
    const scoreBefore = st.score;
    api.restore(st);
    assert.equal(api.step('implement'), true);
    const after = api.state();
    assert.equal(after.mission.prMerged, true, `Expected implement to complete mission release (lastNotice=${after.lastNotice})`);
    return { delta: after.score - scoreBefore, after };
  }

  const smart = runBuildScore({ startK: 40 });
  const risky = runBuildScore({ startK: 105 });
  const riskyYolo = runBuildScore({ startK: 105, chips: ['yolo_deploy'] });
  assert.equal(risky.after.trail.riskBuilds, 1, 'Expected Risk Zone build to record riskBuilds === 1');
  assert.equal(riskyYolo.after.trail.riskBuilds, 1, 'Expected yolo Risk Zone build to record riskBuilds === 1');

  assert.equal(risky.delta, smart.delta, `Risk Zone build must NOT award ×1.5 score bonus (smart=${smart.delta}, risky=${risky.delta})`);
  assert.equal(riskyYolo.delta, smart.delta, `yolo_deploy in Risk Zone must NOT award ×1.5/×2.25 score bonus (smart=${smart.delta}, yolo=${riskyYolo.delta})`);
  assert.equal(ru.synergy_yolo_deploy_effect.includes('очков'), false, `RU yolo_deploy must not promise score multiplier: ${ru.synergy_yolo_deploy_effect}`);
  assert.equal(/\bpts\b|\bscore\b/i.test(en.synergy_yolo_deploy_effect), false, `EN yolo_deploy must not promise score multiplier: ${en.synergy_yolo_deploy_effect}`);
  assert.equal(ru.stamp_on_the_edge.includes('×1.5'), false, `RU stamp_on_the_edge must not claim ×1.5: ${ru.stamp_on_the_edge}`);
  assert.equal(en.stamp_on_the_edge.includes('×1.5'), false, `EN stamp_on_the_edge must not claim ×1.5: ${en.stamp_on_the_edge}`);
  assert.equal(ru.bark_close_on_the_edge.includes('×1.5'), false, `RU bark_close_on_the_edge must not claim ×1.5: ${ru.bark_close_on_the_edge}`);
  assert.equal(en.bark_close_on_the_edge.includes('×1.5'), false, `EN bark_close_on_the_edge must not claim ×1.5: ${en.bark_close_on_the_edge}`);
});

test('Ticket 04 (Slice 2): Trophy on_the_edge replaced by clean_boundary (3 consecutive Smart Zone stages, 0 boundary errors, 0 Tornadoes) with 12 slots & legacy migration', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  assert.equal(TROPHIES.length, 12, 'Trophy Board must preserve 12 slots');
  assert.equal(TROPHIES.some((t) => t.id === 'on_the_edge'), false, 'Legacy on_the_edge trophy must be replaced');
  const cb = TROPHIES.find((t) => t.id === 'clean_boundary');
  assert.ok(cb, 'TROPHIES must include clean_boundary');
  assert.equal(ru.trophy_clean_boundary_title, 'Чистая граница');
  assert.equal(en.trophy_clean_boundary_title, 'Clean Boundary');
  assert.ok(ru.trophy_clean_boundary_desc && en.trophy_clean_boundary_desc);
  assert.ok(ru.trophy_clean_boundary_reward && en.trophy_clean_boundary_reward);

  // evaluateOutcomeTrophies checks maxCleanBoundaryStreak >= 3 and never awards on_the_edge
  const withStreak3 = {
    status: 'won',
    campaign: { practiceMode: false, hardcoreQualified: false, epilogue: null },
    trail: { tornadoHits: 0, onTheEdgeCount: 5, maxCleanBoundaryStreak: 3 },
    rank: { rank: 'A' },
  };
  const withStreak2 = {
    ...withStreak3,
    trail: { tornadoHits: 0, onTheEdgeCount: 5, maxCleanBoundaryStreak: 2 },
  };
  const earned3 = RULES_MOD.evaluateOutcomeTrophies(withStreak3);
  const earned2 = RULES_MOD.evaluateOutcomeTrophies(withStreak2);
  assert.ok(earned3.includes('clean_boundary'), '3 consecutive clean Smart Zone stages must award clean_boundary');
  assert.equal(earned3.includes('on_the_edge'), false, 'evaluateOutcomeTrophies must never award legacy on_the_edge');
  assert.equal(earned2.includes('clean_boundary'), false, 'Streak < 3 must NOT award clean_boundary');

  // Zero-BC migrateTrophyIds deduplicates trophy IDs cleanly without legacy on_the_edge remap
  assert.equal(typeof RULES_MOD.migrateTrophyIds, 'function', 'rules.js must export migrateTrophyIds');
  assert.deepEqual(RULES_MOD.migrateTrophyIds(['zen_master', 'clean_boundary', 'clean_boundary']), ['zen_master', 'clean_boundary']);
  assert.deepEqual(RULES_MOD.migrateTrophyIds(['zen_master', 'on_the_edge']), ['zen_master', 'on_the_edge']);

  // Live simulation: 3 clean stages increment streak to 3; Risk Zone / boundary mistake breaks streak
  const { api } = loadKernel();
  api.reset(11);
  // Complete stages 1, 2, 3 cleanly in Smart Zone
  for (let stage = 0; stage < 3; stage += 1) {
    let guard = 0;
    while (api.state().stage === stage && guard < 30) {
      guard += 1;
      const st = api.state();
      let rec = st.mission.retroWindow ? 'retro-a' : GAME_RULES.recommendAction(st, api.legalActions());
      if (rec === 'implement-spec' && st.contextK + GAME_RULES.tokenCost(st, 'implement-spec') > GAME_RULES.getEffectiveSmartMax(st)) {
        rec = 'clear';
      }
      assert.equal(api.step(rec), true, `Expected legal recommended move ${rec} on stage ${stage + 1}`);
    }
  }
  const after3 = api.state();
  assert.ok((after3.trail.maxCleanBoundaryStreak || 0) >= 3, `3 clean Smart Zone stages must reach maxCleanBoundaryStreak >= 3 (got ${after3.trail.maxCleanBoundaryStreak})`);
});

test('Ticket 04 (Slice 3): Lena Caprices are rebalanced and clean_smart never fails on turn 0 or rolls when startTokens > smartZoneLimit', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. Rebalanced bonuses (<= 80 pts, proportional to base engineering score) synced with RU/EN copy (both full & score-only)
  for (const cap of GAME_RULES.config.lenaCaprices) {
    assert.ok(cap.bonusScore >= 40 && cap.bonusScore <= 80, `Caprice ${cap.id} bonusScore must be balanced (40..80), got ${cap.bonusScore}`);
    assert.ok(ru[`caprice_${cap.id}_desc`].includes(`+${cap.bonusScore}`), `RU caprice_${cap.id}_desc must match +${cap.bonusScore}: ${ru[`caprice_${cap.id}_desc`]}`);
    assert.ok(en[`caprice_${cap.id}_desc`].includes(`+${cap.bonusScore}`), `EN caprice_${cap.id}_desc must match +${cap.bonusScore}: ${en[`caprice_${cap.id}_desc`]}`);
    assert.ok(ru[`caprice_${cap.id}_desc_score_only`].includes(`+${cap.bonusScore}`), `RU caprice_${cap.id}_desc_score_only must match +${cap.bonusScore}: ${ru[`caprice_${cap.id}_desc_score_only`]}`);
    assert.ok(en[`caprice_${cap.id}_desc_score_only`].includes(`+${cap.bonusScore}`), `EN caprice_${cap.id}_desc_score_only must match +${cap.bonusScore}: ${en[`caprice_${cap.id}_desc_score_only`]}`);
  }

  // 2. When entering a stage with startTokens > smartZoneLimit (e.g. async_senior 85k + hack_copypaste +20k),
  //    stageExceededSmart must be false on turn 0 AND clean_smart must NEVER roll across 40 seeds!
  let checkedHighStart = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const { api } = loadKernel();
    api.reset(seed);
    // Complete Stage 1, equip async_senior + hack_copypaste, advance to Stage 4 (Act 2 where caprices roll)
    const st = api.state();
    st.shelf.retroChips = ['async_senior', 'hotfix_gremlin'];
    st.shelf.denisBombs = ['hack_copypaste'];
    st.stage = 8;
    st.stagesCleared = 8;
    st.future = st.future.slice(-1);
    st.mission = { ...st.mission, num: 9, retroWindow: true, retroCleared: false, retroChoices: ['quick_clear'] };
    api.restore(st);
    assert.equal(api.step('retro-a'), true);
    const s4 = api.state();
    if (s4.contextK > s4.smartZoneLimit) {
      checkedHighStart += 1;
      assert.equal(s4.mission.stageExceededSmart, false, `Seed ${seed}: stageExceededSmart must be false on turn 0 even when startK (${s4.contextK}) > smartZoneLimit (${s4.smartZoneLimit})`);
      assert.notEqual(s4.mission.caprice && s4.mission.caprice.id, 'clean_smart', `Seed ${seed}: clean_smart must NOT roll when startK (${s4.contextK}) > smartZoneLimit (${s4.smartZoneLimit})`);
    }
  }
  assert.ok(checkedHighStart >= 10, `Expected at least 10 high-start stages tested, got ${checkedHighStart}`);
});

test('Ticket 04 (Slice 4): Final-stage Denis Hacks immediately increase upcoming /code-review defect risk (Stage 10, Free Run Day 5, Daily Stage 2)', () => {
  // 1. Campaign Stage 10 (humanWall -> hack_copypaste)
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 9, { runDay: 5 }); // roguelite_v1 final stage
    const st = api.state();
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.backlogChaos = false; st.mission.triaged = true;
    st.mission.bugActive = false; st.mission.bugFixed = true;
    st.mission.externalUnknown = false; st.mission.researched = true;
    st.mission.stakeholderBlocked = false; st.mission.questionnaireDone = true;
    st.mission.epicScale = false; st.mission.wayfound = true;
    st.mission.uiFog = false; st.mission.prototypeReturned = true;
    st.mission.grilled = true; st.mission.specDone = true; st.mission.ticketsDone = true;
    st.mission.multiTicket = true;
    st.mission.humanWall = true;
    st.mission.wizardDone = false;
    st.shelf.glossary = true;
    st.stack = [{ id: 'clean', kind: 'task', msgKey: 'stack_grill_done', tokensK: 30, noise: false, ephemeral: true }];
    st.contextK = 30;
    st.hoursLeft = 10;
    api.restore(st);
    const riskBefore = GAME_RULES.getReviewRisk(api.state(), 'implement-spec');
    const kBefore = api.state().contextK;
    assert.equal(api.step('denis_hack'), true, 'Stage 10 denis_hack must be legal');
    const after = api.state();
    // hack_copypaste on final stage adds +18k immediate noise block (or +25% review risk if full)
    assert.ok(after.contextK >= kBefore + 18 || (after.mission.finalStageDenisHackRisk || 0) >= 25, 'Stage 10 Denis Hack must apply immediate final-stage penalty');
    assert.ok(after.repoHealth <= 90, 'Stage 10 Denis Hack must apply immediate -10% Repo Health cost');
    assert.ok(GAME_RULES.getReviewRisk(after, 'implement-spec') >= riskBefore);
  }

  // 2. Free Run Day 5 (Friday Boss)
  {
    const { api } = loadKernel();
    startRun(api, 11);
    assert.equal(api.step('choose_node_0'), true);
    const st = api.state();
    st.run.day = 5;
    st.run.phase = 'stage';
    st.mission = {
      ...st.mission,
      num: 10,
      act: 3,
      runDay: 5,
      jargonFog: false,
      jargonCleared: true,
      backlogChaos: false, triaged: true,
      bugActive: false, bugFixed: true,
      externalUnknown: false, researched: true,
      stakeholderBlocked: false, questionnaireDone: true,
      epicScale: false, wayfound: true,
      uiFog: false, prototypeReturned: true,
      humanWall: true,
      wizardDone: false,
      multiTicket: true,
      grilled: true,
      specDone: true,
      ticketsDone: true,
      denisHackUsedThisStage: false,
    };
    st.shelf.glossary = true;
    st.stack = [{ id: 'clean', kind: 'task', msgKey: 'stack_grill_done', tokensK: 30, noise: false, ephemeral: true }];
    st.contextK = 30;
    st.hoursLeft = 10;
    api.restore(st);
    const riskBefore = GAME_RULES.getReviewRisk(api.state(), 'implement-spec');
    const kBefore = api.state().contextK;
    assert.equal(api.step('denis_hack'), true, 'Free Run Day 5 denis_hack must be legal');
    const after = api.state();
    assert.ok(after.contextK >= kBefore + 18 || (after.mission.finalStageDenisHackRisk || 0) >= 25, 'Free Run Day 5 Denis Hack must apply immediate final-stage penalty');
    assert.ok(after.repoHealth <= 90, 'Free Run Day 5 Denis Hack must apply immediate -10% Repo Health cost');
    assert.ok(GAME_RULES.getReviewRisk(after, 'implement-spec') >= riskBefore);
  }

  // 3. Daily Grill Stage 2 (final stage of 2)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-06-15');
    const st = api.state();
    st.stage = 1;
    st.stagesCleared = 1;
    st.mission = {
      ...st.mission,
      num: 2,
      act: 2,
      jargonFog: false,
      jargonCleared: true,
      backlogChaos: false, triaged: true,
      bugActive: false, bugFixed: true,
      externalUnknown: false, researched: true,
      stakeholderBlocked: false, questionnaireDone: true,
      epicScale: false, wayfound: true,
      uiFog: false, prototypeReturned: true,
      humanWall: false, wizardDone: true,
      grilled: false,
      multiTicket: false,
      offRepo: false,
      bugOnly: false,
      denisHackUsedThisStage: false,
    };
    st.shelf.glossary = true;
    st.stack = [{ id: 'clean', kind: 'task', msgKey: 'stack_grill_done', tokensK: 30, noise: false, ephemeral: true }];
    st.contextK = 30;
    st.hoursLeft = 10;
    api.restore(st);
    const riskBefore = GAME_RULES.getReviewRisk(api.state(), 'implement');
    assert.equal(api.step('denis_hack'), true, 'Daily Stage 2 denis_hack must be legal');
    const after = api.state();
    // hack_make_pretty on final stage sets noisySpec + finalStagePrettyJargon (or +25% risk if jargon active)
    assert.ok(after.mission.noisySpec === true && (after.mission.finalStagePrettyJargon || (after.mission.finalStageDenisHackRisk || 0) >= 25), 'Daily Stage 2 Denis Hack must set noisySpec and final-stage penalty');
    const riskAfter = GAME_RULES.getReviewRisk(after, 'implement');
    assert.ok(riskAfter > riskBefore, `Daily Stage 2 Denis Hack must immediately raise review risk via noisySpec (before=${riskBefore}, after=${riskAfter})`);
  }
});

test('Ticket 04 (Slice 5): Engine invariants (debt death before baseHeal, Dilemma 3 Night Shift/clear/K7, grantsChip:false, subagent/jargon_burst ceiling, retro log leak, observe.smartZoneLimit, prototype-before-wayfinder tags, needHandoffBack blockerNameKey, Friday boss comic)', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. repoHealth <= 0 on skipping tech debt honestly ends in defeat (no baseHeal resurrection!) in roguelite_v1
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 5); // roguelite_v1 mudDebt stage
    const st = api.state();
    st.repoHealth = 12; // debtDmg = 16 -> 0%, must NOT be resurrected by +3% baseHeal!
    st.mission.reviewBouncedOnce = true;
    st.stack = [{ id: 'low', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false, ephemeral: true }];
    st.contextK = 20;
    st.hoursLeft = 8;
    api.restore(st);
    assert.equal(api.step('implement'), true);
    const after = api.state();
    assert.equal(after.repoHealth, 0, `Skipping debt at 12% HP must drop repoHealth to 0% without baseHeal resurrection (got ${after.repoHealth})`);
    assert.equal(GAME_RULES.status(after), 'lost', '0% repoHealth after debt skip must end game in defeat');
    assert.equal(after.lastCause, 'repoHealth', 'Loss cause must be repoHealth');
  }

  // 2. Dilemma 3 skip-debt path: Night Shift works, honest /clear succeeds without penalty, K7:follow on /implement
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 5); // roguelite_v1 Stage 6 (mudDebt: true, needsGrill: false)
    const st = api.state();
    assert.equal(st.shift, 'night', 'Stage 6 with only optional mudDebt open must allow Night Shift');
    const tags = GAME_RULES.tags(st, { id: 'implement' });
    assert.ok(tags.includes('K7:follow'), `Skip-debt /implement must be tagged K7:follow (got ${tags.join(', ')})`);
    assert.equal(tags.includes('K7:violate'), false, `Skip-debt /implement must NOT be tagged K7:violate (got ${tags.join(', ')})`);
    const hpBeforeClear = st.repoHealth;
    assert.equal(api.step('clear'), true, 'Honest /clear on Stage 6 skip-debt path must be legal');
    const afterClear = api.state();
    assert.equal(afterClear.ok, true, `Honest /clear on Stage 6 skip-debt path must succeed (lastNotice=${afterClear.lastNotice})`);
    assert.equal(afterClear.repoHealth, hpBeforeClear, 'Honest /clear on Stage 6 skip-debt path must cost 0 HP');
  }

  // 3. Free Run nodes with grantsChip: false (prod_bug / debt_audit) do NOT open retroWindow
  {
    const { api } = loadKernel();
    startRun(api, 11);
    // Pick a prod_bug node directly via buildRunNodeMission contract
    const st = api.state();
    const bugChoiceIdx = (st.run.currentChoices || []).findIndex((c) => c.type === 'prod_bug' || c.type === 'debt_audit');
    if (bugChoiceIdx >= 0) {
      assert.equal(api.step(`choose_node_${bugChoiceIdx}`), true);
    } else {
      assert.equal(api.step('choose_node_0'), true);
      const patched = api.state();
      patched.mission.runNodeType = 'prod_bug';
      patched.mission.grantsChip = false;
      patched.mission.bugOnly = true;
      patched.mission.bugActive = true;
      patched.mission.bugFixed = false;
      patched.mission.humanWall = false;
      patched.mission.jargonFog = false;
      patched.mission.jargonCleared = true;
      patched.shelf.docsAgents = true;
      api.restore(patched);
    }
    const stNode = api.state();
    assert.equal(stNode.mission.grantsChip, false, 'prod_bug/debt_audit node mission must carry grantsChip === false');
    if (stNode.mission.bugOnly) {
      stNode.mission.humanWall = false;
      stNode.mission.jargonFog = false;
      stNode.mission.jargonCleared = true;
      stNode.shelf.docsAgents = true;
      api.restore(stNode);
      assert.equal(api.step('diagnose'), true);
    } else {
      stNode.mission.jargonFog = false;
      stNode.mission.jargonCleared = true;
      stNode.mission.grilled = true;
      stNode.mission.reviewBouncedOnce = true;
      stNode.stack = [{ id: 'low', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false, ephemeral: true }];
      stNode.contextK = 20;
      api.restore(stNode);
      assert.equal(api.step('implement'), true);
    }
    const afterDone = api.state();
    assert.equal(afterDone.mission.retroWindow, false, 'grantsChip:false Free Run node must NOT open retroWindow');
    assert.equal(afterDone.run.phase, 'map', 'grantsChip:false Free Run node must advance directly to next day map');
  }

  // 4a. subagent must NOT silently push contextK > RISK_MAX bypassing Tactical Tornado
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 11, 2); // Stage 3
    const st = api.state();
    st.stack = [{ id: 'clean-143k', kind: 'task', msgKey: 'stack_grill_done', tokensK: 143, noise: false, ephemeral: true }];
    st.contextK = 143;
    st.hoursLeft = 8;
    st.repoHealth = 90;
    api.restore(st);
    assert.equal(api.step('subagent'), true);
    const afterSub = api.state();
    assert.equal(afterSub.lastNotice, 'tacticalTornado', `subagent pushing 143k + 4k past 145k must trigger Tactical Tornado (got ${afterSub.lastNotice}, contextK=${afterSub.contextK})`);
  }

  // 4b. jargon_burst must NOT silently push contextK > RISK_MAX
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 5); // Stage 6 (roguelite_v1: hasStageIncidents=true, wait-what known)
    const st = api.state();
    st.shelf.denisBombs = ['hack_make_pretty']; // 95% jargon_burst chance
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.midEventsFired = [];
    st.stack = [{ id: 'near-cap', kind: 'task', msgKey: 'stack_grill_done', tokensK: 130, noise: false, ephemeral: true }];
    st.contextK = 130;
    st.hoursLeft = 8;
    api.restore(st);
    // Step arch (+14k -> 144k, in Risk Zone <= 145k), which triggers jargon_burst
    assert.equal(api.step('arch'), true);
    const afterBurst = api.state();
    assert.ok(afterBurst.contextK <= GAME_RULES.config.zoneThresholds.RISK_MAX, `jargon_burst must never push contextK above RISK_MAX (145), got ${afterBurst.contextK}`);
  }

  // 5. Retro actions (retro-c, retro-salvage-*, retro /clear) must NOT leak into moveHistory or next-stage levelLog in Free Run / Daily
  {
    const { api } = loadKernel();
    startDaily(api, '2026-06-15');
    const st = api.state();
    st.mission.retroWindow = true;
    st.mission.retroCleared = false;
    st.mission.retroChoices = ['quick_clear', 'subagent_pool', 'smart_compact'];
    st.moveHistory = ['green'];
    st.levelLog = [];
    api.restore(st);
    assert.equal(api.step('retro-c'), true, 'retro-c must be legal when 3 choices exist');
    const afterRetroC = api.state();
    assert.equal(afterRetroC.moveHistory.length, 1, `retro-c must NOT push into moveHistory (got ${afterRetroC.moveHistory.length})`);
    assert.equal(afterRetroC.levelLog.length, 0, `retro-c must NOT leak into next stage levelLog (got ${JSON.stringify(afterRetroC.levelLog)})`);

    // Also test retro /clear (skipping retro into next stage in Daily)
    startDaily(api, '2026-06-15');
    const st2 = api.state();
    st2.mission.retroWindow = true;
    st2.mission.retroCleared = true;
    st2.mission.retroChoices = ['quick_clear', 'subagent_pool'];
    st2.moveHistory = ['green'];
    api.restore(st2);
    assert.equal(api.step('clear'), true);
    const afterRetroClear = api.state();
    assert.equal(afterRetroClear.moveHistory.length, 1, 'retro /clear must NOT push into moveHistory');
    assert.equal(afterRetroClear.levelLog.length, 0, 'retro /clear must NOT leak into next stage levelLog');
  }

  // 6. observe(S).smartZoneLimit returns actual effective smartZoneLimit (e.g. 85 with async_senior)
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 11, 3);
    const st = api.state();
    st.shelf.retroChips = ['async_senior'];
    api.restore(st);
    const obs = RULES_MOD.observe(api.state());
    assert.equal(obs.smartZoneLimit, 85, `observe().smartZoneLimit must return effective limit 85 with async_senior, got ${obs.smartZoneLimit}`);
  }

  // 7. evaluateTags does NOT penalize legal /prototype before /wayfinder
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 9, { runDay: 5 }); // roguelite_v1 final stage (epicScale: true, uiFog: true)
    const st = api.state();
    st.mission.jargonCleared = true;
    st.mission.wayfound = false;
    st.mission.handoffReady = true;
    st.mission.prototyped = false;
    st.stack = [{ id: 'low', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false, ephemeral: true }];
    st.contextK = 20;
    api.restore(st);
    const tags = GAME_RULES.tags(api.state(), { id: 'prototype' });
    assert.ok(tags.includes('K5:follow'), `Legal /prototype before /wayfinder must be tagged K5:follow (got ${tags.join(', ')})`);
    assert.equal(tags.includes('K5:violate'), false, `Legal /prototype before /wayfinder must NOT be tagged K5:violate`);
  }

  // 8. needHandoffBack has valid blockerNameKey in RU & EN and renders cleanly
  {
    assert.ok(typeof ru.blocker_name_need_handoff_back === 'string' && ru.blocker_name_need_handoff_back.length > 0, 'RU blocker_name_need_handoff_back must exist');
    assert.ok(typeof en.blocker_name_need_handoff_back === 'string' && en.blocker_name_need_handoff_back.length > 0, 'EN blocker_name_need_handoff_back must exist');
    const { api } = loadKernel();
    jumpV2Stage(api, 11, 9); // Stage 10 (epicScale: true, uiFog: true)
    const st = api.state();
    st.mission.jargonCleared = true;
    st.mission.wayfound = true;
    st.mission.grilled = true;
    st.mission.prototyped = true;
    st.mission.prototypeReturned = false;
    st.stack = [{ id: 'low', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false, ephemeral: true }];
    st.contextK = 20;
    api.restore(st);
    const vmRu = getViewModel(api.state(), 'ru');
    assert.ok(vmRu, 'ViewModel renders cleanly with needHandoffBack pending');
  }

  // 9. Friday boss comic (strip_friday_boss) does NOT promise a nonexistent bug (RU & EN)
  {
    const ruText = JSON.stringify(ru.strips.strip_friday_boss);
    const enText = JSON.stringify(en.strips.strip_friday_boss);
    assert.equal(/баг|жук/i.test(ruText), false, `RU strip_friday_boss must not promise nonexistent bug: ${ruText}`);
    assert.equal(/\bbug\b/i.test(enText), false, `EN strip_friday_boss must not promise nonexistent bug: ${enText}`);
    assert.equal(/границы модулейряет/i.test(ruText), false, 'RU strip_friday_boss must not contain typo границы модулейряет');
  }
});

test('BTW Ticket 05 (Slice 1): Repo Files view-model attaches localized 1-line role and 4–8 line scenario/domain preview to every artifact (RU & EN)', () => {
  const { api } = loadKernel();
  api.reset(11);
  const st = api.state();
  // Enable all 10 file artifacts + bomb to verify complete coverage
  st.shelf.docsAgents = true;
  st.shelf.glossary = true;
  st.shelf.adrCount = 2;
  st.shelf.spec = true;
  st.shelf.tickets = true;
  st.shelf.ticketsTotal = 3;
  st.shelf.ticketsDoneCount = 1;
  st.shelf.prototypeBranch = true;
  st.shelf.researchDoc = true;
  st.shelf.archDebtCleared = false;
  st.shelf.archCandidates = [{ key: 'shelf_arch_candidate_default' }];
  st.shelf.wayfinderMap = {
    destination: 'inplace',
    resolved: 1,
    total: 2,
    tickets: [
      { id: 't1', title: 'Dual-write billing', resolved: true },
      { id: 't2', title: 'Backfill ledger', resolved: false },
    ],
  };
  st.shelf.wizardScript = true;
  st.shelf.questionnaireDoc = true;
  st.shelf.denisBombs = ['hack_ts_ignore'];

  const expectedIds = [
    'docs-agents',
    'glossary',
    'arch-candidate',
    'research-doc',
    'questionnaire-doc',
    'wayfinder-map',
    'prototype-branch',
    'spec',
    'tickets',
    'wizard-sh',
    'bomb-hack_ts_ignore',
  ];

  for (const loc of ['ru', 'en']) {
    const items = getViewModel(st, loc).shelf;
    for (const id of expectedIds) {
      const item = items.find((x) => x.id === id);
      assert.ok(item, `[${loc}] missing shelf item ${id}`);
      assert.equal(typeof item.role, 'string', `[${loc}] ${id} must have string role`);
      assert.ok(item.role.trim().length >= 12 && !item.role.includes('\n'), `[${loc}] ${id} role must be 1 non-empty line, got: ${item.role}`);
      assert.equal(typeof item.preview, 'string', `[${loc}] ${id} must have string preview`);
      const lines = item.preview.split('\n').filter((l) => l.trim().length > 0);
      assert.ok(
        lines.length >= 4 && lines.length <= 8,
        `[${loc}] ${id} preview must have 4–8 non-empty lines, got ${lines.length}:\n${item.preview}`,
      );
    }
  }

  // Curated scenario differentiation: Stage 1 (pay-checkout-setup) vs Stage 4 (cart-oneclick-ui)
  const st1GlossRu = getViewModel(st, 'ru').shelf.find((x) => x.id === 'glossary').preview;
  const st1SpecEn = getViewModel(st, 'en').shelf.find((x) => x.id === 'spec').preview;
  jumpV2Stage(api, 11, 3, { campaignRunCount: 0 }); // Stage 4: cart-oneclick-ui
  const st4 = api.state();
  st4.shelf.glossary = true;
  st4.shelf.spec = true;
  const st4GlossRu = getViewModel(st4, 'ru').shelf.find((x) => x.id === 'glossary').preview;
  const st4SpecEn = getViewModel(st4, 'en').shelf.find((x) => x.id === 'spec').preview;
  assert.notEqual(st1GlossRu, st4GlossRu, 'Curated Stage 1 and Stage 4 must have distinct GLOSSARY.md previews in RU');
  assert.notEqual(st1SpecEn, st4SpecEn, 'Curated Stage 1 and Stage 4 must have distinct SPEC.md previews in EN');

  // Procedural domain fallback: every DOMAINS key produces valid 4–8 line previews in RU & EN
  for (const domId of Object.keys(DOMAINS)) {
    const procSt = api.state();
    procSt.mission.scenarioId = `procedural-${domId}-case`;
    procSt.mission.domain = domId;
    procSt.shelf.docsAgents = true;
    procSt.shelf.glossary = true;
    procSt.shelf.spec = true;
    procSt.shelf.tickets = true;
    procSt.shelf.ticketsTotal = 2;
    procSt.shelf.ticketsDoneCount = 0;
    for (const loc of ['ru', 'en']) {
      for (const artId of ['docs-agents', 'glossary', 'spec', 'tickets']) {
        const item = getViewModel(procSt, loc).shelf.find((x) => x.id === artId);
        const lines = item.preview.split('\n').filter((l) => l.trim().length > 0);
        assert.ok(lines.length >= 4 && lines.length <= 8, `[${loc}] domain ${domId} ${artId} preview must be 4–8 lines, got ${lines.length}`);
      }
    }
  }
});

test('BTW Ticket 05 (Slice 2): order errors (missing GLOSSARY.md, no SPEC.md, missing /clear between tickets) and /code-review bounces include concrete domain code/test conflicts (RU & EN)', () => {
  const { api } = loadKernel();

  // 1. Missing GLOSSARY.md / grilling on Stage 3 (webhooks, non-tutorial) -> concrete code/test conflict
  jumpV2Stage(api, 11, 2, { campaignRunCount: 0 });
  const stNoGloss = api.state();
  stNoGloss.shelf.docsAgents = true;
  stNoGloss.shelf.glossary = false;
  stNoGloss.mission.bugActive = false;
  stNoGloss.mission.bugFixed = true;
  stNoGloss.mission.grilled = false;
  stNoGloss.mission.multiTicket = true;
  api.restore(stNoGloss);
  api.step('to-spec');
  assert.equal(api.state().lastNotice, 'misalignment', 'to-spec before grilling must trigger misalignment');
  const misRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const misEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.match(misRu, /event_id|order_id|вебхук/i, `RU missing-glossary consequence must name a concrete code/test conflict, got: ${misRu}`);
  assert.match(misEn, /event_id|order_id|webhook/i, `EN missing-glossary consequence must name a concrete code/test conflict, got: ${misEn}`);

  // 2. Building without SPEC.md / TICKETS on Stage 1 (payments) vs Stage 4 (cart) -> distinct domain code/test conflicts
  api.reset(11);
  const st1 = api.state();
  st1.mission.tutorial = false;
  st1.shelf.docsAgents = true;
  st1.shelf.glossary = true;
  st1.mission.grilled = true;
  st1.mission.multiTicket = true;
  st1.mission.specDone = false;
  st1.mission.ticketsDone = false;
  api.restore(st1);
  api.step('implement');
  const noSpecPayRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const noSpecPayEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.match(noSpecPayRu, /402|checkout|idempotency|payment/i, `RU no-spec (payments) must name concrete code/test conflict, got: ${noSpecPayRu}`);
  assert.match(noSpecPayEn, /402|checkout|idempotency|payment/i, `EN no-spec (payments) must name concrete code/test conflict, got: ${noSpecPayEn}`);

  jumpV2Stage(api, 11, 3, { campaignRunCount: 0 }); // Stage 4: cart
  const st4 = api.state();
  st4.shelf.docsAgents = true;
  st4.shelf.glossary = true;
  st4.mission.grilled = true;
  st4.mission.uiFog = false;
  st4.mission.prototyped = true;
  st4.mission.prototypeReturned = true;
  st4.mission.specDone = false;
  st4.mission.ticketsDone = false;
  api.restore(st4);
  api.step('implement');
  const noSpecCartRu = getViewModel(api.state(), 'ru').feedback.consequence;
  assert.notEqual(noSpecPayRu, noSpecCartRu, 'Concrete conflict must vary by task domain (payments vs cart)');
  assert.match(noSpecCartRu, /купон|корзин|cart|discount/i, `RU no-spec (cart) must name concrete cart conflict, got: ${noSpecCartRu}`);

  // 3. Missing /clear between tickets -> concrete bleed conflict
  api.reset(11);
  const stDirty = api.state();
  stDirty.mission.tutorial = false;
  stDirty.shelf.docsAgents = true;
  stDirty.shelf.glossary = true;
  stDirty.shelf.spec = true;
  stDirty.shelf.tickets = true;
  stDirty.mission.grilled = true;
  stDirty.mission.specDone = true;
  stDirty.mission.ticketsDone = true;
  stDirty.mission.multiTicket = true;
  stDirty.mission.ticketsRemaining = 2;
  stDirty.mission.implementDirtyInWindow = true;
  api.restore(stDirty);
  api.step('implement');
  const dirtyRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const dirtyEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.match(dirtyRu, /мок|тест|3DS|checkout|тикет/i, `RU dirty-ticket consequence must name concrete conflict, got: ${dirtyRu}`);
  assert.match(dirtyEn, /mock|test|3DS|checkout|ticket/i, `EN dirty-ticket consequence must name concrete conflict, got: ${dirtyEn}`);

  // 4. /code-review bounce (Standards without GLOSSARY.md) -> concrete domain conflict in modal text
  let bounced = null;
  for (let seed = 1; seed <= 80 && !bounced; seed += 1) {
    jumpV2Stage(api, seed, 2, { campaignRunCount: 0 });
    const s = api.state();
    s.mission.domain = 'payments';
    s.mission.bugActive = false;
    s.mission.bugFixed = true;
    s.shelf.glossary = false;
    s.shelf.retroChips = [];
    s.shelf.denisBombs = [];
    s.mission.mudDebt = false;
    s.mission.archRefactored = true;
    s.mission.multiTicket = false;
    s.mission.grilled = true;
    s.mission.reviewBouncedOnce = false;
    s.stack = [{ id: 's1', kind: 'task', label: 'Clean', tokensK: 30, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    s.contextK = 30;
    api.restore(s);
    api.step('implement');
    if (api.state().mission.pendingReviewChoice) bounced = api.state();
  }
  assert.ok(bounced, 'Expected a deterministic Standards /code-review bounce');
  const revRu = getViewModel(bounced, 'ru').mission.pendingReviewChoice.text;
  const revEn = getViewModel(bounced, 'en').mission.pendingReviewChoice.text;
  assert.match(revRu, /isPaid|charge\.succeeded|checkout|billing/i, `RU review bounce must name concrete code conflict, got: ${revRu}`);
  assert.match(revEn, /isPaid|charge\.succeeded|checkout|billing/i, `EN review bounce must name concrete code conflict, got: ${revEn}`);
});

test('BTW Ticket 05 (Slice 3): Stage 4 /grill-with-docs offers 2-option GLOSSARY.md wording choice, updates live preview, and fresh agent verifies it after /clear (both branches, RU & EN)', () => {
  const { api } = loadKernel();

  const prepStage4ForGrill = () => {
    startCampaign(api, 11, { stageIndex: 3 }); // Stage 4: cart-oneclick-ui
    const s = api.state();
    s.shelf.docsAgents = true;
    s.mission.uiFog = false;
    s.mission.prototyped = true;
    s.mission.prototypeReturned = true;
    s.mission.reviewBouncedOnce = false;
    s.stack = [];
    s.contextK = 0;
    api.restore(s);
    assert.equal(api.step('grill'), true, 'Stage 4 /grill-with-docs must succeed');
  };

  // --- Branch A: Precise wording -> live preview update + clean fresh-agent pass after /clear ---
  prepStage4ForGrill();
  const obsPending = observe(api.state());
  assert.equal(obsPending.pendingGlossaryChoice, true, 'observe() must expose pendingGlossaryChoice=true');
  assert.deepEqual([...api.legalActions()].map((a) => (typeof a === 'string' ? a : a.id)).sort(), ['glossary_precise', 'glossary_vague']);

  const vmChoiceRu = getViewModel(api.state(), 'ru');
  const vmChoiceEn = getViewModel(api.state(), 'en');
  assert.ok(vmChoiceRu.mission.pendingGlossaryChoice, 'RU viewModel must expose pendingGlossaryChoice');
  assert.equal(vmChoiceRu.mission.pendingGlossaryChoice.options.length, 2);
  assert.equal(vmChoiceEn.mission.pendingGlossaryChoice.options.length, 2);

  assert.equal(api.step('glossary_precise'), true);
  assert.equal(observe(api.state()).pendingGlossaryChoice, false);
  assert.equal(observe(api.state()).glossaryWording, 'precise');

  const glossPreciseRu = getViewModel(api.state(), 'ru').shelf.find((x) => x.id === 'glossary').preview;
  const glossPreciseEn = getViewModel(api.state(), 'en').shelf.find((x) => x.id === 'glossary').preview;
  assert.match(glossPreciseRu, /один купон|заменяет предыдущий/i, `RU GLOSSARY.md preview must reflect precise choice, got:\n${glossPreciseRu}`);
  assert.match(glossPreciseEn, /one coupon|replaces the old one/i, `EN GLOSSARY.md preview must reflect precise choice, got:\n${glossPreciseEn}`);

  assert.equal(api.step('to-spec'), true);
  assert.equal(api.step('to-tickets'), true);
  assert.equal(api.step('clear'), true);
  // Force zero random review risk so we test the clean fresh-agent proof deterministically
  const stClean = api.state();
  stClean.repoHealth = 100;
  stClean.shelf.denisBombs = [];
  api.restore(stClean);
  api.step('implement');
  assert.equal(observe(api.state()).glossaryProofResult, 'clean', 'Precise wording must yield clean fresh-agent proof after /clear');
  const cleanMsgRu = getViewModel(api.state(), 'ru').feedback.consequence;
  const cleanMsgEn = getViewModel(api.state(), 'en').feedback.consequence;
  assert.match(cleanMsgRu, /cart\.discount\.test\.ts|GLOSSARY\.md/i);
  assert.match(cleanMsgEn, /cart\.discount\.test\.ts|GLOSSARY\.md/i);

  // --- Branch B: Vague wording -> live preview update + concrete test expectation mismatch after /clear ---
  prepStage4ForGrill();
  assert.equal(api.step('glossary_vague'), true);
  assert.equal(observe(api.state()).glossaryWording, 'vague');

  const glossVagueRu = getViewModel(api.state(), 'ru').shelf.find((x) => x.id === 'glossary').preview;
  const glossVagueEn = getViewModel(api.state(), 'en').shelf.find((x) => x.id === 'glossary').preview;
  assert.match(glossVagueRu, /пересчитать скидку по новому коду/i);
  assert.match(glossVagueEn, /recalculate the discount for the new code/i);

  assert.equal(api.step({ id: 'to-spec', target: 'rule' }), true);
  assert.equal(api.step('to-tickets'), true);
  assert.equal(api.step('clear'), true);
  api.step('implement');

  assert.equal(observe(api.state()).glossaryProofResult, 'mismatch', 'Vague wording must trigger fresh-agent expectation mismatch after /clear');
  assert.equal(observe(api.state()).pendingReviewChoice, true, 'Vague wording mismatch must surface concrete rework choice');
  const misRu = getViewModel(api.state(), 'ru').mission.pendingReviewChoice.text;
  const misEn = getViewModel(api.state(), 'en').mission.pendingReviewChoice.text;
  assert.match(misRu, /cart\.discount\.test\.ts.*800.*700/i, `RU mismatch must show concrete test failure, got: ${misRu}`);
  assert.match(misEn, /cart\.discount\.test\.ts.*800.*700/i, `EN mismatch must show concrete test failure, got: ${misEn}`);
  assert.equal(api.step('review_fix'), true, 'Player must be able to resolve the vague-glossary mismatch via review_fix');
});

test('Ticket 03 (Slice 2): Act 2-3 mission texts and MID_STAGE_EVENTS contain no slash-command answer spoilers (RU + EN)', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');
  const slashCmdRe = /\/(setup|wait-what|triage|research|grill-me|grill-with-docs|grill|to-spec|to-tickets|handoff|prototype|implement-spec|implement|code-review|compact|clear|retro|wayfinder|wizard|questionnaire|arch-review|improve-codebase-architecture|diagnosing-bugs|subagent)\b/i;

  // 1. MID_STAGE_EVENTS (oauth_wall & jargon_burst) text & bark in RU + EN
  for (const evId of ['oauth_wall', 'jargon_burst']) {
    for (const field of ['text', 'bark']) {
      const key = `midEvent_${evId}_${field}`;
      assert.equal(slashCmdRe.test(ru[key]), false, `RU ${key} must not spoil a slash command: ${ru[key]}`);
      assert.equal(slashCmdRe.test(en[key]), false, `EN ${key} must not spoil a slash command: ${en[key]}`);
    }
  }

  // 2. Act 2-3 campaign scenarios (archetypes belonging to STAGE_SLOTS with act >= 2)
  const act23Archetypes = new Set(STAGE_SLOTS.filter((sl) => sl.act >= 2).map((sl) => sl.archetype));
  const act23Scenarios = SCENARIO_POOL.filter((sc) => act23Archetypes.has(sc.archetype));
  assert.ok(act23Scenarios.length >= 15, `Expected Act 2-3 scenarios, got ${act23Scenarios.length}`);
  for (const sc of act23Scenarios) {
    for (const field of ['mission', 'bark']) {
      const key = `sc_${sc.id}_${field}`;
      assert.equal(slashCmdRe.test(ru[key]), false, `RU ${key} must not spoil a slash command: ${ru[key]}`);
      assert.equal(slashCmdRe.test(en[key]), false, `EN ${key} must not spoil a slash command: ${en[key]}`);
    }
    assert.equal(slashCmdRe.test(sc.missionText || ''), false, `scenarios.js ${sc.id}.missionText must not spoil a slash command: ${sc.missionText}`);
    assert.equal(slashCmdRe.test(sc.bark || ''), false, `scenarios.js ${sc.id}.bark must not spoil a slash command: ${sc.bark}`);
  }
});

test('Ticket 03 (Slice 3): Two-step requestHint (Level 1 symptom -> Level 2 card + rank A cap) and Stage 9 Check Shift (RU + EN)', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;
  const slashCmdRe = /\/(setup|wait-what|triage|research|grill-me|grill-with-docs|grill|to-spec|to-tickets|handoff|prototype|implement-spec|implement|code-review|compact|clear|retro|wayfinder|wizard|questionnaire|arch-review|improve-codebase-architecture|diagnosing-bugs|subagent)\b/i;

  // 1. Stage 4: Level 1 returns symptom cue without actionId and does not cap S rank
  jumpV2Stage(api, 11, 3); // Stage 4
  const st4 = api.state();
  st4.score = 1450;
  st4.repoHealth = 100;
  st4.badMoves = 0;
  api.restore(st4);
  assert.equal(GAME_RULES.computeRank(api.state(), 'en').rank, 'S', 'Clean high-score state must qualify for S rank');

  const s4Live = api.state();
  const l1Ru = requestHint(s4Live, 'ru', { level: 1 });
  const l1En = requestHint(s4Live, 'en', { level: 1 });
  assert.equal(l1Ru.level, 1);
  assert.equal(l1En.level, 1);
  assert.equal(l1Ru.actionId, null, 'Level 1 hint must NOT reveal actionId');
  assert.equal(l1En.actionId, null, 'EN Level 1 hint must NOT reveal actionId');
  assert.equal(l1Ru.canRevealDirect, true);
  assert.equal(l1Ru.checkShiftBlocked, false);
  assert.ok(l1Ru.text.length > 10 && l1Ru.text.length <= 125, `RU L1 text budget: ${l1Ru.text}`);
  assert.ok(l1En.text.length > 10 && l1En.text.length <= 125, `EN L1 text budget: ${l1En.text}`);
  assert.equal(cyrillicRe.test(l1En.text), false, `EN L1 text leaked Cyrillic: ${l1En.text}`);
  assert.equal(cyrillicRe.test(l1En.bark), false, `EN L1 bark leaked Cyrillic: ${l1En.bark}`);
  assert.equal(slashCmdRe.test(l1Ru.text), false, `RU L1 text must not contain slash command: ${l1Ru.text}`);
  assert.equal(slashCmdRe.test(l1En.text), false, `EN L1 text must not contain slash command: ${l1En.text}`);
  assert.equal(s4Live.directHintsUsed || 0, 0, 'Level 1 must not increment directHintsUsed');
  assert.equal(GAME_RULES.computeRank(s4Live, 'en').rank, 'S', 'Level 1 must NOT cap S rank');

  // 2. Stage 4: Level 2 reveals optimal card, increments directHintsUsed, and caps rank at A
  const l2Ru = requestHint(s4Live, 'ru', { level: 2, record: true });
  assert.equal(l2Ru.level, 2);
  assert.equal(l2Ru.actionId, 'handoff', 'Stage 4 Level 2 should point to optimal move (/handoff)');
  assert.equal(s4Live.directHintsUsed, 1);
  assert.equal(s4Live.mission.directHintsUsed, 1);

  // Re-localizing Level 2 with record: false must not double-count
  const l2En = requestHint(s4Live, 'en', { level: 2, record: false });
  assert.equal(l2En.level, 2);
  assert.equal(l2En.actionId, 'handoff');
  assert.equal(cyrillicRe.test(l2En.text), false);
  assert.equal(s4Live.directHintsUsed, 1);

  const cappedRankRu = GAME_RULES.computeRank(s4Live, 'ru');
  const cappedRankEn = GAME_RULES.computeRank(s4Live, 'en');
  assert.equal(cappedRankRu.rank, 'A', 'Direct Level 2 hint must cap S rank to A');
  assert.equal(cappedRankEn.rank, 'A', 'EN Direct Level 2 hint must cap S rank to A');
  assert.equal(cappedRankRu.cappedByHint, true);

  // 3. Stage 9 Check Shift: checkShift=true, Level 1 works, Level 2 is blocked with explanation
  jumpV2Stage(api, 17, 7); // Stage 8
  assert.equal(getViewModel(api.state(), 'ru').mission.checkShift, false, 'Stage 8 is not Check Shift');

  jumpV2Stage(api, 17, 9); // Stage 10
  assert.equal(getViewModel(api.state(), 'ru').mission.checkShift, false, 'Stage 10 is not Check Shift');

  jumpV2Stage(api, 17, 8); // Stage 9
  const vm9Ru = getViewModel(api.state(), 'ru');
  const vm9En = getViewModel(api.state(), 'en');
  assert.equal(vm9Ru.mission.checkShift, true, 'Stage 9 must be marked checkShift=true');
  assert.equal(vm9En.mission.checkShift, true, 'EN Stage 9 must be marked checkShift=true');

  const s9Live = api.state();
  const s9L1Ru = requestHint(s9Live, 'ru', { level: 1 });
  const s9L1En = requestHint(s9Live, 'en', { level: 1 });
  assert.equal(s9L1Ru.level, 1);
  assert.equal(s9L1Ru.actionId, null);
  assert.equal(s9L1Ru.canRevealDirect, false, 'Stage 9 Check Shift must advertise canRevealDirect=false');
  assert.equal(slashCmdRe.test(s9L1Ru.text), false);
  assert.equal(cyrillicRe.test(s9L1En.text), false);

  const s9L2Ru = requestHint(s9Live, 'ru', { level: 2, record: true });
  const s9L2En = requestHint(s9Live, 'en', { level: 2, record: true });
  assert.equal(s9L2Ru.actionId, null, 'Stage 9 Check Shift must NEVER reveal actionId on Level 2');
  assert.equal(s9L2En.actionId, null, 'EN Stage 9 Check Shift must NEVER reveal actionId on Level 2');
  assert.equal(s9L2Ru.blocked, true);
  assert.equal(s9L2Ru.checkShiftBlocked, true);
  assert.equal(s9L2En.checkShiftBlocked, true);
  assert.equal(s9Live.directHintsUsed || 0, 0, 'Blocked Level 2 on Stage 9 must not increment directHintsUsed');
  assert.ok(s9L2Ru.text.length > 10, `RU Check Shift blocked text missing: ${s9L2Ru.text}`);
  assert.ok(s9L2En.text.length > 10 && !cyrillicRe.test(s9L2En.text), `EN Check Shift blocked text invalid: ${s9L2En.text}`);
});

test('BTW Ticket 07 (Slice 1): Live wayfinder:map schema, auto-resolved research branch, Repo Files preview, and Stage 7 inplace vs Stage 10 / Free Run spec', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Stage 7 (roguelite_v1 db-zero-downtime-map) must have destination: 'inplace' and live wayfinder schema
  jumpRogueliteStage(api, 11, 6, { runDay: 3 }); // Stage 7 (inplace)
  const s7Before = api.state();
  assert.equal(s7Before.mission.scenarioId, 'db-zero-downtime-map');
  assert.equal(s7Before.mission.wayfinderConfig.destination, 'inplace', 'Stage 7 db-zero-downtime-map in roguelite_v1 must use Destination: inplace');
  assert.equal(s7Before.mission.multiTicket, false, 'inplace wayfinder must not require /to-spec or /to-tickets');

  api.step('wayfinder');
  const s7 = api.state();
  assert.equal(s7.ok, true);
  assert.equal(s7.lastNotice, 'wayfinderCharted');
  const wf7 = s7.shelf.wayfinderMap;
  assert.ok(wf7, 'First /wayfinder call must create S.shelf.wayfinderMap');
  assert.equal(wf7.destination, 'inplace');
  assert.ok(Array.isArray(wf7.tickets) && wf7.tickets.length >= 3, 'wayfinderMap must have typed frontier branches including research');
  assert.ok(Array.isArray(wf7.decisionsSoFar) && wf7.decisionsSoFar.length >= 1, 'Auto-resolved research branch must be recorded in decisionsSoFar');
  assert.ok(Array.isArray(wf7.fogOfWar) && wf7.fogOfWar.length >= 1, 'wayfinderMap must include Fog of War (Not yet specified) items');
  assert.ok(Array.isArray(wf7.outOfScope) && wf7.outOfScope.length >= 1, 'wayfinderMap must include Out of Scope section');

  const resBranch = wf7.tickets.find((t) => t.type === 'research');
  assert.ok(resBranch, 'Stage 7 wayfinderMap must include a type: "research" branch');
  assert.equal(resBranch.status, 'auto_resolved', 'research branch must auto-resolve in background subagent on chart');
  assert.equal(resBranch.resolved, true);
  const openBranches = wf7.tickets.filter((t) => t.status === 'open');
  assert.equal(openBranches.length, 2, 'Two non-research frontier branches must remain open after charting');
  assert.ok(openBranches.every((t) => ['grilling', 'prototype', 'task'].includes(t.type)), 'Open branches must have valid types');
  assert.equal(wf7.resolved, 1, 'Auto-resolved research branch counts toward resolved');

  // Clickable Repo Files item must expose live wayfinder:map sections in RU and EN
  for (const loc of ['ru', 'en']) {
    const items = GAME_RULES.getShelfItems(s7, loc);
    const wfItem = items.find((it) => it.id === 'wayfinder-map');
    assert.ok(wfItem, `${loc}: wayfinder-map item must appear in Repo Files`);
    assert.equal(wfItem.destination, 'inplace');
    assert.ok(Array.isArray(wfItem.decisionsSoFar) && wfItem.decisionsSoFar.length >= 1, `${loc}: decisionsSoFar exposed`);
    assert.ok(Array.isArray(wfItem.fogOfWar) && wfItem.fogOfWar.length >= 1, `${loc}: fogOfWar exposed`);
    assert.ok(Array.isArray(wfItem.outOfScope) && wfItem.outOfScope.length >= 1, `${loc}: outOfScope exposed`);
    if (loc === 'ru') {
      assert.ok(wfItem.preview.includes('Цель:'), `RU preview must show Цель: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('Принятые решения:'), `RU preview must show Принятые решения: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('Не уточнено:'), `RU preview must show Не уточнено: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('Вне рамок:'), `RU preview must show Вне рамок: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('[исследование]'), `RU preview must show localized [исследование] tag: ${wfItem.preview}`);
      assert.equal(/Destination:|Decisions so far|Not yet specified|Out of Scope|\[(?:research|grilling|prototype|task)\]/.test(wfItem.preview), false,
        `RU wayfinder preview must not leak raw English labels: ${wfItem.preview}`);
    } else {
      assert.ok(wfItem.preview.includes('Destination:'), `EN preview must show Destination: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('Decisions so far'), `EN preview must show Decisions so far: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('Not yet specified'), `EN preview must show Not yet specified (Fog of War): ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('Out of Scope'), `EN preview must show Out of Scope: ${wfItem.preview}`);
      assert.ok(wfItem.preview.includes('[research]'), `EN preview must show typed branch tags: ${wfItem.preview}`);
      assert.equal(cyrillicRe.test(wfItem.preview), false, `EN wayfinder preview leaked Cyrillic: ${wfItem.preview}`);
      assert.equal(cyrillicRe.test(wfItem.label), false, `EN wayfinder label leaked Cyrillic: ${wfItem.label}`);
    }
  }

  // 2. Stage 10 (Friday Boss) must have contrasting destination: 'spec' with the same live map
  jumpRogueliteStage(api, 11, 9); // Stage 10
  const s10 = api.state();
  assert.equal(s10.mission.wayfinderConfig.destination, 'spec', 'Stage 10 must use Destination: /to-spec');
  api.step('subagent');
  if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) api.step('wait-what');
  if (api.state().mission.externalUnknown && !api.state().mission.researched) api.step('research');
  if (api.state().mission.stakeholderBlocked && !api.state().mission.questionnaireDone) api.step('questionnaire');
  api.step('wayfinder');
  const wf10 = api.state().shelf.wayfinderMap;
  assert.ok(wf10, 'Stage 10 /wayfinder must chart live map');
  assert.equal(wf10.destination, 'spec');
  assert.ok(wf10.tickets.some((t) => t.type === 'research' && t.status === 'auto_resolved'), 'Stage 10 research branch auto-resolves');

  // 3. Free Run wayfinder_epic node must ALWAYS use destination: 'spec' even if drawing db-zero-downtime-map
  const { api: runApi } = loadKernel();
  let checkedFreeRunWf = false;
  for (let seed = 1; seed <= 15 && !checkedFreeRunWf; seed++) {
    startRun(runApi, seed);
    for (let step = 0; step < 60 && !checkedFreeRunWf && runApi.status() === 'playing'; step++) {
      const st = runApi.state();
      if (st.run.phase === 'map') {
        const choices = st.run.currentChoices || [];
        const idx = choices.findIndex((c) => c.type === 'wayfinder_epic');
        if (idx >= 0) {
          runApi.step(`choose_node_${idx}`);
          const m = runApi.state().mission;
          assert.equal(m.wayfinderConfig.destination, 'spec', `Free Run wayfinder_epic (seed ${seed}, ${m.scenarioId}) must use Destination: /to-spec`);
          checkedFreeRunWf = true;
          break;
        }
      }
      const act = chooseAction({ branchStrategy: 'left' }, { observation: observe(runApi.state()), legal: runApi.legalActions() });
      runApi.step(act);
    }
  }
  assert.equal(checkedFreeRunWf, true, 'Must find a Free Run seed with wayfinder_epic node');
});

test('BTW Ticket 07 (Slice 2): Frontier branch picker after /clear, Fog of War -> Out of Scope (+1h saved), Decisions so far, and inplace vs /to-spec exit', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. roguelite_v1 Stage 7 (db-zero-downtime-map, destination: inplace) -> modal branch picker
  jumpRogueliteStage(api, 11, 6, { runDay: 3 });
  api.step('wayfinder'); // Session 1: chart + auto-resolve research
  assert.equal(api.state().shelf.wayfinderMap.resolved, 1);
  assert.equal(api.state().shelf.wayfinderMap.total, 3);

  // Same session without /clear must fail
  api.step('wayfinder');
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'wayfinderNeedClear');

  // Clear -> direct frontier branch cards in hand (no blocking modal!)
  api.step('clear');
  const sPick = api.state();
  assert.equal(sPick.ok, true);
  assert.equal(Boolean(sPick.mission.pendingWayfinderChoice), false, 'roguelite_v1 directWayfinderBranchCards must NOT open blocking pendingWayfinderChoice');
  const legalPick = Array.from(api.legalActions().map((a) => a.id));
  assert.ok(legalPick.includes('wayfinder_pick_wf-1') && legalPick.includes('wayfinder_pick_wf-2'), `Expected direct branch cards in legal actions, got ${legalPick}`);

  const vmPickRu = getViewModel(sPick, 'ru');
  const vmPickEn = getViewModel(sPick, 'en');
  const ruBranches = vmPickRu.actions.skills.filter((a) => a.id.startsWith('wayfinder_pick_'));
  const enBranches = vmPickEn.actions.skills.filter((a) => a.id.startsWith('wayfinder_pick_'));
  assert.equal(ruBranches.length, 2);
  assert.equal(ruBranches[0].branchType, 'grilling');
  assert.equal(ruBranches[0].hasFogLink, true);
  for (const b of enBranches) {
    assert.equal(cyrillicRe.test(b.label), false, `EN branch card label leaked Cyrillic: ${b.label}`);
    assert.equal(cyrillicRe.test(b.branchTitle || ''), false, `EN branch title leaked Cyrillic: ${b.branchTitle}`);
  }

  // Pick key branch wf-1 directly -> resolves branch, records decision, lifts Fog of War -> Out of Scope with +1h saved!
  const hoursBeforePick = sPick.hoursLeft;
  api.step('wayfinder_pick_wf-1');
  const sAfter1 = api.state();
  assert.equal(sAfter1.ok, true);
  assert.equal(Boolean(sAfter1.mission.pendingWayfinderChoice), false);
  assert.equal(sAfter1.shelf.wayfinderMap.resolved, 2);
  assert.equal(sAfter1.shelf.wayfinderMap.decisionsSoFar.length, 2);
  assert.equal(sAfter1.shelf.wayfinderMap.fogOfWar[0].status, 'out_of_scope', 'Fog of War item must graduate to out_of_scope');
  assert.ok(sAfter1.shelf.wayfinderMap.outOfScope.some((o) => o.id === 'fog-1' && o.fromFog === true), 'Graduated Fog item must appear in outOfScope');
  assert.equal(sAfter1.hoursLeft, hoursBeforePick, 'Direct wayfinder_pick costs 1h and lifts Fog of War for +1h net 0h');
  assert.equal(sAfter1.shelf.wayfinderMap.hoursSavedTotal, 1);

  // Clear -> resolve last remaining branch directly -> map cleared -> direct /implement (inplace, no /to-spec!)
  api.step('clear');
  api.step('wayfinder_pick_wf-2');
  const sDone7 = api.state();
  assert.equal(sDone7.ok, true);
  assert.equal(Boolean(sDone7.mission.pendingWayfinderChoice), false);
  assert.equal(sDone7.shelf.wayfinderMap.resolved, 3);
  assert.equal(sDone7.shelf.wayfinderMap.decisionsSoFar.length, 3);
  assert.equal(sDone7.mission.wayfound, true);
  assert.equal(sDone7.mission.grilled, true);
  const legalAfter7 = api.legalActions().map((a) => a.id);
  assert.ok(legalAfter7.includes('implement'), 'Stage 7 inplace exit must offer direct /implement');
  assert.equal(sDone7.mission.multiTicket, false, 'Stage 7 inplace exit must NOT require /to-spec');
  assert.equal(GAME_RULES.recommendAction(sDone7, legalAfter7), 'implement', 'Stage 7 inplace exit must recommend direct /implement');
  api.step('implement');
  assert.equal(api.state().ok, true);
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.equal(api.state().mission.retroWindow, true, 'Stage 7 inplace /implement completes directly into /retro');

  // 2. roguelite_v1 Stage 10 (pay-friday-boss, destination: spec) uses direct branch cards in hand and exits to /to-spec
  jumpRogueliteStage(api, 11, 9);
  api.step('subagent');
  if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) api.step('wait-what');
  if (api.state().mission.externalUnknown && !api.state().mission.researched) api.step('research');
  if (api.state().mission.stakeholderBlocked && !api.state().mission.questionnaireDone) api.step('questionnaire');
  api.step('wayfinder');
  api.step('clear');
  const legal10 = api.legalActions().map((a) => a.id);
  assert.ok(legal10.includes('wayfinder_pick_wf-1') && legal10.includes('wayfinder_pick_wf-2'), 'Stage 10 must deal direct branch cards in hand');
  const h10 = api.state().hoursLeft;
  api.step('wayfinder_pick_wf-1');
  assert.equal(api.state().hoursLeft, h10, 'Stage 10 direct pick (-1h) + Fog of War graduation (+1h) nets 0h');
  api.step('clear');
  api.step('wayfinder_pick_wf-2');
  assert.equal(api.state().mission.wayfound, true);
  assert.equal(api.state().mission.multiTicket, true);
  assert.ok(api.legalActions().some((a) => a.id === 'to-spec'), 'Stage 10 spec exit must lead to /to-spec');
});

test('Ticket 06 (Slice 1): Contextual /retro slot 1 matches stage threat/failure class and guardrail intercepts cite origin stage (RU + EN)', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. roguelite_v1 Stage 6 (mudDebt cleared) -> slot 1 must be deep_modules; slot 2 from remaining pool; slot 3 when capriceDone
  jumpRogueliteStage(api, 11, 5, { runDay: 3 }); // roguelite_v1 Stage 6 (auth-middleware-debt)
  const s6 = api.state();
  s6.shelf.retroChips = [];
  s6.shelf.collectedRetroChips = [];
  s6.shelf.retroChipMeta = {};
  s6.mission.caprice = null;
  s6.mission.capriceDone = false;
  api.restore(s6);
  assert.equal(api.step('arch'), true);
  assert.equal(api.step('grill'), true);
  // Clear Stack so noisySpec/Risk Zone bounce does not override deep_modules contextual slot 1
  {
    const s6BeforeBuild = api.state();
    s6BeforeBuild.mission.noisySpec = false;
    s6BeforeBuild.mission.reviewBouncedOnce = true;
    api.restore(s6BeforeBuild);
  }
  assert.equal(api.step('implement'), true);
  const s6Retro = api.state();
  assert.equal(s6Retro.mission.retroWindow, true, 'Stage 6 must open /retro window');
  assert.equal(s6Retro.mission.retroChoices.length, 2, 'Normal /retro must offer 2 choices');
  assert.equal(s6Retro.mission.retroChoices[0], 'deep_modules', `Stage 6 cleared mudDebt slot 1 must be deep_modules, got ${s6Retro.mission.retroChoices}`);
  assert.notEqual(s6Retro.mission.retroChoices[1], 'deep_modules', 'Slot 2 must be distinct from slot 1');

  // With Lena Caprice done -> 3 choices, slot 1 still contextual
  jumpRogueliteStage(api, 11, 5, { runDay: 3 });
  const s6Cap = api.state();
  s6Cap.shelf.retroChips = [];
  s6Cap.shelf.collectedRetroChips = [];
  s6Cap.mission.caprice = { id: 'zero_mistakes', bonusScore: 45 };
  api.restore(s6Cap);
  assert.equal(api.step('arch'), true);
  assert.equal(api.step('grill'), true);
  // Clear Stack so noisySpec/Risk Zone bounce does not override deep_modules contextual slot 1
  {
    const s6BeforeBuild = api.state();
    s6BeforeBuild.mission.noisySpec = false;
    s6BeforeBuild.mission.reviewBouncedOnce = true;
    api.restore(s6BeforeBuild);
  }
  assert.equal(api.step('implement'), true);
  assert.equal(api.state().mission.retroChoices.length, 3, 'Caprice done must expand /retro to 3 choices');
  assert.equal(api.state().mission.retroChoices[0], 'deep_modules', 'Slot 1 must remain contextual deep_modules with Caprice');

  // 2. Stage 8 (humanWall, roguelite_v1) -> slot 1 must be auto_wizard
  jumpRogueliteStage(api, 19, 7, { runDay: 3 }); // roguelite_v1 Stage 8 (non-boss day)
  const s8 = api.state();
  s8.shelf.retroChips = [];
  s8.shelf.collectedRetroChips = [];
  api.restore(s8);
  assert.equal(api.step('questionnaire'), true);
  if (api.state().mission.handoffExternal && !api.state().mission.handoffExternalDone) assert.equal(api.step('handoff'), true);
  assert.equal(api.step('grill'), true);
  assert.equal(api.step('wizard'), true);
  assert.equal(api.step('implement'), true);
  if (api.state().mission.pendingReviewChoice) assert.equal(api.step('review_fix'), true);
  assert.equal(api.state().mission.retroChoices[0], 'auto_wizard', `Stage 8 humanWall slot 1 must be auto_wizard, got ${api.state().mission.retroChoices}`);

  // 3. Stage with jargonFog (roguelite_v1 Stage 5) -> slot 1 must be fresh_glossary; installing it records origin stage 5
  jumpRogueliteStage(api, 11, 4, { runDay: 3 }); // roguelite_v1 Stage 5 (non-boss day)
  const s5 = api.state();
  s5.shelf.retroChips = [];
  s5.shelf.collectedRetroChips = [];
  s5.shelf.retroChipMeta = {};
  api.restore(s5);
  assert.equal(api.step('wait-what'), true);
  if (api.state().mission.externalUnknown && !api.state().mission.researched) assert.equal(api.step('research'), true);
  assert.equal(api.step('grill-me'), true);
  assert.equal(api.state().mission.retroWindow, true);
  assert.equal(api.state().mission.retroChoices[0], 'fresh_glossary', `Stage 5 jargonFog slot 1 must be fresh_glossary, got ${api.state().mission.retroChoices}`);
  assert.equal(api.step('retro-a'), true);
  assert.equal(api.state().shelf.retroChipMeta?.fresh_glossary?.stageNum, 3, 'Installing fresh_glossary on Day 3 must store stageNum=3');

  // 4. When fresh_glossary (installed on Stage 5) intercepts a repeat jargon_burst in Risk Zone (roguelite_v1), consequence cites Stage 5 (RU + EN)
  let verifiedJargonIntercept = false;
  for (let seed = 1; seed <= 80 && !verifiedJargonIntercept; seed++) {
    jumpRogueliteStage(api, seed, 5, { runDay: 3 }); // roguelite_v1 Stage 6
    const st = api.state();
    st.shelf.glossary = true;
    st.shelf.retroChips = ['fresh_glossary'];
    st.shelf.retroChipMeta = { fresh_glossary: { stageNum: 5 } };
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.midEventsFired = [];
    st.mission.grilled = false;
    st.stack = [{ id: 'risk-blk', kind: 'task', label: 'x', tokensK: 108, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    st.contextK = 108;
    api.restore(st);
    if (api.step('grill-me') && api.state().synergyState.triggeredThisStep.includes('fresh_glossary')) {
      const vmRu = getViewModel(api.state(), 'ru');
      const vmEn = getViewModel(api.state(), 'en');
      assert.ok(vmRu.feedback.consequence.includes('5') && /Свежий словарь/i.test(vmRu.feedback.consequence), `RU intercept must cite guardrail & Stage 5: ${vmRu.feedback.consequence}`);
      assert.ok(vmEn.feedback.consequence.includes('5') && /Fresh Glossary/i.test(vmEn.feedback.consequence), `EN intercept must cite guardrail & Stage 5: ${vmEn.feedback.consequence}`);
      assert.equal(cyrillicRe.test(vmEn.feedback.consequence), false, `EN intercept must have 0 Cyrillic: ${vmEn.feedback.consequence}`);
      verifiedJargonIntercept = true;
    }
  }
  assert.equal(verifiedJargonIntercept, true, 'fresh_glossary intercept with origin stage must trigger deterministically');

  // 5. When tdd_seams (installed on Stage 3) intercepts a build failure, consequence cites Stage 3 (RU + EN)
  jumpRogueliteStage(api, 7, 3); // roguelite_v1 multiTicket stage
  const sTdd = api.state();
  sTdd.shelf.retroChips = ['tdd_seams'];
  sTdd.shelf.retroChipMeta = { tdd_seams: { stageNum: 3 } };
  sTdd.mission.jargonFog = false;
  sTdd.mission.jargonCleared = true;
  sTdd.mission.uiFog = false;
  sTdd.mission.prototyped = true;
  sTdd.mission.prototypeReturned = true;
  sTdd.mission.grilled = true;
  sTdd.mission.specDone = true;
  sTdd.mission.ticketsDone = true;
  sTdd.mission.implementDirtyInWindow = true;
  api.restore(sTdd);
  assert.equal(api.step('implement'), true);
  const vmTddRu = getViewModel(api.state(), 'ru');
  const vmTddEn = getViewModel(api.state(), 'en');
  assert.ok(vmTddRu.feedback.consequence.includes('3'), `RU tdd_seams intercept must cite Stage 3: ${vmTddRu.feedback.consequence}`);
  assert.ok(vmTddEn.feedback.consequence.includes('3') && !cyrillicRe.test(vmTddEn.feedback.consequence), `EN tdd_seams intercept must cite Stage 3 with 0 Cyrillic: ${vmTddEn.feedback.consequence}`);
});

test('Ticket 06 (Slice 2): roguelite_v1 fresh_glossary leaves starting jargonFog intact on Stages 5, 9, and 10 so /wait-what is still practiced', () => {
  const { api } = loadKernel();

  // Transition into Stage 5, Stage 9, and Stage 10 in roguelite_v1 while owning fresh_glossary + GLOSSARY.md
  for (const targetNum of [5, 9, 10]) {
    api.reset(11);
    const st = api.state();
    st.mode = 'run';
    st.shelf.glossary = true;
    st.shelf.retroChips = ['fresh_glossary'];
    st.shelf.retroChipMeta = { fresh_glossary: { stageNum: 2 } };
    const targetIdx = st.future.findIndex((f) => f.num === targetNum);
    assert.ok(targetIdx >= 0, `Campaign must include Stage ${targetNum}`);
    st.future = st.future.slice(targetIdx);
    st.mission.retroWindow = true;
    st.mission.retroCleared = false;
    st.mission.retroChoices = ['quick_clear', 'smart_compact'];
    api.restore(st);
    assert.equal(api.step('retro-a'), true, `Should advance into Stage ${targetNum}`);
    const next = api.state();
    assert.equal(next.mission.num, targetNum);
    assert.equal(next.mission.jargonFog, true, `Stage ${targetNum} starting jargonFog must NOT be auto-cleared by fresh_glossary`);
    assert.equal(next.mission.jargonCleared, false, `Stage ${targetNum} starting jargonCleared must remain false`);
    assert.equal(next.stack.some((b) => b.jargon), true, `Stage ${targetNum} starting jargon block must stay in Stack`);
    assert.equal(
      GAME_RULES.getActiveSynergies(next).find((s) => s.id === 'fresh_glossary').usesLeft,
      1,
      `fresh_glossary must preserve its 1/1 use for repeat Risk Zone bursts on Stage ${targetNum}`,
    );
    assert.ok(api.legalActions().some((a) => (typeof a === 'string' ? a : a.id) === 'wait-what'), `/wait-what must remain legal on Stage ${targetNum}`);
  }
});

test('Ticket 06 (Slice 3): Stage 5 offRepo has realistic hoursBudget without D2, and D2 fires reliably on Risk Zone stages', () => {
  const { api } = loadKernel();

  // 1. Stage 5 slot drops non-working D2 and keeps D1
  assert.deepEqual(STAGE_SLOTS[4].dilemmas, ['D1'], `Stage 5 dilemmas must be ['D1'], got ${STAGE_SLOTS[4].dilemmas}`);

  // 2. Curated Stage 5 (lena-pitch-offrepo) has realistic hoursBudget (6-8h, not 15h) and clean /grill-me vs /grill-with-docs contrast
  jumpV2Stage(api, 11, 4); // Stage 5 curated
  const s5 = api.state();
  assert.equal(s5.mission.scenarioId, 'lena-pitch-offrepo');
  assert.equal(s5.mission.offRepo, true);
  assert.equal(s5.hoursLimit, 5, `Curated offRepo Stage 5 hoursBudget must be 5h per spec 3.1, got ${s5.hoursLimit}`);
  const d5 = getViewModel(s5, 'ru').mission.activeDilemmas.map((d) => d.id);
  assert.equal(d5.includes('risk-vs-clear'), false, 'Stage 5 offRepo must not show non-working D2');

  // 3. Repeat-run in-repo Stage 5 retains full multi-ticket budget (>=10h) in roguelite_v1 (ship_week_v2 pins Stage 5 as offRepo)
  jumpRogueliteStage(api, 11, 4, { campaignRunCount: 1, recentScenarios: ['lena-pitch-offrepo'] });
  const s5InRepo = api.state();
  assert.equal(s5InRepo.mission.offRepo, false);
  assert.ok(s5InRepo.hoursLimit >= 10, `In-repo repeat Stage 5 must keep full multi-ticket budget (>=10h even with tight-deadline), got ${s5InRepo.hoursLimit}`);

  // 4. D2 (risk-vs-clear) fires reliably on Stage 9 (enters Risk Zone in roguelite_v1)
  jumpRogueliteStage(api, 11, 8); // Stage 9
  assert.equal(api.step('wait-what'), true);
  const d9 = getViewModel(api.state(), 'ru').mission.activeDilemmas.map((d) => d.id);
  assert.ok(d9.includes('risk-vs-clear'), `D2 (risk-vs-clear) must fire reliably on Stage 9 in Risk Zone, got ${d9}`);
});

test('Ticket 06 (Slice 4): Curated Act 2-3 Stage 9 makes /compact the honest optimal mid-phase move (no Repo Files artifacts yet, no heavy Subagent noise)', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 8); // roguelite_v1 Stage 9 (pay-nightshift-pack, noisyK=0)
  const s9 = api.state();
  assert.equal(s9.mission.scenarioId, 'pay-nightshift-pack');
  const obs0 = GAME_RULES.env.observe(s9);
  assert.equal(obs0.noisyK, 0, `Stage 9 curated /compact case must have no heavy Subagent noise (noisyK=0), got ${obs0.noisyK}`);
  assert.ok(obs0.contextK > obs0.smartZoneLimit, `Stage 9 must start in Risk Zone (>100k), got ${obs0.contextK}`);

  // Step 1: clear starting jargon fog
  assert.equal(GAME_RULES.recommendAction(api.state(), publicLegal(api)), 'wait-what');
  assert.equal(api.step('wait-what'), true);

  // Step 2: mid-phase (not yet grilled, no SPEC/TICKETS in Repo Files, no heavy noise) -> /compact is the honest optimal move!
  const afterWait = api.state();
  assert.equal(afterWait.mission.grilled, false);
  const obsAfter = GAME_RULES.env.observe(afterWait);
  assert.equal(obsAfter.noisyK, 0);
  const rec = GAME_RULES.recommendAction(afterWait, publicLegal(api));
  assert.equal(rec, 'compact', `Expected honest optimal move to be 'compact', got '${rec}' (contextK=${afterWait.contextK})`);
  const policyAct = chooseAction({}, { observation: obsAfter, legal: publicLegal(api) });
  assert.equal(policyAct, 'compact', `Auto-solver policy must also choose 'compact', got '${policyAct}'`);

  assert.equal(api.step('compact'), true);
  assert.equal(api.state().ok, true, '/compact must succeed cleanly with K3:follow');
  assert.equal(api.state().lastNotice, 'compactSaved');
});

test('Ticket 06 (Slice 5): Curated Act 3 Stage 8 (ana-oauth-wall) provides a non-prototype /handoff case (colleague / another harness) in RU + EN', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;
  jumpRogueliteStage(api, 19, 7, { runDay: 3 }); // Stage 8 (ana-oauth-wall, roguelite_v1 non-prototype external handoff)
  const s8 = api.state();
  assert.equal(s8.mission.scenarioId, 'ana-oauth-wall');
  assert.equal(s8.mission.act, 3);
  assert.equal(s8.mission.uiFog, false, 'Stage 8 must NOT be a prototype scenario');
  assert.equal(s8.mission.handoffExternal, true, 'Stage 8 must require non-prototype external /handoff');
  assert.equal(s8.mission.handoffExternalDone, false);

  // Offload heavy 48k noise first, then clear stakeholder + grill + wizard, leaving only handoffExternal
  assert.equal(api.step('subagent'), true);
  assert.equal(api.step('questionnaire'), true);
  assert.equal(api.step('grill'), true);
  assert.equal(api.step('wizard'), true);

  // Now recommendAction, policy, and requestHint (L1 + L2) must point to /handoff
  const preHandoff = api.state();
  assert.equal(GAME_RULES.recommendAction(preHandoff, publicLegal(api)), 'handoff');
  assert.equal(
    chooseAction({}, { observation: GAME_RULES.env.observe(preHandoff), legal: publicLegal(api) }),
    'handoff',
    'Auto-solver policy must choose handoff for non-prototype external handoff',
  );
  const h1Ru = requestHint(preHandoff, 'ru', { level: 1 });
  const h1En = requestHint(preHandoff, 'en', { level: 1 });
  assert.equal(h1Ru.actionId, null);
  assert.equal(/\/[a-z][a-z0-9-]*/i.test(h1Ru.text), false, `L1 hint must not spoil slash command: ${h1Ru.text}`);
  assert.equal(cyrillicRe.test(h1En.text), false, `L1 EN hint must have 0 Cyrillic: ${h1En.text}`);
  const h2Ru = requestHint(preHandoff, 'ru', { level: 2 });
  const h2En = requestHint(preHandoff, 'en', { level: 2 });
  assert.equal(h2Ru.actionId, 'handoff');
  assert.equal(cyrillicRe.test(h2En.text), false, `L2 EN hint must have 0 Cyrillic: ${h2En.text}`);

  // Executing /handoff succeeds cleanly and marks handoffExternalDone
  assert.equal(api.step('handoff'), true);
  const afterHandoff = api.state();
  assert.equal(afterHandoff.ok, true);
  assert.equal(afterHandoff.lastNotice, 'handoffExternalDone');
  assert.equal(afterHandoff.mission.handoffExternalDone, true);
  const vmRu = getViewModel(afterHandoff, 'ru');
  const vmEn = getViewModel(afterHandoff, 'en');
  assert.ok(vmRu.feedback.consequence.length > 10);
  assert.equal(cyrillicRe.test(vmEn.feedback.consequence), false, `EN handoffExternal consequence leaked Cyrillic: ${vmEn.feedback.consequence}`);

  // Stage completes cleanly on /implement
  assert.equal(api.step('implement'), true);
  if (api.state().mission.pendingReviewChoice) assert.equal(api.step('review_fix'), true);
  assert.ok(api.state().mission.retroWindow || api.state().mission.num === 9, 'Stage 8 must complete cleanly after non-prototype /handoff');
});

test('Ticket 08 (Slice 1): offRepoUseGrillMe gets dedicated pattern, all Codex/Plan cards copy full prompt, formatPromptWithTask substitutes locally, and AGENTS.md strips ~100k', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Dedicated off_repo_grill_me pattern that explains /grill-me vs /grill-with-docs and NEVER recommends /grill-with-docs
  const offRepoInput = [{ action: 'grill', ok: false, notice: 'offRepoUseGrillMe' }];
  const planRu = CODEX_MOD.buildTomorrowPlan(offRepoInput, 'ru');
  const planEn = CODEX_MOD.buildTomorrowPlan(offRepoInput, 'en');
  assert.equal(planRu.topPattern, 'off_repo_grill_me');
  assert.equal(planEn.topPattern, 'off_repo_grill_me');
  assert.ok(planRu.summary.includes('/grill-me') && planRu.summary.includes('/grill-with-docs'), `RU off_repo summary must contrast both skills: ${planRu.summary}`);
  assert.ok(planEn.summary.includes('/grill-me') && planEn.summary.includes('/grill-with-docs'), `EN off_repo summary must contrast both skills: ${planEn.summary}`);
  assert.equal(cyrillicRe.test(planEn.summary), false);
  assert.equal(planRu.recommendations.some((r) => r.id === 'grill'), false, 'off_repo_grill_me must NEVER recommend /grill-with-docs');
  assert.equal(planEn.recommendations.some((r) => r.id === 'grill'), false, 'EN off_repo_grill_me must NEVER recommend /grill-with-docs');
  assert.equal(planRu.recommendations.some((r) => r.id === 'grill-me'), true, 'off_repo_grill_me must recommend /grill-me');
  assert.equal(planEn.recommendations.some((r) => r.id === 'grill-me'), true, 'EN off_repo_grill_me must recommend /grill-me');

  // 2. All 25 Codex cards & Tomorrow's Plan recommendations copy full ready-to-use prompts
  for (const loc of ['ru', 'en']) {
    const codex = CODEX_MOD.getCodex(loc);
    for (const card of codex.cards) {
      assert.equal(card.copiesExample, true, `${loc} Codex card ${card.id} must copy full prompt`);
      assert.ok(card.promptExample.length > card.cmd.length + 10, `${loc} Codex card ${card.id} promptExample must be a full prompt, not bare cmd`);
    }
    const tp = CODEX_MOD.buildTomorrowPlan(offRepoInput, loc);
    for (const rec of tp.recommendations) {
      assert.equal(rec.copiesExample, true, `${loc} Tomorrow Plan rec ${rec.id} must copy full prompt`);
    }
  }

  // 3. formatPromptWithTask substitutes task text locally and strips leading /slash-command for bare agents
  assert.equal(typeof CODEX_MOD.toBareAgentPrompt, 'function', 'codex.js must export toBareAgentPrompt');
  assert.equal(typeof CODEX_MOD.formatPromptWithTask, 'function', 'codex.js must export formatPromptWithTask');
  const samplePromptEn = '/grill-with-docs — stress-test this feature in our repo.';
  const samplePromptRu = '/grill-with-docs — прожарь эту фичу в репозитории.';
  assert.equal(CODEX_MOD.toBareAgentPrompt(samplePromptEn), 'Stress-test this feature in our repo.');
  assert.equal(CODEX_MOD.toBareAgentPrompt(samplePromptRu), 'Прожарь эту фичу в репозитории.');
  assert.equal(CODEX_MOD.toBareAgentPrompt('/implement #42: build this ticket.'), '#42 — Build this ticket.');
  assert.equal(CODEX_MOD.toBareAgentPrompt('/implement #42 — проверь поле cityId.'), '#42 — Проверь поле cityId.');
  for (const loc of ['ru', 'en']) {
    for (const card of CODEX_MOD.getCodex(loc).cards) {
      const bare = CODEX_MOD.toBareAgentPrompt(card.promptExample);
      assert.equal(bare.startsWith('/'), false, `${loc} ${card.id} bare prompt must not start with /: ${bare}`);
      assert.ok(bare.length > 15, `${loc} ${card.id} bare prompt too short: ${bare}`);
    }
  }
  const emptyEn = CODEX_MOD.formatPromptWithTask(samplePromptEn, '   ', 'en');
  const emptyRu = CODEX_MOD.formatPromptWithTask(samplePromptRu, '', 'ru');
  assert.ok(emptyEn.includes('<your task tomorrow>') && emptyEn.includes('Stress-test this feature in our repo.'), `Empty EN task prompt: ${emptyEn}`);
  assert.ok(emptyRu.includes('<твоя задача на завтра>') && emptyRu.includes('Прожарь эту фичу в репозитории.'), `Empty RU task prompt: ${emptyRu}`);
  assert.equal(emptyEn.split('\n').some((l) => l.trim().startsWith('/')), false, `Empty EN prompt must not start with /: ${emptyEn}`);
  assert.equal(emptyRu.split('\n').some((l) => l.trim().startsWith('/')), false, `Empty RU prompt must not start with /: ${emptyRu}`);
  assert.equal(cyrillicRe.test(emptyEn), false);

  const filledEn = CODEX_MOD.formatPromptWithTask(samplePromptEn, '  Migrate OAuth refresh  ', 'en');
  const filledRu = CODEX_MOD.formatPromptWithTask(samplePromptRu, 'Миграция OAuth refresh', 'ru');
  assert.ok(filledEn.includes('Migrate OAuth refresh') && !filledEn.includes('<your task tomorrow>') && filledEn.includes('Stress-test this feature in our repo.'));
  assert.ok(filledRu.includes('Миграция OAuth refresh') && !filledRu.includes('<твоя задача на завтра>') && filledRu.includes('Прожарь эту фичу в репозитории.'));
  assert.equal(filledEn.split('\n').some((l) => l.trim().startsWith('/')), false, `Filled EN prompt must not start with /: ${filledEn}`);
  assert.equal(filledRu.split('\n').some((l) => l.trim().startsWith('/')), false, `Filled RU prompt must not start with /: ${filledRu}`);

  // 4. AGENTS.md contains ZERO ~100k / 100k numeric game thresholds in RU and EN
  const mdRu = CODEX_MOD.buildAgentsMdSnippet(planRu, { trail: { denisHacksUsed: 1 } }, 'ru');
  const mdEn = CODEX_MOD.buildAgentsMdSnippet(planEn, { trail: { denisHacksUsed: 1 } }, 'en');
  assert.equal(/~?100k/i.test(mdRu), false, `RU AGENTS.md must not include ~100k threshold:\n${mdRu}`);
  assert.equal(/~?100k/i.test(mdEn), false, `EN AGENTS.md must not include ~100k threshold:\n${mdEn}`);
  assert.equal(cyrillicRe.test(mdEn), false);
});
