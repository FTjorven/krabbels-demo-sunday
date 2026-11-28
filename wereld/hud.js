// Spel-HUD uit gameui-final.svg (Figma): voortgang over de 5 levels in het midden, timer + beste tijd rechtsboven.
// De papieren stukken (kaart, balk, bolletjes, gezicht) zijn uitgeknipt als PNG in assets/hud/; wat beweegt
// (vulling, vinkjes, ogen, klokvlak, cijfers, kroon) wordt hier live getekend, in ontwerp-coördinaten (1920 × 1080).
//   maakHud(wereld, eindX) -> { update(S, dt), reset() }
import { GLYPHS } from "./hud-cijfers.js";

const NS = "http://www.w3.org/2000/svg";
const NAVY = "#24367E", ORANJE = "#FF821C", PERZIK = "#FFD8B0", GOUD = "#FFC93C", OOG = "#4A4A4F";
const NODES = [681.6, 822.3, 962.6, 1102.4, 1242.2], NY = 77;   // bolletjes op de balk
const KLOK = [1633.64, 112], KR = 41;                            // middelpunt en straal van het klokvlak
const BEST_KEY = "krabbels-beste-tijd";

const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const img = (href, x, y, w, h, parent) => el("image", { href: "assets/hud/" + href, x, y, width: w, height: h }, parent);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// veertje dat even voorbij schiet (0 -> 1)
const veer = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(10 * t));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const lees = () => { try { const v = parseFloat(localStorage.getItem(BEST_KEY)); return v > 0 ? v : null; } catch { return null; } };
const bewaar = (v) => { try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* geen opslag: alleen voor deze keer */ } };

// dikke cijfers als paden; anker = rechterkant
function cijfers(g, tekst, rechts, basis, kap, vul, rand = 0) {
  g.replaceChildren();
  const sc = kap / 1424;
  const breed = [...tekst].reduce((s, c) => s + GLYPHS[c][0], 0) * sc;
  const laag = (fill, stroke) => {
    const l = el("g", { transform: `translate(${rechts - breed} ${basis}) scale(${sc} ${-sc})`, fill }, g);
    if (stroke) Object.assign(l.style, { stroke, strokeWidth: (rand * 2) / sc, strokeLinejoin: "round" });
    let a = 0;
    for (const c of tekst) { el("path", { d: GLYPHS[c][1], transform: `translate(${a} 0)` }, l); a += GLYPHS[c][0]; }
  };
  if (rand) laag(NAVY, NAVY);
  laag(vul);
  return breed;
}

export function maakHud(wereld, eindX) {
  // twee losse SVG's (midden boven en rechtsboven) met de coördinaten van het ontwerp als viewBox
  const hudEl = document.getElementById("hud");
  const svgV = el("svg", { id: "hud-voortgang", viewBox: "620 20 680 120", "aria-hidden": "true" }, hudEl);
  const svgT = el("svg", { id: "hud-tijd", viewBox: "1525 15 380 200", "aria-hidden": "true" }, hudEl);
  const defs = el("defs", {}, svgV);
  const arcering = el("pattern", { id: "hud-arcering", width: 7.2, height: 7.2, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { width: 7.2, height: 7.2, fill: PERZIK }, arcering);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 7.2, stroke: ORANJE, "stroke-width": 3, opacity: 0.8 }, arcering);
  const knip = el("rect", { x: 600, y: 0, width: 0, height: 140 }, el("clipPath", { id: "hud-vulling" }, defs));

  // ---------------------------------------------------------------- voortgang
  const vg = el("g", {}, svgV);
  img("balk-grijs.png", 640, 40, 640, 80, vg);
  img("balk-oranje.png", 640, 40, 640, 80, vg).setAttribute("clip-path", "url(#hud-vulling)");
  const bollen = NODES.map((x) => {
    const g = el("g", { transform: `translate(${x} ${NY})` }, vg);
    img("bol-grijs.png", -45.4, -44.6, 90, 90, g);
    const aan = el("g", { opacity: 0 }, g);
    img("bol-oranje.png", -45.6, -45, 90, 90, aan);
    const vink = el("path", { d: "M-13.2 1.2L-4.8 9.6L12 -8.6", fill: "none", stroke: "#fff", "stroke-width": 8.4, "stroke-linecap": "round", "stroke-linejoin": "round", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 }, aan);
    return { aan, vink, t: -1 }; // t: seconden sinds het vinkje kwam (-1 = nog niet)
  });
  const gezicht = el("g", {}, vg);
  const gezichtBinnen = el("g", {}, gezicht);
  img("gezicht.png", -50.6, -50.5, 100, 100, gezichtBinnen);
  const ogen = el("g", { transform: "translate(0 -8.7)" }, gezichtBinnen);
  const pupillen = [-13.3, 13.1].map((ox) => {
    el("circle", { cx: ox, cy: 0, r: 9.7, fill: "#fff", stroke: OOG, "stroke-width": 3.1 }, ogen);
    const p = el("g", {}, ogen);
    el("circle", { cx: ox, cy: 0, r: 5.4, fill: OOG }, p);
    el("circle", { cx: ox + 3.1, cy: -1.8, r: 1.7, fill: "#fff" }, p);
    return p;
  });

  // ---------------------------------------------------------------- tijdkaart
  const tk = el("g", {}, svgT);
  img("kaart.png", 1530, 22, 370, 190, tk);
  const wig = el("path", { fill: "url(#hud-arcering)", stroke: ORANJE, "stroke-width": 3.5, "stroke-linejoin": "round" }, tk);
  const ring = el("circle", { cx: KLOK[0], cy: KLOK[1], r: KR, fill: "none", stroke: ORANJE, "stroke-width": 5, opacity: 0 }, tk);
  el("circle", { cx: KLOK[0], cy: KLOK[1], r: 7, fill: NAVY }, tk);
  const tijdG = el("g", {}, tk);
  const tijd = el("g", {}, tijdG);
  const kroon = el("g", { transform: "translate(1736.4 145)" }, tk);
  el("path", { d: "M-21.4 13V-11.4L-10.7 0.8L0 -16L10.7 0.8L21.3 -11.4V13Z", fill: GOUD, stroke: NAVY, "stroke-width": 5.1, "stroke-linejoin": "round" }, kroon);
  const bestG = el("g", {}, tk);
  const best = el("g", {}, bestG);

  // ---------------------------------------------------------------- staat
  const LEVELS = wereld.levels.map((l) => l.x);
  let H;
  function reset() {
    H = {
      level: -2, vul: 600, vanX: NODES[0], naarX: NODES[0], hop: 1, // hop: 0..1 tijdens het springen naar een ander bolletje
      klaar: false, klaarT: 0, tijd: 0, loopt: false, vanafBegin: false, laatsteSec: -1, secPop: 9, minPop: 9,
      best: lees(), bestPop: 9, toon: 0, kijk: 0, knipper: 2 + Math.random() * 2,
    };
    bollen.forEach((b) => { b.t = -1; });
    cijfers(best, H.best ? mmss(H.best) : "-:--", 1848, 157.5, 27, GOUD, 3);
  }
  reset();

  function levelVan(S) {
    if (S.eind || S.deur) return LEVELS.length; // door de deur: alles gehaald
    let k = -1;
    LEVELS.forEach((x, i) => { if (S.x >= x) k = i; });
    return k;
  }

  function update(S, dt) {
    const k = levelVan(S);
    if (k !== H.level) {
      const vorig = H.level;
      if (vorig === -2) { // eerste beeld: zonder animatie op zijn plek (ook bij ?level=3)
        bollen.forEach((b, i) => { if (i < Math.min(k, 5)) b.t = 9; });
        H.vanX = H.naarX = NODES[clamp(k, 0, 4)];
        H.vanafBegin = k <= 0;
      } else {
        bollen.forEach((b, i) => { if (i < k && b.t < 0) b.t = -0.25 * (i - Math.max(0, vorig)); else if (i >= k) b.t = -1; });
        H.vanX = gezichtX(); H.naarX = NODES[clamp(k, 0, 4)]; H.hop = 0;
      }
      if (k === 0 && vorig === -1) { H.tijd = 0; H.vanafBegin = true; }
      if (k >= LEVELS.length && !H.klaar) klaar();
      if (k < LEVELS.length) H.klaar = false;
      H.level = k;
    }
    // echte tijd (de spel-dt is begrensd op 33 ms); een verborgen tabblad telt niet mee
    const nu = performance.now() / 1000, echt = H.nu ? Math.min(0.5, nu - H.nu) : dt;
    H.nu = nu;
    H.loopt = k >= 0 && !H.klaar && !S.overview;
    if (H.loopt) H.tijd += echt;

    // in beeld komen zodra level 1 begint
    H.toon += ((k >= 0 ? 1 : 0) - H.toon) * Math.min(1, dt * 5);
    vg.setAttribute("transform", `translate(0 ${(1 - H.toon) * -170})`);
    tk.setAttribute("transform", `translate(${(1 - H.toon) * 460} 0)`);

    // oranje vulling: hele stukken tot het huidige level, daarna hoe ver je in dit level bent
    let doel = NODES[0] - 40;
    if (k >= 0) {
      const i = Math.min(k, 4);
      const tot = k + 1 < LEVELS.length ? LEVELS[k + 1] : eindX;
      const frac = k < 4 ? clamp((S.x - LEVELS[k]) / (tot - LEVELS[k])) : 0;
      doel = k >= 4 ? NODES[4] : NODES[i] + frac * (NODES[i + 1] - NODES[i]);
    }
    H.vul += (doel - H.vul) * Math.min(1, dt * 6);
    knip.setAttribute("width", Math.max(0, H.vul - 600));

    // bolletjes: oranje erin met een veertje, dan het vinkje tekenen
    for (const b of bollen) {
      if (b.t === -1) { b.aan.setAttribute("opacity", 0); continue; }
      b.t += dt;
      const t = Math.max(0, b.t);
      const s = b.t < 0 ? 0 : 0.2 + 0.8 * veer(t * 2.2);
      b.aan.setAttribute("opacity", b.t < 0 ? 0 : 1);
      b.aan.setAttribute("transform", `scale(${s})`);
      b.vink.setAttribute("stroke-dashoffset", 1 - clamp((t - 0.15) / 0.25));
    }

    // gezicht: springt van bolletje naar bolletje, wipt zachtjes, kijkt mee met de Krabbel
    if (H.hop < 1) H.hop = Math.min(1, H.hop + dt / 0.55);
    const u = H.hop, x = gezichtX();
    let dy = -46 * Math.sin(Math.PI * u), sx = 1, sy = 1, draai = (u < 1 ? Math.sin(Math.PI * u) * 14 : 0);
    if (u < 1 && u > 0.85) { const q = (u - 0.85) / 0.15; sx = 1 + 0.18 * Math.sin(Math.PI * q); sy = 1 - 0.16 * Math.sin(Math.PI * q); }
    if (H.klaar) { // gehaald: blije sprongetjes
      H.klaarT += dt;
      const f = (H.klaarT * 2.2) % 1;
      dy = -26 * Math.sin(Math.PI * f); draai = Math.sin(H.klaarT * 7) * 8;
    } else if (u >= 1) dy = Math.sin(S.t * 3) * 2;
    gezicht.setAttribute("transform", `translate(${x} ${NY + dy}) rotate(${draai})`);
    gezichtBinnen.setAttribute("transform", `translate(0 ${50 * (1 - sy)}) scale(${sx} ${sy})`);
    const kijkDoel = H.klaar ? 0 : clamp(S.vx / 250, -1, 1) || (S.face || 1) * 0.35;
    H.kijk += (kijkDoel - H.kijk) * Math.min(1, dt * 8);
    H.knipper -= dt;
    if (H.knipper < -0.14) H.knipper = 2.5 + Math.random() * 3;
    const dicht = H.knipper < 0 ? 0.12 : 1;
    pupillen.forEach((p) => p.setAttribute("transform", `translate(${1.35 + H.kijk * 2.6} ${2 - (H.klaar ? 2 : 0)})`));
    ogen.setAttribute("transform", `translate(0 -8.7) scale(1 ${dicht})`);

    // klok: de wig loopt elke minuut rond
    const sec = Math.floor(H.tijd);
    if (sec !== H.laatsteSec) {
      if (H.laatsteSec >= 0 && sec > H.laatsteSec) { H.secPop = 0; if (sec % 60 === 0) H.minPop = 0; }
      H.laatsteSec = sec;
      cijfers(tijd, mmss(H.tijd), 1847, 115, 48, NAVY);
    }
    wig.setAttribute("d", wigPad((H.tijd % 60) / 60));
    H.secPop += dt; H.minPop += dt;
    const p = 1 + 0.07 * Math.max(0, 1 - H.secPop / 0.18);
    tijdG.setAttribute("transform", `translate(1847 115) scale(${p}) translate(-1847 -115)`);
    ring.setAttribute("opacity", Math.max(0, 1 - H.minPop / 0.6));
    ring.setAttribute("r", KR + H.minPop * 30);

    // nieuw record: kroon en beste tijd springen op
    H.bestPop += dt;
    const bp = H.bestPop < 1.2 ? veer(H.bestPop * 1.6) : 1;
    const bs = H.bestPop < 1.2 ? 0.4 + 0.6 * bp : 1;
    bestG.setAttribute("transform", `translate(1812 145) scale(${bs}) translate(-1812 -145)`);
    const kw = H.bestPop < 1.5 ? Math.sin(H.bestPop * 18) * 16 * (1 - H.bestPop / 1.5) : 0;
    kroon.setAttribute("transform", `translate(1736.4 145) rotate(${kw}) scale(${H.bestPop < 1.2 ? 0.6 + 0.4 * bp : 1})`);
  }

  function klaar() {
    H.klaar = true; H.klaarT = 0;
    if (H.vanafBegin && (!H.best || H.tijd < H.best)) {
      H.best = H.tijd; bewaar(H.tijd); H.bestPop = 0;
      cijfers(best, mmss(H.best), 1848, 157.5, 27, GOUD, 3);
    }
  }
  function gezichtX() {
    const u = H.hop < 1 ? 1 - Math.pow(1 - H.hop, 2) : 1;
    return H.vanX + (H.naarX - H.vanX) * u;
  }
  function wigPad(f) {
    const [cx, cy] = KLOK;
    if (f <= 0.001) return "";
    if (f >= 0.999) return `M${cx} ${cy - KR}A${KR} ${KR} 0 1 1 ${cx - 0.01} ${cy - KR}Z`;
    const a = f * Math.PI * 2, x = cx + Math.sin(a) * KR, y = cy - Math.cos(a) * KR;
    return `M${cx} ${cy}V${cy - KR}A${KR} ${KR} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}Z`;
  }

  return { update, reset };
}
