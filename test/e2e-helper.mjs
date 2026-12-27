import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
export const GAME_DIR = path.resolve(__dirname, '..', 'public', 'play');
export const BASE_URL = 'http://skill-grill.local';
export const E2E_ARTIFACTS_DIR = process.env.E2E_ARTIFACTS_DIR
  ? path.resolve(process.env.E2E_ARTIFACTS_DIR)
  : path.resolve(__dirname, '..', '.tmp', 'e2e-artifacts');

export const CYRILLIC_RE = /[А-Яа-яЁё]/;
export const HAN_RE = /\p{Script=Han}/u;

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

let activeSuiteRun = null;
let contextSeq = 0;

function sanitizeSlug(name) {
  return String(name || 'suite')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'suite';
}

export function parseE2eArgs(argv = process.argv.slice(2), env = process.env) {
  let filter = (env.E2E_FILTER || '').trim();
  let group = (env.E2E_GROUP || '').trim();
  let smokeOnly = false;
  let writeLqaShots = env.E2E_WRITE_LQA_SHOTS === '1' || env.E2E_WRITE_LQA_SHOTS === 'true';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--smoke') {
      smokeOnly = true;
    } else if (arg === '--write-lqa-shots') {
      writeLqaShots = true;
    } else if (arg.startsWith('--filter=')) {
      filter = arg.slice('--filter='.length).trim();
    } else if (arg === '--filter' && argv[i + 1]) {
      filter = String(argv[++i]).trim();
    } else if (arg.startsWith('--group=')) {
      group = arg.slice('--group='.length).trim();
    } else if (arg === '--group' && argv[i + 1]) {
      group = String(argv[++i]).trim();
    }
  }
  return { filter, group, smokeOnly, writeLqaShots };
}

export async function mountGameRoute(ctx, {
  baseUrl = BASE_URL,
  gameDir = GAME_DIR,
  pathPrefix = '',
  onRequest = null,
} = {}) {
  const originPrefix = `${baseUrl.replace(/\/+$/, '')}/**`;
  const normalizedPrefix = pathPrefix ? `/${pathPrefix.replace(/^\/+|\/+$/g, '')}` : '';
  const rootDir = path.resolve(gameDir);

  await ctx.route(originPrefix, async (route) => {
    const u = new URL(route.request().url());
    let pathname = u.pathname;
    if (normalizedPrefix) {
      if (pathname === normalizedPrefix) {
        pathname = '/';
      } else if (pathname.startsWith(`${normalizedPrefix}/`)) {
        pathname = pathname.slice(normalizedPrefix.length);
      } else {
        await route.fulfill({ status: 404, body: 'Not Found' });
        return;
      }
    }
    const rel = pathname === '/' ? '/index.html' : pathname;
    if (typeof onRequest === 'function') {
      const handled = await onRequest(route, { url: u, rel, pathname });
      if (handled) return;
    }
    let fp = path.resolve(rootDir, decodeURIComponent(rel).replace(/^\/+/, ''));
    const insideRoot = fp === rootDir || fp.startsWith(`${rootDir}${path.sep}`);
    if (insideRoot && fs.existsSync(fp) && fs.statSync(fp).isDirectory()) {
      fp = path.join(fp, 'index.html');
    }
    if (insideRoot && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
      const ext = path.extname(fp).toLowerCase();
      await route.fulfill({
        status: 200,
        contentType: MIME[ext] || 'application/octet-stream',
        body: fs.readFileSync(fp),
      });
    } else {
      await route.fulfill({ status: 404, body: 'Not Found' });
    }
  });
}

export async function captureFailureArtifacts(page, ctx, suiteName = 'e2e-failure', err = null) {
  const outDir = path.join(E2E_ARTIFACTS_DIR, sanitizeSlug(suiteName));
  fs.mkdirSync(outDir, { recursive: true });
  if (page && !page.isClosed()) {
    try {
      await page.screenshot({ path: path.join(outDir, 'failure.png'), fullPage: true });
    } catch {}
  }
  if (ctx) {
    try {
      await ctx.tracing.stop({ path: path.join(outDir, 'trace.zip') });
    } catch {}
  }
  if (err) {
    try {
      fs.writeFileSync(path.join(outDir, 'error.txt'), `${err?.stack || err}\n`);
    } catch {}
  }
  return outDir;
}

export async function withSuiteArtifacts(suiteName, fn) {
  if (activeSuiteRun) return fn();
  const alwaysTrace = process.env.E2E_TRACE === '1' || process.env.E2E_TRACE === 'true';
  const runOnce = async (captureTrace) => {
    const tmpDir = captureTrace ? fs.mkdtempSync(path.join(os.tmpdir(), 'sg-e2e-trace-')) : null;
    const runState = {
      name: suiteName,
      captureTrace,
      tmpDir,
      entries: [],
      lastTempTrace: null,
      lastTempShot: null,
      finished: false,
      artifactsSaved: false,
    };
    activeSuiteRun = runState;
    try {
      return await fn();
    } catch (err) {
      const outDir = path.join(E2E_ARTIFACTS_DIR, sanitizeSlug(suiteName));
      fs.mkdirSync(outDir, { recursive: true });
      const openEntry = [...runState.entries].reverse().find((e) => !e.closed);
      if (openEntry) {
        if (openEntry.page && !openEntry.page.isClosed()) {
          try {
            await openEntry.page.screenshot({ path: path.join(outDir, 'failure.png'), fullPage: true });
          } catch {}
        }
        if (captureTrace) {
          try {
            await openEntry.ctx.tracing.stop({ path: path.join(outDir, 'trace.zip') });
            openEntry.traceSaved = true;
          } catch {}
        }
      } else {
        if (runState.lastTempTrace && fs.existsSync(runState.lastTempTrace)) {
          try { fs.copyFileSync(runState.lastTempTrace, path.join(outDir, 'trace.zip')); } catch {}
        }
        if (runState.lastTempShot && fs.existsSync(runState.lastTempShot)) {
          try { fs.copyFileSync(runState.lastTempShot, path.join(outDir, 'failure.png')); } catch {}
        }
      }
      try {
        fs.writeFileSync(path.join(outDir, 'error.txt'), `${err?.stack || err}\n`);
      } catch {}
      runState.artifactsSaved = true;
      throw Object.assign(err, { _artifactsDir: outDir, _hasTrace: fs.existsSync(path.join(outDir, 'trace.zip')) });
    } finally {
      runState.finished = true;
      activeSuiteRun = null;
      if (tmpDir) {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
      }
    }
  };

  try {
    return await runOnce(alwaysTrace);
  } catch (origErr) {
    const outDir = origErr._artifactsDir || path.join(E2E_ARTIFACTS_DIR, sanitizeSlug(suiteName));
    // Re-run failing suite once with Playwright tracing + screenshot enabled so trace.zip & failure.png
    // are always captured on failure without slowing down passing runs. Always rethrow origErr.
    if (!origErr._hasTrace && process.env.E2E_NO_TRACE_RETRY !== '1') {
      try {
        await runOnce(true);
      } catch {}
    }
    console.error(`[e2e-artifacts] Saved failure artifacts for "${suiteName}" -> ${outDir}`);
    throw origErr;
  }
}

export async function createGamePage(browser, viewport = { width: 1280, height: 800 }, contextOptions = {}) {
  const { routeOptions, ...pwContextOptions } = contextOptions || {};
  const ctx = await browser.newContext({ viewport, ...pwContextOptions });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  await mountGameRoute(ctx, routeOptions);

  if (activeSuiteRun) {
    const runState = activeSuiteRun;
    const entry = { id: ++contextSeq, ctx, page, closed: false, traceSaved: false };
    runState.entries.push(entry);
    if (runState.captureTrace) {
      await ctx.tracing.start({ screenshots: true, snapshots: true });
    }
    const origClose = ctx.close.bind(ctx);
    ctx.close = async (...args) => {
      if (!entry.closed) {
        entry.closed = true;
        if (runState.captureTrace && !entry.traceSaved && !runState.finished) {
          const prevTrace = runState.lastTempTrace;
          const prevShot = runState.lastTempShot;
          const tmpTrace = path.join(runState.tmpDir, `trace-${entry.id}.zip`);
          const tmpShot = path.join(runState.tmpDir, `shot-${entry.id}.png`);
          if (page && !page.isClosed()) {
            try {
              await page.screenshot({ path: tmpShot, fullPage: true });
              runState.lastTempShot = tmpShot;
              if (prevShot && prevShot !== tmpShot) {
                try { fs.rmSync(prevShot, { force: true }); } catch {}
              }
            } catch {}
          }
          try {
            await ctx.tracing.stop({ path: tmpTrace });
            runState.lastTempTrace = tmpTrace;
            if (prevTrace && prevTrace !== tmpTrace) {
              try { fs.rmSync(prevTrace, { force: true }); } catch {}
            }
          } catch {}
        } else if (runState.captureTrace && !entry.traceSaved) {
          try { await ctx.tracing.stop(); } catch {}
        }
      }
      return origClose(...args);
    };
  }

  return { ctx, page };
}

export async function openModePage(browser, {
  url,
  viewport = { width: 1280, height: 800 },
  mobile = false,
  meta = null,
  dailyHistory = null,
  extraInit = null,
  routeOptions = undefined,
  dismissOverlays = true,
  contextOptions = {},
} = {}) {
  const ctxOpts = {
    ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
    ...contextOptions,
    ...(routeOptions ? { routeOptions } : {}),
  };
  const { ctx, page } = await createGamePage(browser, viewport, ctxOpts);
  const consoleErrors = [];
  const pageErrors = [];
  const failedResources = [];
  const originPrefix = `${(routeOptions?.baseUrl || BASE_URL).replace(/\/+$/, '')}`;
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });
  page.on('response', (res) => {
    if (res.url().startsWith(originPrefix) && res.status() >= 400) {
      failedResources.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.addInitScript(({ seedMeta, seedDaily }) => {
    localStorage.setItem('skill_grill_tour_seen_v1', '1');
    if (!localStorage.getItem('skill-grill-meta-v1')) {
      const baseMeta = {
        ...(seedMeta || {}),
      };
      localStorage.setItem('skill-grill-meta-v1', JSON.stringify(baseMeta));
    }
    if (seedDaily && !localStorage.getItem('skill-grill-daily-history-v1')) {
      localStorage.setItem('skill-grill-daily-history-v1', JSON.stringify(seedDaily));
    }
  }, { seedMeta: meta, seedDaily: dailyHistory });

  if (typeof extraInit === 'function') {
    await page.addInitScript(extraInit);
  }

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__GA_READY__ === true);
  if (dismissOverlays) {
    await page.evaluate(() => {
      const comic = document.getElementById('comic-overlay');
      if (comic && !comic.hidden) document.getElementById('comic-skip')?.click();
    });
  }
  await page.evaluate(() => document.fonts?.ready);
  return { ctx, page, consoleErrors, pageErrors, failedResources };
}

export async function assertLayoutHygiene(page, label, {
  consoleErrors = [],
  pageErrors = [],
  failedResources = [],
  expectedLang = null,
  checkLangPurity = false,
} = {}) {
  const metrics = await page.evaluate(async () => {
    const activeModal = document.querySelector('#end:not([hidden]), #modes-modal:not([hidden]), #codex-modal:not([hidden]), #guide-modal:not([hidden]), #trophies-modal:not([hidden]), #levels-modal:not([hidden])');
    const imgs = [...document.querySelectorAll('img')].filter((img) => {
      const style = window.getComputedStyle(img);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = img.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      if (img.loading === 'lazy') {
        const inViewport = rect.bottom > 0
          && rect.top < window.innerHeight
          && rect.right > 0
          && rect.left < window.innerWidth;
        if (!inViewport) return false;
        if (activeModal && !activeModal.contains(img)) return false;
      }
      return true;
    });
    await Promise.all(imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          img.removeEventListener('load', finish);
          img.removeEventListener('error', finish);
          resolve();
        };
        const timer = setTimeout(finish, 3000);
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
      });
    }));
    const brokenImages = imgs
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || '(no-src)');
    return {
      lang: document.documentElement.lang,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      brokenImages,
      bodyText: document.body.innerText || '',
    };
  });

  if (expectedLang) {
    assert.equal(metrics.lang, expectedLang, `${label}: expected lang=${expectedLang}, got ${metrics.lang}`);
  }
  assert.deepEqual(consoleErrors, [], `${label}: console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(pageErrors, [], `${label}: page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(failedResources, [], `${label}: failed resources: ${failedResources.join('; ')}`);
  assert.deepEqual(metrics.brokenImages, [], `${label}: broken visible images: ${metrics.brokenImages.join(', ')}`);
  assert.equal(metrics.overflowPx, 0, `${label}: horizontal overflow ${metrics.overflowPx}px (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`);
  if (checkLangPurity && expectedLang === 'zh') {
    assert.match(metrics.bodyText, HAN_RE, `${label}: zh UI must render Simplified Chinese`);
  }
  if (checkLangPurity && expectedLang === 'en') {
    assert.equal(CYRILLIC_RE.test(metrics.bodyText), false, `${label}: en UI leaked Cyrillic`);
  }
}

export async function switchLocale(page, targetLang, switcherSelector = '[data-ga-locale-switch]') {
  const host = page.locator(switcherSelector).first();
  if (switcherSelector === '#locale-btn' && !(await host.isVisible())) {
    await page.locator('#pause').click();
    await page.waitForSelector('#menu:not([hidden])');
    await page.locator(`#menu-locale-btn [data-lang-opt="${targetLang}"]`).first().click();
    await page.waitForFunction((l) => document.documentElement.lang === l, targetLang);
    await page.locator('#menu-close').click();
    await page.waitForFunction(() => document.getElementById('menu')?.hidden === true);
    return;
  }
  const btn = page.locator(`${switcherSelector} [data-lang-opt="${targetLang}"]`).first();
  await btn.click();
  await page.waitForFunction((l) => document.documentElement.lang === l, targetLang);
}

export async function toggleEnRu(page, selector = '#locale-btn', { tap = false } = {}) {
  const current = await page.evaluate(() => document.documentElement.lang);
  const target = current === 'en' ? 'ru' : 'en';
  const host = page.locator(selector).first();
  if (selector === '#locale-btn' && !(await host.isVisible())) {
    const activate = (el) => (tap ? el.tap() : el.click());
    await activate(page.locator('#pause'));
    await page.waitForSelector('#menu:not([hidden])');
    await activate(page.locator(`#menu-locale-btn [data-lang-opt="${target}"]`).first());
    await page.waitForFunction((l) => document.documentElement.lang === l, target);
    await activate(page.locator('#menu-close'));
    await page.waitForFunction(() => document.getElementById('menu')?.hidden === true);
    return;
  }
  const seg = `${selector} [data-lang-opt="${target}"]`;
  const loc = (await page.locator(seg).count()) > 0 ? page.locator(seg).first() : host;
  if (tap) await loc.tap();
  else await loc.click();
}
