#!/usr/bin/env node
/*
  Builds the terrain files for the 3D home page from AWS Terrain Tiles (Terrarium PNGs,
  public data: https://registry.opendata.aws/terrain-tiles/ — the site credits it in the footer).

    node scripts/build-terrain.js

  Writes public/assets/terrain/solomons.bin.gz (the whole island chain) and honiara.bin.gz
  (the north Guadalcanal coast, sharper, for the close-up). Each file holds, for a grid of points:
    - land height in metres (16-bit; the sea is 0, because the home page starts with no water),
    - sun shading (8-bit; ridges shadow the valleys behind them),
    - a soft "drop shadow" on the page around each island (8-bit; lifts the islands off the beige).
  Doing the shading here instead of in the browser saves phones about a second of work.

  Uses only Node's own modules (https, zlib, fs): the PNG decoding is done by hand below, so the
  project needs no image library. Tiles are cached in previews/islands3d/tiles/ (git-ignored),
  the same folder the standalone preview reads, so a rebuild doesn't download them again.
*/
"use strict";
const fs = require("fs");
const path = require("path");
const https = require("https");
const zlib = require("zlib");

const ROOT = path.join(__dirname, "..");
const CACHE = path.join(ROOT, "previews/islands3d/tiles");
const OUT = path.join(ROOT, "public/assets/terrain");

// Must match public/js/home3d/terrain.js: the world is in kilometres, x = east, z = south,
// with the origin in the sea about 4.5 km north of Honiara's waterfront.
const TILE = 256;
const REF_LAT = -9.4;
const KM_PER_PX8 = 156.543 * Math.cos((REF_LAT * Math.PI) / 180) / TILE;
const ORIGIN = { lon: 159.955, lat: -9.39 };
const lonToPx = (lon, z) => ((lon + 180) / 360) * TILE * 2 ** z;
const latToPx = (lat, z) => ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * TILE * 2 ** z;
const OX8 = lonToPx(ORIGIN.lon, 8), OY8 = latToPx(ORIGIN.lat, 8);
// The sun: west-south-west, about 33 degrees up (same vector as the client's SUN).
const SUN = (() => { const v = [-0.7, 0.55, 0.3]; const n = Math.hypot(...v); return v.map((c) => c / n); })();

const AREAS = [
  // The map's north-west corner also catches Bougainville, which is part of Papua New Guinea.
  // The home page labels this map "The Solomon Islands", so that landmass is removed: it's
  // flood-filled from a point on it (Arawa), which leaves the nearby Shortland Islands (part of
  // the Solomon Islands, across a 9 km strait) untouched.
  { name: "solomons", z: 8, x: [238, 243], y: [132, 136], step: 2, shadowExag: 2.2, remove: [{ lon: 155.55, lat: -6.22 }] },
  { name: "honiara", z: 11, x: [1932, 1936], y: [1076, 1079], step: 2, shadowExag: 1.6 },
];
const pxToLon = (px, z) => (px / (TILE * 2 ** z)) * 360 - 180;
const pxToLat = (py, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / (TILE * 2 ** z)))) * 180) / Math.PI;

/* ---------------- download (with cache) */
function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`${url}: HTTP ${res.statusCode}`)); }
      const parts = [];
      res.on("data", (c) => parts.push(c));
      res.on("end", () => resolve(Buffer.concat(parts)));
    }).on("error", reject);
  });
}
async function tile(z, x, y) {
  const file = path.join(CACHE, `${z}-${x}-${y}.png`);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
  const buf = await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, buf);
  return buf;
}

/* ---------------- a minimal PNG decoder (8-bit RGB/RGBA, not interlaced: what the tiles use) */
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let off = 8, width = 0, height = 0, bpp = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      const depth = data[8], colour = data[9], interlace = data[12];
      if (depth !== 8 || interlace !== 0 || (colour !== 2 && colour !== 6)) throw new Error(`unsupported PNG (depth ${depth}, colour ${colour})`);
      bpp = colour === 6 ? 4 : 3;
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp, out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[dst + i - bpp] : 0;              // left
      const b = y > 0 ? out[dst - stride + i] : 0;               // up
      const c = i >= bpp && y > 0 ? out[dst - stride + i - bpp] : 0; // up-left
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + i] = v & 255;
    }
  }
  return { width, height, bpp, px: out };
}

/* ---------------- build one area */
async function build(area) {
  const tx = area.x[1] - area.x[0] + 1, ty = area.y[1] - area.y[0] + 1;
  const W = tx * TILE, H = ty * TILE;
  const metres = new Float32Array(W * H);
  for (let x = area.x[0]; x <= area.x[1]; x++) for (let y = area.y[0]; y <= area.y[1]; y++) {
    const png = decodePng(await tile(area.z, x, y));
    const ox = (x - area.x[0]) * TILE, oy = (y - area.y[0]) * TILE;
    for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
      const k = (j * TILE + i) * png.bpp;
      // Terrarium encoding: height = R * 256 + G + B / 256 - 32768. Below sea level counts as 0.
      const h = png.px[k] * 256 + png.px[k + 1] + png.px[k + 2] / 256 - 32768;
      metres[(oy + j) * W + ox + i] = Math.max(0, h);
    }
  }
  // Average each step x step block (smoother coasts than picking single pixels).
  const s = area.step, cols = Math.floor(W / s), rows = Math.floor(H / s);
  const h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let sum = 0;
    for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) sum += metres[(j * s + b) * W + i * s + a];
    h[j * cols + i] = sum / (s * s);
  }
  const scale = 2 ** (area.z - 8);                     // zoom-z pixels per zoom-8 pixel
  const cell = (KM_PER_PX8 * s) / scale;                // km between grid points
  const x0 = ((area.x[0] * TILE + s / 2) / scale - OX8) * KM_PER_PX8;
  const z0 = ((area.y[0] * TILE + s / 2) / scale - OY8) * KM_PER_PX8;

  // Remove whole landmasses that aren't part of the Solomon Islands (see AREAS).
  for (const seed of area.remove || []) {
    const gi = Math.round((lonToPx(seed.lon, area.z) - area.x[0] * TILE) / s);
    const gj = Math.round((latToPx(seed.lat, area.z) - area.y[0] * TILE) / s);
    const stack = [gj * cols + gi];
    let removed = 0;
    while (stack.length) {
      const k = stack.pop();
      if (h[k] <= 0.5) continue;
      h[k] = 0; removed++;
      const i = k % cols, j = (k - i) / cols;
      if (i > 0) stack.push(k - 1); if (i < cols - 1) stack.push(k + 1);
      if (j > 0) stack.push(k - cols); if (j < rows - 1) stack.push(k + cols);
    }
    const lon = pxToLon(gi * s + area.x[0] * TILE, area.z).toFixed(2), lat = pxToLat(gj * s + area.y[0] * TILE, area.z).toFixed(2);
    console.log(`  removed ${removed} land points connected to ${lon}, ${lat}`);
  }

  // Sun shading: march toward the sun from each point; a ridge in the way puts it in shadow.
  const sh = Math.hypot(SUN[0], SUN[2]), tanE = SUN[1] / sh, dI = SUN[0] / sh, dJ = SUN[2] / sh;
  const shade = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const h0 = (h[j * cols + i] / 1000) * area.shadowExag;
    let occ = 0;
    for (let k = 1; k <= 60; k++) {
      const ii = Math.round(i + dI * k * 1.5), jj = Math.round(j + dJ * k * 1.5);
      if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) break;
      const ray = h0 + k * 1.5 * cell * tanE;
      occ = Math.max(occ, (h[jj * cols + ii] / 1000) * area.shadowExag - ray);
      if (ray > 3.2) break;
    }
    shade[j * cols + i] = Math.round(255 * (1 - Math.min(1, occ / 0.12)));
  }

  // Drop shadow on the page: the land shape, nudged down and to the right (light from the
  // upper left, like a sheet of paper), then blurred into a soft edge.
  const land = new Float32Array(cols * rows);
  const shiftKm = 1.6, dx = Math.round(shiftKm / cell), dz = Math.round(shiftKm / cell);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const si = i - dx, sj = j - dz;
    land[j * cols + i] = si >= 0 && sj >= 0 && h[sj * cols + si] > 0.5 ? 1 : 0;
  }
  const blurKm = 3.2, r = Math.max(1, Math.round(blurKm / cell));
  const tmp = new Float32Array(cols * rows);
  for (let pass = 0; pass < 3; pass++) { // three box blurs ≈ a Gaussian
    for (let j = 0; j < rows; j++) { let acc = 0; for (let i = -r; i < cols + r; i++) {
      if (i + r < cols) acc += land[j * cols + Math.min(cols - 1, Math.max(0, i + r))];
      if (i - r - 1 >= 0) acc -= land[j * cols + i - r - 1];
      if (i >= 0 && i < cols) tmp[j * cols + i] = acc / (2 * r + 1);
    } }
    for (let i = 0; i < cols; i++) { let acc = 0; for (let j = -r; j < rows + r; j++) {
      if (j + r < rows) acc += tmp[Math.min(rows - 1, j + r) * cols + i];
      if (j - r - 1 >= 0) acc -= tmp[(j - r - 1) * cols + i];
      if (j >= 0 && j < rows) land[j * cols + i] = acc / (2 * r + 1);
    } }
  }
  const drop = new Uint8Array(cols * rows);
  for (let k = 0; k < drop.length; k++) drop[k] = Math.round(255 * Math.min(1, land[k]));

  // File: "SRCT" | uint32 header length | JSON header | padding to 4 | int16 heights | uint8 shade | uint8 drop
  const header = Buffer.from(JSON.stringify({ cols, rows, x0, z0, cell, zoom: area.z, sun: SUN,
    source: "AWS Terrain Tiles (Terrarium): https://registry.opendata.aws/terrain-tiles/" }));
  const headLen = 8 + header.length, pad = (4 - (headLen % 4)) % 4;
  const heights = Buffer.alloc(cols * rows * 2);
  for (let k = 0; k < cols * rows; k++) heights.writeInt16LE(Math.min(32767, Math.round(h[k])), k * 2);
  const file = Buffer.concat([Buffer.from("SRCT"), Buffer.from(new Uint32Array([header.length]).buffer), header,
    Buffer.alloc(pad), heights, Buffer.from(shade.buffer), Buffer.from(drop.buffer)]);
  const gz = zlib.gzipSync(file, { level: 9 });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${area.name}.bin.gz`), gz);
  console.log(`${area.name}: ${cols}x${rows} points, ${(cell * 1000).toFixed(0)} m apart, ${(file.length / 1024).toFixed(0)} KB -> ${(gz.length / 1024).toFixed(0)} KB gzipped`);
}

(async () => {
  for (const a of AREAS) await build(a);
})().catch((e) => { console.error(e); process.exit(1); });
