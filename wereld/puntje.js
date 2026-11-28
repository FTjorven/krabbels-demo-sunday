// Puntje, het potlood dat de bruggen en ladders tekent. Overgenomen uit het Femto-spel
// (Femto/demo-ipad/game/stijl.js: puntjeSprite + de krijt- en papierhulpjes), hier met u = 1:
// 1 eenheid = 1 px van de wereld (1920 × 1080). Oorsprong van de sprite = de punt van het potlood.
//   puntjeSprite(pose) -> { s: { c, w, h }, ax, ay }   pose: wave | cheer | point | draw
const u = 1;
let SC = 1;
const cache = new Map();
const C = { ink: "#2B2B33", wood: "#EDC891", yellow: "#F7C548", yellowD: "#E3A92F", yellowL: "#FCDC7A", pink: "#F29BAE" };

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = (r, a, b) => a + (b - a) * r();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function dk(hex, f = 0.6) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.round(((n >> 16) & 255) * f)},${Math.round(((n >> 8) & 255) * f)},${Math.round((n & 255) * f)})`;
}

function densify(pts, step, closed = false) {
  const Q = closed ? [...pts, pts[0]] : pts;
  const out = [];
  for (let i = 0; i < Q.length - 1; i++) {
    const [x0, y0] = Q[i], [x1, y1] = Q[i + 1];
    const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  out.push(Q[Q.length - 1]);
  return out;
}
function rough(pts, amp, r, closed = false) {
  const D = densify(pts, Math.max(5, 12 * u), closed);
  const ph = [rnd(r, 0, 6.28), rnd(r, 0, 6.28), rnd(r, 0, 6.28)];
  const fr = [rnd(r, 0.02, 0.04) / u, rnd(r, 0.07, 0.12) / u, rnd(r, 0.2, 0.35) / u];
  let s = 0;
  return D.map(([x, y], i) => {
    if (i) s += Math.hypot(x - D[i - 1][0], y - D[i - 1][1]);
    const a = D[Math.min(i + 1, D.length - 1)], b = D[Math.max(i - 1, 0)];
    const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy) || 1;
    const o = amp * (0.6 * Math.sin(s * fr[0] + ph[0]) + 0.3 * Math.sin(s * fr[1] + ph[1]) + 0.25 * Math.sin(s * fr[2] + ph[2]));
    return [x + (-dy / L) * o, y + (dx / L) * o];
  });
}
function strokePts(g, pts, color, w, op = 1, closed = false, dash = null) {
  if (pts.length < 2) return;
  g.save();
  g.globalAlpha *= op;
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = "round";
  g.lineJoin = "round";
  if (dash) g.setLineDash(dash);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (closed) g.closePath();
  g.stroke();
  g.restore();
}
function fillPts(g, pts, color, op = 1) {
  g.save();
  g.globalAlpha *= op;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fill();
  g.restore();
}
// Cut paper: a fill with a soft drop shadow.
function paper(g, pts, color, strong = 1) {
  g.save();
  g.shadowColor = `rgba(40,25,10,${0.28 * strong})`;
  g.shadowBlur = 7 * u * SC;
  g.shadowOffsetX = 2 * u * SC;
  g.shadowOffsetY = 5 * u * SC * strong;
  fillPts(g, pts, color);
  g.restore();
}
function crayon(g, pts, color, w, r, { closed = false, op = 0.92, grain = true } = {}) {
  for (const [wf, of, af] of [[1, op, 0.1], [0.6, op * 0.75, 0.18], [0.38, op * 0.6, 0.26]]) {
    strokePts(g, rough(pts, w * af + 0.5 * u, r, closed), color, w * wf, of, closed);
  }
  if (grain && w >= 5 * u) {
    const dash = Array.from({ length: 14 }, () => [1, 2, 3, 2, 4, 6][Math.floor(r() * 6)] * u);
    strokePts(g, rough(pts, w * 0.2, r, closed), "#FFFFFF", w * 0.4, 0.35, closed, dash);
  }
}
function rot(pts, a, cx, cy) {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}
function hatch(g, poly, color, r, { spacing = 9 * u, angle = -35, w = 6 * u, op = 0.55 } = {}) {
  const a = (angle * Math.PI) / 180;
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const Pp = rot(poly, -a, cx, cy);
  const ys = Pp.map((p) => p[1]);
  const y1 = Math.max(...ys);
  g.save();
  g.globalAlpha *= op;
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = "round";
  g.beginPath();
  let y = Math.min(...ys) + spacing * 0.5;
  const c = Math.cos(a), s = Math.sin(a);
  const back = (x, yy) => [cx + (x - cx) * c - (yy - cy) * s, cy + (x - cx) * s + (yy - cy) * c];
  while (y < y1) {
    const xs = [];
    for (let i = 0; i < Pp.length; i++) {
      const [x0, y0] = Pp[i], [x1, yb] = Pp[(i + 1) % Pp.length];
      if ((y0 <= y && y < yb) || (yb <= y && y < y0)) xs.push(x0 + ((y - y0) * (x1 - x0)) / (yb - y0));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = xs[i] + rnd(r, 0, 3 * u), xb = xs[i + 1] - rnd(r, 0, 3 * u);
      if (xb - xa < 3 * u) continue;
      const yy = y + rnd(r, -1.2, 1.2) * u;
      const p0 = back(xa, yy), p1 = back(xb, yy + rnd(r, -2, 2) * u);
      g.moveTo(p0[0], p0[1]);
      g.lineTo(p1[0], p1[1]);
    }
    y += spacing * rnd(r, 0.8, 1.2);
  }
  g.stroke();
  g.restore();
}
function clipHalf(poly, nx, ny, d) {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const f = (p) => (p[0] - cx) * nx + (p[1] - cy) * ny - d;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
function shade(g, poly, color, r, { n = [0.6, 0.8], frac = 0.12, spacing = 7 * u, w = 4 * u, op = 0.4, angle = -50 } = {}) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const ext = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const c = clipHalf(poly, n[0], n[1], ext * frac);
  if (c.length >= 3) hatch(g, c, color, r, { spacing, angle, w, op });
}
function outline(g, poly, color, r, w = 4.5 * u, off = [2 * u, 1.5 * u], op = 0.9, closed = true) {
  crayon(g, poly.map(([x, y]) => [x + off[0], y + off[1]]), color, w, r, { closed, op });
}
const circle = (cx, cy, rr, n = 28) => Array.from({ length: n }, (_, i) => [cx + rr * Math.cos((2 * Math.PI * i) / n), cy + rr * Math.sin((2 * Math.PI * i) / n)]);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function rrect(x0, y0, x1, y1, r, n = 5) {
  const pts = [];
  for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + (90 * i) / n) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  return pts;
}
function cut(poly, r, j = 1.6 * u, step = 70 * u) {
  const D = densify(poly, step, true).slice(0, -1);
  return D.map(([x, y]) => [x + rnd(r, -j, j), y + rnd(r, -j, j)]);
}
function tr(pts, dx, dy, sc = 1, ang = 0, mirror = false) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return pts.map(([x, y]) => {
    if (mirror) x = -x;
    x *= sc;
    y *= sc;
    return [dx + x * c - y * s, dy + x * s + y * c];
  });
}

function sprite(key, w, h, draw, maxScale = 2) {
  let s = cache.get(key);
  if (s) return s;
  const sc = Math.min(window.devicePixelRatio || 1, maxScale);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * sc));
  c.height = Math.max(1, Math.ceil(h * sc));
  const g = c.getContext("2d");
  g.scale(sc, sc);
  const keep = SC;
  SC = sc;
  draw(g);
  SC = keep;
  s = { c, w, h };
  cache.set(key, s);
  return s;
}

const ARMS = {
  wave: [[[-20, -70], [-36, -50]], [[20, -70], [38, -98]]],
  cheer: [[[-20, -72], [-38, -104]], [[20, -72], [38, -104]]],
  point: [[[-20, -70], [-34, -48]], [[20, -70], [50, -74]]],
  draw: [[[-20, -72], [-40, -96]], [[20, -72], [42, -92]]],
};
export function puntjeSprite(pose) {
  const sc = 1.1 * u, w = 170 * sc, h = 190 * sc, ax = 85 * sc, ay = 175 * sc;
  const s = sprite(`puntje-${pose}`, w, h, (g) => {
    const r = rng(pose.length * 31 + 7);
    const T = (pts) => tr(pts, ax, ay, sc);
    for (const a of ARMS[pose]) {
      crayon(g, T(a), C.ink, 4.5 * sc, r, { grain: false });
      fillPts(g, circle(...T([a[1]])[0], 5 * sc, 12), C.ink);
    }
    paper(g, T([[-5.5, -13], [5.5, -13], [20, -42], [-20, -42]]), C.wood);
    fillPts(g, T([[0, 0], [-5.5, -13], [5.5, -13]]), C.ink);
    paper(g, T(rect(-20, -112, 20, -42)), C.yellow);
    fillPts(g, T(rect(-20, -112, -7, -42)), C.yellowD);
    fillPts(g, T(rect(7, -112, 20, -42)), C.yellowL);
    paper(g, T(rect(-21, -126, 21, -112)), "#B9BCC4", 0.5);
    strokePts(g, T([[-21, -121], [21, -121]]), "#8E929C", 1.6 * sc);
    paper(g, T(rrect(-20, -144, 20, -126, 7, 3)), C.pink, 0.5);
    const o = T([[0, 0], [-20, -42], [-20, -112], [-21, -112], [-21, -126], [-20, -137], [-13, -144], [13, -144], [20, -137], [21, -126], [21, -112], [20, -112], [20, -42]]);
    crayon(g, o, C.ink, 3.2 * sc, r, { closed: true, grain: false, op: 0.85 });
    crayon(g, T([[-20, -42], [20, -42]]), C.ink, 2.2 * sc, r, { grain: false, op: 0.8 });
    hatch(g, T(rect(7, -110, 19, -44)), C.yellowD, r, { spacing: 3.4 * sc, angle: -60, w: 2.2 * sc, op: 0.6 });
    for (const ex of [-13, 13]) fillPts(g, T([[ex, -72]]).flatMap(([x, y]) => circle(x, y, 4 * sc, 12)), "#F07C8C", 0.55);
    strokePts(g, T(Array.from({ length: 9 }, (_, i) => [-6 + (12 * i) / 8, -71 + 3.2 * Math.sin((Math.PI * i) / 8)])), C.ink, 2.2 * sc);
    for (const ex of [-7.6, 7.6]) fillPts(g, T(Array.from({ length: 28 }, (_, i) => [ex + 8.2 * Math.cos((i * Math.PI) / 14), -85 + 11 * Math.sin((i * Math.PI) / 14)])), "#FFFFFF");
    for (const ex of [-7.6, 7.6]) fillPts(g, T(Array.from({ length: 20 }, (_, i) => [ex + 2.6 + 4.4 * Math.cos((i * Math.PI) / 10), -84 + 6.6 * Math.sin((i * Math.PI) / 10)])), "#111111");
  });
  return { s, ax, ay };
}
