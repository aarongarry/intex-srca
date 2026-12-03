// The Solomon Islands terrain for the 3D home page. The data comes from
// public/assets/terrain/*.bin.gz, built by scripts/build-terrain.js from AWS Terrain Tiles
// (land heights, and the sea's depth, which colours the water in the aerial view).
// World units are kilometres: x = east, z = south, y = up, origin in the sea about 4.5 km north
// of Honiara (the same point is the origin, in metres, of the underwater scene).
import * as THREE from 'three';
import { GLSL_NOISE, L, SUN } from './util.js';

// Fetch and unpack one terrain file: "SRCT" | header length | JSON header | heights | shade | drop.
export async function loadTerrain(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  // The file is gzipped on disk; the browser unzips it (DecompressionStream is checked in quality.js).
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(buf);
  if (String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3)) !== 'SRCT') throw new Error('bad terrain file');
  const hl = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  let off = 8 + hl; off += (4 - (off % 4)) % 4;
  const n = head.cols * head.rows;
  return { ...head, heights: new Int16Array(buf, off, n), shade: new Uint8Array(buf, off + n * 2, n), drop: new Uint8Array(buf, off + n * 3, n) };
}

// Build a mesh of the land in a terrain grid. Only cells with land (or, with shadows, an island's
// soft shadow from the beige-page look) get triangles: the sea is drawn separately (the map's sea
// below, the sea scene's own water). Heights stay in an attribute; the shader raises the land, so
// exaggeration can change per frame.
export function terrainGeometry(t, { stride = 1, shadows = true } = {}) {
  const cols = Math.floor((t.cols - 1) / stride) + 1, rows = Math.floor((t.rows - 1) / stride) + 1;
  const cell = t.cell * stride, N = cols * rows;
  const src = (i, j) => Math.min(t.rows - 1, j * stride) * t.cols + Math.min(t.cols - 1, i * stride);
  const H = (i, j) => t.heights[src(Math.max(0, Math.min(cols - 1, i)), Math.max(0, Math.min(rows - 1, j)))];
  const pos = new Float32Array(N * 3), hs = new Float32Array(N), nor = new Float32Array(N * 3), shade = new Float32Array(N), drop = new Float32Array(N);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, s = src(i, j);
    pos[k * 3] = t.x0 + i * cell; pos[k * 3 + 2] = t.z0 + j * cell;
    // Sea points keep a little of their depth (down to 4 m): the coast is drawn where the height
    // crosses sea level between points, and with the sea at exactly 0 it would hug the grid lines
    // in stair steps (hidden on the old beige page, plain against blue water).
    hs[k] = Math.max(-4, t.heights[s]);
    shade[k] = t.shade[s] / 255;
    drop[k] = shadows ? t.drop[s] / 255 : 0;
    // Normal of the real (un-exaggerated) land; the shader rescales it for the exaggeration.
    const dx = (Math.max(0, H(i + 1, j)) - Math.max(0, H(i - 1, j))) / 1000 / (2 * cell), dz = (Math.max(0, H(i, j + 1)) - Math.max(0, H(i, j - 1))) / 1000 / (2 * cell);
    const n = Math.hypot(dx, 1, dz);
    nor[k * 3] = -dx / n; nor[k * 3 + 1] = 1 / n; nor[k * 3 + 2] = -dz / n;
  }
  const keep = k => hs[k] > 0.5 || drop[k] > 0.004;
  const idx = [];
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    if (keep(a) || keep(b) || keep(c) || keep(d)) idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('h', new THREE.BufferAttribute(hs, 1));
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  g.setAttribute('drop', new THREE.BufferAttribute(drop, 1));
  g.setIndex(idx);
  const minX = t.x0, maxX = t.x0 + (cols - 1) * cell, minZ = t.z0, maxZ = t.z0 + (rows - 1) * cell;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((minX + maxX) / 2, 1, (minZ + maxZ) / 2), Math.hypot(maxX - minX, maxZ - minZ) / 2 + 3);
  g.userData = { minX, maxX, minZ, maxZ, cell };
  return g;
}

// A sample of land points (for framing the islands on screen).
export function landPoints(t, every = 6) {
  const pts = [];
  for (let j = 0; j < t.rows; j += every) for (let i = 0; i < t.cols; i += every) {
    if (t.heights[j * t.cols + i] > 20) pts.push(new THREE.Vector3(t.x0 + i * t.cell, 0, t.z0 + j * t.cell));
  }
  return pts;
}

const LAND_GLSL = /* glsl */`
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
`;

// The haze far land and sea fade into in the aerial view: a pale sky blue.
export const MAP_HAZE = '#DCE8EA';

/*
  Two looks from one shader (both draw only the land; the sea is drawn by the scene):
  - 'map': the islands seen from high above, over the sea (map-scene.js draws the water under them).
    Not tone mapped, like the rest of the aerial view, so its colours come out as written.
  - 'backdrop': Guadalcanal seen from the sea. Sea cells sink below the water; far land fades
    into the sky haze; tone mapped like the rest of the underwater scene.
*/
export function terrainMaterial(mode) {
  const map = mode === 'map';
  return new THREE.ShaderMaterial({
    toneMapped: !map,
    polygonOffset: map, polygonOffsetFactor: map ? 2 : 0, polygonOffsetUnits: map ? 8 : 0,
    uniforms: {
      uExag: { value: 1 }, uSeaDrop: { value: map ? 0 : .06 }, uSun: { value: SUN },
      uHaze: { value: new THREE.Color(map ? MAP_HAZE : '#D6E4E4') }, uHazeDensity: { value: 0 },
      uHole: { value: new THREE.Vector4(1, -1, 1, -1) },   // minX, maxX, minZ, maxZ: leave this area out (a sharper mesh covers it)
      uMPU: { value: map ? 1000 : 1 },                     // metres per world unit, for noise scale
      uFade: { value: 1 },
      uCoast: { value: 8 },                                // coastline roughening in metres (coarse map only)
    },
    transparent: !map, depthWrite: true,
    vertexShader: /* glsl */`
      attribute float h; attribute float shade; attribute float drop;
      uniform float uExag, uSeaDrop;
      varying float vH; varying float vShade; varying float vDrop; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 p = position;
        p.y = h > .5 ? h * .001 * uExag : -uSeaDrop;      // the mesh is in km; heights are metres
        vec3 n = h > .5 ? normalize(vec3(normal.x * uExag, normal.y, normal.z * uExag)) : vec3(0., 1., 0.);
        vec4 w = modelMatrix * vec4(p, 1.);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vH = h; vShade = shade; vDrop = drop;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uHaze; uniform float uHazeDensity, uMPU, uFade, uCoast; uniform vec4 uHole;
      varying float vH; varying float vShade; varying float vDrop; varying vec3 vW; varying vec3 vN;
      ${GLSL_NOISE}
      ${LAND_GLSL}
      void main() {
        if (vW.x > uHole.x && vW.x < uHole.y && vW.z > uHole.z && vW.z < uHole.w) discard;
        float dist = length(cameraPosition - vW);
        vec3 col;
        // A little noise along the coast breaks up the straight triangle edges of the coarse map.
        float coastNoise = (fbm(vW.xz * uMPU / 700.) - .5) * uCoast * (1. - smoothstep(0., 12., vH));
        if (vH + coastNoise > .35) {
          float slope = 1. - vN.y;
          col = landColour(vH, slope, vW.xz * uMPU);
          float diff = max(dot(vN, uSun), 0.);
          col *= .36 + .9 * diff * mix(.35, 1., vShade);
          col += ${L('#A8C4CE')} * .05 * vN.y;
        } else discard;   // the sea: the water below shows through
        float f = 1. - exp(-dist * uHazeDensity);
        col = mix(col, uHaze, f);
        gl_FragColor = vec4(col, ${map ? '1.' : 'uFade'});
        ${map ? '' : '#include <tonemapping_fragment>'}
        #include <colorspace_fragment>
      }`,
  });
}

// The sea's depth as a texture for the aerial view's water (map-scene.js). One byte per point, on a
// log scale (fine steps in the shallows, where the colour changes most); land reads as 0 m deep.
// box: where it sits in the world (x, z of its corner, and 1 / its width and depth in km).
export const SEA_DEPTH_MAX = 9000;
export function seaDepthTexture(t) {
  const n = t.cols * t.rows, px = new Uint8Array(n), k = 255 / Math.log(1 + SEA_DEPTH_MAX);
  for (let i = 0; i < n; i++) px[i] = Math.round(Math.log(1 + Math.max(0, -t.heights[i])) * k);
  const texture = new THREE.DataTexture(px, t.cols, t.rows, THREE.RedFormat, THREE.UnsignedByteType);
  texture.unpackAlignment = 1;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const box = new THREE.Vector4(t.x0 - t.cell / 2, t.z0 - t.cell / 2, 1 / (t.cols * t.cell), 1 / (t.rows * t.cell));
  return { texture, box };
}
