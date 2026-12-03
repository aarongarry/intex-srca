// The 3D home page's sea turtle, built from mathematical surfaces (no modelling program needed).
// The shell plates and skin scales are painted by shaders, so the mesh stays clean and smooth.
import * as THREE from 'three';
import { GLSL_NOISE, L, patchMaterial, causticPatch, mergePatches } from './util.js';

// A grid surface: fn(u, v) -> [x, y, z]. wrapU closes the surface around u so there's no seam.
function gridGeometry(nu, nv, wrapU, fn) {
  const cols = wrapU ? nu : nu + 1;
  const pos = [], sv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
    const u = i / nu, v = j / nv, p = fn(u, v);
    pos.push(p[0], p[1], p[2]); sv.push(u, v);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const i1 = wrapU ? (i + 1) % nu : i + 1;
    const a = j * cols + i, b = j * cols + i1, c = (j + 1) * cols + i, d = (j + 1) * cols + i1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('sv', new THREE.Float32BufferAttribute(sv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Make sure faces point outwards: the highest vertex must have an upward normal.
  const p = g.attributes.position, n = g.attributes.normal;
  let top = 0; for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(top)) top = i;
  if (n.getY(top) < 0) {
    const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    g.computeVertexNormals();
  }
  return g;
}

// Shell outline seen from above: broad at the shoulders, tapering to the tail.
function outline(th) {
  const c = Math.cos(th), s = Math.sin(th);
  const Lz = c > 0 ? 1.0 : 1.24;
  const W = 0.9 * (1 - 0.22 * Math.max(0, -c) ** 2) * (1 + 0.04 * Math.max(0, c));
  const n = 2.25;
  const r = 1 / Math.pow(Math.pow(Math.abs(c) / Lz, n) + Math.pow(Math.abs(s) / W, n), 1 / n);
  return [r * s, r * c];
}

// Shell (v 0..0.5, top) and belly (v 0.5..1) as one closed smooth surface.
function bodyGeometry() {
  return gridGeometry(144, 96, true, (u, v) => {
    const th = u * Math.PI * 2, [ox, oz] = outline(th);
    if (v <= 0.5) {
      const rho = v / 0.5;
      const dome = Math.pow(Math.max(0, 1 - Math.pow(rho, 2.3)), 0.52);
      const y = 0.4 * dome * (1 + 0.07 * Math.cos(th) * rho) + 0.025 * Math.exp(-Math.pow(Math.sin(th) * rho / 0.16, 2)) * (1 - rho);
      return [ox * rho, y, oz * rho];
    }
    const rb = (1 - v) / 0.5;
    const y = -0.16 * Math.pow(Math.max(0, 1 - rb * rb), 0.42);
    return [ox * rb, y, oz * rb];
  });
}

// A flipper: a tapered blade with a rounded leading edge, along -x (left) or +x (right).
function flipperGeometry(side, front) {
  const len = front ? 1.45 : 0.62;
  const g = gridGeometry(28, 48, true, (u, s) => {
    const phi = u * Math.PI * 2;
    let cz, hw, th;
    if (front) {
      cz = 0.12 - 0.62 * Math.pow(s, 1.7);
      hw = 0.035 + 0.19 * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * s)), 0.75) * (1 - 0.25 * s);
      th = 0.075 * Math.pow(1 - s, 0.8) + 0.012;
    } else {
      cz = -0.16 * s - 0.1 * s * s;
      hw = (0.035 + 0.16 * Math.pow(Math.sin(Math.PI * (0.12 + 0.7 * s)), 0.8)) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 8)));
      th = 0.05 * (1 - s) + 0.012;
    }
    // Direction across the blade, perpendicular to the centre line in the horizontal plane.
    const dzds = front ? -0.62 * 1.7 * Math.pow(Math.max(s, 1e-3), 0.7) : -0.16 - 0.2 * s;
    const tx = -len, tz = dzds, tl = Math.hypot(tx, tz);
    const ax = -tz / tl, az = tx / tl;            // across, pointing to the leading (front) edge
    const sgnA = az < 0 ? -1 : 1;
    const c = Math.cos(phi), sn = Math.sin(phi);
    const across = hw * c * sgnA;
    const thick = th * sn * (1 + 0.35 * c);       // thicker along the leading edge
    const x = -len * s + ax * across, z = cz + az * across;
    return [x * (side < 0 ? 1 : -1), thick, z];
  });
  // Distance along the flipper (0 root .. 1 tip) drives the bend in the shader.
  const sv = g.attributes.sv, fs = new Float32Array(sv.count);
  for (let i = 0; i < sv.count; i++) fs[i] = sv.getY(i);
  g.setAttribute('fs', new THREE.BufferAttribute(fs, 1));
  return g;
}

function headGeometry() {
  const g = new THREE.SphereGeometry(1, 64, 44);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = Math.max(z, 0);
    x *= 0.4 * (1 - 0.3 * f * f);
    y *= 0.33 * (1 - 0.22 * f * f) * (y > 0 ? 0.92 : 1);
    y -= 0.05 * f * f * f;                         // the beak curves down a little
    z *= 0.55;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------------- materials */
const SHELL_GLSL = /* glsl */`
  const vec2 SEEDS[13] = vec2[13](vec2(0., .62), vec2(0., .33), vec2(0., .03), vec2(0., -.28), vec2(0., -.58),
    vec2(.53, .46), vec2(.57, .15), vec2(.56, -.18), vec2(.45, -.49), vec2(-.53, .46), vec2(-.57, .15), vec2(-.56, -.18), vec2(-.45, -.49));
  vec3 shellColour(vec2 sv) {
    float th = sv.x * 6.2831853, v = sv.y;
    vec3 line = ${L('#D3C48F')};
    if (v <= .5) {
      float rho = v * 2.;
      vec2 p = vec2(sin(th), cos(th)) * rho;
      if (rho > .86) {                                  // marginal plates round the rim
        float seg = fract(sv.x * 22. + .5);
        float e = min(min(seg, 1. - seg) / 22. * 6.2831853, rho - .86);
        float w = fwidth(e) * 1.2;
        vec3 base = mix(${L('#3F7F52')}, ${L('#4A8858')}, step(.5, fract(sv.x * 11. + .25)));
        return mix(base, line, (1. - smoothstep(.0035, .0035 + w, e)) * .75);
      }
      int best = 0; float bd = 1e9;
      for (int i = 0; i < 13; i++) { float d = distance(p, SEEDS[i]); if (d < bd) { bd = d; best = i; } }
      float edge = .86 - rho;
      for (int j = 0; j < 13; j++) {
        if (j == best) continue;
        vec2 mid = (SEEDS[best] + SEEDS[j]) * .5, nrm = normalize(SEEDS[j] - SEEDS[best]);
        edge = min(edge, dot(mid - p, nrm));
      }
      float tone = fract(sin(float(best) * 12.9898) * 43758.5453);
      vec3 base = mix(${L('#245C3B')}, ${L('#367249')}, tone);
      vec2 rel = p - SEEDS[best];
      float streak = .5 + .5 * sin(atan(rel.y, rel.x) * 9. + tone * 6.);
      base *= 1.18 - .32 * smoothstep(0., .26, length(rel));      // lighter in the middle of each plate
      base *= .94 + .1 * streak * smoothstep(.03, .2, length(rel));
      float w = fwidth(edge) * 1.2;
      return mix(base, line, (1. - smoothstep(.004, .004 + w, edge)) * .75);
    }
    float rb = (1. - v) * 2.;
    if (rb > .8) return ${L('#3B6B4B')};                // underside of the rim
    vec2 p = vec2(sin(th), cos(th)) * rb / .8;
    float e = abs(p.x);
    e = min(e, min(abs(p.y - .5), min(abs(p.y - .12), min(abs(p.y + .25), abs(p.y + .6)))));
    float w = fwidth(e) * 1.2;
    return mix(${L('#E6D7AE')}, ${L('#C8B88A')}, 1. - smoothstep(.01, .01 + w, e));
  }
`;

function skinPatch(freq, key) {
  return {
    vertexHead: 'varying vec3 vObj;',
    vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vObj = position;']],
    fragmentHead: 'varying vec3 vObj;\n' + GLSL_NOISE,
    fragment: [['#include <color_fragment>', `#include <color_fragment>
      {
        vec2 vr = voronoi3(vObj * ${freq.toFixed(1)});
        float scaleLine = 1. - smoothstep(.035, .09, vr.y - vr.x);
        vec3 base = mix(${L('#4A6942')}, ${L('#6A8752')}, smoothstep(.15, .6, vr.x));
        base = mix(base, ${L('#B9B48A')}, smoothstep(.02, -.08, vObj.y) * .55);   // paler underneath
        diffuseColor.rgb = mix(base, ${L('#D7CFA2')}, scaleLine * .75);
      }`]],
  };
}

const bendPatch = bend => ({
  uniforms: { uBend: bend },
  vertexHead: 'attribute float fs; uniform float uBend;',
  vertex: [
    ['#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      { float a = uBend * fs * fs; float ca = cos(a), sa = sin(a);
        objectNormal.xy = vec2(objectNormal.x * ca - objectNormal.y * sa, objectNormal.x * sa + objectNormal.y * ca); }`],
    ['#include <begin_vertex>', `#include <begin_vertex>
      { float a = uBend * fs * fs; float ca = cos(a), sa = sin(a);
        transformed.xy = vec2(transformed.x * ca - transformed.y * sa, transformed.x * sa + transformed.y * ca); }`],
  ],
});

/* ---------------------------------------------------------------- build */
export function buildTurtle() {
  const turtle = new THREE.Group();   // placed and pointed along the swim path
  const body = new THREE.Group();     // bobs and breathes inside it
  turtle.add(body);

  const shellMat = patchMaterial(new THREE.MeshPhysicalMaterial({ roughness: .42, clearcoat: .75, clearcoatRoughness: .18 }), 'shell',
    mergePatches({
      vertexHead: 'attribute vec2 sv; varying vec2 vSv;',
      vertex: [['#include <begin_vertex>', '#include <begin_vertex>\n  vSv = sv;']],
      fragmentHead: 'varying vec2 vSv;\n' + SHELL_GLSL,
      fragment: [['#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = shellColour(vSv);']],
    }, causticPatch(1)));
  body.add(new THREE.Mesh(bodyGeometry(), shellMat));

  const skinMat = (freq, key, extra) => patchMaterial(new THREE.MeshPhysicalMaterial({ roughness: .58, clearcoat: .3, clearcoatRoughness: .45 }), key,
    mergePatches(skinPatch(freq, key), causticPatch(1), ...(extra ? [extra] : [])));

  // Neck and head.
  const neck = new THREE.CylinderGeometry(.17, .23, .55, 40, 6, true);
  neck.rotateX(Math.PI / 2 - .12);
  const neckMesh = new THREE.Mesh(neck, skinMat(16, 'skin-neck'));
  neckMesh.position.set(0, .0, .92);
  body.add(neckMesh);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, .03, 1.08);
  body.add(headPivot);
  const headMesh = new THREE.Mesh(headGeometry(), skinMat(9, 'skin-head'));
  headMesh.position.z = .38;
  headPivot.add(headMesh);

  // Eyes: glossy dark spheres. A skin-coloured lid sits just inside each one, so squashing the
  // eye shut shows the lid: that's the blink, and the closed eyes when it sleeps.
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x17120E, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 });
  const lidMat = new THREE.MeshPhysicalMaterial({ color: 0x5E7B4C, roughness: .6 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const lid = new THREE.Mesh(new THREE.SphereGeometry(.07, 24, 16), lidMat);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.074, 24, 16), eyeMat);
    lid.position.set(s * .315, .085, .6); eye.position.copy(lid.position);
    headPivot.add(lid, eye);
    eyes.push(eye);
  }

  // Tail.
  const tail = new THREE.ConeGeometry(.09, .36, 24, 4);
  tail.rotateX(-Math.PI / 2);
  const tailMesh = new THREE.Mesh(tail, skinMat(16, 'skin-tail'));
  tailMesh.position.set(0, -.04, -1.3);
  body.add(tailMesh);

  // Flippers hang from shoulder pivots; the pivot does the big stroke, the shader curls the blade.
  const flippers = [];
  for (const [side, front, pos, yaw] of [
    [-1, true, [-.6, -.03, .5], 0], [1, true, [.6, -.03, .5], 0],
    [-1, false, [-.48, -.06, -.82], .55], [1, false, [.48, -.06, -.82], -.55],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(...pos);
    pivot.rotation.y = yaw;
    const inner = new THREE.Group();
    const bend = { value: 0 };
    inner.add(new THREE.Mesh(flipperGeometry(side, front), skinMat(front ? 8 : 10, 'skin-flip', bendPatch(bend))));
    pivot.add(inner);
    body.add(pivot);
    flippers.push({ inner, side, front, bend });
  }

  turtle.scale.setScalar(.55);   // about 1.2 m nose to tail, a grown green turtle

  // ---- animation state
  let phase = 0, blinkAt = 2 + Math.random() * 3, blinkT = -1;
  function update(dt, t, { speed = 0, rest = 0, lookUp = 0, lookSide = 0, droop = 0 }) {
    phase += dt * (1.9 + Math.min(speed, 6) * .55) * (1 - rest * .85);
    const amp = 1 - rest;
    for (const f of flippers) {
      const s = f.side;
      if (f.front) {
        const lift = Math.sin(phase) * .55 * amp + (-.18) * rest - droop * 1.05; // rest on the sand; hang over the ledge at the footer
        f.inner.rotation.z = s * lift;
        f.inner.rotation.y = -s * (Math.cos(phase) * .3 * amp + .35 * rest * (1 - droop)); // tuck back when resting
        f.inner.rotation.x = Math.cos(phase) * .32 * amp;
        f.bend.value = s * (-.5 * Math.cos(phase) * amp - .1 * rest - .55 * droop); // the tip lags behind the stroke
      } else {
        const ph = phase + 1.4;
        f.inner.rotation.z = s * (Math.sin(ph) * .2 * amp - .1 * rest);
        f.inner.rotation.y = s * Math.cos(ph) * .22 * amp;
        f.bend.value = s * -.3 * Math.cos(ph) * amp;
      }
    }
    body.position.y = -Math.cos(phase) * .035 * amp;
    body.rotation.x = Math.sin(phase) * .035 * amp;
    // Breathing while asleep.
    const breathe = Math.sin(t * 1.1) * .012 * rest;
    body.scale.set(1 + breathe * .5, 1 + breathe, 1);
    headPivot.rotation.x = Math.sin(phase * .5) * .06 * amp + .16 * rest - lookUp * .5;   // negative = head up
    headPivot.rotation.y = Math.sin(t * .37) * .12 * (1 - rest * .7) * (1 - lookUp * .6) + lookSide;   // + turns it to its left

    // Blinks while awake; eyes close as it falls asleep.
    if (blinkT < 0 && t > blinkAt) blinkT = 0;
    let open = 1;
    if (blinkT >= 0) { blinkT += dt; open = Math.abs(1 - Math.min(2, blinkT / .09)); if (blinkT > .18) { blinkT = -1; blinkAt = t + 2.5 + Math.random() * 4; } }
    open = Math.min(open, 1 - smoothRest(rest));
    for (const e of eyes) e.scale.y = .08 + .92 * open;
  }
  const smoothRest = r => r < .6 ? 0 : Math.min(1, (r - .6) / .3);

  // Put every part on one render layer (0 = with the scene, 1 = drawn last, over the footer band).
  function setLayer(n) { turtle.traverse(o => o.layers.set(n)); }
  return { turtle, update, setLayer };
}
