// The seabed, about 40 m down (DESIGN.md section 7), drawn after reference photos of sandy reef
// floors: pale sand rippled by the current over long, low swells, with the sunset's light playing over
// it in a net of gold-edged lines; rough rocks half sunk in it, some bare and dark, some furred with
// olive and yellow-green algae like old coral heads, with rubble around them; sparse tufts of weed;
// and the odd starfish.
//
// The sand itself is flat: its ripples and swells are only in the shading. In the last shot the
// camera sits at sand level and the seabed has to collapse into one straight line, the footer's top
// edge; real bumps in the sand would stick up above it.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, lerp, L, U, GLSL_NOISE, CAUSTIC_GLSL, patchMaterial, causticPatch, mergePatches } from './util.js';

const TAU = Math.PI * 2;
const SHADES = 24;   // how many rocks darken the sand around their feet (the sand's shader loops over them)

// The outcrops, in metres: [x, z, size across, algae cover 0..1]. The way down and the seabed stop look
// east (+x) from about x = -9, and the water hides anything much past 20 m, so most of them sit close,
// either side of the turtle's path; a few farther off are half lost in the blue. The last shot looks
// along +x from x = -6 at the turtle's z (56), so +z is to its right, under the partners: rocks there
// stay low. The turtle's resting place and the camera's way down stay clear (clear() in sea-scene.js).
const OUTCROPS = [
  [8.5, 43.5, 2.2, .5], [12, 37.5, 1.7, .85], [4, 33, 1.3, .3], [7, 65, 1.6, .7], [13, 70, 1.2, .3],
  [24, 47, 2.6, .85], [-4, 30, 1.6, .4], [30, 66, 2, .4], [20, 28, 1.8, .7], [-15, 72, 1.4, .5], [-17, 39, 1.5, .4],
];
const STARFISH = [[3.6, 50.5, .4], [5.2, 59.5, 4.6], [-7, 38, 2.1]];   // [x, z, turn]
// Where the loose stones, single rocks and weed are scattered: the part of the seabed the cameras see.
const SCATTER = { x: -14, w: 38, z: 26, d: 48 };

// 3D value noise, -1..1, for shaping the rocks (deterministic: the same seabed on every load).
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a, b, c) => hash(xi + a, yi + b, zi + c);
  return lerp(
    lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v),
    lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1;
}

// A rock about 2 m across before scaling, its base at y = 0: a lumpy ball broken by a few flat faces,
// as weathered reef rock is, or (round) a smoother, wider mound like an old coral head; flattened
// underneath, where it sits in the sand.
function rockGeometry(seed, detail, round = false) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);                        // shared corners, so the shading comes out smooth
  const p = g.attributes.position, v = new THREE.Vector3(), o = seed * 13.7;
  const stretch = round
    ? new THREE.Vector3(1.1 + hash(seed, 1, 5) * .3, .55 + hash(seed, 2, 5) * .15, 1 + hash(seed, 3, 5) * .3)
    : new THREE.Vector3(.85 + hash(seed, 1, 5) * .5, .5 + hash(seed, 2, 5) * .35, .75 + hash(seed, 3, 5) * .45);
  const cuts = round ? [] : [0, 1, 2].map(k => ({
    n: new THREE.Vector3(hash(seed, k, 11) - .5, hash(seed, k, 12) * .9 - .15, hash(seed, k, 13) - .5).normalize(),
    d: .72 + hash(seed, k, 14) * .18,
  }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let r = 1 + noise3(v.x * 1.5 + o, v.y * 1.5, v.z * 1.5 - o) * (round ? .16 : .28)
              + noise3(v.x * 3.7 - o, v.y * 3.7 + o, v.z * 3.7) * (round ? .1 : .09)
              + noise3(v.x * 9 + o, v.y * 9, v.z * 9) * (round ? .045 : .035);
    for (const c of cuts) { const dn = v.dot(c.n); if (dn > .05) r = Math.min(r, c.d / dn); }   // the broken faces
    v.multiplyScalar(r).multiply(stretch);
    const floor = -.25 * stretch.y;
    if (v.y < floor) v.y = floor + (v.y - floor) * .15;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox.min.y, 0);
  return g;
}

// Many parts in one geometry, so a whole group is one draw call. With `cover` and `shade` given, each
// part also keeps them for the rock shader: how much algae covers it, and how light or dark it is.
function merge(parts) {
  let nv = 0, ni = 0;
  for (const { g } of parts) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), rock = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  for (const { g, m, cover = 0, shade = .5 } of parts) {
    nm.getNormalMatrix(m);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); pos.set([v.x, v.y, v.z], (vo + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + i) * 3);
      rock[(vo + i) * 2] = cover; rock[(vo + i) * 2 + 1] = shade;
    }
    for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
    vo += p.count; io += g.index.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('rock', new THREE.BufferAttribute(rock, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/* ---------------------------------------------------------------- shading */

// The sand's shape (metres), only for its shading: ripples about 35 cm apart whose lines wander with
// the current and fade in and out in patches, over long, low swells. Returns its slope (x, z) and how
// high up a ripple the point is (0 in a trough, 1 on a crest).
const SAND_GLSL = /* glsl */`
  vec3 sandShape(vec2 p) {
    float f1 = fbm(p * .07), f2 = fbm(p * .11 + 7.3);
    vec2 dir = vec2(.94, .34);                       // the crests run across this, so they face the stops' cameras
    // The crests meander: a slow bend over tens of metres, and a quicker wander over a metre or two
    // that pushes them most of a ripple sideways, so they curve, split and join as in the photos.
    float ph = dot(p, dir) * 18. + f1 * 20. + fbm(p * .4 + 3.1) * 12.;
    // Patches of strong and faint ripples, and none where they'd be finer than the pixels: there they
    // would turn into flat stripes and shimmer.
    float amount = smoothstep(.22, .68, f2) * (1. - smoothstep(.45, 1.2, fwidth(ph)));
    float h = sin(ph) + .35 * sin(2. * ph + 1.2);    // a long gentle side and a steeper one
    float dh = cos(ph) + .7 * cos(2. * ph + 1.2);
    vec2 slope = dir * (18. * .016 * dh * amount);   // about 1.5 cm high
    vec2 k1 = vec2(.42, .91), k2 = vec2(-.8, .6);    // two long, crossing swells
    slope += k1 * (.11 * cos(dot(p, k1) * .55 + f1 * 3.)) + k2 * (.05 * cos(dot(p, k2) * .37));
    return vec3(slope, mix(.5, (h + 1.35) / 2.7, amount));
  }
`;

// Tilts a surface's normal by the slope of a small height (metres) painted on it, from how the surface
// and the height change from one pixel to the next (so no texture is needed).
const BUMP_GLSL = /* glsl */`
  vec3 bumpNormal(vec3 surfPos, vec3 n, float h) {
    vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * n - grad);
  }
`;

function sandMaterial(light, shades, turtle) {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xE9E3D0, roughness: .95 }), 'seabed-sand-' + (light ? 'l' : 'f'), {
    uniforms: { uTime: U.uTime, uCaust: U.uCaust, uShade: { value: shades }, uTurtle: { value: turtle } },
    vertexHead: 'varying vec3 vSand;',
    vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vSand = (modelMatrix * vec4(position, 1.)).xyz;']],
    fragmentHead: `uniform float uTime, uCaust; uniform vec4 uShade[${SHADES}]; uniform vec4 uTurtle; varying vec3 vSand;\n`
      + GLSL_NOISE + CAUSTIC_GLSL + SAND_GLSL,
    fragment: [
      ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 sandSh = sandShape(vSand.xz);
        float sandShade = 1.;
        float sandGraze = smoothstep(.03, .3, normalize(cameraPosition - vSand).y);
        {
          // (From sand level, in the last shot, the ripples flatten out: close up at that angle they'd
          // only show as a few broad stripes.)
          vec2 sandSlope = sandSh.xy * mix(.15, 1., sandGraze);
          normal = normalize((viewMatrix * vec4(normalize(vec3(-sandSlope.x, 1., -sandSlope.y)), 0.)).xyz);
          // Pale sand, a touch darker in the troughs and in drifts where fine debris settles, with a grain.
          float drift = smoothstep(.5, .8, fbm(vSand.xz * .35 + 11.));
          diffuseColor.rgb *= mix(.72, 1.04, sandSh.z) * (.95 + .08 * vnoise(vSand.xz * 37.)) * (1. - .1 * drift);
          // Seen from low down (the last shot is at sand level) the ripples hide their own lit faces, so
          // the sand looks darker there and the light's net doesn't show.
          sandShade *= mix(.82, 1., sandGraze);
          // Rocks, and the turtle when it's down here, shade the sand around them.
          for (int i = 0; i < ${SHADES}; i++) {
            vec4 r = uShade[i];
            sandShade *= 1. - r.w * (1. - smoothstep(r.z * .5, r.z * 1.5, length(vSand.xz - r.xy)));
          }
          sandShade *= 1. - uTurtle.w * (1. - smoothstep(uTurtle.z * .25, uTurtle.z, length(vSand.xz - uTurtle.xy)));
          diffuseColor.rgb *= sandShade;
        }`],
      // The sunset's light through the waves, focused into a net of bright lines on the sand: on wide
      // screens each line has a gold edge (the same net, nudged a little) around a pale core.
      ['#include <opaque_fragment>', `{
          float fade = (1. - smoothstep(14., 40., length(vSand - cameraPosition))) * sandGraze;
          vec2 cuv = vSand.xz * .3;
          float core = caustic(cuv, uTime * .45);
          ${light
            ? `vec3 net = ${L('#F6D6A8')} * core * 1.1;`
            : `float warm = caustic(cuv + vec2(.016, .009), uTime * .45);
          vec3 net = ${L('#FFA94D')} * warm * 1.05 + ${L('#D4F4EF')} * core * .6;`}
          outgoingLight += net * uCaust * fade * sandShade * (.55 + .45 * sandSh.z);
        }
        #include <opaque_fragment>`],
    ],
  });
}

function rockMaterial(bed) {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), 'seabed-rock', mergePatches({
    vertexHead: 'attribute vec2 rock; varying vec2 vRock;',
    vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vRock = rock;']],
    fragmentHead: 'varying vec2 vRock;\n' + GLSL_NOISE + BUMP_GLSL,
    fragment: [['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 wN = normalize((vec4(normal, 0.) * viewMatrix).xyz);   // which way the face turns, in the world
        vec3 q = vWPos;
        float n1 = fbm(q.xz * 1.6 + q.y * 1.1), n2 = vnoise(q.xz * 6.5 + q.y * 3.7);
        // Rough and pitted close up (farther off, the bumps would only glitter).
        float near = 1. - smoothstep(10., 26., length(q - cameraPosition));
        normal = bumpNormal(-vViewPosition, normal, ((n1 - .5) * .05 + (n2 - .5) * .02) * near);
        // Bare rock: dark grey-brown, with patches of rusty red crust.
        vec3 bare = mix(${L('#33332C')}, ${L('#6A6455')}, n1);
        bare = mix(bare, ${L('#7A4A3C')}, smoothstep(.62, .85, n2) * .5);
        // Algae on the faces turned up to the light: olive in the hollows, yellow-green on the tops.
        float cover = vRock.x;
        float moss = smoothstep(.8 - cover * .95, 1.1 - cover * .6, wN.y + (n1 - .5) * .8);
        vec3 algae = mix(${L('#475A2B')}, ${L('#A1A548')}, smoothstep(.2, .9, n2 * .6 + wN.y * .4));
        vec3 col = mix(bare, algae, moss);
        col *= mix(.5, 1., smoothstep(-.7, .35, wN.y));               // dark undersides and hollows
        col *= .82 + .36 * vRock.y;                                    // each rock a shade lighter or darker
        // Sand drifted against its foot.
        col = mix(col, ${L('#D8D2BE')}, smoothstep(${(bed + .3).toFixed(2)}, ${(bed - .02).toFixed(2)}, q.y) * .5);
        diffuseColor.rgb = col;
        roughnessFactor = mix(.95, .85, moss);
      }`]],
  }, causticPatch(1.1)));
}

// A tuft of weed: a few thin blades fanning out from one root, 15 to 50 cm tall.
function tuftGeometry(seed) {
  const blades = 6 + Math.floor(hash(seed, 0, 3) * 4), parts = [];
  for (let b = 0; b < blades; b++) {
    const h = .14 + hash(seed, b, 1) * .36, w = .018 + hash(seed, b, 2) * .014;
    const g = new THREE.PlaneGeometry(w, h, 1, 5).translate(0, h / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) / h * .75));   // narrowing to the tip
    const m = new THREE.Matrix4().makeRotationY(b / blades * TAU + hash(seed, b, 3))
      .multiply(new THREE.Matrix4().makeRotationX(-(.08 + hash(seed, b, 4) * .38)))   // leaning outward
      .setPosition((hash(seed, b, 5) - .5) * .04, 0, (hash(seed, b, 6) - .5) * .04);
    parts.push({ g, m });
  }
  return merge(parts);
}

function weedMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, side: THREE.DoubleSide }), 'seabed-weed', mergePatches({
    uniforms: { uTime: U.uTime }, vertexHead: 'uniform float uTime; varying float vK;',
    // Swaying in the current, more at the tips.
    vertex: [['#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(instanceMatrix[3]); float ph = ip.x * 1.7 + ip.z * 1.3; float k = clamp(position.y / .5, 0., 1.); vK = k;
        transformed.x += (sin(uTime * .8 + ph) * .06 + .02) * k * k;
        transformed.z += cos(uTime * .6 + ph) * .04 * k * k; }`]],
    fragmentHead: 'varying float vK;',
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(${L('#2C3A1E')}, ${L('#7A7B3C')}, smoothstep(0., 1., vK));`]],
  }, causticPatch(.6)));
}

// A starfish lying on the sand, about 25 cm across.
function starfishGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU, r = i % 2 ? .036 : .1;
    if (i === 0) s.moveTo(Math.sin(a) * r, Math.cos(a) * r); else s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .008, bevelEnabled: true, bevelThickness: .012, bevelSize: .014, bevelSegments: 3, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox.min.y, 0);
  return g;
}

function starfishMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7 }), 'seabed-star', mergePatches({
    vertexHead: 'varying vec2 vStar;', vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vStar = position.xz;']],
    fragmentHead: 'varying vec2 vStar;\n' + GLSL_NOISE,
    // Slate blue in the middle, warming to orange-tan along the arms, and covered in little bumps.
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = mix(${L('#3F5A66')}, ${L('#C98D52')}, smoothstep(.02, .085, length(vStar)))
        * (.8 + .35 * smoothstep(.45, .8, vnoise(vStar * 160.)));`]],
  }, causticPatch(1)));
}

/* ---------------------------------------------------------------- the seabed */
// bed: the sand's height; rest: where the turtle sleeps; clear(x, z): false where nothing may stand.
// Returns the group to add to the scene, and update(turtlePosition) for the turtle's shadow on the sand.
export function buildSeabed({ light, bed, rest, clear }) {
  const group = new THREE.Group();
  const shades = Array.from({ length: SHADES }, () => new THREE.Vector4(0, 0, 1, 0));
  const turtle = new THREE.Vector4(rest.x, rest.z, 1.1, 0);
  let nShade = 0;
  const shadeAt = (x, z, r, w) => { if (nShade < SHADES) shades[nShade++].set(x, z, r, w); };

  const sand = new THREE.Mesh(new THREE.PlaneGeometry(260, 260, 1, 1).rotateX(-Math.PI / 2).translate(0, bed, 45), sandMaterial(light, shades, turtle));
  group.add(sand);

  // The outcrops: a main rock, smaller ones leaning on it, an algae-covered mound beside the mossier
  // ones, all sunk a little into the sand; rubble and weed around their feet.
  const detail = light ? 2 : 3, parts = [], rubble = [], tufts = [];
  const place = (x, z, size, cover, seed, round = false) => {
    const s = size / 2;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, bed - .06 * size, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hash(seed, 7, 1) * TAU, 0)), new THREE.Vector3(s, s, s));
    parts.push({ g: rockGeometry(seed, round ? detail + 1 : detail, round), m, cover, shade: hash(seed, 8, 1) });
  };
  OUTCROPS.forEach(([x, z, size, cover], k) => {
    place(x, z, size, cover, k * 10 + 1);
    shadeAt(x, z, size * .6, .42);
    const n = light ? 1 : 2 + Math.floor(hash(k, 1, 2) * 2);
    for (let i = 0; i < n; i++) {
      const a = hash(k, i, 3) * TAU, r = size * (.55 + hash(k, i, 4) * .5), s = size * (.3 + hash(k, i, 5) * .35);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!clear(px, pz)) continue;
      place(px, pz, s, Math.min(1, cover + (hash(k, i, 6) - .5) * .4), k * 10 + 2 + i);
      shadeAt(px, pz, s * .6, .3);
    }
    if (cover > .55) {   // an old coral head, furred all over
      const a = hash(k, 9, 3) * TAU, r = size * .8, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (clear(px, pz)) { place(px, pz, size * .85, 1, k * 10 + 7, true); shadeAt(px, pz, size * .55, .3); }
    }
    for (let i = 0; i < (light ? 8 : 16); i++) {
      const a = hash(k, i, 21) * TAU, r = size * (.6 + Math.pow(hash(k, i, 22), .7) * 1.8);
      rubble.push([x + Math.cos(a) * r, z + Math.sin(a) * r, k * 100 + i]);
    }
    for (let i = 0; i < (light ? 2 : 4); i++) {
      const a = hash(k, i, 31) * TAU, r = size * (.5 + hash(k, i, 32) * .9);
      tufts.push([x + Math.cos(a) * r, z + Math.sin(a) * r, k * 100 + i]);
    }
  });
  // Single rocks and loose rubble scattered between the outcrops, and the weed thinly over all of it.
  const S = SCATTER;
  for (let i = 0; i < (light ? 8 : 16); i++) {
    const x = S.x + hash(i, 41, 1) * S.w, z = S.z + hash(i, 42, 1) * S.d, s = .35 + hash(i, 43, 1) * .6;
    if (!clear(x, z)) continue;
    place(x, z, s, hash(i, 44, 1) * .7, 500 + i);
  }
  for (let i = 0; i < (light ? 40 : 80); i++) rubble.push([S.x + hash(i, 51, 1) * S.w, S.z + hash(i, 52, 1) * S.d, 900 + i]);
  for (let i = 0; i < (light ? 30 : 60); i++) tufts.push([S.x + hash(i, 61, 1) * S.w, S.z + hash(i, 62, 1) * S.d, 950 + i]);

  const rockMat = rockMaterial(bed);
  group.add(new THREE.Mesh(merge(parts), rockMat));

  // Rubble: a handful of small stone shapes, repeated.
  const dummy = new THREE.Object3D();
  const keep = list => list.filter(([x, z]) => clear(x, z));
  const stones = [0, 1, 2, 3].map(k => {
    const g = rockGeometry(700 + k, 1);
    g.setAttribute('rock', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => i % 2 ? hash(k, 3, 9) : .15 + hash(k, 2, 9) * .3), 2));
    return g;
  });
  const loose = keep(rubble);
  stones.forEach((g, k) => {
    const mine = loose.filter((_, i) => i % stones.length === k);
    const mesh = new THREE.InstancedMesh(g, rockMat, mine.length);
    mine.forEach(([x, z, seed], i) => {
      const s = .04 + Math.pow(hash(seed, 1, 7), 2) * .14;
      dummy.position.set(x, bed - .2 * s, z); dummy.rotation.set(0, hash(seed, 2, 7) * TAU, 0); dummy.scale.setScalar(s);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  });

  // Weed: two tuft shapes, each copy turned, sized and tinted a little differently.
  const weedMat = weedMaterial(), tint = new THREE.Color();
  const growing = keep(tufts);
  [0, 1].forEach(k => {
    const mine = growing.filter((_, i) => i % 2 === k);
    const mesh = new THREE.InstancedMesh(tuftGeometry(300 + k), weedMat, mine.length);
    mine.forEach(([x, z, seed], i) => {
      dummy.position.set(x, bed - .01, z); dummy.rotation.set(0, hash(seed, 3, 7) * TAU, 0); dummy.scale.setScalar(.7 + hash(seed, 4, 7) * .7);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.setHSL(.17 + hash(seed, 5, 7) * .06, .25, .45 + hash(seed, 6, 7) * .2));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  });

  const starGeo = starfishGeometry(), starMat = starfishMaterial();
  for (const [x, z, turn] of STARFISH.slice(0, light ? 2 : 3)) {
    const m = new THREE.Mesh(starGeo, starMat);
    m.position.set(x, bed - .004, z); m.rotation.y = turn;
    group.add(m);
  }

  // The turtle's soft shadow on the sand, as it comes down to it and while it sleeps.
  function update(turtlePos) {
    const above = turtlePos.y - bed;
    turtle.set(turtlePos.x, turtlePos.z, 1.15, .4 * (1 - Math.min(1, Math.max(0, (above - .2) / 3))));
  }
  return { group, update };
}
