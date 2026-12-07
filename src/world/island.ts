/**
 * One generated island in the sea. `planIsland` is cheap and synchronous (heightfield, road line,
 * arrival and departure). `islandMeshes` is a generator that builds ground, road and trees in slices.
 * Everything is in local coordinates; the island sits at (ox, oz) in the world.
 */
import * as THREE from 'three';
import { SEA } from './ground';
import type { Island, Path } from './ground';
import { landmarkMesh } from './islandmarks';
import { forestGen } from './scatter';
import { roadColor } from './roadstyle';
import { toon } from './toon';
import type { RoadStyle } from './roadstyle';
import { clamp, lerp, noise2, rng, smooth } from './util';

const ROAD_W = 0.95;
const STEP = 1.8;

export interface Biome {
  name: string;
  a: string; b: string; c: string; meadow: string; bank: string; bed: string;
  density: number;
  road: RoadStyle;
  /** fog tint, near and far multipliers (mood islands) */
  mood?: { fog: string; near: number; far: number };
  /** forest kind seeds to leave out */
  skip: number[];
  /** flat tint for the grass ring near the rider; flowers=false drops the wildflowers */
  grass?: string;
  flowers?: boolean;
  /** grass tufts per cell (1 default, 2 or 3 for thick lawns) */
  dense?: number;
  /** optional tree and flower kinds to grow (see scatter Kind.opt) */
  extra?: number[];
  /** multiplier on tree kinds only, 0 = none */
  trees?: number;
  /** multiplier on flower kinds, above 1 for flower valleys */
  bloom?: number;
  /** display name of a city island (arrival toast) */
  city?: string;
  /** watercolour look */
  paint?: boolean;
}

const BIOMES: Biome[] = [
  { name: 'meadow', dense: 3, extra: [14, 22], road: 'dirt', a: '#7aab4e', b: '#9cc463', c: '#6c9a45', meadow: '#b6c76a', bank: '#cbb58c', bed: '#6f8a6a', density: 1, skip: [13] },
  { name: 'autumn', paint: true, extra: [15, 22], road: 'dirt', a: '#b9893f', b: '#d3a64f', c: '#9c6b32', meadow: '#d8bd6a', bank: '#cfb68a', bed: '#7d7a55', density: 0.9, skip: [7, 9, 13] },
  { name: 'pine', dense: 2, extra: [14], road: 'dirt', a: '#5e9a68', b: '#7db482', c: '#4d8458', meadow: '#9cc487', bank: '#c4b896', bed: '#5f8a78', density: 1.35, skip: [3, 7, 13] },
  { name: 'dry', extra: [16, 17], road: 'sand', a: '#c2b26a', b: '#d6c985', c: '#aa9a58', meadow: '#dccf92', bank: '#d6c29a', bed: '#8f9070', density: 0.6, skip: [1, 6, 9, 12, 13] },
  { name: 'lush', dense: 3, extra: [17, 18, 23], road: 'dirt', a: '#62b078', b: '#86cc86', c: '#4f9a66', meadow: '#a8d684', bank: '#cdbf98', bed: '#5f9080', density: 1.15, skip: [1, 13] },
  { name: 'sparse meadow', dense: 3, extra: [16, 24], trees: 0.22, bloom: 0.5, road: 'dirt', a: '#80b254', b: '#a2ca69', c: '#6f9f48', meadow: '#bccd70', bank: '#cbb58c', bed: '#6f8a6a', density: 1, skip: [13] },
  { name: 'cherry glade', dense: 3, paint: true, extra: [18, 22, 24], trees: 0.5, bloom: 0.7, road: 'dirt', a: '#86b45c', b: '#a6cc72', c: '#74a24e', meadow: '#c2d078', bank: '#d4c09a', bed: '#6f8a72', density: 0.9, skip: [13] },
  { name: 'tulip valley', dense: 3, paint: true, extra: [21, 22, 25], trees: 0, bloom: 1.5, road: 'dirt', a: '#7ab04e', b: '#9cc864', c: '#68a044', meadow: '#b8cd6c', bank: '#cbb58c', bed: '#6f8a6a', density: 0.9, skip: [1, 2, 3, 10, 11, 13] },
  { name: 'poppy field', dense: 3, extra: [24, 22, 21], trees: 0, bloom: 1.6, road: 'dirt', a: '#9ab450', b: '#b8cb68', c: '#86a044', meadow: '#cdcf74', bank: '#d4bc90', bed: '#7d8a62', density: 0.9, skip: [1, 2, 3, 10, 11, 13] },
  { name: 'lavender hills', dense: 3, paint: true, extra: [23, 25, 22], trees: 0.05, bloom: 1.6, road: 'dirt', a: '#8ab06a', b: '#a8c682', c: '#789e58', meadow: '#c2cc84', bank: '#d0bc9c', bed: '#74887c', density: 0.9, skip: [1, 2, 3, 10, 11, 13] },
];


const CITIES: Biome[] = [
  { name: 'kolkata', city: 'Kolkata', road: 'cobble', a: '#7fae52', b: '#9bc562', c: '#6a9a40', meadow: '#c4c46c', bank: '#d8c08a', bed: '#7c8a6a', density: 1.2, skip: [13] },
  { name: 'bombay', city: 'South Bombay', road: 'tarmac', a: '#b6c98f', b: '#d2dba6', c: '#9fb67c', meadow: '#e3dcaa', bank: '#f0dca4', bed: '#6f94a8', density: 1.0, skip: [13] },
  { name: 'delhi', city: 'Delhi', road: 'tarmac', a: '#a3ae5a', b: '#bcc46c', c: '#8a9646', meadow: '#cfc672', bank: '#d6a47e', bed: '#8a8f6a', density: 0.9, skip: [13] },
  { name: 'jaipur', city: 'Jaipur', road: 'stone', a: '#b8b062', b: '#d0c57a', c: '#a39a52', meadow: '#dccb86', bank: '#e2a98a', bed: '#8a8f6a', density: 0.8, skip: [13] },
  { name: 'agra', city: 'Agra', road: 'sand', a: '#b4b860', b: '#cfd078', c: '#9ea450', meadow: '#dcd392', bank: '#ead7a8', bed: '#7fa0a2', density: 0.9, skip: [13] },
  { name: 'hyderabad', city: 'Hyderabad', road: 'cobble', a: '#aeb068', b: '#c8c680', c: '#989a56', meadow: '#d8cc8c', bank: '#dcc496', bed: '#7a9a96', density: 0.9, skip: [13] },
];

/** pale ghostly mood island: grey-white ground, thick fog, bare trees */
const LIMBO: Biome = {
  name: 'limbo', road: 'pale', a: '#8c8f92', b: '#a4a7aa', c: '#6f7276', meadow: '#9a9d9f', bank: '#c4c6c8', bed: '#3a3d41',
  density: 0.7, mood: { fog: '#b9bcbf', near: 0.04, far: 0.26 }, skip: [1, 2, 3, 4, 6, 7, 9, 12],
  grass: '#85888b', flowers: false,
};

/** which city (0, 1, ...) island `index` is, or -1. Cities fall at 5 or 6, then every 5 or 6 islands. */
function cityNumber(seed: number, index: number): number {
  let at = 5 + Math.floor(rng(seed * 7 + 1)() * 2), n = 0;
  while (at < index) { n++; at += 5 + Math.floor(rng(seed * 7 + 1 + n * 13)() * 2); }
  return at === index ? n : -1;
}

function pickBiome(seed: number, index: number, pick: number): Biome {
  // limbo only on request (?theme=limbo); generated islands are never limbo
  const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('theme') : null;
  if (forced === 'limbo') return LIMBO;
  if (forced) { const f = [...BIOMES, ...CITIES].find((b) => b.name === forced); if (f) return f; }
  // a city after every 4 or 5 generative islands, walked from the seed so both riders agree
  const city = cityNumber(seed, index);
  if (city >= 0) return CITIES[(city + seed) % CITIES.length];
  return BIOMES[Math.floor(pick * BIOMES.length)];
}

export interface IslandPlan {
  index: number;
  seed: number;
  ox: number; oz: number; R: number;
  biome: Biome;
  island: Island;
  /** local arrival and departure points, and the world unit direction leaving the island */
  A: { x: number; z: number };
  D: { x: number; z: number };
  out: { x: number; z: number };
  yA: number; yD: number;
  /** road line in local coordinates, about one unit apart */
  local: { x: number; y: number; z: number }[];
  /** side roads: a ring around the island (broken where it meets water) and the link from the main road */
  loop: { x: number; z: number }[][];
  /** monument sites, each with the spur that reaches it. Trees and stones keep off all of these. */
  slots: { x: number; z: number; spur: { x: number; z: number }[] }[];
  /** the same line in world coordinates, registered as an auto-ride track */
  path: Path;
}

/** Cell hash over points so "how far is the road" stays cheap. */
function pointGrid(pts: { x: number; z: number }[], cell = 6) {
  const m = new Map<number, number[]>();
  const key = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);
  pts.forEach((p, i) => {
    const k = key(Math.floor(p.x / cell), Math.floor(p.z / cell));
    const l = m.get(k);
    if (l) l.push(i); else m.set(k, [i]);
  });
  return (x: number, z: number): number => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let best = Infinity;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const l = m.get(key(cx + i, cz + j));
      if (!l) continue;
      for (const n of l) {
        const dx = pts[n].x - x, dz = pts[n].z - z, d = dx * dx + dz * dz;
        if (d < best) best = d;
      }
    }
    return Math.sqrt(best);
  };
}

/**
 * entry: where the incoming bridge ends (world) and the unit direction it travels.
 * The island centre is placed so that point is the island's arrival.
 */
export function planIsland(
  seed: number, index: number, entry: { x: number; z: number; dx: number; dz: number },
  avoid: { x: number; z: number; r: number }[] = [],
): IslandPlan {
  const r = rng(seed * 7919 + index * 104729 + 13);
  const R = 62 + r() * 24;
  const biome = pickBiome(seed, index, r());
  const s1 = r() * 100, s2 = r() * 100;
  const wobble = (a: number) => 1 + (noise2(Math.cos(a) * 1.6 + s1, Math.sin(a) * 1.6 - s1) - 0.5) * 0.1;

  const baseLocal = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    const rr = d / (R * wobble(Math.atan2(z, x)));
    const land = 1.5 + (noise2(x * 0.03 + s2, z * 0.03 - s2) - 0.5) * 3.2 + (noise2(x * 0.1 - s1, z * 0.1 + s2) - 0.5) * 1.0;
    return lerp(land, -13, smooth(0.78, 1.02, rr));
  };

  // arrival sits at rr = 0.84 on the side the bridge comes from
  const aAng = Math.atan2(-entry.dz, -entry.dx);
  const Ra = 0.84 * R * wobble(aAng);
  const A = { x: Math.cos(aAng) * Ra, z: Math.sin(aAng) * Ra };
  const ox = entry.x - A.x, oz = entry.z - A.z;

  // leave on the far side, turned up to one radian either way
  const sgn = r() < 0.5 ? -1 : 1, turn = 0.3 + r() * 0.7;
  // the next island lands about 100 units past D, so keep that spot clear of every earlier island
  const clearance = (ang: number): number => {
    const rd = 0.84 * R * wobble(ang);
    const nx = ox + Math.cos(ang) * (rd + 100), nz = oz + Math.sin(ang) * (rd + 100);
    let m = 1e9;
    for (const a of avoid) m = Math.min(m, Math.hypot(nx - a.x, nz - a.z) - a.r - 84);
    return m;
  };
  let dAng = aAng + Math.PI + sgn * turn;
  if (avoid.length && clearance(dAng) < 0) {
    let best = dAng, bc = clearance(dAng);
    for (let t = 0.3; t <= 2.4; t += 0.1) {
      for (const sg of [sgn, -sgn]) {
        const ang = aAng + Math.PI + sg * t, c = clearance(ang);
        if (c > bc) { bc = c; best = ang; }
      }
    }
    dAng = best;
  }
  const Rd = 0.84 * R * wobble(dAng);
  const D = { x: Math.cos(dAng) * Rd, z: Math.sin(dAng) * Rd };
  const out = { x: Math.cos(dAng), z: Math.sin(dAng) };

  // road: A, a bent midpoint, the middle, another bent midpoint, D
  const c = { x: (r() - 0.5) * 0.3 * R, z: (r() - 0.5) * 0.3 * R };
  const mid = (p: { x: number; z: number }, q: { x: number; z: number }) => {
    const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
    const px = -(q.z - p.z), pz = q.x - p.x, pl = Math.hypot(px, pz) || 1;
    const j = (r() - 0.5) * 0.36 * R;
    return { x: mx + (px / pl) * j, z: mz + (pz / pl) * j };
  };
  const m1 = mid(A, c), m2 = mid(c, D);
  const curve = new THREE.CatmullRomCurve3(
    [A, m1, c, m2, D].map((p) => new THREE.Vector3(p.x, 0, p.z)),
    false, 'centripetal',
  );
  const n = Math.max(20, Math.round(curve.getLength()));
  const local = curve.getSpacedPoints(n).map((v) => ({ x: v.x, y: baseLocal(v.x, v.z), z: v.z }));
  const yA = baseLocal(A.x, A.z), yD = baseLocal(D.x, D.z);

  // side roads: a ring about 0.42 R out, a link to it, and spurs to monument sites
  const sr = rng(seed * 7919 + index * 131 + 11);
  const ph = sr() * 6.28, ph2 = sr() * 6.28;
  const loop: { x: number; z: number }[][] = [];
  let seg: { x: number; z: number }[] = [];
  const rho0 = 0.42 * R;
  for (let th = 0; th < 6.2832; ) {
    const rho = rho0 * wobble(th) * (1 + 0.07 * Math.sin(3 * th + ph) + 0.04 * Math.sin(5 * th + ph2));
    const x = Math.cos(th) * rho, z = Math.sin(th) * rho;
    if (baseLocal(x, z) >= SEA + 1.8) seg.push({ x, z });
    else if (seg.length) { loop.push(seg); seg = []; }
    th += 1.1 / rho;
  }
  if (seg.length) loop.push(seg);
  // a closed ring joins its first and last runs
  if (loop.length > 1 && baseLocal(rho0 * wobble(0), 0) >= SEA + 1.8) { const last = loop.pop()!; loop[0] = last.concat(loop[0]); }
  const ringPts = loop.flat();
  const nearest = (pts: { x: number; z: number }[], x: number, z: number) => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i].x - x, pts[i].z - z); if (d < bd) { bd = d; bi = i; } }
    return { p: pts[bi], d: bd };
  };
  const lane = (a: { x: number; z: number }, b: { x: number; z: number }, sway: number) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z), k = Math.max(2, Math.ceil(len / 1.1));
    const ux = (b.x - a.x) / (len || 1), uz = (b.z - a.z) / (len || 1), out: { x: number; z: number }[] = [];
    for (let i = 0; i <= k; i++) {
      const t = (i / k) * len, w = Math.sin((i / k) * Math.PI) * sway;
      out.push({ x: a.x + ux * t - uz * w, z: a.z + uz * t + ux * w });
    }
    return out;
  };
  if (ringPts.length) {
    // link: from the main-road point closest to the ring, to that ring point
    let best: { a: { x: number; z: number }; b: { x: number; z: number } } | null = null, bd = Infinity;
    for (let i = 0; i < local.length; i += 3) {
      const q = nearest(ringPts, local[i].x, local[i].z);
      if (q.d < bd) { bd = q.d; best = { a: local[i], b: q.p }; }
    }
    if (best && bd > 2) loop.push(lane(best.a, best.b, 0));
  }
  const slots: IslandPlan['slots'] = [];
  const roads: { x: number; z: number }[] = [...local, ...ringPts];
  for (let t = 0; t < 400 && slots.length < 6; t++) {
    const a = sr() * 6.2832, d = R * (0.12 + sr() * 0.62);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = baseLocal(x, z);
    if (y < SEA + 1.8 || Math.hypot(x, z) > R * wobble(a) * 0.74) continue;
    const q = nearest(roads, x, z);
    if (q.d < 10 || q.d > 30) continue;
    if (slots.some((s) => Math.hypot(s.x - x, s.z - z) < 22)) continue;
    let flat = true;
    for (let k = 0; k < 4 && flat; k++) if (Math.abs(baseLocal(x + Math.cos(k * 1.57) * 4.8, z + Math.sin(k * 1.57) * 4.8) - y) > 2.2) flat = false;
    if (!flat) continue;
    const ux = (x - q.p.x) / q.d, uz = (z - q.p.z) / q.d;
    slots.push({ x, z, spur: lane(q.p, { x: x - ux * 2.5, z: z - uz * 2.5 }, 0.9 * (slots.length % 2 ? 1 : -1)) });
  }

  const roadNear = pointGrid([...local, ...loop.flat(), ...slots.flatMap((s) => s.spur)]);
  // ridges and gullies, faded to nothing near the road and toward the shore, so road, bridges and beaches keep their height
  const amp = biome.city ? 0.25 : biome.mood ? 0.6 : 1;
  const heightLocal = (x: number, z: number): number => {
    const base = baseLocal(x, z);
    const rr = Math.hypot(x, z) / (R * wobble(Math.atan2(z, x)));
    if (rr > 0.78) return base;
    const fade = smooth(ROAD_W + 4, ROAD_W + 16, roadNear(x, z)) * (1 - smooth(0.5, 0.76, rr));
    if (fade <= 0) return base;
    const ridge = 1 - Math.abs(noise2(x * 0.045 + s1, z * 0.045 + s2) * 2 - 1);
    const mound = noise2(x * 0.02 - s2, z * 0.02 + s1);
    return base + fade * amp * (ridge * ridge * 3.4 - 0.9 + (mound - 0.5) * 2.2);
  };
  const island: Island = {
    index, ox, oz, radius: R * 1.08,
    heightAt: heightLocal,
    isBlocked: (x, z, margin = 0) => heightLocal(x, z) < SEA + 1.1 + margin || roadNear(x, z) < ROAD_W + 0.5 + margin,
  };
  (island as Island & { roadNear?: typeof roadNear }).roadNear = roadNear;

  const path: Path = { closed: false, pts: local.map((p) => ({ x: p.x + ox, y: p.y, z: p.z + oz })) };
  return { index, seed, ox, oz, R, biome, island, A, D, out, yA, yD, local, loop, slots, path };
}

/* ------------------------------------------------------------------ meshes */

function paletteColor(b: Biome, plan: IslandPlan, x: number, z: number, near: number, out: THREE.Color): THREE.Color {
  const a = new THREE.Color(b.a), bb = new THREE.Color(b.b), cc = new THREE.Color(b.c);
  const rr = Math.hypot(x, z) / plan.R;
  const n = noise2(x * 0.16 + plan.seed, z * 0.16), m = noise2(x * 0.035 + 20, z * 0.035 - 8 + plan.index);
  out.copy(a).lerp(bb, smooth(0.35, 0.75, n)).lerp(cc, smooth(0.55, 0.85, noise2(x * 0.5, z * 0.5)) * 0.7);
  out.lerp(new THREE.Color(b.meadow), smooth(0.55, 0.8, m) * 0.7);
  out.lerp(new THREE.Color(b.bank), smooth(0.72, 0.88, rr) * 0.85).lerp(new THREE.Color(b.bed), smooth(0.9, 1.02, rr));
  if (near < ROAD_W + 0.7) out.lerp(new THREE.Color(b.bank), 0.35);
  return out;
}

let _ground: THREE.Material | null = null;
/** terrain and road on islands: same toon look, no watercolour layers */
const groundMat = (): THREE.Material => (_ground ??= toon({ noPaint: true }));

export function* islandMeshes(plan: IslandPlan, mat: THREE.Material, owner: number): Generator<void, THREE.Group> {
  const group = new THREE.Group();
  group.position.set(plan.ox, 0, plan.oz);
  const { island, R, biome } = plan;
  const near = (island as Island & { roadNear: (x: number, z: number) => number }).roadNear;

  // ground: a grid out to just past the shore, in square tiles so off screen ground is culled
  const reach = R * 1.12;
  const N = Math.ceil((reach * 2) / STEP);
  const TILE = 24;
  const heights = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) heights[j * (N + 1) + i] = island.heightAt(-reach + i * STEP, -reach + j * STEP);
  yield;
  const col = new THREE.Color();
  for (let tz = 0; tz < N; tz += TILE) {
    for (let tx = 0; tx < N; tx += TILE) {
      const pos: number[] = [], cols: number[] = [];
      for (let j = tz; j < Math.min(tz + TILE, N); j++) {
        for (let i = tx; i < Math.min(tx + TILE, N); i++) {
          const a = heights[j * (N + 1) + i], b = heights[j * (N + 1) + i + 1];
          const c = heights[(j + 1) * (N + 1) + i], d = heights[(j + 1) * (N + 1) + i + 1];
          if (Math.max(a, b, c, d) < SEA - 4) continue;
          const x0 = -reach + i * STEP, z0 = -reach + j * STEP, x1 = x0 + STEP, z1 = z0 + STEP;
          const tris = [
            [x0, a, z0, x0, c, z1, x1, b, z0],
            [x1, b, z0, x0, c, z1, x1, d, z1],
          ];
          for (const t of tris) {
            pos.push(...t);
            const cx = (t[0] + t[3] + t[6]) / 3, cz = (t[2] + t[5] + t[8]) / 3;
            paletteColor(biome, plan, cx, cz, near(cx, cz), col);
            const k = 0.96 + noise2(t[0] * 2.7, t[2] * 2.7 + t[3]) * 0.08;
            for (let v = 0; v < 3; v++) cols.push(col.r * k, col.g * k, col.b * k);
          }
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, groundMat());
      mesh.receiveShadow = true;
      group.add(mesh);
      yield;
    }
  }

  // road ribbon
  const pts = plan.local;
  const across = [-1, -0.62, -0.18, 0.18, 0.62, 1];
  const CHUNK = 60;
  for (let s = 0; s < pts.length - 1; s += CHUNK) {
    const pos: number[] = [], cols: number[] = [];
    const at = (i: number, a: number): [number, number, number] => {
      const k = Math.min(i, pts.length - 1), p = pts[k];
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[Math.min(pts.length - 1, k + 1)];
      let tx = p1.x - p0.x, tz = p1.z - p0.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const w = ROAD_W * a * (1 + (noise2(i * 0.11, a * 3 + plan.index) - 0.5) * 0.16);
      const x = p.x + tz * w, z = p.z - tx * w;
      return [x, island.heightAt(x, z) + 0.035, z];
    };
    for (let i = s; i < Math.min(s + CHUNK, pts.length - 1); i++) {
      for (let k = 0; k < across.length - 1; k++) {
        const a = at(i, across[k]), b = at(i, across[k + 1]), c = at(i + 1, across[k]), d = at(i + 1, across[k + 1]);
        const rc = roadColor(biome.road, i, k);
        pos.push(...a, ...c, ...b, ...b, ...c, ...d);
        for (let v = 0; v < 6; v++) cols.push(rc.r, rc.g, rc.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, groundMat());
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  yield;

  // trees, rocks, flowers
  const density = clamp(((R * 0.95) / 176) ** 2 * biome.density, 0.02, 1);
  const forest = forestGen(mat, {
    heightAt: island.heightAt,
    isBlocked: island.isBlocked,
    half: R * 0.95 + 4,
    edge: R * 0.9,
    seed: plan.seed * 31 + plan.index + 1,
    density,
    ox: plan.ox, oz: plan.oz, owner,
    skip: biome.skip,
    extra: biome.extra,
    trees: biome.trees,
    bloom: biome.bloom,
  });
  for (;;) {
    const n = forest.next();
    if (n.done) { group.add(n.value); break; }
    yield;
  }
  const marks = landmarkMesh(plan, mat, owner);
  if (marks) group.add(marks);
  return group;
}

/** Free what the island owns on the GPU. Shared tree geometries are kept. */
export function disposeIslandGroup(g: THREE.Group): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean };
    if (m.isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose();
    else if (m.isMesh) m.geometry.dispose();
  });
  g.removeFromParent();
}
