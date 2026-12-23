// The game overlays the original image. The design study draws both on one canvas.
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

export function createPortraitPainter(c) {
  let scene, look, signal, focused;
  function line(points, color, width) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function oval(x, y, w, h, color) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function arc(x, y, w, bend, color, width) {
    c.beginPath();
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x, y + bend, x + w, y);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    oval(x, y, r, r, g);
  }
  function draw(ms, still, { beat, gazeY = 0, tired, tracking }) {
    const t = ms / 1000,
      amber = '#ffe77b';
    const contact = [0.49, 0.34, 0.28, 0.18][scene],
      done = focused ? 0 : smooth((t - contact) / 0.18);
    const happy = scene < 2,
      rush = scene === 3,
      risk = scene === 2;
    const reset = scene === 1,
      bright = rush ? '#ff9172' : amber;
    const sleeping = beat === 'sleep';
    const blink = sleeping ? smooth(t * 3) : still ? 0 : Math.max(0, 1 - Math.abs((t % 3.7) - (beat === 'blink' ? .23 : 1.07)) / (tired ? .17 : .087));
    const flash = still || focused ? 0 : Math.sin(Math.PI * clamp((t - contact + 0.09) / 0.34));
    const breathing = still ? 0 : Math.sin(t * 3);
    const gaze = tracking ? 15 * look : still ? 0 : scene === 0 && t < 0.48 ? Math.sin(t * 22) * 8 : look * 8;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Paint the display inside the original bezel. The shell and background stay still.
    const screen = new Path2D(
      'M198 207 Q201 193 220 192 Q294 184 353 197 Q370 200 375 220 Q389 285 376 347 Q373 368 354 370 Q280 382 223 374 Q201 372 195 352 Q181 278 198 207Z',
    );
    c.clip(screen);
    c.fillStyle = rush ? '#36192d' : '#201f3e';
    c.fillRect(175, 176, 220, 210);
    for (let y = 182; y < 380; y += 5)
      line(
        [
          [174, y],
          [395, y],
        ],
        '#06052226',
        1,
      );
    if (!still && (reset || !happy) && t < 0.64) {
      const y = 185 + t * 320;
      c.fillStyle = signal + '44';
      c.fillRect(186, y - 15, 200, 16);
      line(
        [
          [182, y],
          [390, y],
        ],
        signal,
        3,
      );
    }

    const eyeY = 277 + gazeY * 13 + breathing * 1.7 + (scene === 0 ? 6 * (1 - done) : 0);
    for (const side of [-1, 1]) {
      const x = 289 + side * 45 + gaze;
      glow(x, eyeY, 40, bright + '52');
      if (rush) {
        let points = [];
        for (let i = 0; i < 100; i++) {
          const u = i / 100,
            ang = u * 14 + (still ? 0 : Math.min(t, 1.35) * 11) * side;
          points.push([x + u * 29 * Math.cos(ang), eyeY + u * 32 * Math.sin(ang)]);
        }
        line(points, bright, 7);
        continue;
      }
      c.save();
      c.translate(x, eyeY);
      const close = reset ? Math.sin(Math.PI * clamp((t - 0.04) / 0.68)) : 0;
      const smile = !focused && scene === 0 ? Math.sin(Math.PI * clamp((t - 0.43) / 0.55)) : 0;
      const h = (risk ? 28 : tired ? 14 : 18 + done * 13) * (1 - 0.94 * Math.max(blink, close, smile));
      if (h < 7) arc(0, 1, 20, reset || sleeping ? 9 : -14, amber, 6);
      else {
        oval(0, 0, 18, h, amber);
        oval(-5, -h * 0.4, 5, Math.min(9, h * 0.27), '#fff6ce');
      }
      c.restore();
      c.save();
      c.translate(x, 228 - 5 * done + breathing);
      c.rotate(side * (risk ? 0.53 : -0.48 * (1 - done)));
      arc(0, 0, 19, risk ? 9 : -5 - 9 * done, amber, 6);
      c.restore();
    }
    if (rush)
      line(
        [
          [239, 324],
          [256, 343],
          [272, 327],
          [292, 345],
          [308, 327],
          [325, 343],
          [343, 321],
        ],
        amber,
        8,
      );
    else if (risk)
      line(
        Array.from({ length: 60 }, (_, i) => [260 + i, 339 + 4 * Math.sin(i * 0.24 + (still ? 0 : t * 7))]),
        amber,
        5,
      );
    else if (sleeping) oval(291, 331, 6, 8 + breathing * 4, amber);
    else arc(291 + gaze * 0.6, 334, 19, -5 + done * 25 + flash * 8, amber, 6);

    if (beat === 'perfect') {
      const y = 247 - (1 - smooth((t - .18) / .36)) * 140;
      c.fillStyle = '#0c0b1a';
      c.fillRect(189, y, 202, 12);
      for (const x of [204, 298]) {
        c.fillRect(x, y, 76, 41);
        c.fillRect(x + 9, y + 40, 58, 10);
        c.fillRect(x + 18, y + 50, 40, 8);
        c.fillStyle = '#fbffff';
        for (let i = 0; i < 3; i++) c.fillRect(x + 10 + 9 * i, y + 27 - 9 * i, 9, 9);
        c.fillStyle = '#0c0b1a';
      }
    }
    if (rush && !still && t > .44 && t < .78) {
      c.fillStyle = '#143cc5';
      c.fillRect(170, 180, 220, 210);
      c.fillStyle = '#fff';
      c.font = 'bold 88px monospace';
      c.fillText(':(', 224, 298);
      for (let i = 0; i < 3; i++) c.fillRect(222, 318 + 10 * i, 125 - i * 21, 4);
    }

    line(
      [
        [179, 350],
        [316, 174],
      ],
      '#89eff51c',
      35,
    );
    line(
      [
        [213, 380],
        [365, 178],
      ],
      '#95e1e921',
      9,
    );
    c.restore();
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (!happy) {
      c.fillStyle = rush ? '#df3b37' : '#ec932f';
      c.fill(new Path2D('M233 144L233 109C233 75 280 76 280 110L280 144Z'));
      line(
        [
          [256, 143],
          [256, 111],
          [262, 111],
          [262, 143],
        ],
        '#291932',
        4,
      );
      for (let i = 0; i < 4; i++)
        line(
          [
            [263, 115 + i * 7],
            [270, 115 + i * 7],
          ],
          '#291932',
          2,
        );
    }
    glow(254, 109, 42 + flash * 23, happy ? '#4dfcc991' : rush ? '#ff6450aa' : '#ffe176bf');
    oval(246, 99, 5, 7, '#ffffff91');
    if (risk || rush) {
      for (const side of [-1, 1]) {
        const phase = still ? 0.42 : (t * 0.8 + (side + 1) * 0.17) % 1;
        c.globalAlpha = still ? 1 : Math.sin(phase * Math.PI);
        if (risk) {
          const x = 256 + side * 51,
            y = 130 - 49 * phase;
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(x - 21, y - 24, x + 18, y - 30, x, y - 57);
          c.strokeStyle = '#fff7c3';
          c.lineWidth = 8;
          c.stroke();
        } else {
          const x = 256 + side * 52;
          const bolt = [
            [x, 121],
            [x + side * 27, 94],
            [x + side * 14, 90],
            [x + side * 37, 52],
          ];
          line(bolt, '#51182e', 15);
          line(bolt, amber, 8);
        }
      }
    } else if (flash > 0) {
      for (let i = -1; i <= 1; i++) {
        const dx = i * 34;
        line(
          [
            [256 + dx, 60 + Math.abs(dx) * 0.45],
            [256 + dx * 1.4, 59 + Math.abs(dx) * 0.45 - 24 * flash],
          ],
          '#fff7cf',
          6 * flash,
        );
      }
    }
    c.restore();
  }
  // Draw on the original 512-square portrait grid. All coordinates are local to the prop.
  function sparkle(x, y, size, fill = '#fff6ba') {
    if (size < 1) return;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.beginPath();
    c.moveTo(0, -1);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0.12, -0.12, 1, 0);
      c.rotate(Math.PI / 2);
    }
    c.fillStyle = fill;
    c.strokeStyle = '#241532';
    c.lineWidth = 2.5 / size;
    c.fill();
    c.stroke();
    c.restore();
  }
  function eyelids(who, t) {
    const delay = who === 'lena' ? [0.65, 1.12, 0.32, 0.84] : [0.93, 0.39, 0.74, 1.2];
    const close = smooth(1 - Math.abs((t % 3.3) - delay[scene]) / 0.1);
    if (close < 0.04) return;
    const eyes =
      who === 'lena'
        ? [
            [224, 181, 19],
            [287, 178, 21],
          ]
        : [
            [226, 175, 13],
            [277, 172, 16],
          ];
    for (const [x, y, r] of eyes) {
      c.save();
      c.translate(x, y);
      const h = who === 'denis' && scene === 2 ? 14 : 10;
      const lid = -h + close * (h * 1.65);
      c.beginPath();
      c.moveTo(-r, -h - 3);
      c.lineTo(r, -h - 3);
      c.lineTo(r, lid);
      c.quadraticCurveTo(0, lid + close * 9, -r, lid);
      c.fillStyle = who === 'lena' ? '#ffcdac' : '#eebca1';
      c.fill();
      arc(0, lid, r, close * 9, '#170e25', 3.2);
      c.restore();
    }
  }
  function ink(points, phase, color, width) {
    const n = clamp(phase) * (points.length - 1);
    if (!n) return;
    const i = Math.floor(n),
      path = points.slice(0, i + 1);
    if (i + 1 < points.length) path.push(points[i].map((v, j) => v + (points[i + 1][j] - v) * (n - i)));
    line(path, color, width);
  }
  function lena(t, still) {
    if (!still) eyelids('lena', t);
    if (scene === 0) {
      c.save();
      c.translate(123, 302);
      c.rotate(0.32);
      for (let i = 0; i < 3; i++)
        ink(
          [
            [-21, -14 + i * 13],
            [i === 2 ? 3 : 21, -14 + i * 13],
          ],
          (t - 0.17 - i * 0.17) * 6,
          '#532136',
          4,
        );
      c.restore();
    } else if (scene === 1) {
      c.save();
      c.translate(113, 284);
      c.rotate(-0.25);
      const q = smooth((t - 0.16) / 0.32);
      c.globalAlpha = q;
      c.font = 'bold 60px Onest';
      c.fillStyle = '#7e2346';
      c.textAlign = 'center';
      c.fillText('?', 0, 17 + 14 * (1 - q));
      c.restore();
    } else if (scene === 2) {
      // Clock hands snap to the last minute. Emphasis marks radiate from the watch.
      oval(291, 428, 17, 12, '#fff4cb');
      const theta = -1.57 + (Math.min(5, Math.floor(t * 4)) * Math.PI) / 30;
      line(
        [
          [281, 422],
          [291, 428],
          [291 + 14 * Math.cos(theta), 428 + 10 * Math.sin(theta)],
        ],
        '#241532',
        3,
      );
      if (!still) {
        const beat = 1 - ((t * 4) % 1);
        c.globalAlpha = beat;
        for (let i = 0; i < 3; i++) {
          const ang = -1.18 + i * 0.42;
          line(
            [
              [291 + 32 * Math.cos(ang), 428 + 30 * Math.sin(ang)],
              [291 + (60 - 10 * beat) * Math.cos(ang), 428 + (60 - 10 * beat) * Math.sin(ang)],
            ],
            '#ffe378',
            6,
          );
        }
      }
    } else {
      for (const [i, [x, y]] of [
        [75, 132],
        [434, 129],
        [424, 278],
        [130, 72],
        [108, 211],
      ].entries()) {
        sparkle(x, y, still ? 15 : 25 * Math.max(0, Math.sin((t - i * 0.125) * 5)));
      }
    }
  }
  function denis(t, still) {
    if (!still) eyelids('denis', t);
    if (scene === 0) {
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.7 + i / 4) % 1;
        c.globalAlpha = Math.sin(u * Math.PI) * 0.85;
        const x = 150 + Math.sin(9 * u) * 14 - 27 * u,
          y = 211 - u * 158;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + 30, y - 18, x - 32, y - 27, x - 7, y - 46);
        c.strokeStyle = '#fff8da';
        c.lineWidth = 5 + u * 6;
        c.stroke();
      }
    } else if (scene === 1) {
      if (still) return;
      // Short ballistic arcs from the lip of the cup.
      for (let i = 0; i < 7; i++) {
        const u = clamp((t - 0.11 - i * 0.047) / 0.78);
        if (u === 0 || u === 1) continue;
        const x = 126 - (65 + i * 15) * u,
          y = 202 - (275 + i * 46) * u + 550 * u * u;
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(1100 * u - 275 - i * 46, -65 - i * 15));
        oval(0, 0, 12, 7, '#241532');
        oval(0, 0, 9, 4, '#934627');
        oval(-3, -1, 3, 1, '#ffcc84');
        c.restore();
      }
    } else if (scene === 2) {
      if (still) return;
      for (const side of [-1, 1]) {
        const k = clamp((t - 0.08) / 0.75);
        c.globalAlpha = 1 - k * k;
        const x = 268 + side * (125 + 78 * k),
          y = 113 - 96 * k + 226 * k * k;
        oval(x, y, 8, 11, '#17132b');
        oval(x, y, 6, 8, '#85eafe');
      }
    } else {
      const q = still ? 1 : smooth((t - 0.17) / 0.6);
      c.save();
      c.translate(405, 131);
      c.rotate(-0.22);
      oval(0, 0, 36 * q, 36 * q, '#211935');
      oval(0, 0, 32 * q, 32 * q, '#55deb1');
      ink(
        [
          [-17, 0],
          [-4, 13],
          [18, -13],
        ],
        (t - 0.56) * 4,
        '#211935',
        8,
      );
      c.restore();
    }
  }
  function arena(t, still) {
    const burst = still ? 0 : Math.sin(Math.PI * clamp((t - 0.12) / 0.98));
    c.globalAlpha = burst;
    for (const mirror of [false, true]) {
      c.save();
      if (mirror) {
        c.translate(512, 0);
        c.scale(-1, 1);
      }
      if (scene === 3) {
        for (let i = 0; i < 6; i++) {
          const x = 4 + 12 * i,
            y = (t * 180 + 73 * i) % 280;
          c.fillStyle = '#59e1bd';
          c.fillRect(x, y, 5, 37);
        }
      } else {
        const points = [
          [8, 48],
          [58, 94],
          [34, 91],
          [88, 159],
        ];
        for (const [col, w] of [
          ['#1d132a', 19],
          [signal, 10],
        ])
          ink(points, (t - 0.1) * 3, col, w);
      }
      c.restore();
    }
  }

  return (actor, index, ms, options = {}) => {
    const { still = false, image } = options;
    scene = index;
    look = options.look || 0;
    focused = options.focused;
    signal = options.color || ['#59e1bd', '#74e6ef', '#ffcb68', '#ff9189'][scene];
    c.clearRect(0, 0, 512, 512);
    if (image) c.drawImage(image, 0, 0, 512, 512);
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (actor === 'bot') {
      draw(ms, still, options);
      if (options.beat === 'sleep' || options.beat === 'forgot') {
        const sleep = options.beat === 'sleep';
        c.textAlign = 'center';
        c.fillStyle = '#fff5bc';
        c.strokeStyle = '#241f3a';
        c.lineWidth = 9;
        for (let i = 0; i < (sleep ? 3 : 1); i++) {
          const y = 197 - i * 49 - 12 * Math.sin(ms / 320 - i);
          c.font = 'bold ' + (sleep ? 47 + i * 10 : 100) + 'px monospace';
          c.strokeText(sleep ? 'Z' : '?', 401 + 22 * i, y);
          c.fillText(sleep ? 'Z' : '?', 401 + 22 * i, y);
        }
      }
    }
    if (actor === 'lena') lena(ms / 1000, still);
    if (actor === 'denis') denis(ms / 1000, still);
    if (actor === 'dark') arena(ms / 1000, still);
    c.restore();
  };
}
