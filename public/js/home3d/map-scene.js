// The map scene, in kilometres: the Solomon Islands on the beige page (no water), seen from high
// up, then a straight zoom down toward Honiara into a bank of cloud (journey.js drives it).
import * as THREE from 'three';
import { clamp, lerp, smooth, hash, cloudTexture } from './util.js';
import { terrainGeometry, terrainMaterial, landPoints } from './terrain.js';

const DEG = Math.PI / 180;

export function createMap(solomons, honiara, tier) {
  const light = tier < 2;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 5000);

  const overMat = terrainMaterial('map'), detailMat = terrainMaterial('map');
  detailMat.uniforms.uCoast.value = 0;   // the sharp Honiara mesh has a fine coastline already
  const over = new THREE.Mesh(terrainGeometry(solomons, { stride: 1 }), overMat);
  const detail = new THREE.Mesh(terrainGeometry(honiara, { stride: light ? 2 : 1 }), detailMat);
  detail.renderOrder = 1;
  scene.add(over, detail);
  const db = detail.geometry.userData, inset = 1.5;   // km: the coarse map dips under the sharp one

  // Clouds over Guadalcanal's north coast, at 0.8–2.8 km: the zoom ends inside them.
  const tex = [0, 1, 2, 3, 4, 5].map(cloudTexture);
  const clouds = new THREE.Group();
  for (let i = 0; i < (light ? 40 : 70); i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[i % 6], transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    const a = hash(i, 5, 3) * Math.PI * 2, r = Math.sqrt(hash(i, 6, 3)) * 14;
    s.position.set(Math.cos(a) * r, .8 + hash(i, 7, 3) * 2, Math.sin(a) * r + 4);
    const k = 1.4 + hash(i, 8, 3) * 3; s.scale.set(k, k * .6, 1);
    clouds.add(s);
  }
  scene.add(clouds);

  /* ---- the opening view: fit the whole chain between the title (top) and the headline (bottom) */
  const pts = landPoints(solomons, 5);
  const centre = pts.reduce((c, p) => c.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const tmpCam = new THREE.PerspectiveCamera(38, 1, 1, 8000), v = new THREE.Vector3();
  const HONIARA = new THREE.Vector3(0, 0, 5.2);   // just inland of the waterfront (origin is 4.5 km offshore)
  let load = null;

  function place(cam, target, alt, pitch, yaw) {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    const horiz = alt / Math.tan(-pitch);
    cam.position.set(target.x - fwd.x * horiz, alt, target.z - fwd.z * horiz);
    cam.up.set(fwd.x, 0, fwd.z).multiplyScalar(.001).add(new THREE.Vector3(0, 1, 0)).normalize();
    cam.lookAt(target);
  }
  // The islands' box on screen, ignoring the outermost 2% of land on each side: a few tiny
  // outlying islets would otherwise shrink the whole chain to fit them in.
  function bounds(cam) {
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const xs = [], ys = [];
    for (const p of pts) { v.copy(p).project(cam); xs.push(v.x); ys.push(v.y); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (arr, f) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(f * (arr.length - 1))))];
    return { x0: q(xs, .02), x1: q(xs, .98), y0: q(ys, .02), y1: q(ys, .98) };
  }
  // Screen box for the islands (NDC): under the small "The Solomon Islands" title, above the
  // headline block at the bottom left.
  function fit(aspect) {
    const portrait = aspect < .85;
    const box = portrait ? { x0: -.9, x1: .9, y0: -.26, y1: .68 } : { x0: -.86, x1: .86, y0: -.4, y1: .68 };   // phones: the headline wraps to 3 lines
    // On a tall phone screen the chain (which runs north-west to south-east) is turned upright.
    const yaw = portrait ? -55 * DEG : 0, pitch = -80 * DEG;
    tmpCam.aspect = aspect;
    const target = centre.clone();
    let alt = 1200;
    for (let it = 0; it < 4; it++) {
      let lo = 150, hi = 9000;
      for (let k = 0; k < 24; k++) {
        alt = (lo + hi) / 2;
        place(tmpCam, target, alt, pitch, yaw);
        const b = bounds(tmpCam);
        const fits = (b.x1 - b.x0) <= (box.x1 - box.x0) && (b.y1 - b.y0) <= (box.y1 - box.y0);
        if (fits) hi = alt; else lo = alt;
      }
      alt = hi;
      place(tmpCam, target, alt, pitch, yaw);
      const b = bounds(tmpCam);
      // Nudge the target so the chain's box sits in the middle of the screen box.
      const dx = (box.x0 + box.x1) / 2 - (b.x0 + b.x1) / 2, dy = (box.y0 + box.y1) / 2 - (b.y0 + b.y1) / 2;
      const halfH = Math.tan(19 * DEG) * alt / Math.sin(-pitch), halfW = halfH * aspect;
      const right = new THREE.Vector3().setFromMatrixColumn(tmpCam.matrixWorld, 0).setY(0).normalize();
      const up = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
      target.addScaledVector(right, -dx * halfW).addScaledVector(up, -dy * halfH);
    }
    load = { target, alt, pitch, yaw };
  }

  // t: 0 at the opening view, 1 inside the cloud above Honiara.
  function update(t, time) {
    if (!load) fit(camera.aspect);
    const e = smooth(0, 1, t);
    const alt = Math.exp(lerp(Math.log(load.alt), Math.log(1.1), Math.pow(e, 1.15)));
    const pitch = lerp(load.pitch, -84 * DEG, smooth(.2, 1, t));
    const target = load.target.clone().lerp(HONIARA, smooth(0, .6, t));
    // Drift a touch at the opening view so the page feels alive before the first scroll.
    target.x += Math.sin(time * .07) * load.alt * .004 * (1 - e);
    place(camera, target, alt, pitch, load.yaw);
    camera.near = Math.max(alt * .02, .01); camera.far = alt * 4 + 300;
    camera.updateProjectionMatrix();

    const exag = lerp(1.6, 3.4, smooth(5, 500, alt));
    const haze = 1 / (alt * 25 + 400);
    for (const m of [overMat, detailMat]) { m.uniforms.uExag.value = exag; m.uniforms.uHazeDensity.value = haze; }
    // Roughen the coarse map's coastline only once zoomed in; from high up it would just speckle.
    overMat.uniforms.uCoast.value = 8 * (1 - smooth(60, 300, alt));
    detail.visible = alt < 160;
    if (detail.visible) overMat.uniforms.uHole.value.set(db.minX + inset, db.maxX - inset, db.minZ + inset, db.maxZ - inset);
    else overMat.uniforms.uHole.value.set(1, -1, 1, -1);
    // Clouds fade in as the camera comes down to them, and fade as they get very close.
    for (const c of clouds.children) {
      const d = c.position.distanceTo(camera.position);
      c.material.opacity = .92 * smooth(40, 12, alt) * smooth(c.scale.x * .15, c.scale.x * .8, d);
    }
  }

  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit(camera.aspect); }
  fit(innerWidth / innerHeight);
  return { scene, camera, update, resize };
}
