import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PLAY_DIR = path.resolve(new URL('../../public/play', import.meta.url).pathname);

test('Issue #23: Unified One-Screen Mobile UX static contracts', () => {
  const html = fs.readFileSync(path.join(PLAY_DIR, 'index.html'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(PLAY_DIR, 'layout.css'), 'utf8');
  const cardsCss = fs.readFileSync(path.join(PLAY_DIR, 'cards-board.css'), 'utf8');
  const bossCss = fs.readFileSync(path.join(PLAY_DIR, 'boss.css'), 'utf8');
  const modalsCss = fs.readFileSync(path.join(PLAY_DIR, 'modals.css'), 'utf8');
  const boardJs = fs.readFileSync(path.join(PLAY_DIR, 'board-ui.js'), 'utf8');
  const disclosuresJs = fs.readFileSync(path.join(PLAY_DIR, 'disclosures.js'), 'utf8');

  // 1. Mobile cancel button renders compact ✕ icon with localized aria-label/title
  assert.match(html, /id="mobile-confirm-cancel"[^>]*data-i18n-aria="mobileConfirmCancel"[^>]*>✕<\/button>/);
  assert.match(boardJs, /ui\.mobileConfirmCancel\.textContent\s*=\s*'✕'/);
  assert.match(layoutCss, /\.mcd-cancel-btn\s*\{[\s\S]{0,220}min-width:\s*44px;[\s\S]{0,120}min-height:\s*44px;/);

  // 2. Idle confirm dock shrunk to <=56px and expands only when .is-active
  assert.match(layoutCss, /#stage\.has-mobile-dock\s*\{\s*--m2-dock-body-h:\s*48px;/);
  assert.match(layoutCss, /\.mobile-confirm-dock\.is-active:not\(\[hidden\]\)\s*\{[\s\S]{0,120}height:\s*auto;/);

  // 3. 1-tap mobile workshops bypass confirm dock and preserve focus restoration
  assert.match(boardJs, /if\s*\(usesCardConfirmation\(\)\s*&&\s*!isWorkshopCard\)/);
  assert.match(boardJs, /if\s*\(usesCardConfirmation\(\)\s*&&\s*!isMoreWorkshop\)/);

  // 4. Duplicate badges-off hint restricted to weekly campaign only
  assert.match(boardJs, /const isWeeklyCampaign = !run\.active && !isDaily;/);
  assert.match(boardJs, /if\s*\(isWeeklyCampaign\s*&&\s*!campaign\.showSymptomBadges/);

  // 5. Collapsible mobile modifier strips in Daily & Overtime
  assert.match(boardJs, /class="mode-mod-toggle"/);
  assert.match(layoutCss, /\.daily-mod-banner:not\(\.is-mobile-expanded\)/);
  assert.match(layoutCss, /\.overtime-mod-banner:not\(\.is-mobile-expanded\)/);

  // 6. Mobile forecasts visible (no display:none on .c-forecast:not(.pill-tornado)) & /retro vertical stack
  assert.equal(/\.playing-card\s+\.c-badges\s+\.c-forecast:not\(\.pill-tornado\)\s*\{\s*display:\s*none;\s*\}/.test(cardsCss), false);
  assert.match(boardJs, /ui\.handCards\.classList\.toggle\('is-retro-hand'/);
  assert.match(cardsCss, /#hand-cards\.is-retro-hand\s*\{\s*grid-template-columns:\s*1fr;/);
  assert.match(cardsCss, /#hand-cards\.is-retro-hand\s+\.playing-card\s+\.c-retro-effect/);

  // 7. Boss Phase 2 mobile HUD: .combo-pill on own row and .super-track readable min-width
  assert.match(bossCss, /\.super-track\s*\{[\s\S]{0,120}min-width:\s*56px;/);
  assert.match(bossCss, /\.combo-pill\s*\{[\s\S]{0,120}flex:\s*1\s+0\s+100%;/);

  // 8. Narrow <=420px header hides #locale-btn and #hint-info-btn with >=44px controls + disclosure fallback
  assert.match(layoutCss, /@media\s*\(max-width:\s*420px\)\s*\{[\s\S]{0,120}#mast #locale-btn,\s*#mast #hint-info-btn\s*\{\s*display:\s*none;/);
  assert.match(disclosuresJs, /const localeBottom = ui\.localeBtn \? ui\.localeBtn\.getBoundingClientRect\(\)\.bottom : 0;/);

  // 9. Codex modal flex height & #menu/#end >= 44px touch targets
  assert.match(modalsCss, /#guide,\s*#codex-modal\s*\{\s*height:\s*96dvh;/);
  assert.match(modalsCss, /#menu \.menu-header \.tab-btn,[\s\S]{0,120}min-height:\s*44px;/);
  assert.match(modalsCss, /\.end-actions \.ga-button,\s*\.end-actions \.end-sec-btn\s*\{[\s\S]{0,120}min-height:\s*44px;/);
});
