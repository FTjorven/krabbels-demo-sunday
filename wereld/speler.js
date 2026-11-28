// Het silhouet in de achtergrond doet na wat de speler doet (zoals de lichamen in het Femto-spel), maar dan
// als het vervormde silhouet van silhouet-lab-2, met dezelfde animatie-trucjes als het lab (anims.js):
// de onderarmen en het hoofd komen iets later mee (follow-through) en bij snelle sprongen rekt het even uit.
//   - camera (pose.js): de hoeken van armen, benen en romp komen rechtstreeks uit de gewrichten
//   - toetsen: B / L / K houden de pose van de brug / ladder / bukken vast, J speelt de sprong uit het lab af
// Hoeken zoals in silhouet-lab/skelet.js: sR/sL = bovenarm (0 = opzij, sR + = omhoog, sL + = omlaag),
// eR/eL = onderarm t.o.v. bovenarm, hR/hL = dij (0 = recht omlaag, + = knie naar rechts), kR/kL = scheen t.o.v. dij.
const P = (o) => ({ b: 0, n: 0, sR: 0, eR: 0, sL: 0, eL: 0, hR: 0, kR: 0, hL: 0, kL: 0, lift: 0, ...o });
const STAND = P({ sR: -65, eR: -10, sL: 65, eL: 10, hR: 10, hL: -10 });
const WIDE = (a) => P({ sR: a, sL: a, hR: 12, hL: -12 });
const UP = P({ sR: 60, eR: 20, sL: -60, eL: -20, hR: 10, hL: -10 });
const BUK = P({ sR: -20, eR: -15, sL: 20, eL: 15, hR: 60, kR: -115, hL: -60, kL: 115 });
const KANALEN = Object.keys(STAND);
const DEG = 180 / Math.PI;
const hoekVerschil = (a, b) => ((((a - b) % 360) + 540) % 360) - 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// hoeken uit de gewrichten op het scherm (al gespiegeld door pose.js: links op het scherm = links)
function uitLichaam(b, lift) {
  const [shL, shR] = b.lSh.x < b.rSh.x ? [b.lSh, b.rSh] : [b.rSh, b.lSh];
  const rechts = shR === b.rSh ? "r" : "l", links = rechts === "r" ? "l" : "r";
  const j = (kant, naam) => b[kant + naam];
  const armR = (a, c) => Math.atan2(-(c.y - a.y), c.x - a.x) * DEG;
  const armL = (a, c) => Math.atan2(c.y - a.y, -(c.x - a.x)) * DEG;
  const been = (a, c) => Math.atan2(c.x - a.x, c.y - a.y) * DEG;
  const sR = armR(shR, j(rechts, "El")), sL = armL(shL, j(links, "El"));
  const hR = been(j(rechts, "Hip"), j(rechts, "Kn")), hL = been(j(links, "Hip"), j(links, "Kn"));
  const heup = { x: (b.lHip.x + b.rHip.x) / 2, y: (b.lHip.y + b.rHip.y) / 2 }, sch = { x: (shL.x + shR.x) / 2, y: (shL.y + shR.y) / 2 };
  return P({
    b: clamp(-Math.atan2(sch.x - heup.x, heup.y - sch.y) * DEG, -30, 30),
    sR, eR: hoekVerschil(armR(j(rechts, "El"), j(rechts, "Wr")), sR),
    sL, eL: hoekVerschil(armL(j(links, "El"), j(links, "Wr")), sL),
    hR, kR: hoekVerschil(been(j(rechts, "Kn"), j(rechts, "An")), hR),
    hL, kL: hoekVerschil(been(j(links, "Kn"), j(links, "An")), hL),
    lift,
  });
}

export function maakSpeler(sil) {
  const teken = sil.maakBuffer({ res: 0.3, blur: false }); // groot en op de achtergrond: lage scherpte volstaat
  let nu = { ...STAND }, laat = { ...STAND }, vorigeLift = 0, rek = 0, springT = -1, adem = 0;

  // invoer: { lichaam, lift, sim: { verbinden, ladder, bukken }, sprong (true op het moment van een sprong), hoek }
  function update(dt, invoer) {
    adem += dt;
    let doel, snel = 10;
    if (invoer.sprong && springT < 0) springT = 0;
    if (springT >= 0) { // de sprong uit het lab, van de aanloop tot de landing
      const dur = sil.duurVan("springen");
      springT += dt;
      const p = sil.poseVan("springen", dur * 0.12 + springT);
      if (springT > dur * 0.8 || !p) springT = -1;
      if (p) { doel = P(p); snel = 30; }
    }
    if (!doel) {
      if (invoer.lichaam) doel = uitLichaam(invoer.lichaam, invoer.lift || 0);
      else if (invoer.sim.bukken) doel = BUK;
      else if (invoer.sim.ladder) doel = UP;
      else if (invoer.sim.verbinden) doel = WIDE(invoer.hoek || 0);
      else { // gewoon staan en ademen
        const s = Math.sin(adem * 2.2);
        doel = P({ ...STAND, sR: STAND.sR + s * 2, sL: STAND.sL - s * 2 });
      }
    }
    const a = 1 - Math.exp(-dt * snel), b = 1 - Math.exp(-dt * 13);
    for (const k of KANALEN) {
      nu[k] += (k === "lift" ? doel[k] - nu[k] : hoekVerschil(doel[k], nu[k])) * a;
      laat[k] += (k === "lift" ? nu[k] - laat[k] : hoekVerschil(nu[k], laat[k])) * b;
    }
    const v = (nu.lift - vorigeLift) / Math.max(dt, 1e-3); vorigeLift = nu.lift;
    rek += (Math.min(0.08, Math.abs(v) * 0.00008) - rek) * Math.min(1, dt * 12);
  }
  // pose met follow-through, zoals poseAt() in silhouet-lab/anims.js
  const pose = () => ({
    ...nu,
    eR: laat.eR + hoekVerschil(laat.sR, nu.sR) * 0.35, eL: laat.eL + hoekVerschil(laat.sL, nu.sL) * 0.35,
    head: clamp((nu.lift - laat.lift) * 0.3, -14, 14),
    stretch: rek,
  });
  function tekenSpeler(g, t, cx, gy, k) {
    return teken(g, Math.floor(t * 10), pose, cx, gy, k); // 10 beelden per seconde (groot = duur om te tekenen)
  }
  return { update, teken: tekenSpeler };
}
