import * as THREE from 'three';
import type { LandmarkId } from '../types';
import type { Env } from './env';
import { SLOTS, heightAt } from './terrain';
import { Builder, rng, lumpy, prism, clamp, smooth, type Paint } from './util';
import { toon } from './toon';
import { waterMaterial } from './water';
import { reactionFor } from './reactions';
import type { Fx } from './fx';

export interface Landmark {
  id: LandmarkId;
  root: THREE.Group;
  bouncer: THREE.Group;
  /** Holds the procedural model; a GLB override is added next to it. */
  visual: THREE.Group;
  proc: THREE.Object3D;
  hitCenter: THREE.Vector3;
  hitRadius: number;
  /** A tap. What happens depends on the sky: see reactions.ts. */
  poke(env: Env, fx: Fx): void;
  update(t: number, dt: number, env: Env): void;
  dispose(): void;
}

const box = (w: number, h: number, d: number, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sx, sy, sz);
const cyl = (rt: number, rb: number, h: number, seg = 8, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);

/** Spring for the tap bounce. */
class Spring {
  x = 0; v = 0;
  step(dt: number) {
    const h = Math.min(dt, 1 / 30);
    this.v += (-140 * this.x - 9 * this.v) * h;
    this.x += this.v * h;
  }
}

/** Shortest-way damping for angles. */
export function dampAngle(cur: number, target: number, rate: number, dt: number) {
  let d = ((target - cur + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return cur + d * (1 - Math.exp(-rate * dt));
}

/** The windmill's own heading: its sails are laid out relative to the side that faces the road. */
const CAM_AZ = SLOTS.windmill.rot;

/** Angle (about y) that points local +z at the direction the wind comes from. */
export function windFacing(env: Env) {
  return Math.atan2(-env.windX, -env.windZ);
}

function base(id: LandmarkId, proc: THREE.Object3D, hitY: number, hitR: number) {
  const s = SLOTS[id];
  const root = new THREE.Group();
  root.name = id;
  root.position.set(s.x, heightAt(s.x, s.z), s.z);
  root.rotation.y = s.rot;
  const bouncer = new THREE.Group();
  const visual = new THREE.Group();
  root.add(bouncer);
  bouncer.add(visual);
  visual.add(proc);
  proc.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  const spring = new Spring();
  return {
    root, bouncer, visual, spring,
    hitCenter: new THREE.Vector3(s.x, root.position.y + hitY, s.z),
    hitRadius: hitR,
    tick(dt: number) {
      spring.step(dt);
      const x = spring.x;
      bouncer.scale.set(1 - 0.07 * x, 1 + 0.15 * x, 1 - 0.07 * x);
    },
  };
}

function meshOf(b: Builder, mat: THREE.Material) {
  return new THREE.Mesh(b.build(), mat);
}

const disposeTree = (o: THREE.Object3D) => o.traverse((c) => {
  const m = c as THREE.Mesh;
  if (m.isMesh || (m as unknown as THREE.Points).isPoints) m.geometry.dispose();
});

/* ------------------------------------------------------------------ house */

function buildHouse(mat: THREE.Material, smokeMat: THREE.Material): Landmark {
  const g = new THREE.Group();
  const b = new Builder(rng(101));
  const wall = '#f3e4c4', timber = '#8a5a3b', stone = '#b4aa9c', roofA = '#c9654b', roofB = '#b3543e';
  b.add(box(1.5, 0.2, 1.2), (_x, y) => (y > 0.15 ? '#c2b8a9' : stone), 0, 0.08, { p: [0, 0.1, 0] });
  b.add(box(1.3, 0.85, 1.0), wall, 0, 0.03, { p: [0, 0.625, 0] });
  // gables
  b.add(prism(1.0, 0.55, 1.3), wall, 0, 0.03, { p: [0, 1.05, 0], r: [0, Math.PI / 2, 0] });
  // timber frame
  for (const x of [-0.64, 0.64]) for (const z of [-0.49, 0.49]) b.add(box(0.08, 0.86, 0.08), timber, 0, 0.05, { p: [x, 0.625, z] });
  b.add(box(1.34, 0.07, 0.07), timber, 0, 0.05, { p: [0, 1.03, 0.5] });
  b.add(box(1.34, 0.07, 0.07), timber, 0, 0.05, { p: [0, 1.03, -0.5] });
  b.add(box(0.07, 0.07, 1.04), timber, 0, 0.05, { p: [0.65, 1.03, 0] });
  b.add(box(0.07, 0.07, 1.04), timber, 0, 0.05, { p: [-0.65, 1.03, 0] });
  b.add(box(0.06, 0.6, 0.06), timber, 0, 0.05, { p: [-0.22, 0.62, 0.505], r: [0, 0, 0.0] });
  b.add(box(0.06, 0.6, 0.06), timber, 0, 0.05, { p: [0.22, 0.62, 0.505] });
  // roof panels with tile rows
  const tiles: Paint = (x, y) => ((Math.floor(y * 11 + Math.sin(x * 9) * 0.2) & 1) ? roofA : roofB);
  const a = Math.atan2(0.55, 0.5);
  b.add(box(1.62, 0.08, 0.92, 6, 1, 6), tiles, 0, 0.06, { p: [0, 1.32 - 0.04 + 0.05, 0.31], r: [a, 0, 0] });
  b.add(box(1.62, 0.08, 0.92, 6, 1, 6), tiles, 0, 0.06, { p: [0, 1.32 - 0.04 + 0.05, -0.31], r: [-a, 0, 0] });
  b.add(box(1.66, 0.09, 0.1), '#8f3f30', 0, 0.04, { p: [0, 1.64, 0] });
  // chimney
  b.add(box(0.24, 0.62, 0.24), (_x, y) => (Math.floor(y * 9) & 1 ? '#a39684' : '#b9ad9b'), 0, 0.08, { p: [0.42, 1.55, -0.22] });
  b.add(box(0.3, 0.07, 0.3), '#7d7266', 0, 0.04, { p: [0.42, 1.88, -0.22] });
  // door, step, frames, flower boxes
  b.add(box(0.3, 0.5, 0.05), (x) => (Math.abs(x) < 0.005 ? '#4f6b4c' : '#6e8f6a'), 0, 0.04, { p: [0, 0.45, 0.515] });
  b.add(box(0.05, 0.05, 0.03), '#e7c35a', 0, 0, { p: [0.09, 0.45, 0.545] });
  b.add(box(0.44, 0.07, 0.24), '#a49a8c', 0, 0.05, { p: [0, 0.035, 0.66] });
  const winPos: [number, number, number, number][] = [[-0.43, 0.7, 0.505, 0], [0.43, 0.7, 0.505, 0], [0.655, 0.66, 0, Math.PI / 2], [-0.655, 0.66, 0, -Math.PI / 2], [0, 1.3, 0.505, 0]];
  const wb = new Builder(rng(102));
  winPos.forEach(([x, y, z, r], i) => {
    const s = i === 4 ? 0.7 : 1;
    const fwd = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
    const p = (o: number): [number, number, number] => [x + fwd.x * o, y, z + fwd.z * o];
    b.add(box(0.3 * s, 0.3 * s, 0.03), '#fbf4e6', 0, 0.02, { p: p(0.005), r: [0, r, 0] });
    wb.add(box(0.22 * s, 0.22 * s, 0.02), '#ffffff', 0, 0, { p: p(0.02), r: [0, r, 0] });
    b.add(box(0.03, 0.22 * s, 0.02), '#fbf4e6', 0, 0, { p: p(0.035), r: [0, r, 0] });
    b.add(box(0.22 * s, 0.03, 0.02), '#fbf4e6', 0, 0, { p: p(0.035), r: [0, r, 0] });
    if (i < 2) {
      b.add(box(0.34, 0.08, 0.1), '#8a5a3b', 0, 0.04, { p: [x, y - 0.2, z + 0.06] });
      for (let k = 0; k < 4; k++) b.add(new THREE.IcosahedronGeometry(0.045, 0), k % 2 ? '#e8766a' : '#f2c14e', 0.2, 0.08, { p: [x - 0.12 + k * 0.08, y - 0.14, z + 0.07] });
    }
  });
  const body = meshOf(b, mat);
  g.add(body);
  const winMat = new THREE.MeshBasicMaterial({ color: '#5d6d78', vertexColors: false, fog: true });
  const windows = new THREE.Mesh(wb.build(), winMat);
  g.add(windows);

  const lamp = new THREE.PointLight('#ffb35c', 0, 4.5, 1.6);
  lamp.position.set(0, 0.75, 1.05);
  g.add(lamp);

  // chimney smoke: a few soft puffs that rise, grow and drift with the wind
  const N = 10;
  const smoke = new THREE.InstancedMesh(lumpy(new THREE.IcosahedronGeometry(0.12, 1), 0.03, 3), smokeMat, N);
  smoke.frustumCulled = false;
  smoke.castShadow = false;
  const L = base('house', g, 0.9, 1.15);
  const day = new THREE.Color('#5d6d78'), night = new THREE.Color('#ffd27f');
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sv = new THREE.Vector3();
  const chimney = new THREE.Vector3(0.42, 1.95, -0.22);
  const worldChim = new THREE.Vector3();
  const seeds = Array.from({ length: N }, (_, i) => (i * 0.618) % 1);
  // a tap at night switches the lamp; daylight resets it
  let lampOn = true, lampLevel = 1, flare = 0;
  return {
    id: 'house', root: L.root, bouncer: L.bouncer, visual: L.visual, proc: g,
    hitCenter: L.hitCenter, hitRadius: L.hitRadius,
    poke(env, fx) {
      L.spring.v += 7;
      const act = reactionFor('house', env);
      if (act === 'lamp') {
        lampOn = !lampOn;
        if (lampOn) flare = 1;
      } else {
        fx.burst('smoke', worldChim, act === 'chimney' ? 9 : 4, env, 0.06);
      }
    },
    update(t, dt, env) {
      L.tick(dt);
      if (env.night < 0.3) lampOn = true;
      lampLevel += ((lampOn ? 1 : 0) - lampLevel) * (1 - Math.exp(-dt * 7));
      flare *= Math.exp(-dt * 3);
      const glow = clamp(env.night * 1.1 + env.grey * 0.25 * (1 - env.day * 0.5), 0, 1) * lampLevel;
      winMat.color.copy(day).lerp(night, glow);
      lamp.intensity = glow * 2.2 + flare * 1.6;
      worldChim.copy(chimney);
      L.root.localToWorld(worldChim);
      const rate = env.reduced ? 0.06 : 0.16;
      const amount = 0.55 + env.cold * 0.45 - env.rain * 0.2;
      for (let i = 0; i < N; i++) {
        const p = (t * rate + seeds[i]) % 1;
        const rise = p * 1.4;
        const drift = p * p * (0.4 + env.windStr * 1.6);
        v.set(worldChim.x + env.windX * drift + Math.sin(t * 0.7 + i) * 0.05 * p, worldChim.y + rise, worldChim.z + env.windZ * drift);
        const s = Math.sin(p * Math.PI) * (0.6 + p * 1.4) * amount;
        m4.compose(v, q, sv.setScalar(Math.max(s, 0.0001)));
        smoke.setMatrixAt(i, m4);
      }
      smoke.instanceMatrix.needsUpdate = true;
    },
    dispose() { disposeTree(g); winMat.dispose(); lamp.dispose(); smoke.geometry.dispose(); smoke.dispose(); },
    // smoke lives in world space
    ...{ extra: smoke },
  } as Landmark & { extra: THREE.Object3D };
}

/* --------------------------------------------------------------- windmill */

function buildWindmill(mat: THREE.Material): Landmark {
  const g = new THREE.Group();
  const b = new Builder(rng(201));
  b.add(cyl(0.58, 0.64, 0.24, 8), '#a89e90', 0, 0.08, { p: [0, 0.12, 0] });
  b.add(cyl(0.3, 0.46, 2.0, 8), (_x, y) => (y < 0.5 ? '#e2d6be' : (Math.floor(y * 4) & 1 ? '#f1e7d2' : '#ebdfc7')), 0, 0.04, { p: [0, 1.24, 0] });
  b.add(cyl(0.34, 0.34, 0.1, 8), '#8a5a3b', 0, 0.04, { p: [0, 2.24, 0] });
  b.add(new THREE.ConeGeometry(0.43, 0.55, 8), (_x, y) => (y > 2.6 ? '#a9543f' : '#9b4b38'), 0, 0.06, { p: [0, 2.56, 0] });
  b.add(new THREE.SphereGeometry(0.05, 6, 4), '#e7c35a', 0, 0, { p: [0, 2.86, 0] });
  // door and windows
  b.add(box(0.26, 0.42, 0.05), '#6e8f6a', 0, 0.04, { p: [0, 0.45, 0.45], r: [-0.08, 0, 0] });
  b.add(box(0.16, 0.18, 0.04), '#5d6d78', 0, 0.02, { p: [0, 1.25, 0.39], r: [-0.08, 0, 0] });
  b.add(box(0.14, 0.16, 0.04), '#5d6d78', 0, 0.02, { p: [0.35, 1.7, 0.0], r: [0, Math.PI / 2, 0.08] });
  // small balcony rail around the cap
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.add(box(0.03, 0.16, 0.03), '#7a4f34', 0, 0.05, { p: [Math.sin(a) * 0.42, 2.12, Math.cos(a) * 0.42] });
  }
  b.add(new THREE.TorusGeometry(0.42, 0.02, 4, 16), '#7a4f34', 0, 0.04, { p: [0, 2.2, 0], r: [Math.PI / 2, 0, 0] });
  g.add(meshOf(b, mat));

  const head = new THREE.Group();
  head.position.set(0, 2.3, 0);
  const hb = new Builder(rng(202));
  hb.add(cyl(0.07, 0.09, 0.42, 8), '#6b4a33', 0, 0.04, { p: [0, 0, 0.32], r: [Math.PI / 2, 0, 0] });
  head.add(meshOf(hb, mat));
  const rotor = new THREE.Group();
  rotor.position.set(0, 0, 0.55);
  rotor.rotation.x = -0.08;
  const rb = new Builder(rng(203));
  rb.add(cyl(0.11, 0.11, 0.12, 8), '#8a5a3b', 0, 0.04, { r: [Math.PI / 2, 0, 0] });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const at = (r: number, o: number): [number, number, number] => [s * r + c * o, c * r - s * o, 0.04];
    rb.add(box(0.05, 1.25, 0.04), '#7a4f34', 0, 0.04, { p: at(0.66, 0), r: [0, 0, -a] });
    // sail cloth with lattice
    const cloth: Paint = (x, y) => {
      const lx = x * c - y * s, ly = x * s + y * c;
      return (Math.abs(((lx * 9) % 1 + 1) % 1 - 0.5) < 0.12 || Math.abs(((ly * 6) % 1 + 1) % 1 - 0.5) < 0.1) ? '#9a6a46' : '#f7f1e3';
    };
    rb.add(box(0.3, 0.95, 0.02, 4, 6, 1), cloth, 0, 0.03, { p: at(0.78, 0.17), r: [0, 0, -a] });
  }
  rotor.add(meshOf(rb, mat));
  head.add(rotor);
  g.add(head);

  const L = base('windmill', g, 1.6, 1.35);
  const slotRot = SLOTS.windmill.rot;
  let yaw = 0, spin = 0, boost = 0, wobble = 0;
  return {
    id: 'windmill', root: L.root, bouncer: L.bouncer, visual: L.visual, proc: g,
    hitCenter: L.hitCenter, hitRadius: L.hitRadius,
    poke(env) {
      L.spring.v += 6;
      if (reactionFor('windmill', env) === 'wobble') { wobble = 1; boost = Math.min(boost + 3, 12); }
      else boost = Math.min(boost + 8, 12);
    },
    update(t, dt, env) {
      L.tick(dt);
      // Sails read the same from either side, so face whichever end of the wind
      // axis is nearer the default view, and never turn fully edge-on to it.
      let f = windFacing(env);
      const near = (a: number) => Math.atan2(Math.sin(a - CAM_AZ), Math.cos(a - CAM_AZ));
      if (Math.abs(near(f)) > Math.PI / 2) f += Math.PI;
      const dv = near(f);
      f = CAM_AZ + Math.max(-1.0, Math.min(1.0, dv));
      yaw = dampAngle(yaw, f - slotRot, 0.8, dt);
      head.rotation.y = yaw;
      const w = Math.min(0.3 + env.windKmh * 0.08, 5) * (env.reduced ? 0.3 : 1);
      boost *= Math.exp(-dt * 0.9);
      wobble = Math.max(0, wobble - dt * 0.55);
      spin += (w + boost * (env.reduced ? 0.3 : 1)) * dt;
      rotor.rotation.z = spin;
      head.rotation.z = env.reduced ? 0 : Math.sin(t * 13) * 0.09 * wobble;
    },
    dispose() { disposeTree(g); },
  };
}

/* ------------------------------------------------------------------- well */

function buildWell(mat: THREE.Material): Landmark {
  const g = new THREE.Group();
  const b = new Builder(rng(301));
  const r = rng(302);
  for (let row = 0; row < 3; row++) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
      const sh = 0.82 + r() * 0.2;
      b.add(lumpy(box(0.2, 0.14, 0.13, 1, 1, 1), 0.01), sh > 0.92 ? '#b9b0a3' : '#a59b8e', 0, 0.06, { p: [Math.sin(a) * 0.36, 0.07 + row * 0.14, Math.cos(a) * 0.36], r: [0, a, 0] });
    }
  }
  b.add(new THREE.CircleGeometry(0.32, 12), '#3c4a4c', 0, 0, { p: [0, 0.03, 0], r: [-Math.PI / 2, 0, 0] });
  for (const x of [-0.4, 0.4]) b.add(box(0.07, 0.95, 0.07), '#7a4f34', 0, 0.05, { p: [x, 0.5, 0] });
  // little roof
  b.add(box(1.0, 0.05, 0.42, 4, 1, 3), (_x, y) => (Math.floor(y * 30) & 1 ? '#b3543e' : '#c9654b'), 0, 0.05, { p: [0, 1.06, 0.15], r: [0.75, 0, 0] });
  b.add(box(1.0, 0.05, 0.42, 4, 1, 3), (_x, y) => (Math.floor(y * 30) & 1 ? '#b3543e' : '#c9654b'), 0, 0.05, { p: [0, 1.06, -0.15], r: [-0.75, 0, 0] });
  b.add(cyl(0.035, 0.035, 0.9, 6), '#8a5a3b', 0, 0.04, { p: [0, 0.82, 0], r: [0, 0, Math.PI / 2] });
  b.add(box(0.04, 0.16, 0.04), '#6b4a33', 0, 0.04, { p: [0.47, 0.76, 0] });
  b.add(box(0.12, 0.03, 0.03), '#6b4a33', 0, 0.04, { p: [0.51, 0.69, 0] });
  g.add(meshOf(b, mat));

  // rope and bucket move on their own: the rope hangs from its top end
  const ropeB = new Builder(rng(303));
  ropeB.add(box(0.012, 0.3, 0.012), '#c9b48a', 0, 0, { p: [0, -0.15, 0] });
  const rope = meshOf(ropeB, mat);
  rope.position.y = 0.81;
  const pail = new Builder(rng(304));
  pail.add(cyl(0.07, 0.055, 0.1, 8), '#8a5a3b', 0, 0.05, { p: [0, 0.48, 0] });
  pail.add(new THREE.TorusGeometry(0.07, 0.008, 4, 10), '#5b5b5b', 0, 0, { p: [0, 0.53, 0], r: [Math.PI / 2, 0, 0] });
  const bucket = meshOf(pail, mat);
  g.add(rope, bucket);

  const water = new THREE.Mesh(new THREE.CircleGeometry(0.31, 20), waterMaterial(0.95, 0.35));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.06;
  water.renderOrder = 2;
  g.add(water);

  const L = base('well', g, 0.5, 0.75);
  let level = 0.25;
  const DRAW = 2.4; // seconds: down, dip, up
  let drawT = -1, dipped = false, clunk = 0;
  let sparks: Fx | null = null;
  const surface = new THREE.Vector3();
  const atWater = (lift: number) => L.root.localToWorld(surface.set(0, water.position.y + lift, 0));
  return {
    id: 'well', root: L.root, bouncer: L.bouncer, visual: L.visual, proc: g,
    hitCenter: L.hitCenter, hitRadius: L.hitRadius,
    poke(env, fx) {
      L.spring.v += 8;
      const act = reactionFor('well', env);
      if (act === 'frozen') { clunk = 1; return; }
      if (act === 'splash') fx.burst('drop', atWater(0.2), 16, env, 0.18);
      if (drawT < 0) { drawT = 0; dipped = false; sparks = fx; }
    },
    update(t, dt, env) {
      L.tick(dt);
      let drop = 0;
      if (drawT >= 0) {
        drawT += dt;
        const reach = Math.max(0, 0.46 - water.position.y);
        drop = reach * smooth(0, 0.7, drawT) * (1 - smooth(1.1, DRAW, drawT));
        if (!dipped && drawT > 0.65) { dipped = true; sparks?.burst('drop', atWater(0.28), 9, env, 0.08); }
        if (drawT >= DRAW) { drawT = -1; sparks?.burst('drop', atWater(0.42 - water.position.y), 4, env, 0.06); }
      }
      clunk *= Math.exp(-dt * 4);
      bucket.position.y = -drop;
      rope.scale.y = 1 + drop / 0.3;
      bucket.rotation.z = Math.sin(t * 30) * 0.12 * clunk;
      const target = 0.2 + env.wet * 0.6 + env.rain * 0.2;
      level += (clamp(target, 0, 1) - level) * (1 - Math.exp(-dt * 0.4));
      water.position.y = 0.06 + level * 0.3;
    },
    dispose() { disposeTree(g); (water.material as THREE.Material).dispose(); },
  };
}

/* ------------------------------------------------------------------- tree */

function buildTree(mat: THREE.Material): Landmark {
  const g = new THREE.Group();
  const b = new Builder(rng(401));
  const bark = '#7a5236';
  const swayT = (_x: number, y: number) => Math.max(0, y - 0.3) * 0.05;
  b.add(cyl(0.15, 0.27, 1.5, 7), (_x, y) => (y < 0.2 ? '#6a4630' : bark), swayT, 0.06, { p: [0, 0.75, 0] });
  b.add(cyl(0.06, 0.1, 0.9, 6), bark, swayT, 0.06, { p: [0.42, 1.38, 0.05], r: [0, 0, -1.05] });
  b.add(cyl(0.05, 0.09, 0.8, 6), bark, swayT, 0.06, { p: [-0.3, 1.55, -0.1], r: [0.2, 0, 0.9] });
  // roots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    b.add(cyl(0.03, 0.09, 0.45, 5), '#6a4630', 0, 0.06, { p: [Math.sin(a) * 0.25, 0.08, Math.cos(a) * 0.25], r: [Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2] });
  }
  const crowns: [number, number, number, number, string][] = [
    [0, 2.15, 0, 0.85, '#5f9e4a'], [0.62, 1.9, 0.2, 0.6, '#6fae55'], [-0.6, 1.95, 0.05, 0.62, '#57944a'],
    [0.15, 2.65, -0.1, 0.6, '#79b65a'], [-0.2, 1.75, 0.5, 0.5, '#6aa851'], [0.3, 1.85, -0.5, 0.55, '#4f8a40'],
  ];
  const swayC = (_x: number, y: number) => 0.06 + Math.max(0, y - 1.3) * 0.1;
  crowns.forEach(([x, y, z, s, c], i) => {
    b.add(lumpy(new THREE.IcosahedronGeometry(s, 1), s * 0.18, 2.5, i * 1.7), (_x, yy, zz) => (yy - y > s * 0.3 || zz - z > s * 0.5 ? new THREE.Color(c).offsetHSL(0.01, 0, 0.06) : c), swayC, 0.07, { p: [x, y, z] });
  });
  const fr = rng(403);
  for (let i = 0; i < 9; i++) {
    const a = fr() * Math.PI * 2, e = fr() * 0.9 - 0.2;
    const c = crowns[i % 3];
    b.add(new THREE.IcosahedronGeometry(0.055, 0), '#e2604a', swayC, 0.05, { p: [c[0] + Math.cos(a) * Math.cos(e) * c[3] * 0.95, c[1] + Math.sin(e) * c[3] * 0.9, c[2] + Math.sin(a) * Math.cos(e) * c[3] * 0.95] });
  }
  g.add(meshOf(b, mat));
  // swing on the right branch, pivoting where the ropes meet it
  const swing = new THREE.Group();
  swing.position.set(0.7, 1.39, 0.05);
  const sb = new Builder(rng(404));
  const swayR = (_x: number, y: number) => 0.05 + (1.3 - (y + 1.39)) * 0.12;
  for (const z of [-0.12, 0.12]) sb.add(box(0.015, 0.92, 0.015), '#d8c49a', swayR, 0, { p: [0, -0.46, z] });
  sb.add(box(0.16, 0.035, 0.34), '#9a6a46', swayR, 0.05, { p: [0, -0.92, 0] });
  swing.add(meshOf(sb, mat));
  g.add(swing);
  const L = base('tree', g, 1.6, 1.25);
  let angle = 0, av = 0;
  const from = new THREE.Vector3();
  const world = (x: number, y: number, z: number) => L.root.localToWorld(from.set(x, y, z));
  return {
    id: 'tree', root: L.root, bouncer: L.bouncer, visual: L.visual, proc: g,
    hitCenter: L.hitCenter, hitRadius: L.hitRadius,
    poke(env, fx) {
      L.spring.v += 6;
      av += env.reduced ? 0.5 : 2.2;
      const act = reactionFor('tree', env);
      if (act === 'apple') {
        for (const [x, y, z, s] of crowns.slice(0, 3)) fx.burst('apple', world(x, y - s * 0.7, z + s * 0.6), 1, env, 0.1);
      } else if (act === 'fireflies') {
        fx.burst('spark', world(0, 1.7, 0.4), 18, env, 0.9);
      } else {
        const kind = act === 'leaves' ? 'leaf' : act === 'snowfall' ? 'snow' : 'drop';
        const drop = act === 'drips' ? 0.7 : 0;
        for (const [x, y, z, s] of crowns.slice(0, 4)) fx.burst(kind, world(x, y - s * drop, z + s * 0.5), 5, env, s * 0.7);
      }
    },
    update(_t, dt) {
      L.tick(dt);
      const h = Math.min(dt, 1 / 30);
      av += (-9 * angle - 0.7 * av) * h;
      angle += av * h;
      swing.rotation.z = angle;
    },
    dispose() { disposeTree(g); },
  };
}

/* ------------------------------------------------------------ observatory */

function buildObservatory(mat: THREE.Material): Landmark {
  const g = new THREE.Group();
  const b = new Builder(rng(501));
  b.add(cyl(0.72, 0.78, 0.16, 12), '#a39888', 0, 0.06, { p: [0, 0.08, 0] });
  b.add(cyl(0.62, 0.67, 0.8, 12, false), (_x, y) => (Math.floor(y * 8) & 1 ? '#e9ddc6' : '#dfd1b8'), 0, 0.04, { p: [0, 0.56, 0] });
  b.add(cyl(0.68, 0.68, 0.07, 12), '#8a5a3b', 0, 0.04, { p: [0, 0.98, 0] });
  b.add(box(0.26, 0.44, 0.06), '#5f7d8f', 0, 0.04, { p: [0, 0.38, 0.65] });
  b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 10, 1, false, -Math.PI / 2, Math.PI), '#5f7d8f', 0, 0.04, { p: [0, 0.6, 0.65], r: [Math.PI / 2, 0, 0] });
  b.add(box(0.36, 0.06, 0.2), '#a39888', 0, 0.05, { p: [0, 0.03, 0.8] });
  b.add(new THREE.CircleGeometry(0.09, 10), '#5d6d78', 0, 0, { p: [0.47, 0.66, 0.42], r: [0, 0.83, 0] });
  b.add(new THREE.CircleGeometry(0.09, 10), '#5d6d78', 0, 0, { p: [-0.47, 0.66, 0.42], r: [0, -0.83, 0] });
  g.add(meshOf(b, mat));

  const dome = new THREE.Group();
  dome.position.y = 1.0;
  const db = new Builder(rng(502));
  const brass: Paint = (x, y, z) => {
    if (Math.abs(x) < 0.09 && z > 0 && y > 0.05) return '#3b3836';
    const a = Math.atan2(x, z);
    return (Math.floor(((a / (Math.PI * 2)) * 12 + 12) % 12) & 1) ? '#d6a648' : '#c8953c';
  };
  db.add(new THREE.SphereGeometry(0.64, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 0.04);
  db.add(cyl(0.065, 0.09, 0.75, 8), '#8c6a3a', 0, 0.04, { p: [0, 0.35, 0.45], r: [0.9, 0, 0] });
  db.add(cyl(0.1, 0.1, 0.06, 8), '#e7c35a', 0, 0.02, { p: [0, 0.6, 0.74], r: [0.9, 0, 0] });
  db.add(cyl(0.03, 0.04, 0.5, 6), '#6b5a43', 0, 0.04, { p: [0, 0.85, 0] });
  dome.add(meshOf(db, mat));
  g.add(dome);

  const vane = new THREE.Group();
  vane.position.set(0, 1.0 + 1.05, 0);
  const vb = new Builder(rng(503));
  vb.add(box(0.04, 0.04, 0.6), '#2f2e2c', 0, 0, { p: [0, 0, 0] });
  vb.add(new THREE.ConeGeometry(0.06, 0.16, 4), '#2f2e2c', 0, 0, { p: [0, 0, 0.36], r: [Math.PI / 2, 0, 0] });
  vb.add(prism(0.2, 0.18, 0.02), '#2f2e2c', 0, 0, { p: [0, -0.09, -0.26], r: [0, Math.PI / 2, 0] });
  vb.add(new THREE.SphereGeometry(0.035, 6, 4), '#e7c35a', 0, 0, { p: [0, 0.04, 0] });
  vane.add(meshOf(vb, mat));
  g.add(vane);
  // compass cross (fixed, faces world north)
  const cross = new THREE.Group();
  cross.position.set(0, 1.0 + 0.92, 0);
  const xb = new Builder(rng(504));
  xb.add(box(0.36, 0.025, 0.025), '#2f2e2c', 0, 0);
  xb.add(box(0.025, 0.025, 0.36), '#2f2e2c', 0, 0);
  xb.add(new THREE.SphereGeometry(0.03, 5, 3), '#e7c35a', 0, 0, { p: [0, 0, -0.19] });
  cross.add(meshOf(xb, mat));
  g.add(cross);
  // anemometer cups
  const cups = new THREE.Group();
  cups.position.set(0, 1.0 + 1.22, 0);
  const cb = new Builder(rng(505));
  cb.add(cyl(0.015, 0.015, 0.16, 5), '#2f2e2c', 0, 0, { p: [0, -0.08, 0] });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    cb.add(box(0.2, 0.015, 0.015), '#2f2e2c', 0, 0, { p: [Math.cos(a) * 0.1, 0, -Math.sin(a) * 0.1], r: [0, a, 0] });
    cb.add(new THREE.SphereGeometry(0.045, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#e7c35a', 0, 0, { p: [Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2], r: [Math.PI / 2, 0, a] });
  }
  cups.add(meshOf(cb, mat));
  g.add(cups);

  const L = base('observatory', g, 1.1, 1.1);
  const slotRot = SLOTS.observatory.rot;
  let yaw = 0, spin = 0, boost = 0, shake = 0, hold = 0, aim = 0, turn = 0, looks = 0;
  const sky = new THREE.Vector3();
  return {
    id: 'observatory', root: L.root, bouncer: L.bouncer, visual: L.visual, proc: g,
    hitCenter: L.hitCenter, hitRadius: L.hitRadius,
    poke(env, fx) {
      L.spring.v += 7;
      const act = reactionFor('observatory', env);
      if (act === 'spin') boost = Math.min(boost + 14, 20);
      else if (act === 'shrug') shake = 1;
      else {
        // swing the telescope to a new patch of sky
        aim = [-1.1, 0.8, -0.5, 1.2][looks++ % 4];
        hold = 6;
        fx.burst('spark', L.root.localToWorld(sky.set(0, 2.5, 0.3)), 8, env, 0.7);
      }
    },
    update(t, dt, env) {
      L.tick(dt);
      const flutter = env.reduced ? 0 : Math.sin(t * 2.3) * 0.06 * env.windStr + Math.sin(t * 5.1) * 0.03 * env.windStr;
      yaw = dampAngle(yaw, windFacing(env) - slotRot, 1.2, dt);
      vane.rotation.y = yaw + flutter;
      cross.rotation.y = -slotRot;
      boost *= Math.exp(-dt * 0.9);
      shake *= Math.exp(-dt * 2.2);
      hold = Math.max(0, hold - dt);
      turn += ((hold > 0 ? aim : 0) - turn) * (1 - Math.exp(-dt * 2.5));
      spin += (Math.min(0.5 + env.windKmh * 0.18, 9) + boost) * dt * (env.reduced ? 0.3 : 1);
      cups.rotation.y = spin;
      // dome turns slowly at night, as if tracking stars
      dome.rotation.y = Math.sin(t * 0.05) * 0.35 * smooth(0.2, 0.8, env.night) + 0.15 + turn
        + (env.reduced ? 0 : Math.sin(t * 12) * 0.22 * shake);
    },
    dispose() { disposeTree(g); },
  };
}

export interface Landmarks {
  list: Landmark[];
  extras: THREE.Object3D[];
  update(t: number, dt: number, env: Env): void;
  dispose(): void;
}

export function buildLandmarks(mat: THREE.Material): Landmarks {
  const smokeMat = toon({ sway: false, snow: 0, wet: 0, color: '#eef0f2', vertexColors: false, emissive: '#3a3f44' });
  const house = buildHouse(mat, smokeMat) as Landmark & { extra: THREE.Object3D };
  const list: Landmark[] = [house, buildWindmill(mat), buildWell(mat), buildTree(mat), buildObservatory(mat)];
  return {
    list,
    extras: [house.extra],
    update(t, dt, env) { for (const l of list) l.update(t, dt, env); },
    dispose() { for (const l of list) l.dispose(); smokeMat.dispose(); },
  };
}
