// De getekende Krabbel van de tekenpagina (../ipad/) als speler in de wereld.
// Testen zonder iPad: open de tekenpagina en dit spel in twee tabbladen op localhost. De tekenpagina
// stuurt de tekening over BroadcastChannel "krabbels" (zie shared/api.js daar) en bewaart de laatste
// in localStorage, zodat een spel dat later opent ze ook vindt. ?placeholder = altijd de oude Krabbel.
// De tekencode (stickers.js + wobbel.js) komt van de tekenpagina zelf (../ipad/shared/), zoals bij het Femto-spel.
//   maakKrabbelLokaal({ w, h, voetX, voetY, hoogte, onNieuw }) -> { sprite(S, staat) | null, wobbel }
const BRON = "../ipad/shared/";
const OPSLAG = "krabbels-laatste-wobbel";
const INKT = "#24367e";
const RAND = 7; // papierrand rond de tekening, px (gemiddeld; hij wiebelt tussen RAND - 2 en RAND + 3)
const WIT = "#fffdf6";

// Alles wat binnen de omtrek van de tekening ligt en geen kleur heeft, wordt wit papier (zoals krijtkrabbel.svg).
// Binnen = wat je niet bereikt door van de rand van het doek over lege pixels te kruipen. Openingen in de
// omtrek tot ~40% van de tekening gaan eerst dicht (sluiten, zie hieronder). Daarna krijgen de lijnen krijtkorrel.
function witVanBinnen(sprite, pixelR) {
  const R = Math.max(4, Math.round(Math.max(sprite.width, sprite.height) * 0.2)), m = R + 6, sw = sprite.width + 2 * m, sh = sprite.height + 2 * m;
  const uit = Object.assign(document.createElement("canvas"), { width: sw, height: sh });
  uit.box = { x0: sprite.box.x0 - m / pixelR, y0: sprite.box.y0 - m / pixelR, x1: sprite.box.x1 + m / pixelR, y1: sprite.box.y1 + m / pixelR };
  const g = uit.getContext("2d");
  g.drawImage(sprite, m, m);
  const a = g.getImageData(0, 0, sw, sh).data;
  g.clearRect(0, 0, sw, sh);
  const n = sw * sh, vol = new Uint8Array(n);
  for (let i = 0; i < n; i++) vol[i] = a[i * 4 + 3] > 40 ? 1 : 0;
  // Sluiten (morfologisch): de lijnen R px dikker maken, van de rand van het doek naar binnen kruipen,
  // en dat "buiten" daarna weer R px laten groeien. Zo gaan openingen tot ~2R dicht, en volgt het wit
  // toch de echte vorm (geen bolle bult over een deuk).
  const lijn = afstand(vol, sw, sh);
  const dik = new Uint8Array(n);
  for (let i = 0; i < n; i++) dik[i] = lijn[i] <= R ? 1 : 0;
  const buiten0 = new Uint8Array(n), stapel = [];
  const duw = (i) => { if (!buiten0[i] && !dik[i]) { buiten0[i] = 1; stapel.push(i); } };
  for (let x = 0; x < sw; x++) { duw(x); duw((sh - 1) * sw + x); }
  for (let y = 0; y < sh; y++) { duw(y * sw); duw(y * sw + sw - 1); }
  while (stapel.length) {
    const i = stapel.pop(), x = i % sw;
    if (x > 0) duw(i - 1);
    if (x < sw - 1) duw(i + 1);
    if (i >= sw) duw(i - sw);
    if (i < n - sw) duw(i + sw);
  }
  const vanBuiten = afstand(buiten0, sw, sh);
  const buiten = new Uint8Array(n);
  for (let i = 0; i < n; i++) buiten[i] = vanBuiten[i] <= R ? 1 : 0;
  // wit binnenin, de lijnen met korrel erop
  const wit = g.createImageData(sw, sh);
  for (let i = 0; i < n; i++) if (!buiten[i]) { wit.data[i * 4] = 255; wit.data[i * 4 + 1] = 253; wit.data[i * 4 + 2] = 246; wit.data[i * 4 + 3] = 255; }
  const lijnen = Object.assign(document.createElement("canvas"), { width: sw, height: sh });
  lijnen.box = uit.box;
  const lg = lijnen.getContext("2d");
  lg.drawImage(sprite, m, m);
  lg.globalCompositeOperation = "destination-out";
  lg.drawImage(korrel(sw, sh), 0, 0);
  g.putImageData(wit, 0, 0);
  return { wit: uit, lijnen }; // wit gaat onder de kleurvulling, de lijnen erboven (Wobbel.draw)
}
// afstand (chamfer 3-4, in px) van elke pixel tot de dichtstbijzijnde pixel waar bron[i] = 1
function afstand(bron, w, h) {
  const d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = bron[i] ? 0 : 1e9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3);
    if (y > 0) { v = Math.min(v, d[i - w] + 3); if (x > 0) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 3);
    if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); if (x > 0) v = Math.min(v, d[i + w - 1] + 4); }
    d[i] = v;
  }
  for (let i = 0; i < w * h; i++) d[i] /= 3;
  return d;
}
// krijtkorrel: losse puntjes en korte streepjes die een deel van de lijn weghalen
function korrel(w, h) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d");
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (w * h) / 9; i++) {
    g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.5})`;
    const x = r() * w, y = r() * h;
    if (r() < 0.8) g.fillRect(x, y, 1 + r() * 1.5, 1 + r() * 1.5);
    else { g.save(); g.translate(x, y); g.rotate(-0.6 + r() * 0.3); g.fillRect(0, 0, 3 + r() * 4, 1); g.restore(); }
  }
  return c;
}
// wiebelende papierrand: per hoek een iets andere dikte, ~8 keer per seconde een nieuwe (zoals de rest van de wereld)
const HOEKEN = 28;
const randVormen = [0, 1, 2].map((v) => {
  let s = 101 + v * 7919;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const ruw = Array.from({ length: HOEKEN }, () => r());
  return ruw.map((_, i) => RAND - 2 + 5 * (ruw[(i + HOEKEN - 1) % HOEKEN] + 2 * ruw[i] + ruw[(i + 1) % HOEKEN]) / 4); // wat gladgestreken
});

const laadScript = (src) => new Promise((ok, fout) => {
  const el = document.createElement("script");
  el.src = src; el.onload = ok; el.onerror = () => fout(new Error(src));
  document.head.appendChild(el);
});

export function maakKrabbelLokaal({ w, h, voetX, voetY, hoogte, onNieuw }) {
  const uit = new URLSearchParams(location.search).has("placeholder");
  const K = { wobbel: null, klaar: false, look: null, fase: 0, t: 0, pop: 1 };
  // twee doeken om en om: 3D ziet zo elk frame een nieuw beeld (needsUpdate)
  const doeken = [0, 1].map(() => Object.assign(document.createElement("canvas"), { width: w, height: h }));
  const los = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const lg = los.getContext("2d");
  let wissel = 0;

  function zet(wobbel, nieuw) {
    if (!wobbel || !Array.isArray(wobbel.strokes)) return;
    K.wobbel = wobbel; K.look = null;
    if (nieuw) { K.pop = 0; onNieuw?.(wobbel); }
  }

  if (!uit) {
    (async () => {
      try {
        if (!window.STICKERS) await laadScript(BRON + "stickers.js");
        if (!window.Wobbel) await laadScript(BRON + "wobbel.js");
        K.klaar = !!(window.STICKERS && window.Wobbel);
      } catch (e) { console.warn("Tekencode van de tekenpagina niet gevonden, placeholder:", e.message); }
    })();
    try { zet(JSON.parse(localStorage.getItem(OPSLAG) || "null"), false); } catch { /* geen opslag */ }
    if ("BroadcastChannel" in window) {
      new BroadcastChannel("krabbels").onmessage = (e) => { if (e.data?.type === "wobbel") zet(e.data.wobbel, true); };
    }
  }

  // staat: { lopen, lucht, ladder } -> doek met de Krabbel, voeten op (voetX, voetY); null = placeholder
  function sprite(S, staat) {
    const Wb = window.Wobbel;
    if (!K.klaar || !K.wobbel || !Wb) return null;
    try {
      const w0 = K.wobbel;
      if (!K.look) {
        const bounds = Wb.boundsOf(w0);
        const r = (hoogte * Wb.fitScale(bounds)) / Wb.heightOf(w0);
        const minLine = 2.2 / r;
        K.look = { r, minLine, gait: Wb.gaitOf(w0), anim: Wb.makeAnim(), sprite: false };
        const sp = Wb.makeSprite(w0, r * 2, minLine);
        if (sp) { const d = witVanBinnen(sp, r * 2); K.look.sprite = d.lijnen; K.look.wit = d.wit; }
      }
      const L = K.look;
      const dt = Math.min(0.1, Math.max(0, S.t - K.t)); K.t = S.t;
      Wb.updateAnim(L.anim, dt, true);
      K.pop = Math.min(1, K.pop + dt / 0.6);
      const o = {
        x: voetX, y: voetY - RAND, r: L.r, sprite: L.sprite, dir: 1, minLine: L.minLine, ink: INKT,
        phase: K.fase, moving: 0, bob: 0, sx: 1, sy: 1,
        blink: L.anim.blink, lookX: L.anim.lookX, lookY: L.anim.lookY,
      };
      if (staat.lopen) {
        K.fase += dt * L.gait.stepHz * Math.PI * 2;
        o.moving = 1;
        o.bob = -Math.abs(Math.sin(K.fase)) * L.gait.bounce;
        o.sy = 1 + Math.cos(K.fase * 2) * L.gait.squash;
        o.lookX = 0.6; // kijkt waar hij heen loopt (het doek wordt gespiegeld bij links)
      }
      if (staat.ladder) { K.fase += dt * 7; o.moving = 0.6; o.lookY = -0.5; }
      else if (staat.lucht) { o.sy = 1.12; o.moving = 0.4; }
      // net binnen: plopt erin
      if (K.pop < 1) { const p = K.pop, v = 1 - Math.exp(-7 * p) * Math.cos(11 * p); o.sy *= v; }
      o.sx = 2 - o.sy;

      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.clearRect(0, 0, w, h);
      if (L.wit) { // het witte binnenste, op dezelfde plek als de tekening (zie Wobbel.draw), onder de kleurvulling
        const benen = (w0.stickers || []).find((s) => window.STICKERS[s.type]?.kind === "legs");
        const bodyY = -(benen ? window.STICKERS[benen.type].height : 0) - 1 + o.bob, b = L.wit.box;
        lg.save();
        lg.translate(o.x, o.y); lg.scale(o.r * o.sx, o.r * o.sy);
        lg.drawImage(L.wit, b.x0, bodyY + b.y0, b.x1 - b.x0, b.y1 - b.y0);
        lg.restore();
      }
      Wb.draw(lg, w0, o);
      // papierrand: de tekening rondom verschoven in wit eronder, zoals de andere knipsels in de wereld
      const doek = doeken[wissel ^= 1], g = doek.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, w, h);
      const vorm = randVormen[[0, 1, 2, 1][Math.floor(S.t * 8) % 4]];
      for (let i = 0; i < HOEKEN; i++) {
        const a = (i / HOEKEN) * Math.PI * 2;
        g.drawImage(los, Math.cos(a) * vorm[i], Math.sin(a) * vorm[i]);
      }
      g.globalCompositeOperation = "source-in";
      g.fillStyle = WIT; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "source-over";
      g.drawImage(los, 0, 0);
      return doek;
    } catch (e) {
      console.warn("Krabbel tekenen mislukt, placeholder:", e);
      K.wobbel = null;
      return null;
    }
  }

  return { sprite, get wobbel() { return K.wobbel; } };
}
