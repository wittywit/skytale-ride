import * as THREE from 'three';
import { monuments } from "./world/islandmarks";
import './ui/style.css';
import { buildChase } from './ride/camera';
import { buildContact } from './ride/contact';
import { buildInput, type Action, type Hand } from './ride/input';
import { METRES_PER_UNIT, impact, makeBike, putOnRoad, step } from './ride/motion';
import { makeRider, KTM, KTM_ROOM, KTM_SEED, cleanRoom } from './ride/mode';
import type { LandmarkId } from './types';
import { buildMap } from './ui/map';
import { addCircle } from './world/colliders';
import { makeEnv } from './world/env';
import { buildFx } from './world/fx';
import { buildAnimals } from './world/animals';
import { buildKeeper } from './world/keeper';
import { buildLandmarks } from './world/landmarks';
import { buildProps } from './world/props';
import { buildSea } from './world/sea';
import { buildStream, prepareValley } from './world/stream';
import { heightAt, walkable } from './world/ground';
import { buildForest, buildGrass } from './world/scatter';
import { buildSky } from './world/sky';
import { PLACE_NAMES, SLOTS, buildGround, buildRoad, groundColor } from './world/terrain';
import { shared, toon } from './world/toon';
import { clamp, damp, smooth } from './world/util';
import { COATS, FRAMES, cleanName, loadLook, saveLook } from './net/look';
import type { Look } from './net/look';
import { buildCoop, roomCode } from './net/coop';
import type { Coop } from './net/coop';
import { buildFriend } from './net/friend';
import { buildVoice } from './net/voice';
import type { Voice } from './net/voice';

const DUST_BROWN = new THREE.Color('#8a6f4d');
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
  let moodK = 0; let paintK = 0;
  const moodTint = new THREE.Color();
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
  scene.add(buildGround(toon({ sway: false, field: true })));
  scene.add(buildRoad(toon({ sway: false, noPaint: true })));
  prepareValley();
  scene.add(buildForest(mat));
  const grass = buildGrass();
  const grassTint = new THREE.Color();
  scene.add(grass.group);
  const props = buildProps(mat);
  scene.add(props.group);
  const sea = buildSea();
  scene.add(sea.mesh);
  const qs = new URLSearchParams(location.search);
  const seed = KTM ? KTM_SEED : parseInt(qs.get('seed') ?? '', 10) || 7;
  const stream = buildStream(scene, mat, seed);

  const landmarks = buildLandmarks(mat);
  const keeper = buildKeeper(mat);
  const places = [...landmarks.list, keeper];
  for (const p of places) scene.add(p.root);
  scene.add(...landmarks.extras);
  for (const p of places) {
    const s = SLOTS[p.id];
    addCircle(s.x, s.z, p.id === 'tree' ? 0.32 : p.id === 'keeper' ? 0.16 : s.foot * 0.45);
  }

  const animals = buildAnimals(scene, seed);
  animals.setBiomeLookup((k) => stream.biome(k));
  const fx = buildFx();
  scene.add(fx.mesh);
  const sky = buildSky(scene);
  const look: Look = loadLook();
  let rider = makeRider(mat, look);
  scene.add(rider.root);
  const contact = KTM ? buildContact(scene, 1.7, 0.45, 0.42, { front: 0.475, back: 0.42, w: 0.2 }) : buildContact(scene, 1.3, 0.35, 0.4);
  const dustCol = new THREE.Color();
  function rebuildRider(): void {
    const pos = rider.root.position.clone(), ry = rider.root.rotation.y;
    scene.remove(rider.root); rider.dispose?.();
    rider.root.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
    rider = makeRider(mat, look);
    rider.root.position.copy(pos); rider.root.rotation.y = ry;
    scene.add(rider.root);
  }
  const friend = buildFriend(scene, mat, renderer, canvas);
  let coop: Coop | null = null;
  let friendGone = 0;

  const bike = makeBike();
  const mishap = { kind: 0, t: 0, dur: 1, rest: 0 };
  const chase = buildChase(camera);
  const map = buildMap($<HTMLCanvasElement>('map'));
  const found = new Set<LandmarkId>();
  const foundMon = new Set<string>();
  const near = new Set<LandmarkId>();

  /* ---------------------------------------------------------------- sound */
  let audio: AudioContext | null = null;
  let sound = true;
  let bellBuf: AudioBuffer | null = null, bellLoading = false;
  function loadBell() {
    if (!audio || bellBuf || bellLoading) return;
    bellLoading = true;
    fetch(`${import.meta.env.BASE_URL}audio/bell.mp3`)
      .then((r) => r.arrayBuffer())
      .then((a) => audio!.decodeAudioData(a))
      .then((b) => { bellBuf = b; })
      .catch(() => { bellLoading = false; });
  }
  // Starting the mic makes phones suspend or interrupt the game's audio, so wake it before each ding
  const wake = () => { if (audio && audio.state !== 'running') void audio.resume().catch(() => {}); };
  addEventListener('pointerdown', wake, true);
  function ding() {
    if (!sound || !audio) return;
    wake();
    if (bellBuf) {
      const src = audio.createBufferSource(), g = audio.createGain();
      src.buffer = bellBuf;
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      g.gain.value = 0.9;
      src.connect(g).connect(audio.destination);
      src.start();
      return;
    }
    loadBell();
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
  let lastWelcome = -1;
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

  // Time of day follows the device clock. T cycles fixed times, then returns to the clock.
  // ?time=22 starts at a fixed hour for testing.
  const clockHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
  const forced = parseFloat(new URLSearchParams(location.search).get('time') ?? '');
  let hourIndex = -1, hourTarget = Number.isFinite(forced) ? forced : clockHour();
  const followClock = !Number.isFinite(forced);
  let onClock = followClock;
  env.hour = hourTarget;

  // Wind: calm and gentle most days, a windy day now and then (decided per visit).
  const windyDay = Math.random() < 0.28;
  const windPhase = Math.random() * 100;

  function onAction(a: Action | 'sound') {
    if (a === 'mic') { if (!voice) toast('Voice chat', 'Start or join a ride together first.', 3); else if (voice.state === 'unsupported') toast('Voice needs https', 'Open the live site (https) on both devices.', 4); else void voice.toggle().finally(wake); return; }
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
      coop?.bell();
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
      hourIndex++;
      if (hourIndex >= HOURS.length) {
        hourIndex = -1;
        onClock = true;
        hourTarget = clockHour();
        toast('Live time', 'Following your clock.');
      } else {
        onClock = false;
        hourTarget = HOURS[hourIndex].hour;
        toast(HOURS[hourIndex].name);
      }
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
    audio.onstatechange = wake;
    loadBell();
    void audio.resume();
    voice?.resume();
    const first = !started;
    const changed = chosen !== undefined && chosen !== hand;
    if (chosen) { input.setHand((hand = chosen)); document.body.classList.toggle('hand-left', chosen === 'left'); document.body.classList.toggle('hand-right', chosen === 'right'); }
    started = true;
    hud.hidden = false;
    setPaused(false);
    if (changed) {
      const other = chosen === 'right' ? 'left' : 'right';
      toast(`Hold your ${chosen} thumb to pedal`, `Drag it left or right to steer. Bell is on the ${other}.`, 6);
    } else if (first) toast('Follow the road', 'Or leave it and cross the fields.');
  }
  go.addEventListener('click', () => begin());

  // look picker
  const nameIn = $<HTMLInputElement>('look-name');
  nameIn.value = look.name === 'Rider' ? '' : look.name;
  nameIn.placeholder = 'Rider';
  nameIn.addEventListener('input', () => { look.name = cleanName(nameIn.value); saveLook(look); coop?.setLook(look); });
  const rows: Record<'coat' | 'cap' | 'frame', string[]> = { coat: COATS, cap: COATS, frame: FRAMES };
  for (const k of ['coat', 'cap', 'frame'] as const) {
    const box = document.querySelector<HTMLElement>(`.sw[data-k="${k}"] > div`)!;
    for (const c of rows[k]) {
      const b = document.createElement('button');
      b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', `${k} ${c}`);
      b.setAttribute('aria-pressed', String(look[k] === c));
      b.addEventListener('click', () => {
        look[k] = c; saveLook(look); rebuildRider(); coop?.setLook(look);
        for (const o of box.children) o.setAttribute('aria-pressed', String(o === b));
      });
      box.appendChild(b);
    }
  }

  // ride together
  const coStart = $<HTMLButtonElement>('co-start'), coStatus = $('co-status'), coCopy = $<HTMLButtonElement>('co-copy'), coCode = $('co-code'), coUrl = $<HTMLInputElement>('co-url'), coJoin = $<HTMLFormElement>('co-join'), coInput = $<HTMLInputElement>('co-input');
  const micBtn = $<HTMLButtonElement>('mic');
  const micKey = $<HTMLButtonElement>('mic-k');
  let voice: Voice | null = null;
  function joinRoom(room: string, host: boolean): void {
    if (coop) return;
    if (room === KTM_ROOM && !KTM) { location.replace(`${location.pathname}?room=ktm3`); return; }
    voice = buildVoice((d) => coop?.rtc(d), (st, heard) => {
      for (const b of [micBtn, micKey]) { b.dataset.v = st; b.dataset.heard = heard ? '1' : '0'; }
      if (st === 'blocked') toast('Mic is blocked', 'Allow the microphone for this site in your browser settings.', 4);
    });
    micBtn.hidden = false; micKey.hidden = false;
    document.querySelector<HTMLElement>('.voice-row')!.hidden = false;
    coop = buildCoop(room, look, seed, host, {
      onFriend: (f) => { if (!host && !KTM && f.seed !== seed) { location.replace(`${location.pathname}?room=${room}&seed=${f.seed}`); return; } friendGone = 0; friend.show(f.look); if (host && voice && !voice.connected) { void voice.call(); const v = voice; setTimeout(() => { if (host && v === voice && !v.up) void v.call(); }, 8000); } coStatus.textContent = `${f.look.name} is here. Start riding.`; toast(`${f.look.name} joined`, 'Their view is in the corner.', 4); },
      onBell: () => { ding(); const p = friend.pose; if (p) props.bell(new THREE.Vector3(p.x, heightAt(p.x, p.z) + 1, p.z)); },
      onLeave: () => { friendGone = 5; voice?.hangup(); toast('Your friend left', 'Keep riding.', 3); },
      onRtc: (d) => void voice?.onSignal(d),
    });
    // ride side by side: host takes the left lane, guest the right, so the two bikes never overlap at the start
    if (bike.distance < 1) { const off = (host ? -1 : 1) * 0.75; bike.x += Math.cos(bike.heading) * off; bike.z -= Math.sin(bike.heading) * off; }
    coStart.hidden = true; coJoin.hidden = true; coStatus.hidden = false; coCopy.hidden = !host; coCode.hidden = !host; coCode.textContent = room;
    coStatus.textContent = host ? `Room ${room}. Waiting for a friend to open the invite link.` : `Joining room ${room}`;
    coCopy.onclick = async () => {
      const url = `${location.origin}${location.pathname}?room=${room}&seed=${seed}`;
      let ok = false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(url); ok = true; } } catch { /* fall through */ }
      if (!ok) {
        // plain http (phone on the local network) has no clipboard API: try the old path, then show the link to select
        const ta = document.createElement('textarea');
        ta.value = url; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, url.length);
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        ta.remove();
      }
      if (!ok && navigator.share) { try { await navigator.share({ title: 'Skytale Ride', url }); ok = true; } catch { /* cancelled */ } }
      if (!ok) { coUrl.hidden = false; coUrl.value = url; coUrl.focus(); coUrl.select(); }
      coCopy.lastChild!.textContent = ok ? ' Link copied' : ' Share the code or link above';
    };
    stats.room = room;
  }
  coStart.addEventListener('click', () => joinRoom(roomCode(), true));
  // tap the friend's picture-in-picture to jump back beside them
  $('pip').addEventListener('click', () => {
    const p = friend.pose;
    if (!p || !coop) return;
    const off = 0.75;
    bike.x = p.x + Math.cos(p.heading) * off; bike.z = p.z - Math.sin(p.heading) * off;
    bike.heading = p.heading; bike.speed = 0; bike.steer = 0;
    chase.snap();
    if (paused) setPaused(false);
    toast('Back with your friend', '', 2);
  });
  coInput.addEventListener('input', () => { coInput.value = cleanRoom(coInput.value); });
  coJoin.addEventListener('submit', (e) => { e.preventDefault(); if (coInput.value.length === 4) joinRoom(coInput.value, false); else { coInput.focus(); toast('Room code', 'Type the 4 letters your friend sees.', 3); } });
  const roomQ = cleanRoom(qs.get('room') ?? '');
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

  const stats: Record<string, unknown> & { x: number; z: number; speed: number; heading: number; fps: number; found: number; bells: number; island: number; seed: number; biome: string } = { x: bike.x, z: bike.z, speed: 0, heading: bike.heading, fps: 0, found: 0, bells: 0, island: 0, seed, biome: 'valley' };
  (window as unknown as { __stream: typeof stream }).__stream = stream;
  const goIsland = parseInt(qs.get('island') ?? '', 10);
  if (goIsland >= 1) {
    stream.ensure(goIsland);
    const s = stream.startOn(goIsland);
    if (s) { bike.x = s.x; bike.z = s.z; bike.heading = s.heading; }
  }
  const at = (qs.get('at') ?? '').split(',').map(Number);
  if (at.length >= 2 && at.every(Number.isFinite)) { bike.x = at[0]; bike.z = at[1]; if (at[2] !== undefined) bike.heading = at[2]; }
  (window as unknown as { __ride: typeof stats }).__ride = stats;
  if (roomQ.length === 4) joinRoom(roomQ, false); // after stats exists
  (window as unknown as { __animals: typeof animals }).__animals = animals;
  (window as unknown as { __mishap: unknown }).__mishap = { m: mishap, impact };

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
    if (onClock) hourTarget = clockHour();
    {
      // ease the shortest way round the clock, keep the hour inside 0..24
      let d = hourTarget - env.hour;
      d -= 24 * Math.round(d / 24);
      env.hour = (env.hour + d * (1 - Math.exp(-1.4 * dt)) + 24) % 24;
    }
    {
      // slow gusts: wind strength and direction drift on their own clocks
      const w = time * 0.05 + windPhase;
      const gust = 0.5 + 0.5 * Math.sin(w * 1.7) * Math.sin(w * 0.63 + 1.3);
      const base = windyDay ? 0.65 : 0.16;
      const swing = windyDay ? 0.4 : 0.1;
      env.windStr = base + swing * gust;
      const dir = 0.6 + Math.sin(w * 0.4) * 0.9;
      env.windX = Math.cos(dir); env.windZ = Math.sin(dir);
      env.windKmh = 6 + env.windStr * 38;
    }
    env.day = smooth(5.5, 7.8, env.hour) * (1 - smooth(18, 20, env.hour));
    env.night = 1 - smooth(5, 6.6, env.hour) * (1 - smooth(18.6, 21, env.hour));
    shared.uTime.value = time;
    shared.uWind.value.set(env.windX, env.windZ);
    shared.uWindStr.value = env.windStr * (env.reduced ? 0.3 : 1);

    const reading = input.read();
    if (live) {
      if (mishap.kind > 0) {
        mishap.t += dt / mishap.dur;
        bike.speed = 0;
        if (mishap.t >= 1) {
          mishap.kind = 0; mishap.rest = 2;
          // be on its way: step clear of what we hit and turn a little away from it
          const dx = bike.x - impact.cx, dz = bike.z - impact.cz, d = Math.hypot(dx, dz) || 1;
          const nx = dx / d, nz = dz / d, gap = impact.r + 1.2;
          if (walkable(impact.cx + nx * gap, impact.cz + nz * gap)) { bike.x = impact.cx + nx * gap; bike.z = impact.cz + nz * gap; }
          const away = Math.atan2(nx, nz);
          let da = away - bike.heading; da = Math.atan2(Math.sin(da), Math.cos(da));
          bike.heading += Math.max(-0.5, Math.min(0.5, da));
        }
      } else {
        mishap.rest = Math.max(0, mishap.rest - dt);
        const seen = impact.seq;
        step(bike, reading, dt, animals.near);
        if (impact.seq !== seen && mishap.rest <= 0 && !bike.auto) {
          const p = impact.power;
          mishap.kind = p > 5 ? 3 : p > 3 ? 2 : 1;
          mishap.t = 0; mishap.dur = [0, 1.1, 1.9, 2.6][mishap.kind];
          toast(impact.kind === 'animal' ? `I am sorry, ${impact.name}!` : 'I am sorry!', 'I will be more careful.', mishap.dur + 1.2);
        }
      }
    }

    const y = heightAt(bike.x, bike.z) + 0.035;
    rider.root.position.set(bike.x, y, bike.z);
    rider.root.rotation.y = bike.heading;
    groundColor(bike.x, bike.z, dustCol).lerp(DUST_BROWN, 0.85);
    contact.update({ x: bike.x, y: heightAt(bike.x, bike.z), z: bike.z, heading: bike.heading, slope: bike.slope, speed: bike.speed, dt: worldDt, reduced: env.reduced, grass: bike.offRoad, dust: dustCol });
    rider.update(time, worldDt, { speed: bike.speed, steer: bike.steer, slope: bike.slope, pedalling: bike.pedalling, reduced: env.reduced, night: env.night, mishap: mishap.kind ? { kind: mishap.kind, t: mishap.t } : undefined });
    chase.update(bike, dt, env.reduced, input.dragging);
    if (coop) {
      coop.send({ x: bike.x, z: bike.z, heading: bike.heading, speed: bike.speed, steer: bike.steer, slope: bike.slope, pedalling: bike.pedalling, island: stream.current }, now);
      const fs = coop.friend ? coop.sample(now) : null;
      if (friendGone > 0 && (friendGone -= dt) <= 0) friend.hide();
      friend.update(time, worldDt, fs, env.reduced, env.night);
      stats.friend = fs ? { x: fs.x, z: fs.z } : null;
    }

    grass.update(bike.x, bike.z);
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    horizon.set(forward.x, 0, forward.z).normalize().multiplyScalar(300).add(camera.position).project(camera);
    sky.update(env, time, worldDt, Math.atan2(forward.x, forward.z), rider.root.position, clamp(horizon.y * 0.5 + 0.5, 0, 0.95));
    fog.color.copy(sky.fogColor);
    {
      // pale mood islands pull the fog in and tint it; eased so crossing a bridge fades
      const m = stream.mood(stream.current);
      const bi = stream.biomeOf(stream.current);
      grass.style.flowers = bi?.flowers !== false;
      grass.style.dense = bi?.dense ?? 1;
      if (stream.current !== lastWelcome) { lastWelcome = stream.current; if (bi?.city) toast(`Welcome to ${bi.city}`, 'A small stylised island.', 3.5); }
      grass.style.tint = bi?.grass ? (grassTint.set(bi.grass), grassTint) : null;
      paintK += ((bi?.paint || /[?&]paint=1/.test(location.search) ? 1 : 0) - paintK) * (1 - Math.exp(-worldDt * 1.5));
      shared.uPaint.value = paintK;
      const t = m ? 1 : 0;
      moodK += (t - moodK) * (1 - Math.exp(-worldDt * 1.2));
      sky.mood = moodK;
      canvas.style.filter = moodK > 0.01 ? `grayscale(${Math.min(1, moodK * 1.15).toFixed(3)}) contrast(1.06)` : "";
      if (m) moodTint.set(m.fog);
      if (moodK > 0.001) {
        fog.color.lerp(moodTint, moodK * 0.85);
        fog.near = 26 + (26 * (m?.near ?? 0.12) - 26) * moodK;
        fog.far = 115 + (115 * (m?.far ?? 0.5) - 115) * moodK;
      } else { fog.near = 26; fog.far = 115; }
    }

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
    if (live) {
      for (const mo of monuments) {
        if (foundMon.has(mo.id)) continue;
        if (Math.hypot(mo.x - bike.x, mo.z - bike.z) < mo.r) { foundMon.add(mo.id); toast(mo.title, mo.line, 4); }
      }
    }
    sea.follow(rider.root.position.x, rider.root.position.z);
    stream.update(bike.x, bike.z, 4, friend.pose ? [friend.pose] : []);
    bike.exit = bike.auto && bike.distance > 1500;
    stats.island = stream.current; stats.biome = stream.biome(stream.current);
    props.update(time, worldDt, env, rider.root.position, sky.fogColor);
    fx.update(time, worldDt, env);
    animals.update({ x: bike.x, z: bike.z, speed: stats.speed, heading: bike.heading }, worldDt);

    if (toastTimer > 0 && (toastTimer -= worldDt) <= 0) $('toast').classList.remove('show');
    if (now - hudAt > 100) {
      hudAt = now;
      $('speed').textContent = String(Math.round(Math.abs(bike.speed) * METRES_PER_UNIT * 3.6));
      $('dist').textContent = distanceText();
      $('found').textContent = `${found.size} of 6`;
      map.draw(bike.x, bike.z, bike.heading, found, friend.pose && coop?.friend ? [{ x: friend.pose.x, z: friend.pose.z, heading: friend.pose.heading, name: coop.friend.look.name }] : []);
    }

    renderer.render(scene, camera);
    friend.renderPip();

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
      } else if (slow >= 4 && ratio <= 1 && shared.uPaintLite.value < 1) {
        shared.uPaintLite.value = 1; // thermal or slow: only now trim the watercolour layers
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
