/** Damped third person camera with three views. */
import * as THREE from 'three';
import { heightAt } from '../world/ground';
import { damp } from '../world/util';
import type { Bike } from './motion';

export const VIEWS = [
  { name: 'Close', back: 1.9, up: 0.95, ahead: 1.4, look: 0.5 },
  { name: 'Wide', back: 3.9, up: 2.0, ahead: 1.6, look: 0.4 },
  { name: 'Handlebar', back: -0.02, up: 0.9, ahead: 3, look: 0.5 },
];

export function buildChase(camera: THREE.PerspectiveCamera) {
  const target = new THREE.Vector3(), look = new THREE.Vector3(), cur = new THREE.Vector3();
  let yaw = 0, first = true, view = 0, orbit = 0, tilt = 0, span = 0;
  return {
    get view() { return view; },
    next() { view = (view + 1) % VIEWS.length; return VIEWS[view].name; },
    snap() { first = true; orbit = 0; tilt = 0; },
    /** Drag to look around; it drifts back once you let go and ride. */
    drag(dx: number, dy: number) {
      orbit -= dx * 0.006;
      tilt = THREE.MathUtils.clamp(tilt + dy * 0.004, -0.4, 1.2);
    },
    update(b: Bike, dt: number, reduced: boolean, dragging: boolean) {
      const v = VIEWS[view];
      let d = b.heading - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += first ? d : d * (1 - Math.exp(-(view === 2 ? 12 : 4) * dt));
      if (!dragging && Math.abs(b.speed) > 0.5) {
        orbit = damp(orbit, 0, 1.6, dt);
        tilt = damp(tilt, 0, 1.6, dt);
      }
      const y = yaw + orbit;
      const gy = heightAt(b.x, b.z);
      const fx = Math.sin(y), fz = Math.cos(y);
      const portrait = camera.aspect < 0.85;
      span = damp(span, b.onBridge ? 1 : 0, 2, dt);
      const back = v.back * (portrait && view !== 2 ? 1.12 : 1) * (view === 2 ? 1 : 1 + span * 0.45);
      target.set(b.x - fx * back, gy + v.up * (1 + span * 0.5) + tilt * back * 0.7, b.z - fz * back);
      const lookAhead = v.ahead * Math.cos(orbit);
      look.set(b.x + Math.sin(b.heading) * lookAhead, gy + v.look + (portrait ? 0.12 : 0), b.z + Math.cos(b.heading) * lookAhead);
      if (first || view === 2) cur.copy(target);
      else {
        cur.x = damp(cur.x, target.x, 9, dt);
        cur.y = damp(cur.y, target.y, 5, dt);
        cur.z = damp(cur.z, target.z, 9, dt);
      }
      first = false;
      camera.position.copy(cur);
      camera.position.y = Math.max(camera.position.y, heightAt(cur.x, cur.z) + 0.35);
      camera.lookAt(look);
      const base = portrait ? 68 : 54;
      const fov = base + (reduced ? 0 : THREE.MathUtils.clamp(b.speed - 2.5, 0, 5) * 1.8);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = damp(camera.fov, fov, 3, dt);
        camera.updateProjectionMatrix();
      }
    },
  };
}
