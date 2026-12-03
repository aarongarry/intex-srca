// Starts the 3D home page (DESIGN.md section 7). Loaded as a module from views/index.ejs, after
// js/main.js has filled in the page's text. Anything that goes wrong leaves the plain stacked page,
// which is complete on its own: the 3D is decoration over real HTML.
import * as THREE from 'three';
import { U, PAPER } from './util.js';
import { loadTerrain } from './terrain.js';
import { createMap } from './map-scene.js';
import { createSea } from './sea-scene.js';
import { loadTurtleModel } from './turtle-model.js';
import { createJourney } from './journey.js';
import { loadWater } from './water.js';
import { loadCloud } from './clouds.js';
import { chooseTier, createFpsWatch } from './quality.js';

const root = document.documentElement;
const debug = new URLSearchParams(location.search).has('debug');
let journey = null;   // the scroll timeline, once it exists: still() asks it to undo what it moved
let tier = chooseTier();
if (tier === 0) still();
else start().catch(err => { console.warn('3D home page off:', err); still(); });

// Still mode: no 3D. The stacked page shows as it is (styles.css, "Home: the 3D journey").
// When the 3D gives up part-way (a slow phone), the journey has moved banners and set heights
// inline, and the long scroll track collapses under the reader: undo all of that, then put them
// back at the section they were reading instead of somewhere random in the shorter page.
function still() {
  const back = journey ? journey.reset() : null;
  root.classList.remove('home3d-live', 'home3d-ready');
  root.classList.add('home3d-still');
  document.body.classList.remove('home3d-dark', 'home3d-on-footer');
  if (back && !back.matches('.j-hero')) back.scrollIntoView({ block: 'start', behavior: 'instant' });
}

async function start() {
  const canvas = document.querySelector('.home3d__canvas');
  if (!canvas) return;
  const [solomons, honiara, water, cloud, turtleModel] = await Promise.all([
    loadTerrain('/assets/terrain/solomons.bin.gz'),
    loadTerrain('/assets/terrain/honiara.bin.gz'),
    loadWater(),   // the waves for all of the water (water.js)
    loadCloud(),   // the cloud the aerial view's cloud banks are made of (clouds.js)
    // The sculpted turtle (a lighter version on phones). If it can't load, the drawn turtle swims instead.
    loadTurtleModel(`/assets/3d/turtle/turtle-${tier > 1 ? 'hi' : 'lo'}.glb`).catch(err => { console.warn('turtle model:', err); return null; }),
  ]);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier > 1, powerPreference: 'high-performance' });
  const ratio = () => Math.min(devicePixelRatio, tier > 1 ? 2 : 1.25);
  renderer.setPixelRatio(ratio());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;   // the sea scene; the beige map opts out
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(PAPER);

  const map = createMap(solomons, honiara, tier, water, cloud);
  const sea = createSea(renderer, honiara, tier, water, turtleModel);
  journey = createJourney(sea, map);

  // The hand-over from the aerial view to the sea: the map is drawn into a picture of its own, then
  // laid over the sea scene and faded out (journey.js picks the moment: both look straight down at
  // open water then). Half the screen's resolution is plenty for a fade, and keeps it light.
  const fade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  fade.texture.colorSpace = THREE.SRGBColorSpace;   // 8-bit, so store it as sRGB: no banding in the dark water
  const fadeScene = new THREE.Scene(), fadeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fadeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: fade.texture, transparent: true, toneMapped: false, depthTest: false, depthWrite: false }));
  fadeScene.add(fadeQuad);
  const sizeFade = () => {
    const b = renderer.getDrawingBufferSize(new THREE.Vector2());
    fade.setSize(Math.max(1, Math.round(b.x / 2)), Math.max(1, Math.round(b.y / 2)));
  };
  sizeFade();
  function drawHandOver(mix) {
    renderer.setRenderTarget(fade);
    renderer.render(map.scene, map.camera);
    renderer.setRenderTarget(null);
    sea.render(renderer, innerWidth, innerHeight);
    fadeQuad.material.opacity = 1 - mix;
    renderer.autoClear = false;
    renderer.render(fadeScene, fadeCam);
    renderer.autoClear = true;
  }

  // Turn on the long scroll track before measuring where the stops are.
  root.classList.add('home3d-live');
  journey.measure();

  // Compile every shader up front (map, the map drawn for the hand-over, and the sea above and below
  // water) so nothing stutters later.
  renderer.compile(map.scene, map.camera);
  renderer.setRenderTarget(fade);
  renderer.compile(map.scene, map.camera);
  renderer.setRenderTarget(null);
  renderer.compile(fadeScene, fadeCam);
  sea.scene.traverse(o => { o.userData.wasVisible = o.visible; o.visible = true; });
  renderer.compile(sea.scene, sea.camera);
  sea.scene.traverse(o => { o.visible = o.userData.wasVisible; });

  if (debug) window.__home3d = { map, sea, journey, renderer, water };   // for testing from the browser console only
  let running = true;
  const watch = createFpsWatch({
    onLower: () => { renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); sizeFade(); },
    onGiveUp: () => { running = false; renderer.dispose(); still(); },
  });

  const fpsEl = debug ? Object.assign(document.createElement('div'), { className: 'home3d-fps' }) : null;
  if (fpsEl) { fpsEl.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99;font:12px ui-monospace,monospace;background:rgb(0 0 0/.55);color:#fff;padding:4px 8px;border-radius:4px'; document.body.append(fpsEl); }
  let frames = 0, fpsT = 0;

  const clock = new THREE.Clock();
  let first = true, readyAt = 0;
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    U.uTime.value = t;
    water.update(t);
    const s = journey.frame(dt, t);
    if (s.scene === 'map') {
      map.update(s.mapT, t, s.alt);
      renderer.render(map.scene, map.camera);
      // Over the sea in the aerial view the text is beige. (Not until the 3D has faded in, or beige
      // text would sit on the beige page.)
      journey.setDark(t - readyAt > .5, s.footerTop);
    } else if (s.scene === 'blend') {
      map.update(s.mapT, t, s.alt);
      sea.update({ t, dt, ...s.sea });
      drawHandOver(s.mix);
      journey.setDark(true, s.footerTop);   // open water fills the screen
    } else {
      const { under } = sea.update({ t, dt, ...s.sea });
      sea.render(renderer, innerWidth, innerHeight);
      // On the way down the journey says whether water or sky is behind the menu; after that, the water line does.
      journey.setDark(s.sea.dark ?? under, s.footerTop);
    }
    if (first) { first = false; readyAt = t; root.classList.add('home3d-ready'); }   // fade the canvas in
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
      sizeFade();
      map.resize(); sea.resize(); journey.measure();
    });
  };
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
  if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(document.querySelector('main'));
}
