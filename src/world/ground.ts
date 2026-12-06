/**
 * Runtime ground queries. Everything that moves (bike, camera, fx, grass ring, map) asks here,
 * never terrain.ts directly. Build-time code (meshes, scatter) may still use terrain.ts.
 * Island 0 is the valley. Further islands register themselves with `addIsland`.
 */
import * as T from './terrain';

/** A walkable road line: closed loop (island 0) or open (other islands, spurs). */
export interface Path {
  pts: { x: number; y: number; z: number }[];
  closed: boolean;
  /** only followed by auto-ride when the rider wants to leave the valley */
  optional?: boolean;
}

export interface Island {
  index: number;
  /** world position of the island's local origin */
  ox: number;
  oz: number;
  /** radius used to pick the island that owns a point */
  radius: number;
  heightAt(lx: number, lz: number): number;
  /** true where nothing may be built (water, road, steep) */
  isBlocked(lx: number, lz: number, margin?: number): boolean;
}

export const SEA = T.SEA;

const valleyBlockers: ((x: number, z: number, m: number) => boolean)[] = [];
/** Extra no-build zones in the valley (the pier spur). */
export function addValleyBlocker(f: (x: number, z: number, m: number) => boolean): void { valleyBlockers.push(f); }

const valley: Island = {
  index: 0, ox: 0, oz: 0, radius: T.HALF,
  heightAt: T.heightAt,
  isBlocked: (x, z, m = 0) => T.isBlocked(x, z, m) || valleyBlockers.some((f) => f(x, z, m)),
};

const islands: Island[] = [valley];

export function addIsland(i: Island): void { islands.push(i); }
export function removeIsland(i: Island): void {
  const k = islands.indexOf(i);
  if (k > 0) islands.splice(k, 1);
}
export function allIslands(): readonly Island[] { return islands; }

/** The island whose disc contains the point, nearest centre first. Falls back to the valley. */
export function islandAt(x: number, z: number): Island {
  let best = valley, bd = Infinity;
  for (const i of islands) {
    const d = Math.hypot(x - i.ox, z - i.oz);
    if (d < i.radius && d < bd) { best = i; bd = d; }
  }
  return best;
}

export function heightAt(x: number, z: number): number {
  if (bridges.length) {
    const b = bridgeAt(x, z);
    if (b && Math.abs(b.lat) < DECK_HALF + 0.15) return b.y;
  }
  const i = islandAt(x, z);
  return i.heightAt(x - i.ox, z - i.oz);
}

export function isBlocked(x: number, z: number, margin = 0): boolean {
  const i = islandAt(x, z);
  return i.isBlocked(x - i.ox, z - i.oz, margin);
}

export const nearRoad = T.nearRoad;
export const closestRoadIndex = T.closestRoadIndex;
export const roadDir = T.roadDir;
export const road = T.road;
export const ROAD_N = T.ROAD_N;
export const ROAD_HALF = T.ROAD_HALF;
export const LAKES = T.LAKES;
export const SLOTS = T.SLOTS;
export const EDGE = T.EDGE;

/* ------------------------------------------------------------------ tracks (open roads, bridges, spur) */

const tracks = new Set<Path>();
export function addTrack(p: Path): void { tracks.add(p); }
export function removeTrack(p: Path): void { tracks.delete(p); }
export function allTracks(): ReadonlySet<Path> { return tracks; }

/* ------------------------------------------------------------------ bridges */

export interface BridgeData {
  x0: number; z0: number; x1: number; z1: number;
  y0: number; y1: number;
  /** unit direction and length */
  dx: number; dz: number; len: number;
  sag: number;
}
export const DECK_HALF = 1.05;
export const RAIL = 1.3;

const bridges: BridgeData[] = [];
export function addBridge(b: BridgeData): void { bridges.push(b); }
export function removeBridge(b: BridgeData): void {
  const k = bridges.indexOf(b);
  if (k >= 0) bridges.splice(k, 1);
}
export function allBridges(): readonly BridgeData[] { return bridges; }

export function deckY(b: BridgeData, t: number): number {
  const u = t / b.len;
  return b.y0 + (b.y1 - b.y0) * u - b.sag * 4 * u * (1 - u);
}

const hit = { y: 0, lat: 0, t: 0 };
/** Deck height and offsets when the point is over a bridge (rail width included), else null. */
export function bridgeAt(x: number, z: number): typeof hit | null {
  for (const b of bridges) {
    const px = x - b.x0, pz = z - b.z0;
    const t = px * b.dx + pz * b.dz;
    if (t < 0 || t > b.len) continue;
    const lat = -px * b.dz + pz * b.dx;
    if (Math.abs(lat) > RAIL) continue;
    hit.y = deckY(b, t); hit.lat = lat; hit.t = t;
    return hit;
  }
  return null;
}

/** Can the bike be here? Land above the shoreline, or a bridge deck between its ropes. */
export function walkable(x: number, z: number): boolean {
  const b = bridgeAt(x, z);
  if (b) return Math.abs(b.lat) < DECK_HALF;
  return heightAt(x, z) > SEA + 0.45;
}
