// The map scene, in kilometres: the whole Solomon Islands chain from high up, then a long,
// turning descent to the water just off Honiara.
import * as THREE from 'three';
import { clamp, lerp, smooth, keys, hash, cloudTexture } from './util.js';
import { terrainMaterial, toWorld, sampleMosaic } from './terrain.js';
import { skyDome } from './local.js';

export const LABELS = [
  { name: 'Choiseul', lon: 156.95, lat: -7.0 },
  { name: 'Santa Isabel', lon: 159.15, lat: -8.05 },
  { name: 'New Georgia', lon: 157.45, lat: -8.25 },
  { name: 'Malaita', lon: 160.95, lat: -9.0 },
  { name: 'Guadalcanal', lon: 160.1, lat: -9.62, minAlt: 30 },
  { name: 'Makira', lon: 161.85, lat: -10.55 },
  { name: 'Rennell', lon: 160.2, lat: -11.65 },
  { name: 'Honiara', lon: 159.955, lat: -9.432, marker: true, minAlt: 1.5, maxAlt: 700 },
].map(l => ({ ...l, pos: toWorld(l.lon, l.lat) }));

export function createMap(renderer, overGeo, detailGeo, overM) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 4000);

  const sky = skyDome(1);
  scene.add(sky);

  const overMat = terrainMaterial({ metresPerUnit: 1000, polygonOffset: true });
  const detailMat = terrainMaterial({ metresPerUnit: 1000 });
  const over = new THREE.Mesh(overGeo, overMat);
  const detail = new THREE.Mesh(detailGeo, detailMat);
  scene.add(over, detail);
  // Open ocean beyond the edges of the map data, out to the horizon.
  const seaGeo = new THREE.PlaneGeometry(8000, 8000, 1, 1).rotateX(-Math.PI / 2);
  seaGeo.setAttribute('h', new THREE.Float32BufferAttribute([-4200, -4200, -4200, -4200], 1));
  seaGeo.setAttribute('shade', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
  const seaMat = terrainMaterial({ metresPerUnit: 1000 });
  seaMat.polygonOffset = true; seaMat.polygonOffsetFactor = 4; seaMat.polygonOffsetUnits = 16;
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = -.01; sea.renderOrder = -1;
  scene.add(sea);
  const db = detailGeo.userData;
  const inset = 1.5;   // km: the coarse map dips under the fine one, so their mountains never clash

  // Clouds: a scattered layer over the whole chain, and a bank along the final approach
  // so the camera flies through cloud just before it reaches the water.
  const tex = [0, 1, 2, 3, 4, 5].map(cloudTexture);
  const clouds = new THREE.Group();
  const ob = overGeo.userData;
  // Fields of puffy cloud, mostly over land (where tropical clouds build up in the day).
  let placed = 0;
  for (let i = 0; placed < 70 && i < 4000; i++) {
    const x = lerp(ob.minX, ob.maxX, hash(i, 1, 3)), z = lerp(ob.minZ, ob.maxZ, hash(i, 3, 3));
    const nearLand = sampleMosaic(overM, x, z) > -150;
    if (!nearLand && hash(i, 9, 3) > .12) continue;
    placed++;
    const n = 3 + Math.floor(hash(i, 4, 3) * 6), size = 3 + hash(i, 5, 3) * 7;
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[(i + k) % 6], transparent: true, depthWrite: false, opacity: .85 }));
      s.position.set(x + (hash(i, k, 6) - .5) * size * 2.2, 1.4 + hash(i, k, 7) * 1.4, z + (hash(i, k, 8) - .5) * size * 1.6);
      const kk = size * (.6 + hash(i, k, 9) * .8); s.scale.set(kk, kk * .6, 1);
      clouds.add(s);
    }
  }
  for (let i = 0; i < 90; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[i % 6], transparent: true, depthWrite: false, opacity: .9 }));
    const a = hash(i, 5, 3) * Math.PI * 2, r = 2 + hash(i, 6, 3) * 30;
    s.position.set(Math.cos(a) * r, .6 + hash(i, 7, 3) * 1.4, Math.sin(a) * r + 6);
    const k = 1 + hash(i, 8, 3) * 3.5; s.scale.set(k, k * .55, 1);
    clouds.add(s);
  }
  scene.add(clouds);

  const START = toWorld(159.4, -8.95);
  const tgt = new THREE.Vector3(), fwd = new THREE.Vector3();

  // The flight: a log-scale drop in height, a slow turn from facing north to facing south
  // (toward Guadalcanal's mountains), and the view tilting up from the map to the horizon.
  function pose(m, out) {
    const alt = Math.exp(keys(m, [[0, Math.log(950)], [.3, Math.log(140)], [.55, Math.log(30)], [.75, Math.log(7)], [.9, Math.log(1.3)], [1, Math.log(.15)]]));
    const pitch = keys(m, [[0, -80], [.3, -70], [.55, -52], [.75, -32], [.9, -15], [1, -8]]) * Math.PI / 180;
    const yaw = keys(m, [[0, 0], [.3, .22], [.8, Math.PI], [1, Math.PI]]);
    tgt.copy(START).lerp(new THREE.Vector3(), smooth(0, .74, m));
    fwd.set(Math.sin(yaw), 0, -Math.cos(yaw));
    const horiz = alt / Math.tan(-pitch);
    out.position.set(tgt.x - fwd.x * horiz, alt, tgt.z - fwd.z * horiz);
    out.lookAt(tgt);
    return alt;
  }

  function update(m, t) {
    const alt = pose(m, camera);
    camera.near = Math.max(alt * .06, .004);
    camera.far = alt * 4 + 140;
    camera.updateProjectionMatrix();
    sky.scale.setScalar(camera.far * .9);
    sky.position.copy(camera.position);

    const exag = lerp(1, 3.4, smooth(2, 260, alt));
    const haze = 1 / (42 + alt * 4.5);
    for (const mat of [overMat, detailMat, seaMat]) {
      mat.uniforms.uExag.value = exag;
      mat.uniforms.uFogDensity.value = haze;
      mat.uniforms.uTime.value = t;
    }
    const detailOn = alt < 160;
    detail.visible = detailOn;
    overMat.uniforms.uHole.value.set(db.minX + inset, db.maxX - inset, db.minZ + inset, db.maxZ - inset);
    if (!detailOn) overMat.uniforms.uHole.value.set(1, -1, 1, -1);
    // Clouds fade as they get very close, so flying through them is soft, not a flat wall.
    for (const c of clouds.children) {
      const d = c.position.distanceTo(camera.position);
      c.material.opacity = .88 * smooth(c.scale.x * .15, c.scale.x * .9, d) * (1 - smooth(alt * 6, alt * 14, d) * .6);
    }
    return { alt };
  }

  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  return { scene, camera, update, resize };
}
