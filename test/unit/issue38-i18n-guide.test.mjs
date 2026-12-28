import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { computeRank } from '../../public/play/domain-core.js';
import { formatUnit } from '../../public/play/i18n/plural.js';
import { loadKernel, startDaily } from './_helpers.mjs';

const playDir = new URL('../../public/play/', import.meta.url);
const en = JSON.parse(fs.readFileSync(new URL('i18n/en.json', playDir), 'utf8'));
const zh = JSON.parse(fs.readFileSync(new URL('i18n/zh.json', playDir), 'utf8'));
const ru = JSON.parse(fs.readFileSync(new URL('i18n/ru.json', playDir), 'utf8'));
const glossary = JSON.parse(fs.readFileSync(new URL('../fixtures/glossary.json', import.meta.url), 'utf8'));
const modalsSrc = fs.readFileSync(new URL('modals-ui.js', playDir), 'utf8');
const disclosuresSrc = fs.readFileSync(new URL('disclosures.js', playDir), 'utf8');

describe('Issue #38: Trilingual rules/Guide/Tour/Codex accuracy, real slash commands, pluralization & glossary', () => {
  test('AC1: real mattpocock/skills slash commands across EN/ZH/RU and cardInfoDetailsAria present', () => {
    for (const [loc, cat] of [['en', en], ['zh', zh], ['ru', ru]]) {
      assert.ok(cat.autoTrack_questionnaire_detail.includes('/to-questionnaire'), `${loc} autoTrack_questionnaire_detail must use /to-questionnaire`);
      assert.equal(/(?<![\w-])\/questionnaire\b/.test(cat.autoTrack_questionnaire_detail), false, `${loc} must not use /questionnaire`);

      assert.ok(cat.synergy_handoff_relay_effect.includes('/grill-with-docs'), `${loc} synergy_handoff_relay_effect must use /grill-with-docs`);
      assert.ok(cat.synergy_handoff_relay_ot6_note.includes('/grill-with-docs'), `${loc} synergy_handoff_relay_ot6_note must use /grill-with-docs`);
      assert.equal(/(?<![\w-])\/grill(?!-)/u.test(cat.synergy_handoff_relay_effect + ' ' + cat.synergy_handoff_relay_ot6_note), false, `${loc} must not use bare /grill`);

      assert.ok(cat.synergy_glass_cannon_tdd_effect.includes('/diagnosing-bugs'), `${loc} synergy_glass_cannon_tdd_effect must use /diagnosing-bugs`);
      assert.ok(cat.synergy_glass_cannon_tdd_benefit.includes('/diagnosing-bugs'), `${loc} synergy_glass_cannon_tdd_benefit must use /diagnosing-bugs`);
      assert.equal(/(?<![\w-])\/diagnose\b/.test(cat.synergy_glass_cannon_tdd_effect + ' ' + cat.synergy_glass_cannon_tdd_benefit), false, `${loc} must not use /diagnose`);

      assert.equal(typeof cat.cardInfoDetailsAria, 'string', `${loc} must define cardInfoDetailsAria`);
      assert.ok(cat.cardInfoDetailsAria.trim().length > 0, `${loc} cardInfoDetailsAria must be non-empty`);
    }
  });

  test('AC2: syncGuideForPolicy resets all Ship Week overrides, dynamic Daily S/A thresholds, honest Tour/Codex/modifiers/Dark Matt copy', () => {
    // syncGuideForPolicy handles projectHistory overrides cleanly and uses guideRef4ScoreDaily in Daily
    assert.ok(modalsSrc.includes('projectHtmlOverrides'), 'syncGuideForPolicy must use an explicit projectHtmlOverrides map');
    assert.ok(modalsSrc.includes("t('guideRef4ScoreDaily'"), 'syncGuideForPolicy must render dynamic guideRef4ScoreDaily in Daily Grill');

    // Dynamic Daily S/A thresholds match computeRank across real dates
    const { api } = loadKernel();
    for (const dateStr of ['2026-04-12', '2026-04-13', '2026-04-14', '2026-04-15']) {
      startDaily(api, dateStr);
      const { sThreshold, aThreshold } = computeRank(api.state()).breakdown;
      assert.ok(sThreshold >= 420 && sThreshold <= 520, `${dateStr}: sThreshold ${sThreshold} in expected range`);
      assert.ok(aThreshold >= 310 && aThreshold < sThreshold, `${dateStr}: aThreshold ${aThreshold} < sThreshold ${sThreshold}`);
    }

    for (const [loc, cat] of [['en', en], ['zh', zh], ['ru', ru]]) {
      // guideRef4ScoreDaily placeholders
      assert.ok(cat.guideRef4ScoreDaily.includes('{sMin}') && cat.guideRef4ScoreDaily.includes('{aMin}'), `${loc} guideRef4ScoreDaily must have {sMin}/{aMin}`);

      // Dead rule refs removed
      assert.equal(/\+10/.test(cat.guideRef2Glossary + ' ' + cat.glossaryChoiceHelpBody), false, `${loc} must not claim +10 score on GLOSSARY.md`);
      assert.equal(/echo-bug|эхо-баг|回声\s*Bug/i.test(cat.guideRef3DebtBug), false, `${loc} guideRef3DebtBug must not mention dead echo-bug`);

      // Roguelite Tour dynamic smart zone & accurate persistence
      const step2 = cat.tourStepsRoguelite[1];
      const step3 = cat.tourStepsRoguelite[2];
      assert.ok(step2.text.includes('{smartMax}') && step2.text.includes('{riskStart}'), `${loc} tour step 2 text must use dynamic {smartMax}/{riskStart}`);
      assert.ok(step2.mobileText.includes('{smartMax}') && step2.mobileText.includes('5%'), `${loc} tour step 2 mobileText must include {smartMax} and 5%`);
      assert.equal(/Everything here survives|这里的一切都会跨|Всё здесь переживает/i.test(step3.text), false, `${loc} tour step 3 must not claim all Repo Files carry across stages`);

      // Skill Codex legend & diagnose lesson: no 2-step /diagnosing-bugs
      assert.equal(/2-step|two-step|两步|два шага|двумя шагами/i.test(cat.codexSideModeFootnote), false, `${loc} codexSideModeFootnote must not claim 2-step /diagnosing-bugs`);
      assert.equal(/2-step|two-step|两步|два шага|двумя шагами/i.test(cat.lessons.diagnose.rule), false, `${loc} lessons.diagnose.rule must not claim 2-step mode`);

      // Modifiers & guardrails accuracy
      assert.ok(cat.dailyMod_friday_95k_desc.includes('+4k'), `${loc} dailyMod_friday_95k_desc must mention +4k`);
      assert.ok(/−1\s*h|−1\u00A0ч/u.test(cat.dailyMod_clear_tax_desc), `${loc} dailyMod_clear_tax_desc must mention −1h`);
      assert.ok(cat.synergy_monorepo_steroids_effect.includes('OT6') && cat.synergy_monorepo_steroids_tradeoff.includes('OT6'), `${loc} monorepo_steroids must scope +8k before OT6`);

      // Locked Dark Matt certificate copy clarifies defeating boss
      assert.ok(cat.modesBossDetailLockedHint.includes('PROMOTED_TO_PROD'), `${loc} modesBossDetailLockedHint must mention PROMOTED_TO_PROD`);
      assert.match(cat.modesBossDetailLockedHint, /defeat|击败|победи/i, `${loc} modesBossDetailLockedHint must clarify defeating Dark Matt earns the certificate`);
    }

    assert.ok(disclosuresSrc.includes("replaceAll('{smartMax}'"), 'disclosures.js must interpolate {smartMax} dynamically in tour steps');
    assert.match(ru.dailyMod_strict_review_desc, /всегда/i, 'RU strict_review must state guaranteed bounce');
    assert.ok(ru.dailyMod_strict_review_desc.length <= 110, 'RU strict_review must stay <= 110 chars');
    assert.match(ru.synergy_yolo_deploy_effect, /Зоне риска/i, 'RU yolo_deploy_effect must explicitly name Risk Zone');
  });

  test('AC3: pluralization via formatUnit, ZH glossary/guardrail fixes, informal tone, numeric details & dead key removal', () => {
    // Pluralization
    assert.equal(formatUnit('en', 'item', 1, { nbsp: false }), '1 item');
    assert.equal(formatUnit('en', 'item', 2, { nbsp: false }), '2 items');
    assert.equal(formatUnit('ru', 'newItem', 1, { nbsp: false }), '1 новый предмет');
    assert.equal(formatUnit('ru', 'newItem', 2, { nbsp: false }), '2 новых предмета');
    assert.equal(formatUnit('ru', 'newItem', 5, { nbsp: false }), '5 новых предметов');
    assert.equal(formatUnit('en', 'threat', 1, { nbsp: false }), '1 threat');
    assert.equal(formatUnit('en', 'threat', 3, { nbsp: false }), '3 threats');
    assert.equal(formatUnit('ru', 'threat', 1, { nbsp: false }), '1 угроза');
    assert.equal(formatUnit('ru', 'threat', 2, { nbsp: false }), '2 угрозы');
    assert.equal(formatUnit('ru', 'threat', 5, { nbsp: false }), '5 угроз');
    assert.equal(formatUnit('ru', 'point', 551, { nbsp: false }), '551 очко');
    assert.equal(formatUnit('ru', 'point', 552, { nbsp: false }), '552 очка');
    assert.equal(formatUnit('ru', 'point', 555, { nbsp: false }), '555 очков');
    assert.equal(formatUnit('en', 'point', 1, { nbsp: false }), '1 pt');
    assert.equal(formatUnit('en', 'point', 551, { nbsp: false }), '551 pts');

    // ZH glossary & guardrail fixes
    assert.equal(JSON.stringify(zh).includes('接缝'), false, 'ZH catalog must contain zero 接缝');
    assert.ok(zh.dailyMod_clear_tax_desc.includes('极速 /clear'), 'ZH dailyMod_clear_tax_desc must use 极速 /clear');
    assert.ok(zh.notice_fresh_glossary_burst.includes('常青术语表'), 'ZH notice_fresh_glossary_burst must use 常青术语表');
    assert.ok(zh.guideRulesS5Li5.includes('100k'), 'ZH guideRulesS5Li5 must include 100k base');

    // Formal pronoun fixes
    assert.equal(JSON.stringify(zh).includes('您'), false, 'ZH catalog must not use formal 您');
    assert.equal(/Проверьте|попробуйте/i.test(ru.noticeLazyLoadText), false, 'RU noticeLazyLoadText must use informal ты');
    assert.equal(/нажмите/i.test(ru.muteBtnAriaOn + ' ' + ru.muteBtnAriaOff), false, 'RU muteBtnAria* must use informal ты');

    // Deleted unreachable keys from SG-A3-25
    for (const deadKey of ['guideRouteBugPathV2', 'guideRulesS4Li4V2', 'guideRulesS5Li3V2', 'meterHoursStage', 'glossaryChoiceHelpBodyV2']) {
      assert.equal(Object.hasOwn(en, deadKey), false, `en.json must delete dead key ${deadKey}`);
      assert.equal(Object.hasOwn(zh, deadKey), false, `zh.json must delete dead key ${deadKey}`);
      assert.equal(Object.hasOwn(ru, deadKey), false, `ru.json must delete dead key ${deadKey}`);
    }
  });

  test('AC4: glossary.json keeps canonical Run mode name and adds Open Run to avoid', () => {
    const enSpec = glossary.terms.mode_free_run.locales.en;
    assert.ok(Array.isArray(enSpec.avoid) && enSpec.avoid.includes('Open Run'), 'glossary.json mode_free_run.en.avoid must include "Open Run"');
    assert.notEqual(enSpec.preferred, 'Open Run', 'canonical preferred mode name must not be Open Run');
  });
});
