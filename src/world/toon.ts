import * as THREE from 'three';

/** Uniforms shared by every toon material: wind, wetness, snow cover, rim light. */
export const shared = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0) },
  uWindStr: { value: 0.25 },
  uWet: { value: 0 },
  /** 0..1 watercolour look, eased by main.ts on islands flagged paint */
  uPaint: { value: 0 },
  /** 1 once the device runs hot or slow: drops the costly watercolour layers */
  uPaintLite: { value: 0 },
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
  /** facade shading: lit window grid and plaster noise on tall walls flagged with aSway > 0.5 */
  city?: boolean;
  /** painted grass field: fine blade streaks, soft patches and a wind wave on green ground */
  field?: boolean;
  /** ground and road: skip the watercolour layers */
  noPaint?: boolean;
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
varying vec3 vWorldPos; varying vec3 vObj;
${sway || o.city ? 'attribute float aSway;' : ''}
${o.city ? 'varying float vFacade; varying vec3 vWN;' : ''}`,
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
${o.city ? 'vFacade = aSway; vWN = normalize(mat3(modelMatrix) * normal);' : ''}
vWorldPos = wp.xyz;
{ vec4 oc = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
  oc = instanceMatrix * oc;
#endif
  vObj = (modelMatrix * oc).xyz; }
mvPosition = viewMatrix * wp;
gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWet; uniform float uSnow; uniform float uSnowMask; uniform float uWetMask;
uniform vec3 uRimColor; uniform float uRimStr; uniform float uPaint;
uniform float uTime; uniform vec2 uWind; uniform float uWindStr; uniform float uPaintLite;
varying vec3 vWorldPos; varying vec3 vObj;
vec3 toOk(vec3 c){ vec3 l = vec3(0.4122214708*c.r+0.5363325363*c.g+0.0514459929*c.b, 0.2119034982*c.r+0.6806995451*c.g+0.1073969566*c.b, 0.0883024619*c.r+0.2817188376*c.g+0.6299787005*c.b);
  l = pow(max(l, vec3(0.0)), vec3(1.0/3.0));
  return vec3(0.2104542553*l.x+0.7936177850*l.y-0.0040720468*l.z, 1.9779984951*l.x-2.4285922050*l.y+0.4505937099*l.z, 0.0259040371*l.x+0.7827717662*l.y-0.8086757660*l.z); }
vec3 fromOk(vec3 o){ vec3 l = vec3(o.x+0.3963377774*o.y+0.2158037573*o.z, o.x-0.1055613458*o.y-0.0638541728*o.z, o.x-0.0894841775*o.y-1.2914855480*o.z);
  l = l*l*l;
  return vec3(4.0767416621*l.x-3.3077115913*l.y+0.2309699292*l.z, -1.2684380046*l.x+2.6097574011*l.y-0.3413193965*l.z, -0.0041960863*l.x-0.7034186147*l.y+1.7076147010*l.z); }
float pHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y); }
${o.city ? 'varying float vFacade; varying vec3 vWN; float winLit = 0.0; float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }' : ''}`,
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
${
  o.city
    ? `  vec3 fn = normalize(vWN);
  if (vFacade > 0.5 && abs(fn.y) < 0.3) {
    vec2 tg = normalize(vec2(-fn.z, fn.x));
    float u = dot(vWorldPos.xz, tg) / 1.15;
    float v = vWorldPos.y / 1.0;
    vec2 cell = vec2(floor(u), floor(v));
    vec2 f = vec2(fract(u), fract(v));
    float h = hash21(cell + floor(fn.xz * 2.0 + 0.5) * 17.0);
    float n1 = hash21(floor(vWorldPos.xz * 3.0 + vWorldPos.y * 2.0));
    diffuseColor.rgb *= 0.9 + 0.1 * h;
    diffuseColor.rgb *= 0.95 + 0.05 * n1;
    float arch = step(0.5, hash21(cell + 91.0));
    float cx = (f.x - 0.46) / 0.26;
    float top = 0.8 - arch * 0.14 * cx * cx;
    float win = step(0.2, f.x) * step(f.x, 0.72) * step(0.28, f.y) * step(f.y, top);
    float frame = step(0.14, f.x) * step(f.x, 0.78) * step(0.2, f.y) * step(f.y, top + 0.06) - win;
    float sill = step(0.14, f.x) * step(f.x, 0.78) * step(0.2, f.y) * step(f.y, 0.26);
    float lit = step(0.7, h);
    float shut = step(0.55, hash21(cell + 33.0)) * step(0.1, f.x) * step(f.x, 0.84) * (1.0 - step(0.14, f.x) * step(f.x, 0.78));
    vec3 glass = mix(vec3(0.2, 0.3, 0.4), vec3(1.0, 0.82, 0.48), lit);
    glass = mix(glass, glass + vec3(0.12, 0.14, 0.18), step(0.5, f.y) * (1.0 - lit));
    float ledge = step(f.y, 0.07);
    float stain = smoothstep(0.35, 0.0, f.y) * 0.1;
    diffuseColor.rgb *= 1.0 - stain;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6, ledge);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, frame);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.4, 0.34) * (0.8 + 0.4 * h), shut * (1.0 - win) * (1.0 - frame));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.82), sill * (1.0 - win));
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
    winLit = win * lit;
  }`
    : ''
}
${
  o.field
    ? `  {
    float gm = smoothstep(0.015, 0.07, diffuseColor.g - max(diffuseColor.r * 0.9, diffuseColor.b)) * smoothstep(0.55, 0.85, up);
    vec2 p = vWorldPos.xz;
    float dist = length(vViewPosition);
    float near = 1.0 - smoothstep(18.0, 60.0, dist);
    vec2 wd = normalize(uWind + vec2(0.001));
    float sw = sin(uTime * 0.9 + p.x * 0.7 + p.y * 0.5) * 0.12;
    float b1 = pNoise(vec2(p.x * 16.0 + sw, p.y * 5.0));
    float b2 = pNoise(vec2(p.x * 41.0 + 5.0 - sw, p.y * 13.0 + 2.0));
    float b3 = pNoise(vec2(p.x * 9.0 + 11.0, p.y * 3.0 - p.x * 1.5));
    float blades = b1 * 0.4 + b2 * 0.35 + b3 * 0.25;
    float pat = pNoise(p * 0.07 + 4.0);
    float wave = 0.5 + 0.5 * sin(dot(p, wd) * 0.32 - uTime * 1.0 + pNoise(p * 0.18) * 3.5);
    vec3 c = diffuseColor.rgb;
    c *= 0.8 + 0.4 * blades * near + 0.1 * (1.0 - near);
    c = mix(c, c * vec3(1.1, 1.05, 0.82), pat * 0.5);
    c *= 1.0 + (wave - 0.5) * (0.12 + 0.1 * uWindStr) * (0.4 + 0.6 * near);
    diffuseColor.rgb = mix(diffuseColor.rgb, c, gm);
  }`
    : ''
}
  if (${o.field || o.noPaint ? 'false &&' : ''} uPaint > 0.001) {
    // every element carries its own pigment: noise is anchored to the object, not the screen
    float hid = pHash(floor(vObj.xz * 1.3) + floor(vObj.y * 1.3) * 7.0);
    vec3 lp = vWorldPos - vObj;
    vec2 q0 = lp.xz + lp.y * 0.7 + hid * 37.0;
    vec2 q = q0 + (vec2(pNoise(q0 * 1.9), pNoise(q0 * 1.9 + 9.0)) - 0.5) * 0.6;
    float w = pNoise(q * 0.45) * 0.55 + pNoise(q * 1.8 + 7.0) * 0.45;
    vec3 c = diffuseColor.rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    // keep pigment saturated; each element gets its own dilution and a faint hue drift
    c = mix(vec3(l), c, 1.06);
    c *= 0.9 + 0.2 * hid;
    c *= mix(vec3(1.04, 1.0, 0.93), vec3(0.95, 1.0, 1.05), hid);
    float dens = (w - 0.5) * 0.7;
    // edge darkening: pigment pools toward the silhouette of each element, deeper and richer rather than grey
    vec3 vn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    float edge = smoothstep(0.45, 1.0, 1.0 - abs(dot(vn, normalize(vViewPosition))));
    dens += edge * 0.6;
    if (uPaintLite < 0.5) {
      // turbulence: wet blooms whose rims pool dark (overlap) and sometimes leave a pale gap
      float t1 = pNoise(q * 2.6 + 21.0);
      float t2 = pNoise(q * 6.5 - 5.0);
      float ridge = 1.0 - abs(t1 - 0.5) * 2.0;
      float pool = smoothstep(0.5, 1.0, ridge);
      float gap = smoothstep(0.85, 1.0, ridge) * smoothstep(0.5, 0.75, t2);
      dens += 0.35 * pool;
      c = mix(c, vec3(0.99, 0.97, 0.92), 0.14 * gap);
      // granulation in the element's own paper
      float gr = pNoise(q0 * 22.0) * 0.6 + pNoise(q0 * 55.0) * 0.4;
      dens += 0.3 * (gr - 0.5) * (0.5 + w);
      // drybrush on upward faces (ground, grass, roofs): pigment catches only the peaks, paper shows in the valleys
      float dry = smoothstep(0.5, 0.85, pNoise(q0 * 38.0 + vec2(pNoise(q0 * 3.0) * 4.0, 0.0))) * smoothstep(0.55, 0.85, up) * (1.0 - w * 0.6);
      c = mix(c, vec3(0.97, 0.95, 0.88), 0.28 * dry);
    }
    // pigment density applied to OkLab lightness only (hue and chroma stay clean): L' = L * (1 - (1 - L) * d)
    { vec3 ok = toOk(max(c, vec3(0.0))); ok.yz *= 1.05; ok.x = clamp(ok.x * (1.0 - (1.0 - ok.x) * dens * 1.3), 0.0, 1.0); c = clamp(fromOk(ok), 0.0, 1.0); }
    // atmosphere: far hills fade toward pale paper-blue
    float fd = length(vViewPosition);
    c = mix(c, vec3(0.84, 0.89, 0.92), smoothstep(70.0, 220.0, fd) * 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, c, uPaint);
  }
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  ${o.city ? 'outgoingLight += vec3(1.0, 0.78, 0.4) * winLit * 0.55;' : ''}
  vec3 vdir = normalize(vViewPosition);
  float rim = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), 3.0);
  outgoingLight += uRimColor * rim * uRimStr;
  if (${o.field || o.noPaint ? 'false &&' : ''} uPaint > 0.001) {
    // softer, slightly warm shadows; no screen-space texture
    outgoingLight = mix(outgoingLight, outgoingLight * 0.96 + 0.03, uPaint * 0.5);
    // smudge: melt the hard toon bands and facet steps into a soft wrap gradient
    #if NUM_DIR_LIGHTS > 0
    { float ndl = dot(normal, directionalLights[0].direction) * 0.5 + 0.5;
      vec3 soft = diffuseColor.rgb * (0.62 + 0.5 * ndl * ndl) + uRimColor * rim * uRimStr;
      outgoingLight = mix(outgoingLight, soft, uPaint * 0.6); }
    #endif
    outgoingLight *= 1.0 - uPaint * 0.14 * rim;
  }
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `sky-toon-${o.flat === false ? 'sm' : 'fl'}-${snow}-${wet}-${sway ? 1 : 0}-${o.snowFlat ? 1 : 0}-${o.city ? 1 : 0}-${o.field ? 1 : 0}-${o.noPaint ? 1 : 0}`;
  return m;
}
