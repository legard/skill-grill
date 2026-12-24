#!/usr/bin/env node
// Records a ~17s 1280x720 gameplay walkthrough via Playwright and encodes:
// - docs/media/gameplay.gif (optimized 840px GIF for README)
// - optional MP4 path via --mp4=<path> (1280x720 H.264 ready for X / Bluesky)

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

async function smoothClick(page, selector, pauseBefore = 450, pauseAfter = 900) {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: 'visible', timeout: 5000 });
  const box = await loc.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
  }
  await page.waitForTimeout(pauseBefore);
  await loc.click();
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
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: tmpDir, size: { width: 1280, height: 720 } },
    });
    // Skip intro comic so clicking "Ship Week" jumps directly to the live table
    await ctx.addInitScript(() => {
      localStorage.setItem('skill-grill-seen-strips-v1', JSON.stringify(['strip_act1_open']));
      localStorage.setItem('skill_grill_tour_seen_v1', '1');
    });
    const page = await ctx.newPage();

    // 1. Title Page (~2.2s)
    await page.goto(`${base}/?lang=en`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1400);
    await smoothClick(page, '#link-campaign', 500, 600);

    // 2. Live Stage 1 Table — play signature mattpocock/skills flow
    await page.waitForFunction(() => window.__GA_READY__ === true, { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Inspect available cards in hand and play a crisp sequence
    const handActions = await page.evaluate(() =>
      [...document.querySelectorAll('#hand-cards .playing-card:not(:disabled)')]
        .map((el) => el.getAttribute('data-ga-action'))
        .filter(Boolean)
    );
    console.log('Stage 1 visible hand:', handActions.join(', '));

    // Play /setup-matt-pocock-skills if present, else /grill-with-docs
    if (handActions.includes('setup')) {
      await smoothClick(page, '#hand-cards .playing-card[data-ga-action="setup"]', 500, 1100);
    }

    // Play /grill-with-docs -> answer interview option if modal opens
    if (await page.locator('#hand-cards .playing-card[data-ga-action="grill"]:not(:disabled)').count()) {
      await smoothClick(page, '#hand-cards .playing-card[data-ga-action="grill"]', 500, 900);
      const interviewBtn = page.locator('[data-interview]:visible').first();
      if (await interviewBtn.count()) {
        await smoothClick(page, '[data-interview]:visible', 550, 900);
      }
      const wsSubmit = page.locator('#workshop-submit:visible').first();
      if (await wsSubmit.count()) {
        await smoothClick(page, '#workshop-submit:visible', 400, 900);
      }
    }

    // Play /to-spec if available
    if (await page.locator('#hand-cards .playing-card[data-ga-action="to-spec"]:not(:disabled)').count()) {
      await smoothClick(page, '#hand-cards .playing-card[data-ga-action="to-spec"]', 500, 900);
      const wsChoice = page.locator('#workshop button[data-ws-pick]:visible, #workshop .ws-opt:visible').first();
      if (await wsChoice.count()) {
        await smoothClick(page, '#workshop button[data-ws-pick]:visible, #workshop .ws-opt:visible', 450, 700);
      }
      const wsSubmit = page.locator('#workshop-submit:visible').first();
      if (await wsSubmit.count()) {
        await smoothClick(page, '#workshop-submit:visible', 400, 900);
      }
    }

    // Trigger /clear to demonstrate Context Stack reset while Repo Files persist
    const clearSel = '[data-ga-action="clear"]:visible';
    if (await page.locator(clearSel).count()) {
      await smoothClick(page, clearSel, 550, 1200);
    }

    // 3. Open 25-card Skill Codex
    await smoothClick(page, '#codex-btn', 450, 1600);
    const codexClose = page.locator('#codex-done-btn:visible, #codex-modal .modal-close:visible').first();
    if (await codexClose.count()) {
      await smoothClick(page, '#codex-done-btn:visible, #codex-modal .modal-close:visible', 300, 600);
    }

    // 4. Live EN -> ZH -> EN language switch mid-game
    await smoothClick(page, '#locale-btn [data-lang-opt="zh"]', 400, 1500);
    await smoothClick(page, '#locale-btn [data-lang-opt="en"]', 350, 900);

    const video = page.video();
    await ctx.close();
    videoPath = await video.path();
  } finally {
    await browser.close();
  }

  // Trim first 0.25s blank navigation frame and encode GIF + optional MP4
  fs.mkdirSync(path.dirname(OUT_GIF), { recursive: true });
  const palettePath = path.join(tmpDir, 'palette.png');

  execFileSync('ffmpeg', [
    '-y', '-ss', '0.25', '-i', videoPath,
    '-vf', 'fps=7,scale=720:-1:flags=lanczos,palettegen=max_colors=96:stats_mode=diff',
    palettePath,
  ], { stdio: 'pipe' });

  execFileSync('ffmpeg', [
    '-y', '-ss', '0.25', '-i', videoPath, '-i', palettePath,
    '-lavfi', 'fps=7,scale=720:-1:flags=lanczos [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=2:diff_mode=rectangle',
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
