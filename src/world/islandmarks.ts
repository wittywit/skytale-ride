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

const howrah: Maker = (put) => {
  const steel = '#6b7a86', deck = '#4d5660';
  for (const sx of [-4.2, 4.2]) {
    put(box(0.55, 6.4, 0.55), steel, { p: [sx, 3.2, -0.9] });
    put(box(0.55, 6.4, 0.55), steel, { p: [sx, 3.2, 0.9] });
    put(box(0.5, 0.4, 2.2), steel, { p: [sx, 6.4, 0] });
    put(box(0.4, 0.3, 2.0), steel, { p: [sx, 4.2, 0] });
  }
  put(box(10.8, 0.5, 2.4), deck, { p: [0, 1.5, 0] });
  put(box(11.6, 0.3, 0.3), steel, { p: [0, 6.5, -0.9] });
  put(box(11.6, 0.3, 0.3), steel, { p: [0, 6.5, 0.9] });
  for (const sz of [-0.9, 0.9]) for (let i = 0; i < 6; i++) {
    const x = -3.4 + i * 1.36;
    put(box(0.12, 5.2, 0.12), steel, { p: [x, 4.0, sz], r: [0, 0, (i - 2.5) * 0.09] });
  }
  return 6.2;
};
const victoria: Maker = (put) => {
  const w = '#f2eee2', d = '#e4dfd0';
  put(box(8, 0.8, 5), d, { p: [0, 0.4, 0] });
  put(box(6.4, 2.6, 3.6), w, { p: [0, 2.1, 0] });
  put(box(2.4, 1.2, 2.4), w, { p: [0, 4.0, 0] });
  put(cyl(1.3, 1.3, 1.0, 12), w, { p: [0, 4.9, 0] });
  put(sph(1.5, 12, 7), '#f7f4ea', { p: [0, 5.4, 0] });
  put(cone(0.18, 1.0, 6), '#3a6b52', { p: [0, 7.2, 0] });
  for (const sx of [-3.2, 3.2]) for (const sz of [-1.8, 1.8]) put(sph(0.6, 8, 5), w, { p: [sx, 3.7, sz] });
  put(box(2.0, 1.8, 0.3), '#3d3a38', { p: [0, 1.7, 1.85] });
  return 5.6;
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

const indiaGate: Maker = (put) => {
  const red = '#c98a6a';
  put(box(7.4, 0.5, 5), '#b0b09a', { p: [0, 0.25, 0] });
  put(box(6.4, 0.5, 4), '#bd9a7a', { p: [0, 0.75, 0] });
  archWay(put, 5.2, 4.6, 2.6, red);
  put(box(5.8, 0.4, 3), red, { p: [0, 6.0, 0] });
  put(box(4.4, 0.3, 2.4), '#d6a98a', { p: [0, 6.3, 0] });
  put(cyl(0.9, 1.0, 0.3, 10), '#3a3d42', { p: [0, 6.6, 0] });
  return 4.6;
};
const qutub: Maker = (put) => {
  const cols = ['#c4573a', '#d68a52', '#c4573a', '#e0b078', '#c4573a'];
  const h = 1.7;
  put(cyl(1.5, 1.7, 0.5, 12), '#a99a84', { p: [0, 0.25, 0] });
  for (let i = 0; i < 5; i++) {
    const rb = 1.25 - i * 0.17, rt = rb - 0.15, y = 0.5 + i * h;
    put(cyl(rt, rb, h, 12), cols[i], { p: [0, y + h / 2, 0] });
    put(cyl(rb + 0.3, rb + 0.3, 0.14, 12), '#8a6a52', { p: [0, y + h, 0] });
  }
  put(sph(0.5, 8, 5), '#d9cdb8', { p: [0, 9.3, 0] });
  return 2.6;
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

const MAIN: Record<string, Maker[]> = {
  kolkata: [howrah, victoria, ambassador, tramLine],
  bombay: [gateway, terminus, padmini, doubleDecker],
  delhi: [indiaGate, qutub, autoRickshaw, boulevardLamps],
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
  limbo: { kinds: [ghostPost, ghostPost, stoneCairn], gap: 16 },
  meadow: { kinds: [milestone, fenceBit, signpost, shrine], gap: 14 },
  autumn: { kinds: [fenceBit, signpost, milestone, fenceBit], gap: 13 },
  pine: { kinds: [signpost, stoneCairn, milestone, shrine], gap: 15 },
  dry: { kinds: [stoneCairn, signpost, stoneCairn, milestone], gap: 14 },
  lush: { kinds: [shrine, signpost, milestone, stoneCairn], gap: 15 },
};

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
  const spots: { x: number; z: number; rr: number }[] = [];

  const tryPlace = (mk: Maker, shore: boolean): boolean => {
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
      addCircle(x + plan.ox, z + plan.oz, rr * 0.7, owner);
      spots.push({ x, z, rr });
      if (typeof location !== 'undefined' && location.search.includes('at=')) ((globalThis as unknown as { __marks?: unknown[] }).__marks ??= []).push({ n: mk.name, x: x + plan.ox, z: z + plan.oz, yaw });
      return true;
    }
    return false;
  };

  let made = 0;
  for (let i = 0; i < want; i++) if (tryPlace(makers[(first + i) % makers.length], false)) made++;
  if (!city && tryPlace(EXTRAS[(plan.index + plan.seed) % EXTRAS.length], false)) made++;
  if (!city && r() < 0.5 && tryPlace(lighthouse, true)) made++;
  roadProps(plan, b, spots);
  if (b.empty) return null;
  const mesh = new THREE.Mesh(b.build(), city ? cityMat() : mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
