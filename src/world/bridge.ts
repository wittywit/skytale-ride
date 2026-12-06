/**
 * A hanging rope bridge between two points. One merged mesh (planks, ropes, posts, hanger strands),
 * registered with ground.ts so the bike rides the deck, plus an open track for auto-ride.
 */
import * as THREE from 'three';
import { DECK_HALF, deckY } from './ground';
import type { BridgeData, Path } from './ground';
import { Builder, rng } from './util';

export interface Bridge {
  group: THREE.Group;
  data: BridgeData;
  track: Path;
}

const ROPE_H = 1.0;
const ROPE_OFF = 1.2;
const _up = new THREE.Vector3(0, 1, 0);

/** A thin cylinder between two points. */
function rod(p: THREE.Vector3, q: THREE.Vector3, r: number): THREE.BufferGeometry {
  const d = q.clone().sub(p), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 5, 1, false);
  const m = new THREE.Matrix4().compose(
    p.clone().add(q).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(_up, d.normalize()),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return g;
}

export function buildBridge(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  mat: THREE.Material,
  seed: number,
): Bridge {
  const dx0 = b.x - a.x, dz0 = b.z - a.z, len = Math.hypot(dx0, dz0);
  const dx = dx0 / len, dz = dz0 / len;
  const data: BridgeData = {
    x0: a.x, z0: a.z, x1: b.x, z1: b.z, y0: a.y, y1: b.y, dx, dz, len,
    sag: Math.min(1.3, 0.14 * len),
  };
  const R = rng(seed * 977 + 5);
  const B = new Builder(rng(seed + 11));
  const nx = -dz, nz = dx; // lateral axis (matches bridgeAt's lat sign)
  const at = (t: number, lat: number, up = 0) =>
    new THREE.Vector3(a.x + dx * t + nx * lat, deckY(data, t) + up, a.z + dz * t + nz * lat);
  // gentle wind sway, strongest mid-span
  const swayAt = (t: number) => Math.sin((Math.min(Math.max(t, 0), len) / len) * Math.PI) * 0.35;
  const yaw = Math.atan2(dx, dz);

  // planks
  const step = 0.56;
  const count = Math.floor(len / step);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) * step;
    const g = new THREE.BoxGeometry(DECK_HALF * 2 + 0.12, 0.09, step * 0.82);
    const slope = Math.atan2(deckY(data, t + 0.1) - deckY(data, t - 0.1), 0.2);
    const m = new THREE.Matrix4().compose(
      at(t, 0, -0.02),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-slope, yaw + (R() - 0.5) * 0.05, 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    const tone = i % 2 ? '#a77c4e' : '#b98d58';
    B.add(g, tone, swayAt(t), 0.08);
  }

  // ropes, posts, hangers
  for (const side of [-1, 1]) {
    const lat = side * ROPE_OFF;
    const seg = 2;
    for (let t = 0; t < len; t += seg) {
      const t2 = Math.min(len, t + seg);
      B.add(rod(at(t, lat, ROPE_H), at(t2, lat, ROPE_H), 0.045), '#8a6a44', (swayAt(t) + swayAt(t2)) / 2, 0.04);
    }
    for (let t = 0; t <= len + 0.01; t += 4) {
      const tt = Math.min(t, len);
      B.add(rod(at(tt, lat, -0.02), at(tt, lat, ROPE_H), 0.03), '#7b5d3b', swayAt(tt), 0.04);
    }
    // end posts
    for (const [t, base] of [[0, a], [len, b]] as [number, typeof a][]) {
      const p = at(t, lat, -0.4);
      p.y = base.y - 0.2;
      B.add(rod(p, new THREE.Vector3(p.x, base.y + ROPE_H + 0.5, p.z), 0.1), '#6e5233', 0, 0.05);
    }
  }
  // two low ropes under the deck edge for a hung look
  for (const side of [-1, 1]) {
    for (let t = 0; t < len; t += 3) {
      const t2 = Math.min(len, t + 3);
      B.add(rod(at(t, side * 0.95, -0.12), at(t2, side * 0.95, -0.12), 0.05), '#7b5d3b', (swayAt(t) + swayAt(t2)) / 2, 0.04);
    }
  }

  const mesh = new THREE.Mesh(B.build(), mat);
  mesh.castShadow = true;
  const group = new THREE.Group();
  group.add(mesh);

  // auto-ride line, one point per unit, on the deck centre
  const n = Math.max(2, Math.ceil(len));
  const track: Path = { closed: false, pts: [] };
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * len;
    track.pts.push({ x: a.x + dx * t, y: deckY(data, t), z: a.z + dz * t });
  }
  return { group, data, track };
}
