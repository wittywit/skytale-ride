import * as THREE from 'three';
import './ui/style.css';
import { buildChase } from './ride/camera';
import { buildInput, type Action, type Hand } from './ride/input';
import { METRES_PER_UNIT, makeBike, putOnRoad, step } from './ride/motion';
import { buildRider } from './ride/rider';
import type { LandmarkId } from './types';
import { buildMap } from './ui/map';
import { addCircle } from './world/colliders';
import { makeEnv } from './world/env';
import { buildFx } from './world/fx';
import { buildKeeper } from './world/keeper';
import { buildLandmarks } from './world/landmarks';
import { buildProps } from './world/props';
import { buildForest, buildGrass } from './world/scatter';
import { buildSky } from './world/sky';
import { PLACE_NAMES, SLOTS, buildGround, buildRoad, heightAt } from './world/terrain';
import { shared, toon } from './world/toon';
import { clamp, damp, smooth } from './world/util';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const HOURS = [
  { name: 'Morning', hour: 8 },
  { name: 'Midday', hour: 12.5 },
  { name: 'Golden hour', hour: 17.9 },
  { name: 'Night', hour: 22 },
];

const PLACE_LINES: Record<LandmarkId, string> = {
  house: 'Smoke from the chimney. Someone is home.',
  keeper: 'A wave from the roadside.',
  well: 'Cold, clear water down there.',
  tree: 'The swing is still moving.',
  windmill: 'The sails turn with the wind.',
  observatory: 'The dome watches the sky.',
};

function start() {
  const canvas = $<HTMLCanvasElement>('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog('#cfe0e6', 26, 115);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(54, 1, 0.08, 420);

  const env = makeEnv();
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  env.reduced = reducedQuery.matches;
  env.windKmh = 12;
  env.windX = 0.8;
  env.windZ = 0.6;
  env.windStr = 0.3;
  env.cloud = 0.45;

  const mat = toon();
  scene.add(buildGround(toon({ sway: false })));
  scene.add(buildRoad(toon({ sway: false })));
  scene.add(buildForest(mat));
  const grass = buildGrass();
  scene.add(grass.group);
  const props = buildProps(mat);
  scene.add(props.group);

  const landmarks = buildLandmarks(mat);
  const keeper = buildKeeper(mat);
  const places = [...landmarks.list, keeper];
  for (const p of places) scene.add(p.root);
  scene.add(...landmarks.extras);
  for (const p of places) {
    const s = SLOTS[p.id];
    addCircle(s.x, s.z, p.id === 'tree' ? 0.32 : p.id === 'keeper' ? 0.16 : s.foot * 0.45);
  }

  const fx = buildFx();
  scene.add(fx.mesh);
  const sky = buildSky(scene);
  const rider = buildRider(mat);
  scene.add(rider.root);

  const bike = makeBike();
  const chase = buildChase(camera);
  const map = buildMap($<HTMLCanvasElement>('map'));
  const found = new Set<LandmarkId>();
  const near = new Set<LandmarkId>();

  /* ---------------------------------------------------------------- sound */
  let audio: AudioContext | null = null;
  let sound = true;
  function ding() {
    if (!sound || !audio) return;
    const now = audio.currentTime;
    for (const at of [0, 0.16]) {
      for (const [freq, gain] of [[1975, 0.16], [2637, 0.07], [3950, 0.03]]) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = freq;
        g.gain.setValueAtTime(0, now + at);
        g.gain.linearRampToValueAtTime(gain, now + at + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.9);
        o.connect(g).connect(audio.destination);
        o.start(now + at);
        o.stop(now + at + 1);
      }
    }
  }

  /* ---------------------------------------------------------------- screens */
  let paused = true, started = false;
  const sheet = $('sheet'), hud = $('hud'), go = $<HTMLButtonElement>('go');
  let toastTimer = 0;
  const toast = (title: string, line = '', seconds = 3.2) => {
    const el = $('toast');
    el.querySelector('strong')!.textContent = title;
    el.querySelector('span')!.textContent = line;
    el.classList.add('show');
    toastTimer = seconds;
  };

  function setPaused(p: boolean) {
    paused = p;
    input.clear();
    sheet.classList.toggle('gone', !p);
    sheet.inert = !p;
    hud.inert = p;
    if (p) {
      $('sheet-title').textContent = 'Paused';
      $('sheet-lead').textContent = `${distanceText()} ridden, ${found.size} of 6 places found.`;
      go.textContent = 'Keep riding';
      $('sheet-more').hidden = $('sheet-ride').hidden = false;
      $('hands-label').textContent = 'Choose a hand to keep riding';
      go.focus();
    } else (document.activeElement as HTMLElement | null)?.blur();
  }

  const distanceText = () => (bike.distance < 1000 ? `${Math.round(bike.distance)} m` : `${(bike.distance / 1000).toFixed(1)} km`);

  let hourIndex = 1, hourTarget = HOURS[1].hour;
  env.hour = hourTarget;

  function onAction(a: Action | 'sound') {
    if (!started) return;
    if (a === 'pause') return setPaused(!paused);
    if (a === 'sound') {
      sound = !sound;
      $('btn-sound').textContent = sound ? 'Sound on' : 'Sound off';
      $('btn-sound').setAttribute('aria-pressed', String(sound));
      return;
    }
    if (a === 'reset') {
      putOnRoad(bike);
      chase.snap();
      if (paused) setPaused(false);
      return;
    }
    if (paused) return;
    if (a === 'bell') {
      stats.bells++;
      ding();
      props.bell(rider.root.position);
      for (const p of places) {
        const s = SLOTS[p.id];
        if (Math.hypot(s.x - bike.x, s.z - bike.z) < 9) p.poke(env, fx);
      }
    } else if (a === 'view') toast(`${chase.next()} view`);
    else if (a === 'auto') {
      bike.auto = !bike.auto;
      for (const el of document.querySelectorAll('[data-act="auto"]')) el.setAttribute('aria-pressed', String(bike.auto));
      toast(bike.auto ? 'Auto ride on' : 'Auto ride off', bike.auto ? document.body.classList.contains('touch') ? 'The bike follows the road.' : 'The bike follows the road. Brake to slow down.' : '');
    } else if (a === 'time') {
      hourIndex = (hourIndex + 1) % HOURS.length;
      hourTarget = HOURS[hourIndex].hour;
      toast(HOURS[hourIndex].name);
    } else if (a === 'map') document.querySelector('.map')!.classList.toggle('off');
  }

  const touch = () => document.body.classList.add('touch');
  if (matchMedia('(pointer: coarse)').matches) touch();

  const input = buildInput({
    canvas,
    onAction,
    onDrag: (dx, dy) => { if (!paused) chase.drag(dx, dy); },
    onTouch: touch,
  });

  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!b) return;
    // ride choices in the pause sheet resume first, since they do nothing while paused
    if (paused && b.closest('#sheet-ride')) setPaused(false);
    onAction(b.dataset.act as Action | 'sound');
    // keep Space for braking after a mouse or touch press
    if (!paused) b.blur();
  });

  let hand: Hand | null = null;
  const handButtons = document.querySelectorAll<HTMLButtonElement>('[data-hand]');
  function begin(chosen?: Hand) {
    audio ??= new AudioContext();
    void audio.resume();
    const first = !started;
    const changed = chosen !== undefined && chosen !== hand;
    if (chosen) input.setHand((hand = chosen));
    started = true;
    hud.hidden = false;
    setPaused(false);
    if (changed) {
      const other = chosen === 'right' ? 'left' : 'right';
      toast(`Hold bottom ${chosen} to pedal`, `Drag the ${other} side to steer. Double tap for the bell.`, 6);
    } else if (first) toast('Follow the road', 'Or leave it and cross the fields.');
  }
  go.addEventListener('click', () => begin());
  for (const b of handButtons) b.addEventListener('click', () => begin(b.dataset.hand as Hand));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && started && !paused) setPaused(true);
    last = performance.now();
  });

  /* ---------------------------------------------------------------- loop */
  const size = new THREE.Vector2();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(size);
    sky.setRes(size.x, size.y);
  }
  addEventListener('resize', resize);
  resize();

  const stats = { x: bike.x, z: bike.z, speed: 0, heading: bike.heading, fps: 0, found: 0, bells: 0 };
  (window as unknown as { __ride: typeof stats }).__ride = stats;

  let last = performance.now(), time = 0, frames = 0, fpsAt = last, slow = 0, hudAt = 0;
  const horizon = new THREE.Vector3(), forward = new THREE.Vector3();

  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const live = !paused;
    // the world keeps breathing behind the first screen, and freezes on pause
    const worldDt = live || !started ? dt : 0;
    time += worldDt;

    env.reduced = reducedQuery.matches;
    env.hour = damp(env.hour, hourTarget, 1.4, dt);
    env.day = smooth(5.5, 7.8, env.hour) * (1 - smooth(18, 20, env.hour));
    env.night = 1 - smooth(5, 6.6, env.hour) * (1 - smooth(18.6, 21, env.hour));
    shared.uTime.value = time;
    shared.uWind.value.set(env.windX, env.windZ);
    shared.uWindStr.value = env.windStr * (env.reduced ? 0.3 : 1);

    const reading = input.read();
    if (live) step(bike, reading, dt);

    const y = heightAt(bike.x, bike.z) + 0.035;
    rider.root.position.set(bike.x, y, bike.z);
    rider.root.rotation.y = bike.heading;
    rider.update(time, worldDt, { speed: bike.speed, steer: bike.steer, slope: bike.slope, pedalling: bike.pedalling, reduced: env.reduced, night: env.night });
    chase.update(bike, dt, env.reduced, input.dragging);

    grass.update(bike.x, bike.z);
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    horizon.set(forward.x, 0, forward.z).normalize().multiplyScalar(300).add(camera.position).project(camera);
    sky.update(env, time, worldDt, Math.atan2(forward.x, forward.z), rider.root.position, clamp(horizon.y * 0.5 + 0.5, 0, 0.95));
    fog.color.copy(sky.fogColor);

    for (const p of places) {
      const s = SLOTS[p.id];
      const d = Math.hypot(s.x - bike.x, s.z - bike.z);
      p.root.visible = d < 130;
      if (d < 90) p.update(time, worldDt, env);
      const reach = p.id === 'keeper' ? 3 : p.id === 'observatory' ? 9 : 7.5;
      if (live && d < reach && !near.has(p.id)) {
        near.add(p.id);
        p.poke(env, fx);
        const isNew = !found.has(p.id);
        found.add(p.id);
        if (isNew) {
          if (found.size === 6) toast('All six places found', 'The whole valley is yours.');
          else toast(PLACE_NAMES[p.id], PLACE_LINES[p.id]);
        }
      } else if (d > reach + 4) near.delete(p.id);
    }
    props.update(time, worldDt, env, rider.root.position, sky.fogColor);
    fx.update(time, worldDt, env);

    if (toastTimer > 0 && (toastTimer -= worldDt) <= 0) $('toast').classList.remove('show');
    if (now - hudAt > 100) {
      hudAt = now;
      $('speed').textContent = String(Math.round(Math.abs(bike.speed) * METRES_PER_UNIT * 3.6));
      $('dist').textContent = distanceText();
      $('found').textContent = `${found.size} of 6`;
      map.draw(bike.x, bike.z, bike.heading, found);
    }

    renderer.render(scene, camera);

    frames++;
    if (now - fpsAt >= 1000) {
      stats.fps = Math.round((frames * 1000) / (now - fpsAt));
      frames = 0;
      fpsAt = now;
      // drop resolution once on devices that cannot keep up
      slow = live && stats.fps < 38 ? slow + 1 : 0;
      if (slow >= 4 && ratio > 1) {
        ratio = Math.max(1, ratio - 0.5);
        renderer.setPixelRatio(ratio);
        resize();
        slow = 0;
      }
    }
    stats.x = bike.x;
    stats.z = bike.z;
    stats.speed = bike.speed;
    stats.heading = bike.heading;
    stats.found = found.size;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  hud.inert = true;
  go.disabled = false;
  go.textContent = 'Start riding';
  $('hands-label').textContent = 'Are you left or right handed?';
  for (const b of handButtons) b.disabled = false;
}

// let the first screen paint before the world is built
requestAnimationFrame(() => setTimeout(() => {
  try {
    start();
  } catch (err) {
    console.error(err);
    $('go').textContent = $('hands-label').textContent = 'This browser could not start 3D';
  }
}, 0));
