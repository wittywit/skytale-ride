/** Arcade bicycle physics. Units: world units and seconds. */
import { eachNear } from '../world/colliders';
import { EDGE, LAKES, ROAD_HALF, ROAD_N, closestRoadIndex, heightAt, nearRoad, road, roadDir } from '../world/terrain';
import { clamp, damp } from '../world/util';

export const METRES_PER_UNIT = 1.7;
const BODY = 0.2;
const TOP = 6.6;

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
}

export function makeBike(): Bike {
  const b: Bike = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, slope: 0, offRoad: false, distance: 0, pedalling: false, auto: false };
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

/** Steering that follows the road in the direction the bike already faces. */
function autoSteer(b: Bike): number {
  let n = nearRoad(b.x, b.z);
  if (n.i < 0) n = { d: 99, i: closestRoadIndex(b.x, b.z) };
  const t = roadDir(n.i);
  const way = t.x * Math.sin(b.heading) + t.z * Math.cos(b.heading) >= -0.2 ? 1 : -1;
  const ahead = road[(n.i + way * 7 + ROAD_N) % ROAD_N];
  let d = Math.atan2(ahead.x - b.x, ahead.z - b.z) - b.heading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return clamp(-d * 2.4, -1, 1);
}

export function step(b: Bike, input: Input, dt: number): void {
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

  const v = b.speed;
  let a = 0;
  if (pedal > 0 && !brake) a += pedal * 3.4 * Math.max(0, 1 - Math.max(v, 0) / TOP);
  // rolling resistance and air drag, heavier in the grass
  const drag = (0.22 + 0.028 * v * v) * (b.offRoad ? 1.8 : 1);
  a -= Math.sign(v) * drag;
  a -= clamp(b.slope, -0.5, 0.5) * 3.6;
  if (brake) a -= v > 0.05 ? 7 * brake : 0;
  let next = v + a * dt;
  if (brake) {
    // hold the brake at a standstill to roll backwards
    if (v <= 0.05) next = damp(v, -0.9 * brake, 4, dt);
  } else if (pedal <= 0 && Math.abs(next) < 0.25 && Math.abs(b.slope) < 0.14) {
    next = damp(next, 0, 8, dt);
  }
  // a hill alone never rolls the bike backwards fast
  b.speed = clamp(next, -1, 8.5);
  b.pedalling = pedal > 0.05 && !brake;

  const grip = clamp(Math.abs(b.speed) / 0.8, 0.3, 1);
  const turn = (2.5 / (1 + Math.abs(b.speed) * 0.2)) * grip;
  b.heading -= b.steer * turn * (b.speed < -0.05 ? -1 : 1) * dt;

  const move = b.speed * dt;
  let x = b.x + Math.sin(b.heading) * move, z = b.z + Math.cos(b.heading) * move;

  const push = (cx: number, cz: number, r: number) => {
    const dx = x - cx, dz = z - cz;
    const min = r + BODY;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 < 1e-8) return;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
    x = cx + nx * min;
    z = cz + nz * min;
    // lose speed according to how head on the hit was
    const head = Math.abs(nx * Math.sin(b.heading) + nz * Math.cos(b.heading));
    b.speed *= 1 - head * head * 0.8;
  };
  eachNear(x, z, (c) => { if (c.r > 0) push(c.x, c.z, c.r); });
  for (const l of LAKES) push(l.x, l.z, l.r * 0.97);

  const rad = Math.hypot(x, z);
  if (rad > EDGE) {
    x *= EDGE / rad;
    z *= EDGE / rad;
    b.speed *= 0.92;
  }

  b.distance += Math.hypot(x - b.x, z - b.z) * METRES_PER_UNIT;
  b.x = x;
  b.z = z;
}
