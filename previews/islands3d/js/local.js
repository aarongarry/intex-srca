// The close-up scene, in metres: the sea off Honiara, the turtle, the dive and the reef below.
// Its origin is the same point as the map's origin, so the two scenes line up at the hand-off.
import * as THREE from 'three';
import { clamp, lerp, smooth, keys, hash, noise2, L, SUN, U, GLSL_NOISE, SKY_GLSL, patchMaterial, causticPatch, mergePatches, cloudTexture, dotTexture } from './util.js';
import { terrainMaterial } from './terrain.js';
import { buildTurtle } from './turtle.js';

/* ---------------------------------------------------------------- waves */
// Gerstner waves (rounded troughs, sharper crests). The same numbers run in JS for the floating turtle.
const WAVES = [[1, .25, .26, 19, .5], [.35, 1, .17, 11.5, .55], [-.7, .6, .09, 6.8, .6], [.9, -.4, .05, 3.9, .6], [-.2, -1, .025, 2.2, .5]]
  .map(([x, z, a, l, q]) => { const n = Math.hypot(x, z); const k = Math.PI * 2 / l; return { x: x / n, z: z / n, a, k, w: Math.sqrt(9.81 * k), q }; });
export const waveH = (x, z, t) => WAVES.reduce((h, w) => h + w.a * Math.sin((w.x * x + w.z * z) * w.k - t * w.w), 0);
const WAVE_GLSL = /* glsl */`
  vec3 gerstner(vec2 p, float t, float amp, out vec3 nrm) {
    vec3 d = vec3(0.); vec3 n = vec3(0., 1., 0.);
    ${WAVES.map(w => `{
      vec2 D = vec2(${w.x.toFixed(4)}, ${w.z.toFixed(4)}); float k = ${w.k.toFixed(4)}, A = ${w.a.toFixed(3)} * amp, Q = ${w.q.toFixed(2)};
      float f = dot(D, p) * k - t * ${w.w.toFixed(4)}; float c = cos(f), s = sin(f);
      d.xz += Q * A * D * c; d.y += A * s;
      n.xz -= D * k * A * c; n.y -= Q * k * A * s;
    }`).join('\n')}
    nrm = normalize(n);
    return d;
  }`;

function oceanMaterial({ waves }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: waves,
    uniforms: {
      uTime: U.uTime, uSun: { value: SUN }, uAmp: { value: waves ? 1 : 0 }, uCentre: { value: new THREE.Vector2() },
      uHaze: { value: new THREE.Color('#D6E4E4') }, uHazeDensity: { value: 1 / 30000 },
      uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uTime, uAmp; uniform vec2 uCentre;
      varying vec3 vW; varying vec3 vN; varying float vCrest;
      ${WAVE_GLSL}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        // Waves fade out toward the edge of this patch, so it meets the flat far sea cleanly.
        float fade = 1. - smoothstep(150., 235., length(w.xz - uCentre));
        vec3 n; vec3 d = gerstner(w.xz, uTime, uAmp * fade, n);
        w.xyz += d;
        vW = w.xyz; vN = n; vCrest = d.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uHaze, uFogColor; uniform float uTime, uHazeDensity, uFogDensity;
      varying vec3 vW; varying vec3 vN; varying float vCrest;
      ${GLSL_NOISE}
      ${SKY_GLSL}
      void main() {
        float dist = length(cameraPosition - vW);
        vec3 V = normalize(cameraPosition - vW);
        // Fine ripples from moving noise, fading with distance so the far sea stays calm and smooth.
        float near = 1. - smoothstep(30., 900., dist);
        vec2 q = vW.xz * .55 + uTime * vec2(.35, .2), q2 = vW.xz * 1.7 - uTime * vec2(.25, .45);
        float e = .08;
        float n0 = fbm(q) + .5 * vnoise(q2);
        float nx = fbm(q + vec2(e, 0.)) + .5 * vnoise(q2 + vec2(e, 0.));
        float nz = fbm(q + vec2(0., e)) + .5 * vnoise(q2 + vec2(0., e));
        vec3 N = normalize(vN + vec3(-(nx - n0) / e, 0., -(nz - n0) / e) * .07 * near);
        vec3 col; float alpha;
        if (gl_FrontFacing) {
          float F = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          vec3 deep = ${L('#0D5583')}, scatter = ${L('#1C9AAE')};
          vec3 body = mix(deep, scatter, clamp(vCrest * 1.6 + .25, 0., 1.) * .6 + pow(max(dot(-V, uSun) , 0.), 3.) * .2);
          col = mix(body, skyColour(R, uSun), F);
          float sd = max(dot(R, uSun), 0.);
          col += vec3(1., .94, .82) * (pow(sd, 900.) * 9. + pow(sd, 60.) * .2);
          float foam = smoothstep(.36, .5, vCrest + (fbm(vW.xz * .9 + uTime * .2) - .5) * .18) * near;
          col = mix(col, ${L('#F2F6F4')}, foam * .45);
          alpha = mix(.8, 1., F);
          float f = 1. - exp(-dist * uHazeDensity);
          col = mix(col, uHaze, f);
        } else {
          // From below: the bright circle straight up (Snell's window), mirror-dark beyond it.
          float up = -V.y;
          float win = smoothstep(.6, .8, up);
          float shimmer = .5 + .5 * sin((N.x + N.z) * 60. + uTime * 2.);
          col = mix(${L('#0E4E62')} * .6, ${L('#BFEFF0')}, win) + shimmer * .06 * win;
          alpha = 1.;
          float f = 1. - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, f);
        }
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function skyDome(radius) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUN } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vDir; ${SKY_GLSL}
      void main(){ gl_FragColor = vec4(skyColour(normalize(vDir), uSun), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
}
export { skyDome };

/* ---------------------------------------------------------------- the scene */
export function createLocal(renderer, detailGeo) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .05, 90000);
  scene.fog = new THREE.FogExp2(0xD6E4E4, 0);

  // Lighting environments for the wet, glossy turtle: the real sky above water, teal below.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); envScene.add(skyDome(10));
  const envAbove = pmrem.fromScene(envScene, .02).texture;
  const underScene = new THREE.Scene();
  underScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ gl_FragColor = vec4(mix(${L('#062436')}, ${L('#6FD0D6')}, smoothstep(-.4, .9, d.y)), 1.); }`,
  })));
  const envUnder = pmrem.fromScene(underScene, .02).texture;

  const sky = skyDome(80000);
  scene.add(sky);
  const waterDome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  waterDome.renderOrder = -1;
  scene.add(waterDome);
  const sun = new THREE.DirectionalLight(0xFFF1DA, 2.6);
  sun.position.copy(SUN).multiplyScalar(100);
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xDCEDF0, 0x2E5D52, .9);
  scene.add(hemi);
  const fill = new THREE.PointLight(0xBFEFEA, 0, 12, 1.5);
  scene.add(fill);

  // Ocean: a detailed wavy patch that follows the camera, and a flat sea out to the horizon.
  const oceanNear = new THREE.Mesh(new THREE.PlaneGeometry(500, 500, 300, 300).rotateX(-Math.PI / 2), oceanMaterial({ waves: true }));
  oceanNear.renderOrder = 2; oceanNear.frustumCulled = false;
  const oceanFar = new THREE.Mesh(new THREE.RingGeometry(200, 60000, 96, 12).rotateX(-Math.PI / 2), oceanMaterial({ waves: false }));
  oceanFar.position.y = -.02;
  scene.add(oceanNear, oceanFar);

  // Guadalcanal on the horizon: the real terrain, now at true height and in metres.
  const islandMat = terrainMaterial({ metresPerUnit: 1 });
  islandMat.uniforms.uSeaDrop.value = .06;       // sea parts sink below the water (in km, before scaling)
  islandMat.uniforms.uFogDensity.value = 1 / 42000;
  const island = new THREE.Mesh(detailGeo, islandMat);
  island.scale.setScalar(1000);
  island.frustumCulled = false;
  scene.add(island);

  // A few far clouds over the mountains.
  const cloudTex = [0, 1, 2, 3].map(cloudTexture);
  const clouds = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 4], transparent: true, depthWrite: false, opacity: .9, fog: false }));
    const a = (hash(i, 1, 9) - .5) * 2.4, d = 9000 + hash(i, 2, 9) * 22000;
    s.position.set(Math.sin(a) * d, 900 + hash(i, 3, 9) * 1200, Math.cos(a) * d);
    s.scale.set(2200 + hash(i, 4, 9) * 3000, 1100 + hash(i, 5, 9) * 1000, 1);
    clouds.add(s);
  }
  scene.add(clouds);

  /* -------- the turtle and its path */
  const T = buildTurtle();
  scene.add(T.turtle);

  const BED = -32;
  const REST = new THREE.Vector3(0, 0, 48);
  const bedH = (x, z) => {
    const calm = smooth(2, 9, Math.hypot(x - REST.x, z - REST.z));
    return BED + (noise2(x * .07, z * .07) * 1.6 + noise2(x * .22, z * .22) * .5) * (.25 + .75 * calm);
  };
  REST.y = bedH(REST.x, REST.z) + .2;
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, .05, 0), new THREE.Vector3(0, -.1, 2), new THREE.Vector3(0, -1.6, 5), new THREE.Vector3(1.2, -5, 9),
    new THREE.Vector3(4, -10, 15), new THREE.Vector3(1.5, -16, 22), new THREE.Vector3(-3, -22, 30), new THREE.Vector3(-2, -27.5, 39),
    new THREE.Vector3(REST.x, REST.y + .7, REST.z - 2.8), REST.clone(),
  ], false, 'centripetal');

  /* -------- seabed */
  const bedGeo = new THREE.PlaneGeometry(170, 170, 220, 220).rotateX(-Math.PI / 2).translate(0, 0, 40);
  { const p = bedGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, bedH(p.getX(i), p.getZ(i))); bedGeo.computeVertexNormals(); }
  const sandMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xB8AA84, roughness: .95 }), 'sand', mergePatches({
    vertexHead: 'varying vec3 vSand;', vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vSand = (modelMatrix * vec4(position, 1.)).xyz;']],
    fragmentHead: 'varying vec3 vSand;\n' + GLSL_NOISE,
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      { float n = fbm(vSand.xz * .15);
        float ripple = .5 + .5 * sin(vSand.x * 2.2 + vSand.z * .9 + n * 6.);
        diffuseColor.rgb *= .86 + .14 * n + .06 * ripple; }`]],
  }, causticPatch(1.5)));
  const seabed = new THREE.Group();
  seabed.add(new THREE.Mesh(bedGeo, sandMat));

  // Smooth boulders.
  const rockMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x75806F, roughness: .9 }), 'rock', causticPatch(1.2));
  for (let i = 0; i < 34; i++) {
    const g = new THREE.IcosahedronGeometry(1, 4);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, k);
      const n = 1 + noise2(v.x * 1.7 + i, v.z * 1.7 + v.y) * .18;
      p.setXYZ(k, v.x * n, v.y * n * .72, v.z * n);
    }
    g.computeVertexNormals();
    const a = hash(i, 1, 2) * Math.PI * 2, r = 9 + hash(i, 3, 4) * 45, s = .5 + hash(i, 5, 6) * 2;
    const x = REST.x + Math.cos(a) * r, z = REST.z + 6 + Math.sin(a) * r;
    const m = new THREE.Mesh(g, rockMat);
    m.scale.setScalar(s); m.rotation.y = hash(i, 7, 8) * 6;
    m.position.set(x, bedH(x, z) + s * .15, z);
    seabed.add(m);
  }
  // Branching coral in warm colours (rounded capsules), and rounded brain corals.
  const coralCols = ['#D8A74A', '#DB7A5F', '#E9C987', '#A36A86'];
  const capsule = new THREE.CapsuleGeometry(.045, .4, 6, 12);
  for (let i = 0; i < 18; i++) {
    const a = hash(i, 11, 2) * Math.PI * 2, r = 3.5 + hash(i, 13, 4) * 20;
    const x = REST.x + Math.cos(a) * r, z = REST.z + Math.sin(a) * r;
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: coralCols[i % 4], roughness: .7 }), 'coral', causticPatch(1));
    const cl = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const m = new THREE.Mesh(capsule, mat);
      const tilt = (hash(i, k, 3) - .5) * 1.3, yaw = hash(i, k, 4) * 6.28;
      m.position.set((hash(i, k, 5) - .5) * .5, .3, (hash(i, k, 6) - .5) * .5);
      m.rotation.set(tilt, yaw, (hash(i, k, 7) - .5) * 1.2);
      m.scale.setScalar(.8 + hash(i, k, 8) * .8);
      cl.add(m);
    }
    cl.position.set(x, bedH(x, z) - .05, z);
    seabed.add(cl);
  }
  const brainMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xC9A86F, roughness: .85 }), 'brain', mergePatches({
    vertexHead: 'varying vec3 vB;', vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vB = position;']],
    fragmentHead: 'varying vec3 vB;\n' + GLSL_NOISE,
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      { vec2 v = voronoi3(vB * 7.); diffuseColor.rgb *= .78 + .35 * smoothstep(.0, .12, v.y - v.x); }`]],
  }, causticPatch(1)));
  for (let i = 0; i < 12; i++) {
    const a = hash(i, 15, 2) * Math.PI * 2, r = 4 + hash(i, 17, 4) * 18, s = .4 + hash(i, 19, 3) * .6;
    const x = REST.x + Math.cos(a) * r, z = REST.z + Math.sin(a) * r;
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), brainMat);
    m.scale.set(s, s * .65, s); m.position.set(x, bedH(x, z), z);
    seabed.add(m);
  }
  // Seagrass: thin ribbons that sway in the shader (no per-frame work in JS).
  const GRASS = 900;
  const blade = new THREE.PlaneGeometry(.075, 1, 1, 8).translate(0, .5, 0);
  const grassMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x9CBC6E, emissive: 0x1E3A22, roughness: .75, side: THREE.DoubleSide }), 'grass', mergePatches({
    vertex: [['#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(instanceMatrix[3]); float ph = ip.x * 1.7 + ip.z * 1.3; float k = position.y;
        transformed.x += (sin(uTime * 1.1 + ph) * .28 + .1) * k * k;
        transformed.z += cos(uTime * .8 + ph) * .12 * k * k; }`]],
    uniforms: { uTime: U.uTime },
    vertexHead: 'uniform float uTime;',
  }, causticPatch(.8)));
  const grass = new THREE.InstancedMesh(blade, grassMat, GRASS);
  const dummy = new THREE.Object3D(), gc = new THREE.Color();
  for (let i = 0; i < GRASS; i++) {
    const a = hash(i, 21, 2) * Math.PI * 2, r = 1.8 + Math.pow(hash(i, 23, 4), .7) * 24;
    const x = REST.x + Math.cos(a) * r, z = REST.z + Math.sin(a) * r;
    dummy.position.set(x, bedH(x, z) - .03, z);
    dummy.rotation.set(0, hash(i, 25, 5) * 6.28, 0);
    dummy.scale.set(1, .45 + hash(i, 27, 6) * .9, 1);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    grass.setColorAt(i, gc.set(['#86A85E', '#6F9550', '#9DB86E'][i % 3]));
  }
  seabed.add(grass);
  scene.add(seabed);

  /* -------- a school of fish circling in mid-water */
  const FISH = 70;
  const fishGeo = new THREE.LatheGeometry(Array.from({ length: 14 }, (_, i) => {
    const s = i / 13; return new THREE.Vector2(Math.sin(Math.PI * Math.pow(s, .8)) * .045 * (1 - s * .35), (s - .5) * .32);
  }), 12).rotateX(Math.PI / 2);
  { // flatten into a fish shape and add a tail fin
    const p = fishGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * .55);
    fishGeo.computeVertexNormals();
  }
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
  const SCHOOL = new THREE.Vector3(6, -13, 19);
  scene.add(fish);

  /* -------- light rays: soft cones hanging from the surface */
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uRays: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying float vFace; void main(){ vUv = uv; vec3 n = normalize(normalMatrix * normal); vec3 v = normalize(-(modelViewMatrix * vec4(position,1.)).xyz); vFace = abs(dot(n, v)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uRays; varying vec2 vUv; varying float vFace;
      void main(){ float fall = pow(vUv.y, 1.8); float flick = .6 + .4 * sin(uTime * .6 + vUv.x * 6.2831);
        gl_FragColor = vec4(vec3(.62, .9, .92) * pow(vFace, 2.5) * fall * flick * uRays * .42, 1.); }`,
  });
  const rays = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const g = new THREE.CylinderGeometry(.3 + hash(i, 31, 1) * .8, 1.6 + hash(i, 33, 1) * 2.5, 46, 24, 1, true).translate(0, -23, 0);
    const m = new THREE.Mesh(g, rayMat);
    m.userData = { ox: (hash(i, 35, 2) - .5) * 34, oz: (hash(i, 37, 3) - .5) * 34 };
    m.rotation.set(SUN.z * .35, 0, -SUN.x * .35);   // lean away from the sun
    rays.add(m);
  }
  scene.add(rays);

  /* -------- marine snow and bubbles */
  const SNOW = 2600, sp = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) { sp[i * 3] = (hash(i, 41, 1) - .5) * 60; sp[i * 3 + 1] = -hash(i, 43, 2) * 36; sp[i * 3 + 2] = 55 - hash(i, 45, 3) * 75; }
  const snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)),
    new THREE.PointsMaterial({ color: 0xD8F0EC, size: .05, map: dotTexture(), transparent: true, opacity: .6, depthWrite: false }));
  scene.add(snow);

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

  /* -------- colours by depth */
  const fogShallow = new THREE.Color('#2C8796'), fogDeep = new THREE.Color('#06202E'), tmp = new THREE.Color();
  const v3 = new THREE.Vector3(), tangent = new THREE.Vector3(), look = new THREE.Vector3(), mouth = new THREE.Vector3();
  let prevT = 0, wasUnder = false, lastPos = new THREE.Vector3(), trail = 0;

  // q runs 0..1 over the local part of the scroll.
  function update(q, t, dt) {
    // ---- turtle along the path
    const pathT = clamp((q - .16) / (.9 - .16));
    const pe = pathT * .5 + smooth(0, 1, pathT) * .5;
    path.getPointAt(pe, v3);
    const surf = waveH(v3.x, v3.z, t);
    if (pe <= .001) v3.y = surf - .02;
    else if (pe < .05) v3.y = Math.min(v3.y, lerp(surf - .02, v3.y, pe / .05));
    T.turtle.position.copy(v3);
    path.getTangentAt(Math.min(Math.max(pe, .002), .999), tangent);
    const rest = smooth(.9, 1, pe);
    tangent.y *= 1 - rest;
    if (pe < .005) tangent.set(0, 0, 1);
    tangent.normalize();
    T.turtle.lookAt(look.copy(v3).add(tangent));
    T.turtle.rotateZ(Math.sin(t * .6) * .04 + (pe > .15 && pe < .85 ? Math.sin(pe * 9) * .16 : 0));
    const speed = Math.abs(pe - prevT) / Math.max(dt, 1e-3) * 60; prevT = pe;
    T.update(dt, t, { speed, rest: smooth(.92, 1, pe) });

    // ---- camera: from the hand-off pose (150 m up, 1 km back) down to a chase camera
    const logD = keys(q, [[0, Math.log(1077.5)], [.15, Math.log(3.4)], [.5, Math.log(3.9)], [.9, Math.log(4.1)], [1, Math.log(4.3)]]);
    const elev = keys(q, [[0, 8], [.15, 16], [.3, 11], [.42, -24], [.55, -18], [.7, 12], [.9, 22], [1, 26]]) * Math.PI / 180;
    const a = keys(q, [[0, 0], [.15, .55], [.3, .95], [.45, 2.1], [.62, -.75], [.82, .45], [1, .75]]);
    const d = Math.exp(logD), R = d * Math.cos(elev);
    camera.position.set(v3.x + Math.sin(a) * R, v3.y + d * Math.sin(elev), v3.z - Math.cos(a) * R);
    const floor = bedH(camera.position.x, camera.position.z) + .8;
    if (camera.position.y < floor) camera.position.y = floor;
    const lead = smooth(.12, .2, q) * .5;
    camera.lookAt(v3.x + tangent.x * lead, v3.y + .1, v3.z + tangent.z * lead);
    camera.near = q < .1 ? .5 : .05; camera.far = 90000; camera.updateProjectionMatrix();

    // ---- above or below?
    const cs = waveH(camera.position.x, camera.position.z, t);
    const under = camera.position.y < cs;
    const deep = smooth(0, 32, Math.max(0, -camera.position.y));
    if (under) {
      tmp.copy(fogShallow).lerp(fogDeep, deep);
      scene.fog.color.copy(tmp); scene.fog.density = lerp(.026, .07, deep);
      waterDome.material.color.copy(tmp); scene.environment = envUnder; scene.environmentIntensity = lerp(.7, .22, deep);
      hemi.color.set(0x7CC6C9).lerp(fogDeep, deep * .55); hemi.groundColor.set(0x0B2F3A); hemi.intensity = lerp(1.4, .55, deep);
      // Water soaks up red light first, so everything below the surface is lit blue-green.
      sun.color.set(0xA8E6E2); sun.intensity = lerp(1.4, .25, deep);
      fill.color.set(0x7CC4C6); fill.intensity = lerp(1.2, 1.1, deep);
      U.uCaust.value = lerp(1.25, .5, deep);
      rayMat.uniforms.uRays.value = lerp(1, .3, deep);
    } else {
      scene.fog.color.set(0xD6E4E4); scene.fog.density = 0;
      scene.environment = envAbove; scene.environmentIntensity = 1;
      hemi.color.set(0xDCEDF0); hemi.groundColor.set(0x2E5D52); hemi.intensity = .9;
      sun.color.set(0xFFF1DA); sun.intensity = 2.6; fill.intensity = 0;
      U.uCaust.value = .9; rayMat.uniforms.uRays.value = 0;
    }
    fill.position.copy(camera.position).lerp(v3, .4);
    for (const m of [oceanNear.material, oceanFar.material]) { m.uniforms.uFogColor.value.copy(scene.fog.color); m.uniforms.uFogDensity.value = scene.fog.density; }
    sky.visible = clouds.visible = island.visible = !under;
    seabed.visible = snow.visible = rays.visible = under;
    sky.position.copy(camera.position);
    waterDome.visible = under; waterDome.position.copy(camera.position);
    const cell = 500 / 300;
    oceanNear.position.set(Math.round(camera.position.x / cell) * cell, 0, Math.round(camera.position.z / cell) * cell);
    oceanNear.material.uniforms.uCentre.value.set(oceanNear.position.x, oceanNear.position.z);
    oceanFar.position.x = camera.position.x; oceanFar.position.z = camera.position.z;
    for (const r of rays.children) r.position.set(v3.x + r.userData.ox, 0, v3.z + r.userData.oz);
    snow.position.y = Math.sin(t * .2) * .3;
    fish.visible = under;
    if (under) {
      for (let i = 0; i < FISH; i++) {
        const f = school[i], a = f.ph + t * f.sp;
        dummy.position.set(SCHOOL.x + Math.cos(a) * f.r, SCHOOL.y + f.y + Math.sin(a * 2 + f.ph) * .3, SCHOOL.z + Math.sin(a) * f.r);
        dummy.rotation.set(0, -a, 0);   // nose along the circle
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix(); fish.setMatrixAt(i, dummy.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;
    }

    // ---- bubbles: a splash at the dive, a trail while swimming, the odd one while asleep
    const tUnder = v3.y < surf - .25;
    if (tUnder && !wasUnder) for (let i = 0; i < 40; i++) spawn(v3, 1, .8 + Math.random() * 1.6, .015 + Math.random() * .04);
    wasUnder = tUnder;
    trail += v3.distanceTo(lastPos); lastPos.copy(v3);
    T.turtle.updateMatrixWorld();
    if (tUnder && trail > .35) { trail = 0; spawn(mouth.set(0, .15, 2.05).applyMatrix4(T.turtle.matrixWorld), .08, .7 + Math.random() * .5, .01 + Math.random() * .02); }
    if (rest > .95 && Math.random() < dt * .6) spawn(mouth.set(0, .15, 2.05).applyMatrix4(T.turtle.matrixWorld), .05, .5, .02 + Math.random() * .015);
    for (let i = 0; i < BUB; i++) {
      const b = bub[i];
      if (b.live) {
        b.age += dt; b.v.y = Math.min(b.v.y + dt * .7, 2.2);
        b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(t * 3 + b.ph) * dt * .12;
        if (b.p.y > waveH(b.p.x, b.p.z, t) - .03 || b.age > 16) b.live = false;
      }
      dummy.position.copy(b.p); dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, .85, 1).multiplyScalar(b.live ? b.r * (1 + Math.min(b.age, 3) * .1) : 0);
      dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    islandMat.uniforms.uTime.value = t;

    return { depth: Math.max(0, -v3.y), under };
  }

  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  return { scene, camera, update, resize };
}
