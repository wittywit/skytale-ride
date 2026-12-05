import * as THREE from 'three';
import type { Env } from './env';
import type { Landmark } from './landmarks';
import { SLOTS, heightAt } from './terrain';
import { Builder, rng, clamp, smooth } from './util';
import { reactionFor, type Reactions } from './reactions';

/**
 * The Keeper: a small round figure in a teal coat who tends the island.
 * Props spring in with the weather: umbrella in rain, scarf in the cold,
 * straw hat and fan in the heat.
 */

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

class Pop {
  v = 0; x = 0;
  step(target: number, dt: number) {
    const h = Math.min(dt, 1 / 30);
    this.v += ((target - this.x) * 90 - this.v * 11) * h;
    this.x += this.v * h;
    return Math.max(0, this.x);
  }
}

export function buildKeeper(mat: THREE.Material): Landmark {
  const s = SLOTS.keeper;
  const root = new THREE.Group();
  root.name = 'keeper';
  root.position.set(s.x, heightAt(s.x, s.z), s.z);
  root.rotation.y = s.rot;
  const bouncer = new THREE.Group();
  const visual = new THREE.Group();
  root.add(bouncer);
  bouncer.add(visual);
  const g = new THREE.Group();
  visual.add(g);

  const coat = '#2f7f7a', coatHi = '#3a948e', skin = '#f2c9a5', boots = '#5a3d2b';
  const body = new THREE.Group();
  g.add(body);
  const b = new Builder(rng(601));
  b.add(new THREE.CylinderGeometry(0.035, 0.04, 0.12, 6), boots, 0, 0.04, { p: [-0.055, 0.06, 0] });
  b.add(new THREE.CylinderGeometry(0.035, 0.04, 0.12, 6), boots, 0, 0.04, { p: [0.055, 0.06, 0] });
  b.add(new THREE.CylinderGeometry(0.1, 0.14, 0.26, 10), (_x, y, z) => (z > 0.09 && y < 0.3 ? coatHi : coat), 0, 0.03, { p: [0, 0.24, 0] });
  b.add(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), coat, 0, 0.03, { p: [0, 0.37, 0] });
  for (let i = 0; i < 3; i++) b.add(new THREE.SphereGeometry(0.012, 5, 3), '#e7c35a', 0, 0, { p: [0, 0.18 + i * 0.065, 0.118 + i * -0.008] });
  b.add(new THREE.SphereGeometry(0.095, 12, 9), skin, 0, 0.02, { p: [0, 0.5, 0] });
  b.add(new THREE.SphereGeometry(0.014, 5, 3), '#2b2622', 0, 0, { p: [-0.035, 0.515, 0.085] });
  b.add(new THREE.SphereGeometry(0.014, 5, 3), '#2b2622', 0, 0, { p: [0.035, 0.515, 0.085] });
  b.add(new THREE.SphereGeometry(0.018, 5, 3), '#ec9f86', 0, 0, { p: [-0.06, 0.485, 0.07] });
  b.add(new THREE.SphereGeometry(0.018, 5, 3), '#ec9f86', 0, 0, { p: [0.06, 0.485, 0.07] });
  // knit cap with bobble
  b.add(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.2), '#d9694f', 0, 0.03, { p: [0, 0.52, -0.005] });
  b.add(new THREE.TorusGeometry(0.093, 0.016, 5, 14), '#efe4cf', 0, 0, { p: [0, 0.535, -0.005], r: [Math.PI / 2, 0, 0] });
  b.add(new THREE.SphereGeometry(0.03, 6, 4), '#efe4cf', 0, 0.02, { p: [0, 0.625, -0.01] });
  const torso = new THREE.Mesh(b.build(), mat);
  body.add(torso);

  const armGeo = (() => {
    const ab = new Builder(rng(602));
    ab.add(new THREE.CylinderGeometry(0.026, 0.03, 0.17, 6), coat, 0, 0.03, { p: [0, -0.085, 0] });
    ab.add(new THREE.SphereGeometry(0.03, 6, 4), skin, 0, 0, { p: [0, -0.18, 0] });
    return ab.build();
  })();
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.12, 0.37, 0);
  armR.position.set(0.12, 0.37, 0);
  armL.add(new THREE.Mesh(armGeo, mat));
  armR.add(new THREE.Mesh(armGeo, mat));
  body.add(armL, armR);

  // umbrella, held in the right hand
  const umbrella = new THREE.Group();
  const ub = new Builder(rng(603));
  ub.add(new THREE.CylinderGeometry(0.008, 0.008, 0.46, 5), '#4a3426', 0, 0, { p: [0, 0.23, 0] });
  ub.add(new THREE.TorusGeometry(0.025, 0.007, 4, 8, Math.PI), '#4a3426', 0, 0, { p: [0.025, 0, 0], r: [0, 0, Math.PI] });
  const canopy = new THREE.ConeGeometry(0.3, 0.13, 8, 1, true);
  ub.add(canopy, (x, _y, z) => ((Math.floor(((Math.atan2(x, z) / (Math.PI * 2)) * 8 + 8.5)) & 1) ? '#e0705a' : '#f4ead8'), 0, 0.03, { p: [0, 0.48, 0] });
  ub.add(new THREE.SphereGeometry(0.015, 5, 3), '#e7c35a', 0, 0, { p: [0, 0.555, 0] });
  const umbMesh = new THREE.Mesh(ub.build(), mat);
  umbrella.add(umbMesh);
  umbrella.position.set(0, -0.19, 0);
  armR.add(umbrella);

  // scarf
  const scarf = new THREE.Group();
  const sb = new Builder(rng(604));
  sb.add(new THREE.TorusGeometry(0.085, 0.03, 5, 12), (x) => (Math.floor(x * 30 + 10) & 1 ? '#c8463c' : '#efe4cf'), 0, 0.03, { r: [Math.PI / 2, 0, 0] });
  sb.add(box(0.05, 0.14, 0.02), '#c8463c', 0.3, 0.03, { p: [0.05, -0.07, 0.09], r: [0.1, 0, 0.15] });
  scarf.add(new THREE.Mesh(sb.build(), mat));
  scarf.position.set(0, 0.41, 0);
  body.add(scarf);

  // straw hat and fan
  const hat = new THREE.Group();
  const hb = new Builder(rng(605));
  hb.add(new THREE.CylinderGeometry(0.19, 0.2, 0.015, 14), (x, _y, z) => (Math.floor(Math.hypot(x, z) * 40) & 1 ? '#e6c66f' : '#d8b65d'), 0, 0.03);
  hb.add(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 10), '#e6c66f', 0, 0.03, { p: [0, 0.045, 0] });
  hb.add(new THREE.CylinderGeometry(0.097, 0.097, 0.022, 10), '#c8463c', 0, 0, { p: [0, 0.02, 0] });
  hat.add(new THREE.Mesh(hb.build(), mat));
  hat.position.set(0, 0.575, 0);
  body.add(hat);

  const fan = new THREE.Group();
  const fb = new Builder(rng(606));
  fb.add(new THREE.CylinderGeometry(0.11, 0.11, 0.01, 10, 1, false, -0.9, 1.8), (x, _y, z) => (Math.floor(Math.atan2(x, z) * 6 + 20) & 1 ? '#f1c453' : '#f6dc8f'), 0, 0.02, { r: [Math.PI / 2, 0, 0] });
  fb.add(box(0.012, 0.08, 0.012), '#8a5a3b', 0, 0, { p: [0, -0.03, 0] });
  fan.add(new THREE.Mesh(fb.build(), mat));
  fan.position.set(0, -0.2, 0.03);
  armL.add(fan);

  const hit = new THREE.Vector3(s.x, root.position.y + 0.3, s.z);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  const pU = new Pop(), pS = new Pop(), pH = new Pop();
  let bx = 0, bv = 0;
  let wave = 0;
  const SPAN: Record<Reactions['keeper'], number> = { wave: 1.6, yawn: 2.2, twirl: 1.5, stamp: 1.6, fan: 2 };
  let act: Reactions['keeper'] = 'wave', actT = 0, fanPhase = 0;
  const at = new THREE.Vector3();
  return {
    id: 'keeper', root, bouncer, visual, proc: g,
    hitCenter: hit, hitRadius: 0.45,
    poke(env, fx) {
      bv += 9;
      act = reactionFor('keeper', env);
      actT = SPAN[act];
      if (act === 'wave') wave = SPAN.wave;
      if (act === 'twirl') fx.burst('drop', at.set(hit.x, root.position.y + 1.05, hit.z), 14, env, 0.25);
      if (act === 'stamp' && env.snowCover > 0.2) fx.burst('snow', at.set(hit.x, root.position.y + 0.08, hit.z), 10, env, 0.2);
    },
    update(t, dt, env: Env) {
      const h = Math.min(dt, 1 / 30);
      bv += (-150 * bx - 9 * bv) * h;
      bx += bv * h;
      bouncer.scale.set(1 - 0.08 * bx, 1 + 0.18 * bx, 1 - 0.08 * bx);
      bouncer.position.y = Math.max(0, bx) * 0.12;

      const wantU = env.rain > 0.15 || env.storm > 0.3 ? 1 : 0;
      const wantS = env.cold > 0.5 ? 1 : 0;
      const wantH = env.hot > 0.5 && wantU === 0 ? 1 : 0;
      const u = pU.step(wantU, dt), sc = pS.step(wantS, dt), hh = pH.step(wantH, dt);
      umbrella.scale.setScalar(Math.max(u, 0.0001));
      umbrella.visible = u > 0.01;
      scarf.scale.setScalar(Math.max(sc, 0.0001));
      scarf.visible = sc > 0.01;
      hat.scale.setScalar(Math.max(hh, 0.0001));
      hat.visible = hh > 0.01;
      fan.scale.setScalar(Math.max(hh, 0.0001));
      fan.visible = hh > 0.01;

      const m = env.reduced ? 0.3 : 1;
      actT = Math.max(0, actT - dt);
      // p runs 0..1 through the gesture; k eases in and out of the pose
      const p = actT > 0 ? 1 - actT / SPAN[act] : 0;
      const k = actT > 0 ? smooth(0, 0.18, p) * (1 - smooth(0.75, 1, p)) : 0;
      const yawn = act === 'yawn' ? k : 0, stamp = act === 'stamp' ? k : 0, fast = act === 'fan' ? k : 0;
      const step = Math.sin(t * 13) * stamp * m;
      bouncer.position.y += Math.abs(step) * 0.06;
      const breathe = Math.sin(t * 2.0 * m) * 0.012;
      torso.scale.y = 1 + breathe + yawn * 0.07;
      // shiver in the cold, sway idly otherwise
      const shiver = env.cold * (env.reduced ? 0 : Math.sin(t * 40) * 0.012);
      body.rotation.z = Math.sin(t * 0.9 * m) * 0.04 + shiver;
      // lean into strong wind
      const lean = clamp(env.windStr, 0, 1) * 0.12;
      const lx = env.windX, lz = env.windZ;
      const c = Math.cos(-root.rotation.y), sn = Math.sin(-root.rotation.y);
      const localX = lx * c - lz * sn, localZ = lx * sn + lz * c;
      body.rotation.x = -localZ * lean * (1 - u * 0.5);
      body.rotation.z += localX * lean * 0.6 + step * 0.12;
      body.rotation.x -= yawn * 0.18;

      wave = Math.max(0, wave - dt);
      const waveA = wave > 0 ? Math.sin(wave * 9) * 0.5 + 2.4 : 0;
      // right arm raises the umbrella, left arm fans
      armR.rotation.z = THREE.MathUtils.lerp(0.12, 2.75, u) + (u < 0.5 ? waveA * 0.85 : 0);
      armR.rotation.x = -0.15 * u;
      // twirl: two full turns about the handle
      umbMesh.rotation.y = act === 'twirl' && actT > 0 ? smooth(0, 1, p) * Math.PI * 4 * m : 0;
      umbrella.rotation.z = -2.75 * u + Math.sin(t * 1.3 * m) * 0.05 * u - 0.15 * u;
      fanPhase += dt * 11 * m * (1 + fast * 1.4);
      const fanning = hh * Math.sin(fanPhase) * (0.35 + fast * 0.2);
      armL.rotation.z = THREE.MathUtils.lerp(-0.12, -1.6, hh) + fanning;
      armL.rotation.x = -0.9 * hh;
      fan.rotation.set(0, 0, 0.2);
      // a stretch lifts both arms; stamping rubs the hands together in front
      armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, -2.6, yawn);
      if (u < 0.5) {
        armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, 2.6, yawn);
        const rub = Math.sin(t * 17) * 0.12 * m;
        armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, -1.15 + rub, stamp);
        armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, -0.35, stamp);
        armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, -1.15 - rub, stamp);
        armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, 0.35, stamp);
      }
    },
    dispose() {
      root.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) me.geometry.dispose(); });
    },
  };
}
