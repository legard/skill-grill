import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  RETRO_UPGRADES,
  getViewModel,
} from '../../public/play/rules.js';
import {
  loadKernel,
  startCampaign,
  startDaily,
  startRun,
} from './_helpers.mjs';

const playDir = new URL('../../public/play/', import.meta.url);
const en = JSON.parse(readFileSync(new URL('i18n/en.json', playDir), 'utf8'));
const zh = JSON.parse(readFileSync(new URL('i18n/zh.json', playDir), 'utf8'));
const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', playDir), 'utf8'));
const html = readFileSync(new URL('index.html', playDir), 'utf8');
const boardSrc = readFileSync(new URL('board-ui.js', playDir), 'utf8');
const modalsSrc = readFileSync(new URL('modals-ui.js', playDir), 'utf8');
const disclosuresSrc = readFileSync(new URL('disclosures.js', playDir), 'utf8');
const workshopSrc = readFileSync(new URL('workshop-ui.js', playDir), 'utf8');
const deskSrc = readFileSync(new URL('desk.js', playDir), 'utf8');
const mainSrc = readFileSync(new URL('main.js', playDir), 'utf8');

test('Issue #24 (SG-PX-20): explicit localized cursed tradeoff & benefit fields replace brittle regex for yolo_deploy and all cursed guardrails', () => {
  const cursedIds = RETRO_UPGRADES.filter((u) => u.cursed || u.rarity === 'cursed').map((u) => u.id);
  assert.ok(cursedIds.includes('yolo_deploy'), 'yolo_deploy must be in cursed guardrails');

  for (const id of cursedIds) {
    for (const [loc, cat] of [['en', en], ['zh', zh], ['ru', ru]]) {
      const benefit = cat[`synergy_${id}_benefit`];
      const tradeoff = cat[`synergy_${id}_tradeoff`];
      assert.ok(typeof benefit === 'string' && benefit.trim().length > 4, `${loc} missing synergy_${id}_benefit`);
      assert.ok(typeof tradeoff === 'string' && tradeoff.trim().length > 4, `${loc} missing synergy_${id}_tradeoff`);
    }
  }

  // board-ui.js must no longer use the brittle punctuation regex splitMatch
  assert.equal(boardSrc.includes('splitMatch'), false, 'board-ui.js must remove brittle splitMatch regex');
  assert.ok(boardSrc.includes('chip.tradeoff') && boardSrc.includes('chip.benefit'), 'board-ui.js must use explicit chip.tradeoff and chip.benefit');

  // ViewModel exposes explicit tradeoff & benefit for yolo_deploy in all 3 locales
  const { api } = loadKernel();
  startRun(api, 11);
  api.step('choose_node_0');
  const st = api.state();
  st.mission.retroWindow = true;
  st.mission.retroChoices = ['yolo_deploy', 'iron_lint'];
  api.restore(st);
  for (const loc of ['en', 'zh', 'ru']) {
    const vm = getViewModel(api.state(), loc);
    const yolo = vm.mission.retroChoices.find((c) => c.id === 'yolo_deploy');
    assert.ok(yolo, `yolo_deploy must appear in ${loc} retroChoices`);
    assert.ok(yolo.tradeoff && yolo.tradeoff.includes('10%'), `${loc} yolo_deploy tradeoff must explain -10% Repo Health: ${yolo.tradeoff}`);
    assert.ok(yolo.benefit && yolo.benefit.includes('6k'), `${loc} yolo_deploy benefit must explain -6k: ${yolo.benefit}`);
  }
});

test('Issue #24 (SG-PX-20): debrief rows never print bare unlabeled · 0% and label reviewRisk explicitly when > 0', () => {
  assert.equal(modalsSrc.includes('} · ${escapeHtml(String(safeReviewRisk))}%'), false, 'modals-ui.js must never print bare unlabeled reviewRisk %');
  assert.ok(modalsSrc.includes('safeReviewRisk > 0') && modalsSrc.includes("t('debriefReviewRisk'"), 'modals-ui.js must gate review risk on > 0 with localized label');
  for (const [loc, cat] of [['en', en], ['zh', zh], ['ru', ru]]) {
    assert.ok(cat.debriefReviewRisk.includes('{pct}%'), `${loc} debriefReviewRisk must include {pct}%`);
  }
});

test('Issue #24 (SG-PX-20): unified ₽ currency and WELCOME100/SAVE200 promo codes across EN/ZH/RU', () => {
  for (const [loc, cat] of [['en', en], ['zh', zh], ['ru', ru]]) {
    const serialized = JSON.stringify(cat);
    assert.equal(/\$\d/.test(serialized), false, `${loc} must not contain stray $ currency amounts`);
    assert.equal(/\bWELCOME10(?!0)\b/.test(serialized), false, `${loc} must not contain stray WELCOME10`);
    assert.equal(/\bSAVE20(?!0)\b/.test(serialized), false, `${loc} must not contain stray SAVE20`);
    assert.ok(serialized.includes('WELCOME100') && serialized.includes('SAVE200'), `${loc} must use WELCOME100/SAVE200`);
  }
});

test('Issue #24 (SG-PX-20): all 4 Russian semantic fixes, ZH Lena guardrail names, ZH Noisy Spec/Salvage & boss quotes, EN compaction, and RU glossary polish', () => {
  // 4 RU semantic fixes
  assert.match(ru.relWaiting, /засчитывается в ожидание/i, 'RU relWaiting must state other work counts toward waiting');
  assert.equal(/80k\/100k/.test(ru['stage_summary_lena-pitch-offrepo_situation']), false, 'RU stage_summary_lena-pitch-offrepo must not hardcode 80k/100k');
  assert.equal(/76k\/100k|старых таблиц/i.test(ru['stage_summary_db-zero-downtime-map_situation']), false, 'RU stage_summary_db-zero-downtime-map must not say старых таблиц or 76k/100k');
  assert.match(ru['stage_summary_db-zero-downtime-map_situation'], /аудит-лог/i, 'RU stage_summary_db-zero-downtime-map must say audit logs');
  assert.equal(/трёх партнёров|трём партнёрам/i.test(ru['stage_summary_auth-middleware-debt_situation'] + ru['stackStory_pay-friday-boss_b3']), false, 'RU partner demo must be single partner, not three');

  // ZH Lena guardrail names match exact card names
  assert.ok(zh.persona_lena_bonus.includes(zh.synergy_prompt_cache_name), `ZH persona_lena_bonus must match ${zh.synergy_prompt_cache_name}: ${zh.persona_lena_bonus}`);
  assert.ok(zh.persona_lena_bonus.includes(zh.synergy_fresh_glossary_name), `ZH persona_lena_bonus must match ${zh.synergy_fresh_glossary_name}: ${zh.persona_lena_bonus}`);

  // ZH Noisy Spec & Salvage & boss_taunt_* inner quotes
  const zhText = JSON.stringify(zh);
  assert.equal(/脏规格|嘈杂规格/.test(zhText), false, 'ZH must unify Noisy Spec to 含噪规格');
  for (const k of ['mobileRetroOpenBtn', 'mobileRetroPickCardFirst', 'guideRef3Retro']) {
    assert.equal(zh[k].includes('拆解'), false, `ZH ${k} must use 回收 instead of 拆解`);
    assert.ok(zh[k].includes('回收'), `ZH ${k} must use 回收`);
  }
  for (const [k, v] of Object.entries(zh)) {
    if (k.startsWith('boss_taunt_') && k !== 'boss_taunt_quote' && typeof v === 'string') {
      assert.equal(/[“”]/.test(v), false, `ZH ${k} must use inner single quotes ‘...’ inside boss_taunt_quote: ${v}`);
    }
  }

  // EN forbidden compression -> compaction
  assert.equal(/\bcompression\b/i.test(JSON.stringify(en)), false, 'EN must use compaction instead of compression');
  assert.equal(/\bcompression\b/i.test(html), false, 'index.html static EN must not use compression');

  // RU glossary drift: Continue, formal вы, Кампания, wf_badge_fog
  assert.equal(/\bContinue\b/.test(ru.phaseTreeHint + ru.phaseTreeContinue + ru.phaseEmpty + ru.guideRulesS5Li1), false, 'RU must translate Continue');
  assert.equal(/закройте/i.test(ru.endRankDefeatIncomplete), false, 'RU endRankDefeatIncomplete must use informal ты (закрой)');
  assert.match(ru.endRankDefeatIncomplete, /закрой/i);
  assert.equal(ru.modesBtnTitle.includes('Кампания'), false, 'RU modesBtnTitle must use Неделя до прода');
  assert.equal(ru.modesPlayCampaign.includes('Кампанию'), false, 'RU modesPlayCampaign must use Неделю до прода');
  assert.equal(ru.guideRulesS2Li5.includes('кампанию'), false, 'RU guideRulesS2Li5 must refer to забег, not кампанию');
  assert.equal(ru.wf_badge_fog, 'Не уточнено: {n}');
});

test('Issue #24 (SG-PX-15 & SG-PX-21): all 8 Rules/Codex/Trophies fixes, mode-aware 4-step tour sync, non-blocking tour choice, and native dialog locale switchers', () => {
  // 8 Rules/Codex/Trophies fixes across EN/ZH/RU
  for (const [loc, cat] of [['en', en], ['zh', zh], ['ru', ru]]) {
    assert.equal(/2-step|2\u00A0шага|两步/i.test(cat.codex_cards.diagnose.shelfEffectV2), false, `${loc} diagnose shelfEffectV2 must drop stale 2-step claim`);
    assert.equal(/7-Day Daily Archive|近 7 天每日拷问补玩|7-дневный Архив/i.test(cat.trophiesSub), false, `${loc} trophiesSub must not claim trophies unlock 7-Day Archive`);
    assert.equal(/18k/.test(cat.guideRulesS5Li4V2 + cat.learn_subagent_when_v2), false, `${loc} Ship Week Subagent rules must not claim >=18k stack noise removal`);
    assert.equal(/\/clear/i.test(cat.codex_cards.retro.shelfEffectV2), false, `${loc} Ship Week retro Codex must not reference hidden /clear button`);
    assert.equal(/three skills|три скилла|三个技能/i.test(cat.bookMasteryRule), false, `${loc} bookMasteryRule must not say three skills`);
    assert.ok(cat.bookMasteryRule.includes('12'), `${loc} bookMasteryRule must name 12 core skills`);
    assert.equal(/Stage 1|第 1 关|на первом этапе/i.test(cat.guideRef4Damage), false, `${loc} roguelite guideRef4Damage must not leak Ship Week Stage 1 damage`);
    assert.equal(/retrying a stage|Clean Run|重试关卡|повтор этапа|Чистый прогон/i.test(cat.guideRef4Retry), false, `${loc} roguelite guideRef4Retry must not leak campaign Retry / Clean Run`);

    // Mode-aware 4-step tour: Ship Week keeps tourStepsV2; Run/Daily uses tourStepsRoguelite with 3 resources and zero More (E)
    assert.equal(cat.tourStepsV2.length, 4, `${loc} tourStepsV2 must have 4 steps`);
    assert.equal(cat.tourStepsRoguelite.length, 4, `${loc} tourStepsRoguelite must have 4 steps`);
    const rogueTourStr = JSON.stringify(cat.tourStepsRoguelite);
    assert.equal(/More \(E\)|更多 \(E\)|«Ещё» \(E\)/i.test(rogueTourStr), false, `${loc} tourStepsRoguelite must not mention More (E)`);
    assert.equal(/two resources|两种资源|Два ресурса/i.test(rogueTourStr), false, `${loc} tourStepsRoguelite must not claim 2 resources`);
  }

  // getTourSteps checks view.policy.focusedTable
  assert.ok(disclosuresSrc.includes('tourStepsRoguelite') && disclosuresSrc.includes('!view.policy.focusedTable'), 'disclosures.js must select tourStepsRoguelite for Open Run & Daily Grill');

  // Verify mode policies match expectation (Ship Week focusedTable=true; Open Run & Daily focusedTable=false)
  const { api } = loadKernel();
  startCampaign(api, 1);
  assert.equal(getViewModel(api.state(), 'en').policy.focusedTable, true);
  startRun(api, 1);
  api.step('choose_node_0');
  assert.equal(getViewModel(api.state(), 'en').policy.focusedTable, false);
  startDaily(api, '2026-04-12');
  assert.equal(getViewModel(api.state(), 'en').policy.focusedTable, false);

  // Dead #hand-feedback removed from index.html; non-blocking #tour-choice-bar present; Stage 1 checkoutKeepHint wired
  assert.equal(html.includes('id="hand-feedback"'), false, 'Dead #hand-feedback must be removed from index.html');
  assert.ok(html.includes('id="tour-choice-bar"') && html.includes('id="tour-choice-start"') && html.includes('id="tour-choice-play"'), 'index.html must include non-blocking #tour-choice-bar');
  assert.ok(modalsSrc.includes('checkoutKeepHint'), 'modals-ui.js must render Stage 1 checkoutKeepHint');

  // Live locale switchers in native #workshop and #week-desk + main.js stays < 2500 lines
  assert.ok(html.includes('id="desk-locale-btn"'), 'index.html must include #desk-locale-btn inside #week-desk');
  assert.ok(deskSrc.includes('_refreshLocale') && deskSrc.includes('#desk-locale-btn'), 'desk.js must wire live locale switching and _refreshLocale');
  assert.ok(workshopSrc.includes('workshop-locale-btn') && workshopSrc.includes('_refreshLocale'), 'workshop-ui.js must wire live locale switching and _refreshLocale');
  const mainLines = mainSrc.split('\n').length;
  assert.ok(mainLines < 2500, `main.js must stay < 2500 lines (got ${mainLines})`);
});
