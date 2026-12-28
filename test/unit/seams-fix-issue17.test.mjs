import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { GAME_RULES } from '../../public/play/rules.js';
import {
  BOSS_SAVE_KEY,
  PROGRESS_STORAGE_KEYS,
  validateAndMigrateSavedState,
} from '../../public/play/storage.js';
import { loadKernel, startBoss } from './_helpers.mjs';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PLAY_DIR = path.join(ROOT, 'public', 'play');

test('Issue #17: main.js stays < 2500 lines and preserves dynamic lazy imports', () => {
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  const lines = mainSrc.split('\n').length;
  assert.ok(lines < 2500, `Expected public/play/main.js < 2500 lines, got ${lines}`);
  for (const mod of ['workshop-ui.js', 'end-modal-ui.js', 'modes-modal-ui.js', 'desk.js']) {
    assert.ok(mainSrc.includes(`import('./${mod}')`), `main.js must dynamically import ./${mod}`);
  }
});

test('Issue #17: Boss fight persistence key, validation & ACTIVE_MODE support in storage.js', () => {
  assert.equal(BOSS_SAVE_KEY, 'skill-grill-boss-v1');
  assert.ok(PROGRESS_STORAGE_KEYS.has(BOSS_SAVE_KEY), 'PROGRESS_STORAGE_KEYS must include BOSS_SAVE_KEY');

  const { api } = loadKernel();
  startBoss(api, 77);
  const bossSnap = api.snapshot();
  assert.equal(bossSnap.boss.active, true);
  assert.equal(GAME_RULES.status(bossSnap), 'playing');

  const validated = validateAndMigrateSavedState(JSON.parse(JSON.stringify(bossSnap)));
  assert.ok(validated && validated.boss && validated.boss.active, 'Valid active boss snapshot must pass validateAndMigrateSavedState');

  const corruptBoss = JSON.parse(JSON.stringify(bossSnap));
  corruptBoss.boss.currentAttack = null;
  assert.equal(validateAndMigrateSavedState(corruptBoss), null, 'Boss snapshot with missing currentAttack must be rejected');

  const storageSrc = fs.readFileSync(path.join(PLAY_DIR, 'storage.js'), 'utf8');
  assert.ok(storageSrc.includes('function loadSavedBoss()'), 'storage.js must define loadSavedBoss');
  assert.ok(storageSrc.includes('function resumeSavedBoss()'), 'storage.js must define resumeSavedBoss');
  assert.ok(storageSrc.includes('function clearOneShotUrlParams('), 'storage.js must define clearOneShotUrlParams');
  assert.equal(
    storageSrc.includes('(kernel.S.boss && kernel.S.boss.active)) return;'),
    false,
    'persistActiveState must no longer skip active boss fights',
  );
  assert.ok(storageSrc.includes("mode === 'boss'"), 'loadActiveMode/saveActiveMode must support boss');
});

test('Issue #17: Keyboard Esc closes confirm and on-demand debrief BEFORE blockingModal return', () => {
  const boardSrc = fs.readFileSync(path.join(PLAY_DIR, 'board-ui.js'), 'utf8');
  const escIdx = boardSrc.lastIndexOf("if (e.key === 'Escape')");
  assert.ok(escIdx > 0, 'board-ui.js must handle Escape');
  const escBlock = boardSrc.slice(escIdx, escIdx + 900);
  const confirmIdx = escBlock.indexOf("appState.activeModal === 'confirm'");
  const debriefIdx = escBlock.indexOf("appState.activeModal === 'debrief'");
  const blockingIdx = escBlock.indexOf('if (blockingModal) return;');
  assert.ok(confirmIdx > 0 && confirmIdx < blockingIdx, 'Esc for confirm must run before if (blockingModal) return');
  assert.ok(debriefIdx > 0 && debriefIdx < blockingIdx, 'Esc for debrief must run before if (blockingModal) return');
});

test('Issue #17: ANOTHER TAB toast is bottom-positioned with working dismiss button and honest invalid duel copy in EN/ZH/RU', () => {
  const storageSrc = fs.readFileSync(path.join(PLAY_DIR, 'storage.js'), 'utf8');
  assert.ok(storageSrc.includes("ui.mobileToast.dataset.edge = 'bottom'"), 'stale-session toast must anchor to bottom edge');
  assert.ok(storageSrc.includes('stale-session-dismiss-btn'), 'stale-session toast must include dismiss × button');

  const cssSrc = fs.readFileSync(path.join(PLAY_DIR, 'layout.css'), 'utf8');
  assert.ok(cssSrc.includes('.mobile-feedback-toast[data-edge="bottom"]'), 'layout.css must position bottom system toast');

  const requiredKeys = [
    'noticeCorruptSaveText_boss',
    'noticeLazyLoadStamp',
    'noticeLazyLoadText',
    'noticeLazyLoadRetryBtn',
    'endFallbackOfflineNote',
    'endFallbackSwitchModeBtn',
    'endFallbackRetryBtn',
    'toastDismissAria',
  ];
  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(fs.readFileSync(path.join(PLAY_DIR, 'i18n', `${loc}.json`), 'utf8'));
    for (const k of requiredKeys) {
      assert.equal(typeof dict[k], 'string', `${loc}.json missing ${k}`);
      assert.ok(dict[k].trim().length > 0, `${loc}.json empty ${k}`);
    }
    assert.doesNotMatch(dict.noticeDuelInvalidText, /standard mode|обычный режим|标准模式/i, `${loc}: noticeDuelInvalidText must not claim standard mode while autosave is off`);
  }
});

test('Issue #17: Lazy-module resilience, concurrency guards, idle prefetch, and Dossier state preservation hooks', () => {
  const modalsSrc = fs.readFileSync(path.join(PLAY_DIR, 'modals-ui.js'), 'utf8');
  const workshopSrc = fs.readFileSync(path.join(PLAY_DIR, 'workshop-ui.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');

  assert.ok(modalsSrc.includes('preserveViewState = false'), 'openProjectDetails must accept preserveViewState');
  assert.ok(modalsSrc.includes('data-dossier-key') || modalsSrc.includes('dataset.dossierKey'), 'openProjectDetails must tag details sections for open-state restoration');
  assert.ok(modalsSrc.includes('function renderEndFallbackModal('), 'modals-ui.js must implement resilient fallback #end view');
  assert.ok(modalsSrc.includes('function scheduleLazyModulePrefetch('), 'modals-ui.js must implement idle prefetch for lazy UI modules');
  assert.ok(modalsSrc.includes("appState.lazyInFlight.has('desk')"), 'showWeekDesk must guard against concurrent lazy desk loads');
  assert.ok(modalsSrc.includes('appState.activeModal !== startModal'), 'showWeekDesk must abort if another modal opened while loading');
  assert.ok(workshopSrc.includes("document.querySelector('dialog#workshop[open]')"), 'workshop-ui.js must guard against duplicate open #workshop dialogs');
  assert.ok(mainSrc.includes("appState.lazyInFlight.has('workshop')"), 'main.js must guard concurrent workshop loads');
  assert.ok(mainSrc.includes("appState.lazyInFlight.has('modes')"), 'main.js must guard concurrent modes loads');
  assert.ok(mainSrc.includes("appState.lazyInFlight.has('end')"), 'main.js must guard concurrent end loads');
  assert.ok(mainSrc.includes('modals.renderEndFallbackModal('), 'main.js must render fallback #end on lazy load failure');
  assert.ok(mainSrc.includes('preserveViewState: true'), 'switchLocale must preserve Dossier view state');
});
