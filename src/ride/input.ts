/** Keyboard, touch and gamepad merged into one steer / pedal / brake reading. */
import type { Input } from './motion';

export type Hand = 'left' | 'right';

export type Action = 'bell' | 'view' | 'reset' | 'auto' | 'time' | 'pause' | 'map' | 'mic';

const KEY_ACTIONS: Record<string, Action> = {
  KeyB: 'bell', KeyC: 'view', KeyR: 'reset', KeyF: 'auto', KeyT: 'time', KeyP: 'pause', Escape: 'pause', KeyM: 'map', KeyV: 'mic',
};

export function buildInput(opts: {
  canvas: HTMLElement;
  onAction(a: Action): void;
  onDrag(dx: number, dy: number): void;
  onTouch(): void;
}) {
  const keys = new Set<string>();
  // touch: one finger on the pedal-hand side pedals and steers; any other finger looks around
  type Finger = { role: 'ride' | 'look' | 'idle'; x: number; y: number; sx: number; sy: number; at: number; tap: boolean };
  const fingers = new Map<number, Finger>();
  let hand: Hand = 'right', touchSteer = 0, touchPull = 0, smoothSteer = 0, smoothPedal = 0, lastRead = performance.now();
  let lastTap: { at: number; x: number; y: number } | null = null;
  // translucent ghosts that show where the thumbs are (touch only)
  const mk = (cls: string, html: string) => {
    const el = document.createElement('div');
    el.className = 'ghost ' + cls;
    el.innerHTML = html;
    document.body.appendChild(el);
    return el;
  };
  const arrow = (d: string, c: string) => `<svg class="${c}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const steerGhost = mk('steer', '<div class="ring"></div><div class="dot"></div>' + arrow('M15 5l-7 7 7 7', 'l') + arrow('M9 5l7 7-7 7', 'r') + arrow('M5 15l7-7 7 7', 'u') + arrow('M5 9l7 7 7-7', 'd'));
  const place = (el: HTMLElement, x: number, y: number) => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const steerDot = steerGhost.querySelector('.dot') as HTMLElement;
  const has = (role: Finger['role']) => [...fingers.values()].some((f) => f.role === role);

  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) { keys.clear(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // leave Enter and Space alone on focused buttons
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    const action = KEY_ACTIONS[e.code];
    if (action) {
      if (!e.repeat) opts.onAction(action);
      e.preventDefault();
      return;
    }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  const clear = () => {
    keys.clear();
    fingers.clear();
    touchSteer = 0;
    touchPull = 0;
    smoothSteer = 0;
    lastTap = null;
    steerGhost.classList.remove('on');
  };
  addEventListener('blur', clear);

  const FULL_LOCK = 80; // px of thumb travel each way
  const PULL_DEAD = 0.28; // downward travel (fraction of lock) before braking starts
  const roleFor = (e: PointerEvent): Finger['role'] => {
    if (e.pointerType === 'mouse') return 'look';
    const pedalSide = (e.clientX >= innerWidth / 2) === (hand === 'right');
    return pedalSide && !has('ride') ? 'ride' : 'look';
  };
  opts.canvas.addEventListener('pointerdown', (e) => {
    const { clientX: x, clientY: y } = e;
    fingers.set(e.pointerId, { role: roleFor(e), x, y, sx: x, sy: y, at: performance.now(), tap: e.pointerType !== 'mouse' });
    opts.canvas.setPointerCapture(e.pointerId);
    const role = fingers.get(e.pointerId)!.role;
    if (role === 'ride') { place(steerGhost, x, y); steerDot.style.transform = ''; steerGhost.classList.add('on'); }
    e.preventDefault();
  });
  opts.canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (Math.hypot(e.clientX - f.sx, e.clientY - f.sy) > 15) f.tap = false;
    if (f.role === 'look') opts.onDrag(e.clientX - f.x, e.clientY - f.y);
    else if (f.role === 'ride') {
      // 4-way stick: the centre is where the thumb landed and trails past full lock, so reversing the
      // direction is quick. Sideways = steer, down = brake then reverse, resting or up = pedal.
      f.x = Math.max(e.clientX - FULL_LOCK, Math.min(e.clientX + FULL_LOCK, f.x));
      f.y = Math.max(e.clientY - FULL_LOCK, Math.min(e.clientY + FULL_LOCK, f.y));
      const rx = (e.clientX - f.x) / FULL_LOCK, ry = (e.clientY - f.y) / FULL_LOCK;
      steerDot.style.transform = `translate(${Math.max(-1, Math.min(1, rx)) * 50}px, ${Math.max(-1, Math.min(1, ry)) * 50}px)`;
      // wide soft centre and a flatter curve near it: fine control for small thumb moves
      const dz = 0.12;
      touchSteer = Math.abs(rx) < dz ? 0 : Math.sign(rx) * Math.pow((Math.min(1, Math.abs(rx)) - dz) / (1 - dz), 1.6);
      touchPull = ry > PULL_DEAD ? Math.min(1, (ry - PULL_DEAD) / (1 - PULL_DEAD)) : 0;
      return;
    }
    f.x = e.clientX;
    f.y = e.clientY;
  });
  const lift = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (f.role === 'ride') { touchSteer = 0; touchPull = 0; steerGhost.classList.remove('on'); }
    // double tap anywhere rings the bell
    const now = performance.now();
    if (e.type !== 'pointerup' || !f.tap || now - f.at > 250) return;
    if (lastTap && f.at - lastTap.at < 320 && Math.hypot(f.sx - lastTap.x, f.sy - lastTap.y) < 60) {
      lastTap = null;
      opts.onAction('bell');
    } else lastTap = { at: now, x: f.sx, y: f.sy };
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) opts.canvas.addEventListener(ev, lift);

  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') opts.onTouch(); });
  addEventListener('contextmenu', (e) => e.preventDefault());

  const prevButtons: boolean[] = [];
  const out: Input = { steer: 0, pedal: 0, brake: 0 };
  const down = (...codes: string[]) => codes.some((c) => keys.has(c));

  return {
    clear,
    setHand(h: Hand) { hand = h; },
    get dragging() { return has('look'); },
    read(): Input {
      // ease thumb steering and pedal on and off so taps and wobbles do not jerk the bike
      const now = performance.now(), dt = Math.min(0.1, (now - lastRead) / 1000);
      lastRead = now;
      smoothSteer += (touchSteer - smoothSteer) * (1 - Math.exp(-dt * (touchSteer === 0 ? 7 : 12)));
      if (Math.abs(smoothSteer) < 0.005) smoothSteer = 0;
      const pedalWant = down('KeyW', 'ArrowUp') || has('ride') && touchPull === 0 ? 1 : 0;
      smoothPedal += (pedalWant - smoothPedal) * (1 - Math.exp(-dt * (pedalWant ? 8 : 14)));
      if (smoothPedal < 0.02) smoothPedal = 0;
      let steer = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + smoothSteer;
      let pedal = smoothPedal;
      let brake = down('KeyS', 'ArrowDown', 'Space') ? 1 : 0;
      brake = Math.max(brake, touchPull);
      const gp = navigator.getGamepads?.().find((g) => g && g.mapping === 'standard');
      if (gp) {
        if (Math.abs(gp.axes[0]) > 0.15) steer += gp.axes[0];
        pedal = Math.max(pedal, gp.buttons[7].value, gp.buttons[0].pressed ? 1 : 0);
        brake = Math.max(brake, gp.buttons[6].value, gp.buttons[1].pressed ? 1 : 0);
        const map: [number, Action][] = [[2, 'bell'], [3, 'view'], [9, 'pause'], [8, 'reset']];
        for (const [i, a] of map) {
          if (gp.buttons[i].pressed && !prevButtons[i]) opts.onAction(a);
          prevButtons[i] = gp.buttons[i].pressed;
        }
      }
      out.steer = Math.max(-1, Math.min(1, steer));
      out.pedal = pedal;
      out.brake = brake;
      return out;
    },
  };
}
