import * as THREE from 'three';

/** Uniforms shared by every toon material: wind, wetness, snow cover, rim light. */
export const shared = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0) },
  uWindStr: { value: 0.25 },
  uWet: { value: 0 },
  uSnow: { value: 0 },
  uRimColor: { value: new THREE.Color('#fff1d6') },
  uRimStr: { value: 0.28 },
};

let gradient: THREE.DataTexture | null = null;

/** Three soft bands. Nearest filtering gives the painted, cel look. */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([118, 186, 236, 255]);
  const t = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  gradient = t;
  return t;
}

export interface ToonOpts {
  flat?: boolean;
  /** 0..1, how much snow can settle on upward faces. */
  snow?: number;
  /** 0..1, how much the surface darkens when wet. */
  wet?: number;
  sway?: boolean;
  /** Snow covers every face (grass tufts), not just the upward ones. */
  snowFlat?: boolean;
  color?: THREE.ColorRepresentation;
  vertexColors?: boolean;
  transparent?: boolean;
  opacity?: number;
  emissive?: THREE.ColorRepresentation;
  side?: THREE.Side;
}

export function toon(o: ToonOpts = {}): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color: o.color ?? '#ffffff',
    vertexColors: o.vertexColors ?? true,
    gradientMap: toonGradient(),
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    emissive: o.emissive ?? '#000000',
    side: o.side ?? THREE.FrontSide,
  });
  (m as THREE.MeshToonMaterial & { flatShading: boolean }).flatShading = o.flat ?? true;
  const snow = o.snow ?? 1;
  const wet = o.wet ?? 1;
  const sway = o.sway ?? true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.uniforms.uSnowMask = { value: snow };
    sh.uniforms.uWetMask = { value: wet };
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime; uniform vec2 uWind; uniform float uWindStr;
varying vec3 vWorldPos;
${sway ? 'attribute float aSway;' : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 wp = modelMatrix * mvPosition;
${
  sway
    ? `{
  float ph = wp.x * 0.8 + wp.z * 0.6;
  float gust = 0.55 + 0.45 * sin(uTime * 0.6 + ph * 0.35);
  float s = aSway * uWindStr;
  vec2 off = uWind * s * (0.55 * gust + 0.2 * sin(uTime * 2.4 + ph * 2.1));
  off += vec2(-uWind.y, uWind.x) * s * 0.08 * sin(uTime * 1.7 + ph * 3.0);
  wp.xz += off;
  wp.y -= dot(off, off) * 0.4;
}`
    : ''
}
vWorldPos = wp.xyz;
mvPosition = viewMatrix * wp;
gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWet; uniform float uSnow; uniform float uSnowMask; uniform float uWetMask;
uniform vec3 uRimColor; uniform float uRimStr;
varying vec3 vWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 wn = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
  float up = clamp(wn.y, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 - uWet * uWetMask * 0.3;
  float sn = ${o.snowFlat ? '0.8' : 'smoothstep(0.42, 0.78, up)'} * uSnow * uSnowMask;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 1.0), sn);
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 vdir = normalize(vViewPosition);
  float rim = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), 3.0);
  outgoingLight += uRimColor * rim * uRimStr;
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `sky-toon-${snow}-${wet}-${sway ? 1 : 0}-${o.snowFlat ? 1 : 0}`;
  return m;
}
