/** Arcade bicycle physics. Units: world units and seconds. */
import { KTM } from './mode';
import { eachNear } from '../world/colliders';
import { LAKES, walkable, ROAD_HALF, ROAD_N, closestRoadIndex, heightAt, nearRoad, road, roadDir, allTracks, bridgeAt } from '../world/ground';
import type { Path } from '../world/ground';
import { clamp, damp } from '../world/util';

export const METRES_PER_UNIT = 1.7;
const BODY = 0.2;
/** the bicycle is 20% slower than before, to enjoy the scenery */
const CALM = KTM ? 1 : 0.8;
const TOP = KTM ? 12 : 6.6 * CALM;
const PUSH = KTM ? 5.2 : 3.4;

export interface Input { steer: number; pedal: number; brake: number }

export interface Bike {
  x: number; z: number;
  heading: number;
  speed: number;
  steer: number;
  slope: number;
  offRoad: boolean;
  distance: number;
  pedalling: boolean;
  auto: boolean;
  /** on a rope bridge deck */
  onBridge: boolean;
  /** auto-ride may leave the valley by the spur */
  exit: boolean;
}

export function makeBike(): Bike {
  const b: Bike = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, slope: 0, offRoad: false, distance: 0, pedalling: false, auto: false, onBridge: false, exit: false };
  putOnRoad(b, 0);
  return b;
}

export function putOnRoad(b: Bike, i = closestRoadIndex(b.x, b.z)): void {
  const p = road[i], t = roadDir(i);
  b.x = p.x;
  b.z = p.z;
  b.heading = Math.atan2(t.x, t.z);
  b.speed = 0;
  b.steer = 0;
}

function nearTrack(b: Bike): { p: Path; i: number; d: number } | null {
  let best: { p: Path; i: number; d: number } | null = null, bd = Infinity;
  for (const p of allTracks()) {
    if (p.optional && !b.exit) continue;
    // a spur wins at its junction: it counts as 1.5 units closer
    const bias = p.optional ? 1.5 : 0;
    const pts = p.pts;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - b.x, dz = pts[i].z - b.z, d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - bias);
      if (d < bd) { bd = d; best = { p, i, d }; }
    }
  }
  return best;
}

function steerTo(b: Bike, tx: number, tz: number): number {
  let d = Math.atan2(tx - b.x, tz - b.z) - b.heading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return clamp(-d * 2.4, -1, 1);
}

/** Steering that follows the road (or an island road or bridge) in the direction the bike already faces. */
function autoSteer(b: Bike): number {
  const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
  let n = nearRoad(b.x, b.z);
  const tr = nearTrack(b);
  if (tr && (n.i < 0 || tr.d < n.d)) {
    const pts = tr.p.pts, last = pts.length - 1;
    const a = pts[Math.max(0, tr.i - 1)], c = pts[Math.min(last, tr.i + 1)];
    let tx = c.x - a.x, tz = c.z - a.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    const way = tx * fx + tz * fz >= -0.2 ? 1 : -1;
    const k = tr.i + way * 7;
    if (k >= 0 && k <= last) return steerTo(b, pts[k].x, pts[k].z);
    const e = pts[k < 0 ? 0 : last], over = Math.abs(k < 0 ? k : k - last);
    return steerTo(b, e.x + tx * way * over, e.z + tz * way * over);
  }
  if (n.i < 0) n = { d: 99, i: closestRoadIndex(b.x, b.z) };
  const t = roadDir(n.i);
  const way = t.x * fx + t.z * fz >= -0.2 ? 1 : -1;
  const ahead = road[(n.i + way * 7 + ROAD_N) % ROAD_N];
  return steerTo(b, ahead.x, ahead.z);
}

/** Last hard hit. `seq` increments on each one; main.ts reads it to play a mishap. */
export const impact = { power: 0, kind: '' as 'tree' | 'animal' | '', name: '', seq: 0, cx: 0, cz: 0, r: 0 };

export function step(b: Bike, input: Input, dt: number, animals: readonly { x: number; z: number; r: number; kind: string; buddy: boolean }[] = []): void {
  let { steer, pedal } = input;
  const { brake } = input;
  if (b.auto) {
    if (Math.abs(steer) < 0.05) steer = autoSteer(b);
    if (!brake) pedal = Math.max(pedal, 0.8);
  }
  b.steer = damp(b.steer, steer, 9, dt);

  const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
  b.slope = (heightAt(b.x + fx * 0.35, b.z + fz * 0.35) - heightAt(b.x - fx * 0.35, b.z - fz * 0.35)) / 0.7;
  b.offRoad = nearRoad(b.x, b.z).d > ROAD_HALF + 0.15;

  b.onBridge = bridgeAt(b.x, b.z) !== null;
  const top = b.onBridge ? (KTM ? 7 : 4.6 * CALM) : TOP;
  const v = b.speed;
  let a = 0;
  if (pedal > 0 && !brake) a += pedal * PUSH * Math.max(0, 1 - Math.max(v, 0) / top);
  // rolling resistance and air drag, heavier in the grass
  const drag = (0.22 + 0.028 * v * v) * (b.offRoad ? 1.8 : 1);
  a -= Math.sign(v) * drag;
  a -= clamp(b.slope, -0.5, 0.5) * 3.6;
  if (brake) a -= v > 0.05 ? 7 * brake : 0;
  // letting go of the pedal stops the bike gently but quickly: no long drift
  else if (pedal <= 0.02 && v > 0.05 && !b.auto) a -= 2.2 + 0.5 * v;
  let next = v + a * dt;
  if (brake) {
    // hold the brake (S, down, space, left trigger, or a resting thumb on touch) at a standstill to reverse
    if (v <= 0.05) next = damp(v, -(KTM ? 3.4 : 2.6) * brake, 2.6, dt);
  } else if (pedal <= 0 && Math.abs(next) < 0.25 && Math.abs(b.slope) < 0.14) {
    next = damp(next, 0, 8, dt);
  }
  // a hill alone never rolls the bike backwards fast
  b.speed = clamp(next, -(KTM ? 3.6 : 2.8), b.onBridge ? (KTM ? 8 : 5.2 * CALM) : (KTM ? 14 : 8.5 * CALM));
  b.pedalling = pedal > 0.05 && !brake;

  const grip = clamp(Math.abs(b.speed) / 0.8, 0.3, 1);
  // bounded turning circle (radius grows gently with speed) and a yaw-rate cap so it never snaps
  const sp = Math.abs(b.speed);
  const turn = Math.max(Math.min(sp / (1.5 + 0.1 * sp), 2.4 / (1 + 0.08 * sp)), 0.6 * grip);
  b.heading -= b.steer * turn * (b.speed < -0.05 ? -1 : 1) * dt;

  const move = b.speed * dt;
  let x = b.x + Math.sin(b.heading) * move, z = b.z + Math.cos(b.heading) * move;

  const push = (cx: number, cz: number, r: number, kind: 'tree' | 'animal' | '' = '', name = '') => {
    const dx = x - cx, dz = z - cz;
    const min = r + BODY;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 < 1e-8) return;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
    x = cx + nx * min;
    z = cz + nz * min;
    // lose speed according to how head on the hit was
    const head = Math.abs(nx * Math.sin(b.heading) + nz * Math.cos(b.heading));
    const power = Math.abs(b.speed) * head;
    if (kind && power > 1.6 && Math.abs(b.speed) > 1.2) { impact.power = power; impact.kind = kind; impact.name = name; impact.cx = cx; impact.cz = cz; impact.r = r; impact.seq++; }
    b.speed *= 1 - head * head * 0.8;
  };
  eachNear(x, z, (c) => { if (c.r > 0) push(c.x, c.z, c.r, 'tree'); });
  for (const a of animals) if (!a.buddy) push(a.x, a.z, a.r, 'animal', a.kind);
  for (const l of LAKES) push(l.x, l.z, l.r * 0.97);

  if (!walkable(x, z)) {
    // the shore: stop at the water line, slide along it if possible
    if (walkable(x, b.z)) z = b.z;
    else if (walkable(b.x, z)) x = b.x;
    else { x = b.x; z = b.z; }
    b.speed *= 0.9;
  }

  b.distance += Math.hypot(x - b.x, z - b.z) * METRES_PER_UNIT;
  b.x = x;
  b.z = z;
}
