/**
 * Grazing herds, runners and companions. Models come from ro.me (Google Data Arts, Apache 2.0), baked by
 * tools/bake_animals.py into public/animals/*.json: per-frame vertex positions plus vertex colours. Each
 * animal is one mesh with two morph targets blended per frame, so a herd costs a few draw calls.
 *
 * Animals are spawned per island as the island appears (checked once a second) and removed with it.
 * Only animals near the rider are updated. Positions are published in `list` for collision reactions.
 */
import * as THREE from 'three';
import { allIslands, bridgeAt, heightAt, isBlocked, SEA } from './ground';
import type { Island } from './ground';
import { eachNear } from './colliders';
import { toon } from './toon';
import { clamp, damp, rng } from './util';

type Kind = 'deer' | 'elk' | 'horse' | 'cow' | 'goat' | 'bison' | 'moose' | 'fox' | 'rabbit' | 'wolf' | 'chowchow';

interface Spec {
  /** loves to run beside the bike */
  buddy: boolean;
  /** bolts when the bike comes close */
  shy: boolean;
  /** walking speed in world units per second */
  walk: number;
  /** running speed */
  run: number;
  /** head points to -axis after the automatic guess (fix by eye) */
  flip?: boolean;
  /** play the frames in this window while grazing (default all) */
  graze?: [number, number];
}

const SPECS: Record<Kind, Spec> = {
  deer: { buddy: true, shy: true, walk: 0.9, run: 7.5 },
  elk: { buddy: true, shy: true, walk: 0.9, run: 7 },
  horse: { buddy: true, shy: false, walk: 1.0, run: 8.5 },
  cow: { buddy: false, shy: false, walk: 0.5, run: 4 },
  goat: { buddy: false, shy: true, walk: 0.8, run: 6 },
  bison: { buddy: true, shy: false, walk: 0.7, run: 6.5, flip: true },
  moose: { buddy: false, shy: true, walk: 0.8, run: 6 },
  fox: { buddy: false, shy: true, walk: 1.0, run: 7 },
  rabbit: { buddy: false, shy: true, walk: 0.7, run: 6 },
  wolf: { buddy: true, shy: false, walk: 1.0, run: 8 },
  chowchow: { buddy: true, shy: false, walk: 0.9, run: 7.5 },
};

const BY_BIOME: Record<string, Kind[]> = {
  limbo: ['deer', 'wolf', 'elk'],
  valley: ['cow', 'horse', 'deer', 'goat', 'rabbit', 'chowchow'],
  meadow: ['cow', 'horse', 'deer', 'rabbit', 'goat', 'chowchow'],
  autumn: ['deer', 'elk', 'bison', 'fox', 'horse'],
  pine: ['elk', 'moose', 'deer', 'wolf', 'fox'],
  dry: ['horse', 'goat', 'bison', 'fox', 'rabbit'],
  lush: ['cow', 'deer', 'rabbit', 'horse', 'goat', 'chowchow'],
  kolkata: ['cow', 'chowchow', 'goat'],
  bombay: ['chowchow', 'cow', 'rabbit'],
  delhi: ['cow', 'chowchow', 'horse'],
};

interface Model {
  geo: THREE.BufferGeometry;
  frames: number;
  /** body length in world units */
  len: number;
}

type State = 'graze' | 'walk' | 'run' | 'buddy';

interface Animal {
  kind: Kind;
  spec: Spec;
  model: Model;
  mesh: THREE.Mesh;
  owner: number;
  x: number; z: number; heading: number; target: number;
  homeX: number; homeZ: number; leash: number;
  state: State;
  timer: number;
  phase: number;
  speed: number;
  pitch: number;
  a: number; b: number;
  side: number; lead: number; lane: number; hid: string;
  rolled: boolean;
  /** seconds a buddy has been blocked */
  stuck: number;
  radius: number;
  cool: number;
  /** per-animal seeded stream so behaviour is repeatable */
  rnd: () => number;
  frozen?: boolean;
}

export interface AnimalInfo { x: number; z: number; r: number; kind: string; speed: number; owner: number; buddy: boolean }

const ACTIVE = 95;
const SHOW = 150;

let lut: Float32Array | null = null;
function srgbLut(): Float32Array {
  if (lut) return lut;
  lut = new Float32Array(256);
  const c = new THREE.Color();
  for (let i = 0; i < 256; i++) { c.setRGB(i / 255, i / 255, i / 255, THREE.SRGBColorSpace); lut[i] = c.r; }
  return lut;
}

function b64(s: string): Uint8Array {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

interface Baked { name: string; frames: number; verts: number; scale: number; axis: 'x' | 'z'; size: number[]; pos: string; idx: string; col: string }

/** Turn a baked file into a morph geometry whose head points along +z. */
function decode(d: Baked, flip: boolean): Model {
  const n = d.verts, F = d.frames;
  const raw = new Int16Array(b64(d.pos).buffer);
  const frames: Float32Array[] = [];
  for (let f = 0; f < F; f++) {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) a[i] = raw[f * n * 3 + i] * d.scale;
    frames.push(a);
  }
  // head end: the high points (neck, head) sit toward the front for most animals
  const f0 = frames[0], ax = d.axis === 'x' ? 0 : 2;
  let lo = Infinity, hi = -Infinity, mid = 0;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, f0[i * 3 + 1]); hi = Math.max(hi, f0[i * 3 + 1]); mid += f0[i * 3 + ax]; }
  mid /= n;
  let sum = 0, cnt = 0;
  for (let i = 0; i < n; i++) if (f0[i * 3 + 1] > lo + (hi - lo) * 0.8) { sum += f0[i * 3 + ax] - mid; cnt++; }
  let sign = cnt && sum < 0 ? -1 : 1;
  if (flip) sign = -sign;
  // rotate every frame so head = +z
  for (const fr of frames) {
    for (let i = 0; i < n; i++) {
      const x = fr[i * 3], z = fr[i * 3 + 2];
      let nx = x, nz = z;
      if (ax === 2) { nx = sign * x; nz = sign * z; } else { nz = sign * x; nx = -sign * z; }
      fr[i * 3] = nx; fr[i * 3 + 2] = nz;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(frames[0], 3));
  const L = srgbLut(), c8 = b64(d.col), col = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) col[i] = L[c8[i]];
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx = new Uint16Array(b64(d.idx).buffer);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.morphAttributes.position = frames.map((fr) => new THREE.BufferAttribute(fr, 3));
  g.morphTargetsRelative = false;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere!.radius *= 1.3;
  let zmin = Infinity, zmax = -Infinity;
  for (let i = 0; i < n; i++) { zmin = Math.min(zmin, f0[i * 3 + 2]); zmax = Math.max(zmax, f0[i * 3 + 2]); }
  return { geo: g, frames: F, len: zmax - zmin };
}

export function buildAnimals(scene: THREE.Scene, seed: number) {
  const group = new THREE.Group();
  group.name = 'animals';
  scene.add(group);
  const mat = toon({ sway: false, snow: 0.5 });
  const models = new Map<Kind, Model>();
  const herds: Animal[] = [];
  const populated = new Map<number, Island>();
  let ready = false;
  let checkIn = 0;
  const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;

  const load = Promise.all((Object.keys(SPECS) as Kind[]).map(async (k) => {
    const r = await fetch(`${base}animals/${k}.json`);
    models.set(k, decode((await r.json()) as Baked, !!SPECS[k].flip));
  })).then(() => { ready = true; }).catch((e) => console.warn('animals failed', e));

  /* ------------------------------------------------------------ placement */

  function clear(x: number, z: number, r: number): boolean {
    if (isBlocked(x, z, r)) return false;
    if (bridgeAt(x, z)) return false;
    const h = heightAt(x, z);
    if (h < SEA + 0.7) return false;
    let ok = true;
    eachNear(x, z, (c) => { if (Math.hypot(c.x - x, c.z - z) < c.r + r) ok = false; });
    return ok;
  }

  /** Can an animal step to (x, z)? Stays on land, off bridges, clear of trees, not up cliffs. */
  function canStep(x: number, z: number, fromX: number, fromZ: number, r: number): boolean {
    const h = heightAt(x, z);
    if (h < SEA + 0.7 || bridgeAt(x, z)) return false;
    if (Math.abs(h - heightAt(fromX, fromZ)) > 0.5 * Math.hypot(x - fromX, z - fromZ) + 0.05) return false;
    let ok = true;
    eachNear(x, z, (c) => { if (Math.hypot(c.x - x, c.z - z) < c.r + r * 0.6) ok = false; });
    return ok;
  }

  function spawn(kind: Kind, x: number, z: number, owner: number, R: () => number, hx: number, hz: number): void {
    const model = models.get(kind)!;
    const mesh = new THREE.Mesh(model.geo, mat);
    mesh.frustumCulled = true;
    mesh.castShadow = kind !== 'fox' && kind !== 'rabbit';
    mesh.receiveShadow = false;
    mesh.morphTargetInfluences = new Array(model.frames).fill(0);
    const s = 0.88 + R() * 0.28;
    mesh.scale.setScalar(s);
    group.add(mesh);
    const a: Animal = {
      kind, spec: SPECS[kind], model, mesh, owner, x, z,
      heading: R() * Math.PI * 2, target: 0, homeX: hx, homeZ: hz, leash: 16 + R() * 10,
      state: 'graze', timer: 1 + R() * 6, phase: R(), speed: 0, pitch: 0, a: 0, b: 0, side: R() < 0.5 ? -1 : 1,
      lead: -1 + R() * 3, lane: 3 + R() * 4, hid: `${owner}:${hx.toFixed(1)}:${hz.toFixed(1)}`, rolled: false, stuck: 0, radius: Math.max(0.35, model.len * 0.3 * s), cool: 0, rnd: rng(Math.floor(R() * 4294967296)),
    };
    a.target = a.heading;
    herds.push(a);
    place(a);
    pose(a);
  }

  function populate(isl: Island, biome: string): void {
    const R = rng(seed * 131 + isl.index * 977 + 41);
    const kinds = BY_BIOME[biome] ?? BY_BIOME.meadow;
    const area = (isl.radius / 176) ** 2;
    const nHerds = clamp(Math.round((isl.index === 0 ? 7 : 4) * Math.max(0.5, area)), 2, 8);
    const reach = isl.radius * (isl.index === 0 ? 0.78 : 0.7);
    for (let h = 0; h < nHerds; h++) {
      const kind = kinds[Math.floor(R() * kinds.length)];
      let cx = 0, cz = 0, found = false;
      for (let t = 0; t < 40 && !found; t++) {
        const ang = R() * Math.PI * 2, rr = Math.sqrt(R()) * reach;
        cx = isl.ox + Math.cos(ang) * rr; cz = isl.oz + Math.sin(ang) * rr;
        found = clear(cx, cz, 4);
      }
      if (!found) continue;
      const size = kind === 'fox' || kind === 'moose' || kind === 'wolf' ? 1 + Math.floor(R() * 2) : 2 + Math.floor(R() * 4);
      for (let k = 0; k < size; k++) {
        for (let t = 0; t < 8; t++) {
          const ang = R() * Math.PI * 2, rr = 1.5 + R() * 5;
          const x = cx + Math.cos(ang) * rr, z = cz + Math.sin(ang) * rr;
          if (clear(x, z, 0.8)) { spawn(kind, x, z, isl.index, R, cx, cz); break; }
        }
      }
    }
  }

  function dropIsland(index: number): void {
    for (let i = herds.length - 1; i >= 0; i--) {
      if (herds[i].owner === index) { group.remove(herds[i].mesh); herds.splice(i, 1); }
    }
  }

  /* ------------------------------------------------------------ pose */

  function place(a: Animal): void {
    const y = heightAt(a.x, a.z);
    const L = a.model.len * 0.4, fx = Math.sin(a.heading), fz = Math.cos(a.heading);
    const yf = heightAt(a.x + fx * L, a.z + fz * L), yb = heightAt(a.x - fx * L, a.z - fz * L);
    const pitch = Math.atan2(yf - yb, L * 2);
    a.pitch = damp(a.pitch, clamp(pitch, -0.45, 0.45), 8, 0.05);
    a.mesh.position.set(a.x, y - 0.02, a.z);
    a.mesh.rotation.set(-a.pitch, a.heading, 0, 'YXZ');
  }

  function pose(a: Animal): void {
    const m = a.mesh.morphTargetInfluences!, F = a.model.frames;
    let p = a.phase - Math.floor(a.phase);
    let lo = 0, span = F;
    if (a.state === 'graze' && a.spec.graze) { lo = a.spec.graze[0]; span = a.spec.graze[1] - lo + 1; }
    const f = p * span;
    const i0 = Math.floor(f), t = f - i0;
    const na = lo + (i0 % span), nb = lo + ((i0 + 1) % span);
    m[a.a] = 0; m[a.b] = 0;
    m[na] = 1 - t; m[nb] = Math.max(m[nb], t);
    a.a = na; a.b = nb;
  }

  /* ------------------------------------------------------------ behaviour */

  function turnTo(a: Animal, want: number, rate: number, dt: number): void {
    let d = want - a.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.heading += clamp(d, -rate * dt, rate * dt);
  }

  /** Is the straight line from the animal along heading h, out to dist, free of trees, rocks, water and cliffs? */
  function freeAlong(a: Animal, h: number, dist: number): boolean {
    const sx = Math.sin(h), cz = Math.cos(h);
    let px = a.x, pz = a.z;
    for (let t = 0.8; t <= dist + 0.01; t += 0.8) {
      const nx = a.x + sx * t, nz = a.z + cz * t;
      if (!canStep(nx, nz, px, pz, a.radius * 1.3)) return false;
      px = nx; pz = nz;
    }
    return true;
  }

  /** Pick the heading closest to the wanted one that has clear ground ahead. Keeps a side preference so it never flickers. */
  function avoid(a: Animal, want: number, speed: number): number {
    const look = Math.max(2.4, speed * 1.1 + a.radius * 2.5);
    if (freeAlong(a, want, look)) return want;
    const offs = [0.4, 0.8, 1.2, 1.7, 2.3, 2.9];
    for (const o of offs) {
      const h = want + a.side * o;
      if (freeAlong(a, h, look)) return h;
      const h2 = want - a.side * o;
      if (freeAlong(a, h2, look)) { return h2; }
    }
    // boxed in: stop and let the stuck timer pick a new target
    return NaN;
  }

  function move(a: Animal, speed: number, dt: number): boolean {
    const nx = a.x + Math.sin(a.heading) * speed * dt, nz = a.z + Math.cos(a.heading) * speed * dt;
    if (canStep(nx, nz, a.x, a.z, a.radius)) { a.x = nx; a.z = nz; return true; }
    return false;
  }

  function think(a: Animal, bike: { x: number; z: number; speed: number; heading: number }, dt: number): void {
    const dxb = bike.x - a.x, dzb = bike.z - a.z, db = Math.hypot(dxb, dzb);
    a.cool -= dt;
    if (db > 60) a.rolled = false;

    // a herd sees the bike pass at speed and the whole herd may run along, each in its own lane
    if (a.state !== 'buddy' && a.spec.buddy && !a.rolled && db < 36 && bike.speed > 2.2) {
      a.rolled = true;
      if (a.cool <= 0 && a.rnd() < 0.8) {
        const fx = Math.sin(bike.heading), fz = Math.cos(bike.heading);
        const mates = herds.filter((m) => m.hid === a.hid && m.state !== 'buddy' && Math.hypot(m.x - bike.x, m.z - bike.z) < 60);
        const dur = 14 + a.rnd() * 12;
        mates.forEach((m, i) => {
          m.rolled = true;
          m.state = 'buddy'; m.timer = dur + m.rnd() * 3;
          // stay on the side of the road the animal is already on, so none cut across the rider
          m.side = ((m.x - bike.x) * fz - (m.z - bike.z) * fx) > 0 ? 1 : -1;
          m.lane = 3 + m.rnd() * 4;
          m.lead = -2.5 + (i - (mates.length - 1) / 2) * 2.4 + m.rnd() * 1.6;
        });
        return;
      }
    }
    // a shy animal bolts when the bike comes close and fast
    if (a.spec.shy && a.state !== 'run' && db < 13 && bike.speed > 2) {
      a.state = 'run'; a.timer = 2.5 + a.rnd() * 2;
      a.target = Math.atan2(-dxb, -dzb) + (a.rnd() - 0.5) * 0.9;
      return;
    }

    switch (a.state) {
      case 'graze':
        a.timer -= dt;
        if (a.timer <= 0) {
          a.state = 'walk'; a.timer = 3 + a.rnd() * 5;
          const home = Math.atan2(a.homeX - a.x, a.homeZ - a.z);
          const away = Math.hypot(a.homeX - a.x, a.homeZ - a.z) > a.leash * 0.6;
          a.target = away ? home : a.rnd() * Math.PI * 2;
        }
        break;
      case 'walk':
        a.timer -= dt;
        if (a.timer <= 0) { a.state = 'graze'; a.timer = 5 + a.rnd() * 10; }
        break;
      case 'run':
        a.timer -= dt;
        if (a.timer <= 0) { a.state = 'walk'; a.timer = 3; a.target = Math.atan2(a.homeX - a.x, a.homeZ - a.z); }
        break;
      case 'buddy':
        a.timer -= dt;
        if (a.timer <= 0 || bike.speed < 1) {
          a.state = 'run'; a.timer = 2; a.cool = 40;
          a.target = bike.heading + a.side * 1.1;
          a.homeX = a.x; a.homeZ = a.z; // peeled off: graze here, not back across the road
        }
        break;
    }
  }

  function act(a: Animal, bike: { x: number; z: number; speed: number; heading: number }, dt: number): void {
    let want = 0;
    let goal = a.heading, rate = 1.2;
    switch (a.state) {
      case 'graze': want = 0; break;
      case 'walk': want = a.spec.walk; goal = a.target; rate = 1.1; break;
      case 'run': want = a.spec.run; goal = a.target; rate = 1.8; break;
      case 'buddy': {
        const fx = Math.sin(bike.heading), fz = Math.cos(bike.heading);
        const tx = bike.x + fx * a.lead - fz * a.side * a.lane, tz = bike.z + fz * a.lead + fx * a.side * a.lane;
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        goal = d > 2.5 ? Math.atan2(dx, dz) : bike.heading;
        rate = 2.2;
        want = clamp(bike.speed * 1.02 + d * 0.9, 0, Math.max(a.spec.run, bike.speed * 1.15));
        if (d < 1.2) want = bike.speed;
        break;
      }
    }
    if (want > 0.05) {
      const h = avoid(a, goal, Math.max(a.speed, want * 0.6));
      if (Number.isNaN(h)) {
        want = 0;
        if ((a.stuck += dt) > 0.8) {
          a.stuck = 0; a.side = -a.side;
          if (a.state === 'buddy') { a.state = 'walk'; a.timer = 3; a.cool = 20; }
          else { a.state = 'walk'; a.timer = 3 + a.rnd() * 3; }
          a.target = a.heading + Math.PI * (0.6 + a.rnd() * 0.8) * a.side;
        }
      } else { a.stuck = Math.max(0, a.stuck - dt); turnTo(a, h, rate, dt); }
    }
    a.speed = damp(a.speed, want, 1.5, dt);
    if (a.speed > 0.05 && !move(a, a.speed, dt)) a.speed *= 0.5;
    // gait: frames advance with distance covered, graze drifts slowly
    const stride = Math.max(0.6, a.model.len * 0.9);
    a.phase += a.speed > 0.15 ? Math.min((a.speed / stride) * 0.3, 1.3) * dt : dt * 0.08;
  }

  /* ------------------------------------------------------------ update */

  const info: AnimalInfo[] = [];

  function update(bike: { x: number; z: number; speed: number; heading: number }, dt: number, reduced = false): void {
    if (!ready) return;
    checkIn -= dt;
    if (checkIn <= 0) {
      checkIn = 1;
      const live = new Set<number>();
      for (const isl of allIslands()) {
        live.add(isl.index);
        if (!populated.has(isl.index)) {
          populated.set(isl.index, isl);
          populate(isl, isl.index === 0 ? 'valley' : biomeOf(isl.index));
          break; // one island per second
        }
      }
      for (const [k] of populated) if (!live.has(k)) { populated.delete(k); dropIsland(k); }
    }
    info.length = 0;
    for (const a of herds) {
      const d = Math.hypot(a.x - bike.x, a.z - bike.z);
      a.mesh.visible = d < SHOW;
      if (d > ACTIVE) continue;
      const step = reduced ? 0 : dt;
      if (!a.frozen) { think(a, bike, step); act(a, bike, step); }
      place(a);
      pose(a);
      info.push({ x: a.x, z: a.z, r: a.radius, kind: a.kind, speed: a.speed, owner: a.owner, buddy: a.state === 'buddy' });
    }
  }

  let biomeOf: (index: number) => string = () => 'meadow';

  return {
    group,
    update,
    ready: load,
    setBiomeLookup(f: (index: number) => string) { biomeOf = f; },
    /** animals near the rider this frame, for collision reactions */
    get near(): readonly AnimalInfo[] { return info; },
    stats: () => ({
      total: herds.length,
      active: info.length,
      buddies: herds.filter((a) => a.state === 'buddy').length,
      running: herds.filter((a) => a.state === 'run').length,
    }),
    /** debug: drop a lineup of every species in front of a point */
    zoo(x: number, z: number, heading: number, dist = 10): void {
      const R = rng(5);
      let i = 0;
      for (const k of Object.keys(SPECS) as Kind[]) {
        if (!models.has(k)) continue;
        const fx = Math.sin(heading), fz = Math.cos(heading);
        const px = x + fx * dist + fz * (i - 5) * 1.5, pz = z + fz * dist - fx * (i - 5) * 1.5;
        spawn(k, px, pz, -1, R, px, pz);
        const z0 = herds[herds.length - 1];
        z0.frozen = true; z0.heading = heading + Math.PI / 2; z0.state = 'walk'; z0.speed = 0;
        i++;
      }
    },
  };
}

export type Animals = ReturnType<typeof buildAnimals>;
