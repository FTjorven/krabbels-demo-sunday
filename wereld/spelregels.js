// De gameplay van het Femto-spel (Femto/demo-ipad/game) in de wereld:
//   - de Krabbel loopt vanzelf naar rechts (automatische piloot)
//   - bij een brug, helling of ladder die nog niet getekend is, blijft hij staan en kijkt hij om
//   - de speler doet de beweging: armen wijd in de richting van de lijn (brug / helling) of armen omhoog (ladder)
//   - zolang je de beweging vasthoudt, tekent Puntje de lijn in; is ze af, dan loopt de Krabbel verder
//   - bij een blok spring je (de Krabbel springt mee), onder een balk buk je (de Krabbel bukt mee)
//   - boven de Krabbel staat een tekstballon (design/tekstballon.svg) waarin het silhouet de beweging voordoet
//   - in de achtergrond doet een groot silhouet na wat de speler doet (speler.js)
// Bewegingen komen van de webcam (MediaPipe, pose.js van het Femto-spel), van de Femto Bolt (?bron=femto,
// via de brug op ws://localhost:8765) of van het toetsenbord om te testen: B = armen wijd, L = armen omhoog,
// K = bukken (ingedrukt houden), J = springen. M = automatische piloot aan/uit (uit = zelf lopen met de pijltjes).
// ?handmatig = start zonder piloot, ?geencamera = de webcam niet starten.
import { Tracker, initCamera, initPose } from "../lib/femto/pose.js";
import { femto, startFemto } from "../lib/femto/femto.js";
import { pictoShapes } from "../lib/femto/picto.js";
import { puntjeSprite } from "./puntje.js";
import { maakSilhouet } from "./silhouet.js";
import { maakSpeler } from "./speler.js";
import { tekenGids } from "./wereld.js";

const silhouet = maakSilhouet(); // de animaties van silhouet-lab-2, blauw gevuld (ballon + achtergrond)
const ballonBeeld = Object.assign(new Image(), { src: "assets/spel/ballon.png" }); // design/tekstballon.svg, 2x
// waar de blokken (springen) en balken (bukken) staan: op vlakke stukken, ver van de bruggen en ladders
// De plekken staan in de wereld al klaar: telkens twee losse ankers (300 px uit elkaar) rond een stuk decor.
// Springen: over het witte blok (tutorial) of de staande potloden. Bukken: onder het potlood aan touwen.
// eigenBalk: daar staat nog niets in het decor, dus tekenen we zelf een balk (tutorial).
const SPRING_BUK = [
  { t: "springen", x0: 5100, x1: 5400 }, { t: "bukken", x0: 5970, x1: 6270, eigenBalk: true },  // tutorial
  { t: "springen", x0: 8970, x1: 9270 },   // level 1: potloden
  { t: "bukken", x0: 10890, x1: 11190 },   // level 2: potlood aan touwen
  { t: "springen", x0: 12810, x1: 13110 }, // level 3: potloden
  { t: "bukken", x0: 15930, x1: 16230 },   // level 5: potlood aan touwen
];

const params = new URLSearchParams(location.search);
const R = {
  traag: 0.5,        // de piloot loopt aan dit deel van de gewone snelheid
  stopVoor: 80,      // zoveel px voor een brug / helling blijft de Krabbel staan
  stopLadder: 150,   // ... en voor een ladder
  hoekTol: 22,       // graden: zo dicht moet de lijn van je armen bij de lijn van de brug liggen
  vasthouden: { verbinden: 1.4, ladder: 1.8, springen: 1, bukken: 1 }, // s: zo lang houd je de beweging vast (= zo lang tekent Puntje)
  stopSprong: 160,   // zoveel px voor het eerste anker wacht de Krabbel op je sprong
  afzet: 90,         // ... en zoveel px ervoor zet hij af
  stopBuk: 80,       // zoveel px voor het eerste anker wacht hij tot je bukt
  balk: [260, 118],  // de eigen balk (tutorial): breedte, en hoe hoog de onderkant boven de grond hangt
  bukSchaal: 0.6,    // zo plat wordt de Krabbel als hij bukt
  puntje: 1,         // grootte van Puntje
  voorKrabbel: 220,  // zoveel px loopt Puntje voor de Krabbel uit
  INKT: "#24367e",
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const deg = (r) => (r * 180) / Math.PI;

// lengte langs een reeks punten, en het punt op afstand d
const lengte = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
function stukTot(p, d) {
  const uit = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d <= l) { const t = l ? d / l : 0; uit.push([lerp(p[i - 1][0], p[i][0], t), lerp(p[i - 1][1], p[i][1], t)]); return uit; }
    d -= l; uit.push(p[i]);
  }
  return uit;
}

// L = lijnen(wereld): eerst de bruggen, dan de hellingen, dan per ladder 2 stijlen + 4 sporten
export function maakSpel({ wereld, L, krijt, spawnX, status }) {
  const obs = [];
  let i = 0;
  // soort + idx: welk model het is in 3D (gids_brug_1, gids_helling_2, ...), in de volgorde van wereld.json
  wereld.bruggen.forEach((b, idx) => obs.push({ t: "verbinden", soort: "brug", idx, lijnen: [i++], x0: b.x, x1: b.x + 300, hoek: 0 }));
  wereld.hellingen.forEach(([ax, ay, bx, by], idx) => obs.push({ t: "verbinden", soort: "helling", idx, lijnen: [i++], x0: ax, x1: bx, hoek: deg(Math.atan2(ay - by, bx - ax)) }));
  wereld.ladders.forEach((l, idx) => { obs.push({ t: "ladder", soort: "ladder", idx, lijnen: [i, i + 1, i + 2, i + 3, i + 4, i + 5], x0: l.x - 70, x1: l.x + 70, ladder: l }); i += 6; });
  const grondOp = (x) => (wereld.vlakken.find((v) => x >= v.x0 && x <= v.x1) || { y: 735 }).y;
  for (const s of SPRING_BUK) {
    const x = (s.x0 + s.x1) / 2;
    obs.push({ ...s, x, y: grondOp(s.x0), lijnen: [], stop: s.x0 - (s.t === "springen" ? R.stopSprong : R.stopBuk), hoek: 0 });
  }
  obs.sort((a, b) => a.x0 - b.x0);
  for (const o of obs) {
    o.lens = o.lijnen.map((k) => lengte(L[k]));
    o.totaal = o.lens.reduce((s, v) => s + v, 0);
    if (o.t === "verbinden" || o.t === "ladder") o.stop = o.t === "ladder" ? o.ladder.x - R.stopLadder : o.x0 - R.stopVoor;
    o.match = 0; o.af = false; o.afT = -1;
  }

  const G = {
    aan: !params.has("handmatig"),
    obs,
    sim: { verbinden: false, ladder: false, bukken: false, springAt: -1e9 },
    sprongGezien: performance.now(), sprong: false, // sprong = er is net (deze frame) gesprongen
    buk: 0, // 0..1: hoe ver de Krabbel gebukt is
    tracker: new Tracker(),
    landmarker: null, video: null, laatsteFrame: -1, femtoSeq: -1,
    vast: 0, wilRechts: false, springTot: 0, wachtOp: null,
    P: { x: null, y: 0, ang: 0, pose: "wave", mirror: 1, sq: 1 },
    t: 0,
  };
  const voortgang = new Float32Array(L.length); // 0..1 per lijn: hoeveel Puntje er al van getekend heeft

  function reset(vanafX) {
    for (const o of obs) {
      o.af = o.x1 < vanafX; o.match = o.af ? R.vasthouden[o.t] : 0; o.afT = -1; o.go = false; o.gesprongen = false; o.ballonT = -1;
      zetVoortgang(o);
    }
    G.P.x = null;
  }
  // de match (seconden vastgehouden) verdeeld over de lijnen van het obstakel, in volgorde
  function zetVoortgang(o) {
    if (!o.lijnen.length) return;
    const f = o.af ? 1 : clamp(o.match / R.vasthouden[o.t], 0, 1);
    let d = f * o.totaal;
    o.lijnen.forEach((k, j) => { voortgang[k] = clamp(d / o.lens[j], 0, 1); d -= o.lens[j]; });
  }
  reset(spawnX);

  // ---------------------------------------------------------------- bewegingen
  const bron = params.get("bron") === "femto" ? "femto" : params.has("geencamera") ? "toetsen" : "webcam";
  function startCamera() {
    if (bron === "femto") { startFemto(); return; }
    if (bron !== "webcam") return;
    const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, autoplay: true, id: "spelcamera" });
    document.getElementById("hud").appendChild(video);
    G.video = video;
    initCamera(video, status).then((ok) => video.classList.toggle("aan", !!ok));
    initPose(status).then((lm) => (G.landmarker = lm));
  }
  if (G.aan) startCamera();

  function leesCamera(now) {
    const view = { W: 1920, floor: 1000, figure: 500 };
    try {
      if (bron === "femto") {
        if (femto.seq !== G.femtoSeq && femto.result) { G.femtoSeq = femto.seq; G.tracker.update(femto.result, femto.video, false, { ...view, scale: 1920 }, now); }
        status("femto", femto.connected ? null : femto.text);
      } else if (G.landmarker && G.video && G.video.readyState >= 2 && G.video.currentTime !== G.laatsteFrame) {
        G.laatsteFrame = G.video.currentTime;
        G.tracker.update(G.landmarker.detectForVideo(G.video, now), G.video, false, view, now);
      }
    } catch (e) { console.error(e); }
  }
  // doet de speler nu de juiste beweging voor dit obstakel?
  const speler = () => G.tracker.players[0];
  const bukt = () => G.sim.bukken || (speler().present && speler().ducking);
  function past(o) {
    if (o.t === "verbinden" && G.sim.verbinden) return true;
    if (o.t === "ladder" && G.sim.ladder) return true;
    const p = G.tracker.players[0];
    if (!p.present) return false;
    if (o.t === "ladder") return p.ladder;
    return p.arms !== null && Math.abs(p.arms - o.hoek) <= R.hoekTol;
  }

  // het eerste obstakel dat nog niet af is en waar de Krabbel nog niet voorbij is
  const volgende = (S) => obs.find((o) => !o.af && S.x < o.x1 + 20);

  function update(S, dt) {
    G.t += dt;
    leesCamera(performance.now());
    // een nieuwe sprong (camera of J)?
    const sprongAt = Math.max(G.sim.springAt, speler().jumpAt);
    G.sprong = sprongAt > G.sprongGezien;
    if (G.sprong) G.sprongGezien = sprongAt;
    const o0 = volgende(S);
    // het silhouet staat zo dat het van het middel af boven de HOOGSTE grond in beeld uitkomt (dus nooit
    // helemaal achter een hoog stuk voorgrond verdwijnt); het schuift mee als het beeld doorschuift
    const camX = S.cam ? S.cam.x : S.x - 960;
    const hoogste = Math.min(...wereld.vlakken.filter((v) => v.x1 > camX && v.x0 < camX + 1920).map((v) => v.y), S.y);
    const voetDoel = (S.eind ? 900 : hoogste) + 380;
    G.voetY = G.voetY == null ? voetDoel : G.voetY + (voetDoel - G.voetY) * Math.min(1, dt * 2.5);
    achtergrond.update(dt, {
      lichaam: speler().present ? speler().body : null, lift: speler().present ? Math.max(0, speler().lift) * 260 : 0,
      sim: G.sim, sprong: G.sprong && !speler().present, hoek: o0 && o0.t === "verbinden" ? o0.hoek : 0,
    });
    for (const o of obs) if (!o.af && S.x > o.x1 + 40 && !S.eind) { o.af = true; o.afT = G.t; zetVoortgang(o); } // voorbij gelopen
    // bukken: plat onder de balk, en al bij het aanlopen als je bukt
    const balk = obs.find((q) => q.t === "bukken" && S.x > q.stop - 60 && S.x < q.x1 + 30);
    const bukDoel = G.aan && balk && !S.eind && ((S.x > balk.x0 - 34 && S.x < balk.x1 + 12) || bukt()) ? 1 : 0;
    G.buk += (bukDoel - G.buk) * Math.min(1, dt * 12);
    G.wachtOp = null;
    if (!G.aan || S.eind) return;
    const o = o0;
    if (!o) return;
    if (o.t === "springen" || o.t === "bukken") {
      if (o.stop - S.x < 520) {
        if (o.t === "springen" && G.sprong) o.go = true; // vroeg springen mag ook: de Krabbel springt bij het blok
        G.wachtOp = S.x >= o.stop - 40 ? o : null;
      }
      return;
    }
    // oplossen kan zodra de Krabbel in de buurt is (op hetzelfde scherm)
    if (o.stop - S.x < 1100) {
      G.wachtOp = S.x >= o.stop - 40 ? o : null;
      o.match = past(o) ? o.match + dt : Math.max(0, o.match - dt * 0.6);
      if (o.match >= R.vasthouden[o.t]) { o.af = true; o.afT = G.t; }
      zetVoortgang(o);
    }
  }

  // de toetsen die de piloot "indrukt" (in plaats van het toetsenbord)
  function besturing(S, dt) {
    const k = { traag: R.traag };
    if (S.eind || S.deur || S.overview) return k;
    const o = volgende(S);
    // een ladder die af is: erheen, en omhoog tot bovenaan
    const ladder = obs.find((q) => q.t === "ladder" && q.af && Math.abs(S.x - q.ladder.x) < 90 && S.y > q.ladder.boven + 12 && S.y <= q.ladder.onder + 6);
    if (ladder) {
      if (S.ladder || Math.abs(S.x - ladder.ladder.x) < 40) { k.ArrowUp = true; return k; }
      k.ArrowRight = S.x < ladder.ladder.x; k.ArrowLeft = !k.ArrowRight;
      return k;
    }
    if (o && o.t === "springen" && o.go) { // springen: doorlopen en bij het blok de sprong inzetten
      k.ArrowRight = true;
      if (!o.gesprongen && S.onGround && S.x >= o.x0 - R.afzet) { o.gesprongen = true; G.springTot = G.t + 0.25; }
      if (o.gesprongen && !S.onGround) k.traag = 1; // op volle snelheid in de lucht, zodat hij over het decor komt
      if (G.t < G.springTot) k.Space = true;
      return k;
    }
    if (o && o.t === "bukken" && S.x >= o.stop - 4) { k.ArrowRight = bukt(); return k; } // enkel vooruit als je bukt
    const wacht = o && S.x >= o.stop - 4;
    k.ArrowRight = !wacht;
    // vastgelopen tegen een randje: even springen
    if (k.ArrowRight && S.onGround && Math.abs(S.vx) < 8) G.vast += dt; else G.vast = 0;
    if (G.vast > 0.35) { G.springTot = G.t + 0.2; G.vast = 0; }
    if (G.t < G.springTot) k.Space = true;
    return k;
  }

  // ---------------------------------------------------------------- tekenen (wereldcoördinaten)
  const tmp = document.createElement("canvas"), tg = tmp.getContext("2d");
  // de krijtlijnen: helemaal af = het hele doek, half af = alleen het stuk tot waar Puntje is
  function tekenLijnen(ctx, inBeeld) {
    if (!G.aan) { krijt.forEach((s) => inBeeld(s.x, s.beeld.width) && ctx.drawImage(s.beeld, s.x, s.y)); return; }
    krijt.forEach((s, k) => {
      const f = voortgang[k];
      if (f <= 0 || !inBeeld(s.x, s.beeld.width)) return;
      if (f >= 1) { ctx.drawImage(s.beeld, s.x, s.y); return; }
      const p = stukTot(L[k], f * lengte(L[k]));
      if (tmp.width < s.beeld.width || tmp.height < s.beeld.height) { tmp.width = Math.max(tmp.width, s.beeld.width); tmp.height = Math.max(tmp.height, s.beeld.height); }
      tg.globalCompositeOperation = "source-over";
      tg.clearRect(0, 0, tmp.width, tmp.height);
      tg.lineCap = tg.lineJoin = "round"; tg.lineWidth = 34; tg.strokeStyle = "#000";
      tg.beginPath(); p.forEach(([x, y], j) => (j ? tg.lineTo(x - s.x, y - s.y) : tg.moveTo(x - s.x, y - s.y))); tg.stroke();
      tg.globalCompositeOperation = "source-in";
      tg.drawImage(s.beeld, 0, 0);
      ctx.drawImage(tmp, 0, 0, s.beeld.width, s.beeld.height, s.x, s.y, s.beeld.width, s.beeld.height);
    });
  }

  // waar Puntje heen wil (zoals puntjeTarget in het Femto-spel)
  function doel(S) {
    const hop = Math.abs(Math.sin(G.t * 6)) * 16;
    let T = { x: S.x + R.voorKrabbel * (S.face || 1), y: S.y - 6 - hop, ang: 0, pose: "wave", sq: 1, mirror: S.face < 0 ? -1 : 1 };
    const net = obs.find((o) => o.afT > 0 && G.t - o.afT < 1.1);
    if (net) { // net af: juichen op het einde van de lijn (of achter het blok / de balk)
      const e = net.t === "ladder" ? [net.ladder.x, net.ladder.boven] : net.lijnen.length ? L[net.lijnen[0]][L[net.lijnen[0]].length - 1] : [net.x1 + 60, net.y];
      return { x: e[0] + 24, y: e[1] - Math.abs(Math.sin(G.t * 9)) * 30, ang: 0, pose: "cheer", sq: 1, mirror: 1 };
    }
    const o = volgende(S);
    if (!o || o.stop - S.x > 700 || S.eind) return T;
    if (o.t === "springen") return { x: o.x1 + 90, y: o.y - 6 - Math.abs(Math.sin(G.t * 5)) * 70, ang: 0, pose: "cheer", sq: 1, mirror: -1 };
    if (o.t === "bukken") return { x: o.x1 + 80, y: o.y - 6, ang: 0, pose: "wave", sq: 0.62 + 0.08 * Math.sin(G.t * 6), mirror: -1 };
    const f = clamp(o.match / R.vasthouden[o.t], 0, 1);
    if (f > 0.02) { // tekenen: de punt van het potlood op het einde van wat er al staat
      let d = f * o.totaal, k = 0;
      while (k < o.lijnen.length - 1 && d > o.lens[k]) d -= o.lens[k++];
      const p = L[o.lijnen[k]], q = stukTot(p, Math.min(d, o.lens[k])), a = q[q.length - 1], b = q[Math.max(0, q.length - 2)];
      const dir = Math.atan2(a[1] - b[1], a[0] - b[0] || 0.001);
      return { x: a[0], y: a[1], ang: (o.t === "ladder" ? 0 : dir) + 0.38, pose: "draw", sq: 1, mirror: 1 };
    }
    if (o.t === "ladder") return { x: o.ladder.x + 120, y: o.ladder.onder - 6 - hop * 0.5, ang: 0, pose: "point", sq: 1, mirror: -1 };
    const eind = L[o.lijnen[0]][L[o.lijnen[0]].length - 1];
    return { x: eind[0] + 50, y: eind[1] - 6 - hop * 0.5, ang: 0, pose: "point", sq: 1, mirror: -1 }; // wacht aan de overkant en wijst
  }

  function tekenPuntje(ctx, S, dt) {
    G.dt = dt;
    if (!G.aan || S.eind) return;
    const T = doel(S), P = G.P;
    if (P.x === null || dt > 0.5) Object.assign(P, T);
    const a = 1 - Math.exp(-dt * (T.pose === "draw" ? 18 : 6));
    P.x = lerp(P.x, T.x, a); P.y = lerp(P.y, T.y, a); P.ang = lerp(P.ang, T.ang, a); P.sq = lerp(P.sq, T.sq, a);
    P.pose = T.pose; P.mirror = T.mirror;
    const { s, ax, ay } = puntjeSprite(P.pose);
    ctx.save();
    ctx.translate(P.x, P.y); ctx.rotate(P.ang); ctx.scale(P.mirror * R.puntje, P.sq * R.puntje);
    ctx.drawImage(s.c, -ax, -ay, s.w, s.h);
    ctx.restore();
  }

  // de tekstballon boven Puntje: het silhouet doet de beweging voor, geen tekst. Bij brug, helling en
  // ladder loopt er een oranje rand rond terwijl je de beweging vasthoudt.
  const BAL = { s: 0.8, tip: [45, 255], midden: [153, 115], voet: 186 }; // in px van tekstballon.svg (300 × 280)
  function tekenBallon(ctx, S) {
    const o = G.aan && !S.eind && !S.deur ? volgende(S) : null;
    if (!o || o.stop - S.x > 560 || (o.t === "springen" && o.go) || !ballonBeeld.complete) return;
    if (o.ballonT < 0) o.ballonT = G.t;
    const u = G.t - o.ballonT, pop = u > 1 ? 1 : 1 - Math.exp(-7 * u) * Math.cos(11 * u); // plopt open
    const wacht = G.wachtOp === o, wieg = wacht ? Math.sin(G.t * 3) * 0.03 : 0;
    // het staartje wijst naar het hoofd van Puntje; de ballon volgt hem zacht (hij hupt en tekent)
    if (G.P.x === null) return;
    const doelX = G.P.x + 12, doelY = G.P.y - 165 * R.puntje;
    if (!G.bal || u === 0) G.bal = { x: doelX, y: doelY };
    const a = 1 - Math.exp(-G.dt * 7);
    G.bal.x += (doelX - G.bal.x) * a; G.bal.y += (doelY - G.bal.y) * a;
    // geen plek rechts van Puntje (rand van het beeld)? dan gespiegeld, links van hem
    const breed = (300 - BAL.tip[0]) * BAL.s, randRechts = (S.cam ? S.cam.x : -1e9) + 1920 - 16;
    G.balKant = G.bal.x + breed > randRechts ? -1 : G.bal.x - breed < randRechts - 1920 + 32 ? 1 : G.balKant || 1;
    ctx.save();
    ctx.translate(G.bal.x, G.bal.y); ctx.rotate(wieg); ctx.scale(BAL.s * pop * G.balKant, BAL.s * pop);
    ctx.translate(-BAL.tip[0], -BAL.tip[1]);
    ctx.drawImage(ballonBeeld, 0, 0, 300, 280);
    const soort = o.t === "ladder" ? "ladder" : o.t === "springen" ? "springen" : o.t === "bukken" ? "bukken" : o.hoek > 8 ? "op" : o.hoek < -8 ? "af" : "brug";
    const k = o.t === "ladder" ? 0.22 : 0.26;
    if (!silhouet.teken(ctx, soort, G.t, BAL.midden[0], BAL.voet, k)) tekenPicto(ctx, o, BAL.midden[0], BAL.midden[1]);
    const f = o.t === "verbinden" || o.t === "ladder" ? clamp(o.match / R.vasthouden[o.t], 0, 1) : 0;
    if (f > 0) {
      ctx.strokeStyle = "#ff821c"; ctx.lineWidth = 8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.ellipse(BAL.midden[0], BAL.midden[1], 104, 88, 0, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- blokken en balken (papier, zoals de wereld)
  const balkBeeld = (() => {
    const [w] = R.balk, c = Object.assign(document.createElement("canvas"), { width: w + 40, height: 64 }), g = c.getContext("2d");
    g.translate(20, 12);
    g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 10; g.shadowOffsetY = 5;
    g.fillStyle = "#ee6a3c"; g.beginPath(); g.roundRect(0, 0, w, 34, 17); g.fill();
    g.shadowColor = "transparent";
    g.fillStyle = "#f58d64"; g.beginPath(); g.roundRect(8, 4, w - 16, 10, 5); g.fill();
    return c;
  })();
  const touwen = new Map(); // per balk de twee touwen (stippelstrookjes zoals het potlood aan touwen in level 2)
  function tekenObstakels(ctx, inBeeld) {
    for (const o of obs) {
      if (o.t === "bukken" && o.eigenBalk && inBeeld(o.x0 - 20, R.balk[0] + 40)) {
        const bx = o.x - R.balk[0] / 2, onder = o.y - R.balk[1], boven = onder - 34;
        if (!touwen.has(o)) touwen.set(o, [bx + 34, bx + R.balk[0] - 34].map((x, i) => tekenGids([[x, -40], [x, boven + 10]], 71 + i * 13, false)));
        for (const s of touwen.get(o)) ctx.drawImage(s.beeld, s.x, s.y);
        ctx.drawImage(balkBeeld, bx - 20, boven - 12);
      }
    }
  }

  // het grote silhouet in de achtergrond (schermcoördinaten van de wereld: cx = midden van het beeld)
  const achtergrond = maakSpeler(silhouet);
  function tekenAchtergrond(ctx, cx, k) {
    if (!G.aan || G.voetY == null) return;
    ctx.save(); ctx.globalAlpha = 0.75;
    achtergrond.teken(ctx, G.t, cx, G.voetY, k);
    ctx.restore();
  }

  // het stokmannetje (pictogram van het Femto-spel), als het silhouet er (nog) niet is
  function tekenPicto(ctx, o, cx, cy) {
    const P = pictoShapes(o.t === "ladder" ? "ladder" : "connect", o.hoek), k = 5.4;
    ctx.strokeStyle = ctx.fillStyle = R.INKT; ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = 4.6;
    for (const l of P.lines) { ctx.beginPath(); l.forEach(([a, b], j) => (j ? ctx.lineTo(cx + a * k, cy + b * k) : ctx.moveTo(cx + a * k, cy + b * k))); ctx.stroke(); }
    ctx.setLineDash([4, 5]); ctx.lineWidth = 2.5;
    for (const l of P.dashed) { ctx.beginPath(); l.forEach(([a, b], j) => (j ? ctx.lineTo(cx + a * k, cy + b * k) : ctx.moveTo(cx + a * k, cy + b * k))); ctx.stroke(); }
    ctx.setLineDash([]);
    for (const [a, b, r] of P.dots) { ctx.beginPath(); ctx.arc(cx + a * k, cy + b * k, r * k, 0, 7); ctx.fill(); }
    for (const t of P.tris) { ctx.beginPath(); t.forEach(([a, b], j) => (j ? ctx.lineTo(cx + a * k, cy + b * k) : ctx.moveTo(cx + a * k, cy + b * k))); ctx.fill(); }
  }

  function toets(code, neer) {
    if (code === "KeyB") { G.sim.verbinden = neer; return true; }
    if (code === "KeyL") { G.sim.ladder = neer; return true; }
    if (code === "KeyK") { G.sim.bukken = neer; return true; }
    if (code === "KeyJ") { if (neer) G.sim.springAt = performance.now(); return true; }
    return false;
  }
  function wissel(S) {
    G.aan = !G.aan;
    if (G.aan) { reset(S.x); if (!G.video && !G.landmarker) startCamera(); }
    return G.aan;
  }

  return {
    get aan() { return G.aan; },
    get wacht() { return !!G.wachtOp; },
    get bukSchaal() { return 1 - G.buk * (1 - R.bukSchaal); }, // hoogte van de Krabbel (1 = rechtop)
    // 3D: de tekeningen (brug, helling, ladder) met hoe ver ze getekend zijn, en de eerstvolgende
    tekeningen() {
      return obs.filter((o) => o.soort).map((o) => ({ t: o.t, soort: o.soort, idx: o.idx, lijnen: o.lijnen, x0: o.x0, x1: o.x1,
        f: !G.aan || o.af ? 1 : clamp(o.match / R.vasthouden[o.t], 0, 1) }));
    },
    volgendeTekening(S) { const o = volgende(S); return o && o.soort && o.stop - S.x < 900 ? o : null; },
    // 3D: hoeveel van een tekening er al staat (game3d.js knipt het model zo ver af)
    voortgang3d(soort, idx) {
      if (!G.aan) return 1;
      const o = obs.find((q) => q.soort === soort && q.idx === idx);
      return !o || o.af ? 1 : clamp(o.match / R.vasthouden[o.t], 0, 1);
    },
    update, besturing, tekenLijnen, tekenPuntje, tekenBallon, tekenObstakels, tekenAchtergrond, toets, wissel, reset,
  };
}
