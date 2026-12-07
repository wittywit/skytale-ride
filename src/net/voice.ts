/**
 * Voice chat for the two riders. Audio goes straight between the phones over WebRTC;
 * the room relay only carries the small setup messages (offer, answer, candidates).
 * The call is set up once the friend is here, with an empty audio slot each way. The mic
 * button fills our slot (replaceTrack), so no renegotiation is needed.
 */
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }] };

export type VoiceState = 'off' | 'live' | 'muted' | 'blocked' | 'unsupported';

const CHUNK = 600; // the relay drops anything over 2048 chars and an SDP is bigger, so split before sending
export function buildVoice(rawSignal: (d: string) => void, onState: (s: VoiceState, heard: boolean) => void) {
  let pc: RTCPeerConnection | null = null;
  let sender: RTCRtpSender | null = null;
  let mic: MediaStream | null = null;
  let state: VoiceState = 'off';
  let heard = false;
  let pending: RTCIceCandidateInit[] = [];
  let seq = 0;
  const parts = new Map<string, string[]>();
  const signal = (d: string) => {
    if (d.length <= CHUNK) { rawSignal(JSON.stringify({ n: 1, i: 0, p: d })); return; }
    const m = String(++seq), n = Math.ceil(d.length / CHUNK);
    for (let i = 0; i < n; i++) rawSignal(JSON.stringify({ m, n, i, p: d.slice(i * CHUNK, (i + 1) * CHUNK) }));
  };
  const audio = new Audio();
  audio.autoplay = true;
  // Safari refuses play() from a relay message, so retry on any touch once a stream exists
  addEventListener('pointerdown', () => { if (audio.srcObject && audio.paused) void audio.play().catch(() => {}); }, true);
  const set = (s: VoiceState) => { state = s; onState(state, heard); };
  const supported = typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
  if (!supported) queueMicrotask(() => set('unsupported'));

  // The caller adds the audio slot. The answerer must reuse the slot from the offer
  // (see answer below): a slot it adds itself is never negotiated, so its mic would go nowhere.
  function make(caller: boolean): RTCPeerConnection {
    pc?.close();
    const p = new RTCPeerConnection(ICE);
    sender = caller ? p.addTransceiver('audio', { direction: 'sendrecv' }).sender : null;
    pending = [];
    p.onicecandidate = (e) => { if (e.candidate) signal(JSON.stringify({ c: e.candidate.toJSON() })); };
    p.ontrack = (e) => { audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); void audio.play().catch(() => {}); heard = true; onState(state, heard); };
    p.onconnectionstatechange = () => { if (p.connectionState === 'failed' || p.connectionState === 'closed') { heard = false; onState(state, heard); } };
    if (mic && sender) void sender.replaceTrack(mic.getAudioTracks()[0]);
    pc = p;
    return p;
  }

  return {
    get state() { return state; },
    get connected() { return !!pc && pc.connectionState !== 'failed' && pc.connectionState !== 'closed' && pc.connectionState !== 'disconnected'; },
    get up() { return pc?.connectionState === 'connected'; },
    resume() { if (audio.srcObject) void audio.play().catch(() => {}); },
    /** Host calls this when the friend arrives. */
    async call() {
      if (!supported) return;
      const p = make(true);
      await p.setLocalDescription(await p.createOffer());
      signal(JSON.stringify({ d: p.localDescription!.toJSON() }));
    },
    async onSignal(wire: string) {
      if (!supported) return;
      let raw: string;
      try {
        const c = JSON.parse(wire) as { m?: string; n: number; i: number; p: string };
        if (c.n === 1) raw = c.p;
        else {
          const got = parts.get(c.m!) ?? [];
          got[c.i] = c.p;
          parts.set(c.m!, got);
          if (got.filter(Boolean).length < c.n) return;
          parts.delete(c.m!);
          raw = got.join('');
        }
      } catch { return; }
      let m: { d?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit };
      try { m = JSON.parse(raw); } catch { return; }
      try {
        if (m.d?.type === 'offer') {
          const p = make(false);
          await p.setRemoteDescription(m.d);
          const t = p.getTransceivers().find((x) => x.receiver.track.kind === 'audio');
          if (t) {
            t.direction = 'sendrecv';
            sender = t.sender;
            if (mic) await sender.replaceTrack(mic.getAudioTracks()[0]);
          }
          await p.setLocalDescription(await p.createAnswer());
          signal(JSON.stringify({ d: p.localDescription!.toJSON() }));
          for (const c of pending.splice(0)) await p.addIceCandidate(c);
        } else if (m.d?.type === 'answer' && pc) {
          await pc.setRemoteDescription(m.d);
          for (const c of pending.splice(0)) await pc.addIceCandidate(c);
        } else if (m.c) {
          if (pc?.remoteDescription) await pc.addIceCandidate(m.c); else pending.push(m.c);
        }
      } catch { /* a stale or duplicate message */ }
    },
    /** Mic button: first press asks for the mic and goes live, then it toggles mute. */
    async toggle() {
      if (!supported) return;
      audio.play().catch(() => {});
      if (mic && mic.getAudioTracks()[0]?.readyState === 'ended') mic = null; // phone locked or app switched
      if (!mic) {
        try {
          mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        } catch { set('blocked'); return; }
        mic.getAudioTracks()[0].onended = () => { mic = null; set('off'); };
        if (sender) await sender.replaceTrack(mic.getAudioTracks()[0]);
        set('live');
        return;
      }
      const t = mic.getAudioTracks()[0];
      t.enabled = !t.enabled;
      set(t.enabled ? 'live' : 'muted');
    },
    /** Friend left: drop the call but keep our mic ready for the next one. */
    hangup() { parts.clear(); pc?.close(); pc = null; sender = null; heard = false; audio.srcObject = null; onState(state, heard); },
  };
}
export type Voice = ReturnType<typeof buildVoice>;
