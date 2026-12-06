/** The player's chosen name and colours, kept in localStorage. */
export interface Look { name: string; coat: string; cap: string; frame: string }

export const COATS = ['#2f7f7a', '#c9472f', '#3b64a8', '#d79a2b', '#6b4a8f', '#3f3a36'];
export const FRAMES = ['#d9694f', '#2f7f7a', '#3b64a8', '#e0b43c', '#8a5aa8', '#2b2b2b'];
const KEY = 'skytale-look';
const BAD = /fuck|shit|bitch|cunt|dick|nigg|rape/i;

export function cleanName(s: string): string {
  const n = s.replace(/[^A-Za-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return BAD.test(n) ? 'Rider' : n;
}

export function loadLook(): Look {
  const d: Look = { name: 'Rider', coat: COATS[0], cap: COATS[1], frame: FRAMES[0] };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; }
}
export function saveLook(l: Look): void { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private mode */ } }
