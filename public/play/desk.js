import { deskProp } from './game-feel.js';

// The campaign desk uses the same comic artwork at two different camera scales.
const ink = '#211938',
  cream = '#fff2cd',
  mint = '#5fe1bf',
  gold = '#ffcf54',
  red = '#f45752';
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const flat = 'stroke="none"';
const rect = (x, y, w, h, r, color, attr = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" ${attr}/>`;
const circle = (x, y, r, color, attr = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${attr}/>`;
const text = (x, y, str, size = 21, color = ink) =>
  `<text x="${x}" y="${y}" text-anchor="middle" style="font-size:${size}px;fill:${color}">${str}</text>`;
const photo = (name, x, y, size) =>
  `<image href="assets/characters/${name}.webp" x="${x}" y="${y}" width="${size}" height="${size}"/>`;

function room(dark, w, h, horizon) {
  return `<defs>
    <linearGradient id="week-sky" x2="0" y2="1">
      <stop stop-color="${dark ? '#33255b' : '#74d5ec'}"/><stop offset="1" stop-color="${dark ? '#fb706a' : '#fff4b5'}"/>
    </linearGradient>
    <linearGradient id="week-wood" x2=".2" y2="1">
      <stop stop-color="${dark ? '#78425b' : '#d0714d'}"/><stop offset=".62" stop-color="${dark ? '#ba6350' : '#f7ae59'}"/><stop offset="1" stop-color="${dark ? '#7d414d' : '#e58644'}"/>
    </linearGradient>
    <linearGradient id="week-case" x2=".3" y2=".95">
      <stop stop-color="#fffadd"/><stop offset=".76" stop-color="#ffd88e"/><stop offset="1" stop-color="#e09b6b"/>
    </linearGradient>
    <pattern id="week-dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
      <circle cx="3" cy="3" r="1.4" fill="${ink}" opacity=".31" stroke="none"/>
    </pattern>
    <pattern id="week-grain" width="394" height="101" patternUnits="userSpaceOnUse">
      <path d="M0 6Q160 -2 394 6M4 13q61 -5 93 0M158 57q130 7 240 -4M74 69q21 -8 160 -4M180 33q48 5 58 -1t-58 1Z M0 86q100 -9 193 2t201 -2" stroke="#612d49" stroke-width="2" opacity=".33"/>
    </pattern>
  </defs>
  ${rect(0, 0, w, h, 0, dark ? '#45335c' : '#ffcf76', flat)}
  ${rect(0, 0, w, horizon, 0, 'url(#week-dots)', flat)}
  ${rect(-10, -10, w * 0.49, horizon - 8, 0, 'url(#week-sky)')}
  ${circle(w * (w > 700 ? 0.257 : 0.19), 64, 31, dark ? '#ffefbe' : '#fff8da', flat)}
  ${dark ? repeat(12, (i) => `<path d="M${10 + i * 37} ${11 + ((i * 137) % 62)}v9m-4.5 -4.5h9" stroke="#fffac6" stroke-width="2"/>`) : ''}
  ${repeat(10, (i) => {
    const top = horizon - 36 - ((i * 47) % 78);
    return `<g transform="translate(${w * 0.047 * i} ${top})">
    ${rect(0, 0, w * 0.048, 140, 0, dark ? '#41395c' : '#6590ac', 'stroke-width="2"')}
    ${repeat(8, (j) => rect(5 + (j % 2) * 13, 8 + Math.floor(j / 2) * 20, 7, 10, 1, (i + j) % 3 ? (dark ? '#b8a2df' : '#c1efd9') : gold, flat))}
    </g>`;
  })}
  <path d="M-10 103L184 0H106L0 64ZM73 100L240 0H226L58 100Z" stroke="none" fill="#fff8d3" opacity=".24"/>
  ${rect(w * 0.32, -10, 15, horizon + 8, 1, '#594261')}
  ${rect(-10, horizon - 23, w + 20, 26, 2, '#9e5652')}
  ${rect(-10, horizon - 23, w + 20, 8, 1, '#fbb36a', 'stroke-width="2"')}
  ${rect(-10, horizon, w + 20, h - horizon + 8, 0, 'url(#week-wood)')}
  ${rect(0, horizon, w, h - horizon, 0, 'url(#week-grain)', flat)}
  <path d="M0 ${h - 72}h${w}M0 ${h - 174}h${w}" opacity=".42" stroke-width="2"/>
  `;
}

function monitor(n, fixes, stamp) {
  const bot = n === 10 ? 'bot-smart' : n >= 7 ? 'bot-focus' : 'bot-smart';
  return `<ellipse cx="174" cy="278" rx="203" ry="26" fill="#361935" opacity=".45" stroke="none"/>
    ${rect(46, 227, 255, 56, 13, '#bb775a')}
    ${rect(34, 230, 275, 42, 12, 'url(#week-case)')}
    ${repeat(7, (i) => rect(50 + i * 13, 250, 6, 13, 2, ink, flat))}
    ${rect(181, 251, 99, 7, 3, ink, flat)}
    ${n >= 2 ? repeat(3, (i) => circle(144 + i * 12, 256, 4, mint, 'stroke-width="2"')) : ''}
    ${rect(0, 7, 340, 234, 33, '#ad6155')}
    ${rect(0, 0, 340, 227, 32, 'url(#week-case)')}
    <path d="M9 69V34Q9 11 32 10H291" stroke="#fffef0" stroke-width="6"/>
    ${rect(17, 17, 253, 195, 26, '#824951')}
    ${rect(24, 25, 241, 181, 24, ink)}
    <clipPath id="week-tube">${rect(28, 29, 233, 173, 21, ink)}</clipPath>
    <g clip-path="url(#week-tube)">
      ${rect(28, 29, 233, 173, 0, '#f8b741')}
      ${photo(bot, 24, -2, 240)}
      ${repeat(33, (i) => `<path d="M25 ${33 + i * 5}h244" stroke="#391645" opacity=".14" stroke-width="1.4"/>`)}
      <path d="M27 147L153 25H93L27 90ZM27 178L176 27H163L27 164Z" fill="white" stroke="none" opacity=".19"/>
    </g>
    ${repeat(5, (i) => rect(285, 27 + i * 8, 35, 4, 2, ink, flat))}
    ${circle(302, 92, 15, '#91425a')}${circle(302, 88, 14, red)}
    <path d="M303 88l6 -8" stroke="white"/>
    ${circle(302, 124, 5, mint)}
    ${rect(279, 149, 46, 53, 5, ink)}
    ${text(302, 184, n === 10 ? '10' : '0' + n, 25, mint)}
    ${
      n === 10
        ? `<g transform="translate(205 189) rotate(-7)">
      ${rect(-80, -23, 162, 48, 5, '#1c725e')}${text(0, 10, stamp, 28, cream)}</g>`
        : ''
    }
    ${repeat(
      Math.min(2, fixes),
      (i) =>
        `<g transform="translate(${7 + 45 * i},222) rotate(-12)">${rect(0, 0, 47, 21, 8, '#ff9f78', 'stroke-width="2"')}
      ${rect(15, 2, 17, 17, 4, cream, 'stroke-width="1.5"')}<path d="M23 6v9M18 10h10" stroke-width="3"/></g>`,
    )}`;
}

function keyboard(stage) {
  return `<path d="M21 2H305L331 78V92H-4V79Z" fill="#a35c51"/>
  <path d="M21 2H305L331 78H-4Z" fill="url(#week-case)"/>
  ${repeat(4, (row) =>
    repeat(12, (col) => {
      if (row === 3 && col > 2 && col < 9) return '';
      const x = 28 - row * 5 + col * (22.6 + row * 0.9);
      const arrow = stage >= 7 && ((col >= 9 && row === 3) || (col === 10 && row === 2));
      return (
        rect(
          x,
          10 + row * 16,
          row === 3 && col === 2 ? 169 : 19,
          13,
          3,
          !row && !col ? red : arrow ? mint : row === 3 && col === 2 ? gold : cream,
          'stroke-width="2.4"',
        ) +
        (arrow
          ? `<path transform="translate(${x + 9.5} ${16.5 + row * 16}) rotate(${row === 2 ? 0 : [-90, 180, 90][col - 9]})" d="M-3 2L0 -2L3 2Z" stroke-width="1.6" fill="${ink}"/>`
          : '')
      );
    }),
  )}`;
}

function mug(stage, cold) {
  return `${stage >= 9 ? `<ellipse cx="17" cy="127" rx="53" ry="19" stroke="#572345" stroke-dasharray="134 7 16 11" opacity=".7"/><circle cx="-35" cy="106" r="4" fill="#572345" stroke="none"/>` : ''}<ellipse cx="56" cy="122" rx="70" ry="17" fill="#4e2343" opacity=".52" stroke="none"/>
    <path d="M82 45C151 14 147 124 86 104V88C118 93 119 50 82 67Z" fill="#ffcc55"/>
    <path d="M0 30L9 112C13 134 89 132 93 110L100 30Z" fill="#ffbf43"/>
    <path d="M6 62Q45 86 97 61L93 110Q85 134 31 124Z" fill="#cc5340" stroke="none"/>
    <ellipse cx="50" cy="30" rx="50" ry="18" fill="${cream}"/>
    <ellipse cx="50" cy="34" rx="40" ry="11" fill="#542540" stroke-width="2"/>
    <path d="M17 59l4 43" stroke="${cream}" stroke-width="7"/>
    <path d="M54 75C41 54 19 78 55 99C90 77 69 57 54 75Z" fill="${cream}"/>
    ${cold ? '' : `<path class="week-steam" d="M35 20C20 1 55 -2 39 -22M61 12C46 -10 77 -9 60 -39" stroke="${cream}" opacity=".82" stroke-width="6"/>`}`;
}
function plant(n) {
  // The pot stays put. A new branch opens in each act.
  const sprout = (x, y, a, k) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">
    <path d="M0 0Q-54 -30 -19 -100Q-10 -119 0 -129Q53 -56 0 0Z" fill="#469984"/>
    <path d="M0 -3Q-3 -66 0 -125Q49 -53 0 -3Z" fill="#89d495" stroke="none"/>
    <path d="M1 -7Q-8 -58 0 -98" stroke="#245461" stroke-width="3"/>
    <path d="M-1 -45l14 -26M-3 -68l-13 -18" stroke="#245461" stroke-width="2"/>
    <path d="M6 -112Q19 -87 19 -66" stroke="#cff295" stroke-width="5"/>
    </g>`;
  const scale = n < 3 ? 0.58 : n < 6 ? 0.82 : 1;
  return `<ellipse cx="86" cy="208" rx="91" ry="17" fill="#4a2643" stroke="none" opacity=".48"/>
    <g transform="translate(76 114) scale(${scale})">
      ${sprout(0, 2, -12, 1)}
      ${sprout(6, 1, 39, 0.96)}
      ${sprout(-3, 1, -52, 0.87)}
      ${n > 3 ? sprout(8, 4, 74, 0.73) + sprout(6, 7, 10, 0.78) : ''}
      ${n > 6 ? sprout(-1, 8, -80, 0.65) : ''}
    </g>
    <path d="M18 124H139L123 197Q79 222 33 197Z" fill="#dd6941"/>
    <path d="M25 146Q74 169 134 145L128 169Q82 174 71 209Q52 207 35 196Z" fill="#a24045" stroke="none"/>
    <path d="M10 109Q76 93 145 110L143 136Q84 159 12 136Z" fill="#ff9252"/>
    <path d="M20 116Q89 135 138 115" stroke="#ffc46b" stroke-width="7"/>
    <path d="M119 156L112 185" stroke="#ffb059" stroke-width="6"/>
    ${circle(76, 180, 6, ink)}${circle(99, 180, 6, ink)}
    <path d="M82 189Q87 197 93 189"/>
    ${
      n >= 3
        ? `<g transform="translate(45 119) rotate(-28)">
      ${circle(0, -18, 11, ink)}${circle(0, 0, 20, '#ff444c')}
      <path d="M0 -18V20M-5 -24L-12 -34M5 -24L12 -34" stroke-width="3"/>
      ${circle(-10, -3, 2, ink)}${circle(9, 6, 2, ink)}${circle(10, -6, 2, ink)}
      <path d="M-15 -7l5 -5" stroke="#fff7b1" stroke-width="4"/></g>`
        : ''
    }`;
}

function dock(n) {
  return `<ellipse cx="73" cy="185" rx="87" ry="14" stroke="none" fill="#41203d" opacity=".54"/>
    ${rect(-6, 159, 153, 30, 9, '#564263')}
    ${rect(-6, 155, 153, 24, 9, '#9e93b4')}
    <g transform="translate(13 0) rotate(2 58 84)">
      ${rect(0, 0, 117, 172, 19, '#656180')}
      ${rect(5, 0, 116, 170, 18, ink)}
      ${rect(12, 9, 102, 150, 12, '#85decc', flat)}
      ${rect(43, 9, 40, 9, 4, ink, flat)}
      ${
        n >= 8
          ? `<clipPath id="week-selfie">${rect(15, 27, 96, 100, 4, ink)}</clipPath>
        <g clip-path="url(#week-selfie)">${rect(15, 27, 96, 100, 1, gold, flat)}
        ${photo('lena-happy', -6, 33, 86)}${photo('denis-respect', 53, 33, 86)}</g>
        <path d="M63 149C38 129 62 126 63 136C70 122 85 137 63 149Z" fill="${red}" stroke-width="2"/>`
          : `${rect(23, 34, 78, 38, 6, cream)}${circle(41, 52, 9, gold)}
        <path d="M60 50h28M60 59h17M24 84h72M24 96h46"/>
        ${rect(23, 110, 78, 27, 7, red)}
        ${n >= 5 ? `<path d="M50 122l9 9 16 -17" stroke="#fffbe0" stroke-width="5"/>` : ''}`
      }
      <path d="M14 88L94 10h15l-95 105Z" stroke="none" fill="#fff9dc" opacity=".22"/>
    </g>${rect(16, 162, 111, 14, 4, '#fff2c7')}${circle(66, 169, 3, mint, flat)}`;
}

function wire(debt, narrow, extension = false) {
  const line = debt
    ? 'M0 0C-42 -7 -57 77 16 63C70 52 142 -10 71 -16C26 -21 35 54 92 70C143 85 142 23 106 27C55 34 68 119 167 96'
    : 'M0 0V37Q0 70 32 70H90Q120 70 135 90L145 96H167';
  const lead = narrow ? 'M0 0Q-15 -47 23 -59L112 -82' : 'M0 0Q-10 -74 62 -74L128 -74';
  if (extension)
    return `<g stroke-width="17"><path d="${lead}"/><path d="${lead}" stroke="${debt ? '#f15445' : '#47b9a4'}" stroke-width="9"/>
    <path d="${lead}" transform="translate(0 -2)" stroke="${debt ? '#ffc270' : '#b0ffff'}" stroke-width="2"/></g>`;
  return `<g stroke-width="17"> <path d="${line}" stroke="#461f40" opacity=".5" transform="translate(1 6)"/>
    <path d="${line}"/><path d="${line}" stroke="${debt ? '#f15445' : '#47b9a4'}" stroke-width="9"/>
    <path d="${line}" stroke="${debt ? '#ffc270' : '#b0ffff'}" transform="translate(0 -2)" stroke-width="2"/></g>
    ${rect(154, 84, 29, 24, 4, '#c2bbd2')}
    ${debt ? '' : rect(44, 55, 17, 29, 4, gold) + rect(72, 55, 17, 29, 4, gold)}`;
}

function lamp() {
  return `<path d="M153 18l67 69 -24 94" stroke-width="18"/>
    <path d="M153 18l67 69 -24 94" stroke="#b9dfdb" stroke-width="9"/>
    ${circle(221, 87, 12, gold)}${rect(145, 176, 97, 18, 6, '#64b4ac')}
    <path d="M62 93L122 25Q145 5 168 33Q183 50 161 78L143 130Z" fill="#369e98"/>
    <path d="M73 81L129 29Q141 22 146 26" stroke="#94efd9" stroke-width="8"/>
    <path d="M57 95Q81 76 144 128Q128 149 90 128Q59 112 57 95Z" fill="${gold}"/>
    ${circle(96, 118, 16, cream)}`;
}

// Frame 0 is Monday morning. Each subsequent frame records a completed stage.
// Unfinished attempts and later actions must not leak into earlier scenes.
const starts = [0, 3, 4, 6, 9];

export function deskFrame(S, stage) {
  const log = (S.runLog || []).filter(
    (e) => e && e.stageNum > 0 && e.stageNum <= stage && e.ok && !e.rolledBack,
  );
  const did = (n, action) => log.some((e) => e.stageNum === n && e.action === action);
  const fixes = log.filter((e) => e.action === 'review_fix').length;
  const debt = stage >= 6 && S.trail?.unresolvedDebt > 0;
  const refactored = stage >= 6 && !debt && S.trail?.archRefactors > 0;
  const cold = did(9, 'review_fix');
  return {
    stage,
    debt,
    fixes,
    cold,
    stories: [
      'Start',
      did(1, 'grill') ? 'Glossary' : 'Plant',
      did(2, 'triage') ? 'Triage' : 'Lights',
      did(3, 'diagnose') ? 'Bug' : 'Ladybird',
      did(4, 'prototype') ? 'Prototype' : 'Dock',
      did(5, 'grill-me') ? 'Answers' : 'Phone',
      debt ? 'Knot' : refactored ? 'Ties' : 'Cable',
      did(7, 'wayfinder') ? 'Route' : 'Keys',
      did(8, 'wizard') ? 'Demo' : 'Team',
      cold ? 'Cold' : 'Late',
      'Finish',
      'Coffee',
      'Lamp',
    ],
  };
}

// A small souvenir replaces the mug inside the existing desktop clock.
// The alert clock still takes precedence when the deadline is close.
export function deskMiniature(S, friday, urgent) {
  const n = S.stagesCleared;
  // The alarm and pizza are HUD-only. Show the latest story for those.
  if (friday || urgent) return { svg: deskProp(friday, urgent) };
  if (!n) return { svg: deskProp(false, false), item: 11 };
  const [box, art, item] =
    n < 4
      ? ['-12 -20 189 254', plant(n), n >= 3 ? 3 : 1]
      : n === 6
        ? ['-48 -33 243 165', wire(S.trail?.unresolvedDebt > 0, false), 6]
        : n === 7
          ? ['-14 -20 360 132', keyboard(n), 7]
          : ['-15 -6 171 213', dock(Math.min(n, 7)), n];
  const svg = `<svg class="desk-prop" aria-hidden="true" viewBox="${box}" fill="none" stroke="${ink}"
     stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
  return { svg, item };
}

function drawDesk(scene, frame, narrow, stamp) {
  const { stage, fixes, cold, debt } = frame;
  const w = narrow ? 600 : 1000,
    h = narrow ? 555 : 460,
    horizon = narrow ? 230 : 206;
  const night = [2, 5, 8, 9, 10].includes(stage);
  scene.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const pieces = [room(night, w, h, horizon)];
  function place(id, art, wide, small) {
    const [x, y, z, a = 0] = narrow ? small : wide;
    const props = id === null ? '' : `role="button" tabindex="0" data-item="${id}"`;
    pieces.push(`<g transform="translate(${x} ${y}) scale(${z}) rotate(${a})" ${props}>
      <g class="week-art"><g class="${id === stage ? 'week-arrival' : ''}">${art}</g></g></g>`);
  }
  place(12, lamp(), [713, 17, 1.08], [380, 9, 0.85]);
  if (night)
    pieces.push(
      `<path d="${narrow ? 'M438 96L589 378H241L505 124Z' : 'M779 119L921 365H525L856 155Z'}" fill="#ffce65" opacity=".24" stroke="none"/>`,
    );
  if (stage >= 6) {
    const cablePos = [
      [215, 284, 0.94],
      [44, 376, 0.82],
    ];
    place(null, wire(debt, narrow, true), ...cablePos);
    place(6, wire(debt, narrow), ...cablePos);
  }
  place(
    stage === 10 ? 10 : stage >= 2 ? 2 : 0,
    monitor(stage, fixes, stamp),
    [323, 34, 1.05],
    [116, 102, 1.01],
  );
  if (stage >= 1) place(stage >= 3 ? 3 : 1, plant(stage), [43, 35, 0.93], [13, 141, 0.68]);
  if (stage >= 4)
    place(stage >= 8 ? 8 : stage >= 5 ? 5 : 4, dock(stage), [694, 154, 0.74, -5], [471, 192, 0.75, -4]);
  place(stage >= 7 ? 7 : null, keyboard(stage), [332, 345, 1], [164, 421, 0.99]);
  place(stage >= 9 ? 9 : 11, mug(stage, cold), [828, 261, 1.05, 3], [480, 352, 0.77, 2]);
  scene.innerHTML = pieces.join('');

  // Solid hit areas exclude the shadows over the cable and steam over the phone.
  for (const item of scene.querySelectorAll('[data-item]')) {
    const id = Number(item.dataset.item);
    const { x, y, width, height } = item.firstElementChild.getBBox();
    const top = id === 11 || id === 9 ? 12 : y;
    const target = (...box) => rect(...box, 'transparent', 'stroke="none" pointer-events="all"');
    item.insertAdjacentHTML(
      'beforeend',
      [0, 2, 10].includes(id)
        ? target(0, 0, 340, 238, 18) + target(34, 238, 275, 44, 8)
        : target(x, top, width, height + y - top, 3),
    );
  }
}

// Native modal nesting keeps the underlying pause, handoff or report intact.
export function createDesk(dialog, t, escapeHtml, playClick, onSwitchLocale) {
  const find = (selector) => dialog.querySelector(selector);
  const scene = find('svg'),
    back = find('#desk-back'),
    next = find('#desk-next'),
    replay = find('#desk-play'),
    localeBtn = find('#desk-locale-btn');
  const portrait = window.matchMedia('(orientation: portrait) and (max-width: 1024px)');
  const tabs = starts.map((start, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.onclick = () => jump(i === 4 && limit === 10 ? 10 : start);
    find('nav').appendChild(button);
    return button;
  });
  let frames, stage, limit, selected, timer, opener, summary;
  function inspect(id) {
    selected = id;
    const frame = frames[stage];
    const story = frame.stories[id];
    const title=key=>key===10 && summary.stopped?t('demoStopped'):t('desk'+frame.stories[key]+'Title');
    find('#desk-object').textContent = title(id);
    let message = t('desk' + story, summary);
    if ([0, 2, 10].includes(id) && frame.fixes) message += ' ' + t('deskFixes', { n: frame.fixes });
    find('#desk-memory').textContent = message;
    for (const item of scene.querySelectorAll('[data-item]')) {
      const key = Number(item.dataset.item);
      item.setAttribute('aria-label', title(key));
      item.setAttribute('aria-pressed', String(key === id));
    }
  }
  function paint() {
    drawDesk(scene, frames[stage], portrait.matches, escapeHtml(t(summary.stopped?'demoStampHold':'deskStamp')));
    inspect(selected);
    find('#desk-position').textContent = t('deskProgress', { n: stage });
    back.disabled = stage === 0;
    next.disabled = stage === limit;
    replay.disabled = limit === 0;
    tabs.forEach((button, i) => {
      button.textContent = t('deskDay' + i);
      button.setAttribute('aria-label', t('runDay_' + (i + 1)));
      button.disabled = starts[i] > limit;
      button.setAttribute('aria-current', String(stage >= starts[i] && stage < (starts[i + 1] ?? 11)));
    });
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    replay.textContent = t('deskReplay');
  }
  function jump(n) {
    stop();
    playClick();
    stage = selected = Math.min(limit, Math.max(0, n));
    paint();
  }
  back.onclick = () => jump(stage - 1);
  next.onclick = () => jump(stage + 1);
  replay.onclick = () => {
    if (timer) return stop();
    jump(0);
    replay.textContent = t('deskPause');
    timer = setInterval(() => {
      stage++;
      selected = stage;
      paint();
      if (stage === limit) stop();
    }, 3500);
  };
  function select(event) {
    const item = event.target.closest('[data-item]');
    if (!item) return;
    event.preventDefault();
    stop();
    playClick();
    inspect(Number(item.dataset.item));
  }
  scene.onclick = select;
  dialog.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      jump(stage + (e.key === 'ArrowLeft' ? -1 : 1));
    } else if (e.key === 'Enter' || e.key === ' ') select(e);
  });
  if (localeBtn && typeof onSwitchLocale === 'function') {
    localeBtn.onclick = (e) => {
      playClick();
      const opt = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-lang-opt]') : null;
      const chosen = opt ? opt.getAttribute('data-lang-opt') : undefined;
      onSwitchLocale(chosen);
    };
  }
  dialog._refreshLocale = (hoursLabel) => {
    if (!dialog.open || !frames || !summary) return;
    if (hoursLabel !== undefined) summary.hours = hoursLabel;
    paint();
    replay.textContent = t(timer ? 'deskPause' : 'deskReplay');
  };
  find('#desk-close').onclick = () => {
    playClick();
    dialog.close();
  };
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    stop();
    scene.replaceChildren();
    frames = null;
    opener?.focus({ preventScroll: true });
    opener = null;
  });
  portrait.addEventListener('change', () => {
    if (dialog.open) paint();
  });
  document.addEventListener('visibilitychange', () => {
    if (dialog.open && document.hidden) stop();
  });
  return (S, hours, button, item) => {
    if (dialog.open) return;
    opener = button;
    stage = limit = Math.max(0, Math.min(10, S.stagesCleared || 0));
    selected = item ?? stage;
    summary = { turns: S.turn, hours, stopped:S.mission?.release?.decision?.outcome==='stopped' };
    frames = Array.from({ length: limit + 1 }, (_, n) => deskFrame(S, n));
    playClick();
    stop();
    dialog.showModal();
    paint();
  };
}
