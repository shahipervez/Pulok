/** Each job category's own galaxy shape (used by the galaxy orbit and the galaxy tabs). */
const TAU = Math.PI * 2;

export const SHAPES = {
  it: { arms: 2, wind: 2.6, bar: 0.32, tilt: 0.5, rot: -0.35 },          // barred spiral
  business: { arms: 3, wind: 2.2, tilt: 0.58, rot: 0.35 },               // 3-arm spiral (growth)
  agriculture: { arms: 2, wind: 1.4, ring: 0.82, tilt: 0.46, rot: -0.15 }, // ring galaxy (harvest circle)
  textile: { arms: 4, wind: 3.6, tilt: 0.6, rot: 0.2 },                  // tightly woven 4-arm spiral
  engineering: { arms: 2, wind: 1.9, ring: 0.95, teeth: 12, tilt: 0.44, rot: 0.75 }, // spiral in a gear
  govt: { arms: 4, wind: 1.2, ring: 0.7, tilt: 0.5, rot: 0 },            // pillared, orderly — like a capitol dome
  bank: { arms: 2, wind: 3.2, bar: 0.4, tilt: 0.42, rot: 0.5 },          // tight barred spiral — a vault
  ngo: { arms: 5, wind: 1.6, tilt: 0.62, rot: -0.4 },                    // many open arms reaching out
  telecom: { arms: 1, wind: 2.8, ring: 0.6, tilt: 0.5, rot: 0.1 },       // a signal wave with a ring
  pharma: { arms: 3, wind: 2.9, ring: 0.88, tilt: 0.55, rot: -0.6 },     // capsule-shaped ring
  remote: { arms: 4, wind: 2.2, tilt: 0.55, rot: 0.6 },                  // an open spiral reaching everywhere
};

/** Star particles for one galaxy shape (seeded, so it looks the same on every visit). */
export function makeGalaxy(sh, seed, n = 560) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  const P = [];
  for (let k = 0; k < n; k++) {
    const u = rnd();
    let r, th, kind = "arm";
    if (u < 0.22) { r = Math.pow(rnd(), 2) * 0.28; th = rnd() * TAU; kind = "core"; }
    else if (sh.bar && u < 0.34) { r = gauss() * sh.bar; th = 0; kind = "bar"; }
    else if (sh.ring && u < 0.52) { r = sh.ring + gauss() * 0.05; th = rnd() * TAU; kind = "ring"; }
    else {
      const arm = k % sh.arms;
      r = 0.12 + Math.pow(rnd(), 0.8) * 0.88;
      th = (arm * TAU) / sh.arms + sh.wind * Math.log(1 + r * 5) + gauss() * 0.32 * (1.1 - r * 0.5);
    }
    if (sh.teeth && kind === "ring") r += Math.cos(th * sh.teeth) > 0.6 ? 0.07 : 0; // gear teeth
    P.push({ r, th, kind, size: kind === "core" ? 0.7 + rnd() * 1.2 : 0.5 + rnd() * 1.3, tw: rnd() * TAU, b: 0.45 + rnd() * 0.55 });
  }
  return P;
}
