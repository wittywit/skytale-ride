/** Detail kit for landmark buildings: lathe domes, pointed arches, columns, balustrades. Pure geometry. */
import * as THREE from 'three';

/** Pointed (ogive) arch outline, base at y=0, centred on x=0. */
function archPath(p: THREE.Path, w: number, h: number): void {
  const a = w / 2, hs = h * 0.58, ap = h - hs;
  p.moveTo(-a, 0);
  p.lineTo(-a, hs);
  p.bezierCurveTo(-a, hs + ap * 0.55, -a * 0.35, hs + ap * 0.92, 0, h);
  p.bezierCurveTo(a * 0.35, hs + ap * 0.92, a, hs + ap * 0.55, a, hs);
  p.lineTo(a, 0);
  p.lineTo(-a, 0);
}

/** Filled pointed-arch slab (door or window recess), front face at +d/2. */
export function archSolid(w: number, h: number, d: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  archPath(s, w, h);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -d / 2);
  return g;
}

/** Wall slab (ww x wh x d) with a pointed-arch opening (aw x ah) cut through it. */
export function archWall(ww: number, wh: number, d: number, aw: number, ah: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-ww / 2, 0); s.lineTo(ww / 2, 0); s.lineTo(ww / 2, wh); s.lineTo(-ww / 2, wh); s.lineTo(-ww / 2, 0);
  const hole = new THREE.Path();
  archPath(hole, aw, ah);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -d / 2);
  return g;
}

const lathe = (pts: [number, number][], seg: number) =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Onion dome: neck at y=0, bulge near 30%, ogee tip at y=h. */
export function onionDome(r: number, h: number, seg = 24): THREE.BufferGeometry {
  const pts: [number, number][] = [[r * 0.01, 0], [r * 0.78, 0]];
  for (let i = 1; i <= 18; i++) {
    const t = i / 18;
    const bulge = Math.sin(Math.min(t / 0.62, 1) * Math.PI * 0.5);
    const taper = Math.pow(1 - t, 0.75);
    const rad = r * (0.78 + 0.22 * bulge) * taper * (t < 0.62 ? 1 : 1) + r * 0.012;
    pts.push([Math.max(rad, 0.004), h * t]);
  }
  return lathe(pts, seg);
}

/** Shallow round dome (hemisphere squashed to height h). */
export function roundDome(r: number, h: number, seg = 24): THREE.BufferGeometry {
  const pts: [number, number][] = [[0.004, 0]];
  pts.splice(0, 1, [r, 0]);
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 0.5;
    pts.push([Math.max(Math.cos(a) * r, 0.004), Math.sin(a) * h]);
  }
  return lathe(pts, seg);
}

/** Column: square base, round shaft, flared capital. Base at y=0. */
export function columnParts(r: number, h: number): { g: THREE.BufferGeometry; y: number }[] {
  return [
    { g: new THREE.BoxGeometry(r * 3, h * 0.07, r * 3), y: h * 0.035 },
    { g: new THREE.CylinderGeometry(r, r * 1.12, h * 0.8, 14), y: h * 0.07 + h * 0.4 },
    { g: new THREE.CylinderGeometry(r * 1.8, r, h * 0.08, 14), y: h * 0.07 + h * 0.8 + h * 0.04 },
    { g: new THREE.BoxGeometry(r * 3.4, h * 0.05, r * 3.4), y: h * 0.975 },
  ];
}

/** Merlon / baluster row positions along x from -len/2 to len/2. */
export const rowX = (len: number, n: number): number[] =>
  Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -len / 2 + (i * len) / (n - 1)));
