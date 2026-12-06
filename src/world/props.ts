/**
 * New scenery made for the ride: start arch, signposts, fences, lamp posts, hay,
 * a camp, jetties, sheep, ducks, butterflies, birds, a balloon and far mountains.
 */
import * as THREE from 'three';
import { addCircle } from './colliders';
import type { Env } from './env';
import { LAKES, ROAD_HALF, ROAD_N, SLOTS, beside, heightAt, isBlocked, road, roadDir } from './terrain';
import { waterMaterial } from './water';
import { toon } from './toon';
import { Builder, clamp, lumpy, noise2, prism, rng, type V3 } from './util';

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const WOOD = '#8a6447', WOOD_L = '#9b7353', CREAM = '#efe4cf', CORAL = '#d9694f', TEAL = '#2f7f7a';

function solidMesh(b: Builder, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(b.build(), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function place(o: THREE.Object3D, x: number, z: number, rot: number, group: THREE.Group, sink = 0) {
  o.position.set(x, heightAt(x, z) - sink, z);
  o.rotation.y = rot;
  group.add(o);
}

function arch(mat: THREE.Material, group: THREE.Group) {
  const i = Math.round(0.006 * ROAD_N);
  const p = road[i], t = roadDir(i);
  const b = new Builder(rng(701));
  const half = ROAD_HALF + 0.35;
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k++) b.add(lumpy(box(0.34, 0.27, 0.34), 0.02), k % 2 ? '#b4aa9c' : '#a49a8c', 0, 0.07, { p: [side * half, 0.13 + k * 0.26, 0] });
    addCircle(p.x + t.z * half * side, p.z - t.x * half * side, 0.22);
  }
  b.add(box(half * 2 + 0.6, 0.16, 0.2), WOOD, 0, 0.05, { p: [0, 1.68, 0] });
  for (let k = 0; k < 11; k++) {
    const x = -half + 0.2 + (k * (half * 2 - 0.4)) / 10;
    b.add(new THREE.ConeGeometry(0.09, 0.2, 3), [CORAL, CREAM, TEAL][k % 3], 0.05, 0.03, { p: [x, 1.47 - Math.sin((k / 10) * Math.PI) * 0.07, 0], r: [Math.PI, 0, 0], s: [1, 1, 0.2] });
  }
  const m = solidMesh(b, mat);
  m.position.set(p.x, p.y, p.z);
  m.rotation.y = Math.atan2(t.x, t.z);
  group.add(m);
}

function signposts(mat: THREE.Material, group: THREE.Group) {
  const b = new Builder(rng(702));
  b.add(cyl(0.035, 0.045, 0.85, 6), WOOD, 0, 0.05, { p: [0, 0.42, 0] });
  b.add(box(0.5, 0.17, 0.05), CREAM, 0, 0.03, { p: [0.1, 0.72, 0] });
  b.add(prism(0.17, 0.12, 0.05), CREAM, 0, 0.03, { p: [0.35, 0.72, 0], r: [0, 0, -Math.PI / 2] });
  b.add(box(0.3, 0.025, 0.06), CORAL, 0, 0, { p: [0.08, 0.74, 0] });
  b.add(box(0.22, 0.02, 0.06), TEAL, 0, 0, { p: [0.05, 0.69, 0] });
  const geo = b.build();
  // one sign a little before each place
  for (const f of [0.012, 0.183, 0.353, 0.533, 0.743]) {
    const s = beside(f, 1, ROAD_HALF + 0.45);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    place(m, s.x, s.z, s.rot, group);
    addCircle(s.x, s.z, 0.08);
  }
}

function fences(mat: THREE.Material, group: THREE.Group) {
  const b = new Builder(rng(703));
  for (const x of [-0.45, 0.45]) b.add(box(0.08, 0.42, 0.08), WOOD, 0, 0.08, { p: [x, 0.2, 0] });
  for (const y of [0.18, 0.33]) b.add(box(0.98, 0.05, 0.03), WOOD_L, 0, 0.08, { p: [0, y, 0] });
  const geo = b.build();
  const spans: [number, number, number][] = [[0.06, 0.1, -1], [0.14, 0.17, 1], [0.5, 0.535, -1], [0.56, 0.62, -1], [0.66, 0.7, 1], [0.86, 0.93, -1], [0.93, 0.985, 1]];
  const list: THREE.Matrix4[] = [];
  const o = new THREE.Object3D();
  for (const [from, to, side] of spans) {
    for (let i = Math.round(from * ROAD_N); i < to * ROAD_N; i += 2) {
      const p = road[i], t = roadDir(i), off = ROAD_HALF + 0.75;
      const x = p.x + t.z * off * side, z = p.z - t.x * off * side;
      o.position.set(x, heightAt(x, z), z);
      o.rotation.set(0, Math.atan2(-t.z, t.x), 0);
      o.updateMatrix();
      list.push(o.matrix.clone());
      addCircle(x, z, 0.3);
    }
  }
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

function lamps(mat: THREE.Material, group: THREE.Group): THREE.MeshBasicMaterial {
  const b = new Builder(rng(704));
  b.add(cyl(0.025, 0.045, 1.0, 6), '#3f4a46', 0, 0.04, { p: [0, 0.5, 0] });
  b.add(box(0.2, 0.025, 0.2), '#3f4a46', 0, 0, { p: [0, 1.0, 0] });
  b.add(new THREE.ConeGeometry(0.15, 0.11, 4), '#3f4a46', 0, 0, { p: [0, 1.22, 0], r: [0, Math.PI / 4, 0] });
  const post = b.build();
  const glass = box(0.13, 0.15, 0.13);
  glass.translate(0, 1.09, 0);
  const glow = new THREE.MeshBasicMaterial({ color: '#d8d2bd' });
  const spots: [number, number][] = [[0.0, -1], [0.045, -1], [0.19, 1], [0.215, 1], [0.38, -1], [0.54, 1], [0.76, -1], [0.78, -1], [0.97, -1]];
  for (const [f, side] of spots) {
    const s = beside(f, side, ROAD_HALF + 0.35);
    const m = new THREE.Mesh(post, mat);
    m.castShadow = true;
    m.add(new THREE.Mesh(glass, glow));
    place(m, s.x, s.z, s.rot, group);
    addCircle(s.x, s.z, 0.07);
  }
  return glow;
}

function hay(mat: THREE.Material, group: THREE.Group) {
  const b = new Builder(rng(705));
  b.add(cyl(0.34, 0.34, 0.46, 12), (x) => (Math.floor(x * 22 + 40) & 1 ? '#dcb85a' : '#cfa84a'), 0, 0.08, { p: [0, 0.32, 0], r: [0, 0, Math.PI / 2] });
  for (const x of [-0.235, 0.235]) b.add(cyl(0.2, 0.2, 0.01, 10), '#e8cb7a', 0, 0.04, { p: [x, 0.32, 0], r: [0, 0, Math.PI / 2] });
  const geo = b.build();
  const r = rng(706);
  const w = SLOTS.windmill;
  let n = 0;
  for (let tries = 0; n < 16 && tries < 200; tries++) {
    const x = w.x + (r() - 0.5) * 22, z = w.z + (r() - 0.5) * 22;
    if (isBlocked(x, z, 0.8)) continue;
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    place(m, x, z, r() * 6.28, group, 0.03);
    addCircle(x, z, 0.34);
    n++;
  }
}

function camp(mat: THREE.Material, group: THREE.Group): { flames: THREE.Group; light: THREE.PointLight } {
  const s = beside(0.215, 1, 6);
  const tentB = new Builder(rng(707));
  tentB.add(prism(1.4, 0.95, 1.3), (_x, _y, z) => (z > 0.6 ? '#e8dcc0' : TEAL), 0, 0.04);
  tentB.add(prism(0.5, 0.62, 0.03), '#4a3b30', 0, 0, { p: [0, 0, 0.665] });
  tentB.add(cyl(0.02, 0.02, 1.12, 5), WOOD, 0, 0, { p: [0, 0.56, 0.69] });
  const tent = solidMesh(tentB, mat);
  place(tent, s.x, s.z, s.rot - 0.4, group, 0.04);
  addCircle(s.x, s.z, 0.75);

  const fx = s.x + Math.sin(s.rot + 0.5) * 1.9, fz = s.z + Math.cos(s.rot + 0.5) * 1.9;
  const fire = new Builder(rng(708));
  for (let i = 0; i < 8; i++) fire.add(lumpy(new THREE.IcosahedronGeometry(0.07, 0), 0.02, 5, i), '#9a948a', 0, 0.1, { p: [Math.sin(i * 0.785) * 0.22, 0.04, Math.cos(i * 0.785) * 0.22] });
  for (let i = 0; i < 3; i++) fire.add(cyl(0.03, 0.03, 0.34, 5), '#6b4a35', 0, 0.06, { p: [0, 0.07, 0], r: [Math.PI / 2, i * 1.05, 0] });
  // a log to sit on
  fire.add(cyl(0.11, 0.11, 0.8, 8), WOOD, 0, 0.06, { p: [0, 0.1, 0.65], r: [0, 0, Math.PI / 2] });
  const pit = solidMesh(fire, mat);
  place(pit, fx, fz, s.rot + 0.5, group);
  addCircle(fx, fz, 0.28);

  const flames = new THREE.Group();
  [['#f28c38', 0.1, 0.3, 0], ['#ffc34d', 0.065, 0.22, 0.05], ['#fff0a8', 0.035, 0.13, -0.04]].forEach(([c, r, h, x]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r as number, h as number, 5), new THREE.MeshBasicMaterial({ color: c as string }));
    m.position.set(x as number, 0.08 + (h as number) / 2, (x as number) * 0.6);
    flames.add(m);
  });
  const light = new THREE.PointLight('#ff9a45', 0, 5, 1.5);
  light.position.set(0, 0.45, 0);
  flames.add(light);
  place(flames, fx, fz, 0, group);
  return { flames, light };
}

function lakes(mat: THREE.Material, group: THREE.Group) {
  const water = waterMaterial(0.94, 0.6);
  const pads = new Builder(rng(709));
  pads.add(new THREE.CircleGeometry(0.16, 9, 0.4, Math.PI * 1.8), '#5f9a55', 0, 0.08, { r: [-Math.PI / 2, 0, 0] });
  const padGeo = pads.build();
  const reedB = new Builder(rng(710));
  const sway = (_x: number, y: number) => y * 0.12;
  for (const [x, z, h] of [[0, 0, 0.55], [0.07, 0.04, 0.42], [-0.06, 0.05, 0.48]]) {
    reedB.add(cyl(0.008, 0.012, h, 4), '#7f9a4e', sway, 0.06, { p: [x, h / 2, z] });
    reedB.add(cyl(0.022, 0.022, 0.11, 5), '#7a5236', sway, 0.05, { p: [x, h, z] });
  }
  const reedGeo = reedB.build();
  const r = rng(711);
  const reeds: THREE.Matrix4[] = [], lilies: THREE.Matrix4[] = [];
  const o = new THREE.Object3D();
  for (const l of LAKES) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(l.r * 1.01, 64), water);
    m.rotation.x = -Math.PI / 2;
    m.position.set(l.x, l.level - 0.05, l.z);
    m.renderOrder = 2;
    group.add(m);
    for (let i = 0; i < l.r * 7; i++) {
      const a = r() * 6.28, d = l.r * (0.9 + r() * 0.1);
      if (noise2(a * 3, l.r) < 0.45) continue;
      const x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d;
      o.position.set(x, heightAt(x, z), z);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.setScalar(0.8 + r() * 0.7);
      o.updateMatrix();
      reeds.push(o.matrix.clone());
    }
    for (let i = 0; i < l.r * 2; i++) {
      const a = r() * 6.28, d = l.r * (0.35 + r() * 0.45);
      o.position.set(l.x + Math.cos(a) * d, l.level - 0.02, l.z + Math.sin(a) * d);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.setScalar(0.7 + r() * 0.9);
      o.updateMatrix();
      lilies.push(o.matrix.clone());
    }
    addCircle(l.x, l.z, 0); // lakes are handled by the rider
  }
  for (const [geo, list] of [[reedGeo, reeds], [padGeo, lilies]] as const) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  // jetty and bench on the lake nearest the road
  const l = LAKES[1];
  const toRoad = Math.atan2(27 - l.x + 10, 68 - l.z); // faces the road side of the lake
  const j = new Builder(rng(712));
  for (let i = 0; i < 11; i++) j.add(box(0.8, 0.05, 0.26), i % 2 ? WOOD : WOOD_L, 0, 0.08, { p: [0, 0.14, -i * 0.29] });
  for (const x of [-0.36, 0.36]) for (const z of [-0.5, -1.7, -2.9]) j.add(cyl(0.045, 0.045, 1.2, 6), WOOD, 0, 0.05, { p: [x, -0.4, z] });
  const jetty = solidMesh(j, mat);
  jetty.position.set(l.x + Math.sin(toRoad) * l.r * 1.02, l.level - 0.02, l.z + Math.cos(toRoad) * l.r * 1.02);
  jetty.rotation.y = toRoad;
  group.add(jetty);

  const bn = new Builder(rng(713));
  for (const z of [-0.07, 0.07]) bn.add(box(0.8, 0.035, 0.11), WOOD_L, 0, 0.05, { p: [0, 0.23, z] });
  bn.add(box(0.8, 0.11, 0.035), WOOD_L, 0, 0.05, { p: [0, 0.43, 0.16], r: [0.15, 0, 0] });
  for (const x of [-0.34, 0.34]) {
    bn.add(box(0.05, 0.23, 0.26), WOOD, 0, 0.05, { p: [x, 0.11, 0] });
    bn.add(box(0.04, 0.3, 0.04), WOOD, 0, 0.05, { p: [x, 0.36, 0.14] });
  }
  const bench = solidMesh(bn, mat);
  const bx = l.x + Math.sin(toRoad + 0.2) * l.r * 1.3, bz = l.z + Math.cos(toRoad + 0.2) * l.r * 1.3;
  place(bench, bx, bz, toRoad + 0.2, group);
  addCircle(bx, bz, 0.4);
}

interface Sheep { g: THREE.Group; head: THREE.Group; x: number; z: number; ph: number; hop: number }

function sheep(mat: THREE.Material, group: THREE.Group): Sheep[] {
  const b = new Builder(rng(714));
  b.add(lumpy(new THREE.IcosahedronGeometry(0.22, 1), 0.07, 9, 2), '#f6f1e6', 0, 0.04, { p: [0, 0.27, -0.02], s: [0.9, 0.85, 1.2] });
  for (const x of [-0.09, 0.09]) for (const z of [-0.13, 0.12]) b.add(cyl(0.025, 0.022, 0.16, 5), '#3d352f', 0, 0, { p: [x, 0.08, z] });
  b.add(new THREE.IcosahedronGeometry(0.05, 0), '#f6f1e6', 0, 0, { p: [0, 0.31, -0.29] });
  const body = b.build();
  const h = new Builder(rng(715));
  h.add(new THREE.SphereGeometry(0.09, 9, 7), '#4a403a', 0, 0.03, { p: [0, 0, 0.06], s: [0.85, 0.95, 1.1] });
  h.add(lumpy(new THREE.IcosahedronGeometry(0.065, 1), 0.02, 12, 4), '#f6f1e6', 0, 0.03, { p: [0, 0.08, 0.04] });
  for (const x of [-0.085, 0.085]) h.add(new THREE.SphereGeometry(0.03, 6, 4), '#4a403a', 0, 0, { p: [x, 0.025, 0.03], s: [1.4, 0.5, 0.8] });
  for (const x of [-0.035, 0.035]) h.add(new THREE.SphereGeometry(0.012, 5, 3), '#fbf8ef', 0, 0, { p: [x, 0.015, 0.155] });
  const headGeo = h.build();
  const list: Sheep[] = [];
  const r = rng(716);
  for (const [f, side, off, n] of [[0.08, -1, 5, 7], [0.46, 1, 6, 6], [0.645, -1, 5, 8], [0.9, 1, 5.5, 7]]) {
    const c = beside(f, side, off);
    for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
      const x = c.x + (r() - 0.5) * 6, z = c.z + (r() - 0.5) * 6;
      if (isBlocked(x, z, 0.5)) continue;
      i++;
      const g = new THREE.Group();
      const bm = new THREE.Mesh(body, mat);
      const head = new THREE.Group();
      head.position.set(0, 0.34, 0.2);
      const hm = new THREE.Mesh(headGeo, mat);
      head.add(hm);
      bm.castShadow = hm.castShadow = true;
      g.add(bm, head);
      place(g, x, z, r() * 6.28, group);
      addCircle(x, z, 0.22);
      list.push({ g, head, x, z, ph: r() * 20, hop: 0 });
    }
  }
  return list;
}

function ducks(mat: THREE.Material, group: THREE.Group) {
  const b = new Builder(rng(717));
  b.add(new THREE.SphereGeometry(0.11, 9, 7), '#fbf6ea', 0, 0.03, { p: [0, 0.05, 0], s: [0.85, 0.75, 1.25] });
  b.add(new THREE.SphereGeometry(0.062, 9, 7), '#fbf6ea', 0, 0.03, { p: [0, 0.16, 0.11] });
  b.add(new THREE.ConeGeometry(0.03, 0.08, 5), '#f0a03c', 0, 0, { p: [0, 0.15, 0.19], r: [Math.PI / 2, 0, 0] });
  b.add(new THREE.ConeGeometry(0.05, 0.1, 4), '#fbf6ea', 0, 0.03, { p: [0, 0.09, -0.14], r: [-1.1, 0, 0] });
  for (const x of [-0.035, 0.035]) b.add(new THREE.SphereGeometry(0.01, 5, 3), '#2b2622', 0, 0, { p: [x, 0.18, 0.16] });
  const geo = b.build();
  const r = rng(718);
  return LAKES.flatMap((l) => Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(geo, mat);
    group.add(m);
    return { m, l, rad: l.r * (0.3 + r() * 0.45), a: r() * 6.28, v: (0.25 + r() * 0.2) * (r() > 0.5 ? 1 : -1) };
  }));
}

/** Two flapping triangles, shared by butterflies and birds. */
function winged(color: string, w: number, d: number) {
  const g = new THREE.Group();
  const wings = [-1, 1].map((side) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, d * 0.5, side * w, 0, d * 0.2, 0, 0, -d * 0.5], 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    g.add(m);
    return m;
  });
  return { g, flap: (a: number) => { wings[0].rotation.z = -a; wings[1].rotation.z = a; } };
}

function balloon(mat: THREE.Material, group: THREE.Group): THREE.Group {
  const g = new THREE.Group();
  const b = new Builder(rng(719));
  b.add(new THREE.SphereGeometry(2.2, 16, 12), (x, _y, z) => {
    const i = Math.floor((Math.atan2(x, z) / (Math.PI * 2)) * 8 + 8) % 8;
    return i % 2 ? CREAM : i % 4 ? TEAL : CORAL;
  }, 0, 0.03, { p: [0, 3.4, 0], s: [1, 1.15, 1] });
  b.add(new THREE.CylinderGeometry(1.35, 0.4, 1.4, 16, 1, true), CORAL, 0, 0.03, { p: [0, 1.15, 0] });
  b.add(box(0.7, 0.55, 0.7), WOOD, 0, 0.1, { p: [0, -0.2, 0] });
  for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) b.add(box(0.03, 0.55, 0.03), '#6b4a35', 0, 0, { p: [x, 0.34, z] });
  g.add(new THREE.Mesh(b.build(), mat));
  group.add(g);
  return g;
}

/** Two rings of hills far across the sea, centred on the rider. They ignore fog and take a haze tint instead. */
function mountains(group: THREE.Group) {
  const far = new THREE.Group();
  group.add(far);
  const rings = [
    { r: 235, h: 34, seed: 1, mix: 0.45, color: '#5f8a78' },
    { r: 285, h: 62, seed: 2, mix: 0.68, color: '#5b7898' },
  ].map((c) => {
    const SEG = 120;
    const pos: number[] = [];
    const pt = (i: number): [V3, V3] => {
      const a = (i / SEG) * Math.PI * 2;
      const n = noise2((i % SEG) * 0.23 + c.seed * 31, c.seed) * 0.75 + noise2((i % SEG) * 0.71, c.seed * 7) * 0.25;
      const x = Math.cos(a) * c.r, z = Math.sin(a) * c.r;
      return [[x, -20, z], [x, 4 + n * c.h, z]];
    };
    for (let i = 0; i < SEG; i++) {
      const [a0, a1] = pt(i), [b0, b1] = pt(i + 1);
      pos.push(...a0, ...a1, ...b0, ...b0, ...a1, ...b1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    far.add(mesh);
    return { mat, base: new THREE.Color(c.color), mix: c.mix };
  });
  return (fog: THREE.Color, night: number, at: THREE.Vector3) => {
    far.position.set(at.x, 0, at.z);
    for (const r of rings) r.mat.color.copy(r.base).multiplyScalar(1 - night * 0.5).lerp(fog, r.mix);
  };
}

export interface Props {
  group: THREE.Group;
  update(t: number, dt: number, env: Env, rider: THREE.Vector3, fog: THREE.Color): void;
  /** The bike bell: nearby sheep hop. */
  bell(at: THREE.Vector3): void;
}

export function buildProps(mat: THREE.Material): Props {
  const group = new THREE.Group();
  arch(mat, group);
  signposts(mat, group);
  fences(mat, group);
  const glow = lamps(mat, group);
  hay(mat, group);
  const fire = camp(mat, group);
  lakes(mat, group);
  const flock = sheep(mat, group);
  const swim = ducks(mat, group);
  const hills = mountains(group);
  const air = balloon(toon({ sway: false, snow: 0 }), group);

  const r = rng(720);
  const flies = Array.from({ length: 14 }, (_, i) => {
    const w = winged(['#f6d35b', '#f4a6b8', '#ffffff', '#f3906a'][i % 4], 0.07, 0.09);
    group.add(w.g);
    return { w, ox: (r() - 0.5) * 12, oz: (r() - 0.5) * 12, ph: r() * 20, home: new THREE.Vector3(1e9, 0, 0) };
  });
  const birds = Array.from({ length: 9 }, (_, i) => {
    const w = winged('#4a5560', 0.45, 0.28);
    group.add(w.g);
    return { w, i, ph: r() * 6 };
  });

  const dayGlass = new THREE.Color('#d8d2bd'), nightGlass = new THREE.Color('#ffd98a');

  return {
    group,
    bell(at) {
      for (const s of flock) if (Math.hypot(s.x - at.x, s.z - at.z) < 10) s.hop = 1.4;
    },
    update(t, dt, env, rider, fog) {
      const calm = env.reduced ? 0.3 : 1;
      glow.color.copy(dayGlass).lerp(nightGlass, env.night);
      fire.light.intensity = (0.5 + env.night * 2) * (1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23) * 0.08);
      fire.flames.children.forEach((c, i) => { if (i < 3) c.scale.y = 1 + Math.sin(t * (9 + i * 3) + i) * 0.22 * calm; });

      for (const s of flock) {
        if ((s.x - rider.x) ** 2 + (s.z - rider.z) ** 2 > 3600) continue;
        s.hop = Math.max(0, s.hop - dt);
        const grazing = s.hop > 0 ? 0 : clamp(Math.sin(t * 0.5 + s.ph) * 3, 0, 1);
        s.head.rotation.x += (grazing * 0.95 - s.head.rotation.x) * (1 - Math.exp(-dt * 5));
        s.g.position.y = heightAt(s.x, s.z) + Math.abs(Math.sin(s.hop * 9)) * 0.16 * Math.min(1, s.hop) * calm;
      }
      for (const d of swim) {
        d.a += (d.v / d.rad) * dt * calm;
        d.m.position.set(d.l.x + Math.cos(d.a) * d.rad, d.l.level - 0.05 + Math.sin(t * 2 + d.a * 9) * 0.008, d.l.z + Math.sin(d.a) * d.rad);
        d.m.rotation.y = Math.atan2(-Math.sin(d.a) * d.v, Math.cos(d.a) * d.v);
      }
      for (const f of flies) {
        if (f.home.distanceToSquared(rider) > 500) f.home.set(rider.x + f.ox * 1.4, 0, rider.z + f.oz * 1.4);
        const x = f.home.x + Math.sin(t * 0.5 + f.ph) * 1.6, z = f.home.z + Math.cos(t * 0.37 + f.ph * 2) * 1.6;
        f.w.g.position.set(x, heightAt(x, z) + 0.45 + Math.sin(t * 2.2 + f.ph) * 0.16, z);
        f.w.g.rotation.y = Math.atan2(Math.cos(t * 0.5 + f.ph), -Math.sin(t * 0.37 + f.ph * 2));
        f.w.g.visible = env.night < 0.5;
        f.w.flap(Math.sin(t * 17 * calm + f.ph) * 0.9);
      }
      for (const b of birds) {
        const a = t * 0.07 * calm + b.i * 0.055;
        const rank = (b.i + 1) >> 1;
        const rad = 55 + (b.i % 2 ? 1 : -1) * rank * 1.4;
        b.w.g.position.set(Math.cos(a - rank * 0.03) * rad, 24 + Math.sin(t * 0.4 + b.ph) * 1.2, Math.sin(a - rank * 0.03) * rad);
        b.w.g.rotation.y = -a;
        b.w.g.visible = env.night < 0.6;
        b.w.flap(Math.sin(t * 6 * calm + b.ph) * 0.55);
      }
      const ba = t * 0.012 * calm + 1.1;
      air.position.set(Math.cos(ba) * 68, 19 + Math.sin(t * 0.17) * 1.5, Math.sin(ba) * 68);
      air.rotation.y = t * 0.05 * calm;
      hills(fog, env.night, rider);
    },
  };
}
