// The sea scene, in metres: the surface off Honiara, the dive, the reef and the seabed, plus the
// final shot where the seabed line is the top edge of the beige footer. Its origin is the same
// point as the map's origin (4.5 km north of Honiara), so Guadalcanal sits on the real horizon.
// What moves where along the scroll is decided in journey.js; this file draws it.
import * as THREE from 'three';
import { clamp, lerp, smooth, hash, L, SUNSET, U, PAPER, SKY_GLSL, patchMaterial, causticPatch, mergePatches, dotTexture } from './util.js';
import { terrainGeometry, terrainMaterial } from './terrain.js';
import { buildTurtle } from './turtle.js';
import { turtleFromModel } from './turtle-model.js';
import { waterGrid } from './water.js';
import { installWaterFog, waterBackdrop, waterEnvironment, SUN_UNDER, WATER_GLSL } from './underwater.js';
import { buildSeabed } from './seabed.js';

export const BED = -40;                       // the seabed, about 40 m down
export const REST = new THREE.Vector3(0, BED + .09, 56); // where the turtle sleeps (its belly on the sand)

/* ---------------------------------------------------------------- the sea surface */
// The water from "ocean wave" (water.js): moved by its waves near the camera (WAVES), flat but
// rippled in the shading out to the horizon. Its look follows the model's own material: glossy
// (it mirrors the sky), see-through, a deep teal that glows where light comes through the crests,
// the model's photo of the water as fine detail, and white water where the waves fold.
const BODY_GLOW = new THREE.Color(.0031, .0572, .0694).multiplyScalar(2.8);   // the model's own teal glow (linear)
function oceanMaterial(water, { waves, gridR = 1 }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: waves,
    defines: { WAVES: waves ? 1 : 0 },
    uniforms: {
      ...water.uniforms,
      uSun: { value: SUNSET }, uGridR: { value: gridR }, uGlow: { value: BODY_GLOW },
      uHaze: { value: new THREE.Color('#D6E4E4') }, uHazeDensity: { value: 1 / 30000 },
      uFogDensity: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uGridR;
      varying vec3 vW; varying vec2 vP; varying float vCrest;
      ${water.glsl}
      #if WAVES
      attribute float spacing;
      #endif
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vP = w.xz;             // the flat sea's point: the shading reads the waves here, so it moves with them
        vCrest = 0.;
        #if WAVES
          // The waves fade out toward the edge of this patch, so it meets the flat far sea cleanly.
          float fade = 1. - smoothstep(uGridR * .55, uGridR * .9, max(abs(position.x), abs(position.z)));
          vec3 d = waveDisp(w.xz, uWaveA, uWaveScale.xy, waveLod(spacing, uWaveA))
                 + waveDisp(w.xz, uWaveB, uWaveScale.zw, waveLod(spacing, uWaveB));
          w.xyz += d * fade;
          vCrest = d.y * fade;
        #endif
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uHaze, uGlow; uniform float uHazeDensity, uFogDensity;
      varying vec3 vW; varying vec2 vP; varying float vCrest;
      ${water.glsl}
      ${SKY_GLSL}
      ${WATER_GLSL}
      void main() {
        float dist = length(cameraPosition - vW);
        vec3 V = normalize(cameraPosition - vW);
        // The three layers' slopes add up; the fine ripples only count close to the camera.
        vec3 a = waveSlope(vP, uWaveA, uWaveSlope.x), b = waveSlope(vP, uWaveB, uWaveSlope.y), c = waveSlope(vP, uWaveC, uWaveSlope.z);
        float near = 1. - smoothstep(12., 60., dist);
        vec2 slope = a.xy + b.xy + c.xy * near;
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        // White water only where the waves fold over hardest (it's a calm day off Honiara). It's made
        // to be seen along the water; looking down on it (the fall from the aerial view) it would show
        // as soft white blobs, so it thins out as the view turns toward straight down.
        float white = clamp(a.z * a.z * .7 + b.z * b.z * .3, 0., 1.) * (1. - smoothstep(40., 300., dist))
                    * (1. - .9 * smoothstep(.35, .8, V.y));
        vec3 col; float alpha;
        if (gl_FrontFacing) {
          float F = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          // Far away the waves are too small to draw, but they still roughen the surface: it mirrors
          // more of the bluer sky above the horizon, and a little less of it overall.
          float far = smoothstep(40., 700., dist);
          R.y = max(R.y, .32 * far); R = normalize(R);
          F *= 1. - .3 * far;
          // The body: the model's photo, dimmed as its material does, plus its teal glow.
          vec3 photo = texture(uWaveDetail, waveTurn(vP, uWaveA)).rgb;
          vec3 body = photo * .66 * .32 + uGlow * .8;
          // Light coming through the thin tops of waves seen against the sun: turquoise.
          float thin = smoothstep(-.05, .4, vCrest), against = pow(max(dot(-V, uSun), 0.), 2.);
          body += ${L('#3FB9B2')} * thin * (.06 + .4 * against) * (1. - near * .3);
          col = mix(body, skyColour(R, uSun), F * .85);   // it mirrors the sunset sky
          float sd = max(dot(R, uSun), 0.);
          col += vec3(1., .78, .46) * (pow(sd, 700.) * 9. + pow(sd, 60.) * .35);   // the setting sun's golden path
          col = mix(col, ${L('#EEF5F3')}, white * .75);
          alpha = mix(mix(.78, 1., F), 1., max(white, smoothstep(30., 90., dist)));
          col = mix(col, uHaze, 1. - exp(-dist * uHazeDensity));
        } else {
          // From below: the sunset sky shows through a bright circle straight up (Snell's window),
          // its edge and the sun's golden glints rippling with the waves; beyond it the surface
          // mirrors the water below.
          vec3 T = refract(-V, -N, 1.333);
          vec3 down = mix(waterColour(reflect(-V, -N), cameraPosition.y), waterColour(-V, cameraPosition.y), .5);
          if (dot(T, T) > 0.) {
            float F = .02 + .98 * pow(1. - max(dot(N, -V), 0.), 5.);
            col = mix(mix(skyColour(T, uSun), ${L('#FFE2B4')}, .15) * 1.2, down, F);
          } else col = down;
          alpha = 1.;
          col = mix(col, waterColour(-V, cameraPosition.y), 1. - exp(-uFogDensity * uFogDensity * dist * dist));
        }
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function skyDome(radius) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUNSET } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Below the horizon it's deep water: that's what shows through the see-through sea from above.
    fragmentShader: `uniform vec3 uSun; varying vec3 vDir; ${SKY_GLSL}
      void main(){ vec3 d = normalize(vDir);
        vec3 c = mix(skyColour(d, uSun), ${L('#0B3C4A')}, smoothstep(-.03, -.15, d.y));
        gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
}

/* ---------------------------------------------------------------- the scene */
export function createSea(renderer, honiara, tier, water, turtleModel = null) {
  const light = tier < 2;   // phones and slower machines get fewer, simpler things
  installWaterFog();   // under water, things fade into the water's own colour (underwater.js)
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .05, 90000);
  scene.fog = new THREE.FogExp2(0xD6E4E4, 0);

  // Lighting environments for the wet, glossy turtle: the sunset sky above water, and below it the
  // water lit from above by the sunset.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); envScene.add(skyDome(10));
  const envAbove = pmrem.fromScene(envScene, .02).texture;
  pmrem.dispose();
  const envUnder = waterEnvironment(renderer);

  const sky = skyDome(80000);
  scene.add(sky);
  // Underwater backdrop: the open water in every direction (the same colour faraway things fade into).
  const waterDome = waterBackdrop();
  scene.add(waterDome);

  // Above water: the low, warm setting sun, and a lavender sky. (Below, the light turns blue-green.)
  const SUN_ABOVE = 0xFFB98A, SKY_ABOVE = 0xB9AEDD, GROUND_ABOVE = 0x2E3F55;
  const sun = new THREE.DirectionalLight(SUN_ABOVE, 2.4);
  sun.position.copy(SUNSET).multiplyScalar(100);
  const hemi = new THREE.HemisphereLight(SKY_ABOVE, GROUND_ABOVE, 1);
  const fill = new THREE.PointLight(0xBFEFEA, 0, 18, 1.3);
  scene.add(sun, sun.target, hemi, fill);
  for (const l of [sun, hemi, fill]) l.layers.enable(1);   // lights also reach the turtle's own layer

  // Ocean: a wavy patch that follows the camera (dense underfoot, sparse toward its edge, 1.2 km
  // out), and a flat sea beyond it to the horizon. The patch snaps to its finest spacing as it
  // follows, so its points stay on the same spots of the waves (no shimmer).
  const gridR = light ? 900 : 1200;
  const oceanNear = new THREE.Mesh(waterGrid(light ? 180 : 300, gridR, .28), oceanMaterial(water, { waves: true, gridR }));
  oceanNear.renderOrder = 2; oceanNear.frustumCulled = false;
  const oceanFar = new THREE.Mesh(new THREE.RingGeometry(gridR * .93, 60000, 96, 12).rotateX(-Math.PI / 2), oceanMaterial(water, { waves: false }));
  oceanFar.position.y = -.02;
  scene.add(oceanNear, oceanFar);

  // Guadalcanal on the horizon: the real terrain at true height, in metres.
  const islandMat = terrainMaterial('backdrop');
  islandMat.uniforms.uSun.value = SUNSET;
  islandMat.uniforms.uHaze.value.set('#C7A3B3');   // far land fades into a dusky mauve haze
  islandMat.uniforms.uHazeDensity.value = 1 / 42000;
  islandMat.uniforms.uCoast.value = 0;
  const island = new THREE.Mesh(terrainGeometry(honiara, { stride: light ? 2 : 1, shadows: false }), islandMat);
  island.scale.setScalar(1000);
  island.frustumCulled = false;
  scene.add(island);

  /* -------- the turtle: the sculpted model (scripts/blender/prepare-turtle.py), or the drawn one if it didn't load */
  const T = turtleModel ? turtleFromModel(turtleModel) : buildTurtle();
  scene.add(T.turtle);
  if (T.bellyOffset) REST.y = BED + T.bellyOffset;   // rest its belly exactly on the sand
  const mouthAt = target => T.mouthWorld ? T.mouthWorld(target) : target.set(0, .15, 2.05).applyMatrix4(T.turtle.matrixWorld);

  /* -------- the seabed (seabed.js): rippled sand, rocks and algae, rubble, weed and starfish. Keep the
     camera's last move (sideways along the seabed to face the sleeping turtle) and the view between
     the camera and the turtle clear of all of it. */
  const clearOfFinalShot = (x, z) => !(x < 2.5 && x > -14 && z > 42 && z < REST.z + 6);
  const seafloor = buildSeabed({ light, bed: BED, rest: REST, clear: clearOfFinalShot });
  const seabed = seafloor.group;
  scene.add(seabed);
  const dummy = new THREE.Object3D();   // places the fish and the bubbles below

  /* -------- light shafts: the sunset's light falling through the water in long soft beams. They hang
     from the surface along the light's direction, spread over the whole dive (fixed in the water, so
     the camera moves through them), golden near the surface and turning aqua as they go deeper.
     Each beam is drawn as how close your line of sight passes to its centre line, so it looks right
     from any angle: seen side-on it's a soft band, seen along its length (looking toward the light)
     it's brighter, because you're looking through more of it. Together they fan out from the light,
     like rays from the sun in the photos. */
  const SHAFT_LEN = 80;
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    uniforms: { uTime: U.uTime, uRays: { value: 0 }, uFogDensity: { value: 0 }, uDir: { value: SUN_UNDER.clone().negate() } },
    vertexShader: /* glsl */`
      attribute vec2 radii;                    // the beam's radius at the surface and at its far end
      varying vec3 vW, vTop, vClip; varying vec2 vR;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz; vTop = modelMatrix[3].xyz; vR = radii;
        gl_Position = projectionMatrix * viewMatrix * w;
        vClip = gl_Position.xyw;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uRays, uFogDensity; uniform vec3 uDir;
      varying vec3 vW, vTop, vClip; varying vec2 vR;
      void main() {
        vec3 ray = normalize(vW - cameraPosition);
        vec3 cr = cross(ray, uDir);
        float sinA = length(cr);                                  // 0 looking straight along the beam
        float miss = sinA > .001 ? abs(dot(vTop - cameraPosition, cr)) / sinA : length(cross(vTop - cameraPosition, uDir));
        float r = mix(vR.x, vR.y, clamp(dot(vW - vTop, uDir) / ${SHAFT_LEN.toFixed(1)}, 0., 1.));
        float beam = 1. - clamp(miss / r, 0., 1.); beam *= beam;  // soft edges
        // Swimming into a beam: from inside there's no shape to see, and the drawn tube would show its
        // open far end as a hard-edged polygon across the screen, so a beam fades out as you enter it...
        vec3 toCam = cameraPosition - vTop;
        float camR = mix(vR.x, vR.y, clamp(dot(toCam, uDir) / ${SHAFT_LEN.toFixed(1)}, 0., 1.));
        float inside = smoothstep(camR * .8, camR * 2.4, length(cross(toCam, uDir)));
        // ...and every beam thins out before its far end rather than stopping at the tube's rim.
        float end = 1. - smoothstep(.6, .97, dot(vW - vTop, uDir) / ${SHAFT_LEN.toFixed(1)});
        float along = min(1. / max(sinA, .3), 3.);                 // more light when looking along it
        float top = smoothstep(0., -12., vW.y);                    // fades in over the first metres
        float fall = exp(vW.y * .022);                             // dimmer the deeper the light has gone
        float flick = .55 + .45 * sin(uTime * .45 + vTop.x * .37 + vTop.z * .23 + vW.y * .06);   // the waves above shift it
        float dist = distance(vW, cameraPosition);
        float fog = exp(-uFogDensity * uFogDensity * dist * dist * .2);   // faraway beams melt into the water
        // Each beam takes its own colour from the sunset sky above (gold, orange, rose or orchid), and
        // they all cool through lavender into aqua as they go deeper. (Over teal water a purple only
        // reads as purple if it leans to red; a blue-violet would come out electric blue.)
        float pick = fract(sin(dot(floor(vTop.xz * 10.), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 col = mix(${L('#FFA347')}, ${L('#FF8A4C')}, smoothstep(0., .3, pick));
        col = mix(col, ${L('#FF6F9E')}, smoothstep(.28, .6, pick));
        col = mix(col, ${L('#E27BE0')}, smoothstep(.58, .9, pick));
        float deeper = smoothstep(-6., -50., vW.y);
        col = mix(col, ${L('#CE8BDF')}, smoothstep(.2, .6, deeper));
        col = mix(col, ${L('#9EDDC4')}, smoothstep(.62, 1., deeper));
        float menu = 1. - .45 * smoothstep(.7, .93, vClip.y / vClip.z);   // softer behind the menu at the top of the screen
        gl_FragColor = vec4(col * beam * along * top * fall * flick * fog * menu * inside * end * uRays * .5, 1.);
      }`,
  });
  const rays = new THREE.Group();
  const toLight = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), SUN_UNDER);
  for (let i = 0, n = light ? 30 : 56; i < n; i++) {
    const r0 = .5 + hash(i, 31, 1) * 1.1, r1 = 1.8 + hash(i, 33, 1) * 3.2;
    const g = new THREE.CylinderGeometry(r0, r1, SHAFT_LEN, 20, 1, true).translate(0, -SHAFT_LEN / 2, 0);
    g.setAttribute('radii', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, k) => k % 2 ? r1 : r0), 2));
    const m = new THREE.Mesh(g, rayMat);
    m.quaternion.copy(toLight);                              // the top end at the surface, falling away from the light
    m.position.set(-25 + hash(i, 35, 2) * 100, 0, -15 + hash(i, 37, 3) * 110);   // mostly east of the way down, where the stops look
    m.frustumCulled = false;
    m.renderOrder = 3;   // after the sea surface: seen from below, the surface would otherwise paint over the beams
    rays.add(m);
  }
  scene.add(rays);

  /* -------- marine snow, fish and bubbles */
  const SNOW = light ? 1200 : 2600, sp = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) { sp[i * 3] = (hash(i, 41, 1) - .5) * 50 - 2; sp[i * 3 + 1] = -hash(i, 43, 2) * 42; sp[i * 3 + 2] = 62 - hash(i, 45, 3) * 72; }
  const snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)),
    new THREE.PointsMaterial({ color: 0xD8F0EC, size: .05, map: dotTexture(), transparent: true, opacity: .6, depthWrite: false }));
  snow.renderOrder = 3;   // (likewise)
  scene.add(snow);

  const FISH = light ? 36 : 70;
  const fishGeo = new THREE.LatheGeometry(Array.from({ length: 14 }, (_, i) => {
    const s = i / 13; return new THREE.Vector2(Math.sin(Math.PI * Math.pow(s, .8)) * .045 * (1 - s * .35), (s - .5) * .32);
  }), 12).rotateX(Math.PI / 2);
  { const p = fishGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * .55); fishGeo.computeVertexNormals(); }
  const fishMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xB9D4DA, metalness: .55, roughness: .3 }), 'fish', mergePatches({
    vertexHead: 'uniform float uTime;', uniforms: { uTime: U.uTime },
    vertex: [['#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(instanceMatrix[3]); float ph = ip.x * 3.1 + ip.y * 1.7;
        transformed.x += sin(uTime * 9. + ph + position.z * 14.) * .03 * smoothstep(.0, -.16, position.z); }`]],
  }, {
    vertexHead: 'varying float vFy;', vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vFy = position.y;']],
    fragmentHead: 'varying float vFy;',
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = mix(${L('#E9EEE8')}, ${L('#2F6E8C')}, smoothstep(-.01, .03, vFy));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${L('#E8C04E')}, (1. - smoothstep(.0, .008, abs(vFy - .006))) * .8);`]],
  }, causticPatch(.6)));
  const fish = new THREE.InstancedMesh(fishGeo, fishMat, FISH);
  fish.frustumCulled = false;
  const school = Array.from({ length: FISH }, (_, i) => ({ r: 3 + hash(i, 51, 1) * 3, y: (hash(i, 53, 2) - .5) * 3, ph: hash(i, 55, 3) * 6.28, sp: .32 + hash(i, 57, 4) * .12, s: .8 + hash(i, 59, 5) * .5 }));
  const SCHOOL = new THREE.Vector3(-4, -11, 10);
  scene.add(fish);

  const BUB = 180;
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshPhysicalMaterial({ color: 0xE8FBFF, emissive: 0x5FB5C0, emissiveIntensity: .25, transparent: true, opacity: .5, roughness: .03, clearcoat: 1 }), BUB);
  bubbles.frustumCulled = false;
  scene.add(bubbles);
  const bub = Array.from({ length: BUB }, () => ({ live: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: .02, age: 0, ph: 0 }));
  let bubNext = 0;
  const spawn = (at, spread, up, r) => {
    const b = bub[bubNext = (bubNext + 1) % BUB];
    b.live = true; b.age = 0; b.r = r; b.ph = Math.random() * 6.28;
    b.p.copy(at).add(new THREE.Vector3((Math.random() - .5) * spread, (Math.random() - .5) * spread, (Math.random() - .5) * spread));
    b.v.set((Math.random() - .5) * .3, up, (Math.random() - .5) * .3);
  };

  /* -------- the beige footer band, drawn in screen space below the seabed line (it must match
     .site-footer--home exactly, or the seam between the canvas and the page shows) */
  const bandScene = new THREE.Scene(), bandCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: PAPER, toneMapped: false, depthTest: false, depthWrite: false }));
  bandScene.add(band);

  /* -------- the sleeping turtle's Z's: page text (crisp at any size) kept over its mouth */
  const zLayer = document.querySelector('.home3d__zzz');
  const mouthScreen = new THREE.Vector3();
  let zNext = 0, zCount = 0, restNow = 0, timeNow = 0;
  function updateZs(w, h) {
    if (!zLayer) return;
    const asleep = restNow > .95 && T.turtle.visible;
    zLayer.style.opacity = asleep ? '1' : '0';
    if (!asleep) return;
    mouthAt(mouthScreen).project(camera);
    zLayer.style.transform = `translate3d(${((mouthScreen.x + 1) / 2 * w).toFixed(1)}px,${((1 - mouthScreen.y) / 2 * h).toFixed(1)}px,0)`;
    if (timeNow > zNext) {
      zNext = timeNow + .75;
      const z = document.createElement('span');
      z.className = 'home3d__z';
      z.textContent = 'Z';
      z.style.fontSize = (15 + (zCount++ % 3) * 7) + 'px';   // small, medium, large, in turn
      z.addEventListener('animationend', () => z.remove());
      zLayer.append(z);
    }
  }

  /* -------- per-frame state */
  const tmp = new THREE.Color(), warmCool = new THREE.Color();
  const look = new THREE.Vector3(), mouth = new THREE.Vector3();
  let wasUnder = false, lastPos = new THREE.Vector3(), trail = 0, under = false;
  let final = null;

  // st: { t, dt, camPos, camLook, turtle: { pos, dir, roll, speed, rest, lookUp, lookSide, droop, visible },
  //       final: null | { lineY, bandY, shiftX } }
  function update(st) {
    const { t, dt } = st;
    const tt = st.turtle;
    restNow = tt.rest || 0; timeNow = t;
    T.turtle.visible = tt.visible !== false;
    T.turtle.position.copy(tt.pos);
    T.turtle.lookAt(look.copy(tt.pos).add(tt.dir));
    T.turtle.rotateZ(tt.roll || 0);
    T.update(dt, t, tt);

    camera.position.copy(st.camPos);
    camera.lookAt(st.camLook);
    final = st.final;

    under = camera.position.y < water.heightAt(camera.position.x, camera.position.z, t);
    const deep = smooth(0, 38, Math.max(0, -camera.position.y));
    if (under) {
      // The sunset pours in from above: warm, golden light near the surface, cooling to aqua and
      // dimming as the water deepens (real water soaks up red light first).
      scene.fog.density = lerp(.024, .048, deep);
      // (Kept gentle near the surface, or the turtle's brown shell washes out to cream.)
      scene.environment = envUnder; scene.environmentIntensity = lerp(.55, .42, deep);
      hemi.color.copy(tmp.set(0xF2C79A).lerp(warmCool.set(0x5FA9AE), deep)); hemi.groundColor.set(0x0B2F3A); hemi.intensity = lerp(.95, .8, deep);
      sun.position.copy(SUN_UNDER).multiplyScalar(100);
      sun.color.copy(tmp.set(0xFFC685).lerp(warmCool.set(0x9CD9D0), deep * .85)); sun.intensity = lerp(1.5, .9, deep);
      fill.color.set(0x9FD8D6); fill.intensity = lerp(1., 2.6, deep);
      U.uCaust.value = lerp(1.15, 1.1, deep);
      rayMat.uniforms.uRays.value = lerp(1.25, .8, deep);
      rayMat.uniforms.uFogDensity.value = scene.fog.density;
    } else {
      scene.fog.color.set(0xD6E4E4); scene.fog.density = 0;
      scene.environment = envAbove; scene.environmentIntensity = 1;
      hemi.color.set(SKY_ABOVE); hemi.groundColor.set(GROUND_ABOVE); hemi.intensity = 1;
      sun.position.copy(SUNSET).multiplyScalar(100);
      sun.color.set(SUN_ABOVE); sun.intensity = 2.4; fill.intensity = 0;
      U.uCaust.value = .9; rayMat.uniforms.uRays.value = 0;
    }
    for (const m of [oceanNear.material, oceanFar.material]) m.uniforms.uFogDensity.value = scene.fog.density;
    fill.position.copy(camera.position).lerp(tt.pos, .15);   // just in front of the camera: lights the turtle's face
    sky.visible = island.visible = !under;
    seabed.visible = snow.visible = rays.visible = fish.visible = under;
    if (under) seafloor.update(T.turtle.position);   // its soft shadow on the sand
    waterDome.visible = under;
    sky.position.copy(camera.position); waterDome.position.copy(camera.position);
    const cell = oceanNear.geometry.userData.s0;
    oceanNear.position.set(Math.round(camera.position.x / cell) * cell, 0, Math.round(camera.position.z / cell) * cell);
    oceanFar.position.x = camera.position.x; oceanFar.position.z = camera.position.z;
    snow.position.y = Math.sin(t * .2) * .3;
    if (under) {
      for (let i = 0; i < FISH; i++) {
        const f = school[i], a = f.ph + t * f.sp;
        dummy.position.set(SCHOOL.x + Math.cos(a) * f.r, SCHOOL.y + f.y + Math.sin(a * 2 + f.ph) * .3, SCHOOL.z + Math.sin(a) * f.r);
        dummy.rotation.set(0, -a, 0); dummy.scale.setScalar(f.s);
        dummy.updateMatrix(); fish.setMatrixAt(i, dummy.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;
    }

    // Bubbles: a splash at the dive, a trail while swimming, the odd one while asleep.
    const surf = water.heightAt(tt.pos.x, tt.pos.z, t);
    const tUnder = tt.pos.y < surf - .25;
    if (tUnder && !wasUnder && T.turtle.visible) for (let i = 0; i < 40; i++) spawn(tt.pos, 1, .8 + Math.random() * 1.6, .015 + Math.random() * .04);
    wasUnder = tUnder;
    trail += tt.pos.distanceTo(lastPos); lastPos.copy(tt.pos);
    T.turtle.updateMatrixWorld();
    if (tUnder && trail > .35 && (tt.rest || 0) < .5) { trail = 0; spawn(mouthAt(mouth), .08, .7 + Math.random() * .5, .01 + Math.random() * .02); }
    if (trail > 3) trail = 0;   // after a jump in scroll position, don't fire a burst
    for (let i = 0; i < BUB; i++) {
      const b = bub[i];
      if (b.live) {
        b.age += dt; b.v.y = Math.min(b.v.y + dt * .7, 2.2);
        b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(t * 3 + b.ph) * dt * .12;
        // Pop at the surface (only bubbles near it need the exact wave height).
        if (b.age > 16 || (b.p.y > -1.5 && b.p.y > water.heightAt(b.p.x, b.p.z, t) - .03)) b.live = false;
      }
      dummy.position.copy(b.p); dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, .85, 1).multiplyScalar(b.live ? b.r * (1 + Math.min(b.age, 3) * .1) : 0);
      dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    return { under };
  }

  // The last shot puts the seabed line exactly on the footer's top edge: the camera sits at sand
  // level looking straight ahead (so the flat seabed collapses into one straight line) and its view
  // is shifted so that line lands on lineY. Below it the beige band is painted, then the turtle is
  // drawn on top, so its front flippers hang down over the edge into the footer.
  function render(renderer, w, h) {
    if (final) camera.setViewOffset(w, h, final.shiftX || 0, h / 2 - final.lineY, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const banded = final && final.bandY < h - .5;
    if (!banded) {
      T.setLayer(0); camera.layers.set(0);
      renderer.render(scene, camera);
      updateZs(w, h);
      return;
    }
    T.setLayer(1);
    camera.layers.set(0);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    const top = 1 - 2 * final.bandY / h;
    band.position.y = (top - 1) / 2; band.scale.y = (top + 1) / 2;
    renderer.autoClear = false;
    renderer.render(bandScene, bandCam);
    renderer.clearDepth();
    camera.layers.set(1);
    renderer.render(scene, camera);
    camera.layers.set(0);
    renderer.autoClear = true;
    updateZs(w, h);
  }

  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  // The water's height at a point, for the journey to float the turtle at the surface.
  const surfaceAt = (x, z, t) => water.heightAt(x, z, t);
  return { scene, camera, update, render, resize, turtle: T, isUnder: () => under, mouthAt, surfaceAt };
}
