import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import {
  checkNodeVersion,
  runPreflight,
  verifyAssetManifest,
  verifyI18nHtmlTags,
  verifyLocalLinks,
} from '../../scripts/preflight.mjs';

const REQUIRED_LANDING = [
  'index.html',
  'landing.js',
  'favicon.svg',
  'social-preview.png',
  'i18n/landing-en.json',
  'i18n/landing-zh.json',
  'i18n/landing-ru.json',
];
const REQUIRED_RUNTIME = [
  'index.html',
  'layout.css',
  'cards-board.css',
  'modals.css',
  'boss.css',
  'workshops.css',
  'roguelite.css',
  'main.js',
  'ui-shared.js',
  'storage.js',
  'disclosures.js',
  'fx-bridge.js',
  'board-ui.js',
  'modals-ui.js',
  'run-map-ui.js',
  'modes-modal-ui.js',
  'end-modal-ui.js',
  'domain-core.js',
  'run.js',
  'daily.js',
  'duels.js',
  'boss.js',
  'hints.js',
  'view-model.js',
  'rules.js',
  'act-one.js',
  'project.js',
  'sources.js',
  'receipts.js',
  'release.js',
  'demo.js',
  'build-graph.js',
  'workshops.js',
  'thursday.js',
  'workshop-ui.js',
  'scenarios.js',
  'codex.js',
  'forecast.js',
  'guide.js',
  'solver.js',
  'ga-kernel.js',
  'sound-themes.js',
  'sound.js',
  'motion-vfx.js',
  'portrait-motion.js',
  'game-feel.js',
  'desk.js',
  'style-pack/tokens.css',
  'style-pack/kit.css',
  'style-pack/theme.css',
  'i18n/en.json',
  'i18n/zh.json',
  'i18n/ru.json',
  'i18n/index.js',
  'i18n/plural.js',
  'i18n/preload.js',
  'assets/manifest.json',
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function writeFile(root, relPath, content) {
  const full = path.join(root, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function createValidFixture(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'skill-grill-preflight-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  for (const rel of REQUIRED_LANDING) {
    writeFile(dir, path.join('public', rel), 'placeholder\n');
  }
  for (const rel of REQUIRED_RUNTIME) {
    const ext = path.extname(rel).toLowerCase();
    let content = 'export const ok = true;\n';
    if (rel === 'ga-kernel.js') content = 'var GAKernel = {};\n';
    else if (ext === '.json') content = '{}\n';
    else if (ext === '.css') content = '/* empty */\n';
    else if (ext === '.html') content = '<!doctype html><html></html>\n';
    writeFile(dir, path.join('public', 'play', rel), content);
  }

  writeFile(
    dir,
    'public/landing.js',
    "import { resolveLocale } from './play/i18n/index.js';\nexport async function init() { const loc = resolveLocale(); if (loc === 'en') return null; const r = await fetch('./i18n/landing-' + loc + '.json'); return r.json(); }\n",
  );

  // Two valid assets with matching SHA-256 hashes in entry.source.sha256
  const sampleCardBuf = Buffer.from('WEBP_CARD_BYTES_V1');
  const sampleFontBuf = Buffer.from('WOFF2_FONT_BYTES_V1');
  writeFile(dir, 'public/play/assets/cards/sample.webp', sampleCardBuf);
  writeFile(dir, 'public/play/assets/style-bold-comic/display.woff2', sampleFontBuf);

  const manifest = {
    version: 1,
    assets: [
      {
        path: 'cards/sample.webp',
        kind: 'ui',
        source: { kind: 'generated', sha256: sha256(sampleCardBuf) },
      },
      {
        path: 'style-bold-comic/display.woff2',
        kind: 'font',
        source: { kind: 'reuse', sha256: sha256(sampleFontBuf) },
      },
    ],
  };
  writeFile(dir, 'public/play/assets/manifest.json', JSON.stringify(manifest, null, 2));

  // Valid HTML & CSS with local relative links + external/fragment/data URIs
  writeFile(
    dir,
    'public/index.html',
    `<!doctype html>
<html lang="en">
<head>
  <link rel="icon" href="./favicon.svg">
  <link rel="stylesheet" href="./play/style-pack/tokens.css">
  <link rel="canonical" href="https://example.com/skill-grill/">
</head>
<body>
  <img src="./play/assets/cards/sample.webp" alt="">
  <a href="./play/?mode=campaign&lang=en">Play</a>
  <a href="#top">Top</a>
  <script type="module" src="./landing.js"></script>
</body>
</html>\n`,
  );
  writeFile(
    dir,
    'public/play/index.html',
    `<!doctype html>
<html lang="en">
<head>
  <link rel="icon" href="../favicon.svg">
  <link rel="stylesheet" href="style-pack/tokens.css">
  <link rel="stylesheet" href="style-pack/kit.css">
  <link rel="stylesheet" href="style-pack/theme.css">
  <link rel="stylesheet" href="layout.css">
  <link rel="stylesheet" href="cards-board.css">
  <link rel="stylesheet" href="modals.css">
  <link rel="stylesheet" href="boss.css">
  <link rel="stylesheet" href="workshops.css">
  <link rel="stylesheet" href="roguelite.css">
  <script type="module" async src="i18n/preload.js"></script>
</head>
<body>
  <img src="assets/cards/sample.webp" alt="">
  <script src="ga-kernel.js"></script>
  <script type="module" src="main.js"></script>
</body>
</html>\n`,
  );
  writeFile(
    dir,
    'public/play/style-pack/tokens.css',
    '@font-face { src: url("../assets/style-bold-comic/display.woff2") format("woff2"); }\n',
  );
  writeFile(
    dir,
    'public/play/layout.css',
    '.card { background: url("assets/cards/sample.webp") center/cover; }\n.svg { clip-path: url(#clip); }\n.inline { background: url("data:image/svg+xml,<svg/>"); }\n',
  );

  // Minimal valid i18n catalogs + lightweight landing catalogs + glossary satisfying all preflight i18n checks
  const landingEn = {
    pageTitle: 'Skill Grill',
    brand: 'Skill Grill',
    titleLead: 'Skill ',
    titleAccent: 'Grill',
    campaign: 'Ship Week',
    run: 'Open Run',
    daily: 'Daily Grill',
    codex: 'Skill Codex',
    desc: 'Ship with Bot before Friday.',
    about: ['10 stages.', 'Guide Bot clearly.'],
  };
  const landingZh = {
    pageTitle: 'Skill Grill 实战',
    brand: 'Skill Grill',
    titleLead: 'Skill ',
    titleAccent: 'Grill',
    campaign: '上线周',
    run: '自由局',
    daily: '每日拷问',
    codex: '技能图鉴',
    desc: '在周五前和机器人一起发布。',
    about: ['十关挑战。', '清晰引导机器人。'],
  };
  const landingRu = {
    pageTitle: 'Скилл-Гриль',
    brand: 'Скилл-Гриль',
    titleLead: 'Скилл-',
    titleAccent: 'Гриль',
    campaign: 'Неделя до прода',
    run: 'Свободный забег',
    daily: 'Гриль дня',
    codex: 'Кодекс скиллов',
    desc: 'Выпусти фичу с Ботом до пятницы.',
    about: ['10 этапов.', 'Веди Бота аккуратно.'],
  };
  writeFile(dir, 'public/i18n/landing-en.json', JSON.stringify(landingEn, null, 2));
  writeFile(dir, 'public/i18n/landing-zh.json', JSON.stringify(landingZh, null, 2));
  writeFile(dir, 'public/i18n/landing-ru.json', JSON.stringify(landingRu, null, 2));

  const en = {
    title: 'Skill Grill',
    campaign: 'Ship Week',
    run: 'Open Run',
    daily: 'Daily Grill',
    codex: 'Skill Codex',
    desc: 'Ship with Bot before Friday.',
  };
  const zh = {
    title: 'Skill Grill',
    campaign: '上线周',
    run: '自由局',
    daily: '每日拷问',
    codex: '技能图鉴',
    desc: '在周五前和机器人一起发布。',
  };
  const ru = {
    title: 'Скилл-Гриль',
    campaign: 'Неделя до прода',
    run: 'Свободный забег',
    daily: 'Гриль дня',
    codex: 'Кодекс скиллов',
    desc: 'Выпусти фичу с Ботом до пятницы.',
  };
  writeFile(dir, 'public/play/i18n/en.json', JSON.stringify(en, null, 2));
  writeFile(dir, 'public/play/i18n/zh.json', JSON.stringify(zh, null, 2));
  writeFile(dir, 'public/play/i18n/ru.json', JSON.stringify(ru, null, 2));

  const glossary = {
    terms: {
      brand_skill_grill: {
        keys: ['/title'],
        locales: {
          en: { preferred: 'Skill Grill', avoid: [] },
          zh: { preferred: 'Skill Grill', variants: [], avoid: [] },
          ru: { preferred: 'Скилл-Гриль', variants: [], avoid: [] },
        },
      },
      mode_ship_week: {
        keys: ['/campaign'],
        locales: {
          en: { preferred: 'Ship Week', avoid: [] },
          zh: { preferred: '上线周', avoid: [] },
          ru: { preferred: 'Неделя до прода', avoid: [] },
        },
      },
      mode_free_run: {
        keys: ['/run'],
        locales: {
          en: { preferred: 'Open Run', avoid: [] },
          zh: { preferred: '自由局', avoid: [] },
          ru: { preferred: 'Свободный забег', avoid: [] },
        },
      },
      mode_daily_grill: {
        keys: ['/daily'],
        locales: {
          en: { preferred: 'Daily Grill', avoid: [] },
          zh: { preferred: '每日拷问', avoid: [] },
          ru: { preferred: 'Гриль дня', avoid: [] },
        },
      },
      mode_skill_codex: {
        keys: ['/codex'],
        locales: {
          en: { preferred: 'Skill Codex', avoid: [] },
          zh: { preferred: '技能图鉴', avoid: [] },
          ru: { preferred: 'Кодекс скиллов', avoid: [] },
        },
      },
      cast_bot: {
        keys: ['/desc'],
        locales: {
          en: { preferred: 'Bot', avoid: [] },
          zh: { preferred: '机器人', avoid: [] },
          ru: { preferred: 'Бот', variants: ['Ботом', 'Бота'], avoid: [] },
        },
      },
    },
    shared: {
      '/title': { locales: ['en', 'zh'], reason: 'Brand name kept verbatim in zh' },
    },
  };
  writeFile(dir, 'test/fixtures/glossary.json', JSON.stringify(glossary, null, 2));

  return dir;
}

describe('preflight checks', () => {
  const PINNED_NODE_22 = '22.22.3';

  test('checkNodeVersion accepts Node >=22.13.0 <23.0.0 and rejects older 22.x or other majors', () => {
    assert.equal(checkNodeVersion('22.12.9').ok, false);
    assert.equal(checkNodeVersion('22.0.0').ok, false);
    assert.equal(checkNodeVersion('22.13.0').ok, true);
    assert.equal(checkNodeVersion('v22.22.3').ok, true);
    assert.equal(checkNodeVersion('20.11.0').ok, false);
    assert.equal(checkNodeVersion('23.0.0').ok, false);
    assert.equal(checkNodeVersion('26.15.0').ok, false);
  });

  test('runPreflight passes on real repository and verifies all 122 manifest SHA-256 hashes', async () => {
    const res = await runPreflight({ skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, true, `Expected real repo preflight to pass, got errors: ${res.errors.join('; ')}`);
    assert.equal(res.errors.length, 0);
    assert.equal(res.verifiedAssets, 122);
    assert.equal(res.checkedHtmlKeys, 78, `Expected 78 data-i18n-html keys verified, got ${res.checkedHtmlKeys}`);
    assert.ok(res.checkedLinks > 40, `Expected >40 checked local HTML/CSS links, got ${res.checkedLinks}`);
  });

  test('runPreflight passes on clean synthetic fixture baseline', async (t) => {
    const dir = createValidFixture(t);
    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, true, `Baseline fixture failed: ${res.errors.join('; ')}`);
    assert.equal(res.verifiedAssets, 2);
    assert.equal(res.errors.length, 0);
  });

  test('runPreflight fails on asset SHA-256 mismatch and does not set process.exitCode', async (t) => {
    const dir = createValidFixture(t);
    writeFile(dir, 'public/play/assets/cards/sample.webp', Buffer.from('TAMPERED_BYTES'));

    const prevExitCode = process.exitCode;
    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(process.exitCode, prevExitCode);
    assert.equal(res.ok, false);
    assert.equal(res.verifiedAssets, 1);
    assert.equal(res.errors.length, 1, `Expected 1 error, got: ${res.errors.join('; ')}`);
    assert.match(res.errors[0], /SHA-256 mismatch.*cards\/sample\.webp/i);
  });

  test('runPreflight fails when entry.source.sha256 is missing (even if legacy top-level entry.sha256 exists)', async (t) => {
    const dir = createValidFixture(t);
    const manifestPath = path.join(dir, 'public/play/assets/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const realHash = manifest.assets[0].source.sha256;
    delete manifest.assets[0].source.sha256;
    manifest.assets[0].sha256 = realHash;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, false);
    assert.equal(res.verifiedAssets, 1);
    assert.equal(res.errors.length, 1, `Expected 1 error, got: ${res.errors.join('; ')}`);
    assert.match(res.errors[0], /Missing source\.sha256.*cards\/sample\.webp/i);
  });

  test('runPreflight fails when entry.source.sha256 is not 64 hex characters', async (t) => {
    const dir = createValidFixture(t);
    const manifestPath = path.join(dir, 'public/play/assets/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.assets[0].source.sha256 = 'not-a-valid-sha256';
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, false);
    assert.equal(res.errors.length, 1, `Expected 1 error, got: ${res.errors.join('; ')}`);
    assert.match(res.errors[0], /Invalid source\.sha256.*cards\/sample\.webp/i);
  });

  test('runPreflight fails on duplicate asset path in manifest.json', async (t) => {
    const dir = createValidFixture(t);
    const manifestPath = path.join(dir, 'public/play/assets/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.assets.push(structuredClone(manifest.assets[0]));
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, false);
    assert.equal(res.errors.length, 1, `Expected 1 error, got: ${res.errors.join('; ')}`);
    assert.match(res.errors[0], /Duplicate asset path.*cards\/sample\.webp/i);
  });

  test('runPreflight fails on extra untracked file under public/play/assets/', async (t) => {
    const dir = createValidFixture(t);
    writeFile(dir, 'public/play/assets/cards/untracked-extra.webp', Buffer.from('STRAY_FILE'));

    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, false);
    assert.equal(res.errors.length, 1, `Expected 1 error, got: ${res.errors.join('; ')}`);
    assert.match(res.errors[0], /Untracked asset file.*cards\/untracked-extra\.webp/i);
  });

  test('runPreflight fails on missing or empty manifested asset file', async (t) => {
    const dir = createValidFixture(t);
    fs.unlinkSync(path.join(dir, 'public/play/assets/cards/sample.webp'));
    writeFile(dir, 'public/play/assets/style-bold-comic/display.woff2', Buffer.alloc(0));

    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, false);
    assert.ok(
      res.errors.some((e) => /Missing asset from manifest.*cards\/sample\.webp/i.test(e)),
      `Expected missing asset error, got: ${res.errors.join('; ')}`,
    );
    assert.ok(
      res.errors.some((e) => /Empty asset file.*display\.woff2/i.test(e)),
      `Expected empty asset error, got: ${res.errors.join('; ')}`,
    );
  });

  test('runPreflight fails on broken local relative links in public/index.html, public/play/index.html, and CSS', async (t) => {
    const dir = createValidFixture(t);
    fs.appendFileSync(
      path.join(dir, 'public/index.html'),
      '\n<img src="./play/assets/cards/does-not-exist.webp" alt="">\n',
    );
    fs.appendFileSync(
      path.join(dir, 'public/play/index.html'),
      '\n<link rel="stylesheet" href="missing-runtime.css">\n',
    );
    fs.appendFileSync(
      path.join(dir, 'public/play/layout.css'),
      '\n.broken { background: url("assets/cards/missing-bg.webp"); }\n',
    );
    fs.appendFileSync(
      path.join(dir, 'public/play/style-pack/tokens.css'),
      '\n@import "./missing-import.css";\n',
    );

    const res = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(res.ok, false);
    assert.equal(res.errors.length, 4, `Expected 4 broken link errors, got: ${res.errors.join('; ')}`);
    assert.ok(res.errors.some((e) => /Broken local link in public\/index\.html: \.\/play\/assets\/cards\/does-not-exist\.webp/.test(e)));
    assert.ok(res.errors.some((e) => /Broken local link in public\/play\/index\.html: missing-runtime\.css/.test(e)));
    assert.ok(res.errors.some((e) => /Broken local link in public\/play\/layout\.css: assets\/cards\/missing-bg\.webp/.test(e)));
    assert.ok(res.errors.some((e) => /Broken local link in public\/play\/style-pack\/tokens\.css: \.\/missing-import\.css/.test(e)));
  });

  test('runPreflight rejects root-absolute links that break subpath hosting and path traversal outside public/assets', async (t) => {
    const dir = createValidFixture(t);
    fs.appendFileSync(
      path.join(dir, 'public/index.html'),
      '\n<img src="/play/assets/cards/sample.webp" alt="">\n<a href="../outside.txt">escape</a>\n',
    );
    fs.appendFileSync(
      path.join(dir, 'public/play/roguelite.css'),
      '\n.abs { background: url("/play/assets/cards/sample.webp"); }\n',
    );

    const linkRes = verifyLocalLinks(path.join(dir, 'public'));
    assert.equal(linkRes.errors.length, 3, `Expected 3 link errors, got: ${linkRes.errors.join('; ')}`);
    assert.ok(linkRes.errors.some((e) => /Root-absolute link.*public\/index\.html/.test(e)));
    assert.ok(linkRes.errors.some((e) => /Root-absolute link.*public\/play\/roguelite\.css/.test(e)));
    assert.ok(linkRes.errors.some((e) => /escapes public\/.*public\/index\.html/.test(e)));

    const manifestPath = path.join(dir, 'public/play/assets/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.assets.push({
      path: '../layout.css',
      kind: 'ui',
      source: { kind: 'generated', sha256: '0'.repeat(64) },
    });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const manifestRes = verifyAssetManifest(path.join(dir, 'public/play/assets'));
    assert.equal(manifestRes.errors.length, 1, `Expected 1 manifest error, got: ${manifestRes.errors.join('; ')}`);
    assert.match(manifestRes.errors[0], /Unsafe asset path.*\.\.\/layout\.css/);
  });

  test('verifyI18nHtmlTags & runPreflight enforce strict <b>/<code>/<br> zero-attribute whitelist across en/zh/ru', async (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'public/play/index.html',
      `<!doctype html>
<html lang="en">
<head>
  <link rel="icon" href="../favicon.svg">
  <link rel="stylesheet" href="style-pack/tokens.css">
  <link rel="stylesheet" href="style-pack/kit.css">
  <link rel="stylesheet" href="style-pack/theme.css">
  <link rel="stylesheet" href="layout.css">
  <link rel="stylesheet" href="cards-board.css">
  <link rel="stylesheet" href="modals.css">
  <link rel="stylesheet" href="boss.css">
  <link rel="stylesheet" href="workshops.css">
  <link rel="stylesheet" href="roguelite.css">
</head>
<body>
  <p data-i18n-html="safeTip"><b>Tip</b> <code>/clear</code><br>done</p>
  <p data-i18n-html="mappedTip"><b>Base</b></p>
  <script src="ga-kernel.js"></script>
  <script type="module" src="main.js"></script>
</body>
</html>\n`,
    );
    writeFile(
      dir,
      'public/play/main.js',
      "const GUIDE_V2_HTML_MAP = Object.freeze({ mappedTip: 'mappedTipV2' });\nexport { GUIDE_V2_HTML_MAP };\n",
    );

    const patchLocale = (loc, extra) => {
      const p = path.join(dir, `public/play/i18n/${loc}.json`);
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      Object.assign(data, extra);
      fs.writeFileSync(p, JSON.stringify(data, null, 2));
    };

    // Valid baseline: only <b>, <code>, <br> without attributes
    patchLocale('en', {
      safeTip: '<b>Tip</b> run <code>/clear</code><br>Next line.',
      mappedTip: '<b>Base</b> note.',
      mappedTipV2: '<b>V2</b> note.',
    });
    patchLocale('zh', {
      safeTip: '<b>提示</b> 运行 <code>/clear</code><br>下一行。',
      mappedTip: '<b>基础</b> 说明。',
      mappedTipV2: '<b>新版</b> 说明。',
    });
    patchLocale('ru', {
      safeTip: '<b>Совет</b> нажми <code>/clear</code><br>Следующая строка.',
      mappedTip: '<b>Базовая</b> заметка.',
      mappedTipV2: '<b>Версия 2</b> заметка.',
    });

    const okRes = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(okRes.ok, true, `Expected valid data-i18n-html fixture to pass, got: ${okRes.errors.join('; ')}`);
    assert.equal(okRes.checkedHtmlKeys, 3);

    // Negative 1: disallowed tag (<img onerror>) in zh, attribute on <b> in ru, and disallowed <script> in V2 mapped key in en
    patchLocale('en', { mappedTipV2: '<b>V2</b> <script>alert(1)</script>' });
    patchLocale('zh', { safeTip: '<b>提示</b> <img src=x onerror=alert(1)> <code>/clear</code><br>下一行。' });
    patchLocale('ru', { safeTip: '<b onclick="alert(1)">Совет</b> <code>/clear</code><br>Строка.' });

    const htmlRes = verifyI18nHtmlTags({
      publicDir: path.join(dir, 'public'),
      i18nDir: path.join(dir, 'public/play/i18n'),
    });
    assert.ok(htmlRes.errors.some((e) => /en mappedTipV2.*<script>/i.test(e)), `Expected <script> error, got: ${htmlRes.errors.join('; ')}`);
    assert.ok(htmlRes.errors.some((e) => /zh safeTip.*<img/i.test(e)), `Expected <img> error, got: ${htmlRes.errors.join('; ')}`);
    assert.ok(htmlRes.errors.some((e) => /ru safeTip.*onclick/i.test(e)), `Expected attribute error, got: ${htmlRes.errors.join('; ')}`);

    // Negative 2: stray unclosed angle bracket
    patchLocale('ru', { safeTip: '<b>Совет</b> <img src=x <code>/clear</code><br>Строка.' });
    const strayRes = verifyI18nHtmlTags({
      publicDir: path.join(dir, 'public'),
      i18nDir: path.join(dir, 'public/play/i18n'),
    });
    assert.ok(
      strayRes.errors.some((e) => /ru safeTip.*(?:disallowed|angle bracket)/i.test(e)),
      `Expected stray angle bracket rejection, got: ${strayRes.errors.join('; ')}`,
    );

    const failPreflight = await runPreflight({ rootDir: dir, skipBrowser: true, quiet: true, nodeVersion: PINNED_NODE_22 });
    assert.equal(failPreflight.ok, false);
    assert.ok(failPreflight.errors.some((e) => /i18n html whitelist/i.test(e)));
  });
});
