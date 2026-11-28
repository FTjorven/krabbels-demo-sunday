// The animations shared by both silhouet-labs: the pictogram timelines (same as rig.js in the
// animatie-lab) and Puntje's animations translated to a figure with legs. ITEMS = what the lab shows.
// --- poses (same as rig.js) ----------------------------------------------------------------
const P = (o) => ({ b: 0, n: 0, sR: 0, eR: 0, sL: 0, eL: 0, hR: 0, kR: 0, hL: 0, kL: 0, lift: 0, ...o });
const STAND = P({ sR: -65, eR: -10, sL: 65, eL: 10, hR: 10, hL: -10 });
const WIDE = (a) => P({ sR: a, sL: a, hR: 12, hL: -12 });
const UP = (s, e) => P({ sR: s, eR: e, sL: -s, eL: -e, hR: 10, hL: -10 });
const SQUAT = (h, k, arms = -50, el = -30) => P({ sR: arms, eR: el, sL: -arms, eL: -el, hR: h, kR: -k, hL: -h, kL: k });

const TIMELINES = {
  verbinden: (a = 0) => Math.abs(a) < 3
    ? { dur: 2.8, hold: [0.42, 0.84], keys: [[0, STAND], [0.12, STAND], [0.34, WIDE(6)], [0.42, WIDE(0)], [0.84, WIDE(0)], [1, STAND]] }
    : { dur: 3.2, hold: [0.52, 0.86], keys: [[0, STAND], [0.1, STAND], [0.3, WIDE(0)], [0.36, WIDE(0)], [0.48, WIDE(a * 1.12)], [0.54, WIDE(a)], [0.86, WIDE(a)], [1, STAND]] },
  ladder: () => ({ dur: 2.8, hold: [0.46, 0.84], keys: [[0, STAND], [0.12, STAND], [0.28, UP(28, 28)], [0.4, UP(66, 16)], [0.47, UP(60, 20)], [0.84, UP(60, 20)], [1, STAND]] }),
  springen: () => ({
    dur: 2.4, hold: null,
    keys: [
      [0, STAND], [0.12, STAND],
      [0.3, SQUAT(32, 66, -55, -35)],
      [0.4, P({ sR: 40, eR: 10, sL: -40, eL: -10, hR: 6, kR: -6, hL: -6, kL: 6, lift: 70 })],
      [0.52, P({ sR: 62, eR: 15, sL: -62, eL: -15, hR: 18, kR: -34, hL: -18, kL: 34, lift: 150 })],
      [0.66, P({ sR: 20, eR: 0, sL: -20, eL: 0, hR: 8, kR: -10, hL: -8, kL: 10, lift: 40 })],
      [0.74, SQUAT(26, 52, -20, -10)],
      [0.84, SQUAT(10, 14, -55, -12)],
      [0.92, STAND],
    ],
  }),
  bukken: () => ({
    dur: 2.8, hold: [0.44, 0.82],
    keys: [[0, STAND], [0.12, STAND], [0.3, SQUAT(48, 92, -30, -12)], [0.4, SQUAT(64, 122, -18, -16)], [0.46, SQUAT(60, 115, -20, -15)], [0.82, SQUAT(60, 115, -20, -15)], [0.94, SQUAT(8, 14, -60, -10)], [1, STAND]],
  }),
};
const DUO_TL = (a = 0) => {
  const reachA = P({ sR: -40, sL: 30, hR: 10, hL: -10 }), reachB = P({ sR: -30, sL: 40, hR: 10, hL: -10 });
  const handA = P({ sR: -30, sL: a, hR: 12, hL: -12 }), handB = P({ sR: a, sL: 30, hR: 12, hL: -12 });
  return { dur: 3, hold: [0.5, 0.84], keys: [[0, [STAND, STAND]], [0.12, [STAND, STAND]], [0.32, [reachA, reachB]], [0.44, [P({ sR: -26, sL: a + 4, hR: 12, hL: -12 }), P({ sR: a + 4, sL: 26, hR: 12, hL: -12 })]], [0.5, [handA, handB]], [0.84, [handA, handB]], [1, [STAND, STAND]]] };
};

// Monotone cubic through the keys, per channel, looping (as rig.js).
function curve(ks, u, ch) {
  const n = ks.length, at = (j) => { const w = Math.floor(j / n); const [x, v] = ks[((j % n) + n) % n]; return [x + w, v[ch]]; };
  let i = n - 1;
  for (let k = 0; k < n; k++) if (ks[k][0] > u) { i = k - 1; break; }
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
  const slope = (a, b) => (b[1] - a[1]) / (b[0] - a[0] || 1);
  const tan = (a, b, c) => {
    const d0 = slope(a, b), d1 = slope(b, c), h0 = b[0] - a[0], h1 = c[0] - b[0];
    return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  };
  const h = p2[0] - p1[0] || 1, f = Math.min(1, Math.max(0, (u - p1[0]) / h));
  const m1 = tan(p0, p1, p2) * h, m2 = tan(p1, p2, p3) * h, f2 = f * f, f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * p1[1] + (f3 - 2 * f2 + f) * m1 + (-2 * f3 + 3 * f2) * p2[1] + (f3 - f2) * m2;
}
function rawPose(tl, t, pick) {
  const get = (v) => (pick == null ? v : v[pick]);
  const ks = tl.keys.map(([u, v]) => [u, get(v)]);
  const u = (((t / tl.dur) % 1) + 1) % 1, r = {};
  for (const ch in ks[0][1]) r[ch] = curve(ks, u, ch);
  if (tl.hold && u > tl.hold[0] && u < tl.hold[1]) { // breathing while a pose is held
    const w = Math.sin(((u - tl.hold[0]) / (tl.hold[1] - tl.hold[0])) * Math.PI) ** 2;
    const s = Math.sin(t * 2.6) * w;
    r.sR += s * 2.2; r.sL -= s * 2.2; r.eR += s * 1.5; r.eL -= s * 1.5;
    r.lift += (0.5 - 0.5 * Math.cos(t * 5.2)) * 4 * w;
  }
  return r;
}
// follow-through: forearms trail the upper arms, the head trails the body, a stretch when moving fast
function poseAt(tl, t, pick = null) {
  const now = rawPose(tl, t, pick), late = rawPose(tl, t - 0.07, pick), e = 0.03;
  const vLift = (rawPose(tl, t + e, pick).lift - rawPose(tl, t - e, pick).lift) / (2 * e);
  return {
    ...now,
    eR: late.eR + (late.sR - now.sR) * 0.35, eL: late.eL + (late.sL - now.sL) * 0.35,
    head: Math.max(-14, Math.min(14, (now.lift - late.lift) * 0.3)),
    stretch: Math.min(0.08, Math.abs(vLift) * 0.00008),
  };
}

// --- Puntje's animations, for a figure with legs -----------------------------------------
const tl = (dur, keys, hold = null) => ({ dur, keys: keys.map(([u, o]) => [u, P(o)]), hold });
const S0 = { ...STAND };
const bob = (t, amp, speed) => Math.sin(t * speed) * amp;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BEW = {};
BEW.rust = { dur: 4.4, use: "Altijd als hij niets anders doet", f: (t) => {
  const u = (t / 4.4) * Math.PI * 2, br = 0.5 - 0.5 * Math.cos(t * 2.86);
  return { ...STAND, b: Math.sin(u) * 1.6, n: Math.sin(u + 0.6) * 6, x: Math.sin(u) * 4, hR: 10 + Math.sin(u) * 1.5, hL: -10 + Math.sin(u) * 1.5,
    sR: -65 + br * 3, sL: 65 - br * 3, eR: -10 - br * 3, eL: 10 + br * 3, stretch: br * 0.012, head: 0, lift: 0 };
} };
BEW.zwaaien = { dur: 1.2, use: "Hallo / tot ziens", f: (t) => {
  const w = Math.sin((t / 1.2) * Math.PI * 4);
  return { ...STAND, sR: 62, eR: 25 + w * 35, b: -2 + w * 1.5, n: -4 + w * 3, hR: 12, hL: -9 };
} };
BEW.wenken = { dur: 1.4, use: "Kom hier", f: (t) => {
  const ph = (t / 0.7) * Math.PI * 2;
  return { ...STAND, sR: 22 + Math.sin(ph) * 32, eR: 70 + Math.cos(ph) * 58, b: -3 + Math.sin(ph) * 1.5, n: 5 };
} };
{
  const point = { sR: 8, eR: 4, sL: 45, eL: 90, b: -6, n: -7, hR: 14, hL: -8 };
  const T = tl(2.6, [[0, S0], [0.12, S0], [0.28, point], [0.34, { ...point, sR: 4 }], [0.74, { ...point, sR: 4 }], [0.88, S0]], [0.34, 0.74]);
  BEW.wijzen = { T, dur: 2.6, use: "Kijk daar (hand in de zij, wijst)", f: (t) => {
    const p = poseAt(T, t), u = t / 2.6;
    const poke = u > 0.36 && u < 0.72 ? Math.max(0, Math.sin(((u - 0.36) / 0.36) * Math.PI * 6)) : 0;
    return { ...p, sR: p.sR + poke * 4, eR: p.eR - poke * 6, b: p.b - poke * 1.5 };
  } };
}
BEW.knikken = { dur: 1.6, use: "Kijkt mee terwijl je tekent", f: (t) => {
  const n = Math.max(0, Math.sin((t / 1.6) * Math.PI * 4));
  return { ...STAND, sR: -60, sL: 60, head: n * 12, n: Math.sin(t * 2) * 4, b: n * 1.5, hR: 10 + n * 3, kR: -n * 6, hL: -10 - n * 3, kL: n * 6 };
} };
{
  const T = tl(2.4, [[0, S0], [0.2, { sR: 0, eR: 0, sL: 0, eL: 0, hR: 12, hL: -12 }], [0.8, { sR: 0, eR: 0, sL: 0, eL: 0, hR: 12, hL: -12 }], [0.95, S0]], [0.2, 0.8]);
  BEW["armen wijd"] = { T, dur: 2.4, use: "Doet voor (brug)", f: (t) => poseAt(T, t) };
}
{
  const up = { sR: 84, eR: 0, sL: -84, eL: 0, hR: 9, hL: -9, lift: 10 };
  const T = tl(2.4, [[0, S0], [0.22, up], [0.8, up], [0.95, S0]], [0.22, 0.8]);
  BEW["armen omhoog"] = { T, dur: 2.4, use: "Doet voor (ladder)", f: (t) => poseAt(T, t) };
}
{
  const T = tl(1.8, [
    [0, S0],
    [0.16, SQUAT(30, 62, -30, -40)], // dips down
    [0.28, { sR: 70, sL: -70, hR: 4, hL: -4, lift: 70 }], // shoots up, stretched
    [0.46, { sR: 82, eR: 6, sL: -82, eL: -6, hR: 18, kR: -36, hL: -18, kL: 36, lift: 190 }], // top, knees tucked
    [0.7, { sR: -30, eR: -10, sL: 30, eL: 10, hR: 10, kR: -6, hL: -10, kL: 6, lift: 24 }],
    [0.8, SQUAT(24, 48, -40, -20)], // lands
    [0.92, S0],
  ]);
  BEW.springen = { T, dur: 1.8, use: "Doet voor (springen)", f: (t) => poseAt(T, t) };
}
{
  const duck = SQUAT(58, 112, 74, 104);
  const T = tl(2.6, [[0, S0], [0.14, { ...S0, sR: -22, sL: 22 }], [0.3, duck], [0.76, duck], [0.88, { ...S0, lift: 14 }], [1, S0]]);
  BEW.bukken = { T, dur: 2.6, use: "Doet voor (bukken), handen op het hoofd", f: (t) => {
    const p = poseAt(T, t), u = t / 2.6;
    const bar = clamp(Math.min((u - 0.27) / 0.06, (0.8 - u) / 0.06), 0, 1);
    return { ...p, x: u > 0.32 && u < 0.76 ? Math.sin(t * 30) * 1.2 : 0, fx: bar > 0 ? [["balk", bar]] : [] };
  } };
}
BEW.juichen = { dur: 1, use: "Gelukt!", f: (t) => {
  const b = Math.abs(Math.sin((t % 1) * Math.PI * 2));
  return { ...STAND, lift: b * 46, sR: 70 + b * 15, sL: -70 - b * 15, eR: -10 + b * 20, eL: 10 - b * 20,
    hR: 10 + b * 8, kR: -b * 22, hL: -10 - b * 8, kL: b * 22, n: Math.sin(t * Math.PI * 2) * 4, stretch: b * 0.04 };
} };
BEW.dansje = { dur: 1.6, use: "Dansje als het lukt", f: (t) => {
  const u = t / 1.6, s = Math.sin(u * Math.PI * 2), c = Math.sin(u * Math.PI * 4), r = Math.max(0, c), l = Math.max(0, -c);
  const turn = u > 0.4 && u < 0.6 ? Math.cos(((u - 0.4) / 0.2) * Math.PI * 2) : 1;
  return { ...STAND, b: s * 8, x: s * 18, turn, sR: 40 + c * 30, sL: -40 + c * 30, eR: 30, eL: -30, n: -s * 6,
    hR: 10 + r * 26, kR: -r * 52, hL: -10 - l * 26, kL: l * 52, lift: 4 + Math.abs(c) * 12 };
} };
{
  const shrug = { sR: 20, eR: 72, sL: -20, eL: -72, hR: 12, kR: -14, hL: -12, kL: 14, n: 9 };
  const T = tl(2.4, [[0, S0], [0.15, shrug], [0.45, shrug], [0.6, { ...S0, n: 4 }], [1, S0]], [0.15, 0.45]);
  BEW.oei = { T, dur: 2.4, use: "Lukt niet meteen (nog eens!)", f: (t) => {
    const p = poseAt(T, t), u = t / 2.4;
    const tap = u > 0.6 ? Math.max(0, Math.sin(t * 16)) : 0; // impatient foot
    return { ...p, hR: p.hR + tap * 5, kR: p.kR - tap * 14 };
  } };
}
BEW.tikken = { dur: 1.4, use: "Tikt tegen het glas (te lang niets)", f: (t) => {
  const u = (t / 0.7) % 1, k = Math.max(0, Math.sin(u * Math.PI * 2));
  return { ...STAND, b: -4 + k * 3, sR: 12 + k * 14, eR: 42 - k * 42, n: -4, fx: k > 0.9 ? [["klop", (u % 0.5) * 2]] : [] };
} };
{
  const bow = { b: -26, n: -12, sR: -110, eR: -62, sL: -28, eL: -22, hR: 20, kR: -8, hL: -6, kL: 2 };
  const T = tl(3.2, [[0, S0], [0.16, { ...S0, b: 4 }], [0.36, bow], [0.7, bow], [0.86, S0], [1, S0]], [0.36, 0.7]);
  BEW.buigen = { T, dur: 3.2, use: "Eindscherm: een theatrale buiging", f: (t) => poseAt(T, t) };
}
BEW.lopen = { dur: 0.9, use: "Extra: stapt op de plek (voor de game)", f: (t) => {
  const c = Math.sin((t / 0.9) * Math.PI * 2), r = Math.max(0, c), l = Math.max(0, -c);
  return { ...STAND, b: c * 2, n: -c * 2, lift: Math.abs(c) * 8, hR: 10 + r * 22, kR: -r * 46, hL: -10 - l * 22, kL: l * 46,
    sR: -65 + l * 14, eR: -10 + l * 20, sL: 65 - r * 14, eL: 10 - r * 20 };
} };

// --- the items -----------------------------------------------------------------------------
const ITEMS = [];
const PICTO = [
  { name: "brug (vlak)", g: "verbinden", angle: 0, use: "Bordje bij een brug: armen wijd" },
  { name: "helling omhoog", g: "verbinden", angle: 17.5, use: "Bordje bij een helling omhoog: armen schuin" },
  { name: "helling omlaag", g: "verbinden", angle: -17.5, use: "Bordje bij een helling omlaag: armen schuin" },
  { name: "hand in hand", g: "duo", angle: 0, use: "Bordje bij een samen-brug (duo)" },
  { name: "ladder", g: "ladder", angle: 0, use: "Bordje bij een ladder: armen omhoog" },
  { name: "springen", g: "springen", angle: 0, use: "Bordje bij een blok: springen" },
  { name: "bukken", g: "bukken", angle: 0, use: "Bordje bij een balk: bukken" },
];
for (const p of PICTO) {
  if (p.g === "duo") {
    const T = DUO_TL(0);
    ITEMS.push({ set: "picto", name: p.name, use: p.use, dur: T.dur, T, figs: (t) => [[poseAt(T, t, 0), -1], [poseAt(T, t, 1), 1]] });
  } else {
    const T = TIMELINES[p.g](p.angle);
    ITEMS.push({ set: "picto", name: p.name, use: p.use, dur: T.dur, T, bar: p.g === "bukken", figs: (t) => [[poseAt(T, t), 0]] });
  }
}
// the main poses ("hoofdstanden") of a loop: the keys of its timeline, or a few telling moments
const keyTimes = (T) => {
  const out = [];
  let prev = null;
  for (const [u, v] of T.keys) { const j = JSON.stringify(v); if (j !== prev && u < 1) out.push(+(u * T.dur).toFixed(3)); prev = j; }
  return out;
};
const SAMPLES = {
  rust: [0, 1.1, 2.2, 3.3], zwaaien: [0.15, 0.45], wenken: [0, 0.175, 0.35, 0.525], knikken: [0, 0.2],
  juichen: [0, 0.25], dansje: [0, 0.2, 0.4, 0.6, 0.8, 1.2], tikken: [0, 0.175], lopen: [0, 0.225, 0.45, 0.675],
};
for (const [name, a] of Object.entries(BEW)) ITEMS.push({ set: "puntje", name, use: a.use, dur: a.dur, keys: a.T ? keyTimes(a.T) : SAMPLES[name], figs: (t) => [[a.f(t % a.dur), 0]] });
for (const it of ITEMS) if (!it.keys) it.keys = keyTimes(it.T);

export { ITEMS };
