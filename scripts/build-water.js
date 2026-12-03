#!/usr/bin/env node
/*
  Bakes the "ocean wave" model into the textures the 3D home page uses for all of its water
  (the surface off Honiara, the underside seen on the dive, and the sea in the aerial view).

    node scripts/build-water.js <folder with the model's scene.gltf, scene.bin and textures/>

  Source: "ocean wave" by Andrea Marziano (https://sketchfab.com/3d-models/ocean-wave-f86f444dc7cc4458a0140f05a03c5896),
  CC BY 4.0, credited in the home page footer. It's a square of choppy sea (a 201 x 201 grid of points)
  animated by 20 wave shapes played in turn, one every 0.2 s. What this script changes (the licence
  asks us to say so):
    - The square is made to repeat without seams, so it can be laid edge to edge across the whole sea:
      a band along each edge is cross-faded with the waves just past the opposite edge (the repeating
      square is 160 points across instead of 201).
    - The loop is made smooth: the model jumps from its last shape back to its first, so the loop is
      13 shapes long and its first 7 are cross-faded with the 7 that come after it (2.6 s at the
      model's speed; the page plays it slower for bigger waves).
    - Each shape is stored as pictures the graphics card can read: how far every point moves
      (public/assets/3d/water/water-disp.webp) and which way the surface faces there, plus where the
      waves fold over into white water (water-normal.webp); both lossless, so every value is kept
      exactly. The model's colour photo becomes a small repeating detail picture (water-detail.webp).
  Only Node's own modules and sharp (installed with gltf-transform) are used.
*/
"use strict";
const fs = require("fs");
const path = require("path");

const SRC = process.argv[2];
if (!SRC) { console.error("usage: node scripts/build-water.js <ocean_wave folder>"); process.exit(1); }
const OUT = path.join(__dirname, "../public/assets/3d/water");
// sharp comes with the gltf-transform command-line tool (npm -g), so the project itself needs no image library.
const sharpPath = require("child_process").execSync("find ~/.npm-global/lib/node_modules/@gltf-transform -maxdepth 4 -type d -name sharp | head -1").toString().trim();
const sharp = require(sharpPath);

/* ---------------- read the model */
const g = JSON.parse(fs.readFileSync(path.join(SRC, "scene.gltf"), "utf8"));
const bin = fs.readFileSync(path.join(SRC, "scene.bin"));
function accessor(i) {
  const a = g.accessors[i], bv = g.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || 4 * n;
  const out = new Float32Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = bin.readFloatLE(off + k * stride + c * 4);
  return out;
}
const prim = g.meshes[0].primitives[0];
const pos = accessor(prim.attributes.POSITION), uv = accessor(prim.attributes.TEXCOORD_0);
const targets = prim.targets.map((t) => accessor(t.POSITION));
const F0 = targets.length;                    // 20 shapes in the model
const FRAME_S = 0.2;                          // the model shows a new shape every 0.2 s (its keyframes peak 6 apart, at 30 a second)

// The model's own axes: x and y across the square, z up. Each point's place on the grid comes from its UV.
const G = 201, LAST = G - 1;
const cell = new Int32Array(G * G).fill(-1);
for (let i = 0; i < uv.length / 2; i++) cell[Math.round(uv[i * 2 + 1] * LAST) * G + Math.round(uv[i * 2] * LAST)] = i;
if (cell.includes(-1)) throw new Error("the model's grid has gaps");
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (let i = 0; i < pos.length / 3; i++) { minX = Math.min(minX, pos[i * 3]); maxX = Math.max(maxX, pos[i * 3]); minY = Math.min(minY, pos[i * 3 + 1]); maxY = Math.max(maxY, pos[i * 3 + 1]); }
const STEP = ((maxX - minX) + (maxY - minY)) / 2 / LAST;   // model units between grid points

// One shape as movement from a flat grid: [dx, dy, dz] for each of the 201 x 201 points.
function shape(f) {
  const d = new Float32Array(G * G * 3), t = targets[f];
  for (let v = 0; v < G; v++) for (let u = 0; u < G; u++) {
    const i = cell[v * G + u], k = (v * G + u) * 3;
    d[k] = pos[i * 3] + t[i * 3] - (minX + u * STEP);
    d[k + 1] = pos[i * 3 + 1] + t[i * 3 + 1] - (minY + v * STEP);
    d[k + 2] = pos[i * 3 + 2] + t[i * 3 + 2];
  }
  return d;
}
let frames = Array.from({ length: F0 }, (_, f) => shape(f));
// Centre the heights on 0 (the model's sea sits about 8 units below its origin).
let zMean = 0;
for (const d of frames) for (let k = 2; k < d.length; k += 3) zMean += d[k];
zMean /= F0 * G * G;
for (const d of frames) for (let k = 2; k < d.length; k += 3) d[k] -= zMean;

/* ---------------- helpers */
const S = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
// How alike two sets of numbers are (1 = the same pattern, 0 = unrelated), used to keep the waves'
// height when two of them are blended (two unrelated patterns averaged would come out flatter).
function corr(a, b) {
  let ab = 0, aa = 0, bb = 0;
  for (let k = 0; k < a.length; k++) { ab += a[k] * b[k]; aa += a[k] * a[k]; bb += b[k] * b[k]; }
  return ab / Math.sqrt(aa * bb);
}
const keep = (t, rho) => 1 / Math.sqrt(t * t + (1 - t) * (1 - t) + 2 * t * (1 - t) * rho);

/* ---------------- seamless in space */
// Repeating square of M points with an m-point cross-fade: point s < m mixes the model's point s with
// point s + M (the waves just past the far edge), so the last point (M - 1) runs straight on into the
// first. Done across (u), then down (v).
const M = 160, m = G - M;
function tileAxis(d, w, h, alongU) {
  const ow = alongU ? M : w, oh = alongU ? h : M, out = new Float32Array(ow * oh * 3);
  for (let v = 0; v < oh; v++) for (let u = 0; u < ow; u++) {
    const s = alongU ? u : v, t = s < m ? S(s / m) : 1;
    const k = (v * w + u) * 3, k2 = alongU ? (v * w + u + M) * 3 : ((v + M) * w + u) * 3, o = (v * ow + u) * 3;
    const n = s < m ? keep(t, 0) : 1;
    for (let c = 0; c < 3; c++) out[o + c] = s < m ? (t * d[k + c] + (1 - t) * d[k2 + c]) * n : d[k + c];
  }
  return out;
}
frames = frames.map((d) => tileAxis(tileAxis(d, G, G, true), M, G, false));

/* ---------------- a smooth loop */
// The model's shapes don't come back round to the first one (the last is about as unlike the first as
// shapes three apart). Its main wave repeats about every 6.5 shapes, so the loop keeps 13 (two of those)
// and the first 7 are cross-faded with the 7 that follow the 13th: the 13th runs straight on into the first.
const L = 13, k = F0 - L;
const stepCorr = frames.slice(0, -1).reduce((s, d, f) => s + corr(d, frames[f + 1]), 0) / (F0 - 1);
let pairCorr = 0;
frames = frames.slice(0, L).map((d, f) => {
  if (f >= k) return d;
  const t = S((f + 1) / (k + 1)), o = frames[f + L], rho = corr(d, o), n = keep(t, rho), out = new Float32Array(d.length);
  pairCorr += rho / k;
  for (let i = 0; i < d.length; i++) out[i] = (t * d[i] + (1 - t) * o[i]) * n;
  return out;
});
const F = frames.length;

/* ---------------- normals and white water */
// Which way the surface faces (from the moved grid, wrapping round), and where it folds over: where the
// sideways movement squeezes the surface together (the "Jacobian" falls), crests break into white water.
function faces(d) {
  const nrm = new Float32Array(M * M * 3), jac = new Float32Array(M * M);
  const at = (u, v, c) => d[(((v + M) % M) * M + ((u + M) % M)) * 3 + c];
  for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) {
    const P = (uu, vv) => [uu * STEP + at(uu, vv, 0), vv * STEP + at(uu, vv, 1), at(uu, vv, 2)];
    const a = P(u + 1, v), b = P(u - 1, v), c = P(u, v + 1), e = P(u, v - 1);
    const tu = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], tv = [c[0] - e[0], c[1] - e[1], c[2] - e[2]];
    let nx = tu[1] * tv[2] - tu[2] * tv[1], ny = tu[2] * tv[0] - tu[0] * tv[2], nz = tu[0] * tv[1] - tu[1] * tv[0];
    const l = Math.hypot(nx, ny, nz) || 1; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const k = v * M + u; nrm[k * 3] = nx / l; nrm[k * 3 + 1] = ny / l; nrm[k * 3 + 2] = nz / l;
    jac[k] = (tu[0] * tv[1] - tu[1] * tv[0]) / (4 * STEP * STEP);   // 1 = untouched, < 1 squeezed, < 0 folded
  }
  return { nrm, jac };
}
const faced = frames.map(faces);
const allJ = Float32Array.from(faced.flatMap((f) => Array.from(f.jac))).sort();
const pct = (p) => allJ[Math.floor(p * (allJ.length - 1))];
const J_FOAM = pct(0.02), J_CLEAR = pct(0.14);   // the most squeezed 2% is fully white; it fades out by the 14% mark

/* ---------------- numbers for the page */
let Hs = 0, V = 0, rms = 0;
for (const d of frames) for (let k = 0; k < d.length; k += 3) { Hs = Math.max(Hs, Math.abs(d[k]), Math.abs(d[k + 1])); V = Math.max(V, Math.abs(d[k + 2])); rms += d[k + 2] * d[k + 2]; }
rms = Math.sqrt(rms / (F * M * M));
Hs = Math.ceil(Hs * 10) / 10; V = Math.ceil(V * 10) / 10;
// Typical wave length: twice the average distance between up- and down-crossings of the mean level.
let crossings = 0;
for (const d of frames) for (let v = 0; v < M; v += 8) for (let u = 0; u < M; u++) if (Math.sign(d[(v * M + u) * 3 + 2]) !== Math.sign(d[(v * M + (u + 1) % M) * 3 + 2])) crossings++;
const wavelength = 2 * (F * (M / 8) * M) / crossings * STEP;

/* ---------------- write the pictures: each shape is a 160 x 160 square, stacked top to bottom (21 tall) */
// water-disp.webp:   R = sideways x, G = up, B = sideways z   (page axes: x east, y up, z south;
//                    the model's own y becomes the page's z)
// water-normal.webp: R = facing x, G = facing z, B = white water (the up part is rebuilt on the page)
const b8 = (x) => Math.max(0, Math.min(255, Math.round(127.5 + x * 127.5)));
const disp = Buffer.alloc(M * M * F * 3), nrm = Buffer.alloc(M * M * F * 3);
frames.forEach((d, f) => {
  const { nrm: n, jac } = faced[f];
  for (let k = 0; k < M * M; k++) {
    const p = (f * M * M + k) * 3;
    disp[p] = b8(d[k * 3] / Hs); disp[p + 1] = b8(d[k * 3 + 2] / V); disp[p + 2] = b8(d[k * 3 + 1] / Hs);
    nrm[p] = b8(n[k * 3]); nrm[p + 1] = b8(n[k * 3 + 1]);
    nrm[p + 2] = Math.round(255 * S((J_CLEAR - jac[k]) / (J_CLEAR - J_FOAM)));
  }
});

/* ---------------- the colour photo as a repeating detail picture */
// The same cross-fade as the waves, in the photo's own pixels; then its light-to-dark slope is taken
// out (each pixel divided by a heavily blurred copy), so repeats don't show as a brightness pattern.
async function detail(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, T = Math.round(W * M / G), mm = W - T;   // the same split as the waves, in photo pixels
  const src = Float32Array.from(data);
  const fade = (d, w, h, alongU) => {
    const ow = alongU ? T : w, oh = alongU ? h : T, out = new Float32Array(ow * oh * 3);
    for (let v = 0; v < oh; v++) for (let u = 0; u < ow; u++) {
      const s = alongU ? u : v, t = s < mm ? S(s / mm) : 1;
      const k = (v * w + u) * 3, k2 = alongU ? (v * w + u + T) * 3 : ((v + T) * w + u) * 3, o = (v * ow + u) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = s < mm ? t * d[k + c] + (1 - t) * d[k2 + c] : d[k + c];
    }
    return out;
  };
  const tile = fade(fade(src, W, info.height, true), T, info.height, false);
  // Blur with wrap-around (three box blurs), radius about a tenth of the tile.
  const r = Math.round(T / 10), blur = Float32Array.from(tile), tmp = new Float32Array(tile.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let v = 0; v < T; v++) for (let c = 0; c < 3; c++) {
      let acc = 0; for (let i = -r; i <= r; i++) acc += blur[(v * T + ((i + T) % T)) * 3 + c];
      for (let u = 0; u < T; u++) { tmp[(v * T + u) * 3 + c] = acc / (2 * r + 1); acc += blur[(v * T + ((u + r + 1) % T)) * 3 + c] - blur[(v * T + ((u - r + T) % T)) * 3 + c]; }
    }
    for (let u = 0; u < T; u++) for (let c = 0; c < 3; c++) {
      let acc = 0; for (let i = -r; i <= r; i++) acc += tmp[(((i + T) % T) * T + u) * 3 + c];
      for (let v = 0; v < T; v++) { blur[(v * T + u) * 3 + c] = acc / (2 * r + 1); acc += tmp[(((v + r + 1) % T) * T + u) * 3 + c] - tmp[(((v - r + T) % T) * T + u) * 3 + c]; }
    }
  }
  const mean = [0, 0, 0];
  for (let k = 0; k < T * T; k++) for (let c = 0; c < 3; c++) mean[c] += tile[k * 3 + c] / (T * T);
  const out = Buffer.alloc(T * T * 3);
  for (let k = 0; k < T * T; k++) for (let c = 0; c < 3; c++) out[k * 3 + c] = Math.max(0, Math.min(255, Math.round(tile[k * 3 + c] / Math.max(4, blur[k * 3 + c]) * mean[c])));
  await sharp(out, { raw: { width: T, height: T, channels: 3 } }).resize(512, 512).webp({ quality: 90 }).toFile(path.join(OUT, "water-detail.webp"));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of ["water-disp.png", "water-normal.png", "water-color.webp"]) fs.rmSync(path.join(OUT, f), { force: true });   // older outputs
  await sharp(disp, { raw: { width: M, height: M * F, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(path.join(OUT, "water-disp.webp"));
  await sharp(nrm, { raw: { width: M, height: M * F, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(path.join(OUT, "water-normal.webp"));
  const photo = fs.readdirSync(path.join(SRC, "textures")).find((f) => /basecolor/i.test(f));
  if (photo) await detail(path.join(SRC, "textures", photo));
  const meta = {
    frames: F, size: M, frameSeconds: FRAME_S,
    tile: +(M * STEP).toFixed(3),          // model units across one repeat
    sideways: Hs, up: V,                   // the pictures store -1..1 of these (model units)
    stepCorr: +stepCorr.toFixed(3),        // how alike neighbouring shapes are (for blending between them)
    rmsHeight: +rms.toFixed(3), wavelength: +wavelength.toFixed(2),
    source: "\"ocean wave\" by Andrea Marziano, CC BY 4.0: https://sketchfab.com/3d-models/ocean-wave-f86f444dc7cc4458a0140f05a03c5896",
  };
  fs.writeFileSync(path.join(OUT, "water.json"), JSON.stringify(meta, null, 1) + "\n");
  for (const f of fs.readdirSync(OUT)) console.log(f.padEnd(18), (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + " KB");
  console.log(meta, { pairCorr: +pairCorr.toFixed(3), J_FOAM: +J_FOAM.toFixed(3), J_CLEAR: +J_CLEAR.toFixed(3) });
})().catch((e) => { console.error(e); process.exit(1); });
