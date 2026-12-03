// The water of the 3D home page: "ocean wave" by Andrea Marziano (CC BY 4.0, credited in the home
// page footer), baked by scripts/build-water.js into a short loop of a square of sea that repeats
// seamlessly. The same pictures make the surface off Honiara (they move it up, down and sideways),
// its underside on the dive, and the ripples on the sea in the aerial view.
//
// The square is laid over the sea at three sizes, each turned to its own angle and played at its own
// speed (bigger waves travel slower, as real ones do), so the repeats never line up into a pattern:
//   A, the main chop (22 m across);  B, a longer swell under it (83 m);
//   C, fine ripples (5.3 m; only in the shading, and only close to the camera).
import * as THREE from 'three';

const BASE = '/assets/3d/water/';
// How each layer is laid: size in metres, turn in radians, how tall and how far sideways its waves
// move compared with the model's own proportions, and a head start (seconds) so the loops don't sync.
const LAYERS = {
  A: { size: 22, turn: .35, up: .45, side: .7, start: 0 },
  B: { size: 83, turn: -.95, up: .14, side: .25, start: 5.3 },
  C: { size: 5.3, turn: 1.9, up: .5, side: 0, start: 2.1 },
};
// At this size (metres across one repeat) the model's own speed matches how fast real waves of that
// length travel (its main wave repeats every 1.3 s, which deep-water waves 2.6 m long do).
const NATURAL = 8.5;

export async function loadWater() {
  const [meta, disp, norm, detail] = await Promise.all([
    fetch(BASE + 'water.json').then(r => { if (!r.ok) throw new Error(`water.json: ${r.status}`); return r.json(); }),
    pixels(BASE + 'water-disp.webp'),
    pixels(BASE + 'water-normal.webp'),
    new THREE.TextureLoader().loadAsync(BASE + 'water-detail.webp'),
  ]);
  if (disp.width !== meta.size || disp.height !== meta.size * meta.frames) throw new Error('water pictures and water.json disagree');
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.colorSpace = THREE.SRGBColorSpace;
  detail.anisotropy = 4;
  return createWater(meta, disp.data, layers(disp, meta), layers(norm, meta), detail);
}

// A picture's raw pixel values. It holds numbers, not colours, so the browser must not adjust them
// (no colour management, no premultiplied alpha; every pixel is fully opaque anyway).
async function pixels(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  return { data: g.getImageData(0, 0, bmp.width, bmp.height).data, width: bmp.width, height: bmp.height };
}

// The moments stacked top to bottom become the layers of one array texture, so each can repeat
// (wrap) and blur with distance (mipmaps) on its own.
function layers(px, meta) {
  const t = new THREE.DataArrayTexture(new Uint8Array(px.data.buffer), meta.size, meta.size, meta.frames);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;            // keeps the ripples sharp where the sea is seen at a low angle
  t.needsUpdate = true;
  return t;
}

function createWater(meta, data, dispTex, normTex, detailTex) {
  const N = meta.size, F = meta.frames;
  const toM = (L, v) => v / meta.tile * L.size;            // model units -> metres, for a layer
  const frameAt = (L, t) => (t + L.start) / (meta.frameSeconds * Math.sqrt(L.size / NATURAL));
  const layer = L => ({ ...L, cos: Math.cos(L.turn), sin: Math.sin(L.turn),
    sideM: toM(L, meta.sideways) * L.side, upM: toM(L, meta.up) * L.up });
  const A = layer(LAYERS.A), B = layer(LAYERS.B), C = layer(LAYERS.C);

  const uniforms = {
    uWaveDisp: { value: dispTex }, uWaveNorm: { value: normTex }, uWaveDetail: { value: detailTex },
    uWaveA: { value: new THREE.Vector4(1 / A.size, A.cos, A.sin, 0) },
    uWaveB: { value: new THREE.Vector4(1 / B.size, B.cos, B.sin, 0) },
    uWaveC: { value: new THREE.Vector4(1 / C.size, C.cos, C.sin, 0) },
    uWaveScale: { value: new THREE.Vector4(A.sideM, A.upM, B.sideM, B.upM) },
    uWaveSlope: { value: new THREE.Vector3(A.up, B.up, C.up) },
    uWaveFrames: { value: F },
    // Blending two neighbouring moments flattens the waves a little (they're only partly alike);
    // this is how much to make up for it.
    uWaveSoft: { value: 1 - meta.stepCorr },
  };
  function update(t) {
    uniforms.uWaveA.value.w = frameAt(A, t);
    uniforms.uWaveB.value.w = frameAt(B, t);
    uniforms.uWaveC.value.w = frameAt(C, t);
  }

  // The same sums as the shader (waveDisp), in JavaScript: where the surface is, for floating the
  // turtle, popping bubbles and knowing when the camera is under water.
  const mod = (a, n) => ((a % n) + n) % n;
  function texel(f, u, v, c) { return data[((f * N + v) * N + u) * 4 + c] / 127.5 - 1; }
  function sample(L, x, z, frame, out) {
    const qx = (L.cos * x - L.sin * z) / L.size * N - .5, qz = (L.sin * x + L.cos * z) / L.size * N - .5;
    const u0 = Math.floor(qx), v0 = Math.floor(qz), a = qx - u0, b = qz - v0;
    const ua = mod(u0, N), ub = mod(u0 + 1, N), va = mod(v0, N), vb = mod(v0 + 1, N);
    const f0 = Math.floor(frame), k = frame - f0, fa = mod(f0, F), fb = mod(f0 + 1, F);
    const keep = 1 / Math.sqrt(1 - 2 * k * (1 - k) * uniforms.uWaveSoft.value);
    const d = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const at = f => (texel(f, ua, va, c) * (1 - a) + texel(f, ub, va, c) * a) * (1 - b) + (texel(f, ua, vb, c) * (1 - a) + texel(f, ub, vb, c) * a) * b;
      d[c] = (at(fa) * (1 - k) + at(fb) * k) * keep;
    }
    // Stored across the turned square: R = sideways x, G = up, B = sideways z. Turn it back.
    out.x += (L.cos * d[0] + L.sin * d[2]) * L.sideM;
    out.z += (-L.sin * d[0] + L.cos * d[2]) * L.sideM;
    out.y += d[1] * L.upM;
  }
  const move = new THREE.Vector3();
  function displacement(x, z, t) {
    move.set(0, 0, 0);
    sample(A, x, z, frameAt(A, t), move);
    sample(B, x, z, frameAt(B, t), move);
    return move;
  }
  // The water's height above (x, z). The waves also move sideways, so first find the point of the
  // flat sea that ends up here (a few steps of "subtract the sideways move" settle on it).
  function heightAt(x, z, t) {
    let px = x, pz = z;
    for (let i = 0; i < 3; i++) { const d = displacement(px, pz, t); px = x - d.x; pz = z - d.z; }
    return displacement(px, pz, t).y;
  }

  return { uniforms, update, heightAt, glsl: glsl(N) };
}

// Shader code shared by the sea surface and the aerial view's sea. Positions are in metres.
function glsl(N) {
  return /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray uWaveDisp, uWaveNorm;
  uniform sampler2D uWaveDetail;
  uniform vec4 uWaveA, uWaveB, uWaveC;   // per layer: 1 / size, cos and sin of its turn, moment in the loop
  uniform vec4 uWaveScale;               // metres per stored unit: A sideways, A up, B sideways, B up
  uniform vec3 uWaveSlope;               // how steep each layer is drawn, against the model's own shape
  uniform float uWaveFrames, uWaveSoft;

  vec2 waveTurn(vec2 p, vec4 L) { return vec2(L.y * p.x - L.z * p.y, L.z * p.x + L.y * p.y) * L.x; }
  vec2 waveBack(vec2 s, vec4 L) { return vec2(L.y * s.x + L.z * s.y, -L.z * s.x + L.y * s.y); }
  // The two moments either side of now (as layer numbers) and how far between them.
  vec3 waveMoments(float f) { float f0 = floor(f); return vec3(mod(f0, uWaveFrames), mod(f0 + 1., uWaveFrames), f - f0); }
  float waveKeep(float k) { return inversesqrt(1. - 2. * k * (1. - k) * uWaveSoft); }
  // How blurred to read the waves for points this far apart (metres): finer than the points can show is averaged away.
  float waveLod(float spacing, vec4 L) { return log2(max(1., spacing * ${N.toFixed(1)} * L.x)); }

  // How far the flat sea at p moves: sideways (x, z) and up (y), in metres.
  vec3 waveDisp(vec2 p, vec4 L, vec2 scale, float lod) {
    vec2 q = waveTurn(p, L); vec3 m = waveMoments(L.w);
    vec3 d = mix(textureLod(uWaveDisp, vec3(q, m.x), lod).xyz, textureLod(uWaveDisp, vec3(q, m.y), lod).xyz, m.z) * 2. - 1.;
    d *= waveKeep(m.z);
    vec2 s = waveBack(d.xz, L) * scale.x;
    return vec3(s.x, d.y * scale.y, s.y);
  }
  // The surface's slope at p (rise per metre, x and z) and its white water (0..1). Fragment shaders only.
  vec3 waveSlope(vec2 p, vec4 L, float steep) {
    vec2 q = waveTurn(p, L); vec3 m = waveMoments(L.w);
    vec3 n = mix(texture(uWaveNorm, vec3(q, m.x)).xyz, texture(uWaveNorm, vec3(q, m.y)).xyz, m.z);
    vec2 f = n.xy * 2. - 1.;                       // which way it faces, across (x and z)
    float up = sqrt(max(.02, 1. - dot(f, f)));     // ... and up (blurred far away, so it flattens)
    return vec3(-waveBack(f, L) / up * steep, n.z);
  }
  `;
}

// A square grid of points for the sea surface, centred on the camera: dense underfoot and
// spreading out toward the horizon (spacing grows smoothly, like sinh), radius R metres, finest
// spacing s0. Each point carries its spacing so the shader knows how much wave detail it can show.
export function waterGrid(n, R, s0) {
  // Find the spread k that gives spacing s0 in the middle: R * k / sinh(k) * 2 / (n - 1) = s0.
  let lo = .01, hi = 30;
  for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; if (R * k / Math.sinh(k) * 2 / (n - 1) > s0) lo = k; else hi = k; }
  const k = (lo + hi) / 2, sk = Math.sinh(k), step = 2 / (n - 1);
  const at = u => R * Math.sinh(k * u) / sk, gap = u => R * k * Math.cosh(k * u) / sk * step;
  const pos = new Float32Array(n * n * 3), spacing = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = -1 + i * step, v = -1 + j * step, p = j * n + i;
    pos[p * 3] = at(u); pos[p * 3 + 2] = at(v);
    spacing[p] = gap(Math.max(Math.abs(u), Math.abs(v)));
  }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let o = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('spacing', new THREE.BufferAttribute(spacing, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.userData = { R, s0 };
  return g;
}
