// Presentation only. Each effect is local to its prop and has a finite lifetime.
const ink = '#231a37';
const clamp = n => Math.max(0, Math.min(1, n));
const palette = ['#61efce', '#ffe276', '#ff7867', '#a7dcff'];
const effects = new Set();

export function stopEffects() {
  for (const cancel of effects) cancel();
}

function drawEffect(host, name, duration, draw) {
  if (!host || document.hidden) return;
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'comic-effect fx-' + name;
  canvas.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(1.5, devicePixelRatio);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  host.appendChild(canvas);
  const start = performance.now();
  let frame;
  function cancel() {
    cancelAnimationFrame(frame);
    canvas.remove();
    effects.delete(cancel);
  }
  function tick(now) {
    const p = clamp((now - start) / duration);
    if (p >= 1 || !canvas.isConnected || document.hidden) return cancel();
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    draw(ctx, p, w, h);
    ctx.restore();
    frame = requestAnimationFrame(tick);
  }
  effects.add(cancel);
  frame = requestAnimationFrame(tick);
}

// The tube is rebuilt synchronously. Retain only normalized contact points,
// never clones of buttons or old text that could be mistaken for live data.
export function sampleStack(tube) {
  const box = tube.getBoundingClientRect();
  if (!box.width || !box.height) return [];
  const layers = [];
  for (const el of tube.querySelectorAll('.stack-block, .flask-mini-seg')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= box.top || r.top >= box.bottom) continue;
    const top = clamp((r.top - box.top) / box.height);
    layers.push({
      top, height: clamp((r.bottom - box.top) / box.height) - top,
      color: el.matches('.is-debt,.is-tornado') ? palette[2] : el.matches('.is-noise,.is-jargon') ? palette[1] : palette[0],
    });
  }
  return layers;
}

function pixel(c, x, y, size, angle, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.strokeStyle = ink;
  c.lineWidth = 1.4;
  c.fillRect(-size / 2, -size / 2, size, size);
  c.strokeRect(-size / 2, -size / 2, size, size);
  c.restore();
}

export function stackEffect(tube, kind, layers) {
  if (!layers.length && kind !== 'vortex') return;
  const duration = { clear: 550, compact: 410, vortex: 940 }[kind];
  drawEffect(tube, kind, duration, (c, p, w, h) => {
    if (kind === 'compact') {
      // The old layers flatten toward the base while the press comes down.
      const height = 1 - .84 * Math.sin(Math.min(1, p / .68) * Math.PI / 2);
      c.globalAlpha = .64 * clamp((1 - p) * 3);
      for (const row of layers) {
        c.fillStyle = row.color;
        c.strokeStyle = ink;
        c.lineWidth = 2;
        const y = h - (1 - row.top) * h * height;
        c.fillRect(3, y, w - 6, row.height * h * height);
        c.strokeRect(3, y, w - 6, row.height * h * height);
      }
      return;
    }
    if (kind === 'clear') {
      const columns = w < 90 ? 4 : 9;
      for (let i = 0; i < Math.min(36, layers.length * columns); i++) {
        const layer = layers[i % layers.length];
        const u = clamp((p - layer.top * .21 - (i % 3) * .035) / .72);
        if (u <= 0 || u >= 1) continue;
        const col = Math.floor(i / layers.length);
        const x = (col + .5) * w / columns + Math.sin(13 * i) * u * 24;
        const y = (layer.top + layer.height * .45) * h - u * (45 + i % 6 * 13) + u * u * 30;
        c.globalAlpha = 1 - u * u;
        pixel(c, x, y, Math.min(w / 8, 12) * (1 - .6 * u), u * (i % 2 ? 5 : -5), layer.color);
      }
      return;
    }
    // Taper the orbit at the base. Fragments move up the funnel as they spin.
    const intensity = Math.sin(Math.PI * p);
    for (let i = 0; i < 22; i++) {
      const u = (i / 22 + p * .94) % 1;
      const r = w * (.08 + .39 * u) * intensity;
      const a = 16 * p + u * 8 + i * 2.4;
      const x = w / 2 + Math.cos(a) * r;
      const y = h * (.93 - .86 * u) + Math.sin(a) * r * .22;
      c.globalAlpha = intensity * (.7 + .28 * Math.sin(a));
      c.beginPath();
      c.ellipse(w / 2, h * (.93 - .86 * u), r, r * .22, 0, a - .92, a);
      c.strokeStyle = i % 2 ? '#fff5cc' : '#ffb445';
      c.lineWidth = 2.6;
      c.stroke();
      pixel(c, x, y, Math.min(11, w / 8) * (.75 + u * .45), a, layers[i % layers.length]?.color || palette[i % 4]);
    }
  });
}

export function connectCascade(container) {
  const origin = container.getBoundingClientRect();
  const points = [...container.querySelectorAll('.cascade-chip-btn')].map(el => {
    const r = el.getBoundingClientRect();
    return { x: r.left - origin.left + r.width / 2, y: r.bottom - origin.top - 2 };
  });
  if (points.length < 2) return;
  const duration = 330 + points.length * 105;
  drawEffect(container, 'chain', duration, (c, p) => {
    const t = (p * duration - 50) / 105;
    c.lineJoin = 'round';
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const u = clamp(t - i + 1);
      if (!u || t - i > 2) continue;
      c.globalAlpha = clamp(2 - (t - i));
      c.beginPath();
      c.moveTo(a.x, a.y);
      for (let j = 1; j <= 12; j++) {
        const q = j / 12 * u;
        c.lineTo(a.x + q * (b.x - a.x), a.y + q * (b.y - a.y) + (j % 2 ? 2 : -2));
      }
      c.lineWidth = 4;
      c.strokeStyle = ink;
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = '#ffed73';
      c.stroke();
    }
  });
}

export function celebrate(panel, big) {
  drawEffect(panel, 'confetti', big ? 1650 : 1080, (c, p, w, h) => {
    // Two staggered starbursts in the margins of the final report.
    if (big) {
      for (const side of [0, 1]) {
        const t = (p - .16 - side * .22) / .58;
        if (t <= 0 || t >= 1) continue;
        const radius = Math.min(w * .15, h * .17, 110) * (1 - (1 - t) ** 3);
        c.globalAlpha = 1 - t * t;
        c.lineWidth = 3;
        c.lineCap = 'round';
        for (let j = 0; j < 16; j++) {
          const angle = Math.PI * j / 8 + side * .21;
          const length = radius * (j % 2 ? .68 : 1);
          const x = w * (side ? .85 : .15), y = h * .18 + t * t * 32;
          const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length;
          c.beginPath();
          c.moveTo(x + dx * t, y + dy * t);
          c.lineTo(x + dx, y + dy);
          c.strokeStyle = palette[(side + j) % palette.length];
          c.stroke();
        }
      }
    }
    for (let i = 0; i < 20; i++) {
      const u = clamp((p - (i % 4) * .04) / .87);
      const direction = i % 2 ? -1 : 1;
      const x = (direction > 0 ? 0 : w) + direction * w * (.12 + .05 * (i % 9)) * u;
      const y = h * .44 - h * (.78 + .115 * (i % 7)) * u + h * 1.85 * u * u;
      c.globalAlpha = clamp((1 - u) * 3);
      pixel(c, x, y, 5 + i % 5, 9 * u * direction + i, palette[i % 4]);
    }
  });
}

// Original inked desk props. The hour count remains a separate, accessible label.
export function deskProp(friday, urgent) {
  const shape = urgent
    ? '<path fill="#ff8f6c" d="M4 21Q1 5 19 5L21 10ZM44 21Q47 5 29 5L27 10Z"/><path d="M13 38L9 44M35 38L39 44"/><circle cx="24" cy="26" r="17" fill="#fff2ca"/><path d="M24 26L15 22"/><path class="clock-hand" d="M24 26V13" stroke="#bf3131"/>'
    : friday
      ? '<path fill="#ffdb8a" d="M3 17L29 7L46 17L43 37L20 45L3 35Z"/><path fill="#fff0ca" d="M3 17L29 7L46 17L20 28Z"/><path d="M20 28V45M5 26L20 35L44 26"/><path fill="#ffb23a" d="M8 12Q20 1 32 8L24 23Z"/><path d="M9 12Q19 4 31 8" stroke="#cf6026"/><circle fill="#c33136" cx="18" cy="13" r="1.6"/><circle fill="#c33136" cx="24" cy="16" r="1.5"/>'
      : '<path class="mug-steam" d="M13 15C4 10 21 8 14 3M25 13C17 7 32 7 26 2" stroke="#fff4d5"/><path fill="#ffd360" d="M32 21Q48 17 45 29Q44 36 32 35ZM5 20L8 39Q17 47 32 39L35 20Z"/><ellipse cx="20" cy="20" rx="15" ry="5" fill="#fff6db"/><ellipse cx="20" cy="21" rx="11" ry="3" fill="#693736" stroke="none"/><path fill="#ef5554" stroke-width="1.5" d="M20 38L14 32Q12 26 20 29Q28 26 26 32Z"/>';
  return '<svg aria-hidden="true" class="desk-prop" viewBox="0 0 48 48" stroke="#241f3a" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round" fill="none">' + shape + '</svg>';
}
