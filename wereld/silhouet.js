// Het vervormde silhouet van silhouet-lab-2 (skinning, geen naden), als animatie in de bordjes van het spel.
// De animaties (pictogram-tijdlijnen) en het skelet komen rechtstreeks uit silhouet-lab/ (anims.js + skelet.js),
// de tekening (silhouet.json + papier.png) uit silhouet-lab-2/. Enige verschil met het lab: de vulling is
// blauw (#5398FF) in plaats van grijs.
//   const sil = maakSilhouet();  sil.teken(ctx, "ladder", t, cx, voetY, k)   (k = schaal, 0.2 ≈ 120 px hoog)
//   sil.maakBuffer() -> eigen gebufferde tekenaar voor een vrije pose (het silhouet van de speler, speler.js)
import { J, KR, solve } from "../lib/silhouet-lab/skelet.js";
import { ITEMS } from "../lib/silhouet-lab/anims.js";

const VULLING = "#5398FF";
const LIJN = "#333333";

// zelfde botten en gewichten als silhouet-lab-2/main.js
const BONES = [
  { m: "torso", a: [342, 316], b: [334, 150], r: 38 },
  { m: "head", a: [333, 132], b: [334, 72], r: 26 },
  { m: "upR", a: J.shR, b: J.elR, r: 9 }, { m: "loR", a: J.elR, b: [580, 160], r: 9 },
  { m: "upL", a: J.shL, b: J.elL, r: 9 }, { m: "loL", a: J.elL, b: [92, 178], r: 9 },
  { m: "thighR", a: J.hipR, b: J.knR, r: 17 }, { m: "shinR", a: J.knR, b: J.anR, r: 14 },
  { m: "thighL", a: J.hipL, b: J.knL, r: 17 }, { m: "shinL", a: J.knL, b: J.anL, r: 14 },
];
const SOFT = 3, POWER = 4, KEEP = 3;
function capsule(p, { a, b, r }) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.max(0, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) - r);
}
function weigh(p) {
  const w = BONES.map((bone, i) => [i, 1 / (capsule(p, bone) + SOFT) ** POWER]).sort((x, y) => y[1] - x[1]).slice(0, KEEP);
  const sum = w.reduce((s, x) => s + x[1], 0);
  return w.map(([i, v]) => [i, v / sum]);
}
function boneMats(M) {
  const base = Math.atan2(M.torso.b, M.torso.a);
  return BONES.map(({ m }) => {
    const x = M[m];
    let ang = Math.atan2(x.b, x.a);
    ang = base + Math.atan2(Math.sin(ang - base), Math.cos(ang - base));
    return [x.a, x.b, x.c, x.d, x.e, x.f, ang];
  });
}
const skin = (px, py, w, B) => {
  let x = 0, y = 0;
  for (const [i, v] of w) { const m = B[i]; x += v * (m[0] * px + m[2] * py + m[4]); y += v * (m[1] * px + m[3] * py + m[5]); }
  return [x, y];
};

// welke animatie bij welk obstakel (namen uit anims.js)
const NAAM = { brug: "brug (vlak)", op: "helling omhoog", af: "helling omlaag", ladder: "ladder", springen: "springen", bukken: "bukken" };

export function maakSilhouet() {
  const D = { klaar: false };
  (async () => {
    try {
      const data = await fetch(new URL("../lib/silhouet-lab-2/silhouet.json", import.meta.url)).then((r) => r.json());
      D.fill = data.fill.map(([cmd, ...n]) => {
        const pts = [];
        for (let i = 0; i < n.length; i += 2) pts.push({ x: n[i], y: n[i + 1], w: weigh([n[i], n[i + 1]]) });
        return { cmd, pts };
      });
      D.stamps = data.stamps.map(([x, y, s, r]) => ({ x, y, s, r, w: weigh([x, y]) }));
      D.c = data.stampCentre;
      const RES = 0.16, sp = document.createElement("canvas");
      sp.width = Math.ceil(196 * RES); sp.height = Math.ceil(204 * RES);
      const sg = sp.getContext("2d");
      sg.scale(RES, RES); sg.translate(1, 0); sg.fillStyle = LIJN; sg.fill(new Path2D(data.stamp));
      sp.box = [-1, 0, sp.width / RES, sp.height / RES];
      D.stamp = sp;
      const img = new Image(); img.src = new URL("../lib/silhouet-lab-2/papier.png", import.meta.url).href; await img.decode();
      const pc = document.createElement("canvas"); pc.width = 120; pc.height = 200;
      pc.getContext("2d").drawImage(img, 620, 440, 120, 200, 0, 0, 120, 200);
      D.papier = pc;
      const nc = document.createElement("canvas"); nc.width = nc.height = 160;
      const ng = nc.getContext("2d"), id = ng.createImageData(160, 160);
      for (let i = 0; i < id.data.length; i += 4) id.data[i + 3] = Math.random() < 0.5 ? 34 : 0;
      ng.putImageData(id, 0, 0);
      D.korrel = nc;
      D.items = Object.fromEntries(ITEMS.filter((it) => it.set === "picto").map((it) => [it.name, it]));
      D.klaar = true;
    } catch (e) { console.warn("silhouet niet geladen, bordjes tonen het pictogram:", e); }
  })();

  // de figuur in pose p, met de voeten op (cx, gy) in de huidige transformatie van g; k = schaal (1 = 505 px hoog)
  function tekenPose(g, p, cx, gy, k, blur = true) {
    const { M, low } = solve(p);
    const B = boneMats(M);
    const st = p.stretch || 0, sy = 1 + st, sx = 1 / Math.sqrt(sy), turn = p.turn ?? 1;
    const base = g.getTransform();
    const S = base.translate(cx, gy).scale(k * sx * turn, k * sy).translate(-J.hipC[0] + (p.x || 0), -low - (p.lift || 0) * KR);
    const body = new Path2D();
    for (const { cmd, pts } of D.fill) {
      const q = pts.flatMap((pt) => skin(pt.x, pt.y, pt.w, B));
      if (cmd === "M") body.moveTo(...q);
      else if (cmd === "L") body.lineTo(...q);
      else if (cmd === "C") body.bezierCurveTo(...q);
      else body.closePath();
    }
    g.save();
    g.setTransform(S);
    g.lineJoin = g.lineCap = "round";
    const schaal = Math.hypot(base.a, base.b) * k;
    // 1. papier met een randje en een schaduwtje
    g.shadowColor = "rgba(70, 50, 25, .26)"; g.shadowOffsetX = 2.5 * schaal; g.shadowOffsetY = 3.5 * schaal; g.shadowBlur = blur ? 3 * schaal : 0;
    const pat = g.createPattern(D.papier, "repeat"); pat.setTransform(new DOMMatrix().scale(0.5));
    g.fillStyle = g.strokeStyle = pat;
    g.lineWidth = 15; g.stroke(body); g.fill(body);
    g.shadowColor = "transparent";
    // 2. de vulling: blauw in plaats van grijs, met korrel
    g.fillStyle = VULLING; g.fill(body);
    const korrel = g.createPattern(D.korrel, "repeat"); korrel.setTransform(S.inverse());
    g.fillStyle = korrel; g.fill(body);
    // 3. de krijtlijn: elke stempel beweegt mee met zijn botten
    const [a, b, c, d, e, f] = [S.a, S.b, S.c, S.d, S.e, S.f];
    const [bx, by, bw, bh] = D.stamp.box, [CX, CY] = D.c;
    for (const s of D.stamps) {
      let x = 0, y = 0, ang = 0;
      for (const [i, v] of s.w) { const m = B[i]; x += v * (m[0] * s.x + m[2] * s.y + m[4]); y += v * (m[1] * s.x + m[3] * s.y + m[5]); ang += v * m[6]; }
      const r = (s.r * Math.PI) / 180 + ang, co = Math.cos(r) * s.s, si = Math.sin(r) * s.s;
      const la = co, lb = si, lc = -si, ld = co, le = x - (co * CX - si * CY), lf = y - (si * CX + co * CY);
      g.setTransform(a * la + c * lb, b * la + d * lb, a * lc + c * ld, b * lc + d * ld, a * le + c * lf + e, b * le + d * lf + f);
      g.drawImage(D.stamp, bx, by, bw, bh);
    }
    g.restore();
  }

  // De pose van een animatie uit het lab ("brug", "op", "af", "ladder", "springen", "bukken") op tijd t.
  function poseVan(soort, t) {
    const it = D.klaar && D.items[NAAM[soort]];
    return it ? it.figs(((t % it.dur) + it.dur) % it.dur)[0][0] : null;
  }
  const duurVan = (soort) => (D.klaar && D.items[NAAM[soort]] ? D.items[NAAM[soort]].dur : 1);

  // 15 beelden per seconde in een buffer (stop-motion, zoals de rest van de wereld): 1222 stempels per frame
  // is te veel voor elke 60e van een seconde. Elke plek die een silhouet toont krijgt zijn eigen buffer.
  const FPS = 15, BW = 900, BH = 1000, VOET = 940; // buffer in eenheden van het silhouet
  // res: scherpte (1 = 2 beeldpunten per schermpixel, 0.5 = 1); blur: de schaduw vervagen (duur op grote figuren)
  function maakBuffer({ res = 1, blur = true } = {}) {
    const buf = document.createElement("canvas"), bg = buf.getContext("2d");
    let sleutelNu = "";
    // pose(): pas opgevraagd als er een nieuw beeld nodig is; sleutel = wat het beeld bepaalt (tijdstap)
    return function (g, sleutel, pose, cx, gy, k) {
      if (!D.klaar) return false;
      const m = g.getTransform(), sch = k * 2 * res * Math.max(0.5, Math.hypot(m.a, m.b)); // scherp op het scherm
      const vol = `${sleutel}|${sch.toFixed(2)}`;
      if (vol !== sleutelNu) {
        const p = pose();
        if (!p) return false;
        sleutelNu = vol;
        const w = Math.ceil(BW * sch), h = Math.ceil(BH * sch);
        if (buf.width !== w || buf.height !== h) { buf.width = w; buf.height = h; } // niet elk beeld een nieuw doek
        bg.setTransform(1, 0, 0, 1, 0, 0);
        bg.clearRect(0, 0, w, h);
        tekenPose(bg, p, (BW / 2) * sch, VOET * sch, sch, blur);
      }
      g.drawImage(buf, cx - (BW / 2) * k, gy - VOET * k, BW * k, BH * k);
      return true;
    };
  }
  const ballonBuf = maakBuffer();
  // een animatie uit het lab, in een lus (voor de ballon)
  function teken(g, soort, t, cx, gy, k) {
    const stap = Math.floor(t * FPS);
    return ballonBuf(g, `${soort}|${stap}`, () => poseVan(soort, stap / FPS), cx, gy, k);
  }

  return { teken, tekenPose, poseVan, duurVan, maakBuffer, FPS, get klaar() { return D.klaar; } };
}
