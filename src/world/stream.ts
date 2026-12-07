/**
 * Endless chain of islands. Island N is a pure function of (seed, N), so going back rebuilds the same
 * place. Only the islands before, at and after the rider exist; the rest are disposed. Work is spread
 * over frames by a small time budget so riding stays smooth.
 */
import * as THREE from 'three';
import {
  addBridge, addIsland, addTrack, addValleyBlocker, allIslands, heightAt, removeBridge, removeIsland, removeTrack, road,
} from './ground';
import type { Island } from './ground';
import { removeOwner } from './colliders';
import { buildBridge } from './bridge';
import type { Bridge } from './bridge';
import { disposeIslandGroup, islandMeshes, planIsland } from './island';
import type { IslandPlan } from './island';
import { rng } from './util';
import { HALF } from './terrain';

/** Road index in the valley where the first bridge leaves. */
export const PIER_INDEX = 510;
/** how far past the road centre the first bridge begins */
const PIER_OFF = 3.4;

interface Entry {
  plan: IslandPlan;
  /** world point and unit direction where the incoming bridge starts */
  from: { x: number; y: number; z: number; dx: number; dz: number };
  len: number;
  group?: THREE.Group;
  bridge?: Bridge;
  live: boolean;
  cancelled: boolean;
}

interface Job { index: number; gen: Generator<void, THREE.Group>; entry: Entry }

function pierBase() {
  const p = road[PIER_INDEX];
  const d = Math.hypot(p.x, p.z) || 1;
  return { x: p.x, z: p.z, dx: p.x / d, dz: p.z / d };
}

/** Call before the valley forest is scattered so no trees stand where the first bridge starts. */
export function prepareValley(): void {
  const b = pierBase();
  addValleyBlocker((x, z, m) => {
    const px = x - b.x, pz = z - b.z;
    const t = px * b.dx + pz * b.dz;
    if (t < -1 || t > PIER_OFF + 12) return false;
    return Math.abs(-px * b.dz + pz * b.dx) < 2.6 + m;
  });
}

export function buildStream(scene: THREE.Scene, mat: THREE.Material, seed: number) {
  const entries: Entry[] = [];
  const jobs: Job[] = [];
  let cur = 0;

  /** Plan island k (k >= 1) from the previous one. Cheap, so we keep every plan we have made. */
  function entry(k: number): Entry {
    if (entries[k]) return entries[k];
    let from: Entry['from'];
    if (k === 1) {
      // start a little beyond the road's edge so the deck never lies across the road
      const b = pierBase(), fx = b.x + b.dx * PIER_OFF, fz = b.z + b.dz * PIER_OFF;
      from = { x: fx, y: heightAt(fx, fz) + 0.08, z: fz, dx: b.dx, dz: b.dz };
    } else {
      const p = entry(k - 1).plan;
      from = { x: p.D.x + p.ox, y: p.yD + 0.08, z: p.D.z + p.oz, dx: p.out.x, dz: p.out.z };
    }
    const r = rng(seed * 313 + k * 17 + 3);
    const len = k === 1 ? 34 : 30 + r() * 18;
    const avoid = [{ x: 0, z: 0, r: HALF }];
    for (let j = 1; j < k; j++) { const q = entry(j).plan; avoid.push({ x: q.ox, z: q.oz, r: q.R * 1.08 }); }
    const plan = planIsland(seed, k, { x: from.x + from.dx * len, z: from.z + from.dz * len, dx: from.dx, dz: from.dz }, avoid);
    return (entries[k] = { plan, from, len, live: false, cancelled: false });
  }

  function finish(e: Entry, group: THREE.Group): void {
    if (e.cancelled) { disposeIslandGroup(group); removeOwner(e.plan.index); return; }
    const { plan, from } = e;
    const bridge = buildBridge(from, { x: plan.A.x + plan.ox, y: plan.yA + 0.08, z: plan.A.z + plan.oz }, mat, plan.index + seed);
    e.group = group; e.bridge = bridge; e.live = true;
    scene.add(group, bridge.group);
    addIsland(plan.island);
    addTrack(plan.path);
    addBridge(bridge.data);
    addTrack(bridge.track);
    // the valley bridge is only taken when auto ride wants to leave
    if (plan.index === 1) bridge.track.optional = true;
  }

  function drop(k: number): void {
    const e = entries[k];
    if (!e) return;
    if (!e.live) { e.cancelled = true; return; }
    const { plan, group, bridge } = e;
    removeIsland(plan.island);
    removeTrack(plan.path);
    if (bridge) { removeTrack(bridge.track); removeBridge(bridge.data); disposeIslandGroup(bridge.group); }
    if (group) disposeIslandGroup(group);
    removeOwner(plan.index);
    e.group = undefined; e.bridge = undefined; e.live = false;
  }

  function request(k: number): void {
    const e = entry(k);
    e.cancelled = false;
    if (e.live || jobs.some((j) => j.entry === e)) return;
    jobs.push({ index: k, gen: islandMeshes(e.plan, mat, k), entry: e });
  }

  function nearestLive(x: number, z: number): number {
    let best = 0, bd = Infinity;
    for (const i of allIslands()) {
      const d = Math.hypot(x - i.ox, z - i.oz) - i.radius;
      if (d < bd) { bd = d; best = i.index; }
    }
    return best;
  }

  function runJobs(ms: number): void {
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < ms) {
      const j = jobs[0];
      const r = j.gen.next();
      if (r.done) { jobs.shift(); finish(j.entry, r.value); }
    }
  }

  function update(x: number, z: number, ms = 4, others: readonly { x: number; z: number }[] = []): void {
    cur = nearestLive(x, z);
    const want = new Set<number>();
    for (const c of [cur, ...others.map((o) => nearestLive(o.x, o.z))]) {
      want.add(c + 1);
      if (c >= 1) want.add(c);
      if (c >= 2) want.add(c - 1);
    }
    for (const k of want) request(k);
    for (let k = 1; k < entries.length; k++) if (entries[k] && !want.has(k) && (entries[k].live || jobs.some((j) => j.entry === entries[k]))) drop(k);
    runJobs(ms);
  }

  /** Build islands synchronously (for ?island=N and tests). */
  function ensure(k: number): void {
    for (const i of [k - 1, k, k + 1]) if (i >= 1) request(i);
    while (jobs.length) runJobs(1e9);
  }

  return {
    update,
    ensure,
    get current() { return cur; },
    get pending() { return jobs.length; },
    plan: (k: number): IslandPlan | null => (k >= 1 ? entry(k).plan : null),
    biomeOf: (k: number) => (k >= 1 ? entry(k).plan.biome : undefined),
    mood: (k: number) => (k >= 1 ? entry(k).plan.biome.mood : undefined),
    biome: (k: number): string => (k >= 1 ? entry(k).plan.biome.name : 'valley'),
    /** Where to put the bike to start on island k, facing along its road. */
    startOn(k: number): { x: number; z: number; heading: number } | null {
      if (k < 1) return null;
      const e = entry(k), p = e.plan;
      const a = p.local[3] ?? p.local[1], b = p.local[4] ?? p.local[2];
      return { x: a.x + p.ox, z: a.z + p.oz, heading: Math.atan2(b.x - a.x, b.z - a.z) };
    },
    islands: (): readonly Island[] => allIslands(),
    bridges: () => entries.filter((e) => e?.live && e.bridge).map((e) => e.bridge!.data),
  };
}

export type Stream = ReturnType<typeof buildStream>;
