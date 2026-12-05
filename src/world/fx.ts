import * as THREE from 'three';
import type { Env } from './env';
import { heightAt } from './terrain';

/** One shared pool of little tap particles: a single draw call, no allocation per tap. */
export type FxKind = 'apple' | 'leaf' | 'snow' | 'drop' | 'smoke' | 'spark';

interface Spec {
  colors: string[]; size: number; life: number; grav: number; drag: number; wind: number;
  up: number; spread: number; flat: number; glow?: boolean;
}

const SPECS: Record<FxKind, Spec> = {
  apple: { colors: ['#e2604a'], size: 0.075, life: 2.6, grav: 6, drag: 0.2, wind: 0, up: 0.4, spread: 0.35, flat: 1 },
  leaf: { colors: ['#7f9c4e', '#a8b85a', '#d9a441'], size: 0.075, life: 2.4, grav: 0.8, drag: 1.4, wind: 2.2, up: 0.8, spread: 0.9, flat: 0.25 },
  snow: { colors: ['#ffffff', '#eaf2f8'], size: 0.06, life: 1.8, grav: 2.2, drag: 1.6, wind: 0.6, up: 0.3, spread: 0.8, flat: 1 },
  drop: { colors: ['#bfe4ee', '#e8f8fb'], size: 0.035, life: 0.9, grav: 7, drag: 0.1, wind: 0.2, up: 2.0, spread: 0.75, flat: 1.6 },
  smoke: { colors: ['#eef0f2', '#d9dde1'], size: 0.09, life: 2.2, grav: -0.25, drag: 1.1, wind: 0.9, up: 0.8, spread: 0.25, flat: 1 },
  spark: { colors: ['#fff3a0', '#e9ff9a'], size: 0.032, life: 2.8, grav: -0.15, drag: 1.0, wind: 0.15, up: 0.4, spread: 1.1, flat: 1, glow: true },
};

const N = 56;

interface Slot {
  s: Spec | null; kind: FxKind; age: number; life: number; phase: number; floor: boolean;
  p: THREE.Vector3; v: THREE.Vector3;
}

export interface Fx {
  mesh: THREE.InstancedMesh;
  burst(kind: FxKind, at: THREE.Vector3, count: number, env: Env, radius?: number): void;
  update(t: number, dt: number, env: Env): void;
  dispose(): void;
}

export function buildFx(): Fx {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  const slots: Slot[] = Array.from({ length: N }, () => ({
    s: null, kind: 'drop', age: 0, life: 1, phase: 0, floor: false, p: new THREE.Vector3(), v: new THREE.Vector3(),
  }));
  const base = Array.from({ length: N }, () => new THREE.Color());
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const sc = new THREE.Vector3(), col = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N; i++) { mesh.setMatrixAt(i, zero); mesh.setColorAt(i, col); }
  let next = 0, live = 0;

  return {
    mesh,
    burst(kind, at, count, env, radius = 0.12) {
      const s = SPECS[kind];
      const n = env.reduced ? Math.ceil(count / 4) : count;
      for (let k = 0; k < n; k++) {
        const i = next;
        next = (next + 1) % N;
        const o = slots[i];
        if (!o.s) live++;
        o.s = s; o.kind = kind; o.age = -k * (kind === 'smoke' ? 0.09 : 0.02);
        o.life = s.life * (0.75 + Math.random() * 0.5);
        o.phase = Math.random() * 6.28;
        o.p.set(at.x + (Math.random() - 0.5) * 2 * radius, at.y + (Math.random() - 0.5) * radius, at.z + (Math.random() - 0.5) * 2 * radius);
        // only things that start above the ground settle on it
        o.floor = o.p.y > heightAt(o.p.x, o.p.z) + 0.1;
        const calm = env.reduced ? 0.4 : 1;
        o.v.set((Math.random() - 0.5) * 2 * s.spread * calm, s.up * (0.5 + Math.random()) * calm, (Math.random() - 0.5) * 2 * s.spread * calm);
        base[i].set(s.colors[k % s.colors.length]);
      }
    },
    update(t, dt, env) {
      mesh.visible = live > 0;
      if (!live) return;
      const light = 1 - env.night * 0.55;
      for (let i = 0; i < N; i++) {
        const o = slots[i], s = o.s;
        if (!s) continue;
        o.age += dt;
        if (o.age < 0) { mesh.setMatrixAt(i, zero); continue; }
        if (o.age >= o.life) { o.s = null; live--; mesh.setMatrixAt(i, zero); continue; }
        const damp = Math.exp(-s.drag * dt);
        o.v.x = o.v.x * damp + env.windX * env.windStr * s.wind * dt;
        o.v.z = o.v.z * damp + env.windZ * env.windStr * s.wind * dt;
        o.v.y = o.v.y * damp - s.grav * dt;
        if (o.kind === 'leaf') o.v.x += Math.sin(t * 5 + o.phase) * dt * 1.2;
        if (o.kind === 'spark') {
          o.v.x += Math.sin(t * 3 + o.phase) * dt * 1.5;
          o.v.z += Math.cos(t * 2.3 + o.phase) * dt * 1.5;
        }
        o.p.addScaledVector(o.v, dt);
        const ground = heightAt(o.p.x, o.p.z) + s.size * s.flat * 0.8;
        if (o.floor && o.p.y < ground) {
          o.p.y = ground;
          if (o.kind === 'apple' && o.v.y < -0.6) { o.v.y *= -0.45; o.v.x *= 0.7; o.v.z *= 0.7; }
          else { o.v.set(0, 0, 0); }
        }
        const k = o.age / o.life;
        let size = s.size * Math.min(1, o.age * 12) * Math.min(1, (1 - k) * 3.5);
        if (o.kind === 'smoke') size *= 0.7 + k * 1.6;
        if (s.glow) size *= 0.7 + 0.5 * Math.max(0, Math.sin(t * 7 + o.phase));
        const spin = o.kind === 'leaf' ? t * 4 + o.phase : o.phase;
        e.set(spin * 0.7, spin, o.kind === 'leaf' ? Math.sin(spin) : 0);
        if (o.kind === 'drop') e.set(0, 0, 0);
        m.compose(o.p, q.setFromEuler(e), sc.set(size, size * s.flat, size));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.copy(base[i]).multiplyScalar(s.glow ? 1 : light));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}
