// The sea scene, in metres: the surface off Honiara, the dive, the reef and the seabed, plus the
// final shot where the seabed line is the top edge of the beige footer. Its origin is the same
// point as the map's origin (4.5 km north of Honiara), so Guadalcanal sits on the real horizon.
// What moves where along the scroll is decided in journey.js; this file draws it.
import * as THREE from 'three';
import { clamp, lerp, smooth, hash, noise2, L, SUN, U, PAPER, GLSL_NOISE, SKY_GLSL, patchMaterial, causticPatch, mergePatches, cloudTexture, dotTexture } from './util.js';
import { terrainGeometry, terrainMaterial } from './terrain.js';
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

export const BED = -40;                       // the seabed, about 40 m down
export const REST = new THREE.Vector3(0, BED + .09, 56); // where the turtle sleeps (its belly on the sand)

/* ---------------------------------------------------------------- shared shaders */
function oceanMaterial({ waves }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: waves,
    uniforms: {
      uTime: U.uTime, uSun: { value: SUN }, uAmp: { value: waves ? 1 : 0 }, uCentre: { value: new THREE.Vector2() },
      uHaze: { value: new THREE.Color('#D6E4E4') }, uHazeDensity: { value: 1 / 30000 }, uWhite: { value: 0 },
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
      uniform vec3 uSun, uHaze, uFogColor; uniform float uTime, uHazeDensity, uFogDensity, uWhite;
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
          vec3 body = mix(deep, scatter, clamp(vCrest * 1.6 + .25, 0., 1.) * .6 + pow(max(dot(-V, uSun), 0.), 3.) * .2);
          col = mix(body, skyColour(R, uSun), F);
          float sd = max(dot(R, uSun), 0.);
          col += vec3(1., .94, .82) * (pow(sd, 900.) * 9. + pow(sd, 60.) * .2);
          float foam = smoothstep(.36, .5, vCrest + (fbm(vW.xz * .9 + uTime * .2) - .5) * .18) * near;
          col = mix(col, ${L('#F2F6F4')}, foam * .45);
          alpha = mix(.8, 1., F);
          col = mix(col, uHaze, 1. - exp(-dist * uHazeDensity));
          col = mix(col, vec3(1.), uWhite);
        } else {
          // From below: the bright circle straight up (Snell's window), mirror-dark beyond it.
          float up = -V.y;
          float win = smoothstep(.6, .8, up);
          float shimmer = .5 + .5 * sin((N.x + N.z) * 60. + uTime * 2.);
          col = mix(${L('#0E4E62')} * .6, ${L('#BFEFF0')}, win) + shimmer * .06 * win;
          alpha = 1.;
          col = mix(col, uFogColor, 1. - exp(-uFogDensity * uFogDensity * dist * dist));
        }
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function skyDome(radius) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUN }, uWhite: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uSun; uniform float uWhite; varying vec3 vDir; ${SKY_GLSL}
      void main(){ gl_FragColor = vec4(mix(skyColour(normalize(vDir), uSun), vec3(1.), uWhite), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
}

// Merge many small meshes (branches of a coral) into one geometry: one draw call per colony.
function mergeParts(parts) {
  let nv = 0, ni = 0;
  for (const { g } of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { g, m } of parts) {
    nm.getNormalMatrix(m);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); pos.set([v.x, v.y, v.z], (vo + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
    else for (let i = 0; i < p.count; i++) idx[io + i] = vo + i;
    vo += p.count; io += g.index ? g.index.count : p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/* ---------------------------------------------------------------- the scene */
export function createSea(renderer, honiara, tier) {
  const light = tier < 2;   // phones and slower machines get fewer, simpler things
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
  pmrem.dispose();

  const sky = skyDome(80000);
  scene.add(sky);
  // Underwater backdrop: a tone-mapped dome in the haze colour, so it matches fogged objects exactly.
  const waterDome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  waterDome.renderOrder = -1;
  scene.add(waterDome);

  const sun = new THREE.DirectionalLight(0xFFF1DA, 2.6);
  sun.position.copy(SUN).multiplyScalar(100);
  const hemi = new THREE.HemisphereLight(0xDCEDF0, 0x2E5D52, .9);
  const fill = new THREE.PointLight(0xBFEFEA, 0, 18, 1.3);
  scene.add(sun, sun.target, hemi, fill);
  for (const l of [sun, hemi, fill]) l.layers.enable(1);   // lights also reach the turtle's own layer

  // Ocean: a detailed wavy patch that follows the camera, and a flat sea out to the horizon.
  const seg = light ? 170 : 300;
  const oceanNear = new THREE.Mesh(new THREE.PlaneGeometry(500, 500, seg, seg).rotateX(-Math.PI / 2), oceanMaterial({ waves: true }));
  oceanNear.renderOrder = 2; oceanNear.frustumCulled = false;
  const oceanFar = new THREE.Mesh(new THREE.RingGeometry(200, 60000, 96, 12).rotateX(-Math.PI / 2), oceanMaterial({ waves: false }));
  oceanFar.position.y = -.02;
  scene.add(oceanNear, oceanFar);

  // Guadalcanal on the horizon: the real terrain at true height, in metres.
  const islandMat = terrainMaterial('backdrop');
  islandMat.uniforms.uHazeDensity.value = 1 / 42000;
  islandMat.uniforms.uCoast.value = 0;
  const island = new THREE.Mesh(terrainGeometry(honiara, { stride: light ? 2 : 1, shadows: false }), islandMat);
  island.scale.setScalar(1000);
  island.frustumCulled = false;
  scene.add(island);

  // Clouds: a few far ones over the mountains, and a bank the camera comes down out of.
  const cloudTex = [0, 1, 2, 3].map(cloudTexture);
  const clouds = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 4], transparent: true, depthWrite: false, opacity: .9, fog: false }));
    const a = (hash(i, 1, 9) - .5) * 2.4, d = 9000 + hash(i, 2, 9) * 22000;
    s.position.set(Math.sin(a) * d, 900 + hash(i, 3, 9) * 1200, Math.cos(a) * d);
    s.scale.set(2200 + hash(i, 4, 9) * 3000, 1100 + hash(i, 5, 9) * 1000, 1);
    clouds.add(s);
  }
  const bank = new THREE.Group();
  for (let i = 0; i < 30; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 4], transparent: true, depthWrite: false, opacity: .95, fog: false }));
    s.position.set((hash(i, 6, 9) - .5) * 700, 70 + hash(i, 7, 9) * 170, -720 + (hash(i, 8, 9) - .5) * 700);
    const k = 140 + hash(i, 9, 9) * 220; s.scale.set(k, k * .6, 1);
    bank.add(s);
  }
  scene.add(clouds, bank);

  /* -------- the turtle */
  const T = buildTurtle();
  scene.add(T.turtle);

  /* -------- seabed: flat, so that in the last shot it lines up as one straight edge */
  const bedH = () => BED;
  // Keep the camera's last move (sideways along the seabed to face the sleeping turtle) and the view
  // between the camera and the turtle clear of coral and rocks.
  const clearOfFinalShot = (x, z) => !(x < 2.5 && x > -14 && z > 42 && z < REST.z + 6);
  const sandMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xB8AA84, roughness: .95 }), 'sand', mergePatches({
    vertexHead: 'varying vec3 vSand;', vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vSand = (modelMatrix * vec4(position, 1.)).xyz;']],
    fragmentHead: 'varying vec3 vSand;\n' + GLSL_NOISE,
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      { float n = fbm(vSand.xz * .15);
        float ripple = .5 + .5 * sin(vSand.x * 2.2 + vSand.z * .9 + n * 6.);
        diffuseColor.rgb *= .86 + .14 * n + .06 * ripple; }`]],
  }, causticPatch(1.5)));
  const seabed = new THREE.Group();
  seabed.add(new THREE.Mesh(new THREE.PlaneGeometry(260, 260, 1, 1).rotateX(-Math.PI / 2).translate(0, BED, 45), sandMat));

  // Smooth boulders.
  const rockMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x75806F, roughness: .9 }), 'rock', causticPatch(1.2));
  for (let i = 0, n = 0; n < (light ? 18 : 30) && i < 300; i++) {
    const a = hash(i, 1, 2) * Math.PI * 2, r = 8 + hash(i, 3, 4) * 46, s = .5 + hash(i, 5, 6) * 2;
    const x = REST.x + Math.cos(a) * r + 6, z = REST.z + Math.sin(a) * r;
    if (!clearOfFinalShot(x, z)) continue;
    const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, k);
      const nn = 1 + noise2(v.x * 1.7 + i, v.z * 1.7 + v.y) * .18;
      p.setXYZ(k, v.x * nn, v.y * nn * .72, v.z * nn);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, rockMat);
    m.scale.setScalar(s); m.rotation.y = hash(i, 7, 8) * 6;
    m.position.set(x, BED + s * .15, z);
    seabed.add(m); n++;
  }

  // Branching coral: tapered branches that fork two or three times, merged into one mesh per colony.
  const coralCols = ['#D8A74A', '#DB7A5F', '#E9C987', '#A36A86', '#E8A2A0'];
  function coralColony(seed) {
    const parts = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    function branch(base, dir, len, r, depth, k) {
      const g = new THREE.CylinderGeometry(r * .72, r, len, 8, 1, true).translate(0, len / 2, 0);
      q.setFromUnitVectors(up, dir);
      parts.push({ g, m: new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1, 1)) });
      const end = base.clone().addScaledVector(dir, len);
      if (depth === 0) {   // a rounded tip
        parts.push({ g: new THREE.SphereGeometry(r * .75, 8, 6), m: new THREE.Matrix4().makeTranslation(end.x, end.y, end.z) });
        return;
      }
      const kids = 2 + (hash(seed, k, 3) > .55 ? 1 : 0);
      for (let c = 0; c < kids; c++) {
        const a = (c / kids) * Math.PI * 2 + hash(seed, k, c) * 2, tilt = .35 + hash(seed, k + 7, c) * .45;
        const d = new THREE.Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)).add(dir.clone().multiplyScalar(.6)).normalize();
        branch(end, d, len * (.68 + hash(seed, k, c + 4) * .12), r * .72, depth - 1, k * 3 + c + 1);
      }
    }
    branch(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), .32, .07, 3, 1);
    return mergeParts(parts);
  }
  const coralMats = coralCols.map((c, i) => patchMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: .7 }), 'coral', causticPatch(1)));
  for (let i = 0, n = 0; n < (light ? 10 : 18) && i < 300; i++) {
    const a = hash(i, 11, 2) * Math.PI * 2, r = 4 + hash(i, 13, 4) * 22;
    const x = REST.x + Math.cos(a) * r + 4, z = REST.z + Math.sin(a) * r;
    if (!clearOfFinalShot(x, z)) continue;
    const m = new THREE.Mesh(coralColony(i), coralMats[i % coralMats.length]);
    m.position.set(x, BED - .02, z); m.rotation.y = hash(i, 15, 1) * 6; m.scale.setScalar(1.4 + hash(i, 16, 1) * 1.4);
    seabed.add(m); n++;
  }
  // Sea fans: lacy flat fans that sway (the holes are cut in the shader).
  const fanMat = (c, key) => patchMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: .8, side: THREE.DoubleSide }), key, mergePatches({
    uniforms: { uTime: U.uTime }, vertexHead: 'uniform float uTime; varying vec2 vFan;',
    vertex: [['#include <begin_vertex>', `#include <begin_vertex>
      vFan = position.xy;
      { vec3 ip = vec3(modelMatrix[3]); transformed.z += sin(uTime * .9 + ip.x + ip.z) * .06 * position.y; }`]],
    fragmentHead: 'varying vec2 vFan;\n' + GLSL_NOISE,
    fragment: [['#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec2 v = voronoi3(vec3(vFan * 9., 0.)); float lace = smoothstep(.05, .1, v.y - v.x);
        if (lace > .5 && length(vFan) > .12) discard; }`]],
  }, causticPatch(.9)));
  const fanMats = [fanMat('#9C5F7A', 'fan-a'), fanMat('#D9733F', 'fan-b')];
  const fanGeo = new THREE.CircleGeometry(1, 40, Math.PI * .12, Math.PI * .76);
  for (let i = 0, n = 0; n < (light ? 5 : 9) && i < 300; i++) {
    const a = hash(i, 17, 2) * Math.PI * 2, r = 6 + hash(i, 19, 4) * 20;
    const x = REST.x + Math.cos(a) * r + 5, z = REST.z + Math.sin(a) * r;
    if (!clearOfFinalShot(x, z)) continue;
    const m = new THREE.Mesh(fanGeo, fanMats[i % 2]);
    const s = .8 + hash(i, 21, 1) * .9;
    m.scale.set(s, s, s); m.position.set(x, BED, z); m.rotation.y = hash(i, 23, 1) * 6;
    seabed.add(m); n++;
  }
  // Rounded brain corals.
  const brainMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xC9A86F, roughness: .85 }), 'brain', mergePatches({
    vertexHead: 'varying vec3 vB;', vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vB = position;']],
    fragmentHead: 'varying vec3 vB;\n' + GLSL_NOISE,
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      { vec2 v = voronoi3(vB * 7.); diffuseColor.rgb *= .78 + .35 * smoothstep(.0, .12, v.y - v.x); }`]],
  }, causticPatch(1)));
  for (let i = 0, n = 0; n < (light ? 6 : 10) && i < 300; i++) {
    const a = hash(i, 25, 2) * Math.PI * 2, r = 4 + hash(i, 27, 4) * 18, s = .4 + hash(i, 29, 3) * .6;
    const x = REST.x + Math.cos(a) * r + 4, z = REST.z + Math.sin(a) * r;
    if (!clearOfFinalShot(x, z)) continue;
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), brainMat);
    m.scale.set(s, s * .65, s); m.position.set(x, BED, z);
    seabed.add(m); n++;
  }
  // Seagrass: soft ribbons, darker at the root and lighter at the tip, swaying in the shader.
  const GRASS = light ? 450 : 900;
  const blade = new THREE.PlaneGeometry(.09, 1, 1, 8).translate(0, .5, 0);
  const grassMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75, side: THREE.DoubleSide }), 'grass', mergePatches({
    uniforms: { uTime: U.uTime }, vertexHead: 'uniform float uTime; varying float vK;',
    vertex: [['#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(instanceMatrix[3]); float ph = ip.x * 1.7 + ip.z * 1.3; float k = position.y; vK = k;
        transformed.x += (sin(uTime * .9 + ph) * .3 + .12) * k * k;
        transformed.z += cos(uTime * .7 + ph) * .14 * k * k; }`]],
    fragmentHead: 'varying float vK;',
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(${L('#5E8A4E')}, ${L('#B5D081')}, smoothstep(0., 1., vK));`]],
  }, causticPatch(.8)));
  const grass = new THREE.InstancedMesh(blade, grassMat, GRASS);
  const dummy = new THREE.Object3D(), gc = new THREE.Color();
  for (let i = 0, n = 0; n < GRASS && i < GRASS * 4; i++) {
    const a = hash(i, 31, 2) * Math.PI * 2, r = 1.8 + Math.pow(hash(i, 33, 4), .7) * 26;
    const x = REST.x + Math.cos(a) * r + 3, z = REST.z + Math.sin(a) * r;
    if (!clearOfFinalShot(x, z)) continue;
    dummy.position.set(x, BED - .02, z);
    dummy.rotation.set(0, hash(i, 35, 5) * 6.28, 0);
    dummy.scale.set(1, .45 + hash(i, 37, 6) * .8, 1);
    dummy.updateMatrix();
    grass.setMatrixAt(n, dummy.matrix);
    grass.setColorAt(n, gc.set(['#FFFFFF', '#E8F0DA', '#F2F6E8'][n % 3]));
    n++;
  }
  seabed.add(grass);
  scene.add(seabed);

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

  /* -------- marine snow, fish and bubbles */
  const SNOW = light ? 1200 : 2600, sp = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) { sp[i * 3] = (hash(i, 41, 1) - .5) * 50 - 2; sp[i * 3 + 1] = -hash(i, 43, 2) * 42; sp[i * 3 + 2] = 62 - hash(i, 45, 3) * 72; }
  const snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)),
    new THREE.PointsMaterial({ color: 0xD8F0EC, size: .05, map: dotTexture(), transparent: true, opacity: .6, depthWrite: false }));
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

  /* -------- the beige footer band, drawn in screen space below the seabed line */
  const bandScene = new THREE.Scene(), bandCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: PAPER, toneMapped: false, depthTest: false, depthWrite: false }));
  bandScene.add(band);

  /* -------- the sleeping turtle's Z's: page text (crisp at any size) kept over its mouth */
  const zLayer = document.querySelector('.home3d__zzz');
  const mouthLocal = new THREE.Vector3(0, .12, 2.05), mouthScreen = new THREE.Vector3();
  let zNext = 0, zCount = 0, restNow = 0, timeNow = 0;
  function updateZs(w, h) {
    if (!zLayer) return;
    const asleep = restNow > .95 && T.turtle.visible;
    zLayer.style.opacity = asleep ? '1' : '0';
    if (!asleep) return;
    mouthScreen.copy(mouthLocal).applyMatrix4(T.turtle.matrixWorld).project(camera);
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
  const fogShallow = new THREE.Color('#2C8796'), fogDeep = new THREE.Color('#0A2C3C'), tmp = new THREE.Color();
  const look = new THREE.Vector3(), mouth = new THREE.Vector3();
  let wasUnder = false, lastPos = new THREE.Vector3(), trail = 0, under = false;
  let final = null;

  // st: { t, dt, camPos, camLook, turtle: { pos, dir, roll, speed, rest, lookUp, droop, visible },
  //       white (0..1: still coming out of the cloud), final: null | { lineY, bandY, layered } }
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

    const cs = waveH(camera.position.x, camera.position.z, t);
    under = camera.position.y < cs;
    const deep = smooth(0, 38, Math.max(0, -camera.position.y));
    if (under) {
      tmp.copy(fogShallow).lerp(fogDeep, deep);
      scene.fog.color.copy(tmp); scene.fog.density = lerp(.026, .058, deep);
      waterDome.material.color.copy(tmp); scene.environment = envUnder; scene.environmentIntensity = lerp(.7, .38, deep);
      hemi.color.set(0x7CC6C9).lerp(fogDeep, deep * .45); hemi.groundColor.set(0x0B2F3A); hemi.intensity = lerp(1.4, .85, deep);
      // Water soaks up red light first, so everything below the surface is lit blue-green.
      sun.color.set(0xA8E6E2); sun.intensity = lerp(1.4, .45, deep);
      fill.color.set(0x9FD8D6); fill.intensity = lerp(1.6, 3.2, deep);
      U.uCaust.value = lerp(1.25, .5, deep);
      rayMat.uniforms.uRays.value = lerp(1, .35, deep);
    } else {
      scene.fog.color.set(0xD6E4E4); scene.fog.density = 0;
      scene.environment = envAbove; scene.environmentIntensity = 1;
      hemi.color.set(0xDCEDF0); hemi.groundColor.set(0x2E5D52); hemi.intensity = .9;
      sun.color.set(0xFFF1DA); sun.intensity = 2.6; fill.intensity = 0;
      U.uCaust.value = .9; rayMat.uniforms.uRays.value = 0;
    }
    // Coming out of the cloud: everything above water starts white and clears.
    const white = st.white || 0;
    sky.material.uniforms.uWhite.value = white;
    for (const m of [oceanNear.material, oceanFar.material]) {
      m.uniforms.uFogColor.value.copy(scene.fog.color); m.uniforms.uFogDensity.value = scene.fog.density;
      m.uniforms.uWhite.value = white;
    }
    islandMat.uniforms.uFade.value = 1 - white;
    bank.visible = white > .001 || camera.position.y > 40;
    fill.position.copy(camera.position).lerp(tt.pos, .15);   // just in front of the camera: lights the turtle's face
    sky.visible = clouds.visible = island.visible = !under;
    seabed.visible = snow.visible = rays.visible = fish.visible = under;
    waterDome.visible = under;
    sky.position.copy(camera.position); waterDome.position.copy(camera.position);
    const cell = 500 / seg;
    oceanNear.position.set(Math.round(camera.position.x / cell) * cell, 0, Math.round(camera.position.z / cell) * cell);
    oceanNear.material.uniforms.uCentre.value.set(oceanNear.position.x, oceanNear.position.z);
    oceanFar.position.x = camera.position.x; oceanFar.position.z = camera.position.z;
    for (const r of rays.children) r.position.set(tt.pos.x + r.userData.ox, 0, tt.pos.z + r.userData.oz);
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
    const surf = waveH(tt.pos.x, tt.pos.z, t);
    const tUnder = tt.pos.y < surf - .25;
    if (tUnder && !wasUnder && T.turtle.visible) for (let i = 0; i < 40; i++) spawn(tt.pos, 1, .8 + Math.random() * 1.6, .015 + Math.random() * .04);
    wasUnder = tUnder;
    trail += tt.pos.distanceTo(lastPos); lastPos.copy(tt.pos);
    T.turtle.updateMatrixWorld();
    if (tUnder && trail > .35 && (tt.rest || 0) < .5) { trail = 0; spawn(mouth.set(0, .15, 2.05).applyMatrix4(T.turtle.matrixWorld), .08, .7 + Math.random() * .5, .01 + Math.random() * .02); }
    if (trail > 3) trail = 0;   // after a jump in scroll position, don't fire a burst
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
  return { scene, camera, update, render, resize, turtle: T, isUnder: () => under };
}
