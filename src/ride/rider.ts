/**
 * The Keeper on a bicycle. Wheels roll with distance, cranks turn, and each leg
 * is solved every frame so the boots stay on the pedals.
 * Local space: +z forward, +y up, ground contact at y = 0.
 */
import * as THREE from 'three';
import { Builder, rng, clamp, damp } from '../world/util';

const WHEEL = 0.17;
const THIGH = 0.17, SHIN = 0.175;
const CRANK = 0.062;
const BB = new THREE.Vector3(0, 0.165, -0.03);
const REAR_Z = -0.25, FRONT_Z = 0.27;
const HEAD = new THREE.Vector3(0, 0.33, 0.185);

let COAT = '#2f7f7a', CAP = '#d9694f', FRAME = '#d9694f';
const SKIN = '#f2c9a5', BOOT = '#5a3d2b', CREAM = '#efe4cf';
const TYRE = '#33302c', METAL = '#cfc8ba', LEATHER = '#6b4a33';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);

function tube(b: Builder, a: THREE.Vector3, c: THREE.Vector3, r: number, color: string) {
  const d = c.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  g.translate((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2);
  b.add(g, color, 0, 0.03);
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Rider {
  root: THREE.Group;
  dispose?(): void;
  /** dist = distance rolled this frame; pedalling = whether the legs drive the cranks. */
  update(t: number, dt: number, s: { speed: number; steer: number; slope: number; pedalling: boolean; reduced: boolean; night: number; mishap?: { kind: number; t: number } }): void;
}

export function buildRider(mat: THREE.Material, look?: { coat: string; cap: string; frame: string }): Rider {
  COAT = look?.coat ?? '#2f7f7a'; CAP = look?.cap ?? '#d9694f'; FRAME = look?.frame ?? '#d9694f';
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

  const wheelGeo = (() => {
    const b = new Builder(rng(801));
    b.add(new THREE.TorusGeometry(WHEEL - 0.016, 0.017, 6, 24), TYRE, 0, 0.03, { r: [0, Math.PI / 2, 0] });
    b.add(new THREE.TorusGeometry(WHEEL - 0.036, 0.007, 4, 24), METAL, 0, 0.02, { r: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.004, (WHEEL - 0.035) * 2, 0.004), METAL, 0, 0, { r: [(i / 6) * Math.PI, 0, 0] });
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8), '#8c8578', 0, 0, { r: [0, 0, Math.PI / 2] });
    return b.build();
  })();
  const rear = new THREE.Mesh(wheelGeo, mat);
  const front = new THREE.Mesh(wheelGeo, mat);
  rear.castShadow = front.castShadow = true;
  rear.position.set(0, WHEEL, REAR_Z);
  lean.add(rear);

  // frame
  const f = new Builder(rng(802));
  const axle = v(0, WHEEL, REAR_Z), seat = v(0, 0.34, -0.1), headTop = HEAD.clone(), headLow = v(0, 0.27, 0.205);
  for (const x of [-0.028, 0.028]) {
    tube(f, v(x, WHEEL, REAR_Z), v(x * 0.5, BB.y, BB.z), 0.008, FRAME);
    tube(f, v(x, WHEEL, REAR_Z), v(x * 0.4, seat.y - 0.01, seat.z), 0.008, FRAME);
  }
  tube(f, BB, seat, 0.014, FRAME);
  tube(f, seat, headTop, 0.012, FRAME);
  tube(f, BB, headLow, 0.015, FRAME);
  tube(f, headLow, headTop, 0.018, FRAME);
  tube(f, seat, v(0, 0.385, -0.115), 0.009, METAL);
  f.add(new THREE.BoxGeometry(0.075, 0.028, 0.14), LEATHER, 0, 0.04, { p: [0, 0.395, -0.11] });
  // rear rack with a rolled blanket
  tube(f, axle, v(0, 0.36, -0.28), 0.006, METAL);
  f.add(new THREE.BoxGeometry(0.1, 0.012, 0.15), METAL, 0, 0.02, { p: [0, 0.36, -0.28] });
  f.add(new THREE.CylinderGeometry(0.045, 0.045, 0.17, 9), (x) => (Math.abs(x) > 0.045 && Math.abs(x) < 0.065 ? CREAM : '#e0b04a'), 0, 0.05, { p: [0, 0.41, -0.28], r: [0, 0, Math.PI / 2] });
  // mudguard
  f.add(new THREE.TorusGeometry(WHEEL + 0.012, 0.01, 4, 14, Math.PI * 0.75), FRAME, 0, 0.03, { p: [0, WHEEL, REAR_Z], r: [0, -Math.PI / 2, 0] });
  lean.add(mesh(f));

  // steering assembly: fork, front wheel, bars, basket, lamp
  const steer = new THREE.Group();
  steer.position.copy(HEAD);
  lean.add(steer);
  const local = (x: number, y: number, z: number) => v(x - HEAD.x, y - HEAD.y, z - HEAD.z);
  const s = new Builder(rng(803));
  for (const x of [-0.03, 0.03]) tube(s, local(x * 0.6, 0.3, 0.2), local(x, WHEEL, FRONT_Z), 0.008, FRAME);
  tube(s, local(0, 0.3, 0.2), local(0, 0.43, 0.155), 0.01, METAL);
  tube(s, local(-0.11, 0.43, 0.14), local(0.11, 0.43, 0.14), 0.009, METAL);
  for (const x of [-0.11, 0.11]) tube(s, local(x, 0.43, 0.145), local(x, 0.43, 0.09), 0.013, LEATHER);
  s.add(new THREE.CylinderGeometry(0.062, 0.05, 0.075, 9, 1, true), (_x, y) => (Math.floor(y * 90 + 90) & 1 ? '#c9a46a' : '#b8915a'), 0, 0.06, { p: [0, 0.385 - HEAD.y, 0.235 - HEAD.z] });
  for (let i = 0; i < 5; i++) s.add(new THREE.IcosahedronGeometry(0.026, 0), ['#f6d35b', '#f4a6b8', '#ffffff', '#f3906a', '#7fae52'][i], 0, 0.05, { p: [Math.sin(i * 1.26) * 0.03, 0.43 - HEAD.y + (i % 2) * 0.012, 0.235 - HEAD.z + Math.cos(i * 1.26) * 0.03] });
  s.add(new THREE.TorusGeometry(WHEEL + 0.012, 0.01, 4, 10, Math.PI * 0.45), FRAME, 0, 0.03, { p: [0, WHEEL - HEAD.y, FRONT_Z - HEAD.z], r: [0, -Math.PI / 2, 0] });
  steer.add(mesh(s));
  front.position.copy(local(0, WHEEL, FRONT_Z));
  steer.add(front);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: '#d8d2bd' }));
  bulb.position.copy(local(0, 0.33, 0.24));
  steer.add(bulb);
  const lamp = new THREE.PointLight('#ffd98a', 0, 3.2, 1.4);
  lamp.position.copy(local(0, 0.36, 0.42));
  steer.add(lamp);

  // cranks and pedals
  const crank = new THREE.Group();
  crank.position.copy(BB);
  lean.add(crank);
  const cr = new Builder(rng(804));
  cr.add(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 14), '#8c8578', 0, 0.03, { p: [0.035, 0, 0], r: [0, 0, Math.PI / 2] });
  tube(cr, v(0.045, 0, 0), v(0.045, -CRANK, 0), 0.008, METAL);
  tube(cr, v(-0.045, 0, 0), v(-0.045, CRANK, 0), 0.008, METAL);
  crank.add(mesh(cr));
  const pedalGeo = (() => {
    const b = new Builder(rng(805));
    b.add(new THREE.BoxGeometry(0.05, 0.014, 0.04), TYRE, 0, 0.03);
    return b.build();
  })();
  const pedals = [-1, 1].map(() => {
    const m = new THREE.Mesh(pedalGeo, mat);
    lean.add(m);
    return m;
  });

  // legs
  const limb = (len: number, r0: number, r1: number, color: string, boot: boolean) => {
    const b = new Builder(rng(806));
    b.add(new THREE.CylinderGeometry(r0, r1, len, 7), color, 0, 0.03, { p: [0, -len / 2, 0] });
    b.add(new THREE.SphereGeometry(r0, 7, 5), color, 0, 0.03);
    if (boot) b.add(new THREE.BoxGeometry(0.055, 0.045, 0.085), BOOT, 0, 0.03, { p: [0, -len, 0.016] });
    return b.build();
  };
  const thighGeo = limb(THIGH, 0.036, 0.03, '#4a5a6e', false);
  const shinGeo = limb(SHIN, 0.03, 0.025, '#4a5a6e', true);
  const legs = [-1, 1].map((side) => {
    const thigh = new THREE.Mesh(thighGeo, mat);
    const shin = new THREE.Mesh(shinGeo, mat);
    thigh.castShadow = shin.castShadow = true;
    lean.add(thigh, shin);
    return { side, thigh, shin };
  });

  // body, leaning toward the bars
  const torso = new THREE.Group();
  torso.position.set(0, 0.42, -0.1);
  lean.add(torso);
  const upper = new THREE.Group();
  upper.rotation.x = 0.42;
  torso.add(upper);
  const t = new Builder(rng(807));
  t.add(new THREE.CylinderGeometry(0.088, 0.108, 0.2, 11), COAT, 0, 0.03, { p: [0, 0.1, 0] });
  t.add(new THREE.SphereGeometry(0.088, 11, 6, 0, Math.PI * 2, 0, Math.PI / 2), COAT, 0, 0.03, { p: [0, 0.2, 0] });
  t.add(new THREE.SphereGeometry(0.105, 11, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), COAT, 0, 0.03, { p: [0, 0, 0], s: [1, 0.55, 1] });
  // satchel and its strap
  t.add(new THREE.BoxGeometry(0.13, 0.12, 0.065), '#b8794a', 0, 0.05, { p: [0.015, 0.09, -0.115] });
  t.add(new THREE.BoxGeometry(0.135, 0.045, 0.072), '#9a6038', 0, 0.05, { p: [0.015, 0.135, -0.115] });
  t.add(new THREE.SphereGeometry(0.012, 5, 3), '#e7c35a', 0, 0, { p: [0.015, 0.115, -0.153] });
  upper.add(mesh(t));

  const head = new THREE.Group();
  head.position.set(0, 0.315, 0.005);
  head.rotation.x = -0.34;
  upper.add(head);
  const h = new Builder(rng(808));
  h.add(new THREE.SphereGeometry(0.093, 12, 9), SKIN, 0, 0.02);
  for (const x of [-0.035, 0.035]) h.add(new THREE.SphereGeometry(0.014, 5, 3), '#2b2622', 0, 0, { p: [x, 0.012, 0.083] });
  for (const x of [-0.058, 0.058]) h.add(new THREE.SphereGeometry(0.018, 5, 3), '#ec9f86', 0, 0, { p: [x, -0.018, 0.068] });
  h.add(new THREE.SphereGeometry(0.094, 10, 6, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.35), '#7a4f34', 0, 0.05, { p: [0, 0, -0.012] });
  h.add(new THREE.SphereGeometry(0.099, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.2), CAP, 0, 0.03, { p: [0, 0.018, -0.004] });
  h.add(new THREE.TorusGeometry(0.091, 0.016, 5, 14), CREAM, 0, 0, { p: [0, 0.034, -0.004], r: [Math.PI / 2, 0, 0] });
  h.add(new THREE.SphereGeometry(0.03, 6, 4), CREAM, 0, 0.02, { p: [0, 0.122, -0.01] });
  h.add(new THREE.TorusGeometry(0.066, 0.026, 6, 14), '#c8463c', 0, 0.03, { p: [0, -0.082, 0], r: [Math.PI / 2, 0, 0] });
  head.add(mesh(h));

  // scarf tail streams behind with speed
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = upper;
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Group();
    seg.position.set(i ? 0 : 0.035, i ? 0 : 0.235, i ? -0.065 : -0.07);
    const b = new Builder(rng(810 + i));
    b.add(new THREE.BoxGeometry(0.05 - i * 0.006, 0.012, 0.07), i % 2 ? CREAM : '#c8463c', 0, 0.03, { p: [0, 0, -0.033] });
    seg.add(mesh(b));
    parent.add(seg);
    parent = seg;
    tail.push(seg);
  }

  // arms reach from the shoulders to the grips
  const armGeo = (() => {
    const b = new Builder(rng(815));
    b.add(new THREE.CylinderGeometry(0.03, 0.026, 1, 7), COAT, 0, 0.03, { p: [0, -0.5, 0] });
    return b.build();
  })();
  const handGeo = (() => {
    const b = new Builder(rng(816));
    b.add(new THREE.SphereGeometry(0.03, 7, 5), SKIN, 0, 0.02);
    return b.build();
  })();
  const arms = [-1, 1].map((side) => {
    const a = new THREE.Mesh(armGeo, mat);
    const hand = new THREE.Mesh(handGeo, mat);
    a.castShadow = true;
    lean.add(a, hand);
    return { side, a, hand };
  });

  const hip = new THREE.Vector3(), foot = new THREE.Vector3(), knee = new THREE.Vector3(), dir = new THREE.Vector3();
  const shoulder = new THREE.Vector3(), grip = new THREE.Vector3();
  let phase = 0.6, steerAngle = 0, leanAngle = 0, pitchAngle = 0;

  const update: Rider['update'] = (time, dt, st) => {
    const roll = (st.speed * dt) / WHEEL;
    rear.rotation.x += roll;
    front.rotation.x += roll;
    if (st.pedalling && st.speed > 0.05) phase += Math.min(st.speed * 2.1, 9.5) * dt;
    crank.rotation.x = phase;

    steerAngle = damp(steerAngle, -st.steer * 0.5 / (1 + Math.abs(st.speed) * 0.25), 12, dt);
    leanAngle = damp(leanAngle, st.steer * clamp(st.speed / 6, 0, 1) * 0.3, 6, dt);
    pitchAngle = damp(pitchAngle, -Math.atan(st.slope), 10, dt);
    steer.rotation.y = steerAngle;
    lean.rotation.z = leanAngle;
    // mishap: kind 1 stagger, 2 topple, 3 thrown off. t runs 0..1 and the pose returns to upright at 1
    const m = st.mishap;
    if (m && m.kind > 0) {
      const env = Math.sin(Math.min(m.t, 1) * Math.PI);
      const hold = Math.min(1, env * 2.2);
      if (m.kind === 1) {
        lean.rotation.z += Math.sin(m.t * 22) * 0.22 * env;
        steer.rotation.y += Math.sin(m.t * 17) * 0.35 * env;
      } else {
        lean.rotation.z += hold * (m.kind === 2 ? 1.2 : 1.5);
        lean.position.y = hold * (m.kind === 2 ? 0.1 : 0.2);
      }
    } else lean.position.y = 0;
    pitch.rotation.x = pitchAngle;

    const bob = st.pedalling && !st.reduced ? Math.sin(phase * 2) * 0.006 * clamp(st.speed / 3, 0, 1) : 0;
    torso.position.y = 0.42 + bob;
    torso.rotation.z = st.pedalling && !st.reduced ? Math.sin(phase) * 0.025 : 0;
    // the faster, the lower the tuck
    upper.rotation.x = damp(upper.rotation.x, 0.36 + clamp(st.speed / 8, 0, 1) * 0.2, 3, dt);
    head.rotation.x = -upper.rotation.x * 0.8;
    head.rotation.y = damp(head.rotation.y, -st.steer * 0.35, 6, dt);

    const wind = clamp(st.speed / 5, 0, 1);
    tail.forEach((seg, i) => {
      seg.rotation.x = (i ? 0 : -1.3 * (1 - wind) + 0.15) + (i ? -0.15 * (1 - wind) : 0)
        + (st.reduced ? 0 : Math.sin(time * 13 - i * 1.4) * 0.28 * wind);
    });

    legs.forEach((leg, k) => {
      const side = leg.side;
      // matches the crank arms: right arm starts at the bottom, left at the top
      const a = phase + (side > 0 ? 0 : Math.PI);
      const py = BB.y - Math.cos(a) * CRANK, pz = BB.z - Math.sin(a) * CRANK;
      pedals[k].position.set(side * 0.065, py, pz);
      hip.set(side * 0.055, torso.position.y - 0.005, -0.1);
      foot.set(side * 0.065, py + 0.028, pz);
      const dy = foot.y - hip.y, dz = foot.z - hip.z;
      const d = clamp(Math.hypot(dy, dz), 0.05, THIGH + SHIN - 0.001);
      const toFoot = Math.atan2(dz, -dy);
      const bend = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
      const thighA = toFoot + bend;
      knee.set((hip.x + foot.x) / 2, hip.y - Math.cos(thighA) * THIGH, hip.z + Math.sin(thighA) * THIGH);
      leg.thigh.position.copy(hip);
      leg.thigh.quaternion.setFromUnitVectors(DOWN, dir.copy(knee).sub(hip).normalize());
      leg.shin.position.copy(knee);
      leg.shin.quaternion.setFromUnitVectors(DOWN, dir.copy(foot).sub(knee).normalize());
    });

    torso.updateMatrix();
    upper.updateMatrix();
    steer.updateMatrix();
    for (const arm of arms) {
      shoulder.set(arm.side * 0.088, 0.185, 0).applyMatrix4(upper.matrix).applyMatrix4(torso.matrix);
      grip.set(arm.side * 0.108, 0.44 - HEAD.y, 0.11 - HEAD.z).applyMatrix4(steer.matrix);
      arm.a.position.copy(shoulder);
      dir.copy(grip).sub(shoulder);
      arm.a.scale.y = dir.length();
      arm.a.quaternion.setFromUnitVectors(DOWN, dir.normalize());
      arm.hand.position.copy(grip);
    }

    lamp.intensity = st.night * 1.8;
    (bulb.material as THREE.MeshBasicMaterial).color.set(st.night > 0.5 ? '#ffe7a8' : '#d8d2bd');
  };

  return { root, update };
}
