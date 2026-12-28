import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { sanitizeEquippedBadge } from '../../public/play/storage.js';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PUBLIC_DIR = path.join(ROOT, 'public');
const PLAY_DIR = path.join(PUBLIC_DIR, 'play');

test('Issue #20 AC1: Modes Hub renders all 4 cards (including locked Dark Matt X/10 beacon), contextual lower pane, and 1-line collection summary', () => {
  const modesSrc = fs.readFileSync(path.join(PLAY_DIR, 'modes-modal-ui.js'), 'utf8');
  const css = fs.readFileSync(path.join(PLAY_DIR, 'roguelite.css'), 'utf8');

  assert.ok(modesSrc.includes("cls: 'mode-boss'"), 'modes-modal-ui.js must always include the Dark Matt boss card');
  assert.ok(modesSrc.includes('modesBossLockedBadge'), 'locked Dark Matt card must display X/10 milestone badge');
  assert.ok(modesSrc.includes('modesBossLockedBtn'), 'locked Dark Matt card must display locked milestone button');
  assert.ok(modesSrc.includes('modes-detail-pane'), 'modes-modal-ui.js must render shared contextual lower detail pane');
  assert.ok(modesSrc.includes('modes-collection-bar'), 'modes-modal-ui.js must render 1-line collection summary bar');
  assert.match(css, /\.modes-cards-row\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/, 'Desktop Modes Hub must arrange all 4 cards in a 4-column row');
});

test('Issue #20 AC2: Landing page supports returning-player progress strip, newcomer Start-here cue, and plain-language mattpocock/skills copy across EN/ZH/RU', () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const landingJs = fs.readFileSync(path.join(PUBLIC_DIR, 'landing.js'), 'utf8');

  assert.ok(html.includes('id="returning-strip"'), 'public/index.html must include #returning-strip');
  assert.ok(html.includes('id="campaign-cue"'), 'public/index.html must mark Ship Week with #campaign-cue');
  assert.ok(landingJs.includes('readReturningProgress'), 'public/landing.js must read returning-player progress safely');
  assert.ok(landingJs.includes('skill-grill-campaign-v3') && landingJs.includes('skill-grill-daily-history-v1'), 'landing.js must inspect campaign and daily localStorage keys');

  for (const loc of ['en', 'zh', 'ru']) {
    const raw = fs.readFileSync(path.join(PUBLIC_DIR, 'i18n', `landing-${loc}.json`));
    assert.ok(raw.length <= 5120, `landing-${loc}.json must stay <= 5 KB (got ${raw.length})`);
    const pack = JSON.parse(raw.toString('utf8'));
    for (const key of [
      'campaignCue',
      'campaignContinueCue',
      'returningHeading',
      'returningContinue',
      'returningCleared',
      'returningDailyDone',
      'returningDailyOpen',
      'returningStreak',
      'returningCollection',
    ]) {
      assert.equal(typeof pack[key], 'string', `landing-${loc}.json missing ${key}`);
      assert.ok(pack[key].trim().length > 0, `landing-${loc}.json empty ${key}`);
    }
    assert.ok(pack.genre.includes('mattpocock/skills') && pack.desc.includes('mattpocock/skills'), `landing-${loc}.json must explain mattpocock/skills in hero/desc`);
  }
});

test('Issue #20 AC3: sanitizeEquippedBadge validates unlocked trophy/sticker equipment and Trophy Board exposes progress, visible stickers, and PROMOTED_TO_PROD reopen', () => {
  assert.deepEqual(
    sanitizeEquippedBadge({ kind: 'trophy', id: 'zen_master' }, ['zen_master']),
    { kind: 'trophy', id: 'zen_master' },
  );
  assert.deepEqual(
    sanitizeEquippedBadge({ kind: 'sticker', id: 'run_winner' }, ['run_winner']),
    { kind: 'sticker', id: 'run_winner' },
  );
  assert.equal(sanitizeEquippedBadge({ kind: 'trophy', id: 'boss_ko' }, ['zen_master']), null);
  assert.equal(sanitizeEquippedBadge({ kind: 'invalid', id: 'zen_master' }, ['zen_master']), null);
  assert.equal(sanitizeEquippedBadge(null, ['zen_master']), null);

  const modalsSrc = fs.readFileSync(path.join(PLAY_DIR, 'modals-ui.js'), 'utf8');
  assert.ok(modalsSrc.includes('function getTrophyProgress('), 'modals-ui.js must compute numeric X/N progress per trophy');
  assert.ok(modalsSrc.includes("document.createElement('section')") && modalsSrc.includes('sticker-book is-visible'), 'Team stickers must render visibly without a collapsed <details> block');
  assert.ok(modalsSrc.includes('trophy-open-boss-cert'), 'boss_ko card must expose button to reopen PROMOTED_TO_PROD certificate');
  assert.ok(modalsSrc.includes('PROMOTED_TO_PROD'), 'modals-ui.js must support PROMOTED_TO_PROD certificate display');
});

test('Issue #20 AC4: Golden Bot has unmistakable golden styling and My Desk tracks new-item badge indicator', () => {
  const css = fs.readFileSync(path.join(PLAY_DIR, 'roguelite.css'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  const storageSrc = fs.readFileSync(path.join(PLAY_DIR, 'storage.js'), 'utf8');

  assert.ok(css.includes('#stage.is-golden-bot #bot-portrait::after'), 'Golden Bot must display an unmistakable GOLD badge');
  assert.ok(css.includes('goldenBotShimmer'), 'Golden Bot must include rich golden aura styling');
  assert.ok(css.includes('.desk-shortcut .desk-new-badge'), 'My Desk shortcut must style the new-item badge');
  assert.ok(css.includes('.desk-shortcut .desk-shortcut-label'), 'My Desk shortcut must include a visible label');
  assert.ok(mainSrc.includes('syncDeskShortcutBadge'), 'main.js must synchronize My Desk badge & label');
  assert.ok(storageSrc.includes('deskNewItems'), 'storage.js must persist deskNewItems in meta');
  assert.ok(storageSrc.includes('bossCertificateJson'), 'storage.js must persist bossCertificateJson in meta');
  assert.ok(storageSrc.includes('equippedBadge'), 'storage.js must persist equippedBadge in meta');
});
