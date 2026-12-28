import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { sanitizeEquippedBadge } from '../../public/play/storage.js';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PUBLIC_DIR = path.join(ROOT, 'public');

test('Issue #20 AC2: Landing catalogs stay <= 5 KB with returning-player & plain-language mattpocock/skills keys across EN/ZH/RU', () => {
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

test('Issue #20 AC3: sanitizeEquippedBadge validates unlocked trophy/sticker equipment', () => {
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
});
