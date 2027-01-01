// B: "Old print": a woodcut in black ink on old paper, with three spot colours printed a little off.
const B = (() => {
  const PAPER = '#efe0bd', INK = '#1e1713', GOLD = '#e5a31c', RED = '#bf3a24', TEAL = '#3f8f8b';
  const C = { ink: INK, gold: GOLD, goldHi: '#f8dc8a', goldLo: '#a8690f', rock: '#cfc0a0', rockHi: PAPER, rockLo: INK, gem: '#8fd0c8', gemHi: '#f4f7ea', gemLo: TEAL, ruby: RED, rubyHi: '#eb9476', violet: TEAL, violetHi: '#a9d8cf', clay: '#c9603a', clayHi: '#dd8a60', cream: PAPER, wood: '#c79a62', woodHi: '#dab37c', brass: GOLD, red: RED, iron: '#b9b09a', ironHi: PAPER, rope: '#e3cc98', spark: GOLD, pink: '#e0a088', fur: '#b08a68', snake: '#7fae9a', snakeLo: INK, teal: TEAL, shirt: '#f3e8cc', shirtLo: '#cdbb93', denim: '#5f8f8f', patch: PAPER, boot: '#8a5f3e', leather: INK, skin: '#edc79a', nose: '#dd8a66', beard: '#d2642c', beardHi: '#e3843f', beardLo: INK, hat: GOLD, hatHi: '#f3c65c', lamp: PAPER, glove: '#dcb57e', bone: PAPER, boneHi: '#fbf3dc', boneLo: '#cdbb93', hollow: INK, flame: '#5fb3a0', flameHi: '#d9f0dc' };
  let out = null, scale = 1;
  const hatch = (x, p, box, a, gap, w, c = INK) => { x.save(); x.clip(p); x.strokeStyle = c; x.lineCap = 'butt'; const [l, t, r, b] = box, cx = (l + r) / 2, cy = (t + b) / 2, q = Math.hypot(r - l, b - t) / 2 + 4, ca = Math.cos(a), sa = Math.sin(a); for (let d = -q; d < q; d += gap) { x.lineWidth = w * (0.85 + 0.3 * Math.sin(d * 12.9)); x.beginPath(); x.moveTo(cx - sa * d - ca * q, cy + ca * d - sa * q); x.lineTo(cx - sa * d + ca * q, cy + ca * d + sa * q); x.stroke(); } x.restore(); };
  const pen = (list, { clear = 4, off = true } = {}) => {
    const x = out, w = 1.5 * scale; x.strokeStyle = x.fillStyle = INK;
    const sil = (extra, c) => list.forEach((o) => { if (o.k === 'text' || o.inner) return; x.strokeStyle = x.fillStyle = c; if (o.k === 'line') { x.lineWidth = o.w + extra * 2; x.stroke(path(o.pts, 0.3, false)); return; } const p = path(o.pts, o.r * 0.5 + (o.round ? 0.25 : 0)); x.lineWidth = extra * 2; x.stroke(p); x.fill(p); });
    if (clear) sil(clear * scale + w, INK); sil(w * 2.1, PAPER); sil(w * 1.15, INK);
    for (const o of list) {
      const c = C[o.color] ?? o.color;
      if (o.k === 'line') { x.strokeStyle = c; x.lineWidth = o.thin ? w * 0.8 : Math.max(w, o.w); x.stroke(path(o.pts, 0.3, false)); continue; }
      if (o.k === 'text') { x.save(); x.translate(...o.at); x.rotate(o.rot); x.font = `${o.px * 0.95}px Rye`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(o.text, 0, 0); x.restore(); continue; }
      const p = path(o.pts, o.r * 0.5 + (o.round ? 0.25 : 0)), xs = o.pts.map((q) => q[0]), ys = o.pts.map((q) => q[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], d = Math.min(box[2] - box[0], box[3] - box[1]);
      x.fillStyle = PAPER; x.fill(p); x.save(); x.clip(p); if (off) x.translate(1.5 * scale, -1.2 * scale); x.fillStyle = c; x.fill(p); x.restore();
      if (!o.flat && d > (['skin', 'nose', 'cream', 'goldHi', 'rockHi', 'beardHi'].includes(o.color) ? 30 : 7) * scale) { const s = Math.min(d * 0.42, 30 * scale); edge(x, p, -s, -s * 0.9, () => hatch(x, p, box, -0.9, 3.3 * scale, 0.75 * scale)); edge(x, p, -s * 0.5, -s * 0.45, () => hatch(x, p, box, -0.9, 3.3 * scale, 1.8 * scale)); }
      const own = o.line ?? 1; if (own > 0) { x.strokeStyle = INK; x.lineWidth = w * (0.5 + own * 0.6); x.stroke(p); }
    }
  };
  const ground = (x, d) => {
    x.fillStyle = PAPER; x.fillRect(0, 0, W, 205); x.strokeStyle = INK;
    // sun with cut rays, and a ruled sky
    const sx = 1270, sy = 176; for (let i = 0; i < 72; i++) { const a = -Math.PI * (i / 71), l = 1300, t = i % 2 ? 0.0028 : 0.011; x.fillStyle = i % 2 ? rgba(INK, 0.6) : rgba(GOLD, 0.75); x.beginPath(); x.moveTo(sx + Math.cos(a) * 60, sy + Math.sin(a) * 60); x.lineTo(sx + Math.cos(a - t) * l, sy + Math.sin(a - t) * l); x.lineTo(sx + Math.cos(a + t) * l, sy + Math.sin(a + t) * l); x.fill(); } x.fillStyle = GOLD; x.beginPath(); x.arc(sx, sy, 50, 0, TAU); x.fill(); x.lineWidth = 2.6; x.stroke();
    const mount = (px, w, h, c) => { const p = [[px - w, 200], [px - w * 0.5, 200 - h * 0.55], [px - w * 0.34, 200 - h * 0.5], [px, 200 - h], [px + w * 0.28, 200 - h * 0.62], [px + w * 0.5, 200 - h * 0.58], [px + w, 200]], g = path(p, 0.03), box = [px - w, 200 - h, px + w, 200]; x.fillStyle = c; x.fill(g); x.save(); x.clip(g); const r = path([[px, 200 - h - 5], [px - w * 0.12, 200 - h * 0.6], [px + w * 0.05, 200 - h * 0.35], [px - w * 0.1, 205], [px + w * 1.1, 205]], 0.05); hatch(x, r, box, 1.05, 5, 2); x.restore(); x.lineWidth = 2.4; x.strokeStyle = INK; x.stroke(g); };
    mount(620, 190, 120, PAPER); mount(1560, 220, 112, PAPER); mount(330, 210, 96, '#dccba2'); mount(1080, 150, 74, '#dccba2'); mount(1760, 190, 84, '#dccba2');
    const cloud = (px, py, s) => { const g = path(puff(px, py, s), 0.2); x.fillStyle = PAPER; x.lineWidth = 2.4; x.strokeStyle = INK; x.fill(g); x.stroke(g); edge(x, g, 0, -13 * s, () => hatch(x, g, [px - 80 * s, py - 12 * s, px + 80 * s, py + 12 * s], 0, 3.6, 1.2)); }; cloud(700, 62, 1); cloud(1130, 50, 0.8);
    const tree = (px, h) => { x.fillStyle = INK; for (let i = 0; i < 5; i++) { const y = 198 - h * (0.2 + i * 0.17), w = h * (0.3 - i * 0.05); x.beginPath(); x.moveTo(px - w, y + h * 0.1); x.lineTo(px, y - h * 0.16); x.lineTo(px + w, y + h * 0.1); x.lineTo(px + w * 0.35, y + h * 0.06); x.lineTo(px - w * 0.3, y + h * 0.07); x.fill(); } x.fillRect(px - 2, 180, 4, 20); }; for (const [a, b] of [[520, 60], [548, 44], [1130, 42], [1400, 56], [1426, 72], [1650, 50], [290, 50]]) tree(a, b);
    // shack
    out = x; thing(pen, () => at(660, 198, -0.03, 1, 1, () => { P([[-42, 0], [-42, -42], [42, -42], [42, 0]], 'wood', { r: 0.02 }); for (const y of [-32, -22, -12]) N([[-41, y], [41, y]], 1, 'ink', { thin: true }); P([[-54, -38], [0, -78], [54, -38]], 'red', { r: 0.04 }); R(18, -86, 11, 26, 'rock'); R(-26, -32, 18, 17, 'goldHi'); R(10, -32, 16, 32, 'ink'); }), { clear: 0 });
    // the earth: black, with every line cut out of it, running around whatever lies there
    x.fillStyle = INK; x.beginPath(); x.moveTo(-5, 200); const gr = rng(6); for (let i = 0; i <= W + 10; i += 8) x.lineTo(i, 199 + gr() * 3); x.lineTo(W + 5, H + 5); x.lineTo(-5, H + 5); x.fill();
    const stones = d.items.map(([id, ix, iy, r]) => [ix, iy, r * GROW[KIND(id)] * (['snake', 'mole', 'chest'].includes(KIND(id)) ? 1.5 : 1) + 7]); const v1 = wave(4), v2 = wave(9), th = wave(21);
    for (let k = 0, y0 = 208; y0 < H + 30; k++, y0 += 5.2 + Math.min(5, (y0 - 200) * 0.006)) {
      const deep = (y0 - 200) / (H - 200), c = blend(blend('#d99a5e', '#c9805a', deep * 1.5 > 1 ? 1 : deep * 1.5), '#5d8f8c', Math.max(0, deep * 1.7 - 0.75)); let px, py, pw; const q = rng(k + 40), baseAt = (i) => y0 + v1(i + y0 * 0.25) * 20 + v2(i * 1.4 - y0 * 0.5) * 9, near = stones.map(([ix, iy, r]) => [ix, iy, r, baseAt(ix) >= iy ? 1 : -1]).filter(([, iy, r]) => Math.abs(iy - y0) < r + 260); let gap = 0;
      for (let i = -10; i <= W + 10; i += 7) {
        const base = baseAt(i); let y = base; for (const [ix, iy, r, side] of near) { const dx = (i - ix) / r; if (dx * dx > 12) continue; const h = side * (base - iy), e = Math.exp(-dx * dx * 0.9); y += side * (h >= 0 ? Math.sqrt(h * h + r * r * e) - h : r * Math.sqrt(e) - h * e); }
        if (gap > 0) gap--; else if (q() < 0.022) gap = 1 + Math.floor(q() * 4); const w = gap > 0 ? 0 : Math.max(0.35, (0.5 + 0.5 * th(i * 1.7 + k * 97)) * (2.5 - deep * 1.1) + 0.5);
        if (px != null && w > 0 && pw > 0) { x.strokeStyle = c; x.globalAlpha = 0.86 - deep * 0.3; if (Math.abs(y - py) > 9) { px = i; py = y; continue; } x.lineWidth = (w + pw) / 2; x.beginPath(); x.moveTo(px, py); x.lineTo(i, y); x.stroke(); } px = i; py = y; pw = w;
      }
    } x.globalAlpha = 1;
    // cut grass
    for (let i = 0; i < W; i += 4.5) { const h = 5 + gr() * 13, l = (gr() - 0.5) * 9; x.fillStyle = gr() < 0.18 ? TEAL : INK; x.beginPath(); x.moveTo(i - 2, 203); x.lineTo(i + l, 200 - h); x.lineTo(i + 2.4, 203); x.fill(); }
    thing(pen, () => { P([[336, 300], [338, 226], [484, 222], [486, 300]], 'ink', { r: 0.02 }); limb([344, 300], [346, 224], 8, 8, 'wood'); limb([478, 300], [476, 222], 8, 8, 'wood'); limb([322, 220], [500, 214], 9, 9, 'woodHi'); N([[411, 222], [411, 244]], 1.5, 'cream'); R(403, 244, 16, 20, 'gold'); }, { clear: 7 });
  };
  const hud = (x) => {
    const card = (px, py, w, h) => { x.fillStyle = INK; x.fillRect(px - 2, py - 2, w + 4, h + 4); x.fillStyle = PAPER; const cut = 14, o = (i) => path([[px + cut + i, py + i], [px + w - cut - i, py + i], [px + w - i, py + cut + i], [px + w - i, py + h - cut - i], [px + w - cut - i, py + h - i], [px + cut + i, py + h - i], [px + i, py + h - cut - i], [px + i, py + cut + i]], 0.01); x.fill(o(1)); x.strokeStyle = INK; x.lineWidth = 3.4; x.stroke(o(6)); x.lineWidth = 1.2; x.stroke(o(11)); };
    const words = (t, px, py, s, c, al = 'left') => { x.font = `${s}px Rye`; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillStyle = c; x.fillText(t, px, py); };
    const bar = (px, py, w, h, f, c) => { x.fillStyle = c; x.fillRect(px + 1.2, py - 1, w * f, h); x.strokeStyle = INK; x.lineWidth = 2; x.strokeRect(px, py, w, h); hatch(x, path([[px + w * f, py], [px + w, py], [px + w, py + h], [px + w * f, py + h]], 0.01), [px + w * f, py, px + w, py + h], -0.9, 4, 1.1); };
    card(22, 18, 470, 140); words('$15,950', 46, 82, 50, RED); words('$15,950', 44.5, 80.5, 50, INK); words('TARGET $19,450', 48, 112, 19, INK); bar(48, 122, 416, 15, 0.82, GOLD);
    card(1448, 18, 402, 140); words('Level 8', 1474, 74, 34, INK); words('39', 1824, 74, 38, RED, 'right'); bar(1476, 90, 346, 15, 0.65, TEAL); words('THE MINE', 1824, 136, 18, INK, 'right');
  };
  const age = (x, w, h) => { const n = noise(2, 205, 255, 512); x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.5; x.fillStyle = x.createPattern(n, 'repeat'); x.fillRect(0, 0, w, h); x.restore(); const r = rng(8); for (let i = 0; i < (w * h) / 900; i++) { x.fillStyle = rgba(PAPER, 0.1 + r() * 0.35); x.beginPath(); x.ellipse(r() * w, r() * h, 0.4 + r() * 0.9, 0.3 + r() * 0.5, r() * 3, 0, TAU); x.fill(); } };
  return {
    fonts: ['Rye'], pen: (ctx, s) => { out = ctx; scale = s; return pen; }, C,
    paint(x, d) {
      out = x; scale = 1; ground(x, d); d.items.forEach((i, n) => drawItem(pen, i, n));
      thing(pen, () => { R(806, 189, 88, 10, 'wood'); R(984, 189, 84, 10, 'wood'); R(890, 190, 50, 8, 'woodHi'); for (const q of [814, 876, 992, 1050]) R(q, 199, 9, 13, 'wood'); }, { clear: 0 });
      thing(pen, () => N([[936, 169], [960, 216], [982, 254]], 4.6, 'rope'), { clear: 3 }); thing(pen, () => at(998, 289, 0, 34, 34, () => THINGS.rock(rng(4), 'rock_large')), { clear: 6 }); thing(pen, () => at(982, 258, -0.42, 1, 1, THINGS.hook), { clear: 2 });
      thing(pen, () => at(936, 169, 0, 1, 1, THINGS.winch), { clear: 0 }); thing(pen, () => at(877, 191, -0.06, 1, 1, () => THINGS.miner(50, -38)), { clear: 0 });
      thing(pen, () => { for (const q of [0, 11, 22]) R(1030 + q, 168, 9, 21, 'red'); R(1024, 176, 46, 14, 'woodHi'); }, { clear: 0 }); thing(pen, () => at(1190, 198, 0.03, 1, 1, () => { E(-16, -34, 14, 11, 'rock'); E(10, -36, 13, 11, 'gold'); P([[-38, -32], [38, -32], [28, -8], [-28, -8]], 'iron', { r: 0.1 }); E(-17, -5, 7, 7, 'iron'); E(17, -5, 7, 7, 'iron'); }), { clear: 0 });
      hud(x); age(x, W, H); x.strokeStyle = INK; x.lineWidth = 7; x.strokeRect(3.5, 3.5, W - 7, H - 7);
    },
    back(x, w, h) { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, t = 0.013; x.fillStyle = i % 2 ? rgba(GOLD, 0.55) : rgba(INK, 0.12); x.beginPath(); x.moveTo(w / 2, h * 0.5); x.lineTo(w / 2 + Math.cos(a - t) * 2000, h * 0.5 + Math.sin(a - t) * 2000); x.lineTo(w / 2 + Math.cos(a + t) * 2000, h * 0.5 + Math.sin(a + t) * 2000); x.fill(); } }, age,
  };
})();
