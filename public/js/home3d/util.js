// Shared helpers for the 3D home page: maths, keyframes, colours and GLSL snippets.
// (Started life in previews/islands3d/js/util.js; DESIGN.md section 6 describes the look.)
import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = t => t * t * (3 - 2 * t);
// The page colours from public/css/styles.css (DESIGN.md section 1). The 3D matches them exactly.
export const PAPER = '#F7F1E5';   // --paper, the beige page background
export const FOREST = '#1E4A34';  // --forest, the green
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Piecewise-smooth keyframes [[p, value], ...]: every camera move is one readable table.
export function keys(p, list) {
  if (p <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    if (p <= list[i][0]) return lerp(list[i - 1][1], list[i][1], smooth(list[i - 1][0], list[i][0], p));
  }
  return list[list.length - 1][1];
}

// Deterministic hash, so scattered things land in the same place on every load.
export const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, 0, zi), b = hash(xi + 1, 0, zi), c = hash(xi, 0, zi + 1), d = hash(xi + 1, 0, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}

// A hex colour as a GLSL vec3 in linear light (what shaders should mix in).
export const L = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

// The sun: from the west-south-west, about 33 degrees up. Lights the map from the left
// and puts the glitter on the water to the right when we look south at Guadalcanal.
export const SUN = new THREE.Vector3(-0.7, 0.55, 0.3).normalize();

export const GLSL_NOISE = /* glsl */`
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec3 hash33(vec3 p3) { p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
  // Cellular noise: x = distance to the nearest cell centre, y = to the second nearest. Scales and plates.
  vec2 voronoi3(vec3 x) {
    vec3 p = floor(x), f = fract(x); float d1 = 8., d2 = 8.;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 b = vec3(i, j, k); vec3 r = b - f + hash33(p + b); float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
    return vec2(sqrt(d1), sqrt(d2));
  }
`;

// Classic tileable caustic net: the wobbling bright pattern sunlight makes underwater.
export const CAUSTIC_GLSL = /* glsl */`
  float caustic(vec2 uv, float t) {
    vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
    vec2 i = p; float c = 1.0; float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1.0 - (3.5 / float(n + 1)));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.0; c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 8.0);
  }
`;

// One sky used everywhere (sky dome, water reflections, the lighting environment), so they agree.
export const SKY_GLSL = /* glsl */`
  vec3 skyColour(vec3 dir, vec3 sun) {
    float y = dir.y;
    vec3 horizon = ${L('#EDE6D6')}, zenith = ${L('#5B9CC2')}, haze = ${L('#C9DDE0')};
    vec3 c = mix(horizon, zenith, pow(clamp(y, 0., 1.), .55));
    c = mix(c, haze, smoothstep(.02, -.15, y));
    float sd = max(dot(dir, sun), 0.);
    c += vec3(1., .88, .66) * (pow(sd, 900.) * 14. + pow(sd, 14.) * .22);
    return c;
  }
`;

// Patch a built-in material's shader. A unique cache key per variant stops three.js from
// reusing one compiled program for materials whose patches differ.
export function patchMaterial(mat, key, { uniforms = {}, vertexHead = '', vertex = [], fragmentHead = '', fragment = [] }) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = vertexHead + '\n' + sh.vertexShader;
    for (const [a, b] of vertex) { if (!sh.vertexShader.includes(a)) console.warn('patch miss', key, a); sh.vertexShader = sh.vertexShader.replace(a, b); }
    sh.fragmentShader = fragmentHead + '\n' + sh.fragmentShader;
    for (const [a, b] of fragment) { if (!sh.fragmentShader.includes(a)) console.warn('patch miss', key, a); sh.fragmentShader = sh.fragmentShader.replace(a, b); }
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// Shared clock and "how strong is the rippling light" for every underwater material.
export const U = { uTime: { value: 0 }, uCaust: { value: 0 } };

// Adds the caustic light to a patched standard/physical material (merged into its patch lists).
export function causticPatch(strength = 1, scale = 0.32) {
  return {
    vertexHead: 'varying vec3 vWPos;',
    vertex: [['#include <project_vertex>', '#include <project_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;']],
    fragmentHead: 'uniform float uTime; uniform float uCaust; varying vec3 vWPos;\n' + CAUSTIC_GLSL,
    fragment: [['#include <opaque_fragment>', `
      vec3 cwN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
      float cu = caustic(vWPos.xz * ${scale.toFixed(3)} + vWPos.y * 0.04, uTime * 0.45);
      float cunder = smoothstep(0.05, -0.5, vWPos.y) * exp(vWPos.y * 0.03);
      outgoingLight += vec3(0.78, 0.97, 1.0) * cu * uCaust * cunder * clamp(cwN.y * 0.6 + 0.4, 0.0, 1.0) * ${strength.toFixed(2)};
      #include <opaque_fragment>`]],
    uniforms: { uTime: U.uTime, uCaust: U.uCaust },
  };
}

// Merge several patch descriptions into one.
export function mergePatches(...ps) {
  const out = { uniforms: {}, vertexHead: '', vertex: [], fragmentHead: '', fragment: [] };
  for (const p of ps) {
    Object.assign(out.uniforms, p.uniforms || {});
    out.vertexHead += (p.vertexHead || '') + '\n';
    out.fragmentHead += (p.fragmentHead || '') + '\n';
    out.vertex.push(...(p.vertex || []));
    out.fragment.push(...(p.fragment || []));
  }
  return out;
}

// Soft round cloud puffs drawn on a canvas, used as sprites (no image files needed).
export function cloudTexture(seed) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = 128 + (hash(seed, i, 1) - .5) * 120, y = 140 + (hash(seed, i, 2) - .5) * 60 - Math.abs(hash(seed, i, 3) - .5) * 40;
    const r = 30 + hash(seed, i, 4) * 50;
    const grd = g.createRadialGradient(x, y - r * .3, r * .1, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(.55, 'rgba(244,246,246,0.6)');
    grd.addColorStop(1, 'rgba(225,232,236,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.4, 'rgba(255,255,255,.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
