// The skeleton shared by both silhouet-labs: joints of design/silhouette.svg (in its own units),
// the pose the drawing is in, and the bone matrices for a pose (same angles as rig.js).
export const J = {
  hipC: [342, 338], neck: [333, 142],
  shR: [378, 160], elR: [480, 162], wrR: [565, 160],
  shL: [300, 175], elL: [195, 175], wrL: [110, 176],
  hipR: [372, 338], knR: [391, 445], anR: [407, 520],
  hipL: [312, 338], knL: [295, 445], anL: [279, 520],
};
const DEG = 180 / Math.PI;
const armR = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * DEG; // direction of a right arm segment
const armL = (a, b) => Math.atan2(b[1] - a[1], -(b[0] - a[0])) * DEG; // left arm (mirrored)
const leg = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) * DEG; // leg segment, 0 = straight down
// the pose the drawing is in (a T-pose with the legs a bit apart)
export const REST = {
  sR: armR(J.shR, J.elR), eR: armR(J.elR, J.wrR) - armR(J.shR, J.elR),
  sL: armL(J.shL, J.elL), eL: armL(J.elL, J.wrL) - armL(J.shL, J.elL),
  hR: leg(J.hipR, J.knR), kR: leg(J.knR, J.anR) - leg(J.hipR, J.knR),
  hL: leg(J.hipL, J.knL), kL: leg(J.knL, J.anL) - leg(J.hipL, J.knL),
};
// rig.js units → SVG units (rig figure ≈ 696 tall, the drawing ≈ 505)
export const KR = 505 / 696;
export const FEET = { shinL: [[238, 561], [289, 557]], shinR: [[446, 561], [397, 557]] };

export function solve(p) {
  const M = {};
  const turn = (parent, pv, deg) => parent.translate(pv[0], pv[1]).rotate(deg).translate(-pv[0], -pv[1]);
  const root = new DOMMatrix();
  M.torso = turn(root, J.hipC, -(p.b || 0));
  M.head = turn(M.torso.translate(0, (p.head || 0) * KR), J.neck, -(p.n || 0));
  M.upR = turn(M.torso, J.shR, -(p.sR - REST.sR)); M.loR = turn(M.upR, J.elR, -(p.eR - REST.eR));
  M.upL = turn(M.torso, J.shL, -(p.sL - REST.sL)); M.loL = turn(M.upL, J.elL, -(p.eL - REST.eL));
  M.thighR = turn(root, J.hipR, -(p.hR - REST.hR)); M.shinR = turn(M.thighR, J.knR, -(p.kR - REST.kR));
  M.thighL = turn(root, J.hipL, -(p.hL - REST.hL)); M.shinL = turn(M.thighL, J.knL, -(p.kL - REST.kL));
  let low = -Infinity; // the lowest foot stands on the ground
  for (const id in FEET) for (const [x, y] of FEET[id]) low = Math.max(low, M[id].transformPoint(new DOMPoint(x, y)).y);
  return { M, low };
}
