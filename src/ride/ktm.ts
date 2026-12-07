/**
 * KTM 390 Adventure mode. The bike is a decimated Tripo scan (public/ktm.glb, loaded lazily),
 * the rider is a procedural suited figure: full-face helmet, jacket, gloves, trousers, boots.
 * Same local space as rider.ts: +z forward, +y up, ground at y = 0.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Builder, rng, clamp, damp } from '../world/util';
import { toon } from '../world/toon';
import type { Rider } from './rider';
import type { Look } from '../net/look';

/** Scan is 1.0 long along X. Which end is the front is set by FRONT_SIGN (+1: +x is the front). */
const SCALE = 1.3;
const FRONT_SIGN = -1;
const GROUND = 0;

const ORANGE = '#f26a1b', BLACK = '#23252a', GREY = '#4a4f57', WHITE = '#f1ede4', VISOR = '#2a3846';
const THIGH = 0.19, SHIN = 0.19;
const DOWN = new THREE.Vector3(0, -1, 0);

let glbPromise: Promise<THREE.Group> | null = null;
function loadBike(): Promise<THREE.Group> {
  if (!glbPromise) {
    glbPromise = new Promise((res, rej) => {
      new GLTFLoader().load(import.meta.env.BASE_URL + 'ktm.glb', (g) => res(g.scene), undefined, rej);
    });
  }
  return glbPromise;
}

export function buildKtmRider(mat: THREE.Material, look?: Look): Rider {
  const JACKET = look?.coat ?? ORANGE, HELMET = look?.cap ?? ORANGE;
  const tint = new THREE.Color(look?.frame ?? ORANGE);
  const mesh = (b: Builder) => {
    const m = new THREE.Mesh(b.build(), mat);
    m.castShadow = true;
    return m;
  };
  const root = new THREE.Group();
  const pitch = new THREE.Group();
  const lean = new THREE.Group();
  root.add(pitch);
  pitch.add(lean);

  // placeholder wheels and body until the scan arrives
  const holder = new THREE.Group();
  lean.add(holder);
  const ph = new Builder(rng(901));
  for (const z of [-0.42, 0.42]) ph.add(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), BLACK, 0, 0.03, { p: [0, 0.2, z], r: [0, 0, Math.PI / 2] });
  ph.add(new THREE.BoxGeometry(0.16, 0.2, 0.7), look?.frame ?? ORANGE, 0, 0.03, { p: [0, 0.36, 0] });
  const placeholder = mesh(ph);
  holder.add(placeholder);

  const headlamp = new THREE.PointLight('#fff1c4', 0, 4.2, 1.3);
  headlamp.position.set(0, 0.7, 0.78);
  lean.add(headlamp);

  const spinners: { g: THREE.Group; r: number }[] = [];
  let alive = true;
  loadBike().then((src) => {
    if (!alive) return;
    const bike = src.clone(true);
    const m = toon({ vertexColors: false, sway: false, flat: false });
    bike.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh) return;
      const old = me.material as THREE.MeshStandardMaterial;
      m.map = old.map ?? null;
      me.material = m;
      me.castShadow = true;
    });
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.uTint = { value: tint };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{ float mx = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
  float sat = smoothstep(0.22, 0.45, mx - min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b));
  diffuseColor.rgb = mix(diffuseColor.rgb, uTint * (0.4 + mx * 0.9), sat); }`);
    };
    m.customProgramCacheKey = () => 'ktm-tint';
    bike.rotation.y = -Math.PI / 2 * FRONT_SIGN;
    bike.scale.setScalar(SCALE);
    bike.position.y = GROUND;
    // the scan has fused wheels: add dark tread knobs that turn with the road speed
    const knobMat = new THREE.MeshLambertMaterial({ color: '#17130f' });
    for (const [cx, r, w] of [[-0.365, 0.245, 0.055], [0.325, 0.195, 0.06]] as const) {
      const g = new THREE.Group();
      g.position.set(cx, r, 0);
      const n = 26;
      const geo = new THREE.BoxGeometry(r * 0.13, 0.015, w);
      for (let i = 0; i < n; i++) {
        const k = new THREE.Mesh(geo, knobMat);
        const a = (i / n) * Math.PI * 2;
        k.position.set(Math.sin(a) * (r - 0.004), Math.cos(a) * (r - 0.004), 0);
        k.rotation.z = -a;
        g.add(k);
      }
      bike.add(g);
      spinners.push({ g, r });
    }
    holder.add(bike);
    holder.remove(placeholder);
    placeholder.geometry.dispose();
  }).catch(() => { /* keep the placeholder */ });

  // rider
  const HIP = new THREE.Vector3(0, 0.47, -0.07);
  const PEG = new THREE.Vector3(0.14, 0.25, -0.02);
  const BAR = new THREE.Vector3(0.22, 0.66, 0.16);
  const torso = new THREE.Group();
  torso.position.copy(HIP);
  torso.rotation.x = 0.55;
  torso.scale.setScalar(0.82);
  lean.add(torso);
  const tb = new Builder(rng(902));
  tb.add(new THREE.CylinderGeometry(0.13, 0.145, 0.34, 10), JACKET, 0, 0.04, { p: [0, 0.17, 0] });
  tb.add(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), JACKET, 0, 0.04, { p: [0, 0.34, 0], s: [1.15, 0.7, 0.9] });
  tb.add(new THREE.BoxGeometry(0.24, 0.1, 0.2), BLACK, 0, 0.03, { p: [0, 0.08, 0] });
  tb.add(new THREE.BoxGeometry(0.2, 0.05, 0.215), WHITE, 0, 0.03, { p: [0, 0.26, 0] });
  tb.add(new THREE.BoxGeometry(0.19, 0.2, 0.09), BLACK, 0, 0.04, { p: [0, 0.22, -0.15] }); // back pack
  torso.add(mesh(tb));

  const head = new THREE.Group();
  head.position.set(0, 0.41, 0.02);
  head.rotation.x = -0.45;
  torso.add(head);
  const hb = new Builder(rng(903));
  hb.add(new THREE.SphereGeometry(0.125, 14, 10), WHITE, 0, 0.02, { s: [1, 1.02, 1.12] });
  hb.add(new THREE.SphereGeometry(0.127, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.32), HELMET, 0, 0.02, { s: [1, 1.02, 1.12] });
  hb.add(new THREE.BoxGeometry(0.02, 0.02, 0.26), BLACK, 0, 0.02, { p: [0, 0.125, 0] });
  hb.add(new THREE.BoxGeometry(0.19, 0.07, 0.07), VISOR, 0, 0.02, { p: [0, 0.015, 0.12], r: [0.1, 0, 0] });
  hb.add(new THREE.BoxGeometry(0.15, 0.04, 0.1), BLACK, 0, 0.02, { p: [0, -0.07, 0.1] }); // chin guard
  hb.add(new THREE.BoxGeometry(0.2, 0.012, 0.12), HELMET, 0, 0.02, { p: [0, 0.075, 0.125], r: [-0.2, 0, 0] }); // peak
  head.add(mesh(hb));

  const armGeo = (() => {
    const b = new Builder(rng(904));
    b.add(new THREE.CylinderGeometry(0.04, 0.034, 1, 7), JACKET, 0, 0.03, { p: [0, -0.5, 0] });
    return b.build();
  })();
  const gloveGeo = (() => {
    const b = new Builder(rng(905));
    b.add(new THREE.SphereGeometry(0.055, 7, 5), BLACK, 0, 0.02, { s: [1, 0.9, 1.2] });
    return b.build();
  })();
  const arms = [-1, 1].map((side) => {
    const a = new THREE.Mesh(armGeo, mat);
    const hand = new THREE.Mesh(gloveGeo, mat);
    a.castShadow = true;
    lean.add(a, hand);
    return { side, a, hand };
  });

  const thighGeo = (() => {
    const b = new Builder(rng(906));
    b.add(new THREE.CylinderGeometry(0.075, 0.062, THIGH, 7), GREY, 0, 0.03, { p: [0, -THIGH / 2, 0] });
    b.add(new THREE.SphereGeometry(0.066, 6, 4), BLACK, 0, 0.02, { p: [0, -THIGH, 0] }); // knee guard
    return b.build();
  })();
  const shinGeo = (() => {
    const b = new Builder(rng(907));
    b.add(new THREE.CylinderGeometry(0.06, 0.052, SHIN, 7), GREY, 0, 0.03, { p: [0, -SHIN / 2, 0] });
    b.add(new THREE.CylinderGeometry(0.058, 0.062, 0.1, 7), BLACK, 0, 0.03, { p: [0, -SHIN + 0.04, 0] });
    b.add(new THREE.BoxGeometry(0.085, 0.05, 0.17), BLACK, 0, 0.03, { p: [0, -SHIN, 0.05] });
    return b.build();
  })();
  const legs = [-1, 1].map((side) => {
    const thigh = new THREE.Mesh(thighGeo, mat);
    const shin = new THREE.Mesh(shinGeo, mat);
    thigh.castShadow = shin.castShadow = true;
    lean.add(thigh, shin);
    return { side, thigh, shin };
  });

  const hip = new THREE.Vector3(), foot = new THREE.Vector3(), knee = new THREE.Vector3(), dir = new THREE.Vector3();
  const shoulder = new THREE.Vector3(), grip = new THREE.Vector3();
  let leanAngle = 0, pitchAngle = 0, headYaw = 0, tuck = 0.55;

  const update: Rider['update'] = (time, dt, st) => {
    leanAngle = damp(leanAngle, st.steer * clamp(st.speed / 7, 0, 1) * 0.34, 6, dt);
    pitchAngle = damp(pitchAngle, -Math.atan(st.slope), 10, dt);
    lean.rotation.z = leanAngle;
    const m = st.mishap;
    if (m && m.kind > 0) {
      const env = Math.sin(Math.min(m.t, 1) * Math.PI);
      const hold = Math.min(1, env * 2.2);
      if (m.kind === 1) lean.rotation.z += Math.sin(m.t * 22) * 0.2 * env;
      else {
        lean.rotation.z += hold * (m.kind === 2 ? 1.2 : 1.5);
        lean.position.y = hold * (m.kind === 2 ? 0.1 : 0.2);
      }
    } else lean.position.y = 0;
    pitch.rotation.x = pitchAngle;
    for (const s of spinners) s.g.rotation.z += (st.speed * dt) / (s.r * SCALE);

    // engine idle shiver, calmer with the reduced-motion setting
    const buzz = st.reduced ? 0 : Math.sin(time * 58) * 0.0025 * (0.4 + clamp(st.speed / 8, 0, 1));
    holder.position.y = buzz;

    tuck = damp(tuck, 0.38 + clamp(st.speed / 14, 0, 1) * 0.3, 3, dt);
    torso.rotation.x = tuck;
    headYaw = damp(headYaw, -st.steer * 0.35, 6, dt);
    head.rotation.x = -tuck * 0.85;
    head.rotation.y = headYaw;
    torso.rotation.z = -st.steer * 0.04;

    legs.forEach((leg) => {
      hip.set(leg.side * 0.075, HIP.y, HIP.z);
      foot.set(leg.side * PEG.x, PEG.y, PEG.z);
      const dy = foot.y - hip.y, dz = foot.z - hip.z;
      const d = clamp(Math.hypot(dy, dz), 0.05, THIGH + SHIN - 0.001);
      const toFoot = Math.atan2(dz, -dy);
      const bend = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
      const a = toFoot + bend;
      knee.set(hip.x + leg.side * 0.03, hip.y - Math.cos(a) * THIGH, hip.z + Math.sin(a) * THIGH);
      leg.thigh.position.copy(hip);
      leg.thigh.quaternion.setFromUnitVectors(DOWN, dir.copy(knee).sub(hip).normalize());
      leg.shin.position.copy(knee);
      leg.shin.quaternion.setFromUnitVectors(DOWN, dir.copy(foot).sub(knee).normalize());
    });

    torso.updateMatrix();
    for (const arm of arms) {
      shoulder.set(arm.side * 0.14, 0.32, 0).applyMatrix4(torso.matrix);
      grip.set(arm.side * BAR.x, BAR.y, BAR.z);
      arm.a.position.copy(shoulder);
      dir.copy(grip).sub(shoulder);
      arm.a.scale.y = dir.length();
      arm.a.quaternion.setFromUnitVectors(DOWN, dir.normalize());
      arm.hand.position.copy(grip);
    }

    headlamp.intensity = 0.8 + st.night * 2.2;
  };

  return { root, update, dispose: () => { alive = false; } };
}
