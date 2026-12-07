/**
 * Trees, bushes, rocks and flowers as instanced meshes, one per type per tile,
 * plus a ring of grass that follows the rider.
 */
import * as THREE from 'three';
import { addCircle } from './colliders';
import { EDGE, HALF, groundColor } from './terrain';
import { heightAt, isBlocked } from './ground';
import { toon } from './toon';
import { Builder, clamp as clampD, lumpy, noise2, rng, smooth } from './util';

/* ------------------------------------------------------------------ models (built at the origin) */

function pineGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(901));
  const sway = (_x: number, y: number) => Math.max(0, y - 0.4) * 0.045;
  b.add(new THREE.CylinderGeometry(0.09, 0.14, 0.6, 6), '#6b4a35', 0, 0.05, { p: [0, 0.3, 0] });
  [[0.72, 0.9, 0.85, '#3e7650'], [0.56, 0.8, 1.32, '#478358'], [0.38, 0.7, 1.76, '#53905f']].forEach(([r, h, y, c]) => {
    b.add(new THREE.ConeGeometry(r as number, h as number, 8), c as string, sway, 0.07, { p: [0, y as number, 0] });
  });
  return b.build();
}

function roundGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(902));
  const sway = (_x: number, y: number) => Math.max(0, y - 0.6) * 0.06;
  b.add(new THREE.CylinderGeometry(0.08, 0.13, 0.9, 6), '#7a5236', 0, 0.05, { p: [0, 0.45, 0] });
  [[0, 1.35, 0, 0.62, '#82b05a'], [0.36, 1.16, 0.1, 0.4, '#94bf66'], [-0.34, 1.2, -0.06, 0.42, '#74a350'], [0.04, 1.78, -0.05, 0.4, '#9cc766']].forEach(([x, y, z, s, c], i) => {
    b.add(lumpy(new THREE.IcosahedronGeometry(s as number, 1), (s as number) * 0.2, 2.5, i * 1.9), c as string, sway, 0.08, { p: [x as number, y as number, z as number] });
  });
  return b.build();
}

function birchGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(903));
  const sway = (_x: number, y: number) => Math.max(0, y - 0.5) * 0.065;
  b.add(new THREE.CylinderGeometry(0.05, 0.08, 1.7, 6, 7), (_x, y) => (Math.floor(y * 9) % 4 === 0 ? '#4b4640' : '#ece6da'), sway, 0.04, { p: [0, 0.85, 0] });
  [[0, 1.9, 0, 0.34, '#d9b94e'], [0.18, 1.55, 0.06, 0.28, '#c9c05a'], [-0.17, 1.65, -0.05, 0.3, '#e0ca62'], [0.02, 2.22, 0, 0.24, '#e6d26c']].forEach(([x, y, z, s, c], i) => {
    b.add(lumpy(new THREE.IcosahedronGeometry(s as number, 1), (s as number) * 0.25, 3, i * 2.7), c as string, sway, 0.09, { p: [x as number, y as number, z as number], s: [1, 1.25, 1] });
  });
  return b.build();
}

function bushGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(904));
  [[0, 0.17, 0, 0.26], [0.22, 0.12, 0.05, 0.18], [-0.2, 0.13, -0.04, 0.19]].forEach(([x, y, z, s], i) => {
    b.add(lumpy(new THREE.IcosahedronGeometry(s, 1), s * 0.25, 4, i * 3.1), i ? '#6f9c48' : '#7fae52', 0.04, 0.09, { p: [x, y, z] });
  });
  for (let i = 0; i < 6; i++) b.add(new THREE.IcosahedronGeometry(0.028, 0), '#e8766a', 0.04, 0.05, { p: [Math.sin(i * 2.4) * 0.2, 0.2 + (i % 3) * 0.07, Math.cos(i * 2.4) * 0.2] });
  return b.build();
}

function rockGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(905));
  b.add(lumpy(new THREE.IcosahedronGeometry(0.34, 0), 0.14, 3, 4), '#a39c90', 0, 0.09, { p: [0, 0.16, 0], s: [1.2, 0.75, 1] });
  b.add(lumpy(new THREE.IcosahedronGeometry(0.16, 0), 0.06, 3, 9), '#b4ada0', 0, 0.09, { p: [0.36, 0.07, 0.12] });
  return b.build();
}

function mushroomGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(906));
  for (const [x, z, s] of [[0, 0, 1], [0.13, 0.06, 0.65], [-0.09, 0.1, 0.5]]) {
    b.add(new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.12 * s, 6), '#efe4cf', 0, 0.03, { p: [x, 0.06 * s, z] });
    b.add(new THREE.SphereGeometry(0.08 * s, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#d9534a', 0, 0.05, { p: [x, 0.11 * s, z] });
  }
  return b.build();
}

function sunflowerGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(907));
  const sway = (_x: number, y: number) => y * 0.12;
  b.add(new THREE.CylinderGeometry(0.014, 0.02, 0.55, 5), '#5f8c3c', sway, 0.05, { p: [0, 0.275, 0] });
  b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 10), '#f2c230', sway, 0.05, { p: [0, 0.57, 0.02], r: [1.25, 0, 0] });
  b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 8), '#6b4a2c', sway, 0.05, { p: [0, 0.57, 0.03], r: [1.25, 0, 0] });
  b.add(new THREE.ConeGeometry(0.05, 0.16, 4), '#6f9c48', sway, 0.05, { p: [0.06, 0.28, 0], r: [0, 0, -1.2], s: [1, 1, 0.25] });
  return b.build();
}

function tallGrassGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(909));
  const sway = (_x: number, y: number) => y * 0.55;
  for (const [x, z, h, r] of [[0, 0, 0.62, 0.1], [0.07, 0.04, 0.5, -0.18], [-0.06, 0.05, 0.56, 0.22], [0.02, -0.07, 0.44, -0.08]]) {
    b.add(new THREE.ConeGeometry(0.03, h, 4), '#8fae5c', sway, 0.05, { p: [x, h / 2, z], r: [r, 0, r * 0.7], s: [1, 1, 0.4] });
  }
  return b.build();
}

function fernGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(910));
  const sway = (_x: number, y: number) => y * 0.3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add(new THREE.ConeGeometry(0.05, 0.34, 4), '#5f9a54', sway, 0.06, { p: [Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1], r: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1], s: [1, 1, 0.3] });
  }
  return b.build();
}

function logGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(911));
  b.add(new THREE.CylinderGeometry(0.1, 0.11, 0.9, 7), '#7a5a3c', 0, 0.04, { p: [0, 0.1, 0], r: [0, 0, Math.PI / 2] });
  b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 7), '#c9a66f', 0, 0, { p: [0.45, 0.1, 0], r: [0, 0, Math.PI / 2] });
  b.add(new THREE.SphereGeometry(0.07, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#6c9a4a', 0, 0.03, { p: [-0.1, 0.19, 0.02], s: [1.6, 0.6, 1.2] });
  return b.build();
}

/** bare gnarled tree for Limbo: dark trunk with a few crooked boughs */
function deadGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(913));
  const bark = '#4a4d52', twig = '#5a5e63';
  b.add(new THREE.CylinderGeometry(0.06, 0.15, 1.9, 6), bark, 0.01, 0.02, { p: [0.04, 0.95, 0], r: [0, 0, -0.06] });
  const boughs: [number, number, number, number, number][] = [[0.0, 1.3, 0.7, 0.9, 0.5], [0, 1.5, -0.6, -0.8, 0.45], [0.1, 1.75, 0.55, 0.3, 0.38], [0, 1.9, 0.0, 0.1, 0.5], [0.05, 1.1, -0.9, 0.7, 0.4]];
  boughs.forEach(([x, y, a, tilt, len], i) => {
    b.add(new THREE.CylinderGeometry(0.015, 0.045, len * 2, 5), i % 2 ? twig : bark, 0.02, 0.03, { p: [x + Math.sin(a) * len * 0.5, y + len * 0.55, Math.cos(a) * len * 0.5], r: [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt] });
    b.add(new THREE.CylinderGeometry(0.008, 0.02, len, 4), twig, 0.03, 0.03, { p: [x + Math.sin(a) * len * 1.1, y + len * 1.4, Math.cos(a) * len * 1.1], r: [Math.cos(a) * (tilt + 0.7), 0, -Math.sin(a) * (tilt + 0.7)] });
  });
  return b.build();
}

function stumpGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(912));
  b.add(new THREE.CylinderGeometry(0.17, 0.23, 0.3, 8), '#7a5a3c', 0, 0.03, { p: [0, 0.15, 0] });
  b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 8), '#cfae78', 0, 0, { p: [0, 0.31, 0] });
  return b.build();
}

function reedGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(913));
  const sway = (_x: number, y: number) => y * 0.4;
  for (const [x, z, h] of [[0, 0, 0.8], [0.08, 0.03, 0.65], [-0.07, 0.05, 0.72]]) {
    b.add(new THREE.CylinderGeometry(0.008, 0.012, h, 4), '#7e9a4e', sway, 0.04, { p: [x, h / 2, z] });
    b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 6), '#6b4a2c', sway, 0.03, { p: [x, h + 0.02, z] });
  }
  return b.build();
}

/** Three curved, tapered, segmented blades per tuft (as in Weather). Sway grows toward the tip. */
function tuftGeo(): THREE.BufferGeometry {
  const r = rng(11);
  const pos: number[] = [], col: number[] = [], sw: number[] = [];
  const base = new THREE.Color('#9db88a'), tip = new THREE.Color('#ffffff');
  for (let b = 0; b < 9; b++) {
    const ang = b * 2.4 + r() * 0.8;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const lean = 0.06 + r() * 0.05;
    const h = 0.16 + r() * 0.2;
    const w = 0.013;
    const bx = (r() - 0.5) * 0.14, bz = (r() - 0.5) * 0.14;
    const S = 4;
    const pt = (t: number, side: number) => {
      const off = lean * t * t;
      const hw = w * (1 - t) * side;
      return [bx + ca * off - sa * hw, t * h, bz + sa * off + ca * hw];
    };
    for (let k = 0; k < S; k++) {
      const t0 = k / S, t1 = (k + 1) / S;
      const quad = k < S - 1
        ? [pt(t0, -1), pt(t0, 1), pt(t1, 1), pt(t0, -1), pt(t1, 1), pt(t1, -1)]
        : [pt(t0, -1), pt(t0, 1), pt(1, 0)];
      const ts = k < S - 1 ? [t0, t0, t1, t0, t1, t1] : [t0, t0, 1];
      quad.forEach((q, i) => {
        pos.push(...q);
        const c = base.clone().lerp(tip, Math.pow(ts[i], 0.8));
        col.push(c.r, c.g, c.b);
        sw.push(Math.pow(ts[i], 1.6));
      });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap(() => [0, 1, 0]), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1));
  return g;
}

function flowerGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(908));
  b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 4), '#7c9a52', 0.06, 0, { p: [0, 0.055, 0] });
  b.add(new THREE.IcosahedronGeometry(0.04, 0), '#ffffff', 0.1, 0, { p: [0, 0.12, 0], s: [1, 0.55, 1] });
  return b.build();
}


/* ---- extra tree and flower styles, used by chosen biomes only (see Kind.opt) */

function cypressGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(921));
  const sway = (_x: number, y: number) => Math.max(0, y - 0.6) * 0.03;
  b.add(new THREE.CylinderGeometry(0.06, 0.1, 0.5, 6), '#6b4a35', 0, 0.04, { p: [0, 0.25, 0] });
  b.add(new THREE.ConeGeometry(0.3, 2.4, 8), '#2f6a47', sway, 0.06, { p: [0, 1.6, 0], s: [1, 1, 1] });
  b.add(new THREE.ConeGeometry(0.22, 1.2, 8), '#3b7a54', sway, 0.06, { p: [0, 2.4, 0] });
  return b.build();
}

function willowGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(922));
  const sway = (_x: number, y: number) => Math.max(0, 1.2 - y) * 0.05 + y * 0.02;
  b.add(new THREE.CylinderGeometry(0.1, 0.17, 1.2, 6), '#6a5a42', 0, 0.05, { p: [0, 0.6, 0], r: [0, 0, 0.08] });
  b.add(lumpy(new THREE.IcosahedronGeometry(0.7, 1), 0.14, 2.5, 3), '#9dba5c', sway, 0.08, { p: [0, 1.55, 0], s: [1.2, 0.7, 1.2] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.add(new THREE.ConeGeometry(0.07, 1.0, 4), '#b4cc70', sway, 0.07, { p: [Math.cos(a) * 0.62, 0.95, Math.sin(a) * 0.62], r: [Math.PI, 0, 0], s: [1, 1, 0.5] });
  }
  return b.build();
}

function acaciaGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(923));
  const sway = (_x: number, y: number) => Math.max(0, y - 1) * 0.04;
  b.add(new THREE.CylinderGeometry(0.06, 0.11, 1.5, 6), '#7a5c3a', 0, 0.04, { p: [0, 0.75, 0], r: [0, 0, 0.1] });
  b.add(lumpy(new THREE.IcosahedronGeometry(0.8, 1), 0.12, 2, 5), '#8fa74e', sway, 0.07, { p: [0.12, 1.65, 0], s: [1.7, 0.32, 1.5] });
  b.add(lumpy(new THREE.IcosahedronGeometry(0.45, 1), 0.1, 2, 8), '#a2b85c', sway, 0.07, { p: [-0.5, 1.45, 0.2], s: [1.4, 0.35, 1.2] });
  return b.build();
}

function palmGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(924));
  const sway = (_x: number, y: number) => Math.max(0, y - 0.8) * 0.07;
  b.add(new THREE.CylinderGeometry(0.05, 0.09, 1.9, 6, 6), (_x, y) => (Math.floor(y * 7) % 2 ? '#8a6a45' : '#7a5c3a'), sway, 0.03, { p: [0, 0.95, 0] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    b.add(new THREE.ConeGeometry(0.1, 0.95, 4), i % 2 ? '#4e9a52' : '#5fae5c', sway, 0.07, { p: [Math.cos(a) * 0.34, 1.9, Math.sin(a) * 0.34], r: [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25], s: [1, 1, 0.3] });
  }
  b.add(new THREE.IcosahedronGeometry(0.08, 0), '#6b4a2c', sway, 0.03, { p: [0.08, 1.85, 0.05] });
  return b.build();
}

function cherryGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(925));
  const sway = (_x: number, y: number) => Math.max(0, y - 0.6) * 0.06;
  b.add(new THREE.CylinderGeometry(0.07, 0.13, 1.1, 6), '#5b4538', 0, 0.05, { p: [0, 0.55, 0], r: [0, 0, -0.05] });
  [[0, 1.5, 0, 0.6, '#f2b8c8'], [0.42, 1.28, 0.1, 0.4, '#f7c9d6'], [-0.4, 1.32, -0.08, 0.42, '#eea7bb'], [0.02, 1.9, 0, 0.38, '#f8d2dc']].forEach(([x, y, z, sz, c], i) => {
    b.add(lumpy(new THREE.IcosahedronGeometry(sz as number, 1), (sz as number) * 0.22, 2.5, i * 2.1), c as string, sway, 0.08, { p: [x as number, y as number, z as number] });
  });
  return b.build();
}

/** a stem with a head built by the callback, for the flower styles */
function stemFlower(seed: number, h: number, stem: string, head: (b: Builder, sway: (x: number, y: number) => number) => void): THREE.BufferGeometry {
  const b = new Builder(rng(seed));
  const sway = (_x: number, y: number) => y * 0.15;
  b.add(new THREE.CylinderGeometry(0.008, 0.012, h, 4), stem, sway, 0.05, { p: [0, h / 2, 0] });
  b.add(new THREE.ConeGeometry(0.03, 0.14, 4), stem, sway, 0.05, { p: [0.04, h * 0.3, 0], r: [0, 0, -1.1], s: [1, 1, 0.3] });
  head(b, sway);
  return b.build();
}

const tulipGeo = () => stemFlower(931, 0.34, '#5f8c3c', (b, sw) => {
  b.add(new THREE.SphereGeometry(0.06, 7, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#e8465a', sw, 0.05, { p: [0, 0.38, 0], s: [1, 1.4, 1] });
  b.add(new THREE.ConeGeometry(0.05, 0.08, 5), '#f26a78', sw, 0.05, { p: [0, 0.43, 0] });
});
const daisyGeo = () => stemFlower(932, 0.2, '#6f9c48', (b, sw) => {
  b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 10), '#ffffff', sw, 0.05, { p: [0, 0.21, 0] });
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 7), '#f2c230', sw, 0.05, { p: [0, 0.215, 0] });
});
const lavenderGeo = () => stemFlower(933, 0.38, '#7c9a60', (b, sw) => {
  b.add(new THREE.ConeGeometry(0.035, 0.24, 5), '#8e6fd0', sw, 0.06, { p: [0, 0.46, 0] });
  b.add(new THREE.ConeGeometry(0.03, 0.18, 5), '#a58ae0', sw, 0.06, { p: [0.05, 0.4, 0.02] });
});
const poppyGeo = () => stemFlower(934, 0.28, '#6f8a48', (b, sw) => {
  b.add(new THREE.SphereGeometry(0.07, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#e23a2e', sw, 0.05, { p: [0, 0.3, 0], s: [1, 0.6, 1], r: [Math.PI, 0, 0] });
  b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 6), '#2a2a2a', sw, 0.05, { p: [0, 0.3, 0] });
});
const bluebellGeo = () => stemFlower(935, 0.3, '#6f9c60', (b, sw) => {
  for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(0.035, 0.07, 6), '#5f7fe0', sw, 0.06, { p: [i * 0.03 - 0.03, 0.3 - i * 0.05, 0], r: [Math.PI, 0, 0] });
});

/* ------------------------------------------------------------------ forests */

interface Kind {
  geo: THREE.BufferGeometry;
  count: number;
  scale: [number, number];
  /** Collision radius at scale 1. 0 = ride through. */
  solid: number;
  margin: number;
  shadow: boolean;
  /** Larger values cluster the type into woods. */
  clump: number;
  seed: number;
  /** only grown when the biome lists the seed in `extra` */
  opt?: boolean;
  /** tree: scaled by the biome's tree multiplier. bloom: flower, scaled by its flower boost */
  role?: 'tree' | 'bloom';
}

export interface ForestOpts {
  heightAt(x: number, z: number): number;
  isBlocked(x: number, z: number, margin: number): boolean;
  /** half width of the square scattered over, and radius beyond which no collider is added */
  half: number;
  edge: number;
  seed: number;
  /** multiplies every kind's count */
  density?: number;
  /** world offset of the local origin, for colliders */
  ox?: number;
  oz?: number;
  owner?: number;
  /** kinds to skip (indices) */
  skip?: number[];
  /** optional kinds (Kind.opt) to grow */
  extra?: number[];
  /** multiplies tree kinds only (default 1) */
  trees?: number;
  /** multiplies flower kinds, which also ignore the density floor (default 1) */
  bloom?: number;
}

let kindCache: Kind[] | null = null;
function kindList(): Kind[] {
  if (kindCache) return kindCache;
  return (kindCache = [
    { geo: pineGeo(), count: 2600, scale: [0.9, 1.9], solid: 0.13, margin: 0.9, shadow: true, clump: 0.5, seed: 1, role: 'tree' },
    { geo: roundGeo(), count: 1500, scale: [0.8, 1.6], solid: 0.13, margin: 0.8, shadow: true, clump: 0.46, seed: 2, role: 'tree' },
    { geo: birchGeo(), count: 700, scale: [0.8, 1.4], solid: 0.08, margin: 0.6, shadow: true, clump: 0.55, seed: 3, role: 'tree' },
    { geo: bushGeo(), count: 1700, scale: [0.7, 1.4], solid: 0, margin: 0.3, shadow: true, clump: 0, seed: 4 },
    { geo: rockGeo(), count: 800, scale: [0.6, 1.8], solid: 0.36, margin: 0.7, shadow: true, clump: 0, seed: 5 },
    { geo: mushroomGeo(), count: 500, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.4, seed: 6 },
    { geo: sunflowerGeo(), count: 900, scale: [0.8, 1.2], solid: 0, margin: 0.2, shadow: false, clump: 0.66, seed: 7 },
    { geo: tallGrassGeo(), count: 800, scale: [0.8, 1.4], solid: 0, margin: 0.1, shadow: false, clump: 0.6, seed: 8 },
    { geo: fernGeo(), count: 380, scale: [0.8, 1.3], solid: 0, margin: 0.2, shadow: false, clump: 0.55, seed: 9 },
    { geo: logGeo(), count: 90, scale: [0.9, 1.5], solid: 0.18, margin: 0.5, shadow: true, clump: 0, seed: 10 },
    { geo: stumpGeo(), count: 70, scale: [0.8, 1.4], solid: 0.2, margin: 0.4, shadow: true, clump: 0, seed: 11 },
    { geo: deadGeo(), count: 520, scale: [0.9, 1.7], solid: 0.1, margin: 0.8, shadow: true, clump: 0.5, seed: 13, role: 'tree' },
    { geo: cypressGeo(), count: 900, scale: [0.9, 1.7], solid: 0.1, margin: 0.8, shadow: true, clump: 0.5, seed: 14, opt: true, role: 'tree' },
    { geo: willowGeo(), count: 500, scale: [0.9, 1.5], solid: 0.13, margin: 0.9, shadow: true, clump: 0.5, seed: 15, opt: true, role: 'tree' },
    { geo: acaciaGeo(), count: 500, scale: [0.9, 1.6], solid: 0.1, margin: 0.9, shadow: true, clump: 0.45, seed: 16, opt: true, role: 'tree' },
    { geo: palmGeo(), count: 500, scale: [0.9, 1.5], solid: 0.07, margin: 0.8, shadow: true, clump: 0.5, seed: 17, opt: true, role: 'tree' },
    { geo: cherryGeo(), count: 700, scale: [0.9, 1.5], solid: 0.12, margin: 0.8, shadow: true, clump: 0.5, seed: 18, opt: true, role: 'tree' },
    { geo: tulipGeo(), count: 1400, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.6, seed: 21, opt: true, role: 'bloom' },
    { geo: daisyGeo(), count: 1600, scale: [0.9, 1.6], solid: 0, margin: 0.1, shadow: false, clump: 0.6, seed: 22, opt: true, role: 'bloom' },
    { geo: lavenderGeo(), count: 1200, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.62, seed: 23, opt: true, role: 'bloom' },
    { geo: poppyGeo(), count: 1300, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.62, seed: 24, opt: true, role: 'bloom' },
    { geo: bluebellGeo(), count: 1200, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.6, seed: 25, opt: true, role: 'bloom' },
    { geo: reedGeo(), count: 300, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.7, seed: 12 },
  ]);
}

export function buildForest(mat: THREE.Material, o?: ForestOpts): THREE.Group {
  const g = forestGen(mat, o ?? { heightAt, isBlocked, half: HALF, edge: EDGE, seed: 0, skip: [13] });
  for (;;) { const n = g.next(); if (n.done) return n.value; }
}

/** Same as buildForest but yields after each kind so a streamer can spread the work over frames. */
export function* forestGen(mat: THREE.Material, o: ForestOpts): Generator<void, THREE.Group> {
  const group = new THREE.Group();
  const kinds = kindList();
  const { half: HALF_, edge: EDGE_ } = o;
  const ox = o.ox ?? 0, oz = o.oz ?? 0, dens = o.density ?? 1;
  const TILE = 45;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  for (const k of kinds) {
    if (o.skip?.includes(k.seed)) continue;
    if (k.opt && !o.extra?.includes(k.seed)) continue;
    // ground cover keeps a floor so small islands still read as grassy
    const cover = k.seed === 7 || k.seed === 8 || k.seed === 9 || k.seed === 12;
    let count = Math.round(k.count * (cover && dens < 1 ? clampD(dens * 3.5, 0.35, 1) : dens));
    if (k.role === 'tree') count = Math.round(count * (o.trees ?? 1));
    if (k.role === 'bloom') count = Math.round(k.count * (o.bloom ?? 1) * Math.max(dens, 0.5));
    if (count <= 0) continue;
    const r = rng(1000 + k.seed + o.seed * 131);
    const tiles = new Map<string, { m: THREE.Matrix4; c: number }[]>();
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 12; tries++) {
      const x = (r() * 2 - 1) * (HALF_ - 3), z = (r() * 2 - 1) * (HALF_ - 3);
      const rad = Math.hypot(x, z);
      if (rad > HALF_ - 4) continue;
      if (k.clump && noise2(x * 0.04 + k.seed * 17, z * 0.04 - k.seed * 5) < k.clump && rad < EDGE_) continue;
      if (o.isBlocked(x, z, k.margin)) continue;
      const sc = k.scale[0] + r() * (k.scale[1] - k.scale[0]);
      e.set(0, r() * Math.PI * 2, 0);
      m4.compose(p.set(x, o.heightAt(x, z) - 0.03, z), q.setFromEuler(e), s.set(sc, sc * (0.9 + r() * 0.2), sc));
      const id = `${Math.floor((x + HALF_) / TILE)},${Math.floor((z + HALF_) / TILE)}`;
      let list = tiles.get(id);
      if (!list) tiles.set(id, (list = []));
      list.push({ m: m4.clone(), c: 0.9 + r() * 0.18 });
      if (k.solid && rad < EDGE_ + 4) addCircle(x + ox, z + oz, k.solid * sc, o.owner ?? 0);
      placed++;
    }
    for (const list of tiles.values()) {
      const mesh = new THREE.InstancedMesh(k.geo, mat, list.length);
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, it.m);
        mesh.setColorAt(i, col.setScalar(it.c));
      });
      mesh.castShadow = k.shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    yield;
  }
  return group;
}

/* ------------------------------------------------------------------ grass ring */

export interface Grass {
  group: THREE.Group;
  /** set from the island under the rider: flat tint (or null) and whether wildflowers grow */
  style: { tint: THREE.Color | null; flowers: boolean; dense: number };
  update(x: number, z: number): void;
}

export function buildGrass(): Grass {
  const SPACING = 0.6, RADIUS = 20;
  const MAX = Math.ceil((Math.PI * RADIUS * RADIUS) / (SPACING * SPACING)) * 3 + 64;
  const mat = toon({ snowFlat: true, flat: false, side: THREE.DoubleSide });
  const tufts = new THREE.InstancedMesh(tuftGeo(), mat, MAX);
  const flowers = new THREE.InstancedMesh(flowerGeo(), mat, 700);
  for (const m of [tufts, flowers]) { m.frustumCulled = false; m.receiveShadow = true; }
  const group = new THREE.Group();
  group.add(tufts, flowers);
  const petals = ['#f6d35b', '#f4a6b8', '#ffffff', '#f3906a', '#bcd6f5'].map((c) => new THREE.Color(c));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const hash = (i: number, j: number, k: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  let lx = 1e9, lz = 1e9, lastF = true, lastT: THREE.Color | null = null, lastD = 1;
  const style = { tint: null as THREE.Color | null, flowers: true, dense: 1 };
  return {
    group,
    style,
    update(px, pz) {
      if (style.flowers !== lastF || style.tint !== lastT || style.dense !== lastD) { lastF = style.flowers; lastT = style.tint; lastD = style.dense; lx = 1e9; }
      if ((px - lx) ** 2 + (pz - lz) ** 2 < 4) return;
      lx = px; lz = pz;
      const ci = Math.round(px / SPACING), cj = Math.round(pz / SPACING);
      const n = Math.ceil(RADIUS / SPACING);
      let t = 0, f = 0;
      for (let i = ci - n; i <= ci + n; i++) {
        for (let j = cj - n; j <= cj + n; j++) {
          for (let k = 0; k < style.dense; k++) {
          const o = k * 17;
          const x = (i + hash(i + o, j, 1) - 0.5) * SPACING, z = (j + hash(i + o, j, 2) - 0.5) * SPACING;
          const d = Math.hypot(x - px, z - pz);
          if (d > RADIUS || hash(i + o, j, 3) < (k ? 0.05 : 0.12) || isBlocked(x, z)) continue;
          const sc = (0.65 + hash(i + o, j, 4) * 0.75) * (1 - smooth(RADIUS * 0.65, RADIUS, d));
          e.set(0, hash(i + o, j, 5) * Math.PI * 2, 0);
          m4.compose(p.set(x, heightAt(x, z), z), q.setFromEuler(e), s.setScalar(Math.max(sc, 0.001)));
          const bloom = k === 0 && style.flowers && noise2(x * 0.22 + 40, z * 0.22) > 0.63 && hash(i + o, j, 6) < 0.4;
          if (bloom && f < flowers.instanceMatrix.count) {
            flowers.setMatrixAt(f, m4);
            flowers.setColorAt(f, petals[Math.floor(hash(i + o, j, 7) * petals.length)]);
            f++;
          } else if (t < MAX) {
            tufts.setMatrixAt(t, m4);
            tufts.setColorAt(t, style.tint ? col.copy(style.tint).multiplyScalar(0.92 + hash(i + o, j, 8) * 0.16) : groundColor(x, z, col).multiplyScalar(1.12));
            t++;
          }
          }
        }
      }
      tufts.count = t;
      flowers.count = f;
      for (const m of [tufts, flowers]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
