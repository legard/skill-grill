#!/usr/bin/env node
// Records a concise ~16s 1280x800 gameplay walkthrough showcasing all 3 modes
// (Ship Week, Open Run, Daily Grill) + live EN/ZH switching via Playwright and encodes:
// - docs/media/gameplay.gif (optimized 640px GIF for README, <= ~1.2 MB)
// - optional MP4 path via --mp4=<path> (1280x800 H.264 ready for X / Bluesky)

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const OUT_GIF = path.join(ROOT, 'docs', 'media', 'gameplay.gif');

const mp4Arg = process.argv.find((a) => a.startsWith('--mp4='));
const OUT_MP4 = mp4Arg ? path.resolve(mp4Arg.slice('--mp4='.length)) : null;

const MIME = {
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

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      let fp = path.join(PUBLIC_DIR, rel);
      if (fp.startsWith(PUBLIC_DIR) && fs.existsSync(fp) && fs.statSync(fp).isDirectory()) {
        fp = path.join(fp, 'index.html');
      }
      if (fp.startsWith(PUBLIC_DIR) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const ext = path.extname(fp).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function smoothClick(page, selector, pauseBefore = 280, pauseAfter = 620, parkMouse = false) {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: 'visible', timeout: 5000 });
  const box = await loc.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  }
  await page.waitForTimeout(pauseBefore);
  await loc.click();
  if (parkMouse) {
    await page.mouse.move(16, 16, { steps: 3 });
  }
  await page.waitForTimeout(pauseAfter);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-grill-demo-'));
const { server, port } = await startServer();
const base = `http://127.0.0.1:${port}`;
let videoPath;

try {
  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      recordVideo: { dir: tmpDir, size: { width: 1280, height: 800 } },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('skill-grill-seen-strips-v1', JSON.stringify(['strip_act1_open']));
      localStorage.setItem('skill_grill_tour_seen_v1', '1');
      localStorage.setItem('skill-grill-meta-v1', JSON.stringify({
        seenSideModeBridge: ['run', 'daily', 'boss'],
        trophies: [],
      }));
    });
    const page = await ctx.newPage();

    // 1. Title Page -> Ship Week
    await page.goto(`${base}/?lang=en`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await smoothClick(page, '#link-campaign', 300, 450);

    // 2. Ship Week Stage 1 — signature mattpocock/skills flow (/setup -> /grill -> /to-spec -> /clear)
    await page.waitForFunction(() => window.__GA_READY__ === true, { timeout: 10000 });
    await page.waitForTimeout(650);

    if (await page.locator('#hand-cards .playing-card[data-ga-action="setup"]:not(:disabled)').count()) {
      await smoothClick(page, '#hand-cards .playing-card[data-ga-action="setup"]', 320, 720, true);
    }
    if (await page.locator('#hand-cards .playing-card[data-ga-action="grill"]:not(:disabled)').count()) {
      await smoothClick(page, '#hand-cards .playing-card[data-ga-action="grill"]', 300, 520);
      const interviewBtn = page.locator('[data-interview]:visible').first();
      if (await interviewBtn.count()) {
        await smoothClick(page, '[data-interview]:visible', 320, 580, true);
      }
      const wsSubmit = page.locator('#workshop-submit:visible').first();
      if (await wsSubmit.count()) {
        await smoothClick(page, '#workshop-submit:visible', 260, 580, true);
      }
    }
    if (await page.locator('#hand-cards .playing-card[data-ga-action="to-spec"]:not(:disabled)').count()) {
      await smoothClick(page, '#hand-cards .playing-card[data-ga-action="to-spec"]', 300, 520);
      const wsChoice = page.locator('#workshop button[data-ws-pick]:visible, #workshop .ws-opt:visible').first();
      if (await wsChoice.count()) {
        await smoothClick(page, '#workshop button[data-ws-pick]:visible, #workshop .ws-opt:visible', 260, 400);
      }
      const wsSubmit = page.locator('#workshop-submit:visible').first();
      if (await wsSubmit.count()) {
        await smoothClick(page, '#workshop-submit:visible', 260, 580, true);
      }
    }
    const clearSel = '[data-ga-action="clear"]:visible';
    if (await page.locator(clearSel).count()) {
      await smoothClick(page, clearSel, 340, 820, true);
    }

    // 3. Open Run (5-day branching roguelite map)
    await page.goto(`${base}/play/?mode=run&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true, { timeout: 10000 });
    await page.waitForSelector('#run-map-panel:not([hidden])');
    await page.waitForTimeout(1050);
    await smoothClick(page, '[data-ga-action="choose_node_0"]', 300, 850, true);

    // 4. Daily Grill (deterministic daily modifier challenge) + live EN -> ZH switch
    await page.goto(`${base}/play/?mode=daily&date=2026-06-15&lang=en&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true, { timeout: 10000 });
    await page.waitForSelector('#daily-mod-banner:not([hidden])');
    await page.waitForTimeout(950);
    await smoothClick(page, '#locale-btn [data-lang-opt="zh"]', 260, 1050, true);
    await smoothClick(page, '#locale-btn [data-lang-opt="en"]', 260, 650, true);

    const video = page.video();
    await ctx.close();
    videoPath = await video.path();
  } finally {
    await browser.close();
  }

  fs.mkdirSync(path.dirname(OUT_GIF), { recursive: true });
  const palettePath = path.join(tmpDir, 'palette.png');

  execFileSync('ffmpeg', [
    '-y', '-ss', '0.25', '-i', videoPath,
    '-vf', 'fps=3,scale=540:-1:flags=lanczos,palettegen=max_colors=48:stats_mode=diff',
    palettePath,
  ], { stdio: 'pipe' });

  execFileSync('ffmpeg', [
    '-y', '-ss', '0.25', '-i', videoPath, '-i', palettePath,
    '-lavfi', 'fps=3,scale=540:-1:flags=lanczos [x]; [x][1:v] paletteuse=dither=none:diff_mode=rectangle',
    '-loop', '0',
    OUT_GIF,
  ], { stdio: 'pipe' });

  const gifSize = (fs.statSync(OUT_GIF).size / (1024 * 1024)).toFixed(2);
  console.log(`Encoded GIF -> ${path.relative(ROOT, OUT_GIF)} (${gifSize} MB)`);

  if (OUT_MP4) {
    fs.mkdirSync(path.dirname(OUT_MP4), { recursive: true });
    execFileSync('ffmpeg', [
      '-y', '-ss', '0.25', '-i', videoPath,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium',
      '-r', '30', '-movflags', '+faststart',
      OUT_MP4,
    ], { stdio: 'pipe' });
    const mp4Size = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
    console.log(`Encoded MP4 -> ${OUT_MP4} (${mp4Size} MB)`);
  }
} finally {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
