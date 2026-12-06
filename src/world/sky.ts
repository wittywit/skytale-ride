import * as THREE from 'three';
import type { Env } from './env';
import { Builder, rng, lumpy, clamp, smooth } from './util';
import { toon, shared } from './toon';
import { waterU } from './water';

interface Key {
  h: number;
  top: string; hor: string;
  sun: string; sunI: number;
  hemiS: string; hemiG: string; hemiI: number;
  rim: string;
}

/** Hand-picked palette through the day. Night stays a readable moonlit blue, never black. */
const KEYS: Key[] = [
  { h: 0, top: '#2f4a73', hor: '#6a88ab', sun: '#b8c8e8', sunI: 1.1, hemiS: '#7f9cc4', hemiG: '#2e3a4a', hemiI: 1.25, rim: '#c4d6f2' },
  { h: 4.8, top: '#3a5781', hor: '#8396b5', sun: '#b8c8e8', sunI: 1.0, hemiS: '#8aa3c6', hemiG: '#353d4a', hemiI: 1.25, rim: '#c4d6f2' },
  { h: 6.3, top: '#7ea3cb', hor: '#f3c29c', sun: '#ffc08a', sunI: 1.8, hemiS: '#c9c7d8', hemiG: '#5c5a48', hemiI: 1.2, rim: '#ffd9b0' },
  { h: 8, top: '#6fadd9', hor: '#d5e8ee', sun: '#fff0d8', sunI: 2.5, hemiS: '#cfe6f3', hemiG: '#6f7f52', hemiI: 1.25, rim: '#fff1d6' },
  { h: 12, top: '#5aa4da', hor: '#d0e9f2', sun: '#fff6e6', sunI: 2.8, hemiS: '#d8ecf7', hemiG: '#7a8c58', hemiI: 1.3, rim: '#fff4dc' },
  { h: 16.3, top: '#64a3d4', hor: '#e8e4cc', sun: '#ffe7c2', sunI: 2.6, hemiS: '#d9e6ee', hemiG: '#7a8456', hemiI: 1.25, rim: '#ffe9c8' },
  { h: 18.3, top: '#5a7eab', hor: '#f4a87b', sun: '#ff9d66', sunI: 2.0, hemiS: '#c9b3b8', hemiG: '#5d4c42', hemiI: 1.15, rim: '#ffc28f' },
  { h: 19.6, top: '#41608e', hor: '#b49b8e', sun: '#e9a98a', sunI: 1.1, hemiS: '#8f9bbd', hemiG: '#3c3a44', hemiI: 1.2, rim: '#e6c3b0' },
  { h: 21, top: '#2f4a73', hor: '#6a88ab', sun: '#b8c8e8', sunI: 1.1, hemiS: '#7f9cc4', hemiG: '#2e3a4a', hemiI: 1.25, rim: '#c4d6f2' },
];

const K = KEYS.map((k) => ({
  h: k.h,
  top: new THREE.Color(k.top), hor: new THREE.Color(k.hor), sun: new THREE.Color(k.sun), sunI: k.sunI,
  hemiS: new THREE.Color(k.hemiS), hemiG: new THREE.Color(k.hemiG), hemiI: k.hemiI, rim: new THREE.Color(k.rim),
}));

function sample(h: number) {
  let i = 0;
  while (i < K.length - 1 && K[i + 1].h <= h) i++;
  const a = K[i], b = K[(i + 1) % K.length];
  const span = (b.h > a.h ? b.h : b.h + 24) - a.h;
  const t = smooth(0, 1, (h - a.h) / span);
  return { a, b, t };
}

const skyVert = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }`;

const skyFrag = /* glsl */ `
uniform vec2 uRes;
uniform vec3 uTop;
uniform vec3 uHor;
uniform vec3 uSunCol;
uniform vec2 uSunPos;
uniform float uSunVis;
uniform vec2 uMoonPos;
uniform float uNight;
uniform float uCloud;
uniform float uFlash;
uniform float uTime;
uniform float uAz;
uniform float uHorizon;
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  float g = pow(smoothstep(uHorizon, 1.0, uv.y), 0.85);
  vec3 col = mix(uHor, uTop, g);
  // warm haze hugging the lower sky
  col = mix(col, uHor * 1.04, (1.0 - smoothstep(0.0, 0.3, uv.y - uHorizon)) * 0.25);
  // sun glow
  vec2 ds = (uv - uSunPos) * vec2(asp, 1.0);
  float d = length(ds);
  col += uSunCol * (exp(-d * 3.0) * 0.28 + exp(-d * 14.0) * 0.35) * uSunVis * (1.0 - uCloud * 0.7);
  // stars
  vec2 sp = vec2(uv.x * asp + uAz * 0.35, uv.y) * 46.0;
  vec2 id = floor(sp);
  float hs = h21(id);
  vec2 f = fract(sp) - 0.5 - (vec2(h21(id + 3.1), h21(id + 9.7)) - 0.5) * 0.6;
  float tw = 0.6 + 0.4 * sin(uTime * (1.0 + hs * 3.0) + hs * 40.0);
  float star = step(0.93, hs) * smoothstep(0.09 + (hs - 0.93) * 0.9, 0.0, length(f)) * tw;
  col += vec3(1.0, 0.97, 0.9) * star * uNight * (1.0 - uCloud) * smoothstep(0.35, 0.75, uv.y) * 0.9;
  // moon: a soft disc with a gentle glow
  vec2 dm = (uv - uMoonPos) * vec2(asp, 1.0);
  float md = length(dm);
  // heavy overcast hides the disc and leaves only a faint glow behind the cloud
  float vis = uNight * (1.0 - smoothstep(0.5, 0.92, uCloud));
  col += vec3(0.75, 0.82, 0.95) * exp(-md * 7.0) * 0.25 * uNight * (1.0 - uCloud * 0.6);
  float disc = smoothstep(0.036, 0.031, md);
  float shade = 0.88 + 0.12 * smoothstep(0.035, -0.02, dm.x + dm.y * 0.4);
  float crater = 1.0 - 0.07 * smoothstep(0.01, 0.004, length(dm - vec2(0.008, 0.007))) - 0.05 * smoothstep(0.007, 0.003, length(dm + vec2(0.011, -0.01)));
  col = mix(col, vec3(0.98, 0.96, 0.88) * shade * crater, disc * vis);
  col = mix(col, vec3(0.86, 0.9, 1.0), uFlash * 0.55);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export interface Sky {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fogColor: THREE.Color;
  /** 0..1 pale ghost mood (Limbo islands): washes the sky toward pale grey-white */
  mood: number;
  setRes(w: number, h: number): void;
  /** focus: the rider, followed by shadows and clouds. horizonY: screen height (0..1) of the far ground. */
  update(env: Env, t: number, dt: number, camAz: number, focus: THREE.Vector3, horizonY: number): void;
  dispose(): void;
}

const CLOUD_N = 30;
/** Half width of the shadow box around the rider. */
const SHADOW_HALF = 14;

export function buildSky(scene: THREE.Scene): Sky {
  const uni = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTop: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uSunCol: { value: new THREE.Color() },
    uSunPos: { value: new THREE.Vector2(0.2, 0.8) },
    uSunVis: { value: 1 },
    uMoonPos: { value: new THREE.Vector2(0.8, 0.77) },
    uNight: { value: 0 },
    uCloud: { value: 0 },
    uFlash: { value: 0 },
    uTime: shared.uTime,
    uAz: { value: 0 },
    uHorizon: { value: 0.5 },
  };
  const skyMat = new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: uni, depthWrite: false, depthTest: false });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -1000;
  scene.add(skyMesh);

  const sun = new THREE.DirectionalLight('#ffffff', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -SHADOW_HALF; sc.right = SHADOW_HALF; sc.top = SHADOW_HALF; sc.bottom = -SHADOW_HALF; sc.near = 1; sc.far = 70;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#ffffff', '#555555', 1.2);
  scene.add(hemi);

  // clouds: lumpy merged puffs, white tops and soft grey bellies
  const cb = new Builder(rng(71));
  const puffs: [number, number, number, number][] = [[0, 0, 0, 1], [0.95, -0.12, 0.1, 0.72], [-0.9, -0.15, -0.05, 0.7], [0.4, 0.38, -0.1, 0.66], [-0.35, 0.3, 0.15, 0.6], [1.6, -0.3, 0, 0.42], [-1.55, -0.3, 0.1, 0.45]];
  puffs.forEach(([x, y, z, s], i) => {
    cb.add(lumpy(new THREE.IcosahedronGeometry(s, 1), 0.12, 1.8, i * 3.3), (_x, yy) => (yy < -0.25 ? '#c7d0da' : yy < 0.05 ? '#e6ebf0' : '#ffffff'), 0, 0.02, { p: [x, y, z] });
  });
  const cloudGeo = cb.build();
  cloudGeo.translate(0, 0.2, 0);
  const cloudMat = toon({ snow: 0, wet: 0, sway: false });
  cloudMat.fog = false;
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_N);
  clouds.frustumCulled = false;
  scene.add(clouds);
  const r = rng(73);
  const cd = Array.from({ length: CLOUD_N }, (_, i) => {
    return {
      th: (i + r() * 0.8) / CLOUD_N, // 0..1 position around the sky
      rad: 60 + r() * 50,
      y: 16 + r() * 18,
      s: 2.2 + r() * 2.6,
      sq: 0.55 + r() * 0.2,
      thr: ((i * 11) % CLOUD_N) / CLOUD_N, // scattered, so light cloud still covers every side
      cur: 0,
      ph: r() * 6.28,
    };
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), e = new THREE.Euler();
  const cloudWhite = new THREE.Color('#ffffff'), cloudStorm = new THREE.Color('#9da6b0');

  const top = new THREE.Color(), hor = new THREE.Color(), sunC = new THREE.Color(), hs = new THREE.Color(), hg = new THREE.Color(), rim = new THREE.Color();
  const aim = new THREE.Vector3(), side = new THREE.Vector3(), lift = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const greyTop = new THREE.Color(), greyHor = new THREE.Color(), tmp = new THREE.Color();
  const fogColor = new THREE.Color();
  let drift = 0;

  const update = (env: Env, t: number, dt: number, camAz: number, focus: THREE.Vector3, horizonY: number) => {
    const { a, b, t: k } = sample(env.hour);
    top.copy(a.top).lerp(b.top, k);
    hor.copy(a.hor).lerp(b.hor, k);
    sunC.copy(a.sun).lerp(b.sun, k);
    hs.copy(a.hemiS).lerp(b.hemiS, k);
    hg.copy(a.hemiG).lerp(b.hemiG, k);
    rim.copy(a.rim).lerp(b.rim, k);
    let sunI = a.sunI + (b.sunI - a.sunI) * k;
    let hemiI = a.hemiI + (b.hemiI - a.hemiI) * k;

    // overcast: pull the sky toward a soft grey that still follows the time of day
    const lum = 0.35 + 0.65 * env.day;
    greyTop.setRGB(0.6, 0.65, 0.7).multiplyScalar(lum * (1 - env.storm * 0.28));
    greyHor.setRGB(0.76, 0.79, 0.81).multiplyScalar(lum * (1 - env.storm * 0.22));
    top.lerp(greyTop, env.grey * 0.85);
    hor.lerp(greyHor, env.grey * 0.8);
    hor.lerp(tmp.setRGB(0.82, 0.85, 0.87).multiplyScalar(lum), env.fog * 0.5);
    sunI *= 1 - env.grey * 0.62;
    hemiI *= 1 + env.grey * 0.3;
    hs.lerp(tmp.copy(greyHor).multiplyScalar(1.1), env.grey * 0.6);
    if (api.mood > 0.001) {
      const m = api.mood, pl = 0.55 + 0.45 * env.day;
      top.lerp(tmp.setRGB(0.80, 0.83, 0.85).multiplyScalar(pl), m * 0.9);
      hor.lerp(tmp.setRGB(0.88, 0.89, 0.9).multiplyScalar(pl), m * 0.95);
      sunI *= 1 - m * 0.55;
    }

    uni.uTop.value.copy(top);
    uni.uHor.value.copy(hor);
    uni.uSunCol.value.copy(sunC);
    uni.uNight.value = env.night;
    uni.uCloud.value = clamp(env.cloud * 0.9 + env.grey * 0.3, 0, 1);
    uni.uFlash.value = env.flash;
    uni.uAz.value = camAz;
    uni.uHorizon.value = horizonY;
    // sun arc across the screen from left (morning) to right (evening)
    const da = clamp((env.hour - 6) / 12, -0.1, 1.1);
    uni.uSunPos.value.set(0.1 + da * 0.8, 0.6 + Math.sin(clamp(da, 0, 1) * Math.PI) * 0.18);
    uni.uSunVis.value = env.day * 0.7 + (1 - env.day) * (1 - env.night) * 1.4;

    // light direction: sun by day, moon by night (one light, one shadow map)
    const ang = ((env.hour - 6) / 12) * Math.PI;
    const sd = v.set(Math.cos(ang) * 0.9, Math.max(Math.sin(ang), 0) + 0.25, 0.55).normalize();
    const md = s3.set(-0.45, 0.85, 0.5).normalize();
    sd.lerp(md, env.night).normalize();
    // follow the rider in whole shadow texels, so shadow edges do not crawl
    const texel = (SHADOW_HALF * 2) / sun.shadow.mapSize.x;
    side.crossVectors(UP, sd).normalize();
    lift.crossVectors(sd, side);
    const fa = focus.dot(side), fb = focus.dot(lift);
    aim.copy(focus)
      .addScaledVector(side, Math.round(fa / texel) * texel - fa)
      .addScaledVector(lift, Math.round(fb / texel) * texel - fb);
    sun.position.copy(aim).addScaledVector(sd, 30);
    sun.target.position.copy(aim);
    sun.color.copy(sunC);
    sun.intensity = sunI * (1 + env.flash * 0.8);
    hemi.color.copy(hs);
    hemi.groundColor.copy(hg);
    hemi.intensity = hemiI * (1 + env.flash * 1.4);
    shared.uRimColor.value.copy(rim);
    shared.uRimStr.value = 0.22 + env.night * 0.12 - env.grey * 0.08;

    fogColor.copy(hor);
    waterU.uDeep.value.setRGB(0.18, 0.43, 0.48).lerp(tmp.setRGB(0.15, 0.24, 0.36), env.night * 0.8).lerp(tmp.setRGB(0.3, 0.38, 0.42), env.grey * 0.5);
    waterU.uShallow.value.setRGB(0.44, 0.7, 0.69).lerp(tmp.copy(top).multiplyScalar(1.1), 0.3 + env.night * 0.3);
    waterU.uHi.value.copy(hor).lerp(tmp.setRGB(1, 1, 1), 0.6 - env.night * 0.3);
    // water is unlit: dim it with the scene so it never glows at night or under cloud
    const wdim = 1 - env.night * 0.38 - env.grey * 0.18;
    waterU.uDeep.value.multiplyScalar(wdim);
    waterU.uShallow.value.multiplyScalar(wdim);
    waterU.uHi.value.multiplyScalar(1 - env.night * 0.3);
    waterU.uBright.value = 1 + env.flash * 0.6;

    // clouds
    drift += dt * (0.004 + env.windStr * 0.02) * (env.reduced ? 0.3 : 1);
    const target = clamp(Math.max(env.cloud, 0.12), 0, 1);
    cloudMat.color.copy(cloudWhite).lerp(cloudStorm, env.storm * 0.8 + env.grey * 0.15);
    cloudMat.color.multiplyScalar(1 - env.night * 0.35);
    cloudMat.emissive.copy(hor).multiplyScalar(0.18 + env.night * 0.25);
    const dir = env.windX >= 0 ? 1 : -1;
    cd.forEach((c, i) => {
      const want = smooth(c.thr, c.thr + 0.08, target * 1.08);
      c.cur += (want - c.cur) * (1 - Math.exp(-dt * 0.8));
      const p = ((c.th + drift * dir + 10) % 1);
      const th = p * Math.PI * 2;
      const sz = c.s * c.cur * (1 + env.storm * 0.25);
      m4.compose(
        v.set(focus.x + Math.sin(th) * c.rad, c.y + Math.sin(t * 0.2 + c.ph) * 0.4, focus.z + Math.cos(th) * c.rad),
        q.setFromEuler(e.set(0, th + c.ph, 0)),
        s3.set(sz * 1.25, sz * c.sq, sz),
      );
      clouds.setMatrixAt(i, m4);
    });
    clouds.instanceMatrix.needsUpdate = true;
  };

  const api: Sky = {
    mood: 0,
    sun, hemi, fogColor,
    setRes(w, h) { uni.uRes.value.set(w, h); },
    update,
    dispose() {
      skyMat.dispose(); skyMesh.geometry.dispose(); cloudGeo.dispose(); cloudMat.dispose(); clouds.dispose();
      sun.dispose(); hemi.dispose();
    },
  };
  return api;
}
