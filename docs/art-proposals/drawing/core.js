// Shared geometry: the same things, drawn by three different pens.
const W = 1872, H = 1053, K = 2880 / W, TAU = Math.PI * 2;
function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mix = (a, b, t) => a + (b - a) * t;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const blend = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(mix(v, q[i], t)).toString(16).padStart(2, '0')).join(''); };
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
let M = [1, 0, 0, 1, 0, 0], ops = null;
const T = ([x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
const size = () => Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
function at(x, y, rot, sx, sy, fn) {
  const m = M, c = Math.cos(rot), s = Math.sin(rot), n = [c * sx, s * sx, -s * sy, c * sy, x, y];
  M = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  fn(); M = m;
}
function path(pts, r, closed = true) {
  const p = new Path2D(), n = pts.length, L = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  if (!closed) { p.moveTo(...pts[0]); if (n === 2) p.lineTo(...pts[1]); for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(...pts[i], ...(i < n - 2 ? L(pts[i], pts[i + 1], 0.5) : pts[n - 1])); return p; }
  for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], p1 = L(b, a, r), p2 = L(b, c, r); i ? p.lineTo(...p1) : p.moveTo(...p1); p.quadraticCurveTo(...b, ...p2); }
  p.closePath(); return p;
}
/** A filled piece. o: r roundness, line (thickness of its own outline), flat (no shading), inner (not part of the silhouette). */
const P = (pts, color, o = {}) => ops.push({ k: 'fill', pts: pts.map(T), color, r: 0.25, s: size(), ...o });
const E = (x, y, rx, ry, color, o = {}) => { const n = 14, rot = o.rot ?? 0; P(Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, c = Math.cos(a) * rx, s = Math.sin(a) * ry; return [x + c * Math.cos(rot) - s * Math.sin(rot), y + c * Math.sin(rot) + s * Math.cos(rot)]; }), color, { r: 0.5, round: true, ...o }); };
const R = (x, y, w, h, color, o = {}) => P([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color, { r: 0.12, ...o });
const N = (pts, w, color, o = {}) => ops.push({ k: 'line', pts: pts.map(T), w: w * size(), color, ...o });
const X = (x, y, text, px, color, o = {}) => ops.push({ k: 'text', at: T([x, y]), rot: Math.atan2(M[1], M[0]), text, px: px * size(), color, ...o });
/** A limb from a to b, as wide as w1 and w2 at its ends. */
const limb = (a, b, w1, w2, color, o = {}) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; P([[a[0] + nx * w1, a[1] + ny * w1], [b[0] + nx * w2, b[1] + ny * w2], [b[0] - nx * w2, b[1] - ny * w2], [a[0] - nx * w1, a[1] - ny * w1]], color, { r: 0.3, ...o }); };
const ring = (rand, n, lo, hi, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + (rand() - 0.5) * 0.45) / n) * TAU + turn, q = mix(lo, hi, rand()); return [Math.cos(a) * q, Math.sin(a) * q]; });
const shrink = (pts, f, dx, dy) => pts.map(([x, y]) => [x * f + dx, y * f + dy]);

const THINGS = {
  gold(rand) {
    const o = ring(rand, 8, 0.86, 1.1, rand()); P(o, 'gold', { r: 0.28 });
    const t = shrink(o, 0.5, -0.16, -0.2); P(t, 'goldHi', { r: 0.25, inner: true, line: 0.5 });
    for (let i = 0; i < 3; i++) { const a = 0.2 + i * 1.1 + rand() * 0.5; E(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.1, 0.07, 'goldLo', { inner: true, line: 0, flat: true, rot: a + 1 }); }
  },
  rock(rand, id) {
    const o = ring(rand, id === 'boulder' ? 10 : 8, 0.88, 1.08, rand()); P(o, 'rock', { r: 0.1 });
    const t = shrink(o, 0.56, -0.14, -0.2); P(t, 'rockHi', { r: 0.1, inner: true, line: 0.5 });
    for (let i = 0; i < o.length; i += 2) N([t[i], [o[i][0] * 0.96, o[i][1] * 0.96]], 0.035, 'ink', { thin: true });
    N([[0.12, -0.34], [0.24, -0.08], [0.1, 0.12], [0.3, 0.42]], 0.07, 'ink');
    for (let i = 0; i < 4; i++) { const a = rand() * TAU, q = 0.3 + rand() * 0.45; E(Math.cos(a) * q, Math.sin(a) * q, 0.06, 0.045, 'rockLo', { inner: true, line: 0, flat: true }); }
  },
  diamond() {
    P([[-1.15, -0.35], [-0.6, -0.95], [0.6, -0.95], [1.15, -0.35], [0, 1.15]], 'gem', { r: 0.05 });
    P([[-0.45, -0.35], [-0.25, -0.85], [0.3, -0.85], [0.5, -0.35]], 'gemHi', { r: 0.04, inner: true, line: 0.4 });
    P([[-0.45, -0.3], [0.45, -0.3], [0, 1]], 'gemLo', { r: 0.04, inner: true, line: 0.4 });
  },
  ruby() {
    const o = Array.from({ length: 7 }, (_, i) => [Math.cos((i / 7) * TAU - 1.3) * 1.15, Math.sin((i / 7) * TAU - 1.3) * 1.08]); P(o, 'ruby', { r: 0.06 });
    P(shrink(o, 0.55, -0.08, -0.12), 'rubyHi', { r: 0.06, inner: true, line: 0.4 });
  },
  crystal() {
    for (const [x, h, w, lean] of [[-0.8, 1.0, 0.27, -0.42], [0.85, 1.0, 0.27, 0.45], [-0.38, 1.45, 0.3, -0.16], [0.42, 1.3, 0.3, 0.2], [0, 1.75, 0.34, 0.02]])
      at(x * 0.72, 0.62, lean, 1, 1, () => { P([[-w, 0], [-w, -h * 0.74], [-w * 0.1, -h], [w, -h * 0.68], [w, 0]], 'violet', { r: 0.05 }); P([[-w * 0.8, -0.04], [-w * 0.8, -h * 0.72], [-w * 0.1, -h * 0.94], [-w * 0.1, -0.04]], 'violetHi', { r: 0.05, inner: true, line: 0 }); });
    P([[-1.1, 0.72], [-0.75, 0.42], [-0.2, 0.58], [0.3, 0.44], [0.85, 0.5], [1.12, 0.74], [0.7, 0.95], [-0.7, 0.95]], 'rock', { r: 0.2 });
  },
  pot() {
    for (const [x, y] of [[-0.3, -0.98], [0.32, -0.95], [0.02, -1.15]]) E(x, y, 0.32, 0.26, 'gold');
    P([[-0.5, -0.78], [-0.95, -0.1], [-0.78, 0.72], [-0.38, 1.02], [0.38, 1.02], [0.78, 0.72], [0.95, -0.1], [0.5, -0.78]], 'clay', { r: 0.34 });
    P([[-0.7, -0.98], [0.7, -0.98], [0.62, -0.66], [-0.62, -0.66]], 'clayHi', { r: 0.2 });
    N([[-0.84, 0.1], [-0.5, 0.34], [-0.2, 0.06], [0.12, 0.34], [0.44, 0.06], [0.84, 0.28]], 0.12, 'cream');
    N([[0.5, -0.6], [0.3, -0.34], [0.5, -0.12]], 0.07, 'ink');
  },
  chest() {
    P([[-1.3, -0.15], [1.3, -0.15], [1.2, 1.02], [-1.2, 1.02]], 'wood', { r: 0.06 });
    for (const y of [0.25, 0.62]) N([[-1.18, y], [1.18, y + 0.02]], 0.06, 'ink', { thin: true });
    for (const [x, y] of [[-0.7, -0.2], [-0.1, -0.32], [0.55, -0.2]]) E(x, y, 0.42, 0.28, 'gold');
    at(0, -0.3, -0.07, 1, 1, () => { P([[-1.38, 0], [-1.3, -0.62], [-0.85, -0.98], [0.85, -0.98], [1.3, -0.62], [1.38, 0]], 'woodHi', { r: 0.18 }); for (const x of [-0.88, 0.88]) R(x - 0.15, -0.98, 0.3, 1, 'brass'); });
    for (const x of [-0.88, 0.88]) R(x - 0.14, 0.02, 0.28, 1, 'brass');
    R(-0.27, -0.34, 0.54, 0.62, 'brass', { r: 0.2 }); E(0, -0.1, 0.09, 0.09, 'ink', { inner: true, line: 0, flat: true });
  },
  barrel() {
    P([[-0.78, -1.05], [-0.98, 0], [-0.78, 1.12], [0.78, 1.12], [0.98, 0], [0.78, -1.05]], 'red', { r: 0.2 });
    for (const y of [-0.74, 0.7]) P([[-0.92, y - 0.14], [0.92, y - 0.14], [0.94, y + 0.16], [-0.94, y + 0.16]], 'iron', { r: 0.1 });
    R(-0.8, -0.4, 1.6, 0.86, 'cream', { r: 0.06, flat: true }); X(0, 0.06, 'TNT', 0.74, 'ink'); N([[0.1, -1.05], [0.15, -1.4], [0.5, -1.5]], 0.14, 'rope');
    at(0.58, -1.56, 0.2, 1, 1, () => P([[0, -0.42], [0.1, -0.1], [0.42, 0], [0.1, 0.1], [0, 0.42], [-0.1, 0.1], [-0.42, 0], [-0.1, -0.1]], 'spark', { r: 0.05, flat: true }));
  },
  mole(rand, id) {
    N([[1.1, 0.35], [1.6, 0.2], [1.95, 0.45]], 0.16, 'pink');
    P([[-1.15, 0.1], [-0.75, -0.62], [0.1, -0.95], [0.95, -0.62], [1.3, 0.2], [1.05, 0.78], [-0.7, 0.8]], 'fur', { r: 0.4 });
    P([[-1.0, -0.2], [-1.75, 0.12], [-1.7, 0.42], [-0.85, 0.62]], 'fur', { r: 0.36 }); E(-1.78, 0.2, 0.24, 0.21, 'pink');
    P([[-1.3, 0.48], [-1.08, 0.46], [-1.1, 0.82], [-1.3, 0.8]], 'cream', { r: 0.1 });
    E(-0.92, -0.12, 0.2, 0.2, 'cream', { inner: true }); E(-0.98, -0.07, 0.08, 0.09, 'ink', { inner: true, line: 0, flat: true }); N([[-1.18, -0.42], [-0.72, -0.28]], 0.14, 'ink');
    for (const x of [-0.45, 0.72]) { E(x, 0.78, 0.38, 0.22, 'pink'); for (const d of [-0.22, 0, 0.22]) P([[x + d - 0.24, 0.84], [x + d - 0.05, 0.78], [x + d - 0.3, 1.12]], 'cream', { r: 0.05 }); }
    if (id === 'mole_diamond') at(0.15, -1.45, -0.1, 0.62, 0.62, () => THINGS.diamond());
  },
  snake() {
    const c = [], n = 22, up = [], dn = [];
    for (let i = 0; i <= n; i++) { const t = i / n; c.push([mix(-1.5, 1.75, t), Math.sin(t * 7.2 + 0.3) * 0.42 * (0.6 + t * 0.5)]); }
    c.forEach((p, i) => { const q = c[Math.min(n, i + 1)], o = c[Math.max(0, i - 1)], d = Math.hypot(q[0] - o[0], q[1] - o[1]), w = 0.3 * Math.min(1, 1.15 - i / n) + 0.03; up.push([p[0] + ((q[1] - o[1]) / d) * w, p[1] - ((q[0] - o[0]) / d) * w]); dn.unshift([p[0] - ((q[1] - o[1]) / d) * w, p[1] + ((q[0] - o[0]) / d) * w]); });
    N([[-1.9, 0.12], [-2.3, 0.2], [-2.5, 0.05]], 0.09, 'red'); P([...up, ...dn], 'snake', { r: 0.5 });
    for (let i = 4; i < n - 3; i += 3) E(c[i][0], c[i][1], 0.13, 0.1, 'snakeLo', { inner: true, line: 0, flat: true });
    P([[-1.35, -0.28], [-1.85, -0.3], [-2.1, 0.05], [-1.85, 0.36], [-1.3, 0.36]], 'snake', { r: 0.4 }); E(-1.66, -0.16, 0.17, 0.17, 'cream', { inner: true }); E(-1.7, -0.12, 0.06, 0.1, 'ink', { inner: true, line: 0, flat: true });
  },
  scarab() {
    for (const s of [-1, 1]) for (const x of [-0.6, 0, 0.6]) N([[x, s * 0.4], [x + 0.1, s * 0.95], [x - 0.2, s * 1.2]], 0.13, 'ink');
    E(0.1, 0, 1.1, 0.78, 'gold'); E(-0.95, 0, 0.42, 0.5, 'teal'); N([[-0.55, 0], [1.15, 0]], 0.09, 'ink'); N([[-0.45, -0.66], [-0.3, 0], [-0.45, 0.66]], 0.09, 'ink');
  },
  /** The claw, pointing down. */
  hook() {
    for (const s of [-1, 1]) at(0, 0, 0, s, 1, () => P([[1, -2], [9, 2], [16, 12], [15, 24], [6, 33], [8, 25], [8, 15], [3, 9], [0, 6]], 'iron', { r: 0.25 }));
    R(-5, -15, 10, 10, 'iron', { r: 0.2 }); E(0, 0, 8.5, 8.5, 'ironHi'); E(0, 0, 3, 3, 'ink', { inner: true, line: 0, flat: true });
  },
  winch() {
    limb([-4, 0], [-22, 26], 3.2, 3.6, 'wood'); limb([4, 0], [22, 26], 3.2, 3.6, 'wood');
    E(0, 0, 23, 23, 'iron'); E(0, 0, 17.5, 17.5, 'rope', { inner: true });
    for (const r of [13.5, 9.5]) N(Array.from({ length: 21 }, (_, i) => [Math.cos((i / 20) * TAU) * r, Math.sin((i / 20) * TAU) * r]), 1.1, 'ink', { thin: true });
    for (let i = 0; i < 3; i++) { const a = i * 1.05 + 0.3; limb([Math.cos(a) * 20, Math.sin(a) * 20], [-Math.cos(a) * 20, -Math.sin(a) * 20], 2, 2, 'woodHi', { inner: true }); }
    E(0, 0, 5.5, 5.5, 'brass');
  },
  /** The miner hauls: feet at 0,0, about 145 high; the crank is in the hand at (hx, hy). */
  miner(hx = 52, hy = -46) {
    limb([-22, -72], [6, -48], 9, 7, 'shirtLo'); // far arm
    for (const [x, lean] of [[-22, -3], [8, 5]]) {
      P([[x - 11, -44], [x + 13, -44], [x + 11 + lean, -8], [x - 9 + lean, -8]], 'denim', { r: 0.12 });
      P([[x - 12 + lean, 0], [x - 11 + lean, -15], [x + 8 + lean, -15], [x + 12 + lean, -8], [x + 22 + lean, -6], [x + 23 + lean, 0]], 'boot', { r: 0.25 });
      N([[x - 10 + lean, -3.2], [x + 22 + lean, -3.2]], 1.6, 'ink', { thin: true });
    }
    P([[-36, -42], [-40, -62], [-30, -86], [10, -90], [22, -70], [22, -42]], 'shirt', { r: 0.3 });
    P([[-38, -36], [-39, -58], [-14, -64], [12, -62], [23, -56], [24, -36]], 'denim', { r: 0.2 });
    P([[-30, -52], [-17, -54], [-15, -42], [-29, -40]], 'patch', { r: 0.08, inner: true }); N([[-31, -48], [-14, -49]], 1, 'ink', { thin: true });
    P([[-37, -42], [24, -45], [24, -38], [-37, -35]], 'leather', { r: 0.1 }); R(-6, -46, 12, 11, 'brass');
    P([[-38, -70], [-26, -60], [8, -60], [24, -72], [20, -82], [-32, -82]], 'red', { r: 0.25 });
    P([[-26, -96], [-30, -116], [14, -120], [20, -104], [16, -88], [-16, -84]], 'skin', { r: 0.35 }); E(-27, -103, 6, 8, 'skin');
    P([[-33, -106], [-37, -84], [-32, -72], [-35, -63], [-22, -63], [-16, -54], [-5, -61], [4, -56], [11, -66], [21, -70], [20, -80], [26, -90], [18, -97], [4, -92], [-12, -94], [-20, -106]], 'beard', { r: 0.28 });
    for (const l of [[[-24, -86], [-19, -76], [-21, -68]], [[-10, -76], [-7, -69], [-9, -63]], [[6, -76], [6, -70], [9, -66]]]) N(l, 1.4, 'beardLo', { thin: true });
    P([[-7, -86], [14, -87], [16, -79], [-4, -78]], 'cream', { r: 0.2, inner: true }); for (const x of [0, 5, 10]) N([[x, -87], [x + 0.6, -78]], 1, 'ink', { thin: true });
    P([[4, -94], [-6, -96], [-20, -90], [-24, -82], [-12, -84], [2, -86]], 'beardHi', { r: 0.35 }); P([[6, -94], [16, -96], [26, -90], [29, -82], [20, -84], [8, -86]], 'beardHi', { r: 0.35 });
    E(-7, -106, 6.5, 6, 'cream'); E(-4.6, -105, 2.2, 2.6, 'ink', { inner: true, line: 0, flat: true }); N([[10, -106], [15, -104], [20, -107]], 2.4, 'ink'); // one eye open, one squinting
    P([[-16, -114], [-2, -117], [0, -112], [-14, -109]], 'beard', { r: 0.2 }); P([[7, -112], [20, -117], [22, -112], [9, -108]], 'beard', { r: 0.2 }); E(5, -98, 9.5, 8, 'nose');
    // the helmet: dented, taped, with a lamp
    P([[-33, -114], [-31, -134], [-18, -146], [-4, -144], [2, -148], [16, -142], [24, -128], [25, -115]], 'hat', { r: 0.26 }); P([[-40, -110], [-38, -117], [28, -121], [38, -113], [35, -109], [-36, -106]], 'hatHi', { r: 0.3 });
    N([[-4, -144], [-7, -133], [-2, -126]], 1.8, 'ink'); at(-21, -128, -0.5, 1, 1, () => { R(-8, -2.5, 16, 5.5, 'cream'); R(-2.5, -8, 5.5, 16, 'cream'); });
    R(8, -139, 11, 16, 'iron', { r: 0.2 }); E(20, -131, 7.5, 8.5, 'lamp', { flat: true });
    // near arm and the crank
    N([[hx - 8, hy + 2], [hx + 12, hy - 1]], 4, 'iron'); limb([4, -66], [22, -44], 10, 9, 'shirt'); limb([20, -45], [hx - 10, hy - 1], 9, 7, 'shirt');
    P([[hx - 16, hy - 9], [hx - 4, hy - 11], [hx + 6, hy - 5], [hx + 5, hy + 7], [hx - 8, hy + 9], [hx - 17, hy + 6]], 'glove', { r: 0.3 }); for (const d of [-3, 1.5]) N([[hx - 1, hy + d], [hx + 5, hy + d]], 1.3, 'ink', { thin: true });
  },
  /** King Rex's skull, about 300 wide, looking left; the jaw joint is at 0,0. */
  rex() {
    for (const [x, y, s] of [[112, 78, 0.95], [78, 40, 1.05]]) at(x, y, 0.7, s, s, () => { P([[-24, -20], [20, -24], [26, 16], [-20, 22]], 'bone', { r: 0.25 }); P([[-8, -22], [8, -48], [14, -22]], 'boneLo', { r: 0.2 }); });
    P([[30, -6], [46, 20], [20, 52], [-60, 72], [-128, 66], [-150, 50], [-146, 34], [-90, 40], [-34, 30], [0, 8]], 'bone', { r: 0.2 });
    for (const x of [-138, -118, -72, -48]) P([[x - 8, 42], [x + 8, 42], [x - 1, 14 + (-x % 5)]], 'cream', { r: 0.08 }); // one tooth is gone
    P([[44, -10], [60, -52], [50, -104], [14, -126], [-34, -118], [-56, -92], [-108, -84], [-158, -62], [-172, -30], [-160, -6], [-104, -2], [-58, 4], [-24, 14], [14, 14]], 'bone', { r: 0.22 });
    P([[-52, -100], [10, -124], [30, -108], [-8, -100], [-44, -80]], 'boneHi', { r: 0.25, inner: true, line: 0 });
    P([[-30, -96], [6, -102], [24, -78], [10, -50], [-24, -48], [-42, -70]], 'hollow', { r: 0.35, inner: true }); E(-142, -46, 12, 8, 'hollow', { rot: -0.4, inner: true }); P([[-92, -58], [-66, -66], [-62, -38], [-84, -28]], 'hollow', { r: 0.35, inner: true });
    for (const [x, l] of [[-156, 24], [-136, 30], [-114, 22], [-88, 32], [-64, 20], [-42, 26]]) P([[x - 9, -8], [x + 9, -7], [x + 1, l]], 'cream', { r: 0.08 });
    N([[40, -92], [26, -70], [38, -54], [30, -34]], 3, 'ink'); N([[-120, -76], [-112, -60], [-122, -46]], 2.4, 'ink'); N([[-26, 32], [-36, 44], [-30, 56]], 2.4, 'ink');
    P([[-22, -58], [-30, -76], [-16, -74], [-12, -98], [0, -78], [10, -84], [10, -62], [-4, -52]], 'flame', { r: 0.35, flat: true, inner: true }); P([[-12, -60], [-14, -72], [-6, -80], [2, -70], [2, -60]], 'flameHi', { r: 0.35, flat: true, inner: true, line: 0 });
    at(4, -122, 0.16, 1, 1, () => { // the crown, on the slant
      P([[-46, 6], [-56, -40], [-30, -20], [-14, -56], [6, -22], [30, -52], [34, -16], [54, -34], [44, 10]], 'gold', { r: 0.08 }); P([[-48, 0], [46, 4], [46, 18], [-46, 14]], 'goldHi', { r: 0.15 });
      for (const [x, c] of [[-26, 'ruby'], [0, 'gem'], [26, 'ruby']]) E(x, 9, 6, 6, c); E(-14, -56, 6, 6, 'goldHi');
    });
  },
};
const KIND = (id) => ({ clay_pot: 'pot', gold_chest: 'chest', crystal_cluster: 'crystal', tnt_barrel: 'barrel', golden_scarab: 'scarab', boulder: 'rock' })[id] ?? (id.startsWith('gold_') ? 'gold' : id.startsWith('rock') ? 'rock' : id.startsWith('mole') ? 'mole' : id);
const GROW = { gold: 1, rock: 1, diamond: 1.35, ruby: 1.25, crystal: 1.15, pot: 1.1, chest: 1.08, barrel: 1.15, mole: 1.2, snake: 1.3, scarab: 1.25 };
function thing(pen, fn, meta = {}) { ops = []; fn(); const list = ops; ops = null; pen(list, meta); }
function drawItem(pen, [id, x, y, r, moving], i) {
  const k = KIND(id), rand = rng(i + 11), s = r * GROW[k], flip = moving && i % 2 ? -1 : 1, tilt = k === 'rock' || k === 'gold' ? 0 : (rand() - 0.5) * (moving ? 0.15 : 0.3);
  thing(pen, () => at(x, y, tilt, s * flip, s, () => THINGS[k](rand, id)), { kind: k, x, y, r });
}
/** Inside the piece, but outside the same piece moved by dx, dy: its shaded (or lit) edge. */
function edge(ctx, p, dx, dy, paint) { ctx.save(); ctx.clip(p, 'evenodd'); const out = new Path2D(); out.rect(-500, -500, W + 1000, H + 1000); out.addPath(p, new DOMMatrix([1, 0, 0, 1, dx, dy])); ctx.clip(out, 'evenodd'); paint(ctx); ctx.restore(); }
const layer = () => { const c = document.createElement('canvas'); c.width = Math.round(W * K); c.height = Math.round(H * K); const x = c.getContext('2d'); x.setTransform(K, 0, 0, K, 0, 0); x.lineJoin = x.lineCap = 'round'; return x; };
const stamp = (to, from, op = 'source-over', alpha = 1) => { to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalCompositeOperation = op; to.globalAlpha = alpha; to.drawImage(from.canvas, 0, 0); to.restore(); };
/** Grey noise as a repeating tile. */
function noise(seed, lo, hi, n = 256, long = 1) {
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n), r = rng(seed);
  for (let y = 0; y < n; y++) for (let i = 0; i < n; i += long) { const v = mix(lo, hi, r()); for (let j = 0; j < long && i + j < n; j++) { const o = (y * n + i + j) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255; } }
  x.putImageData(d, 0, 0); return c;
}
/** A cloud: the upper edge of a few puffs, flat below. */
const puff = (px, py, s) => { const c = [[-50, 0, 18], [-22, -12, 25], [14, -18, 29], [48, -2, 20]], p = []; for (let x = -68; x <= 68; x += 4) { let y = 12; for (const [a, b, r] of c) if (Math.abs(x - a) < r) y = Math.min(y, b - Math.sqrt(r * r - (x - a) ** 2)); p.push([px + x * s, py + y * s]); } p.push([px + 72 * s, py + 12 * s], [px - 72 * s, py + 12 * s]); return p; };
const wave = (seed) => { const r = rng(seed), a = [0, 1, 2, 3].map((i) => [r() * 9, (0.002 + r() * 0.002) * (1 + i * 1.3), 1 / (1 + i)]); return (x) => a.reduce((s, [p, f, h]) => s + Math.sin(x * f * 2.2 + p) * h, 0) / 2; };
