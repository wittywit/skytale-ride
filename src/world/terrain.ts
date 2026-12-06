/**
 * The valley: road loop, lakes, landmark pads and the height grid.
 * Everything (mesh, rider, props) reads heights from the same grid, so nothing floats.
 */
import * as THREE from 'three';
import type { LandmarkId } from '../types';
import { clamp, lerp, noise2, smooth } from './util';

/** Half size of the square terrain mesh. */
export const HALF = 180;
/** The rider is turned back beyond this radius. */
export const EDGE = 158;
export const ROAD_HALF = 0.95;
const STEP = 1.5;
const N = Math.round((HALF * 2) / STEP);

/** Sea surface height. Shared with sea.ts and ground.ts. */
export const SEA = -5;

export interface Lake { x: number; z: number; r: number; level: number }

function natural(x: number, z: number): number {
  const big = (noise2(x * 0.018 + 11, z * 0.018 + 4) - 0.5) * 8;
  const mid = (noise2(x * 0.047 - 3, z * 0.047 + 9) - 0.5) * 2.4;
  const small = (noise2(x * 0.13, z * 0.13) - 0.5) * 0.45;
  // the valley ends in a shore: land sinks below SEA between r 120 and 168
  const rim = smooth(120, 168, Math.hypot(x, z)) * (14 + noise2(x * 0.05, z * 0.05) * 8);
  return big + mid + small - rim;
}

/* ------------------------------------------------------------------ road */

const RADII = [96, 112, 82, 98, 122, 94, 70, 104, 118, 88, 74, 102];
const curve = new THREE.CatmullRomCurve3(
  RADII.map((r, i) => {
    const a = (i / RADII.length) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  }),
  true,
  'centripetal',
);

export const ROAD_N = 1500;
export const road = curve.getSpacedPoints(ROAD_N).slice(0, ROAD_N);
export const ROAD_LEN = curve.getLength();

// smooth the heights along the road so climbs stay gentle
const raw = road.map((p) => natural(p.x, p.z) * 0.75);
const W = 26;
road.forEach((p, i) => {
  let s = 0;
  for (let k = -W; k <= W; k++) s += raw[(i + k + ROAD_N) % ROAD_N];
  p.y = s / (W * 2 + 1);
});

const CELL = 9;
const roadGrid = new Map<number, number[]>();
const key = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);
road.forEach((p, i) => {
  const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
  let list = roadGrid.get(k);
  if (!list) roadGrid.set(k, (list = []));
  list.push(i);
});

/** Nearest road sample within about 9 units. */
export function nearRoad(x: number, z: number): { d: number; i: number } {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let best = 1e9, idx = -1;
  for (let ax = -1; ax <= 1; ax++) {
    for (let az = -1; az <= 1; az++) {
      const list = roadGrid.get(key(cx + ax, cz + az));
      if (!list) continue;
      for (const i of list) {
        const d = (road[i].x - x) ** 2 + (road[i].z - z) ** 2;
        if (d < best) { best = d; idx = i; }
      }
    }
  }
  return { d: idx < 0 ? 1e9 : Math.sqrt(best), i: idx };
}

/** Nearest road sample anywhere (used to put a lost rider back). */
export function closestRoadIndex(x: number, z: number): number {
  let best = 1e18, idx = 0;
  for (let i = 0; i < ROAD_N; i++) {
    const d = (road[i].x - x) ** 2 + (road[i].z - z) ** 2;
    if (d < best) { best = d; idx = i; }
  }
  return idx;
}

export function roadDir(i: number): { x: number; z: number } {
  const a = road[(i - 2 + ROAD_N) % ROAD_N], b = road[(i + 2) % ROAD_N];
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  return { x: dx / l, z: dz / l };
}

/* ------------------------------------------------------------------ lakes */

export const LAKES: Lake[] = [
  { x: 14, z: -8, r: 24, level: 0 },
  { x: 30, z: 51, r: 12, level: 0 },
  { x: -104, z: 6, r: 14, level: 0 },
  { x: -34, z: -36, r: 11, level: 0 },
].map((l) => ({ ...l, level: natural(l.x, l.z) * 0.5 - 0.5 }));

/* ------------------------------------------------------------------ landmarks */

export interface Slot { x: number; z: number; rot: number; foot: number; height: number }

interface Pad extends Slot { y: number; flat: number }

/** A spot beside the road at fraction f of the loop. side: +1 or -1. Local +z faces the road. */
export function beside(f: number, side: number, off: number): { x: number; z: number; rot: number; y: number; i: number } {
  const i = Math.round(f * ROAD_N) % ROAD_N;
  const p = road[i], t = roadDir(i);
  const x = p.x + t.z * off * side, z = p.z - t.x * off * side;
  return { x, z, rot: Math.atan2(p.x - x, p.z - z), y: p.y, i };
}

function pad(f: number, side: number, off: number, foot: number, height: number, lift = 0, flat = 1): Pad {
  const s = beside(f, side, off);
  return { x: s.x, z: s.z, rot: s.rot, foot, height, y: s.y + lift, flat };
}

export const SLOTS: Record<LandmarkId, Pad> = {
  house: pad(0.035, 1, 4.4, 1.9, 2.1),
  keeper: pad(0.027, 1, 2.0, 0.4, 0.6, 0, 0),
  well: pad(0.2, -1, 3.2, 0.95, 1.1),
  tree: pad(0.37, 1, 4.8, 2.3, 2.9),
  windmill: pad(0.55, -1, 6.5, 1.6, 3.5, 0.5),
  observatory: pad(0.76, 1, 7.5, 1.7, 2.2, 1.4),
};

export const PLACE_NAMES: Record<LandmarkId, string> = {
  house: 'The weather house',
  keeper: 'The Keeper',
  well: 'The old well',
  tree: 'The swing tree',
  windmill: 'The windmill',
  observatory: 'The observatory',
};

/* ------------------------------------------------------------------ heights */

function shaped(x: number, z: number): number {
  let h = natural(x, z);
  for (const l of LAKES) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d > l.r * 2.2) continue;
    h = lerp(h, l.level + 0.12, 1 - smooth(l.r * 1.02, l.r * 2.2, d));
    h -= 1.5 * (1 - smooth(l.r * 0.5, l.r * 1.02, d));
  }
  for (const s of Object.values(SLOTS)) {
    if (!s.flat) continue;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d > 9) continue;
    h = lerp(h, s.y, 1 - smooth(s.foot * 0.9, 8.5, d));
  }
  const n = nearRoad(x, z);
  if (n.d < 8) h = lerp(h, road[n.i].y, 1 - smooth(ROAD_HALF + 0.9, 8, n.d));
  return h;
}

const grid = new Float32Array((N + 1) * (N + 1));
for (let j = 0; j <= N; j++) {
  for (let i = 0; i <= N; i++) grid[j * (N + 1) + i] = shaped(-HALF + i * STEP, -HALF + j * STEP);
}

/** Height of the terrain mesh at (x, z), matching its triangles exactly. */
export function heightAt(x: number, z: number): number {
  const gx = clamp((x + HALF) / STEP, 0, N - 1e-4), gz = clamp((z + HALF) / STEP, 0, N - 1e-4);
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
  const a = grid[j * (N + 1) + i], b = grid[j * (N + 1) + i + 1];
  const c = grid[(j + 1) * (N + 1) + i], d = grid[(j + 1) * (N + 1) + i + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

/** True where grass, trees and props must not go. */
export function isBlocked(x: number, z: number, margin = 0): boolean {
  if (heightAt(x, z) < SEA + 1.1 + margin) return true;
  if (nearRoad(x, z).d < ROAD_HALF + 0.25 + margin) return true;
  for (const l of LAKES) if (Math.hypot(x - l.x, z - l.z) < l.r * 1.04 + margin) return true;
  for (const s of Object.values(SLOTS)) if (Math.hypot(x - s.x, z - s.z) < s.foot * 0.75 + margin) return true;
  return false;
}

/* ------------------------------------------------------------------ meshes */

const grassA = new THREE.Color('#7aab4e'), grassB = new THREE.Color('#9cc463'), grassC = new THREE.Color('#6c9a45');
const meadow = new THREE.Color('#b6c76a'), bank = new THREE.Color('#cbb58c'), bed = new THREE.Color('#6f8a6a');
const crag = new THREE.Color('#8f9a76');

export function groundColor(x: number, z: number, out: THREE.Color): THREE.Color {
  const n = noise2(x * 0.16, z * 0.16), m = noise2(x * 0.035 + 20, z * 0.035 - 8);
  out.copy(grassA).lerp(grassB, smooth(0.35, 0.75, n)).lerp(grassC, smooth(0.55, 0.85, noise2(x * 0.5, z * 0.5)) * 0.7);
  out.lerp(meadow, smooth(0.55, 0.8, m) * 0.7);
  out.lerp(bank, smooth(126, 140, Math.hypot(x, z)) * 0.8).lerp(bed, smooth(146, 160, Math.hypot(x, z)));
  for (const l of LAKES) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d < l.r * 1.14) out.copy(d < l.r * 0.82 ? bed : bank);
  }
  const near = nearRoad(x, z).d;
  if (near < ROAD_HALF + 0.7) out.lerp(bank, 0.35);
  return out;
}

/** Terrain split into tiles so off screen ground is culled. */
export function buildGround(mat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const TILE = 24; // grid squares per tile
  const col = new THREE.Color();
  for (let tz = 0; tz < N; tz += TILE) {
    for (let tx = 0; tx < N; tx += TILE) {
      const pos: number[] = [], cols: number[] = [];
      for (let j = tz; j < Math.min(tz + TILE, N); j++) {
        for (let i = tx; i < Math.min(tx + TILE, N); i++) {
          const x0 = -HALF + i * STEP, z0 = -HALF + j * STEP, x1 = x0 + STEP, z1 = z0 + STEP;
          const a = grid[j * (N + 1) + i], b = grid[j * (N + 1) + i + 1];
          const c = grid[(j + 1) * (N + 1) + i], d = grid[(j + 1) * (N + 1) + i + 1];
          const tris = [
            [x0, a, z0, x0, c, z1, x1, b, z0],
            [x1, b, z0, x0, c, z1, x1, d, z1],
          ];
          for (const t of tris) {
            pos.push(...t);
            groundColor((t[0] + t[3] + t[6]) / 3, (t[2] + t[5] + t[8]) / 3, col);
            const k = 0.96 + noise2(t[0] * 2.7, t[2] * 2.7 + t[3]) * 0.08;
            for (let v = 0; v < 3; v++) cols.push(col.r * k, col.g * k, col.b * k);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}

/** The dirt road: a thin ribbon draped over the ground. */
export function buildRoad(mat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const across = [-1, -0.62, -0.18, 0.18, 0.62, 1];
  const shade = ['#cbb58c', '#e0caa0', '#b9b37a', '#e0caa0', '#cbb58c'].map((c) => new THREE.Color(c));
  const CHUNK = 60;
  for (let s = 0; s < ROAD_N; s += CHUNK) {
    const pos: number[] = [], cols: number[] = [];
    const at = (i: number, a: number): [number, number, number] => {
      const p = road[i % ROAD_N], t = roadDir(i % ROAD_N);
      const w = ROAD_HALF * a * (1 + (noise2(i * 0.11, a * 3) - 0.5) * 0.16);
      const x = p.x + t.z * w, z = p.z - t.x * w;
      return [x, heightAt(x, z) + 0.035, z];
    };
    for (let i = s; i < s + CHUNK; i++) {
      for (let k = 0; k < across.length - 1; k++) {
        const a = at(i, across[k]), b = at(i, across[k + 1]), c = at(i + 1, across[k]), d = at(i + 1, across[k + 1]);
        const j = 0.95 + noise2(i * 0.7, k * 5.3) * 0.1;
        // wind so the faces point up
        pos.push(...a, ...c, ...b, ...b, ...c, ...d);
        for (let v = 0; v < 6; v++) cols.push(shade[k].r * j, shade[k].g * j, shade[k].b * j);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
