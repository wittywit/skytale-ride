/**
 * Two riders, one world. Transport is a small interface so the local BroadcastChannel (two tabs, same
 * browser) can later be swapped for WebRTC plus a signalling Worker without touching the game code.
 * Each rider is authoritative for their own bike; the host owns the seed.
 */
import type { Look } from './look';

export interface RiderState { x: number; z: number; heading: number; speed: number; steer: number; slope: number; pedalling: boolean; island: number }
type Msg =
  | { t: 'hello'; id: string; look: Look; seed: number; host: boolean }
  | { t: 'state'; id: string; s: RiderState; at: number }
  | { t: 'bell'; id: string }
  | { t: 'rtc'; id: string; d: string }
  | { t: 'bye'; id: string };

export interface Transport { send(m: Msg): void; onMessage(f: (m: Msg) => void): void; close(): void }

/** Same-browser transport, good for two tabs on one machine. */
export function localTransport(room: string): Transport {
  const ch = new BroadcastChannel('skytale-' + room);
  let cb: (m: Msg) => void = () => {};
  ch.onmessage = (e) => cb(e.data as Msg);
  return { send: (m) => ch.postMessage(m), onMessage: (f) => (cb = f), close: () => ch.close() };
}

/** Cross-device transport. Needs a relay that forwards each message to the other sockets in the room. */
export function wsTransport(url: string, room: string): Transport {
  const target = url.replace(/\/$/, '') + '/room/' + encodeURIComponent(room);
  let ws: WebSocket | null = null;
  let closed = false, tries = 0, timer = 0;
  const queue: string[] = [];
  let cb: (m: Msg) => void = () => {};
  // reconnect with backoff: a sleeping relay, a dropped phone connection or a full room (stale socket) all recover
  const open = () => {
    if (closed) return;
    const w = new WebSocket(target);
    ws = w;
    w.onopen = () => { tries = 0; queue.splice(0).forEach((q) => w.send(q)); };
    w.onmessage = (e) => { try { cb(JSON.parse(String(e.data)) as Msg); } catch { /* ignore junk */ } };
    w.onclose = () => {
      if (closed || ws !== w) return;
      tries++;
      timer = window.setTimeout(open, Math.min(8000, 800 * tries));
    };
    w.onerror = () => { try { w.close(); } catch { /* already closing */ } };
  };
  open();
  return {
    send: (m) => { const j = JSON.stringify(m); if (ws?.readyState === 1) ws.send(j); else if (queue.length < 20) queue.push(j); },
    onMessage: (f) => (cb = f),
    close: () => { closed = true; clearTimeout(timer); ws?.close(); },
  };
}

/** Deployed Cloudflare relay. Override with ?relay=ws://host:port, or ?relay=local for same-browser tabs. A socket only opens once a room exists. */
export const DEFAULT_RELAY = 'wss://skytale-relay.pkch101.workers.dev';
export function pickTransport(room: string): Transport {
  const relay = new URLSearchParams(location.search).get('relay');
  if (relay === 'local') return localTransport(room);
  return wsTransport(relay && /^wss?:\/\//.test(relay) ? relay : DEFAULT_RELAY, room);
}

export function roomCode(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
}

export interface Friend { look: Look; seed: number; buf: { at: number; s: RiderState }[] }

export function buildCoop(room: string, look: Look, seed: number, host: boolean, cb: { onFriend(f: Friend): void; onBell(): void; onLeave(): void; onRtc?(d: string): void }) {
  const id = Math.random().toString(36).slice(2, 8);
  const tr = pickTransport(room);
  let friend: Friend | null = null;
  let friendId = '';
  let lastSeen = 0;
  let mine = look;
  const hello = () => tr.send({ t: 'hello', id, look: mine, seed, host });
  tr.onMessage((m) => {
    if (m.id === id) return;
    if (m.t === 'hello') {
      if (friendId && friendId !== m.id) return; // only two riders for now
      const fresh = !friend;
      const changed = !friend || JSON.stringify(friend.look) !== JSON.stringify(m.look);
      friendId = m.id;
      friend = { look: m.look, seed: m.seed, buf: friend?.buf ?? [] };
      lastSeen = performance.now();
      if (changed) cb.onFriend(friend);
      if (fresh) hello();
    } else if (m.t === 'state' && m.id === friendId && friend) {
      lastSeen = performance.now();
      friend.buf.push({ at: performance.now(), s: m.s });
      if (friend.buf.length > 30) friend.buf.shift();
    } else if (m.t === 'bell' && m.id === friendId) cb.onBell();
    else if (m.t === 'rtc' && m.id === friendId) cb.onRtc?.(m.d);
    else if (m.t === 'bye' && m.id === friendId) { friend = null; friendId = ''; cb.onLeave(); }
  });
  hello();
  let tick = 0;
  // a rider who still has a friend also says hello every 3rd beat: if the other side timed out and reset (new person on the same room, a reload), it learns of us and calls us again
  const beat = setInterval(() => { if (!friend || ++tick % 3 === 0) hello(); if (!friend) return; if (performance.now() - lastSeen > 6000) { friend = null; friendId = ''; cb.onLeave(); } }, 1500);
  addEventListener('pagehide', () => tr.send({ t: 'bye', id }));
  let sentAt = 0;
  return {
    room,
    get friend() { return friend; },
    send(s: RiderState, now: number) {
      if (!friend || now - sentAt < 66) return;
      sentAt = now;
      tr.send({ t: 'state', id, s, at: now });
    },
    setLook(l: Look) { mine = l; hello(); },
    bell() { tr.send({ t: 'bell', id }); },
    rtc(d: string) { tr.send({ t: 'rtc', id, d }); },
    /** Friend's state 120 ms in the past, interpolated between the two nearest samples. */
    sample(now: number): RiderState | null {
      const b = friend?.buf;
      if (!b || !b.length) return null;
      const t = now - 120;
      let i = b.length - 1;
      while (i > 0 && b[i - 1].at >= t) i--;
      const a = b[Math.max(0, i - 1)], c = b[i];
      if (a === c || t >= c.at) return c.s;
      const k = Math.min(1, Math.max(0, (t - a.at) / (c.at - a.at)));
      let dh = c.s.heading - a.s.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      return { ...c.s, x: a.s.x + (c.s.x - a.s.x) * k, z: a.s.z + (c.s.z - a.s.z) * k, heading: a.s.heading + dh * k, speed: a.s.speed + (c.s.speed - a.s.speed) * k };
    },
    close() { clearInterval(beat); tr.send({ t: 'bye', id }); tr.close(); },
  };
}
export type Coop = ReturnType<typeof buildCoop>;
