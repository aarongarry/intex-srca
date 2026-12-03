// The map scene, in kilometres: the Solomon Islands in their sea, seen from high up, then a
// straight fall past the clouds to the open water north of Honiara where the turtle floats. Down
// there it fades into the sea scene (journey.js drives it and sets the height).
import * as THREE from 'three';
import { clamp, lerp, smooth, hash, L, U, SUN, SUNSET, GLSL_NOISE, SKY_GLSL } from './util.js';
import { cloudBank } from './clouds.js';
import { terrainGeometry, terrainMaterial, landPoints, seaDepthTexture, SEA_DEPTH_MAX, MAP_HAZE } from './terrain.js';

const DEG = Math.PI / 180;
// Where the fall ends: the turtle's spot in the open sea 4.5 km north of Honiara's waterfront (the
// origin of both scenes, so the sea scene takes over right there).
const END = new THREE.Vector3(0, 0, 0);

/* The sea around the islands, coloured by its real depth: pale turquoise over the reefs, through
   the lagoon blues, to deep blue offshore (the depth comes with the terrain: terrain.js). Up close
   the waves of "ocean wave" (water.js) ripple it, and surf lines the shore. */
function seaMaterial(water, coarse, sharp) {
  const K = Math.log(1 + SEA_DEPTH_MAX).toFixed(5);
  return new THREE.ShaderMaterial({
    toneMapped: false, depthWrite: false,
    uniforms: {
      ...water.uniforms, uTime: U.uTime, uSun: { value: SUN },
      uDepthA: { value: coarse.texture }, uBoxA: { value: coarse.box },
      uDepthB: { value: sharp.texture }, uBoxB: { value: sharp.box }, uSharp: { value: 0 },
      uHaze: { value: new THREE.Color(MAP_HAZE) }, uHazeDensity: { value: 0 }, uClose: { value: 0 },
    },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform sampler2D uDepthA, uDepthB; uniform vec4 uBoxA, uBoxB;
      uniform float uSharp, uHazeDensity, uClose, uTime; uniform vec3 uSun, uHaze;
      varying vec3 vW;
      ${GLSL_NOISE}
      ${SKY_GLSL}
      ${water.glsl}
      vec3 seaColour(float d) {
        float t = log(d + 1.);
        vec3 c = ${L('#CFF1E2')};
        c = mix(c, ${L('#7ADBCB')}, smoothstep(.3, 1.6, t));    // reef flats
        c = mix(c, ${L('#2AAFBC')}, smoothstep(1.6, 3.0, t));   // lagoons
        c = mix(c, ${L('#1A80A6')}, smoothstep(3.0, 4.6, t));   // the reef edge
        c = mix(c, ${L('#0F5A88')}, smoothstep(4.6, 6.4, t));
        c = mix(c, ${L('#0A3D69')}, smoothstep(6.4, 8.0, t));   // open ocean
        return c;
      }
      void main() {
        vec2 p = vW.xz;
        // Depth: the whole chain's map, turning to open ocean beyond its edges, with the sharper
        // Honiara close-up blended in over it once the camera is low enough to see it.
        vec2 a = (p - uBoxA.xy) * uBoxA.zw, b = (p - uBoxB.xy) * uBoxB.zw;
        float outside = max(max(-a.x, a.x - 1.), max(-a.y, a.y - 1.));
        float d = mix(exp(texture(uDepthA, a).r * ${K}) - 1., 4500., smoothstep(-.005, .04, outside));
        vec2 e = min(b, 1. - b);
        d = mix(d, exp(texture(uDepthB, b).r * ${K}) - 1., uSharp * smoothstep(0., .03, min(e.x, e.y)));
        vec3 col = seaColour(d) * (.95 + .1 * fbm(p / 45.));   // a faint, slow mottle, as wind leaves on the sea
        // The waves (in metres), averaged away to a smooth sea from high up.
        vec2 m = p * 1000.;
        vec3 wa = waveSlope(m, uWaveA, uWaveSlope.x), wb = waveSlope(m, uWaveB, uWaveSlope.y);
        vec3 N = normalize(vec3(-(wa.x + wb.x), 1., -(wa.y + wb.y)));
        vec3 V = normalize(cameraPosition - vW);
        float F = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        col = mix(col, skyColour(R, uSun), F * .8);
        float sd = max(dot(R, uSun), 0.);
        col += vec3(1., .94, .82) * pow(sd, 400.) * 2.5 * uClose;
        // Surf along the shore and white crests, only once close.
        float surf = smoothstep(2.4, .5, d) * (.55 + .45 * vnoise(m / 40. + uTime * .3));
        col = mix(col, ${L('#F3F7F5')}, clamp(surf * .7 + wa.z * .5, 0., 1.) * uClose);
        col = mix(col, uHaze, 1. - exp(-length(cameraPosition - vW) * uHazeDensity));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createMap(solomons, honiara, tier, water, cloud) {
  const light = tier < 2;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 5000);

  const overMat = terrainMaterial('map'), detailMat = terrainMaterial('map');
  detailMat.uniforms.uCoast.value = 0;   // the sharp Honiara mesh has a fine coastline already
  // Where the two meshes overlap (a thin band at the close-up's edge), the sharp one wins.
  overMat.polygonOffsetFactor = 4; overMat.polygonOffsetUnits = 16;
  const over = new THREE.Mesh(terrainGeometry(solomons, { stride: 1, shadows: false }), overMat);
  const detail = new THREE.Mesh(terrainGeometry(honiara, { stride: light ? 2 : 1, shadows: false }), detailMat);
  detail.renderOrder = 1;
  scene.add(over, detail);
  const db = detail.geometry.userData, inset = .3;   // km: the coarse map is left out where the sharp one is

  // The sea: one big sheet at sea level, drawn first, under the land (it doesn't hide anything).
  const seaMat = seaMaterial(water, seaDepthTexture(solomons), seaDepthTexture(honiara));
  const centre0 = new THREE.Vector3(solomons.x0 + solomons.cols * solomons.cell / 2, 0, solomons.z0 + solomons.rows * solomons.cell / 2);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000, 48, 48).rotateX(-Math.PI / 2), seaMat);
  sea.position.copy(centre0);
  sea.renderOrder = -1;
  sea.frustumCulled = false;
  scene.add(sea);

  // Clouds off Guadalcanal's north coast, at 0.8–2.8 km, lit by the setting sun (clouds.js; each is
  // 1.2–4 km across): a cluster around the way down, and a wider ring that shows from higher up.
  // The way down stays clear: each cloud's nearest edge is at least 1.1 km from it. Looking straight
  // down, a cloud that far to the side slides off the edge of the screen before the camera comes
  // down level with it, so the clouds part around the fall instead of whiting out the screen.
  const cloudsAt = [];
  for (let i = 0, n = light ? 26 : 44; i < n; i++) {
    const inner = i < n * .4, a = hash(i, 5, 3) * Math.PI * 2;
    const s = (inner ? .12 : .15) + hash(i, 8, 3) * .25;
    const r = inner ? 1.1 + s * 5 + hash(i, 6, 3) * 2.4 : 4.8 + Math.sqrt(hash(i, 6, 3)) * 11;
    cloudsAt.push({ x: END.x + Math.cos(a) * r, y: (inner ? 1.3 : .8) + hash(i, 7, 3) * (inner ? 1.5 : 2), z: END.z + Math.sin(a) * r,
      s, turn: hash(i, 9, 3) * 6.28, tilt: -Math.PI / 2 });   // laid over: seen from above
  }
  const clouds = cloudBank(cloud, cloudsAt, { sun: SUNSET, toneMapped: false, near: .6 });
  scene.add(clouds);

  /* ---- the opening view: fit the whole chain between the title (top) and the headline (bottom) */
  const pts = landPoints(solomons, 5);
  const centre = pts.reduce((c, p) => c.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const tmpCam = new THREE.PerspectiveCamera(38, 1, 1, 8000), v = new THREE.Vector3();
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

  // t: 0 at the opening view, 1 once the camera looks straight down on the turtle's spot.
  // alt: the camera's height in km. journey.js sets it, so the fall carries on into the sea scene
  // at the same pace (both scenes share their origin and point of view at the hand-over).
  function update(t, time, alt) {
    if (!load) fit(camera.aspect);
    const e = smooth(0, 1, t);
    // Nearly straight down at the end (exactly straight down has no "up" on screen to keep).
    const pitch = lerp(load.pitch, -88 * DEG, smooth(.2, 1, t));
    const target = load.target.clone().lerp(END, smooth(0, .6, t));
    // Drift a touch at the opening view so the page feels alive before the first scroll.
    target.x += Math.sin(time * .07) * load.alt * .004 * (1 - e);
    place(camera, target, alt, pitch, load.yaw);
    camera.near = Math.max(alt * .02, .01); camera.far = alt * 4 + 300;
    camera.updateProjectionMatrix();

    const exag = lerp(1.6, 3.4, smooth(5, 500, alt));
    // A whisper of haze: over the dark sea any more turns it grey (seen from this high, the air is clear).
    const haze = 1 / (alt * 140 + 2500);
    for (const m of [overMat, detailMat, seaMat]) m.uniforms.uHazeDensity.value = haze;
    for (const m of [overMat, detailMat]) m.uniforms.uExag.value = exag;
    // Waves, glints and surf come in over the last stretch of the zoom (below about 25 km).
    seaMat.uniforms.uClose.value = smooth(25, 3, alt);
    // Roughen the coarse map's coastline only once zoomed in; from high up it would just speckle.
    overMat.uniforms.uCoast.value = 8 * (1 - smooth(60, 300, alt));
    detail.visible = alt < 160;
    seaMat.uniforms.uSharp.value = detail.visible ? 1 : 0;
    if (detail.visible) overMat.uniforms.uHole.value.set(db.minX + inset, db.maxX - inset, db.minZ + inset, db.maxZ - inset);
    else overMat.uniforms.uHole.value.set(1, -1, 1, -1);
    // Clouds fade in as the camera comes down to them (cards right by the camera fade on their own).
    clouds.material.uniforms.uOpacity.value = smooth(40, 12, alt);
    clouds.visible = alt < 40;
    if (clouds.visible) clouds.userData.sort(camera);
  }

  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit(camera.aspect); }
  // The height (km) of the opening view, where journey.js starts the fall.
  function startAlt() { if (!load) fit(camera.aspect); return load.alt; }
  fit(innerWidth / innerHeight);
  return { scene, camera, update, resize, startAlt };
}
