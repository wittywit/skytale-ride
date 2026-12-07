/**
 * Landmarks that give each island its own character: cabins, windmills, tents, barns, lighthouses,
 * gazebos, ruins, plus a signature extra (standing stones, flower ring, flags, lanterns).
 * Pure function of the island plan (seeded), placed off the road and above the sea, solid for the bike.
 */
import * as THREE from 'three';
import { addCircle } from './colliders';
import { SEA } from './ground';
import type { IslandPlan } from './island';
import { archSolid, archWall, columnParts, onionDome, roundDome, rowX } from './landkit';
import { roadColor } from './roadstyle';
import { toon } from './toon';
import { Builder, prism, rng, xf } from './util';
import type { Xf } from './util';

type Put = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, t?: Xf, plain?: boolean) => void;
type Maker = (put: Put, R: () => number, accent: string) => number;

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
/** gable roof with the ridge along x (prism is extruded along z, so turn it) */
const roof = (w: number, h: number, d: number) => xf(prism(d, h, w), { r: [0, Math.PI / 2, 0] });
const pick = <T,>(R: () => number, a: readonly T[]): T => a[Math.floor(R() * a.length)];

const ACCENTS = ['#c8553a', '#3f7fb0', '#d9a23a', '#8a5fa8', '#3f9a8a', '#d4708f'];

const cabin: Maker = (put, R, ac) => {
  put(box(4.2, 2.4, 3.4), pick(R, ['#c9a06a', '#b98a58', '#d6b78a']), { p: [0, 1.2, 0] });
  put(box(4.6, 0.25, 3.8), '#8a8a82', { p: [0, 0.12, 0] });
  put(roof(4.9, 1.7, 4.0), ac, { p: [0, 2.4, 0] });
  put(box(0.8, 1.5, 0.12), '#5b3b24', { p: [0.7, 0.85, 1.72] });
  put(box(0.7, 0.7, 0.12), '#f3e2a8', { p: [-1.1, 1.4, 1.72] });
  put(box(0.55, 1.6, 0.55), '#8d8277', { p: [1.4, 3.1, -0.7] });
  put(cyl(0.12, 0.12, 0.3, 6), '#e8e4d8', { p: [1.4, 4.0, -0.7] });
  return 3.4;
};

const windmill: Maker = (put, R, ac) => {
  put(cyl(1.3, 2.1, 6.2, 8), '#efe6d2', { p: [0, 3.1, 0] });
  put(cone(1.9, 2.2, 8), ac, { p: [0, 7.3, 0] });
  put(box(0.8, 1.3, 0.12), '#5b3b24', { p: [0, 0.65, 2.02] });
  const a0 = R() * Math.PI;
  for (let i = 0; i < 4; i++) {
    const g = box(0.7, 4.2, 0.08);
    xf(g, { p: [0, 2.4, 0] });
    xf(g, { r: [0, 0, a0 + (i * Math.PI) / 2] });
    xf(g, { p: [0, 6.0, 1.35] });
    put(g, '#f4efe4');
  }
  put(cyl(0.22, 0.22, 0.9, 6), '#5b3b24', { p: [0, 6.0, 1.1], r: [Math.PI / 2, 0, 0] });
  return 2.6;
};

const tents: Maker = (put, R, ac) => {
  put(roof(3.2, 2.2, 3.0), ac, { p: [-2.4, 0, 0] });
  put(roof(2.8, 1.9, 2.6), pick(R, ACCENTS), { p: [2.2, 0, 1.0], r: [0, 0.5, 0] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    put(cyl(0.2, 0.25, 0.3, 5), '#7c7a74', { p: [Math.cos(a) * 0.7, 0.15, 2.8 + Math.sin(a) * 0.7] });
  }
  put(cone(0.35, 0.55, 6), '#e8742a', { p: [0, 0.4, 2.8] });
  put(cyl(0.12, 0.12, 1.4, 5), '#6b4a2f', { p: [-1.4, 0.2, 3.6], r: [0, 0, Math.PI / 2] });
  return 4.8;
};

const barn: Maker = (put, _R, ac) => {
  put(box(6.0, 3.0, 4.6), '#b13a2b', { p: [0, 1.5, 0] });
  put(roof(6.6, 2.4, 5.2), '#5b4a3c', { p: [0, 3.0, 0] });
  put(box(1.8, 2.2, 0.12), '#f3ead6', { p: [0, 1.1, 2.33] });
  put(box(0.18, 2.4, 0.14), ac, { p: [0, 1.1, 2.4], r: [0, 0, 0.6] });
  for (let i = 0; i < 3; i++) put(cyl(0.9, 0.95, 1.1, 8), '#d8b44e', { p: [5.0 + (i % 2) * 0.4, 0.55 + (i === 2 ? 0.9 : 0), i === 2 ? 0.4 : (i - 0.5) * 1.8] });
  return 4.6;
};

const lighthouse: Maker = (put) => {
  for (let i = 0; i < 4; i++) {
    const r0 = 1.9 - i * 0.28, r1 = 1.9 - (i + 1) * 0.28;
    put(cyl(r1, r0, 2.2, 10), i % 2 ? '#c8402f' : '#f4efe4', { p: [0, 1.1 + i * 2.2, 0] });
  }
  put(cyl(1.6, 1.6, 0.3, 10), '#4a4a4a', { p: [0, 9.0, 0] });
  put(cyl(0.8, 0.8, 1.2, 8), '#ffe9a0', { p: [0, 9.8, 0] });
  put(cone(1.1, 1.0, 8), '#c8402f', { p: [0, 10.9, 0] });
  put(cyl(2.5, 2.7, 0.5, 10), '#8d8a84', { p: [0, 0.25, 0] });
  return 2.8;
};

const gazebo: Maker = (put, R, ac) => {
  put(cyl(2.4, 2.5, 0.35, 8), '#d9d2c3', { p: [0, 0.17, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    put(cyl(0.14, 0.14, 2.6, 5), '#f4efe4', { p: [Math.cos(a) * 2.0, 1.6, Math.sin(a) * 2.0] });
  }
  put(cone(3.0, 1.5, 6), ac, { p: [0, 3.65, 0] });
  for (let i = 0; i < 6; i++) {
    const a = R() * Math.PI * 2, d = 3.2 + R() * 0.8;
    put(cone(0.38, 0.5, 5), pick(R, ['#e07aa0', '#f2c94c', '#ffffff', '#b58be0']), { p: [Math.cos(a) * d, 0.25, Math.sin(a) * d] });
  }
  return 3.6;
};

const ruin: Maker = (put, R) => {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, h = 1.8 + R() * 2.6;
    put(cyl(0.45, 0.55, h, 6), '#b7ad98', { p: [Math.cos(a) * 2.6, h / 2, Math.sin(a) * 2.6] });
  }
  put(box(5.4, 0.5, 0.8), '#b7ad98', { p: [0, 3.6, 2.6], r: [0, 0, 0.04] });
  put(box(1.6, 0.9, 1.0), '#9c927e', { p: [0.4, 0.45, -0.4], r: [0, 0.3, 0] });
  put(cyl(0.9, 1.0, 0.8, 8), '#a39984', { p: [-1.2, 0.4, 0.8] });
  return 3.8;
};

const well: Maker = (put, _R, ac) => {
  put(cyl(1.0, 1.1, 0.9, 10), '#a9a190', { p: [0, 0.45, 0] });
  put(cyl(0.8, 0.8, 0.05, 10), '#3f6f95', { p: [0, 0.85, 0] });
  put(box(0.15, 2.0, 0.15), '#6b4a2f', { p: [-1.0, 1.4, 0] });
  put(box(0.15, 2.0, 0.15), '#6b4a2f', { p: [1.0, 1.4, 0] });
  put(roof(2.8, 0.9, 1.8), ac, { p: [0, 2.4, 0] });
  return 1.8;
};

/** Signature extras: small, one per island, make each place feel different. */
const standingStones: Maker = (put, R) => {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, h = 2.2 + R() * 1.6;
    put(box(0.9, h, 0.6), '#9c9a94', { p: [Math.cos(a) * 3.4, h / 2, Math.sin(a) * 3.4], r: [0.05, a, 0.04] });
  }
  put(cyl(0.9, 1.0, 0.5, 8), '#b5b2aa', { p: [0, 0.25, 0] });
  return 4.4;
};
const flowerRing: Maker = (put, R, ac) => {
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, d = 2.6 + R() * 0.5;
    put(cone(0.34, 0.5, 5), i % 2 ? ac : pick(R, ['#ffffff', '#f2c94c', '#e07aa0']), { p: [Math.cos(a) * d, 0.25, Math.sin(a) * d] });
    put(cyl(0.05, 0.05, 0.5, 4), '#4f8a3f', { p: [Math.cos(a) * d, 0.1, Math.sin(a) * d] });
  }
  put(cyl(0.6, 0.7, 0.5, 8), '#b7ad98', { p: [0, 0.25, 0] });
  return 3.6;
};
const flagPoles: Maker = (put, R, ac) => {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2.4;
    put(cyl(0.07, 0.09, 4.4, 5), '#d9d2c3', { p: [x, 2.2, 0] });
    put(box(1.2, 0.7, 0.05), i === 1 ? ac : pick(R, ACCENTS), { p: [x + 0.65, 4.0, 0] });
  }
  return 3.6;
};
const lanterns: Maker = (put, _R, ac) => {
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 2.2;
    put(cyl(0.07, 0.09, 1.8, 5), '#3b3b3b', { p: [x, 0.9, 0] });
    put(box(0.4, 0.4, 0.4), '#ffe9a0', { p: [x, 2.0, 0] });
    put(cone(0.38, 0.35, 4), ac, { p: [x, 2.4, 0] });
  }
  return 4.0;
};


// ---- city kit: loose stylised Indian landmarks, chunky toon shapes ----
const sph = (r: number, ws = 10, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
/** upright arch: two piers and a half-ring on top, opening along z */
const archWay = (put: Put, w: number, h: number, depth: number, col: string) => {
  put(box(w * 0.22, h, depth), col, { p: [-w * 0.39, h / 2, 0] });
  put(box(w * 0.22, h, depth), col, { p: [w * 0.39, h / 2, 0] });
  put(new THREE.TorusGeometry(w * 0.28, w * 0.1, 5, 12, Math.PI), col, { p: [0, h, 0], s: [1, 1, depth / (w * 0.2)] });
  put(box(w, h * 0.16, depth), col, { p: [0, h + w * 0.34, 0] });
};
const car = (put: Put, x: number, z: number, yaw: number, body: string, top: string, long = 1) => {
  const t = (p: [number, number, number]) => ({ p: [x + Math.cos(yaw) * p[0] + Math.sin(yaw) * p[2], p[1], z - Math.sin(yaw) * p[0] + Math.cos(yaw) * p[2]] as [number, number, number], r: [0, yaw, 0] as [number, number, number] });
  put(box(2.6 * long, 0.55, 1.2), body, t([0, 0.55, 0]));
  put(box(1.4 * long, 0.5, 1.05), top, t([-0.1, 1.05, 0]));
  for (const wx of [-0.85, 0.85]) for (const wz of [-0.6, 0.6]) put(cyl(0.28, 0.28, 0.2, 8), '#26262a', { ...t([wx * long, 0.28, wz]), r: [Math.PI / 2, yaw, 0] });
};
const lampRow = (put: Put, n: number, gap: number, col = '#3a3d42') => {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * gap;
    put(cyl(0.07, 0.1, 2.4, 5), col, { p: [x, 1.2, 0] });
    put(sph(0.28, 6, 4), '#ffe9a0', { p: [x, 2.5, 0] });
  }
};

type P3 = [number, number, number];
const _UP = new THREE.Vector3(0, 1, 0), _bq = new THREE.Quaternion(), _bv = new THREE.Vector3();
/** square-section member from a to b (truss chords, diagonals, bracing, chains) */
const beam = (put: Put, a: P3, b: P3, t: number, col: string) => {
  _bv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = box(t, _bv.length(), t);
  g.applyQuaternion(_bq.setFromUnitVectors(_UP, _bv.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  put(g, col);
};
/** semicircular arch outline, base at y=0 */
const roundArchPath = (p: THREE.Path, w: number, h: number) => {
  const a = w / 2, hs = h - a;
  p.moveTo(-a, 0); p.lineTo(-a, hs); p.absarc(0, hs, a, Math.PI, 0, true); p.lineTo(a, 0); p.lineTo(-a, 0);
};
const extrudeZ = (s: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -d / 2);
/** wall slab with a round-arch opening, front at +d/2 */
const rArchWall = (ww: number, wh: number, d: number, aw: number, ah: number) => {
  const s = new THREE.Shape();
  s.moveTo(-ww / 2, 0); s.lineTo(ww / 2, 0); s.lineTo(ww / 2, wh); s.lineTo(-ww / 2, wh); s.lineTo(-ww / 2, 0);
  const h = new THREE.Path(); roundArchPath(h, aw, ah); s.holes.push(h);
  return extrudeZ(s, d);
};
/** filled round-arch slab (blind arch, recess) */
const rArchSolid = (w: number, h: number, d: number) => { const s = new THREE.Shape(); roundArchPath(s, w, h); return extrudeZ(s, d); };
/** closed ring (parapet, railing band) from radius ri to ro, height h, base at y=0 */
const ring = (ri: number, ro: number, h: number, seg = 20) =>
  new THREE.LatheGeometry([new THREE.Vector2(ri, 0), new THREE.Vector2(ro, 0), new THREE.Vector2(ro, h), new THREE.Vector2(ri, h), new THREE.Vector2(ri, 0)], seg);

/** Howrah Bridge: cantilever truss. Towers, curved cantilever arms, suspended span, deck, footpaths. */
const howrah: Maker = (put) => {
  const steel = '#7d7468', dark = '#55504a', stone = '#a99d88', bank = '#c2b49a', deckC = '#5d5b5e', path = '#9b958a';
  const L = 6.0, TX = 3.2, Z = 1.1, D = 1.6, N = 30, P = (2 * L) / N;
  // top chord: low suspended span, arms sweep up to the towers, anchor arms fall to the ends
  const H = (x: number) => {
    const a = Math.abs(x);
    if (a <= 1.6) return 3.3 + 0.15 * (1 - (a / 1.6) ** 2);
    if (a <= TX) return 3.3 + 3.7 * ((a - 1.6) / (TX - 1.6)) ** 1.6;
    return 2.6 + 4.4 * (1 - (a - TX) / (L - TX)) ** 1.3;
  };
  // river, embankments, piers
  put(box(5.4, 0.5, 6.4), '#5f95aa', { p: [0, -0.12, 0] });
  for (const sx of [-1, 1]) {
    put(box(1.4, 0.9, 6.4), bank, { p: [sx * 3.4, -0.15, 0] });
    for (let k = 0; k < 3; k++) put(box(0.25, 0.12, 6.4), stone, { p: [sx * (2.78 + k * 0.22), 0.06 + k * 0.08, 0] });
    put(box(1.3, 2.1, 3.2), stone, { p: [sx * TX, 0.45, 0] });
    put(box(1.4, 0.1, 3.3), '#8e8370', { p: [sx * TX, 0.9, 0] });
    put(box(0.8, 2.1, 3.0), stone, { p: [sx * L, 0.45, 0] });
  }
  const xs = Array.from({ length: N + 1 }, (_, i) => -L + i * P);
  const tower = (i: number) => Math.abs(Math.abs(xs[i]) - TX) < 0.01;
  const hanger = (i: number) => Math.abs(Math.abs(xs[i]) - 1.6) < 0.01;
  for (const zz of [-Z, Z]) {
    for (let i = 0; i <= N; i++) {
      const x = xs[i], h = H(x);
      if (!tower(i)) beam(put, [x, D, zz], [x, h, zz], hanger(i) ? 0.2 : 0.12, hanger(i) ? dark : steel);
      put(box(0.3, 0.3, 0.28), dark, { p: [x, h, zz] });
      if (i % 2 === 0) put(box(0.28, 0.28, 0.27), dark, { p: [x, D, zz] });
      if (i === N) continue;
      const x2 = xs[i + 1], h2 = H(x2);
      beam(put, [x, h, zz], [x2, h2, zz], 0.22, steel);
      beam(put, [x, D, zz], [x2, D, zz], 0.22, steel);
      beam(put, [x, D, zz], [x2, h2, zz], 0.09, steel);
      beam(put, [x, h, zz], [x2, D, zz], 0.09, steel);
    }
  }
  // top lateral struts and bracing between the two truss planes
  for (let i = 0; i <= N; i++) {
    const x = xs[i], h = H(x);
    beam(put, [x, h, -Z], [x, h, Z], 0.12, steel);
    if (i < N && i % 2 === 0) {
      const x2 = xs[i + 1], h2 = H(x2);
      beam(put, [x, h, -Z], [x2, h2, Z], 0.07, dark);
      beam(put, [x, h, Z], [x2, h2, -Z], 0.07, dark);
    }
  }
  // towers: four legs each, rivet bands, portal frames, caps
  for (const sx of [-1, 1]) {
    const x = sx * TX;
    for (const zz of [-Z, Z]) {
      put(box(0.5, 6.2, 0.36), steel, { p: [x, 1.5 + 3.1, zz] });
      for (let y = 2.1; y < 7.5; y += 0.9) put(box(0.56, 0.08, 0.42), dark, { p: [x, y, zz] });
      put(cone(0.3, 0.45, 4), dark, { p: [x, 7.93, zz], r: [0, Math.PI / 4, 0] });
    }
    for (const y of [5.1, 6.3, 7.5]) put(box(0.32, 0.26, 2.2), steel, { p: [x, y, 0] });
    for (const [y1, y2] of [[5.1, 6.3], [6.3, 7.5]]) {
      beam(put, [x, y1, -Z], [x, y2, Z], 0.1, dark);
      beam(put, [x, y1, Z], [x, y2, -Z], 0.1, dark);
    }
    put(box(0.7, 0.2, 2.7), dark, { p: [x, 7.8, 0] });
  }
  // deck, tram rails, cross girders, footpaths with railings
  put(box(12.4, 0.16, 1.96), deckC, { p: [0, 1.62, 0] });
  for (const z of [-0.35, 0.35]) put(box(12.4, 0.03, 0.08), '#3a3a3e', { p: [0, 1.715, z] });
  for (let x = -L; x <= L + 0.01; x += 0.8) put(box(0.12, 0.22, 3.6), dark, { p: [x, 1.43, 0] });
  for (const sz of [-1, 1]) {
    put(box(12.4, 0.1, 0.5), path, { p: [0, 1.6, sz * 1.55] });
    put(box(12.4, 0.05, 0.05), dark, { p: [0, 2.0, sz * 1.78] });
    for (let x = -6.1; x <= 6.11; x += 0.61) put(box(0.05, 0.4, 0.05), dark, { p: [x, 1.85, sz * 1.78] });
  }
  return 6.4;
};

/** Victoria Memorial: white marble, central dome on a colonnaded drum with the angel, corner domes, loggias, portico. */
const victoria: Maker = (put) => {
  const marble = '#f1ede4', shade = '#e2ddd1', trim = '#d6d0c2', dark = '#5e6470', bronze = '#2f3a36';
  // plinth, terrace and front stairs
  put(box(11.0, 1.5, 8.2), '#cfc9bc', { p: [0, -0.45, 0] });
  put(box(10.0, 0.5, 7.2), shade, { p: [0, 0.55, 0] });
  for (let i = 0; i < 4; i++) put(box(3.2 - i * 0.1, 0.44 - i * 0.11, 0.3), shade, { p: [0, 0.3 + (0.44 - i * 0.11) / 2, 3.75 + i * 0.3] });
  const y0 = 0.8;
  // wings with a round-arched loggia on the front, blind arches behind
  put(box(9.6, 2.6, 3.0), marble, { p: [0, y0 + 1.3, -0.1] });
  put(box(9.8, 0.2, 3.2), trim, { p: [0, y0 + 2.7, -0.1] });
  put(box(9.7, 0.14, 3.1), trim, { p: [0, y0 + 0.2, -0.1] });
  for (const sx of [-1, 1]) {
    put(box(1.75, 1.7, 0.04), dark, { p: [sx * 2.95, y0 + 0.85, 1.42] });
    for (const k of [0, 1]) {
      const x = sx * (2.52 + k * 0.86);
      put(rArchWall(0.86, 2.4, 0.36, 0.56, 1.6), marble, { p: [x, y0, 1.6] });
      put(rArchSolid(0.5, 1.2, 0.08), dark, { p: [x, y0 + 0.4, -1.62] });
    }
    put(box(1.78, 0.16, 0.42), trim, { p: [sx * 2.95, y0 + 2.48, 1.6] });
    put(rArchSolid(0.6, 1.4, 0.08), dark, { p: [sx * 4.82, y0 + 0.4, -0.1], r: [0, Math.PI / 2, 0] });
    // balustrade on the wing roof front edge
    for (const x of rowX(2.4, 12)) put(box(0.07, 0.26, 0.07), marble, { p: [sx * (2.95 + x * 0.6), y0 + 2.93, 1.32] });
    put(box(1.8, 0.06, 0.12), trim, { p: [sx * 2.95, y0 + 3.08, 1.32] });
  }
  // corner pavilions: octagonal towers with domes and small chhatris
  for (const sx of [-1, 1]) for (const z of [1.4, -1.6]) {
    const x = sx * 4.6;
    put(cyl(0.75, 0.8, 3.0, 8), marble, { p: [x, y0 + 1.5, z] });
    put(cyl(0.9, 0.9, 0.16, 8), trim, { p: [x, y0 + 3.08, z] });
    put(cyl(0.56, 0.6, 0.5, 8), marble, { p: [x, y0 + 3.41, z] });
    put(roundDome(0.62, 0.75, 8), marble, { p: [x, y0 + 3.66, z] });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      put(cyl(0.025, 0.025, 0.32, 4), marble, { p: [x + Math.cos(a) * 0.14, y0 + 4.55, z + Math.sin(a) * 0.14] });
    }
    put(roundDome(0.2, 0.18, 8), marble, { p: [x, y0 + 4.71, z] });
    put(cone(0.04, 0.22, 5), bronze, { p: [x, y0 + 4.99, z] });
    put(rArchSolid(0.36, 0.9, 0.06), dark, { p: [x, y0 + 1.2, z + (z > 0 ? 0.76 : -0.76)] });
  }
  // central block, portico with columns and pediment
  put(box(4.2, 3.4, 4.6), marble, { p: [0, y0 + 1.7, 0.2] });
  put(box(4.4, 0.22, 4.8), trim, { p: [0, y0 + 3.5, 0.2] });
  put(rArchSolid(1.1, 2.0, 0.08), dark, { p: [0, y0, 2.52] });
  for (const sx of [-1, 1]) for (const y of [0.5, 2.0]) put(rArchSolid(0.4, 0.8, 0.06), dark, { p: [sx * 1.5, y0 + y, 2.52] });
  for (const x of [-1.2, -0.4, 0.4, 1.2]) for (const c of columnParts(0.13, 2.6)) put(c.g, marble, { p: [x, y0 + c.y, 2.95] });
  put(box(3.3, 0.3, 0.9), trim, { p: [0, y0 + 2.75, 2.85] });
  put(prism(3.4, 0.75, 0.9), marble, { p: [0, y0 + 2.9, 2.85] });
  put(box(0.04, 0.04, 0.04), marble, { p: [0, y0 + 2.9, 2.85] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 1.75, z = 0.2 + sz * 2.0;
    for (let k = 0; k < 4; k++) put(cyl(0.035, 0.035, 0.5, 4), marble, { p: [x + (k & 1 ? 0.18 : -0.18), y0 + 3.86, z + (k & 2 ? 0.18 : -0.18)] });
    put(box(0.5, 0.06, 0.5), trim, { p: [x, y0 + 4.14, z] });
    put(roundDome(0.25, 0.25, 8), marble, { p: [x, y0 + 4.17, z] });
  }
  // drum with a ring colonnade, big dome, lantern, angel
  const yd = y0 + 3.61;
  put(box(3.4, 0.4, 3.4), shade, { p: [0, yd + 0.2, 0.2] });
  put(cyl(1.95, 1.95, 0.12, 16), trim, { p: [0, yd + 0.46, 0.2] });
  put(cyl(1.5, 1.5, 1.3, 16), marble, { p: [0, yd + 1.17, 0.2] });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    put(cyl(0.065, 0.075, 1.0, 6), marble, { p: [Math.cos(a) * 1.78, yd + 1.02, 0.2 + Math.sin(a) * 1.78] });
  }
  put(cyl(1.97, 1.97, 0.16, 16), trim, { p: [0, yd + 1.6, 0.2] });
  put(cyl(1.62, 1.62, 0.26, 16), marble, { p: [0, yd + 1.81, 0.2] });
  put(roundDome(1.62, 1.95, 20), marble, { p: [0, yd + 1.94, 0.2] });
  const yl = yd + 3.8;
  put(cyl(0.26, 0.3, 0.5, 8), marble, { p: [0, yl + 0.2, 0.2] });
  put(roundDome(0.32, 0.3, 8), marble, { p: [0, yl + 0.45, 0.2] });
  put(sph(0.12, 8, 5), bronze, { p: [0, yl + 0.82, 0.2] });
  put(cone(0.11, 0.48, 6), bronze, { p: [0, yl + 1.16, 0.2] });
  put(sph(0.07, 6, 4), bronze, { p: [0, yl + 1.45, 0.2] });
  for (const sx of [-1, 1]) put(box(0.32, 0.03, 0.14), bronze, { p: [sx * 0.15, yl + 1.25, 0.15], r: [0, 0, sx * 0.6] });
  put(cyl(0.012, 0.02, 0.32, 4), bronze, { p: [0.12, yl + 1.42, 0.3], r: [0.4, 0, -0.7] });
  return 5.8;
};
const ambassador: Maker = (put) => { car(put, 0, 0, 0.3, '#f2b81c', '#e5a812'); car(put, 3.2, 1.2, -0.4, '#f2b81c', '#e5a812'); return 3.2; };
const tramLine: Maker = (put) => {
  for (let i = 0; i < 3; i++) put(cyl(0.08, 0.1, 3.4, 5), '#3a3d42', { p: [(i - 1) * 3.4, 1.7, 0] });
  put(box(6.9, 0.05, 0.05), '#2a2a2e', { p: [0, 3.3, 0] });
  put(box(2.6, 1.5, 1.2), '#3f8a63', { p: [0, 0.95, 1.5] });
  put(box(2.6, 0.35, 1.2), '#f3efe2', { p: [0, 1.85, 1.5] });
  return 4.2;
};

/** Gateway of India: yellow basalt, tall pointed arch, flanking bays, corner turrets, merlons. */
const gateway: Maker = (put) => {
  const stone = '#dcbc70', trim = '#c8a45c', dark = '#6e5a3a', step = '#b9a27a';
  put(box(10.2, 0.3, 5.0), step, { p: [0, 0.15, 0] });
  put(box(9.4, 0.3, 4.4), '#c4ad82', { p: [0, 0.45, 0] });
  const y0 = 0.6;
  put(archWall(4.6, 5.0, 3.2, 2.3, 3.7), stone, { p: [0, y0, 0] });
  put(box(4.9, 0.28, 3.5), trim, { p: [0, y0 + 5.14, 0] });
  put(box(4.9, 0.18, 3.5), trim, { p: [0, y0 + 3.9, 0] });
  for (const x of rowX(4.4, 9)) put(box(0.3, 0.38, 0.4), stone, { p: [x, y0 + 5.47, 1.5] }), put(box(0.3, 0.38, 0.4), stone, { p: [x, y0 + 5.47, -1.5] });
  for (const sx of [-1, 1]) {
    put(box(2.4, 3.4, 3.0), stone, { p: [sx * 3.5, y0 + 1.7, 0] });
    put(box(2.7, 0.22, 3.3), trim, { p: [sx * 3.5, y0 + 3.5, 0] });
    for (const sz of [-1, 1]) {
      put(archSolid(1.1, 2.0, 0.16), dark, { p: [sx * 3.5, y0 + 0.2, sz * 1.5] });
      put(archSolid(0.6, 0.9, 0.16), dark, { p: [sx * 3.5, y0 + 2.2, sz * 1.5] });
    }
    for (const x of rowX(2.4, 5)) put(box(0.26, 0.34, 0.36), stone, { p: [sx * 3.5 + x, y0 + 3.78, 1.38] }), put(box(0.26, 0.34, 0.36), stone, { p: [sx * 3.5 + x, y0 + 3.78, -1.38] });
    for (const sz of [-1, 1]) {
      const tx = sx * 2.05, tz = sz * 1.45;
      put(cyl(0.34, 0.4, 1.5, 8), stone, { p: [tx, y0 + 5.9, tz] });
      put(cyl(0.44, 0.38, 0.14, 8), trim, { p: [tx, y0 + 6.7, tz] });
      put(onionDome(0.42, 0.75, 14), trim, { p: [tx, y0 + 6.77, tz] });
    }
  }
  put(cyl(1.1, 1.2, 0.7, 12), stone, { p: [0, y0 + 5.6, 0] });
  put(roundDome(1.15, 1.0, 20), '#e8d49a', { p: [0, y0 + 5.95, 0] });
  put(cone(0.07, 0.6, 6), trim, { p: [0, y0 + 7.25, 0] });
  return 5.4;
};

/** CSMT: Victorian Gothic terminus. Banded stone, pointed windows, ribbed octagonal dome, gabled wings. */
const terminus: Maker = (put) => {
  const cream = '#dccaa2', band = '#b0654a', roofC = '#9a4f3a', dark = '#4a3526', pale = '#e6dcc4';
  put(box(11.4, 0.4, 4.4), '#b3a184', { p: [0, 0.2, 0] });
  put(box(10.6, 2.8, 3.4), cream, { p: [0, 1.8, 0] }, false);
  put(box(10.8, 0.16, 3.6), band, { p: [0, 1.3, 0] });
  put(box(10.8, 0.2, 3.6), band, { p: [0, 3.3, 0] });
  for (const sx of [-1, 1]) {
    put(box(2.6, 4.4, 3.6), cream, { p: [sx * 4.0, 2.6, 0] }, false);
    put(box(2.8, 0.18, 3.8), band, { p: [sx * 4.0, 4.0, 0] });
    put(roof(2.9, 1.7, 3.8), roofC, { p: [sx * 4.0, 4.8, 0], r: [0, Math.PI / 2, 0] });
    put(archSolid(0.8, 1.7, 0.14), dark, { p: [sx * 4.0, 2.6, 1.8] });
    for (const sz of [-1, 1]) {
      put(cyl(0.2, 0.26, 2.2, 6), cream, { p: [sx * 5.15, 5.2, sz * 1.5] });
      put(cone(0.3, 0.8, 6), roofC, { p: [sx * 5.15, 6.7, sz * 1.5] });
    }
  }
  put(box(3.4, 5.4, 3.2), cream, { p: [0, 2.9, 0.2] }, false);
  put(box(3.6, 0.2, 3.4), band, { p: [0, 5.6, 0.2] });
  put(archWall(2.2, 2.2, 0.5, 1.2, 1.9), pale, { p: [0, 0.4, 1.9] });
  put(archSolid(1.2, 1.9, 0.2), dark, { p: [0, 0.4, 1.65] });
  for (const y of [3.0, 4.4]) for (const x of [-0.9, 0.9]) put(archSolid(0.5, 1.0, 0.14), dark, { p: [x, y, 1.82] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put(cyl(0.3, 0.34, 1.8, 8), cream, { p: [sx * 1.7, 6.5, sz * 1.4 + 0.2] });
    put(onionDome(0.4, 0.9, 12), roofC, { p: [sx * 1.7, 7.4, sz * 1.4 + 0.2] });
  }
  put(cyl(1.5, 1.6, 0.8, 8), cream, { p: [0, 6.0, 0.2] });
  put(roundDome(1.5, 1.9, 8), pale, { p: [0, 6.4, 0.2] });
  put(cyl(0.38, 0.45, 0.9, 8), cream, { p: [0, 8.3, 0.2] });
  put(onionDome(0.5, 0.9, 10), roofC, { p: [0, 9.2, 0.2] });
  put(cone(0.06, 0.7, 5), dark, { p: [0, 10.1, 0.2] });
  return 6.4;
};
const padmini: Maker = (put) => { car(put, 0, 0, 0.2, '#1c1c20', '#f2c230'); car(put, 3.3, 1.0, -0.5, '#1c1c20', '#f2c230'); return 3.4; };
const doubleDecker: Maker = (put) => {
  put(box(5.2, 1.4, 1.7), '#c8362e', { p: [0, 0.95, 0] });
  put(box(5.0, 1.2, 1.65), '#d8443a', { p: [0, 2.2, 0] });
  put(box(5.1, 0.12, 1.75), '#f3efe2', { p: [0, 1.62, 0] });
  for (const wx of [-1.7, 1.7]) for (const wz of [-0.8, 0.8]) put(cyl(0.38, 0.38, 0.25, 8), '#26262a', { p: [wx, 0.38, wz], r: [Math.PI / 2, 0, 0] });
  return 3.2;
};

/** India Gate: sandstone war memorial arch on a stepped plinth, flame under the arch, canopy behind, chained lawn. */
const indiaGate: Maker = (put) => {
  const sand = '#c9a57a', sandD = '#b58f63', sandL = '#dcc39b', dark = '#3b3735', grass = '#7fae5a', path = '#d8ccb4';
  // lawn and paths
  put(box(10.4, 1.4, 10.8), grass, { p: [0, -0.7, 0] });
  put(box(2.0, 0.06, 10.8), path, { p: [0, 0.03, 0] });
  put(box(10.4, 0.08, 1.0), path, { p: [0, 0.04, 3.6] });
  // stepped plinth
  put(box(7.2, 1.6, 4.4), sandD, { p: [0, -0.5, 0] });
  put(box(6.6, 0.25, 3.8), sand, { p: [0, 0.425, 0] });
  put(box(6.2, 0.2, 3.4), sandL, { p: [0, 0.65, 0] });
  const y0 = 0.75, WH = 5.6, yt = y0 + WH;
  // the arch, framed on both faces, side arches through the piers
  put(rArchWall(5.6, WH, 2.6, 2.4, 4.2), sand, { p: [0, y0, 0] });
  for (const sz of [-1, 1]) {
    put(rArchWall(3.0, 4.7, 0.1, 2.4, 4.2), sandD, { p: [0, y0, sz * 1.35] });
    for (const sx of [-1, 1]) {
      put(box(1.0, 2.0, 0.06), sandD, { p: [sx * 2.0, y0 + 1.4, sz * 1.33] });
      put(box(0.6, 1.4, 0.04), sandL, { p: [sx * 2.0, y0 + 1.4, sz * 1.37] });
      put(box(1.1, 0.12, 0.1), sandL, { p: [sx * 2.0, y0 + 3.2, sz * 1.35] });
    }
  }
  for (const sx of [-1, 1]) {
    put(rArchSolid(1.1, 2.4, 0.06), dark, { p: [sx * 2.81, y0 + 0.3, 0], r: [0, Math.PI / 2, 0] });
    put(rArchWall(1.7, 3.0, 0.08, 1.1, 2.4), sandD, { p: [sx * 2.84, y0 + 0.3, 0], r: [0, Math.PI / 2, 0] });
  }
  // cornice, inscription band with lettering, attic steps, shallow bowl
  put(box(6.0, 0.25, 3.0), sandL, { p: [0, yt + 0.125, 0] });
  put(box(5.4, 0.6, 2.7), sandL, { p: [0, yt + 0.55, 0] });
  for (const sz of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      if (i === 5 || i === 8) continue;
      put(box(0.14, 0.22, 0.04), sandD, { p: [-1.69 + i * 0.26, yt + 0.6, sz * 1.36] });
    }
    for (const sx of [-1, 1]) put(box(0.5, 0.08, 0.04), sandD, { p: [sx * 2.35, yt + 0.6, sz * 1.36] });
  }
  put(box(5.8, 0.15, 2.9), sand, { p: [0, yt + 0.925, 0] });
  put(box(4.6, 0.4, 2.2), sand, { p: [0, yt + 1.2, 0] });
  put(box(3.6, 0.3, 1.8), sandL, { p: [0, yt + 1.55, 0] });
  put(box(2.6, 0.2, 1.4), sand, { p: [0, yt + 1.8, 0] });
  put(cyl(0.75, 0.5, 0.28, 16), sandD, { p: [0, yt + 2.04, 0] });
  // Amar Jawan under the arch: cenotaph, reversed rifle, helmet, four flame urns
  put(box(1.6, 0.06, 1.4), sandL, { p: [0, y0 + 0.03, 0] });
  put(box(0.9, 0.45, 0.5), dark, { p: [0, y0 + 0.285, 0] });
  put(box(0.05, 0.6, 0.05), '#24211f', { p: [0, y0 + 0.81, 0] });
  put(sph(0.11, 8, 5), '#24211f', { p: [0, y0 + 1.15, 0] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put(cyl(0.12, 0.08, 0.3, 8), sandL, { p: [sx * 0.75, y0 + 0.21, sz * 0.55] });
    put(cone(0.08, 0.26, 6), '#ff9a3c', { p: [sx * 0.75, y0 + 0.49, sz * 0.55] });
  }
  // canopy (chhatri) behind the gate
  const cz = -4.4;
  put(box(1.8, 1.2, 1.8), sandD, { p: [0, -0.3, cz] });
  put(box(1.6, 0.15, 1.6), sandL, { p: [0, 0.375, cz] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(cyl(0.09, 0.11, 2.0, 8), sand, { p: [sx * 0.55, 1.45, cz + sz * 0.55] });
  put(box(1.5, 0.25, 1.5), sandL, { p: [0, 2.575, cz] });
  put(cyl(0.72, 0.78, 0.2, 8), sand, { p: [0, 2.8, cz] });
  put(roundDome(0.62, 0.62, 12), sandL, { p: [0, 2.9, cz] });
  put(cone(0.06, 0.32, 6), sandD, { p: [0, 3.66, cz] });
  // bollard ring with chains, open on the front and back paths
  const posts: [number, number][] = [];
  for (let x = -4.2; x <= 4.21; x += 0.7) posts.push([x, 3.0]);
  for (let z = 2.25; z >= -2.26; z -= 0.75) posts.push([4.2, z]);
  for (let x = 4.2; x >= -4.21; x -= 0.7) posts.push([x, -3.0]);
  for (let z = -2.25; z <= 2.26; z += 0.75) posts.push([-4.2, z]);
  posts.forEach(([x, z], i) => {
    put(cyl(0.06, 0.07, 0.4, 6), '#f0ece2', { p: [x, 0.28, z] });
    const [x2, z2] = posts[(i + 1) % posts.length];
    if (Math.abs(z - z2) < 0.01 && Math.abs(x + x2) / 2 < 1.0) return;
    beam(put, [x, 0.4, z], [x2, 0.4, z2], 0.025, dark);
  });
  return 5.5;
};

/** fluted shaft: n flutes, kind round / angular / alternating, amplitude a (fraction of radius) */
const fluted = (rb: number, rt: number, h: number, n: number, kind: 'round' | 'angular' | 'alt', a: number) => {
  const g = new THREE.CylinderGeometry(rt, rb, h, n * 6, 1, true);
  const p = g.attributes.position, S = n * 6;
  for (let i = 0; i < p.count; i++) {
    let t = Math.atan2(p.getX(i), p.getZ(i));
    if (t < 0) t += Math.PI * 2;
    const k = Math.round((t / (Math.PI * 2)) * S) % S, u = (k % 6) / 6, fi = Math.floor(k / 6);
    const round = kind === 'round' || (kind === 'alt' && fi % 2 === 0);
    const bump = round ? Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) : 1 - Math.abs(2 * u - 1);
    const f = 1 + a * bump;
    p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f);
  }
  g.deleteAttribute('normal');
  return g;
};

/** Qutub Minar: five fluted storeys with muqarnas balconies, marble top, cupola. Alai Darwaza, iron pillar, arcade ruins. */
const qutub: Maker = (put) => {
  const red = '#b0583e', band = '#8e4430', marble = '#ece6da', stone = '#b9ab95', ruin = '#a8826a', grass = '#86ad5e', path = '#cdbb9a';
  put(box(9.6, 1.4, 9.6), grass, { p: [0, -0.6, 0] });
  put(box(1.2, 0.04, 2.9), path, { p: [0, 0.12, 3.35] });
  put(box(3.8, 1.0, 3.8), band, { p: [0, 0, 0] });
  put(box(4.0, 0.08, 4.0), stone, { p: [0, 0.54, 0] });
  put(cyl(1.85, 1.95, 0.16, 16), red, { p: [0, 0.66, 0] });
  const y0 = 0.74, HS = [3.3, 2.6, 2.2, 1.9, 1.6], TOT = HS.reduce((s, h) => s + h, 0);
  const rAt = (y: number) => 1.55 - ((y - y0) / TOT) * 0.95;
  const KIND: ('alt' | 'round' | 'angular')[] = ['alt', 'round', 'angular', 'round', 'round'];
  let y = y0;
  HS.forEach((h, i) => {
    const rb = rAt(y), rt = rAt(y + h), col = i < 3 ? red : marble, bc = i < 3 ? band : red;
    const n = i === 0 ? 16 : 12;
    put(fluted(rb, rt, h, n, KIND[i], 0.1), col, { p: [0, y + h / 2, 0] });
    // inscription bands hugging the flutes
    for (const f of i < 3 ? [0.22, 0.5] : [0.3, 0.7]) {
      const yb = y + h * f;
      put(fluted(rAt(yb - 0.08) * 1.045, rAt(yb + 0.08) * 1.045, 0.16, n, KIND[i], 0.1), bc, { p: [0, yb, 0] });
    }
    // balcony on stepped muqarnas corbels with brackets and a parapet
    const yt = y + h, r = rAt(yt) * 1.1;
    for (let k = 0; k < 3; k++) put(cyl(r + 0.1 * (k + 1), r + 0.1 * k, 0.12, 16), k === 1 ? bc : col, { p: [0, yt - 0.3 + k * 0.12, 0] });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      put(box(0.07, 0.14, 0.2), bc, { p: [Math.sin(a) * (r + 0.3), yt - 0.06, Math.cos(a) * (r + 0.3)], r: [0, a, 0] });
    }
    put(cyl(r + 0.42, r + 0.42, 0.1, 20), col, { p: [0, yt + 0.05, 0] });
    put(ring(r + 0.35, r + 0.41, 0.26, 20), i < 3 ? red : marble, { p: [0, yt + 0.1, 0] });
    put(ring(r + 0.34, r + 0.42, 0.05, 20), bc, { p: [0, yt + 0.36, 0] });
    y = yt;
  });
  // cupola on the top balcony
  put(cyl(0.6, 0.6, 0.1, 12), marble, { p: [0, y + 0.15, 0] });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    put(cyl(0.04, 0.04, 0.7, 6), marble, { p: [Math.sin(a) * 0.42, y + 0.55, Math.cos(a) * 0.42] });
  }
  put(cyl(0.58, 0.58, 0.08, 12), red, { p: [0, y + 0.94, 0] });
  put(roundDome(0.5, 0.42, 12), marble, { p: [0, y + 0.98, 0] });
  put(cone(0.05, 0.3, 6), band, { p: [0, y + 1.55, 0] });
  // iron pillar on a railed platform
  const ix = -2.9, iz = 2.3;
  put(box(1.0, 1.0, 1.0), stone, { p: [ix, -0.1, iz] });
  put(cyl(0.09, 0.11, 2.4, 10), '#3b3632', { p: [ix, 1.6, iz] });
  put(cyl(0.15, 0.1, 0.2, 10), '#3b3632', { p: [ix, 2.9, iz] });
  put(cyl(0.07, 0.15, 0.14, 10), '#3b3632', { p: [ix, 3.07, iz] });
  const c4: P3[] = [[ix - 0.45, 0.78, iz - 0.45], [ix + 0.45, 0.78, iz - 0.45], [ix + 0.45, 0.78, iz + 0.45], [ix - 0.45, 0.78, iz + 0.45]];
  c4.forEach((c, i) => {
    put(box(0.05, 0.4, 0.05), '#4a4440', { p: [c[0], 0.6, c[2]] });
    beam(put, c, c4[(i + 1) % 4], 0.03, '#4a4440');
  });
  // Alai Darwaza: square domed gate, pointed arches with marble frames
  const ax = 2.7, az = 1.5, ay = 0.4;
  put(box(2.4, 0.8, 2.4), band, { p: [ax, 0, az] });
  for (const s of [-1, 1]) {
    put(archWall(2.0, 1.9, 0.25, 0.9, 1.5), red, { p: [ax, ay, az + s * 0.875] });
    put(archWall(1.5, 1.9, 0.25, 0.9, 1.5), red, { p: [ax + s * 0.875, ay, az], r: [0, Math.PI / 2, 0] });
    put(archWall(1.2, 1.7, 0.04, 0.9, 1.5), marble, { p: [ax, ay, az + s * 1.02] });
    put(archWall(1.2, 1.7, 0.04, 0.9, 1.5), marble, { p: [ax + s * 1.02, ay, az], r: [0, Math.PI / 2, 0] });
  }
  put(box(2.06, 0.12, 2.06), marble, { p: [ax, ay + 1.78, az] });
  put(box(2.12, 0.14, 2.12), band, { p: [ax, ay + 1.97, az] });
  put(cyl(0.85, 0.9, 0.25, 16), red, { p: [ax, ay + 2.165, az] });
  put(roundDome(0.88, 0.75, 16), marble, { p: [ax, ay + 2.29, az] });
  put(cone(0.06, 0.22, 6), band, { p: [ax, ay + 3.15, az] });
  // arcade ruins: pillar rows, broken lintels, a pointed screen arch
  for (let k = 0; k < 6; k++) {
    const x = -3.6 + k * 0.5;
    for (const z of [-2.5, -3.0]) put(box(0.18, 1.5, 0.18), ruin, { p: [x, 0.85, z] });
    if (k % 3 !== 2) put(box(0.6, 0.14, 0.7), ruin, { p: [x + 0.25, 1.67, -2.75] });
  }
  put(archWall(2.4, 2.6, 0.3, 1.2, 2.0), ruin, { p: [-1.0, 0.1, -3.5] });
  put(box(0.7, 0.35, 0.3), ruin, { p: [-1.75, 2.87, -3.5] });
  put(box(0.4, 0.2, 0.3), ruin, { p: [-0.1, 2.8, -3.5] });
  return 4.0;
};
const autoRickshaw: Maker = (put) => {
  for (const [x, z, yw] of [[0, 0, 0.3], [2.8, 1.3, -0.5]] as const) {
    put(box(1.5, 0.6, 1.0), '#f0c52a', { p: [x, 0.7, z], r: [0, yw, 0] });
    put(box(1.4, 0.9, 1.0), '#2f7d4f', { p: [x - 0.1, 1.45, z], r: [0, yw, 0] });
    put(box(1.5, 0.1, 1.1), '#2f7d4f', { p: [x - 0.1, 1.95, z], r: [0, yw, 0] });
    for (const wz of [-0.4, 0.4]) put(cyl(0.26, 0.26, 0.16, 8), '#26262a', { p: [x + 0.6, 0.26, z + wz], r: [Math.PI / 2, yw, 0] });
  }
  return 2.8;
};
const boulevardLamps: Maker = (put) => { lampRow(put, 5, 2.2); return 5.2; };

/** place geometry on face k of a square plan: distance `dist` out from (cx,cz), `lat` sideways, facing outward (angle a) */
const onFace = (put: Put, g: THREE.BufferGeometry, col: string, cx: number, cz: number, a: number, dist: number, lat: number, y: number) =>
  put(g, col, { p: [cx + Math.sin(a) * dist + Math.cos(a) * lat, y, cz + Math.cos(a) * dist - Math.sin(a) * lat], r: [0, a, 0] });

/** Hawa Mahal: five storeys of pink sandstone oriel windows, scalloped parapets, domed pavilions, courtyard gate wall. */
const hawaMahal: Maker = (put) => {
  const pink = '#e6937c', pinkD = '#c9705c', cream = '#f6e3c8', dark = '#4a3a36', court = '#e2c9a2';
  put(box(10.6, 1.4, 9.0), court, { p: [0, -0.7, 0.8] });
  // courtyard gate wall with a round arch and a few merlons
  put(rArchWall(9.8, 1.5, 0.34, 1.8, 1.3), pink, { p: [0, 0, 4.3] });
  put(box(10.0, 0.1, 0.46), cream, { p: [0, 1.55, 4.3] });
  for (let k = 0; k < 11; k++) put(box(0.3, 0.3, 0.2), pinkD, { p: [-4.5 + k * 0.9, 1.75, 4.3] });
  put(box(1.8, 0.04, 2.4), '#bda37e', { p: [0, 0.03, 2.9] });
  // ground storey with arched doors
  put(rArchWall(8.6, 1.8, 2.3, 1.5, 1.5), pink, { p: [0, 0, 0] });
  put(box(8.8, 0.12, 2.5), cream, { p: [0, 1.86, 0] });
  const W = [8.4, 7.6, 6.2, 4.8, 3.4], D = [2.2, 2.0, 1.7, 1.4, 1.1], SH = 1.3;
  W.forEach((w, i) => {
    const d = D[i], yb = 1.92 + i * (SH + 0.06), zf = d / 2;
    put(box(w, SH, d), pink, { p: [0, yb + SH / 2, 0] });
    put(box(w + 0.24, 0.1, d + 0.24), cream, { p: [0, yb + SH + 0.05, 0] });
    put(box(w + 0.1, 0.08, d + 0.1), pinkD, { p: [0, yb + 0.04, 0] });
    const n = Math.max(2, Math.round(w / 1.15)), sp = w / n;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + sp * (k + 0.5);
      // jharokha: projecting oriel, cream frame, dark lattice opening, hip roof
      put(box(0.8, 0.98, 0.3), cream, { p: [x, yb + 0.66, zf + 0.12] });
      put(box(0.54, 0.66, 0.06), dark, { p: [x, yb + 0.68, zf + 0.28] });
      put(box(0.04, 0.66, 0.07), cream, { p: [x, yb + 0.68, zf + 0.29] });
      put(box(0.54, 0.04, 0.07), cream, { p: [x, yb + 0.68, zf + 0.29] });
      put(cone(0.58, 0.3, 4), pinkD, { p: [x, yb + 1.3, zf + 0.12], r: [0, Math.PI / 4, 0] });
      put(sph(0.05, 4, 3), cream, { p: [x, yb + 1.48, zf + 0.12] });
      // small blind window on the back
      put(box(0.5, 0.7, 0.05), cream, { p: [x, yb + 0.65, -zf - 0.03] });
      put(box(0.34, 0.5, 0.06), dark, { p: [x, yb + 0.65, -zf - 0.04] });
    }
    // scalloped parapet front and back
    const ys = yb + SH + 0.1, ns = Math.round(w / 0.36);
    for (let m = 0; m < ns; m++) {
      const x = -w / 2 + (w * (m + 0.5)) / ns;
      for (const z of [zf + 0.1, -zf - 0.1]) put(sph(0.17, 6, 4), cream, { p: [x, ys + 0.04, z], s: [1, 1.15, 0.45] });
    }
  });
  // domed pavilions on the top storey
  const yt = 1.92 + 4 * (SH + 0.06) + SH + 0.1;
  for (const [x, hh] of [[-1.1, 0.4], [0, 0.7], [1.1, 0.4]] as const) {
    for (const [px, pz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) put(cyl(0.035, 0.04, 0.5 + hh, 6), cream, { p: [x + px, yt + (0.5 + hh) / 2, pz] });
    put(cyl(0.34, 0.34, 0.08, 10), cream, { p: [x, yt + 0.54 + hh, 0] });
    put(roundDome(0.32, 0.4, 12), pinkD, { p: [x, yt + 0.58 + hh, 0] });
    put(cone(0.04, 0.22, 5), cream, { p: [x, yt + 1.08 + hh, 0] });
  }
  return 6.2;
};

/** Jantar Mantar: Samrat Yantra sundial. Stair gnomon with two graduated quadrant arcs on a paved court. */
const jantarMantar: Maker = (put) => {
  const stone = '#e4c9a4', stoneD = '#caa87e', pink = '#d98c76', dark = '#4a3a36';
  const L = 2.2, H = 2.8, T = 0.5;
  put(box(7.0, 1.2, 5.6), '#e2cfae', { p: [0, -0.6, 0] });
  put(box(5.6, 0.14, 4.4), stoneD, { p: [0, 0.07, 0] });
  // gnomon: right triangle, rises towards +x, with a chhatri at the apex
  const g = new THREE.Shape();
  g.moveTo(-L, 0); g.lineTo(L, 0); g.lineTo(L, H); g.lineTo(-L, 0);
  const geo = extrudeZ(g, T).rotateY(0);
  put(geo, stone, { p: [0, 0.14, 0] });
  for (let k = 1; k < 9; k++) put(box(0.3, 0.05, T + 0.08), stoneD, { p: [-L + (k / 9) * 2 * L * 0.96, 0.14 + (k / 9) * H * 0.98 + 0.02, 0] });
  put(box(0.7, 0.1, 0.7), stoneD, { p: [L - 0.3, 0.14 + H + 0.05, 0] });
  for (const [px, pz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) put(cyl(0.04, 0.04, 0.55, 6), stone, { p: [L - 0.3 + px, 0.14 + H + 0.38, pz] });
  put(roundDome(0.38, 0.4, 12), pink, { p: [L - 0.3, 0.14 + H + 0.66, 0] });
  put(cone(0.04, 0.2, 5), stone, { p: [L - 0.3, 0.14 + H + 1.05, 0] });
  // quadrant arcs either side, centred on the apex, from the vertical down to the slope
  const ang0 = Math.PI + Math.atan(H / (2 * L)) + 0.12, ang1 = Math.PI * 1.5;
  const Ro = 2.5, Ri = 2.1;
  const q = new THREE.Shape();
  q.absarc(0, 0, Ro, ang0, ang1, false);
  q.absarc(0, 0, Ri, ang1, ang0, true);
  for (const s of [-1, 1]) {
    put(extrudeZ(q, 0.16), pink, { p: [L, 0.14 + H, s * (T / 2 + 0.3)] });
    for (let k = 0; k <= 10; k++) {
      const a = ang0 + ((ang1 - ang0) * k) / 10;
      put(box(0.05, 0.04, 0.2), dark, { p: [L + Math.cos(a) * (Ro + 0.01), 0.14 + H + Math.sin(a) * (Ro + 0.01), s * (T / 2 + 0.3)], r: [0, 0, a] });
    }
  }
  // two small hemispherical bowl dials
  for (const z of [-1.9, 1.9]) {
    put(cyl(0.7, 0.75, 0.22, 14), stoneD, { p: [-1.8, 0.25, z] });
    put(cyl(0.55, 0.55, 0.05, 14), dark, { p: [-1.8, 0.37, z] });
  }
  return 4.2;
};

/** cycle rickshaw: passenger cab with a hood behind a pedalling cycle */
const cycleRickshaw: Maker = (put) => {
  for (const [x, z, yw] of [[0, 0, 0.25], [3, 1.5, -0.4]] as const) {
    const t = (p: P3): { p: P3; r: P3 } => ({ p: [x + Math.cos(yw) * p[0] + Math.sin(yw) * p[2], p[1], z - Math.sin(yw) * p[0] + Math.cos(yw) * p[2]], r: [0, yw, 0] });
    const col = x === 0 ? '#2f8a6a' : '#d4708f';
    put(box(1.1, 0.12, 1.0), col, t([-0.5, 0.55, 0]));
    put(box(0.12, 0.5, 1.0), col, t([-1.0, 0.85, 0]));
    put(box(0.9, 0.18, 0.85), '#e6e0d2', t([-0.5, 0.72, 0]));
    put(box(1.3, 0.07, 1.1), '#d9a23a', { ...t([-0.55, 1.65, 0]), r: [0, yw, 0.15] });
    put(box(0.06, 0.9, 0.06), '#3a3d42', t([-0.1, 1.15, 0.45]));
    put(box(0.06, 0.9, 0.06), '#3a3d42', t([-0.1, 1.15, -0.45]));
    for (const wz of [-0.6, 0.6]) put(cyl(0.38, 0.38, 0.06, 10), '#26262a', { ...t([-0.5, 0.38, wz]), r: [Math.PI / 2, yw, 0] });
    put(box(1.2, 0.07, 0.07), '#3a3d42', t([0.55, 0.65, 0]));
    put(cyl(0.38, 0.38, 0.06, 10), '#26262a', { ...t([1.15, 0.38, 0]), r: [Math.PI / 2, yw, 0] });
    put(box(0.3, 0.07, 0.3), '#3a3d42', t([0.6, 1.0, 0]));
  }
  return 3.6;
};

/** Taj Mahal: marble mausoleum on a plinth, big onion dome, corner chhatris, four minarets, reflecting channel. */
const taj: Maker = (put) => {
  const marble = '#f6f2e8', marbleD = '#e3dccb', sand = '#c9674a', dark = '#3d3a3c', water = '#8fc9d6', green = '#5f9a52', grass = '#9bc46c';
  const cx = 0, cz = -1;
  put(box(9.6, 1.4, 12.4), grass, { p: [0, -0.7, 0.8] });
  put(box(1.6, 0.04, 3.6), sand, { p: [0, 0.03, 5.0] });
  // plinth with a step
  put(box(8.6, 1.0, 8.6), marbleD, { p: [cx, 0.4, cz] });
  put(box(8.2, 0.1, 8.2), marble, { p: [cx, 0.95, cz] });
  const y0 = 1.0, BH = 3.0;
  // octagonal main body with four pishtaq portals and chamfer niches
  put(cyl(1.95, 1.95, BH, 8), marble, { p: [cx, y0 + BH / 2, cz], r: [0, Math.PI / 8, 0] });
  put(cyl(2.02, 2.02, 0.14, 8), marbleD, { p: [cx, y0 + BH + 0.07, cz], r: [0, Math.PI / 8, 0] });
  put(cyl(2.0, 2.0, 0.12, 8), marbleD, { p: [cx, y0 + 0.06, cz], r: [0, Math.PI / 8, 0] });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    onFace(put, rArchWall(2.2, 3.1, 0.3, 1.1, 2.3), marble, cx, cz, a, 1.87, 0, y0);
    onFace(put, rArchSolid(1.1, 2.3, 0.1), dark, cx, cz, a, 1.8, 0, y0);
    for (const lat of [-0.82, 0.82]) {
      onFace(put, rArchSolid(0.36, 0.9, 0.06), dark, cx, cz, a, 2.0, lat, y0 + 0.3);
      onFace(put, rArchSolid(0.36, 0.9, 0.06), dark, cx, cz, a, 2.0, lat, y0 + 1.5);
    }
    onFace(put, box(2.4, 0.16, 0.36), marbleD, cx, cz, a, 1.87, 0, y0 + BH - 0.05);
    const b = a + Math.PI / 4;
    onFace(put, rArchSolid(0.7, 1.5, 0.06), dark, cx, cz, b, 1.82, 0, y0 + 0.5);
    onFace(put, rArchSolid(0.6, 0.9, 0.06), dark, cx, cz, b, 1.82, 0, y0 + 2.0);
    // small chhatri over each chamfer corner
    const px = cx + Math.sin(b) * 1.55, pz = cz + Math.cos(b) * 1.55, yc = y0 + BH + 0.14;
    for (const [qx, qz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) put(cyl(0.025, 0.03, 0.5, 6), marble, { p: [px + qx, yc + 0.25, pz + qz] });
    put(cyl(0.24, 0.24, 0.06, 10), marble, { p: [px, yc + 0.53, pz] });
    put(roundDome(0.22, 0.28, 10), marble, { p: [px, yc + 0.56, pz] });
    put(cone(0.025, 0.16, 5), '#d9b64a', { p: [px, yc + 0.84, pz] });
  }
  // drum, onion dome, gilded finial
  const yd = y0 + BH + 0.14;
  put(cyl(1.12, 1.18, 0.8, 16), marble, { p: [cx, yd + 0.4, cz] });
  put(cyl(1.2, 1.2, 0.08, 16), marbleD, { p: [cx, yd + 0.84, cz] });
  put(onionDome(1.3, 2.5, 24), marble, { p: [cx, yd + 0.86, cz] });
  put(cyl(0.04, 0.05, 0.6, 6), '#d9b64a', { p: [cx, yd + 3.65, cz] });
  put(sph(0.08, 6, 4), '#d9b64a', { p: [cx, yd + 3.8, cz] });
  put(new THREE.TorusGeometry(0.1, 0.02, 4, 8, Math.PI * 1.5), '#d9b64a', { p: [cx, yd + 4.0, cz], r: [0, 0, Math.PI * 0.75] });
  // four minarets at the plinth corners: three tiers, balconies, domed chhatri
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const mx = cx + sx * 3.7, mz = cz + sz * 3.7, yb = 1.05;
    put(cyl(0.6, 0.66, 0.5, 8), marbleD, { p: [mx, yb + 0.25, mz] });
    let y = yb + 0.5;
    [[0.38, 0.34, 1.5], [0.34, 0.3, 1.4], [0.3, 0.27, 1.3]].forEach(([rb, rt, h], i) => {
      put(cyl(rt, rb, h, 8), marble, { p: [mx, y + h / 2, mz], r: [0, Math.PI / 8, 0] });
      put(cyl(rt + 0.03, rt + 0.03, 0.08, 8), marbleD, { p: [mx, y + h * 0.5, mz] });
      y += h;
      if (i < 2) {
        put(cyl(0.5, 0.42, 0.12, 12), marbleD, { p: [mx, y + 0.06, mz] });
        put(ring(0.44, 0.5, 0.2, 12), marble, { p: [mx, y + 0.12, mz] });
      }
    });
    put(cyl(0.46, 0.4, 0.12, 12), marbleD, { p: [mx, y + 0.06, mz] });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      put(cyl(0.03, 0.035, 0.6, 6), marble, { p: [mx + Math.sin(a) * 0.3, y + 0.42, mz + Math.cos(a) * 0.3] });
    }
    put(cyl(0.38, 0.38, 0.06, 10), marble, { p: [mx, y + 0.75, mz] });
    put(roundDome(0.36, 0.42, 12), marble, { p: [mx, y + 0.78, mz] });
    put(cone(0.035, 0.22, 5), '#d9b64a', { p: [mx, y + 1.3, mz] });
  }
  // reflecting channel with a central tank, cypress rows
  put(box(1.5, 0.05, 3.6), marbleD, { p: [0, 0.02, 5.0] });
  put(box(0.96, 0.05, 3.5), water, { p: [0, 0.06, 5.0] });
  put(cyl(0.85, 0.9, 0.12, 16), marbleD, { p: [0, 0.05, 4.9] });
  put(cyl(0.7, 0.7, 0.08, 16), water, { p: [0, 0.12, 4.9] });
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z = 3.6 + k * 0.95;
    put(cyl(0.04, 0.05, 0.25, 5), '#6b4a2e', { p: [sx * 1.45, 0.12, z] });
    put(cone(0.2, 1.0, 6), green, { p: [sx * 1.45, 0.72, z] });
  }
  return 6.8;
};

/** tonga: horse-drawn cart with a bench seat and a canopy */
const tonga: Maker = (put) => {
  const wood = '#8a5a3a', cloth = '#d9a23a';
  put(box(1.7, 0.12, 1.1), wood, { p: [0, 0.8, 0] });
  put(box(0.1, 0.7, 1.1), wood, { p: [-0.8, 1.15, 0] });
  put(box(0.7, 0.14, 0.9), '#c8553a', { p: [-0.3, 0.95, 0] });
  for (const [px, pz] of [[-0.8, -0.5], [-0.8, 0.5], [0.5, -0.5], [0.5, 0.5]]) put(box(0.05, 1.0, 0.05), wood, { p: [px, 1.5, pz] });
  put(box(1.7, 0.07, 1.2), cloth, { p: [-0.15, 2.02, 0], r: [0, 0, 0.05] });
  for (const wz of [-0.62, 0.62]) {
    put(cyl(0.5, 0.5, 0.08, 12), '#2a2a2e', { p: [0, 0.5, wz], r: [Math.PI / 2, 0, 0] });
    put(cyl(0.08, 0.08, 0.12, 6), wood, { p: [0, 0.5, wz], r: [Math.PI / 2, 0, 0] });
  }
  // shafts and horse
  beam(put, [0.8, 0.85, -0.35], [2.3, 1.05, -0.3], 0.05, wood);
  beam(put, [0.8, 0.85, 0.35], [2.3, 1.05, 0.3], 0.05, wood);
  const hc = '#8b5a38';
  put(box(1.2, 0.55, 0.42), hc, { p: [2.7, 1.3, 0] });
  put(box(0.3, 0.7, 0.26), hc, { p: [3.4, 1.65, 0], r: [0, 0, -0.5] });
  put(box(0.46, 0.22, 0.2), hc, { p: [3.7, 1.95, 0], r: [0, 0, -0.2] });
  put(box(0.1, 0.12, 0.08), '#2a2018', { p: [3.7, 1.65, 0] });
  put(box(0.5, 0.1, 0.1), '#2a2018', { p: [2.0, 1.4, 0], r: [0, 0, 0.5] });
  for (const [lx, lz] of [[2.25, -0.14], [2.25, 0.14], [3.15, -0.14], [3.15, 0.14]]) put(box(0.1, 0.8, 0.1), hc, { p: [lx, 0.45, lz] });
  return 3.8;
};

/** Charminar: four-arch gateway with an upper arcade, roof parapet and four tall corner minarets. */
const charminar: Maker = (put) => {
  const stone = '#ebdfc6', stoneD = '#cdbd9c', dark = '#3a3430', gold = '#d9b64a';
  put(box(8.2, 1.4, 8.2), '#d4c6a2', { p: [0, -0.7, 0] });
  put(box(6.4, 0.5, 6.4), stoneD, { p: [0, 0.25, 0] });
  const y0 = 0.5, H1 = 3.6;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    onFace(put, rArchWall(4.4, H1, 0.9, 2.2, 2.9), stone, 0, 0, a, 1.75, 0, y0);
    onFace(put, rArchSolid(1.3, 1.8, 0.06), dark, 0, 0, a, 2.22, 0, y0 + H1 - 0.7);
  }
  put(box(4.6, 0.2, 4.6), stoneD, { p: [0, y0 + H1 + 0.1, 0] });
  put(box(4.9, 0.14, 4.9), stone, { p: [0, y0 + H1 + 0.27, 0] });
  // upper arcade
  const y1 = y0 + H1 + 0.34, H2 = 1.1;
  put(box(4.0, H2, 4.0), stone, { p: [0, y1 + H2 / 2, 0] });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    for (let m = 0; m < 5; m++) onFace(put, rArchSolid(0.4, 0.75, 0.06), dark, 0, 0, a, 2.01, -1.5 + m * 0.75, y1 + 0.18);
  }
  put(box(4.4, 0.16, 4.4), stoneD, { p: [0, y1 + H2 + 0.08, 0] });
  // roof parapet of small domes, rooftop mosque
  const yr = y1 + H2 + 0.16;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    for (let m = 0; m < 6; m++) onFace(put, sph(0.14, 6, 4), stone, 0, 0, a, 2.1, -1.65 + m * 0.66, yr + 0.1);
  }
  put(box(1.8, 0.7, 1.8), stone, { p: [0, yr + 0.35, 0] });
  put(cyl(0.7, 0.7, 0.14, 14), stoneD, { p: [0, yr + 0.77, 0] });
  put(roundDome(0.68, 0.62, 14), stone, { p: [0, yr + 0.82, 0] });
  put(cone(0.04, 0.24, 5), gold, { p: [0, yr + 1.55, 0] });
  // corner minarets
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const mx = sx * 2.3, mz = sz * 2.3;
    put(cyl(0.64, 0.7, 0.4, 10), stoneD, { p: [mx, y0 + 0.2, mz] });
    put(cyl(0.5, 0.56, 3.9, 12), stone, { p: [mx, y0 + 0.4 + 1.95, mz] });
    for (const yy of [1.4, 2.8]) put(cyl(0.53, 0.53, 0.1, 12), stoneD, { p: [mx, yy, mz] });
    let y = y0 + 4.3;
    put(cyl(0.7, 0.58, 0.14, 14), stoneD, { p: [mx, y + 0.07, mz] });
    put(ring(0.58, 0.68, 0.24, 14), stone, { p: [mx, y + 0.14, mz] });
    put(cyl(0.4, 0.46, 1.4, 12), stone, { p: [mx, y + 0.7, mz] });
    y += 1.4;
    put(cyl(0.54, 0.42, 0.12, 12), stoneD, { p: [mx, y + 0.06, mz] });
    put(ring(0.44, 0.52, 0.2, 12), stone, { p: [mx, y + 0.12, mz] });
    put(cyl(0.3, 0.36, 0.9, 10), stone, { p: [mx, y + 0.57, mz] });
    y += 1.02;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      put(cyl(0.03, 0.035, 0.5, 6), stone, { p: [mx + Math.sin(a) * 0.26, y + 0.25, mz + Math.cos(a) * 0.26] });
    }
    put(cyl(0.36, 0.36, 0.07, 10), stoneD, { p: [mx, y + 0.53, mz] });
    put(onionDome(0.34, 0.75, 14), stone, { p: [mx, y + 0.56, mz] });
    put(cone(0.03, 0.22, 5), gold, { p: [mx, y + 1.4, mz] });
  }
  return 5.2;
};

/** bangle stalls: striped awning over tables piled with coloured bangles */
const bangleStall: Maker = (put, R) => {
  const cols = ['#c8553a', '#d9a23a', '#3f7fb0', '#8a5fa8', '#3f9a8a', '#d4708f', '#7fae52'];
  for (const [x, z, yw] of [[0, 0, 0.15], [3.2, 1.6, -0.45]] as const) {
    const t = (p: P3): { p: P3; r: P3 } => ({ p: [x + Math.cos(yw) * p[0] + Math.sin(yw) * p[2], p[1], z - Math.sin(yw) * p[0] + Math.cos(yw) * p[2]], r: [0, yw, 0] });
    put(box(2.0, 0.08, 0.9), '#7a5a3a', t([0, 0.72, 0]));
    for (const px of [-0.9, 0.9]) for (const pz of [-0.38, 0.38]) put(box(0.07, 0.72, 0.07), '#6b4a2e', t([px, 0.36, pz]));
    for (const px of [-0.95, 0.95]) put(box(0.06, 2.0, 0.06), '#6b4a2e', t([px, 1.0, -0.45]));
    for (let k = 0; k < 8; k++) put(box(0.27, 0.06, 1.15), k % 2 ? '#f4efe2' : pick(R, ['#c8553a', '#3f7fb0']), { ...t([-0.95 + k * 0.27 + 0.135, 2.05, -0.05]), r: [0.18, yw, 0] });
    for (let k = 0; k < 6; k++) {
      const px = -0.75 + k * 0.3, c = cols[(k + (x > 1 ? 3 : 0)) % cols.length];
      for (let s = 0; s < 4; s++) put(new THREE.TorusGeometry(0.1, 0.025, 4, 10), c, { ...t([px, 0.8 + s * 0.05, 0.08]), r: [Math.PI / 2, 0, 0] });
    }
    for (let k = 0; k < 4; k++) put(box(0.03, 0.6, 0.03), '#6b4a2e', t([-0.6 + k * 0.4, 1.35, -0.4]));
    put(box(1.8, 0.04, 0.05), '#6b4a2e', t([0, 1.65, -0.4]));
    for (let k = 0; k < 6; k++) for (let s = 0; s < 3; s++) put(new THREE.TorusGeometry(0.08, 0.02, 4, 8), cols[(k + s * 2) % cols.length], t([-0.75 + k * 0.3, 1.5 - s * 0.05, -0.4]));
    put(cyl(0.2, 0.22, 0.4, 8), '#7a5a3a', t([0, 0.2, 0.9]));
  }
  return 3.8;
};

/** named monuments: display title and a line for the toast. Keyed by function, since .name is mangled in builds. */
const NAMED = new Map<Maker, [string, string]>([
  [howrah, ['Howrah Bridge', 'Steel cantilever over the Hooghly, no nuts or bolts in the span.']],
  [victoria, ['Victoria Memorial', 'White marble in Kolkata, built to honour a queen.']],
  [gateway, ['Gateway of India', 'Basalt arch facing Bombay harbour, finished in 1924.']],
  [terminus, ['CSMT', 'Victorian Gothic station, the busiest in the city.']],
  [indiaGate, ['India Gate', 'A war memorial in red sandstone at the end of Rajpath.']],
  [qutub, ['Qutub Minar', 'A brick tower of five storeys, started in 1199.']],
  [hawaMahal, ['Hawa Mahal', 'Pink sandstone palace of 953 small windows, built in 1799.']],
  [taj, ['Taj Mahal', 'White marble tomb in Agra, finished around 1653.']],
  [charminar, ['Charminar', 'Four minarets over four arches in Hyderabad, built in 1591.']],
]);
export interface Monument { id: string; title: string; line: string; x: number; z: number; r: number }
/** every named monument placed so far, in world coordinates; main.ts toasts when the rider passes one */
export const monuments: Monument[] = [];

const MAIN: Record<string, Maker[]> = {
  kolkata: [howrah, victoria, ambassador, tramLine],
  bombay: [gateway, terminus, padmini, doubleDecker],
  delhi: [indiaGate, qutub, autoRickshaw, boulevardLamps],
  jaipur: [hawaMahal, jantarMantar, cycleRickshaw, boulevardLamps],
  agra: [taj, tonga, boulevardLamps],
  hyderabad: [charminar, bangleStall, autoRickshaw, boulevardLamps],
  meadow: [cabin, windmill, gazebo, well],
  autumn: [barn, cabin, windmill, well],
  pine: [cabin, tents, tents, well],
  dry: [ruin, tents, windmill, well],
  lush: [gazebo, cabin, ruin, well],
};

/* ---- roadside props: small furniture along the road, no colliders, between the road and the convoy lanes ---- */
type Prop = (put: Put, R: () => number) => void;
const milestone: Prop = (put) => {
  put(box(0.34, 0.55, 0.2), '#e6e1d2', { p: [0, 0.28, 0] });
  put(cyl(0.17, 0.17, 0.2, 6), '#e6e1d2', { p: [0, 0.58, 0], r: [Math.PI / 2, 0, 0] });
  put(box(0.3, 0.14, 0.22), '#c8553a', { p: [0, 0.2, 0] });
};
const signpost: Prop = (put, R) => {
  put(box(0.08, 1.1, 0.08), '#6b4a2e', { p: [0, 0.55, 0] });
  put(box(0.55, 0.2, 0.05), '#d9c08a', { p: [0.2, 1.0, 0], r: [0, 0, (R() - 0.5) * 0.2] });
  put(box(0.5, 0.18, 0.05), '#c8b27a', { p: [-0.18, 0.74, 0], r: [0, 0, (R() - 0.5) * 0.2] });
};
const shrine: Prop = (put) => {
  put(box(0.5, 0.3, 0.5), '#9a948a', { p: [0, 0.15, 0] });
  put(box(0.34, 0.4, 0.34), '#e8d9b8', { p: [0, 0.5, 0] });
  put(cone(0.3, 0.3, 4), '#b5472f', { p: [0, 0.85, 0], r: [0, Math.PI / 4, 0] });
  put(sph(0.07, 5, 4), '#ffd466', { p: [0, 0.5, 0.18] });
};
const stoneCairn: Prop = (put, R) => {
  for (let i = 0; i < 4; i++) put(sph(0.3 - i * 0.05, 6, 4), i % 2 ? '#8b8a84' : '#a09e96', { p: [(R() - 0.5) * 0.08, 0.16 + i * 0.2, 0], s: [1, 0.7, 1] });
};
const fenceBit: Prop = (put) => {
  for (const x of [-0.6, 0, 0.6]) put(box(0.08, 0.7, 0.08), '#7a5a3a', { p: [x, 0.35, 0] });
  put(box(1.4, 0.07, 0.05), '#8d6a45', { p: [0, 0.55, 0] });
  put(box(1.4, 0.07, 0.05), '#8d6a45', { p: [0, 0.3, 0] });
};
const streetLamp = (col: string, glow: string): Prop => (put) => {
  put(cyl(0.06, 0.09, 2.2, 6), col, { p: [0, 1.1, 0] });
  put(box(0.5, 0.06, 0.06), col, { p: [0.2, 2.2, 0] });
  put(sph(0.17, 6, 4), glow, { p: [0.42, 2.12, 0] });
};
const shopSign: Prop = (put, R) => {
  put(box(0.08, 1.0, 0.08), '#3a3d42', { p: [-0.35, 0.5, 0] });
  put(box(0.08, 1.0, 0.08), '#3a3d42', { p: [0.35, 0.5, 0] });
  put(box(0.9, 0.42, 0.06), pick(R, ['#d9a23a', '#c8553a', '#3f7fb0', '#e8e4d8']), { p: [0, 0.95, 0] });
};
const bollard: Prop = (put, R) => {
  put(cyl(0.1, 0.12, 0.5, 6), '#f0efe8', { p: [0, 0.25, 0] });
  put(cyl(0.105, 0.105, 0.1, 6), pick(R, ['#c8553a', '#3a3d42']), { p: [0, 0.35, 0] });
};
const ghostPost: Prop = (put) => {
  put(box(0.07, 1.4, 0.07), '#c9ccd2', { p: [0, 0.7, 0] });
  put(sph(0.14, 5, 4), '#f4f6fa', { p: [0, 1.45, 0] });
};
const PROPS: Record<string, { kinds: Prop[]; gap: number }> = {
  kolkata: { kinds: [streetLamp('#2f4a3a', '#ffd98a'), shopSign, bollard, shopSign], gap: 9 },
  bombay: { kinds: [streetLamp('#e8e4d8', '#fff2c0'), bollard, milestone, bollard], gap: 8 },
  delhi: { kinds: [streetLamp('#6b3a2a', '#ffe9a0'), milestone, signpost, bollard], gap: 10 },
  jaipur: { kinds: [streetLamp('#8a4a3a', '#ffe0a0'), shopSign, milestone, bollard], gap: 9 },
  agra: { kinds: [streetLamp('#e8e4d8', '#fff2c0'), bollard, milestone, signpost], gap: 10 },
  hyderabad: { kinds: [streetLamp('#3a4a5a', '#ffe9a0'), shopSign, bollard, milestone], gap: 9 },
  limbo: { kinds: [ghostPost, ghostPost, stoneCairn], gap: 16 },
  meadow: { kinds: [milestone, fenceBit, signpost, shrine], gap: 14 },
  autumn: { kinds: [fenceBit, signpost, milestone, fenceBit], gap: 13 },
  pine: { kinds: [signpost, stoneCairn, milestone, shrine], gap: 15 },
  dry: { kinds: [stoneCairn, signpost, stoneCairn, milestone], gap: 14 },
  lush: { kinds: [shrine, signpost, milestone, stoneCairn], gap: 15 },
};

/** A visible side road from the island road to a monument, ending inside its footprint so the stamp radius is reached. */
function spur(plan: IslandPlan, b: Builder, sp: { x: number; z: number; rr: number }): void {
  const { island, local, biome } = plan;
  let bi = 0, bd = Infinity;
  for (let i = 0; i < local.length; i++) {
    const d = Math.hypot(local[i].x - sp.x, local[i].z - sp.z);
    if (d < bd) { bd = d; bi = i; }
  }
  const a = local[bi];
  const tx = sp.x - a.x, tz = sp.z - a.z, len = Math.hypot(tx, tz);
  const stop = Math.min(len - 1, sp.rr * 0.45);
  if (stop < 4) return;
  const ux = tx / len, uz = tz / len, nx = -uz, nz = ux;
  const steps = Math.max(2, Math.ceil(stop / 1.2));
  const W = 0.7;
  const pos: number[] = [];
  const pt = (i: number, s: number): number[] => {
    const t = (i / steps) * stop;
    // a gentle bend so the spur reads as a lane, not a ruler line
    const sway = Math.sin((i / steps) * Math.PI) * 0.9 * Math.sin(bi * 1.3);
    const x = a.x + ux * t + nx * (s * W + sway), z = a.z + uz * t + nz * (s * W + sway);
    return [x, island.heightAt(x, z) + 0.045, z];
  };
  for (let i = 0; i < steps; i++) {
    const l0 = pt(i, -1), r0 = pt(i, 1), l1 = pt(i + 1, -1), r1 = pt(i + 1, 1);
    pos.push(...l0, ...r0, ...l1, ...r0, ...r1, ...l1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  b.add(g, (cx, _cy, cz) => roadColor(biome.road, Math.floor(Math.hypot(cx - a.x, cz - a.z) * 0.8), 2), 0, 0.02);
}

/** A ribbon along a planned side-road polyline. */
function lane(plan: IslandPlan, b: Builder, pts: { x: number; z: number }[], W: number): void {
  if (pts.length < 2) return;
  const { island, biome } = plan;
  const o = pts[0], pos: number[] = [];
  const side = (i: number, s: number): number[] => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    const dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1;
    const x = pts[i].x + (-dz / l) * s * W, z = pts[i].z + (dx / l) * s * W;
    return [x, island.heightAt(x, z) + 0.045, z];
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const l0 = side(i, -1), r0 = side(i, 1), l1 = side(i + 1, -1), r1 = side(i + 1, 1);
    pos.push(...l0, ...r0, ...l1, ...r0, ...r1, ...l1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  b.add(g, (cx, _cy, cz) => roadColor(biome.road, Math.floor(Math.hypot(cx - o.x, cz - o.z) * 0.8), 2), 0, 0.02);
}

function roadProps(plan: IslandPlan, b: Builder, spots: { x: number; z: number; rr: number }[]): void {
  const { island, R: rad, biome, local } = plan;
  const def = PROPS[biome.name] ?? (biome.mood ? PROPS.limbo : PROPS.meadow);
  const r = rng(plan.seed * 31 + plan.index * 977 + 9);
  let i = 6 + Math.floor(r() * def.gap);
  let n = 0;
  while (i < local.length - 6) {
    const p = local[i], q = local[i + 2];
    i += def.gap + Math.floor(r() * 6);
    if (Math.hypot(p.x, p.z) / rad > 0.7) continue;
    const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz) || 1;
    const side = n++ % 2 ? 1 : -1;
    const off = 2.0 + r() * 0.5;
    const x = p.x + (-dz / len) * off * side, z = p.z + (dx / len) * off * side;
    const y = island.heightAt(x, z);
    if (y < SEA + 1.2) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < s.rr + 1.5)) continue;
    const yaw = Math.atan2(dx, dz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.3;
    const put: Put = (geo, color, t2) => {
      if (t2) xf(geo, t2);
      xf(geo, { r: [0, yaw, 0] });
      xf(geo, { p: [x, y - 0.05, z] });
      b.add(geo, color, 0, 0.04);
    };
    def.kinds[Math.floor(r() * def.kinds.length)](put, r);
  }
}


// ---- city frontage: rows of facades along the road, shaded by the city toon material (aSway 1 = facade) ----
const EXTRAS = [standingStones, flowerRing, flagPoles, lanterns];

/** One merged mesh of all landmarks for an island (null if none fit). Colliders are tagged with `owner`. */
let _cityMat: THREE.Material | null = null;
const cityMat = (): THREE.Material => (_cityMat ??= toon({ vertexColors: true, sway: false, city: true, flat: false }));
const SC = 1.6; // buildings read small beside the forest

export function landmarkMesh(plan: IslandPlan, mat: THREE.Material, owner: number): THREE.Mesh | null {
  const { island, R: rad, biome } = plan;
  const near = (island as unknown as { roadNear: (x: number, z: number) => number }).roadNear;
  const r = rng(plan.seed * 977 + plan.index * 61 + 5);
  const b = new Builder(rng(plan.index * 13 + 1));
  const makers = MAIN[biome.name] ?? MAIN.meadow;
  const accent = ACCENTS[(plan.index * 5 + plan.seed) % ACCENTS.length];
  const city = !!biome.city;
  const first = city ? 0 : Math.floor(r() * makers.length);
  const want = city ? makers.length : 2 + Math.floor(r() * 3);
  const spots: { x: number; z: number; rr: number; planned?: boolean }[] = [];

  const used = new Set<number>();
  const tryPlace = (mk: Maker, shore: boolean): boolean => {
    // planned sites first: their spurs were kept clear of trees and stones before the forest grew
    const si = shore ? -1 : plan.slots.findIndex((_, k) => !used.has(k));
    if (si >= 0) {
      used.add(si);
      const sl = plan.slots[si], x = sl.x, z = sl.z, y = island.heightAt(x, z);
      const yaw = Math.atan2(-x, -z) + (r() - 0.5) * 0.8;
      const put: Put = (geo, color, t2, plain) => {
        if (t2) xf(geo, t2);
        xf(geo, { s: [SC, SC, SC] });
        xf(geo, { r: [0, yaw, 0] });
        xf(geo, { p: [x, y - 0.1, z] });
        b.add(geo, color, plain === false ? 1 : 0, 0.05);
      };
      const rr = mk(put, r, accent) * SC;
      addCircle(x + plan.ox, z + plan.oz, rr * 0.28, owner);
      spots.push({ x, z, rr, planned: true });
      const nm = NAMED.get(mk);
      if (nm) {
        const id = `${plan.index}:${nm[0]}`;
        if (!monuments.some((m) => m.id === id)) monuments.push({ id, title: nm[0], line: nm[1], x: x + plan.ox, z: z + plan.oz, r: Math.max(34, rr + 26) });
      }
      if (typeof location !== 'undefined' && location.search.includes('at=')) ((globalThis as unknown as { __marks?: unknown[] }).__marks ??= []).push({ n: mk.name, x: x + plan.ox, z: z + plan.oz, yaw });
      return true;
    }
    for (let t = 0; t < 300; t++) {
      const a = r() * Math.PI * 2;
      const d = shore ? rad * (0.7 + r() * 0.14) : rad * (0.1 + r() * 0.62);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const y = island.heightAt(x, z);
      if (y < SEA + (shore ? 0.8 : 1.4)) continue;
      const foot = (shore ? 4 : 6) * SC;
      if (near(x, z) < foot + 2.5) continue;
      if (island.isBlocked(x, z, 0)) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < s.rr + foot + 3)) continue;
      let flat = true;
      for (let k = 0; k < 4 && flat; k++) {
        if (Math.abs(island.heightAt(x + Math.cos(k * 1.57) * 3 * SC, z + Math.sin(k * 1.57) * 3 * SC) - y) > 2.2) flat = false;
      }
      if (!flat) continue;
      const yaw = Math.atan2(-x, -z) + (r() - 0.5) * 0.8;
      const put: Put = (geo, color, t2, plain) => {
        if (t2) xf(geo, t2);
        xf(geo, { s: [SC, SC, SC] });
        xf(geo, { r: [0, yaw, 0] });
        xf(geo, { p: [x, y - 0.1, z] });
        b.add(geo, color, plain === false ? 1 : 0, 0.05);
      };
      const rr = mk(put, r, accent) * SC;
      addCircle(x + plan.ox, z + plan.oz, rr * 0.28, owner); // solid core only: arches and gateways are ridable
      spots.push({ x, z, rr });
      const nm = NAMED.get(mk);
      if (nm) {
        const id = `${plan.index}:${nm[0]}`;
        if (!monuments.some((m) => m.id === id)) monuments.push({ id, title: nm[0], line: nm[1], x: x + plan.ox, z: z + plan.oz, r: Math.max(34, rr + 26) });
      }
      if (typeof location !== 'undefined' && location.search.includes('at=')) ((globalThis as unknown as { __marks?: unknown[] }).__marks ??= []).push({ n: mk.name, x: x + plan.ox, z: z + plan.oz, yaw });
      return true;
    }
    return false;
  };

  let made = 0;
  for (let i = 0; i < want; i++) if (tryPlace(makers[(first + i) % makers.length], false)) made++;
  if (!city && tryPlace(EXTRAS[(plan.index + plan.seed) % EXTRAS.length], false)) made++;
  if (!city && r() < 0.5 && tryPlace(lighthouse, true)) made++;
  for (const seg of plan.loop) lane(plan, b, seg, 0.7);
  plan.slots.forEach((sl, k) => { if (used.has(k)) lane(plan, b, sl.spur, 0.7); });
  for (const sp of spots) if (!sp.planned) spur(plan, b, sp);
  roadProps(plan, b, spots);
  if (b.empty) return null;
  const mesh = new THREE.Mesh(b.build(), city ? cityMat() : mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
