// Ties the two scenes to the scroll: the map flight (0..SPLIT), then the turtle's dive (SPLIT..1).
import * as THREE from 'three';
import { clamp, smooth, U } from './util.js';
import { loadMosaic, buildTerrainGeometry, sampleMosaic } from './terrain.js';
import { createMap, LABELS } from './map.js';
import { createLocal } from './local.js';

const SPLIT = .45;
// Always start at the top: the scene is driven by scroll, so a restored scroll position would skip ahead.
history.scrollRestoration = 'manual';
scrollTo(0, 0);
const $ = s => document.querySelector(s);
const canvas = $('#scene');

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('#loader').textContent = 'WebGL is not available in this browser, so the 3D preview cannot run.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

$('#loader').textContent = 'Loading the Solomon Islands…';
const [overM, detM] = await Promise.all([loadMosaic(8, 238, 243, 132, 136), loadMosaic(11, 1932, 1936, 1076, 1079)]);
const overGeo = buildTerrainGeometry(overM, 2, 2.2);
const detGeo = buildTerrainGeometry(detM, 2, 1.6, (x, z) => sampleMosaic(overM, x, z));
const map = createMap(renderer, overGeo, detGeo, overM);
const local = createLocal(renderer, detGeo);

// Compile every shader up front (above and below water) so the hand-off never stutters.
local.update(.6, 0, .016); renderer.compile(local.scene, local.camera);
local.update(0, 0, .016); renderer.compile(local.scene, local.camera);
map.update(0, 0); renderer.compile(map.scene, map.camera);
$('#loader').remove();

/* ---------------- labels */
const labelBox = $('#labels');
for (const l of LABELS) {
  l.el = document.createElement('div');
  l.el.className = 'label' + (l.marker ? ' label--marker' : '');
  l.el.textContent = l.name;
  labelBox.append(l.el);
}
const pv = new THREE.Vector3();
function placeLabels(alt, show) {
  for (const l of LABELS) {
    let o = 0;
    if (show) {
      const min = l.minAlt ?? 90, max = l.maxAlt ?? 2000;
      o = smooth(min * .8, min * 1.3, alt) * (1 - smooth(max * .8, max, alt));
      pv.copy(l.pos).project(map.camera);
      if (pv.z > 1) o = 0;
      l.el.style.transform = `translate(${(pv.x * .5 + .5) * innerWidth}px, ${(-pv.y * .5 + .5) * innerHeight}px)`;
    }
    l.el.style.opacity = o.toFixed(3);
  }
}

/* ---------------- captions */
const STAGES = [
  [0, 'The Solomon Islands', 'Where SR&C works · scroll to fly in'],
  [.17, 'Guadalcanal', 'Flying in toward Honiara'],
  [.36, 'Honiara', 'SR&C’s home on the north coast'],
  [.46, 'Off the coast', 'A green sea turtle at the surface'],
  [.55, 'The dive', 'Through the waves'],
  [.68, 'Rippling light', 'Sunlight dancing on the reef'],
  [.82, 'The deep', 'The haze thickens on the way down'],
  [.95, 'Asleep on the seabed', 'Scroll back up to fly out again'],
];
const cap = $('#caption');
let shown = -1;
function setCaption(p) {
  let s = 0; STAGES.forEach(([at], i) => { if (p >= at) s = i; });
  if (s === shown) return;
  shown = s; cap.style.opacity = 0;
  setTimeout(() => { cap.querySelector('h1').textContent = STAGES[s][1]; cap.querySelector('p').textContent = STAGES[s][2]; cap.style.opacity = 1; }, 220);
}

/* ---------------- scroll */
let pTarget = 0, pNow = 0;
const readScroll = () => { const max = document.documentElement.scrollHeight - innerHeight; pTarget = max > 0 ? clamp(scrollY / max) : 0; };
addEventListener('scroll', readScroll, { passive: true });
readScroll(); pNow = pTarget;
canvas.addEventListener('wheel', e => { scrollBy(0, e.deltaY); e.preventDefault(); }, { passive: false });
window.__dive = p => { const max = document.documentElement.scrollHeight - innerHeight; scrollTo(0, p * max); pTarget = pNow = p; };

/* ---------------- loop */
const debug = new URLSearchParams(location.search).has('debug');
const fpsEl = $('#fps'); if (debug) fpsEl.hidden = false;
let frames = 0, fpsT = 0;
const clock = new THREE.Clock();
const haze = $('#haze'), gauge = $('#gauge'), depthEl = $('#depth'), fillEl = $('#depthFill'), hint = $('#hint');

function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  U.uTime.value = t;
  pNow += (pTarget - pNow) * (1 - Math.exp(-dt * 3));
  const p = pNow;
  if (p < SPLIT) {
    const { alt } = map.update(p / SPLIT, t);
    placeLabels(alt, true);
    renderer.render(map.scene, map.camera);
    gauge.style.opacity = 0;
  } else {
    placeLabels(0, false);
    const { depth } = local.update((p - SPLIT) / (1 - SPLIT), t, dt);
    renderer.render(local.scene, local.camera);
    gauge.style.opacity = depth > .5 ? 1 : 0;
    depthEl.textContent = `${depth.toFixed(0)} m`;
    fillEl.style.height = `${clamp(depth / 32) * 100}%`;
  }
  // A soft haze at the hand-off between the two scenes (inside the cloud bank).
  haze.style.opacity = (.6 * Math.exp(-Math.pow((p - SPLIT) / .012, 2))).toFixed(3);
  hint.style.opacity = p > .02 ? 0 : .85;
  setCaption(p);
  if (debug) { frames++; fpsT += dt; if (fpsT > .5) { fpsEl.textContent = `${Math.round(frames / fpsT)} fps`; frames = 0; fpsT = 0; } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  map.resize(); local.resize(); readScroll();
});
