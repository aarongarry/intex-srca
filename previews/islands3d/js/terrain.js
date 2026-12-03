// Real Solomon Islands terrain from AWS Terrain Tiles (Terrarium PNGs: land height and sea depth).
// World units here are kilometres. x = east, z = south, y = up. The origin is a point in the sea
// just off Honiara, which is also the origin (in metres) of the underwater scene.
import * as THREE from 'three';
import { GLSL_NOISE, SKY_GLSL, L, SUN } from './util.js';

const TILE = 256;
const REF_LAT = -9.4;
// Kilometres per pixel at zoom 8, at Honiara's latitude (Web Mercator).
export const KM_PER_PX8 = 156.543 * Math.cos(REF_LAT * Math.PI / 180) / TILE;

export const lonToPx = (lon, z) => (lon + 180) / 360 * TILE * 2 ** z;
export const latToPx = (lat, z) => {
  const r = lat * Math.PI / 180;
  return (1 - Math.log(Math.tan(Math.PI / 4 + r / 2)) / Math.PI) / 2 * TILE * 2 ** z;
};

// The scroll-in target: open water about 4.5 km north of Honiara's waterfront.
export const ORIGIN = { lon: 159.955, lat: -9.39 };
const OX8 = lonToPx(ORIGIN.lon, 8), OY8 = latToPx(ORIGIN.lat, 8);
export const toWorld = (lon, lat) => new THREE.Vector3((lonToPx(lon, 8) - OX8) * KM_PER_PX8, 0, (latToPx(lat, 8) - OY8) * KM_PER_PX8);

// Load a block of tiles and decode them into one height grid (metres; negative = sea depth).
export async function loadMosaic(z, x0, x1, y0, y1) {
  const w = (x1 - x0 + 1) * TILE, h = (y1 - y0 + 1) * TILE;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const jobs = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    jobs.push(fetch(`tiles/${z}-${x}-${y}.png`).then(r => r.blob())
      .then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then(bmp => ctx.drawImage(bmp, (x - x0) * TILE, (y - y0) * TILE)));
  }
  await Promise.all(jobs);
  const px = ctx.getImageData(0, 0, w, h).data;
  const heights = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) heights[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768;
  // Pixel (0,0) in zoom-8 pixel units, so every mosaic shares the same world mapping.
  return { w, h, heights, z, gx0: x0 * TILE / 2 ** (z - 8), gy0: y0 * TILE / 2 ** (z - 8), pxScale: 1 / 2 ** (z - 8) };
}

// Turn a height grid into a mesh. Heights stay in an attribute; the shader raises the land, so
// the same mesh can be shown with more or less height exaggeration as the camera zooms in.
// Height (metres) of a mosaic at a world position, bilinear. Used to borrow sea depth.
export function sampleMosaic(m, x, z) {
  const fx = (x / KM_PER_PX8 + OX8 - m.gx0) / m.pxScale - .5, fz = (z / KM_PER_PX8 + OY8 - m.gy0) / m.pxScale - .5;
  const i = Math.max(0, Math.min(m.w - 2, Math.floor(fx))), j = Math.max(0, Math.min(m.h - 2, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
  const H = (a, b) => m.heights[b * m.w + a];
  return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
}

// The close-up tiles come from land-only data (the sea is flat zero), so their sea depth is
// rebuilt: shallow reef close to the shore, deepening with distance, never deeper than the
// coarse map's real depth at that spot.
function rebuildSeaDepth(hs, cols, rows, cellKm, posArr, depthSource) {
  const INF = 1e9, dist = new Float32Array(cols * rows);
  for (let k = 0; k < dist.length; k++) dist[k] = hs[k] > .5 ? 0 : INF;
  const D1 = 1, D2 = Math.SQRT2;   // two-pass chamfer distance to the nearest land cell
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i; let d = dist[k];
    if (i > 0) d = Math.min(d, dist[k - 1] + D1);
    if (j > 0) { d = Math.min(d, dist[k - cols] + D1); if (i > 0) d = Math.min(d, dist[k - cols - 1] + D2); if (i < cols - 1) d = Math.min(d, dist[k - cols + 1] + D2); }
    dist[k] = d;
  }
  for (let j = rows - 1; j >= 0; j--) for (let i = cols - 1; i >= 0; i--) {
    const k = j * cols + i; let d = dist[k];
    if (i < cols - 1) d = Math.min(d, dist[k + 1] + D1);
    if (j < rows - 1) { d = Math.min(d, dist[k + cols] + D1); if (i < cols - 1) d = Math.min(d, dist[k + cols + 1] + D2); if (i > 0) d = Math.min(d, dist[k + cols - 1] + D2); }
    dist[k] = d;
  }
  for (let k = 0; k < hs.length; k++) {
    if (hs[k] > .5) continue;
    const km = dist[k] * cellKm;
    const real = -depthSource(posArr[k * 3], posArr[k * 3 + 2]);
    const shelf = 1.5 + km * 70 + km * km * 160;          // a fringing reef that drops away
    hs[k] = -Math.min(shelf, Math.max(real, 6));
  }
}

export function buildTerrainGeometry(m, step, shadowExag = 2.2, depthSource = null) {
  const cols = Math.floor((m.w - 1) / step) + 1, rows = Math.floor((m.h - 1) / step) + 1;
  const kmPerPx = KM_PER_PX8 * m.pxScale, cell = kmPerPx * step;
  // Average each step x step block instead of picking one pixel: smoother coasts, no stair-steps.
  const H = (i, j) => {
    let s = 0, n = 0;
    for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
      const x = Math.min(m.w - 1, i * step + a), y = Math.min(m.h - 1, j * step + b);
      s += m.heights[y * m.w + x]; n++;
    }
    return s / n;
  };
  const pos = new Float32Array(cols * rows * 3), hs = new Float32Array(cols * rows), nor = new Float32Array(cols * rows * 3), shade = new Float32Array(cols * rows);
  const land = (i, j) => Math.max(0, H(clampI(i, cols), clampI(j, rows))) / 1000;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    pos[k * 3] = (m.gx0 + (i * step + .5) * m.pxScale - OX8) * KM_PER_PX8;
    pos[k * 3 + 2] = (m.gy0 + (j * step + .5) * m.pxScale - OY8) * KM_PER_PX8;
    hs[k] = H(i, j);
    // Normal of the real (un-exaggerated) land surface; the shader rescales it per exaggeration.
    const dx = (land(i + 1, j) - land(i - 1, j)) / (2 * cell), dz = (land(i, j + 1) - land(i, j - 1)) / (2 * cell);
    const n = Math.hypot(dx, 1, dz);
    nor[k * 3] = -dx / n; nor[k * 3 + 1] = 1 / n; nor[k * 3 + 2] = -dz / n;
  }
  if (depthSource) rebuildSeaDepth(hs, cols, rows, cell, pos, depthSource);
  // Soft sun shadows: march from each point toward the sun and see if a ridge is in the way.
  const sx = SUN.x, sz = SUN.z, sh = Math.hypot(sx, sz), tanE = SUN.y / sh;
  const dI = sx / sh, dJ = sz / sh, STEPS = 60;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, h0 = Math.max(0, hs[k]) / 1000 * shadowExag;
    let occ = 0;
    for (let s = 1; s <= STEPS; s++) {
      const ii = Math.round(i + dI * s * 1.5), jj = Math.round(j + dJ * s * 1.5);
      if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) break;
      const ray = h0 + s * 1.5 * cell * tanE;
      const g = Math.max(0, hs[jj * cols + ii]) / 1000 * shadowExag;
      occ = Math.max(occ, g - ray);
      if (ray > 3.2) break;
    }
    shade[k] = 1 - Math.min(1, occ / 0.12);
  }
  const idx = new Uint32Array((cols - 1) * (rows - 1) * 6);
  let p = 0;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('h', new THREE.BufferAttribute(hs, 1));
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox();
  g.boundingBox.max.y = 3; g.boundingBox.min.y = -1;
  g.boundingSphere = new THREE.Sphere(g.boundingBox.getCenter(new THREE.Vector3()), g.boundingBox.getSize(new THREE.Vector3()).length() / 2);
  g.userData = { minX: pos[0], maxX: pos[(cols - 1) * 3], minZ: pos[2], maxZ: pos[(rows - 1) * cols * 3 + 2] };
  return g;
}
const clampI = (v, n) => Math.max(0, Math.min(n - 1, v));

// One terrain look for the map and the backdrop: beaches, rainforest, ridges, reef-coloured shallows.
export function terrainMaterial({ metresPerUnit, polygonOffset = false }) {
  return new THREE.ShaderMaterial({
    polygonOffset, polygonOffsetFactor: polygonOffset ? 2 : 0, polygonOffsetUnits: polygonOffset ? 8 : 0,
    uniforms: {
      uExag: { value: 1 }, uSeaDrop: { value: 0 }, uTime: { value: 0 }, uSun: { value: SUN },
      uHaze: { value: new THREE.Color('#D6E4E4') }, uFogDensity: { value: 0 },
      uHole: { value: new THREE.Vector4(1, -1, 1, -1) },   // minX, maxX, minZ, maxZ: dip this area (detail mesh covers it)
      uMPU: { value: metresPerUnit },
    },
    vertexShader: /* glsl */`
      attribute float h; attribute float shade;
      uniform float uExag, uSeaDrop, uMPU; uniform vec4 uHole;
      varying float vH; varying float vShade; varying vec3 vW; varying vec3 vN;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec3 p = position;
        p.y = h > 0. ? h * .001 * uExag : -uSeaDrop;          // mesh is in km; heights are metres
        if (p.x > uHole.x && p.x < uHole.y && p.z > uHole.z && p.z < uHole.w) p.y -= 6.;
        vec3 n = h > 0. ? normalize(vec3(normal.x * uExag, normal.y, normal.z * uExag)) : vec3(0., 1., 0.);
        vec4 w = modelMatrix * vec4(p, 1.);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vH = h; vShade = shade;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uHaze; uniform float uFogDensity, uTime, uMPU;
      varying float vH; varying float vShade; varying vec3 vW; varying vec3 vN;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${GLSL_NOISE}
      ${SKY_GLSL}
      vec3 landColour(float h, float slope, vec2 m) {
        float n = fbm(m / 900.);
        vec3 c = ${L('#E2D3A4')};                                            // beach
        c = mix(c, ${L('#86A85C')}, smoothstep(2., 12., h));                 // coastal scrub and gardens
        c = mix(c, ${L('#3F7C44')}, smoothstep(25., 160., h + n * 60.));     // lowland rainforest
        c = mix(c, ${L('#2A5E38')}, smoothstep(350., 900., h));              // hill forest
        c = mix(c, ${L('#4F6A4C')}, smoothstep(1500., 2200., h));            // cloud forest on the high ridges
        c = mix(c, ${L('#6B6A52')}, smoothstep(.45, .8, slope));             // steep rock
        return c * (.86 + n * .3);
      }
      vec3 seaColour(float d) {
        float t = log(d + 1.);
        vec3 c = ${L('#CFF1E2')};
        c = mix(c, ${L('#7ADBCB')}, smoothstep(.3, 1.6, t));    // reef flats
        c = mix(c, ${L('#2AAFBC')}, smoothstep(1.6, 3.0, t));   // lagoons
        c = mix(c, ${L('#1A80A6')}, smoothstep(3.0, 4.6, t));   // reef edge
        c = mix(c, ${L('#0F5A88')}, smoothstep(4.6, 6.4, t));
        c = mix(c, ${L('#0A3D69')}, smoothstep(6.4, 8.0, t));   // open ocean
        return c;
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        vec2 m = vW.xz * uMPU;                 // position in metres, for noise
        vec3 col;
        if (vH > 0.) {
          float slope = 1. - vN.y;
          col = landColour(vH, slope, m);
          float diff = max(dot(vN, uSun), 0.);
          col *= .32 + .95 * diff * mix(.3, 1., vShade);
          col += ${L('#9FC4D6')} * .06 * vN.y;   // sky fill on flat ground
        } else {
          float d = -vH;
          col = seaColour(d) * (.82 + .25 * max(dot(vec3(0,1,0), uSun), 0.));
          // Gentle ripples that only show up close; far away the sea is smooth colour.
          float nearMetres = dist * uMPU;
          float rip = 1. - smoothstep(200., 6000., nearMetres);
          vec2 q = m * .03 + uTime * vec2(.05, .03);
          vec3 n = normalize(vec3((fbm(q) - .47) * .22 * rip, 1., (fbm(q + 7.3) - .47) * .22 * rip));
          vec3 R = reflect(-V, n); R.y = abs(R.y);
          float F = .02 + .98 * pow(1. - max(dot(n, V), 0.), 5.);
          col = mix(col, skyColour(R, uSun), F * .85);
          float sd = max(dot(R, uSun), 0.);
          col += vec3(1., .93, .8) * (pow(sd, 700.) * 4. + pow(sd, 40.) * .12);
          // Surf along the coast and the reef edge.
          float foam = smoothstep(1.8, 0., d) * (.55 + .45 * sin(uTime * 1.3 + fbm(m / 60.) * 9.));
          col = mix(col, ${L('#F4F7F4')}, foam * .55);
        }
        float f = 1. - exp(-dist * uFogDensity);
        col = mix(col, uHaze, f);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
