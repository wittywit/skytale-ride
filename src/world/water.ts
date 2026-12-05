import * as THREE from 'three';
import { shared } from './toon';

/** Shared uniforms for all water surfaces (pond, well, puddles). */
export const waterU = {
  uRain: { value: 0 },
  uDeep: { value: new THREE.Color('#2f6f7a') },
  uShallow: { value: new THREE.Color('#6fb3b0') },
  uHi: { value: new THREE.Color('#f4fbf6') },
  uBright: { value: 1 },
  /** last tap on water: world x, world z, shared uTime at the tap */
  uTap: { value: new THREE.Vector3(0, 0, -100) },
};

const vert = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const frag = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform float uRain;
uniform float uAlpha;
uniform float uEdge;
uniform float uBright;
uniform vec3 uTap;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uHi;
varying vec3 vW;
varying vec2 vUv;

float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  vec3 col = mix(uDeep, uShallow, smoothstep(0.1, 0.95, r));
  // slow painted ripples
  float rip = sin(vW.x * 3.1 + vW.z * 1.7 + uTime * 1.3) * sin(vW.z * 3.7 - vW.x * 1.2 + uTime * 0.9);
  col = mix(col, uHi, smoothstep(0.55, 0.95, rip) * 0.22);
  // raindrop rings
  float rings = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 g = vW.xz * 3.0 + float(i) * 7.31;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = h21(id + float(i) * 3.7);
    float t = fract(uTime * (0.7 + h * 0.5) + h);
    vec2 o = (vec2(h21(id + 1.3), h21(id + 7.9)) - 0.5) * 0.5;
    float d = length(f - o);
    rings += (1.0 - t) * smoothstep(0.045, 0.0, abs(d - t * 0.42)) * step(0.35, h);
  }
  col = mix(col, uHi, clamp(rings * uRain, 0.0, 1.0) * 0.75);
  // rings spreading from a tap
  float age = uTime - uTap.z;
  if (age >= 0.0 && age < 1.8) {
    float d = length(vW.xz - uTap.xy);
    float ring = smoothstep(0.045, 0.0, abs(d - age * 0.55))
      + 0.6 * smoothstep(0.035, 0.0, abs(d - age * 0.55 + 0.17)) * step(0.17, age * 0.55);
    col = mix(col, uHi, clamp(ring, 0.0, 1.0) * (1.0 - age / 1.8));
  }
  // light rim where water meets the bank
  col = mix(col, uHi, smoothstep(0.8, 0.96, r) * uEdge);
  col *= uBright;
  float a = uAlpha * (1.0 - smoothstep(0.94, 1.0, r));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function waterMaterial(alpha = 0.92, edge = 0.55): THREE.ShaderMaterial {
  return linkUniforms(new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]) as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }), alpha, edge);
}

function linkUniforms(m: THREE.ShaderMaterial, alpha: number, edge: number): THREE.ShaderMaterial {
  m.uniforms.uTime = shared.uTime;
  m.uniforms.uRain = waterU.uRain;
  m.uniforms.uDeep = waterU.uDeep;
  m.uniforms.uShallow = waterU.uShallow;
  m.uniforms.uHi = waterU.uHi;
  m.uniforms.uBright = waterU.uBright;
  m.uniforms.uTap = waterU.uTap;
  m.uniforms.uAlpha = { value: alpha };
  m.uniforms.uEdge = { value: edge };
  return m;
}
