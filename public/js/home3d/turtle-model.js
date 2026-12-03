// The sea turtle on the 3D home page: "Sea turtle" by C.J..Goldman (CC BY 4.0, credited in the
// home page footer), reduced and given a skeleton for the web by scripts/blender/prepare-turtle.py.
// The page moves its bones itself (there's no baked animation): the flippers stroke, the head looks
// around, up and sideways at the banners above the sea, and it sleeps on the seabed with its eyes closed.
// It offers the same controls as the drawn turtle in turtle.js, which stays as the fallback.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { patchMaterial, causticPatch, mergePatches, L } from './util.js';

export async function loadTurtleModel(url) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  return gltf.scene;
}

const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const MODEL_LENGTH = 54;          // the model's units, nose to the tips of the rear flippers
const LENGTH_M = 1.8;             // on the page: a large green turtle, the same size as the old one

export function turtleFromModel(root) {
  const turtle = new THREE.Group();   // placed and pointed along the swim path (faces +z)
  const body = new THREE.Group();     // bobs and breathes inside it
  turtle.add(body);
  // The file faces -z; turn it around and size it.
  root.rotation.y = Math.PI;
  root.scale.setScalar(LENGTH_M / MODEL_LENGTH);
  body.add(root);
  turtle.updateMatrixWorld(true);

  /* ---- materials: wet, slightly glossy, with the underwater rippling light */
  const closed = { value: 0 };   // 0 open .. 1 shut
  root.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;      // the bones move it outside its resting bounds
    if (o.isSkinnedMesh) {
      o.material = patchMaterial(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .6, clearcoat: .35, clearcoatRoughness: .4 }), 'turtle-model', causticPatch(1));
    } else if (o.name === 'TurtleEyes') {
      // Shut eyes: the eye takes on the skin colour around it.
      o.material = patchMaterial(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .2, clearcoat: 1, clearcoatRoughness: .05 }), 'turtle-eyes', mergePatches({
        uniforms: { uClosed: closed }, fragmentHead: 'uniform float uClosed;',
        fragment: [['#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, ${L('#7C7A63')}, uClosed);`]],
      }));
    } else if (o.name === 'TurtleEyeShine') {
      o.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .22, roughness: .03, clearcoat: 1, depthWrite: false });
    }
  });
  const shine = root.getObjectByName('TurtleEyeShine');

  /* ---- bones, and the directions each one turns in (worked out once, from the resting pose) */
  const bone = n => root.getObjectByName(n);
  const worldQ = o => o.getWorldQuaternion(new THREE.Quaternion());
  const turtleQinv = worldQ(turtle).invert();
  // A turn about an axis given in turtle space, expressed in the bone's parent space.
  function joint(name) {
    const b = bone(name);
    if (!b) return null;
    const parentQ = turtleQinv.clone().multiply(worldQ(b.parent));                 // parent, in turtle space
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(turtleQinv.clone().multiply(worldQ(b))).normalize();
    return { b, rest: b.quaternion.clone(), parentInv: parentQ.clone().invert(), parentQ, dir };
  }
  const tmpQ = new THREE.Quaternion(), turn = new THREE.Quaternion();
  // Set a bone to its resting pose plus turns about turtle-space axes: [[axis, angle], ...].
  function pose(j, turns) {
    if (!j) return;
    turn.identity();
    for (const [axis, angle] of turns) if (angle) turn.premultiply(tmpQ.setFromAxisAngle(axis, angle));
    // parent-space turn = parent^-1 * turn * parent, then applied to the rest rotation
    j.b.quaternion.copy(j.parentInv).multiply(turn).multiply(j.parentQ).multiply(j.rest);
  }
  const flipper = name => {
    const j = joint(name);
    if (!j) return null;
    const flat = new THREE.Vector3(j.dir.x, 0, j.dir.z).normalize();
    j.lift = new THREE.Vector3().crossVectors(flat, UP).normalize();           // + raises the tip
    j.sweep = UP.clone().multiplyScalar(new THREE.Vector3().crossVectors(UP, flat).z >= 0 ? 1 : -1); // + moves it forward
    j.twist = j.dir.clone();
    return j;
  };
  const J = {
    fl: flipper('front_L_up'), flLow: flipper('front_L_low'), fr: flipper('front_R_up'), frLow: flipper('front_R_low'),
    rl: flipper('rear_L'), rr: flipper('rear_R'), neck: joint('neck'), head: joint('head'), tail: joint('tail'),
  };
  const NOD = new THREE.Vector3(-1, 0, 0);     // + lifts the head (turtle space: +z forward, +y up)

  /* ---- where the belly and the mouth are (for resting on the sand, bubbles and the sleeping Z's) */
  let minY = Infinity;
  const v = new THREE.Vector3(), skinned = [], nose = new THREE.Vector3(0, 0, -Infinity);
  root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  for (const m of skinned) {
    // The file stores the body's points compressed; they only mean something once the skeleton is
    // applied, so measure through it (at rest), then bring the result into the turtle's own space.
    m.skeleton.update();
    const p = m.geometry.attributes.position, toTurtle = new THREE.Matrix4().copy(turtle.matrixWorld).invert().multiply(m.matrixWorld);
    for (let i = 0; i < p.count; i += 3) {
      v.fromBufferAttribute(p, i);
      m.applyBoneTransform(i, v);
      v.applyMatrix4(toTurtle);
      if (Math.abs(v.x) < .3 && Math.abs(v.z) < .45) minY = Math.min(minY, v.y);   // under the shell only
      if (Math.abs(v.x) < .04 && v.z > nose.z) nose.copy(v);                       // the tip of the nose
    }
  }
  const bellyOffset = isFinite(minY) ? -minY : .2;
  // The mouth sits just under the nose tip; keep it in the head bone's space so it follows the head.
  const headBone = bone('head');
  const noseLocal = headBone && isFinite(nose.z) ? headBone.worldToLocal(nose.clone().add(new THREE.Vector3(0, -.03, -.02))) : null;
  function mouthWorld(target) { return noseLocal ? headBone.localToWorld(target.copy(noseLocal)) : turtle.localToWorld(target.set(0, .05, .9)); }

  /* ---- animation, the same controls as the drawn turtle */
  let phase = 0, blinkAt = 2 + Math.random() * 3, blinkT = -1;
  // lookSide: how far (radians, + to its left) the head turns from the body toward what it's watching;
  // the neck and the head share the turn, as a real turtle's do.
  function update(dt, t, { speed = 0, rest = 0, lookUp = 0, lookSide = 0, droop = 0 }) {
    phase += dt * (1.9 + Math.min(speed, 6) * .55) * (1 - rest * .85);
    const amp = 1 - rest, s = Math.sin(phase), c = Math.cos(phase);
    for (const [up, low, k] of [[J.fl, J.flLow, 1], [J.fr, J.frLow, 1]]) {
      if (!up) continue;
      // Power stroke down and back, recovery up and forward; the outer half lags (it curls).
      pose(up, [[up.lift, s * .5 * amp - .12 * rest - droop * .7], [up.sweep, (c * .28 * amp - .35 * rest) * k], [up.twist, c * .32 * amp]]);
      pose(low, [[low.lift, -.38 * c * amp - .08 * rest - .45 * droop]]);
    }
    for (const r of [J.rl, J.rr]) {
      if (!r) continue;
      const ph = phase + 1.4;
      pose(r, [[r.lift, Math.sin(ph) * .2 * amp - .06 * rest], [r.sweep, Math.cos(ph) * .22 * amp]]);
    }
    // An idle glance from side to side, held quieter while it reads a banner.
    const yaw = Math.sin(t * .37) * .14 * (1 - rest * .7) * (1 - lookUp * .6);
    pose(J.neck, [[NOD, lookUp * .28 - rest * .1 + Math.sin(phase * .5) * .03 * amp], [UP, yaw * .5 + lookSide * .5]]);
    pose(J.head, [[NOD, lookUp * .3 - rest * .08], [UP, yaw * .5 + lookSide * .5]]);
    pose(J.tail, [[UP, Math.sin(phase * .7) * .15 * amp]]);
    body.position.y = -c * .035 * amp;
    body.rotation.x = s * .035 * amp;
    const breathe = Math.sin(t * 1.1) * .012 * rest;
    body.scale.set(1 + breathe * .5, 1 + breathe, 1);

    // Blinks while awake; eyes close as it falls asleep.
    if (blinkT < 0 && t > blinkAt) blinkT = 0;
    let shut = 0;
    if (blinkT >= 0) { blinkT += dt; shut = 1 - Math.abs(1 - Math.min(2, blinkT / .09)); if (blinkT > .18) { blinkT = -1; blinkAt = t + 2.5 + Math.random() * 4; } }
    shut = Math.max(shut, rest < .6 ? 0 : Math.min(1, (rest - .6) / .3));
    closed.value = shut;
    if (shine) shine.visible = shut < .5;
  }
  function setLayer(n) { turtle.traverse(o => o.layers.set(n)); }
  return { turtle, update, setLayer, mouthWorld, bellyOffset };
}
