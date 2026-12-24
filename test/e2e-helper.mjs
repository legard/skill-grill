import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
export const GAME_DIR = path.resolve(__dirname, '..', 'public', 'play');
export const BASE_URL = 'http://skill-grill.local';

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

export async function mountGameRoute(ctx, { baseUrl = BASE_URL, gameDir = GAME_DIR, onRequest = null } = {}) {
  const originPrefix = `${baseUrl.replace(/\/+$/, '')}/**`;
  await ctx.route(originPrefix, async (route) => {
    const u = new URL(route.request().url());
    const rel = u.pathname === '/' ? '/index.html' : u.pathname;
    if (typeof onRequest === 'function') {
      const handled = await onRequest(route, { url: u, rel });
      if (handled) return;
    }
    let fp = path.join(gameDir, decodeURIComponent(rel));
    if (fp.startsWith(gameDir) && fs.existsSync(fp) && fs.statSync(fp).isDirectory()) {
      fp = path.join(fp, 'index.html');
    }
    if (fp.startsWith(gameDir) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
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

export async function createGamePage(browser, viewport = { width: 1280, height: 800 }, contextOptions = {}) {
  const { routeOptions, ...pwContextOptions } = contextOptions || {};
  const ctx = await browser.newContext({ viewport, ...pwContextOptions });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  await mountGameRoute(ctx, routeOptions);
  return { ctx, page };
}

export async function toggleEnRu(page, selector = '#locale-btn', { tap = false } = {}) {
  const current = await page.evaluate(() => document.documentElement.lang);
  const target = current === 'en' ? 'ru' : 'en';
  const seg = `${selector} [data-lang-opt="${target}"]`;
  const loc = (await page.locator(seg).count()) > 0 ? page.locator(seg).first() : page.locator(selector).first();
  if (tap) await loc.tap();
  else await loc.click();
}
