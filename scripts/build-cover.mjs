#!/usr/bin/env node
// Renders the 1280x640 (2:1) Social Preview / README cover art from real game assets
// using Playwright Chromium, guaranteeing razor-sharp typography and zero clipped card labels.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PLAY_DIR = path.join(ROOT, 'public', 'play');
const OUT_PUBLIC = path.join(ROOT, 'public', 'social-preview.png');

function toDataUri(filePath, mime) {
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

const fontsCss = fs.readFileSync(path.join(PLAY_DIR, 'style-pack', 'tokens.css'), 'utf8')
  .replace(/url\((['"]?)\.\.\/assets\/([^)'"]+)\1\)/g, (_m, _q, rel) => {
    const abs = path.join(PLAY_DIR, 'assets', rel);
    return `url("${toDataUri(abs, 'font/woff2')}")`;
  });

const botImg = toDataUri(path.join(PLAY_DIR, 'assets', 'characters', 'bot-strained.webp'), 'image/webp');
const cardGrill = toDataUri(path.join(PLAY_DIR, 'assets', 'cards', 'grill-me.webp'), 'image/webp');
const cardSpec = toDataUri(path.join(PLAY_DIR, 'assets', 'cards', 'to-spec.webp'), 'image/webp');
const cardImpl = toDataUri(path.join(PLAY_DIR, 'assets', 'cards', 'implement.webp'), 'image/webp');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
${fontsCss}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 1280px;
  height: 640px;
  overflow: hidden;
  background: #1b132b;
  font-family: "Onest", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.canvas {
  position: relative;
  width: 1280px;
  height: 640px;
  background: #362144;
  border: 10px solid #ffe174;
  box-shadow: inset 0 0 0 4px #1d142d;
  overflow: hidden;
}
/* Halftone left panel */
.left-bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(rgba(255, 225, 116, 0.11) 1.5px, transparent 1.6px) 0 0 / 12px 12px,
    linear-gradient(155deg, #3c244d 0%, #281636 100%);
}
/* Diagonal right panel filled seamlessly by bot-strained art */
.right-panel {
  position: absolute;
  top: -20px;
  right: -60px;
  bottom: -20px;
  width: 685px;
  transform: skewX(-7deg);
  transform-origin: top right;
  background: #e9a336;
  border-left: 10px solid #ffe174;
  box-shadow: -8px 0 0 #b82e52, -13px 0 0 #1b132b;
  overflow: hidden;
}
.right-art {
  position: absolute;
  top: 0;
  left: -38px;
  width: 720px;
  height: 680px;
  transform: skewX(7deg);
  transform-origin: center;
}
.right-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 18%;
  display: block;
}
/* Subtle bottom vignette on right panel so cards pop */
.right-panel::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(40, 22, 54, 0.32) 0%, transparent 38%);
  pointer-events: none;
}
/* Left editorial column */
.copy {
  position: relative;
  z-index: 5;
  width: 590px;
  height: 100%;
  padding: 50px 28px 44px 54px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  align-self: flex-start;
  background: #b82e52;
  color: #fffaf0;
  font-family: "Oswald", sans-serif;
  font-weight: 700;
  font-size: 25px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 10px 22px;
  border: 3.5px solid #1b132b;
  box-shadow: 5px 5px 0 #1b132b;
  transform: rotate(-1.5deg);
}
.eyebrow .dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ffe174;
  border: 2px solid #1b132b;
  flex: none;
}
.title-block {
  margin-top: 4px;
}
h1 {
  font-family: "Oswald", sans-serif;
  font-weight: 700;
  font-size: 138px;
  line-height: 0.89;
  letter-spacing: 0.015em;
  text-transform: uppercase;
  text-shadow: 7px 7px 0 #1b132b;
  -webkit-text-stroke: 3px #1b132b;
  paint-order: stroke fill;
}
h1 .top {
  display: block;
  color: #fff6dc;
}
h1 .bottom {
  display: block;
  color: #ffd859;
}
.bottom-copy {
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.tagline {
  font-size: 31px;
  font-weight: 800;
  line-height: 1.2;
  color: #fffaf0;
  text-shadow: 3px 3px 0 #1b132b;
}
.meta-pills {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
}
.pill {
  font-family: "JetBrains Mono", monospace;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: #ffe174;
  background: rgba(27, 19, 43, 0.84);
  border: 2px solid rgba(255, 225, 116, 0.58);
  border-radius: 6px;
  padding: 6px 10px;
  white-space: nowrap;
}
/* 3 cleanly separated cards with zero label overlap */
.cards-row {
  position: absolute;
  bottom: 24px;
  right: 34px;
  display: flex;
  align-items: flex-end;
  gap: 16px;
  z-index: 7;
}
.skill-card {
  width: 176px;
  background: #fffaf0;
  border: 4px solid #1b132b;
  border-radius: 14px;
  padding: 9px 9px 11px;
  box-shadow: 6px 7px 0 #1b132b;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.skill-card.c1 { transform: rotate(-4deg) translateY(4px); }
.skill-card.c2 { transform: rotate(0.5deg) translateY(-10px); }
.skill-card.c3 { transform: rotate(4.2deg) translateY(4px); }
.skill-card .art-frame {
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  overflow: hidden;
  border: 2.5px solid #1b132b;
  background: #2b1c3d;
}
.skill-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.skill-card .cmd {
  font-family: "Oswald", "JetBrains Mono", sans-serif;
  font-weight: 700;
  font-size: 24px;
  line-height: 1;
  text-align: center;
  color: #241f3a;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
</style>
</head>
<body>
  <div class="canvas">
    <div class="left-bg"></div>
    <div class="right-panel">
      <div class="right-art">
        <img src="${botImg}" alt="">
      </div>
    </div>

    <div class="copy">
      <div class="eyebrow"><span class="dot"></span>PRACTICE MATTPOCOCK/SKILLS</div>

      <div class="title-block">
        <h1>
          <span class="top">SKILL</span>
          <span class="bottom">GRILL</span>
        </h1>
      </div>

      <div class="bottom-copy">
        <p class="tagline">Your AI forgets.<br>You ship on Friday.</p>
        <div class="meta-pills">
          <span class="pill">20 AGENT SKILLS</span>
          <span class="pill">BROWSER GAME</span>
          <span class="pill">EN / 中文 / RU</span>
        </div>
      </div>
    </div>

    <div class="cards-row">
      <div class="skill-card c1">
        <div class="art-frame"><img src="${cardGrill}" alt=""></div>
        <div class="cmd">/grill-me</div>
      </div>
      <div class="skill-card c2">
        <div class="art-frame"><img src="${cardSpec}" alt=""></div>
        <div class="cmd">/to-spec</div>
      </div>
      <div class="skill-card c3">
        <div class="art-frame"><img src="${cardImpl}" alt=""></div>
        <div class="cmd">/implement</div>
      </div>
    </div>
  </div>
</body>
</html>`;

const browser = await chromium.launch({ headless: true });
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-grill-cover-'));
try {
  const rawPng = path.join(tmpDir, 'cover-raw.png');
  const palettePng = path.join(tmpDir, 'palette.png');
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(100);
  await page.screenshot({ path: rawPng, type: 'png' });

  // Quantize to an optimal 256-color palette PNG (<= 300 KB) while preserving exact 1280x640 OG dimensions.
  execFileSync('ffmpeg', [
    '-y', '-i', rawPng,
    '-vf', 'palettegen=max_colors=256:stats_mode=single',
    palettePng,
  ], { stdio: 'pipe' });
  execFileSync('ffmpeg', [
    '-y', '-i', rawPng, '-i', palettePng,
    '-lavfi', 'paletteuse=dither=sierra2_4a',
    '-compression_level', '9',
    OUT_PUBLIC,
  ], { stdio: 'pipe' });

  const kb = (fs.statSync(OUT_PUBLIC).size / 1024).toFixed(1);
  console.log(`Rendered optimized 1280x640 cover -> ${path.relative(ROOT, OUT_PUBLIC)} (${kb} KB)`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  await browser.close();
}
