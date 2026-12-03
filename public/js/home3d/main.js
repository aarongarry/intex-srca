// Starts the 3D home page (DESIGN.md section 6). Loaded as a module from views/index.ejs, after
// js/main.js has filled in the page's text. Anything that goes wrong leaves the plain stacked page,
// which is complete on its own: the 3D is decoration over real HTML.
import * as THREE from 'three';
import { U, PAPER } from './util.js';
import { loadTerrain } from './terrain.js';
import { createMap } from './map-scene.js';
import { createSea } from './sea-scene.js';
import { createJourney } from './journey.js';
import { chooseTier, createFpsWatch } from './quality.js';

const root = document.documentElement;
const debug = new URLSearchParams(location.search).has('debug');
let tier = chooseTier();
if (tier === 0) still();
else start().catch(err => { console.warn('3D home page off:', err); still(); });

// Still mode: no 3D. The stacked page shows as it is (styles.css, "Home: the 3D journey").
function still() {
  root.classList.remove('home3d-live', 'home3d-ready');
  root.classList.add('home3d-still');
  document.body.classList.remove('home3d-dark');
}

async function start() {
  const canvas = document.querySelector('.home3d__canvas');
  if (!canvas) return;
  const [solomons, honiara] = await Promise.all([
    loadTerrain('/assets/terrain/solomons.bin.gz'),
    loadTerrain('/assets/terrain/honiara.bin.gz'),
  ]);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier > 1, powerPreference: 'high-performance' });
  const ratio = () => Math.min(devicePixelRatio, tier > 1 ? 2 : 1.25);
  renderer.setPixelRatio(ratio());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;   // the sea scene; the beige map opts out
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(PAPER);

  const map = createMap(solomons, honiara, tier);
  const sea = createSea(renderer, honiara, tier);
  const journey = createJourney();

  // Turn on the long scroll track before measuring where the stops are.
  root.classList.add('home3d-live');
  journey.measure();

  // Compile every shader up front (map, and the sea above and below water) so nothing stutters later.
  renderer.compile(map.scene, map.camera);
  sea.scene.traverse(o => { o.userData.wasVisible = o.visible; o.visible = true; });
  renderer.compile(sea.scene, sea.camera);
  sea.scene.traverse(o => { o.visible = o.userData.wasVisible; });

  let running = true;
  const watch = createFpsWatch({
    onLower: () => { renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); },
    onGiveUp: () => { running = false; renderer.dispose(); still(); },
  });

  const fpsEl = debug ? Object.assign(document.createElement('div'), { className: 'home3d-fps' }) : null;
  if (fpsEl) { fpsEl.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99;font:12px ui-monospace,monospace;background:rgb(0 0 0/.55);color:#fff;padding:4px 8px;border-radius:4px'; document.body.append(fpsEl); }
  let frames = 0, fpsT = 0;

  const clock = new THREE.Clock();
  let first = true;
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    U.uTime.value = t;
    const s = journey.frame(dt, t);
    if (s.scene === 'map') {
      map.update(s.mapT, t);
      renderer.render(map.scene, map.camera);
      journey.setDark(false, s.footerTop);
    } else if (s.scene === 'sea') {
      const { under } = sea.update({ t, dt, ...s.sea });
      sea.render(renderer, innerWidth, innerHeight);
      journey.setDark(under, s.footerTop);
    } else journey.setDark(false, s.footerTop);
    if (first) { first = false; root.classList.add('home3d-ready'); }   // fade the canvas in
    if (!document.hidden) watch(dt);
    if (fpsEl) { frames++; fpsT += dt; if (fpsT > .5) { fpsEl.textContent = `${Math.round(frames / fpsT)} fps · tier ${tier}`; frames = 0; fpsT = 0; } }
  }
  requestAnimationFrame(frame);

  // Re-measure when the screen or the page's height changes (fonts and photos arriving can move stops).
  let pending = 0;
  const remeasure = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      renderer.setPixelRatio(ratio());
      renderer.setSize(innerWidth, innerHeight, false);
      map.resize(); sea.resize(); journey.measure();
    });
  };
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
  if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(document.querySelector('main'));
}
