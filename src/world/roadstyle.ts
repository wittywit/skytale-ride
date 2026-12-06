/** Road surface looks, as vertex colours over the 5 strips of the ribbon. Geometry never changes. */
import * as THREE from 'three';
import { noise2 } from './util';

export type RoadStyle = 'dirt' | 'tarmac' | 'cobble' | 'sand' | 'stone' | 'pale';

const hex = (a: string[]) => a.map((c) => new THREE.Color(c));
const SETS: Record<RoadStyle, THREE.Color[]> = {
  dirt: hex(['#cbb58c', '#e0caa0', '#b9b37a', '#e0caa0', '#cbb58c']),
  sand: hex(['#e4d4a4', '#f0e2b8', '#e8d9ac', '#f0e2b8', '#e4d4a4']),
  tarmac: hex(['#b9b2a2', '#6e6f74', '#6e6f74', '#6e6f74', '#b9b2a2']),
  cobble: hex(['#a8a090', '#bdb4a2', '#b2a894', '#bdb4a2', '#a8a090']),
  stone: hex(['#b79c78', '#d2b88e', '#c8ac82', '#d2b88e', '#b79c78']),
  pale: hex(['#c9ccd2', '#e1e3e8', '#d3d6dc', '#e1e3e8', '#c9ccd2']),
};
const DASH = new THREE.Color('#efe9d2');
const RUT = new THREE.Color('#9d8a62');
const OIL = new THREE.Color('#4a4c52');
const tmp = new THREE.Color();

/** Colour of strip k (0..4) at ribbon step i. Writes into and returns a shared Color. */
export function roadColor(style: RoadStyle, i: number, k: number): THREE.Color {
  const base = SETS[style][k];
  let j = 0.95 + noise2(i * 0.7, k * 5.3) * 0.1;
  tmp.copy(base);
  if (style === 'tarmac' && k === 2 && i % 8 < 4) tmp.copy(DASH);
  else if (style === 'tarmac' && (k === 1 || k === 3)) { tmp.lerp(OIL, 0.35 * noise2(i * 0.11, k * 3.7)); j = 0.93 + noise2(i * 1.9, k * 2.1) * 0.12; }
  else if (style === 'tarmac') j = 0.9 + noise2(i * 0.5, k) * 0.06;
  else if (style === 'dirt' && (k === 1 || k === 3)) tmp.lerp(RUT, 0.22 * noise2(i * 0.05, k * 9));
  else if (style === 'cobble') j = 0.88 + ((Math.floor(i / 2) + k * 3) % 3) * 0.06 + noise2(i * 1.3, k * 7) * 0.05;
  else if (style === 'stone') j = i % 5 === 0 ? 0.84 : j;
  return tmp.multiplyScalar(j);
}
