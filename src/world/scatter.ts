/**
 * Trees, bushes, rocks and flowers as instanced meshes, one per type per tile,
 * plus a ring of grass that follows the rider.
 */
import * as THREE from 'three';
import { addCircle } from './colliders';
import { EDGE, HALF, groundColor, heightAt, isBlocked } from './terrain';
import { toon } from './toon';
import { Builder, lumpy, noise2, rng, smooth } from './util';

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

function tuftGeo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], sway: number[] = [], nor: number[] = [];
  const base = new THREE.Color('#c4d6b0'), tip = new THREE.Color('#ffffff');
  for (const [a, h, off] of [[0, 0.2, 0], [2.2, 0.15, 0.06], [4.3, 0.17, 0.05]]) {
    const cx = Math.cos(a), cz = Math.sin(a);
    const ox = cz * off, oz = -cx * off;
    pos.push(ox - cx * 0.028, 0, oz - cz * 0.028, ox + cx * 0.028, 0, oz + cz * 0.028, ox + cz * 0.04, h, oz - cx * 0.04);
    for (const c of [base, base, tip]) col.push(c.r, c.g, c.b);
    sway.push(0, 0, 0.12);
    for (let i = 0; i < 3; i++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  return g;
}

function flowerGeo(): THREE.BufferGeometry {
  const b = new Builder(rng(908));
  b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 4), '#7c9a52', 0.06, 0, { p: [0, 0.055, 0] });
  b.add(new THREE.IcosahedronGeometry(0.04, 0), '#ffffff', 0.1, 0, { p: [0, 0.12, 0], s: [1, 0.55, 1] });
  return b.build();
}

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
}

export function buildForest(mat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const kinds: Kind[] = [
    { geo: pineGeo(), count: 2600, scale: [0.9, 1.9], solid: 0.13, margin: 0.9, shadow: true, clump: 0.5, seed: 1 },
    { geo: roundGeo(), count: 1500, scale: [0.8, 1.6], solid: 0.13, margin: 0.8, shadow: true, clump: 0.46, seed: 2 },
    { geo: birchGeo(), count: 700, scale: [0.8, 1.4], solid: 0.08, margin: 0.6, shadow: true, clump: 0.55, seed: 3 },
    { geo: bushGeo(), count: 1700, scale: [0.7, 1.4], solid: 0, margin: 0.3, shadow: true, clump: 0, seed: 4 },
    { geo: rockGeo(), count: 800, scale: [0.6, 1.8], solid: 0.36, margin: 0.7, shadow: true, clump: 0, seed: 5 },
    { geo: mushroomGeo(), count: 500, scale: [0.9, 1.5], solid: 0, margin: 0.1, shadow: false, clump: 0.4, seed: 6 },
    { geo: sunflowerGeo(), count: 900, scale: [0.8, 1.2], solid: 0, margin: 0.2, shadow: false, clump: 0.66, seed: 7 },
  ];
  const TILE = 45;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  for (const k of kinds) {
    const r = rng(1000 + k.seed);
    const tiles = new Map<string, { m: THREE.Matrix4; c: number }[]>();
    let placed = 0;
    for (let tries = 0; placed < k.count && tries < k.count * 12; tries++) {
      const x = (r() * 2 - 1) * (HALF - 3), z = (r() * 2 - 1) * (HALF - 3);
      const rad = Math.hypot(x, z);
      if (rad > HALF - 4) continue;
      if (k.clump && noise2(x * 0.04 + k.seed * 17, z * 0.04 - k.seed * 5) < k.clump && rad < EDGE) continue;
      if (isBlocked(x, z, k.margin)) continue;
      const sc = k.scale[0] + r() * (k.scale[1] - k.scale[0]);
      e.set(0, r() * Math.PI * 2, 0);
      m4.compose(p.set(x, heightAt(x, z) - 0.03, z), q.setFromEuler(e), s.set(sc, sc * (0.9 + r() * 0.2), sc));
      const id = `${Math.floor((x + HALF) / TILE)},${Math.floor((z + HALF) / TILE)}`;
      let list = tiles.get(id);
      if (!list) tiles.set(id, (list = []));
      list.push({ m: m4.clone(), c: 0.9 + r() * 0.18 });
      if (k.solid && rad < EDGE + 4) addCircle(x, z, k.solid * sc);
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
  }
  return group;
}

/* ------------------------------------------------------------------ grass ring */

export interface Grass {
  group: THREE.Group;
  update(x: number, z: number): void;
}

export function buildGrass(): Grass {
  const SPACING = 0.62, RADIUS = 20;
  const MAX = Math.ceil((Math.PI * RADIUS * RADIUS) / (SPACING * SPACING)) + 64;
  const mat = toon({ snowFlat: true });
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
  let lx = 1e9, lz = 1e9;
  return {
    group,
    update(px, pz) {
      if ((px - lx) ** 2 + (pz - lz) ** 2 < 4) return;
      lx = px; lz = pz;
      const ci = Math.round(px / SPACING), cj = Math.round(pz / SPACING);
      const n = Math.ceil(RADIUS / SPACING);
      let t = 0, f = 0;
      for (let i = ci - n; i <= ci + n; i++) {
        for (let j = cj - n; j <= cj + n; j++) {
          const x = (i + hash(i, j, 1) - 0.5) * SPACING, z = (j + hash(i, j, 2) - 0.5) * SPACING;
          const d = Math.hypot(x - px, z - pz);
          if (d > RADIUS || hash(i, j, 3) < 0.2 || isBlocked(x, z)) continue;
          const sc = (0.65 + hash(i, j, 4) * 0.75) * (1 - smooth(RADIUS * 0.65, RADIUS, d));
          e.set(0, hash(i, j, 5) * Math.PI * 2, 0);
          m4.compose(p.set(x, heightAt(x, z), z), q.setFromEuler(e), s.setScalar(Math.max(sc, 0.001)));
          const bloom = noise2(x * 0.22 + 40, z * 0.22) > 0.63 && hash(i, j, 6) < 0.4;
          if (bloom && f < flowers.instanceMatrix.count) {
            flowers.setMatrixAt(f, m4);
            flowers.setColorAt(f, petals[Math.floor(hash(i, j, 7) * petals.length)]);
            f++;
          } else if (t < MAX) {
            tufts.setMatrixAt(t, m4);
            tufts.setColorAt(t, groundColor(x, z, col).multiplyScalar(1.12));
            t++;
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
