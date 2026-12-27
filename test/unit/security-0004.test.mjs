import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import {
  DUEL_PAYLOAD_VERSION,
  DUEL_RULESET_VERSION,
  MAX_DUEL_PAYLOAD_CHARS,
  buildDuelBannerData,
  decodeDuelPayload,
  encodeDuelPayload,
} from '../../public/play/duels.js';
import { createGuideCopy, currentRoute } from '../../public/play/guide.js';
import { createDevServer, resolveSafeFilePath } from '../../scripts/dev-server.mjs';

function b64url(rawJson) {
  return Buffer.from(rawJson, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function validDailyBase(overrides = {}) {
  return {
    v: DUEL_PAYLOAD_VERSION,
    ruleset: DUEL_RULESET_VERSION,
    mode: 'daily',
    date: '2026-01-06',
    dayNumber: 6,
    modifierId: 'strict_review',
    score: 620,
    rank: 'S',
    hp: 95,
    moves: 12,
    ...overrides,
  };
}

function validRunBase(overrides = {}) {
  return {
    v: DUEL_PAYLOAD_VERSION,
    ruleset: DUEL_RULESET_VERSION,
    mode: 'run',
    seed: 777,
    personaId: 'lena',
    days: 5,
    score: 1250,
    rank: 'A',
    hp: 90,
    ...overrides,
  };
}

function httpGet(port, urlPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('Task 0004 — Client security (CSP, duels.js, guide.js, dev-server.mjs)', () => {
  test('HTML entry points declare strict CSP with script-src self, object-src none, form-action none', () => {
    const rootDir = path.resolve(new URL('../..', import.meta.url).pathname);
    for (const rel of ['public/index.html', 'public/play/index.html']) {
      const html = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
      assert.ok(m, `${rel} must contain <meta http-equiv="Content-Security-Policy">`);
      const csp = m[1];
      assert.match(csp, /\bscript-src\s+'self'(?:;|$)/, `${rel} CSP must restrict script-src to 'self'`);
      assert.match(csp, /\bobject-src\s+'none'(?:;|$)/, `${rel} CSP must set object-src 'none'`);
      assert.match(csp, /\bform-action\s+'none'(?:;|$)/, `${rel} CSP must set form-action 'none'`);
      assert.doesNotMatch(csp, /\bunsafe-eval\b/i, `${rel} CSP must not allow unsafe-eval`);
      assert.doesNotMatch(csp, /\bframe-ancestors\b/i, `${rel} <meta> CSP must not emit unsupported frame-ancestors directive`);
    }
  });

  test('duels.js rejects oversized payloads beyond MAX_DUEL_PAYLOAD_CHARS', () => {
    assert.ok(MAX_DUEL_PAYLOAD_CHARS >= 512 && MAX_DUEL_PAYLOAD_CHARS <= 2048);
    const huge = b64url(JSON.stringify({ ...validDailyBase(), pad: 'A'.repeat(4096) }));
    assert.ok(huge.length > MAX_DUEL_PAYLOAD_CHARS);
    assert.equal(decodeDuelPayload(huge), null, 'Oversized base64url payload must be rejected');

    const oneMb = 'A'.repeat(1024 * 1024);
    assert.equal(decodeDuelPayload(oneMb), null, '1 MB raw payload must be rejected immediately');
  });

  test('duels.js enforces v === 2 and ruleset === 2 strictly', () => {
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ v: 1 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ v: '2' })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ ruleset: 1 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ ruleset: 3 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ ruleset: '2' })))), null);

    const noRuleset = validDailyBase();
    delete noRuleset.ruleset;
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(noRuleset))), null);

    const noRulesetRun = validRunBase();
    delete noRulesetRun.ruleset;
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(noRulesetRun))), null);
  });

  test('duels.js rejects Infinity, 1e309, floats, negatives, and out-of-range numeric fields', () => {
    // Raw JSON with 1e309 parses to Infinity in JS
    const infDailyJson = '{"v":2,"ruleset":2,"mode":"daily","date":"2026-01-06","dayNumber":6,"modifierId":"strict_review","score":1e309,"rank":"S","hp":95,"moves":10}';
    assert.equal(decodeDuelPayload(b64url(infDailyJson)), null, '1e309 score must be rejected');

    const infMovesJson = '{"v":2,"ruleset":2,"mode":"daily","date":"2026-01-06","dayNumber":6,"modifierId":"strict_review","score":500,"rank":"S","hp":95,"moves":1e309}';
    assert.equal(decodeDuelPayload(b64url(infMovesJson)), null, '1e309 moves must be rejected');

    const infDayNumJson = '{"v":2,"ruleset":2,"mode":"daily","date":"2026-01-06","dayNumber":1e309,"modifierId":"strict_review","score":500,"rank":"S","hp":95,"moves":10}';
    assert.equal(decodeDuelPayload(b64url(infDayNumJson)), null, '1e309 dayNumber must be rejected');

    const infRunDaysJson = '{"v":2,"ruleset":2,"mode":"run","seed":777,"personaId":"lena","days":1e309,"score":900,"rank":"S","hp":95}';
    assert.equal(decodeDuelPayload(b64url(infRunDaysJson)), null, '1e309 run days must be rejected');

    // Negative / out-of-range / float / string numbers
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ score: -1 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ score: 9999999 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ score: 123.5 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ score: '500' })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ hp: 101 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ hp: -5 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ moves: -1 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ moves: 50000 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ dayNumber: 0 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ dayNumber: 500000 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validRunBase({ days: -1 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validRunBase({ days: 999 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validRunBase({ seed: 0 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validRunBase({ seed: -42 })))), null);
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validRunBase({ seed: 1.5 })))), null);
  });

  test('duels.js strips Unicode BiDi/Cf and C0/C1 control characters from nickname', () => {
    const dirtyNick = '\u202E\u2066Alice\x00\x07\u200F\u202C\x1B<Bob>\uFEFF';
    const decoded = decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ nickname: dirtyNick }))));
    assert.ok(decoded, 'Valid payload with dirty nickname should decode with sanitized nickname');
    assert.equal(decoded.nickname, 'Alice Bob');
    assert.equal(/[\p{Cc}\p{Cf}]/u.test(decoded.nickname), false, 'Nickname must contain no Cc/Cf characters');

    // Non-string nickname is rejected
    assert.equal(decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ nickname: 12345 })))), null);

    // Banner helper also strips BiDi if called with a raw object
    const fakeDailyView = {
      status: 'playing',
      resources: { repoHealth: 100 },
      campaign: { score: 0 },
      daily: { active: true, dateStr: '2026-01-06', dayNumber: 6, modifier: { id: 'strict_review' } },
    };
    const banner = buildDuelBannerData({ ...validDailyBase(), nickname: '\u202EMallory\u202C' }, fakeDailyView, 'en');
    assert.equal(banner.visible, true);
    assert.equal(banner.nickname, 'Mallory');
    assert.equal(/[\p{Cc}\p{Cf}]/u.test(banner.fullText), false);
  });

  test('duels.js enforces strict rank (S/A/B/C) and modifierId whitelists', () => {
    for (const validRank of ['S', 'A', 'B', 'C', 's', ' a ']) {
      const dec = decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ rank: validRank }))));
      assert.ok(dec, `Rank ${validRank} must be accepted`);
      assert.equal(dec.rank, validRank.trim().toUpperCase());
    }
    for (const badRank of ['Z+', 'SS', 'D', 'F', 'A+', '', '<script>', 1, null]) {
      assert.equal(
        decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ rank: badRank })))),
        null,
        `Invalid rank ${JSON.stringify(badRank)} must be rejected`,
      );
    }

    for (const badMod of ['unknown_mod', '', '   ', '<img src=x>', 123, null]) {
      assert.equal(
        decodeDuelPayload(b64url(JSON.stringify(validDailyBase({ modifierId: badMod })))),
        null,
        `Invalid modifierId ${JSON.stringify(badMod)} must be rejected`,
      );
    }

    // Valid roundtrip still works cleanly
    const encoded = encodeDuelPayload(validDailyBase({ nickname: 'Ada' }));
    assert.ok(encoded.length > 0 && encoded.length <= MAX_DUEL_PAYLOAD_CHARS);
    const decoded = decodeDuelPayload(encoded);
    assert.deepEqual(decoded, validDailyBase({ nickname: 'Ada' }));
  });

  test('guide.js neutralizes HTML/XSS payloads in wayfinderMap and ticketsDoneCount', () => {
    const xssPayload = '<img src=x onerror="window.__xss=1">';
    const escapeHtml = (s) => String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    const t = (key) => key;
    const book = createGuideCopy(t, escapeHtml);

    // 1. Epic stage with malicious wayfinderMap + ticketsDoneCount in S.shelf
    const epicView = {
      status: 'playing',
      boss: { active: false },
      run: { active: false },
      resources: { hoursLabel: '8h', tokensLabel: '20k', zone: { label: 'Smart' } },
      mission: {
        title: 'Epic Mission',
        epicScale: true,
        multiTicket: false,
        prepItems: [],
        ticketsTotal: xssPayload,
      },
    };
    const epicState = {
      run: { phase: 'stage' },
      mission: { wayfound: false },
      shelf: {
        wayfinderMap: { resolved: xssPayload, total: '<b>3</b>', destination: 'spec' },
        ticketsDoneCount: xssPayload,
        spec: false,
        tickets: false,
        glossary: false,
      },
    };
    const model = currentRoute(epicView, epicState);
    assert.ok(model, 'currentRoute must return a route model');
    const branchesNode = model.nodes.find((n) => n.name === 'Branches');
    const buildNode = model.nodes.find((n) => n.name === 'Build');
    assert.equal(branchesNode.count, '0/0', 'Non-numeric wayfinderMap counts must coerce to 0/0');
    assert.equal(buildNode.count, '0/1', 'Non-numeric tickets counts must coerce to 0/1');

    const htmlFromModel = book.route(model, epicView);
    assert.equal(htmlFromModel.includes('<img'), false, 'Rendered route HTML must not contain raw <img>');

    // 2. Direct call to book.route() with raw HTML in count and files is also escaped
    const directHtml = book.route(
      {
        nodes: [{ name: 'Build', done: false, count: xssPayload }],
        files: [xssPayload],
      },
      epicView,
    );
    assert.equal(directHtml.includes('<img'), false, 'book.route must escape count and files directly');
    assert.ok(directHtml.includes('&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;'));
  });

  test('dev-server.mjs blocks symlink escapes, dotfiles, sets nosniff, and handles stream errors', async (t) => {
    const tmpBase = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'skill-grill-devserver-')));
    t.after(() => fs.rmSync(tmpBase, { recursive: true, force: true }));

    const pubDir = path.join(tmpBase, 'public');
    const outsideDir = path.join(tmpBase, 'outside');
    fs.mkdirSync(path.join(pubDir, 'sub'), { recursive: true });
    fs.mkdirSync(path.join(pubDir, '.hidden'), { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    fs.writeFileSync(path.join(pubDir, 'index.html'), '<h1>ok</h1>');
    fs.writeFileSync(path.join(pubDir, '.nojekyll'), '');
    fs.writeFileSync(path.join(pubDir, 'sub', '.env'), 'SECRET=1');
    fs.writeFileSync(path.join(pubDir, '.hidden', 'leak.txt'), 'secret');
    fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'TOP_SECRET');
    fs.symlinkSync(path.join(outsideDir, 'secret.txt'), path.join(pubDir, 'escape-link.txt'));
    fs.symlinkSync(path.join(pubDir, '.nojekyll'), path.join(pubDir, 'dot-link.txt'));
    fs.symlinkSync(path.join(pubDir, 'index.html'), path.join(pubDir, 'inside-link.html'));

    // Unit checks on resolveSafeFilePath
    assert.equal(resolveSafeFilePath('/escape-link.txt', pubDir), null, 'Symlink escaping public/ must be rejected');
    assert.equal(resolveSafeFilePath('/dot-link.txt', pubDir), null, 'Symlink targeting dotfile must be rejected');
    assert.equal(resolveSafeFilePath('/.nojekyll', pubDir), null, 'Root dotfile must be rejected');
    assert.equal(resolveSafeFilePath('/sub/.env', pubDir), null, 'Nested dotfile must be rejected');
    assert.equal(resolveSafeFilePath('/.hidden/leak.txt', pubDir), null, 'File inside dotdir must be rejected');
    assert.equal(resolveSafeFilePath('/%2enojekyll', pubDir), null, 'URL-encoded dotfile must be rejected');
    assert.equal(resolveSafeFilePath('/../outside/secret.txt', pubDir), null, 'Path traversal must be rejected');
    assert.equal(resolveSafeFilePath('/inside-link.html', pubDir), path.join(pubDir, 'index.html'));

    // Live HTTP server checks
    const server = createDevServer({ publicDir: pubDir });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const { port } = server.address();

    const okRes = await httpGet(port, '/');
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(okRes.body, '<h1>ok</h1>');

    const headRes = await httpGet(port, '/', 'HEAD');
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(headRes.body, '');

    for (const blockedPath of ['/.nojekyll', '/sub/.env', '/.hidden/leak.txt', '/%2enojekyll', '/escape-link.txt', '/dot-link.txt']) {
      const res = await httpGet(port, blockedPath);
      assert.ok(res.status === 403 || res.status === 404, `Expected 403/404 for ${blockedPath}, got ${res.status}`);
      assert.equal(res.headers['x-content-type-options'], 'nosniff', `nosniff header must be set on ${blockedPath}`);
      assert.equal(res.body.includes('TOP_SECRET'), false);
      assert.equal(res.body.includes('SECRET=1'), false);
    }

    const postRes = await httpGet(port, '/', 'POST');
    assert.equal(postRes.status, 405);
    assert.equal(postRes.headers['x-content-type-options'], 'nosniff');

    const badUriRes = await httpGet(port, '/%E0%A4%A');
    assert.equal(badUriRes.status, 400);
    assert.equal(badUriRes.headers['x-content-type-options'], 'nosniff');

    // Verify stream.on('error') exists on createReadStream in scripts/dev-server.mjs
    const devServerSrc = fs.readFileSync(
      path.resolve(new URL('../../scripts/dev-server.mjs', import.meta.url).pathname),
      'utf8',
    );
    assert.match(devServerSrc, /stream\.on\(\s*['"]error['"]/);
  });

  test('main.js escapes single quotes, wraps duel nickname in <bdi>, bounds Array.from lengths, and coerces/escapes debrief fields', () => {
    const rootDir = path.resolve(new URL('../..', import.meta.url).pathname);
    const uiSharedSrc = fs.readFileSync(path.join(rootDir, 'public/play/ui-shared.js'), 'utf8');
    const boardSrc = fs.readFileSync(path.join(rootDir, 'public/play/board-ui.js'), 'utf8');
    const modalsSrc = fs.readFileSync(path.join(rootDir, 'public/play/modals-ui.js'), 'utf8');
    const mainSrc = fs.readFileSync(path.join(rootDir, 'public/play/main.js'), 'utf8');
    const allUiSrc = [uiSharedSrc, boardSrc, modalsSrc, mainSrc].join('\n');

    // 1. escapeHtml escapes single quotes as &#39;
    const escMatch = uiSharedSrc.match(/export function escapeHtml\(str\)\s*\{[\s\S]*?\n\}/);
    assert.ok(escMatch, 'ui-shared.js must define escapeHtml');
    assert.match(escMatch[0], /\.replace\(\/'\/g,\s*'&#39;'\)/, 'escapeHtml must escape single quotes as &#39;');

    // 2. Duel banner wraps nickname in <bdi>
    assert.match(
      boardSrc,
      /<bdi>\$\{escapeHtml\(banner\.nickname\)\}<\/bdi>/,
      'Duel banner must isolate escaped nickname inside <bdi>',
    );

    // 3. No raw e.forecast.reviewRisk, hoursLeft, or hoursLimit interpolation into innerHTML
    assert.doesNotMatch(allUiSrc, /\$\{e\.forecast\.reviewRisk\}%/, 'reviewRisk must be coerced and escaped before innerHTML');
    assert.doesNotMatch(allUiSrc, /<span class="wheel-value">\$\{hoursLeft\}<\/span><\/span> \/ \$\{hoursLimit\}/, 'hoursLeft/hoursLimit must be coerced and escaped before innerHTML');

    // 4. Array.from lengths for totalStages and ticketsTotal are upper-bounded
    assert.doesNotMatch(allUiSrc, /Array\.from\(\{\s*length:\s*campaign\.totalStages\s*\}/, 'campaign.totalStages must be bounded before Array.from');
    assert.doesNotMatch(allUiSrc, /Array\.from\(\{\s*length:\s*S\.shelf\.ticketsTotal\s*\}/, 'S.shelf.ticketsTotal must be bounded before Array.from');
    assert.match(allUiSrc, /Math\.min\(20,\s*toSafeNonNegInt\(campaign\.totalStages\)/);
    assert.match(allUiSrc, /Math\.min\(20,\s*toSafeNonNegInt\(S\.shelf\.ticketsTotal\)/);
  });
});
