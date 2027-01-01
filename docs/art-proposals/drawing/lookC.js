// C: "Paper theatre": everything is cut out of coloured paper and stands in layers, one behind the other.
const Cc = (() => {
  const C = { ink: '#3a2a33', gold: '#f0b429', goldHi: '#ffd969', goldLo: '#cf8d14', rock: '#8f8d96', rockHi: '#b4b2b8', rockLo: '#75737d', gem: '#7ad9e2', gemHi: '#d6f6f4', gemLo: '#4dbccb', ruby: '#df4a5f', rubyHi: '#f58c92', violet: '#9a78cf', violetHi: '#c5addf', clay: '#cc6b45', clayHi: '#e08d65', cream: '#f8ecd2', wood: '#a06a41', woodHi: '#bd8553', brass: '#dfa53a', red: '#d24a3c', iron: '#7f8b97', ironHi: '#aab5bd', rope: '#d8b27a', spark: '#ffd969', pink: '#efa79e', fur: '#80605a', snake: '#84b65a', snakeLo: '#5f9447', teal: '#45a89c', shirt: '#f4e6c6', shirtLo: '#d6c29c', denim: '#54789c', patch: '#86a5c0', boot: '#6f4a37', leather: '#5b3c30', skin: '#f2bf95', nose: '#e8927a', beard: '#e27a3c', beardHi: '#f09a58', beardLo: '#bb5a28', hat: '#f2bf3d', hatHi: '#ffd76a', lamp: '#fff6d6', glove: '#d9a86c', bone: '#ecdfc2', boneHi: '#faf2dd', boneLo: '#cbbb98', hollow: '#4a3340', flame: '#57c98a', flameHi: '#c9f2c6' };
  let out = null, scale = 1, grain = null, fibre = null;
  const paper = (x, p, c, { up = 2.2, blur = 4, dark = 0.34, box } = {}) => {
    x.save(); x.shadowColor = `rgba(28,12,24,${dark})`; x.shadowBlur = blur * K * scale; x.shadowOffsetX = up * 0.45 * K * scale; x.shadowOffsetY = up * K * scale; x.fillStyle = c; x.fill(p, 'evenodd'); x.restore();
    x.save(); x.clip(p, 'evenodd'); grain ??= x.createPattern(noise(5, 190, 255, 512), 'repeat'); fibre ??= x.createPattern(noise(6, 200, 255, 512, 9), 'repeat'); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.34; x.fillStyle = grain; x.fillRect(-100, -100, W + 200, H + 200); x.fillStyle = fibre; x.globalAlpha = 0.26; x.fillRect(-100, -100, W + 200, H + 200); x.restore();
    x.lineWidth = 1.5 * scale; edge(x, p, 1.1 * scale, 1.4 * scale, (k) => { k.fillStyle = 'rgba(255,255,255,0.42)'; k.fillRect(-100, -100, W + 200, H + 200); }); edge(x, p, -0.8 * scale, -1.1 * scale, (k) => { k.fillStyle = 'rgba(40,10,30,0.2)'; k.fillRect(-100, -100, W + 200, H + 200); });
  };
  const sharp = (o) => (o.round ? 0.5 : Math.min(o.r, 0.34) * (o.r >= 0.34 ? 1 : 0.35));
  const pen = (list, { lift = 6 } = {}) => {
    const x = out, s = layer(); s.setTransform(x.getTransform()); s.fillStyle = s.strokeStyle = '#fbf2de'; // the white card it's all glued on
    for (const o of list) { if (o.k === 'text' || o.inner) continue; if (o.k === 'line') { s.lineWidth = o.w + 4.4 * scale; s.stroke(path(o.pts, 0.3, false)); } else { const p = path(o.pts, sharp(o)); s.lineWidth = 4.4 * scale; s.stroke(p); s.fill(p); } }
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.shadowColor = 'rgba(24,8,22,0.5)'; x.shadowBlur = lift * 1.7 * K * scale; x.shadowOffsetX = lift * 0.45 * K * scale; x.shadowOffsetY = lift * K * scale; x.drawImage(s.canvas, 0, 0); x.restore();
    for (const o of list) {
      const c = C[o.color] ?? o.color;
      if (o.k === 'line') { x.save(); if (!o.thin) { x.shadowColor = 'rgba(28,12,24,0.35)'; x.shadowBlur = 2 * K; x.shadowOffsetY = 1.4 * K; } x.strokeStyle = o.thin ? 'rgba(58,30,40,0.5)' : c; x.lineWidth = o.thin ? Math.max(0.9 * scale, o.w * 0.8) : o.w; x.stroke(path(o.pts, 0.3, false)); x.restore(); continue; }
      if (o.k === 'text') { x.save(); x.translate(...o.at); x.rotate(o.rot); x.font = `${o.px * 1.05}px Chewy`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(o.text, 0, 0); x.restore(); continue; }
      const xs = o.pts.map((q) => q[0]), d = Math.max(...xs) - Math.min(...xs); paper(x, path(o.pts, sharp(o)), c, { up: Math.min(2.2, 0.5 + d * 0.03 / scale), blur: Math.min(4, 1 + d * 0.05 / scale) });
    }
  };
  const pinned = (x, px, py) => { x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 3; x.shadowOffsetY = 2; x.fillStyle = '#d9a23c'; x.beginPath(); x.arc(px, py, 3.4 * scale, 0, TAU); x.fill(); x.restore(); x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(px - 1 * scale, py - 1.1 * scale, 1.1 * scale, 0, TAU); x.fill(); };
  const scenery = (x) => {
    const full = new Path2D(); full.rect(-20, -20, W + 40, 240); paper(x, full, '#a9d9e0', { up: 0 });
    for (let i = 0; i < 14; i++) { const a = -Math.PI * (i / 13); paper(x, path([[1290, 190], [1290 + Math.cos(a - 0.06) * 420, 190 + Math.sin(a - 0.06) * 420], [1290 + Math.cos(a + 0.06) * 420, 190 + Math.sin(a + 0.06) * 420]], 0.01), '#bfe5e4', { up: 0.8, blur: 2, dark: 0.16 }); }
    const disc = (px, py, r, c, o) => { const p = new Path2D(); p.arc(px, py, r, 0, TAU); paper(x, p, c, o); }; disc(1290, 152, 62, '#ffdf86', { up: 3, blur: 7 }); disc(1290, 152, 45, '#ffcb52', { up: 3, blur: 6 });
    const hills = (seed, base, amp, step, c, r) => { const q = rng(seed), p = [[-40, 230]]; for (let i = -40; i < W + 120; i += step * (0.7 + q() * 0.6)) p.push([i, base - (p.length % 2 ? amp : 0) * (0.5 + q() * 0.6)]); p.push([W + 90, 230]); paper(x, path(p, r), c, { up: 4, blur: 9 }); };
    hills(4, 178, 110, 130, '#8fb8c9', 0.04); hills(9, 190, 52, 150, '#7fb59a', 0.5); hills(15, 200, 30, 190, '#62a07e', 0.5);
    const cloud = (px, py, s) => { x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, -5); x.lineTo(px, py); x.stroke(); paper(x, path(puff(px, py, s), 0.2), '#fdf8ea', { up: 5, blur: 10 }); }; cloud(690, 54, 0.95); cloud(1110, 46, 0.75); cloud(1400, 66, 0.6);
    const tree = (px, h) => { for (let i = 0; i < 3; i++) { const y = 200 - h * (0.12 + i * 0.25), w = h * (0.34 - i * 0.08); paper(x, path([[px - w, y], [px, y - h * 0.46], [px + w, y]], 0.05), ['#2f7a5e', '#3b8c6b', '#4d9f7a'][i], { up: 1.6, blur: 3 }); } }; for (const [a, b] of [[520, 70], [556, 50], [1120, 46], [1420, 60], [1462, 78], [1700, 56], [250, 60]]) tree(a, b);
    // the ground: seven sheets, each cut deeper than the one in front of it
    const base = new Path2D(); base.rect(-20, 200, W + 40, H); paper(x, base, '#171a35', { up: 0 });
    const cs = ['#c9793f', '#b4623a', '#98493a', '#79383f', '#5a2c42', '#40264a', '#2a2145']; const edgeAt = [318, 438, 560, 684, 806, 920, 1016];
    for (let i = 6; i >= 0; i--) {
      const q = rng(i + 51), v = wave(i + 31), p = [[-160, 194], [W + 160, 194]]; for (let k = W + 150; k >= -150; k -= 26 + q() * 40) p.push([k, edgeAt[i] + v(k) * 42 + (q() - 0.5) * 12]); const g = path(p, 0.3);
      // windows in the sheet: hollows, a bone, an old shell
      const hole = (pts, r = 0.4) => g.addPath(path(pts, r)); if (i === 2) hole(ring(q, 9, 40, 54).map(([a, b]) => [1290 + a * 1.9, 502 + b * 0.5])); if (i === 4) { hole(ring(q, 9, 40, 56).map(([a, b]) => [420 + a * 1.9, 752 + b * 0.55])); hole([[1440, 744], [1452, 734], [1462, 744], [1500, 758], [1514, 752], [1520, 764], [1510, 772], [1512, 784], [1498, 782], [1492, 772], [1452, 758], [1438, 760], [1434, 750]], 0.4); } if (i === 1) hole(ring(q, 9, 32, 44).map(([a, b]) => [250 + a * 2, 394 + b * 0.5]));
      paper(x, g, cs[i], { up: 8, blur: 17, dark: 0.55 });
      x.save(); x.clip(g, 'evenodd'); for (let n = 0; n < 16; n++) { const bx = q() * W, by = (i ? edgeAt[i - 1] : 200) + 20 + q() * 90, br = 5 + q() * 13; x.fillStyle = blend(cs[i], q() < 0.5 ? '#ffffff' : '#20102a', 0.1); x.fill(path(ring(q, 6, br * 0.8, br * 1.1).map(([a, b]) => [bx + a * 1.3, by + b * 0.8]), 0.1)); } x.restore();
    }
    const turf = [[-30, 226]]; const q = rng(70); for (let i = -30; i < W + 40; i += 9) turf.push([i, (Math.round(i / 9) % 2 ? 178 : 196) + q() * 7]); turf.push([W + 40, 226]); for (let i = W + 40; i > -40; i -= 46) turf.push([i, 212 + q() * 13]); paper(x, path(turf, 0.08), '#5fae5d', { up: 5, blur: 10, dark: 0.5 });
  };
  const hud = (x) => {
    const tag = (px, py, w, h) => { for (const q of [0.14, 0.86]) { x.strokeStyle = '#f3e3bd'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(px + w * q, -6); x.lineTo(px + w * q, py + 12); x.stroke(); } paper(x, path([[px, py + 3], [px + w, py], [px + w - 2, py + h - 2], [px + 3, py + h]], 0.03), '#c79a63', { up: 6, blur: 13, dark: 0.5 }); paper(x, path([[px + 9, py + 11], [px + w - 9, py + 9], [px + w - 11, py + h - 10], [px + 11, py + h - 8]], 0.03), '#f8ecd2', { up: 1.4, blur: 3 }); for (const q of [0.14, 0.86]) pinned(x, px + w * q, py + 12); };
    const words = (t, px, py, s, c, al = 'left') => { x.font = `${s}px Chewy`; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillStyle = c; x.fillText(t, px, py); };
    const bar = (px, py, w, h, f, c) => { paper(x, path([[px, py], [px + w, py], [px + w, py + h], [px, py + h]], 0.02), '#d9c49c', { up: 0.5, blur: 1 }); paper(x, path([[px, py], [px + w * f, py], [px + w * f - 5, py + h], [px, py + h]], 0.02), c, { up: 2, blur: 3 }); };
    tag(22, 20, 470, 138); words('$15,950', 48, 84, 54, '#c9561f'); words('Target $19,450', 50, 112, 23, '#5d4337'); bar(50, 122, 412, 15, 0.82, '#f0b429');
    tag(1448, 20, 402, 138); words('Level 8', 1476, 78, 38, '#5d4337'); words('39s', 1822, 78, 38, '#5d4337', 'right'); bar(1478, 91, 342, 16, 0.65, '#5fae5d'); words('The Mine', 1822, 137, 22, '#8a6a4f', 'right');
  };
  return {
    fonts: ['Chewy'], pen: (ctx, s) => { out = ctx; scale = s; return pen; }, C, pinned: (x, a, b, s) => { scale = s; pinned(x, a, b); },
    paint(x, d) {
      out = x; scale = 1; scenery(x);
      thing(pen, () => at(660, 200, -0.02, 1, 1, () => { P([[-42, 0], [-42, -42], [42, -42], [42, 0]], 'wood', { r: 0.02 }); P([[-54, -36], [0, -78], [54, -36]], 'red', { r: 0.04 }); R(-26, -30, 18, 17, 'goldHi'); R(10, -30, 16, 30, 'leather'); }));
      thing(pen, () => { P([[336, 306], [338, 226], [484, 222], [486, 306]], '#3a2233', { r: 0.02 }); limb([344, 306], [346, 224], 8, 8, 'wood'); limb([478, 306], [476, 222], 8, 8, 'wood'); limb([322, 220], [500, 214], 9, 9, 'woodHi'); N([[411, 222], [411, 244]], 1.5, 'rope'); R(402, 244, 18, 22, 'goldHi'); });
      d.items.forEach((i, n) => drawItem(pen, i, n));
      thing(pen, () => { R(806, 189, 88, 11, 'wood'); R(984, 189, 84, 11, 'wood'); R(890, 190, 50, 9, 'woodHi'); for (const q of [814, 876, 992, 1050]) R(q, 199, 9, 14, 'wood'); });
      thing(pen, () => N([[936, 169], [960, 216], [982, 254]], 4.4, 'rope')); thing(pen, () => at(998, 289, 0, 34, 34, () => THINGS.rock(rng(4), 'rock_large')), { lift: 11 }); thing(pen, () => at(982, 258, -0.42, 1, 1, THINGS.hook)); pinned(x, 982, 258);
      thing(pen, () => at(936, 169, 0, 1, 1, THINGS.winch)); thing(pen, () => at(877, 191, -0.06, 1, 1, () => THINGS.miner(50, -38))); for (const [a, b] of [[2, -66], [20, -45]]) pinned(x, 877 + a - 3, 191 + b); 
      thing(pen, () => { for (const q of [0, 11, 22]) R(1030 + q, 168, 9, 21, 'red'); R(1024, 176, 46, 14, 'woodHi'); }); thing(pen, () => at(1190, 198, 0.03, 1, 1, () => { E(-16, -34, 14, 11, 'rock'); E(10, -36, 13, 11, 'gold'); P([[-38, -32], [38, -32], [28, -8], [-28, -8]], 'iron', { r: 0.1 }); E(-17, -5, 7, 7, 'iron'); E(17, -5, 7, 7, 'iron'); }));
      const v = x.createRadialGradient(W * 0.45, H * 0.3, 500, W / 2, H * 0.45, 1250); v.addColorStop(0, 'rgba(20,8,30,0)'); v.addColorStop(1, 'rgba(20,8,30,0.36)'); x.fillStyle = v; x.fillRect(0, 0, W, H); hud(x);
    },
    back(x, w, h) { scale = 1; for (const [i, c] of ['#40264a', '#79383f', '#b4623a'].entries()) { const q = rng(i + 3), p = [[-60, -60], [w + 60, -60], [w + 60, h + 60], [-60, h + 60]], g = path(p, 0.01); if (i) { const m = 90 - i * 42; g.addPath(path(ring(q, 16, 0.94, 1.04).map(([a, b]) => [w / 2 + a * (w / 2 - m + 40), h / 2 + b * (h / 2 - m + 46)]), 0.4)); } paper(x, g, c, { up: 9, blur: 20, dark: 0.55 }); } },
  };
})();
