import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Small deterministic PRNG so the island looks the same on every launch. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth value noise in 0..1. */
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential approach. */
export const damp = (cur: number, target: number, rate: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-rate * dt));

export type V3 = [number, number, number];
export interface Xf { p?: V3; r?: V3; s?: V3 | number }

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export function xf(geo: THREE.BufferGeometry, t: Xf): THREE.BufferGeometry {
  const s = t.s === undefined ? [1, 1, 1] : typeof t.s === 'number' ? [t.s, t.s, t.s] : t.s;
  _e.set(...(t.r ?? [0, 0, 0]));
  _q.setFromEuler(_e);
  _m.compose(_v.set(...(t.p ?? [0, 0, 0])), _q, _s.set(s[0], s[1], s[2]));
  geo.applyMatrix4(_m);
  return geo;
}

/** Sway weight: constant, or computed from each vertex position (after transform). */
export type Sway = number | ((x: number, y: number, z: number) => number);

const _c = new THREE.Color();

/** A flat colour, or a function of each face's centroid. */
export type Paint = THREE.ColorRepresentation | ((x: number, y: number, z: number) => THREE.ColorRepresentation);

/** Reverse the winding of a non-indexed geometry so it faces inward. */
export function flip(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

/**
 * Collects coloured parts and merges them into one geometry (one draw call).
 * Every part is made non-indexed and gets a per-face colour with a small
 * hand-painted jitter, plus an `aSway` weight read by the wind shader.
 */
export class Builder {
  private parts: THREE.BufferGeometry[] = [];
  constructor(private rand: () => number = rng(7)) {}

  add(geo: THREE.BufferGeometry, color: Paint, sway: Sway = 0, jitter = 0.05, t?: Xf): THREE.BufferGeometry {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (t) xf(g, t);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const n = pos.count;
    const col = new Float32Array(n * 3);
    const sw = new Float32Array(n);
    if (typeof color !== 'function') _c.set(color);
    for (let i = 0; i < n; i += 3) {
      if (typeof color === 'function') {
        const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        _c.set(color(cx, cy, cz));
      }
      const j = 1 + (this.rand() - 0.5) * 2 * jitter;
      for (let k = 0; k < 3 && i + k < n; k++) {
        const vi = i + k;
        col[vi * 3] = _c.r * j; col[vi * 3 + 1] = _c.g * j; col[vi * 3 + 2] = _c.b * j;
      }
    }
    for (let i = 0; i < n; i++) {
      sw[i] = typeof sway === 'number' ? sway : sway(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
    this.parts.push(g);
    return g;
  }

  /** Add a geometry that already has its own per-vertex colours (non-indexed). */
  addRaw(geo: THREE.BufferGeometry): void {
    if (!geo.attributes.aSway) geo.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    this.parts.push(geo);
  }

  get empty(): boolean { return this.parts.length === 0; }

  build(): THREE.BufferGeometry {
    const merged = this.parts.length ? mergeGeometries(this.parts, false)! : new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

/** Gentle random displacement of vertices for a hand-made look (works on indexed geometry, keeps it closed). */
export function lumpy(geo: THREE.BufferGeometry, amt: number, freq = 2.2, seed = 0): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = noise2(v.x * freq + seed, v.z * freq + v.y * 1.7 + seed * 1.3) - 0.5;
    const len = v.length() || 1;
    v.multiplyScalar(1 + (n * amt) / len);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Triangular prism, base on y=0, apex at y=h, extruded along z (depth d). Used for gables. */
export function prism(w: number, h: number, d: number): THREE.BufferGeometry {
  const hw = w / 2, hd = d / 2;
  const A = [-hw, 0], B = [hw, 0], C = [0, h];
  const v: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => v.push(...a, ...b, ...c);
  const f = (p: number[], z: number) => [p[0], p[1], z];
  tri(f(A, hd), f(B, hd), f(C, hd));
  tri(f(B, -hd), f(A, -hd), f(C, -hd));
  const quad = (p: number[], q: number[]) => {
    tri(f(p, hd), f(p, -hd), f(q, -hd));
    tri(f(p, hd), f(q, -hd), f(q, hd));
  };
  quad(B, A); quad(C, B); quad(A, C);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** Radial gradient texture made in code (no image downloads). */
export function softDiscTexture(size = 128, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
