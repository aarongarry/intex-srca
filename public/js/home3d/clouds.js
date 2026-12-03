// The clouds of the 3D home page: "Cloud Test" by Andrey Martyanov (CC BY 4.0, credited in the
// home page footer), one cumulus cloud built from 400 see-through cards. The page repeats it,
// turned and resized, into cloud banks: the layer over Honiara that the aerial zoom ends in, and
// the clouds the camera comes down out of over the sea (after them the sky is clear).
// They're lit the way the model is shown on its own page, pushed further toward the sunset: warm
// gold where the low sun catches their tops, rose in between, lavender and violet in their shade.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hash } from './util.js';

export async function loadCloud(url = '/assets/3d/clouds/cloud.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  let mesh = null;
  gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) throw new Error('the cloud model has no mesh');

  // Copy what the cards need into plain numbers, in the model's own upright space, centred.
  const src = mesh.geometry, n = src.attributes.position.count, col = src.attributes.color;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), shade = new Float32Array(n);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(mesh.matrixWorld);
    pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    uv[i * 2] = src.attributes.uv.getX(i); uv[i * 2 + 1] = src.attributes.uv.getY(i);
    // The model's own shading is baked into its vertex colours: blue-grey in shade, paler where lit.
    shade[i] = col ? col.getX(i) * .3 + col.getY(i) * .55 + col.getZ(i) * .15 : .5;
  }
  let lo = Infinity, hi = -Infinity;
  for (const s of shade) { lo = Math.min(lo, s); hi = Math.max(hi, s); }
  for (let i = 0; i < n; i++) shade[i] = (shade[i] - lo) / Math.max(1e-4, hi - lo);   // 0 in shade .. 1 lit

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  geometry.setIndex(src.index.clone());
  geometry.computeBoundingBox();
  const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -centre.y, -centre.z);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());

  const texture = mesh.material.map;   // the puff: soft grey light and shade, and its outline in alpha
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return { geometry, texture, size };
}

/*
  A bank of clouds: one draw call for all of them. placements: [{ x, y, z, s, turn, squash, tilt }]
  (s = metres or km per model unit, the model being about 10 units across; squash flattens it;
  tilt lays it over, for clouds seen from straight above: the model's cards mostly stand upright,
  so from above they'd be edge-on and nearly invisible).
  Options:
    sun        direction of the light (the setting sun)
    toneMapped true in the sea scene, false in the aerial view (like everything else there)
    near       cards closer to the camera than this fade away, so flying through a cloud stays soft
  Call bank.userData.sort(camera) each frame: the clouds are drawn far to near, so they overlap properly.
*/
export function cloudBank(cloud, placements, { sun, toneMapped = true, near = 0 }) {
  const geometry = cloud.geometry.clone();    // each bank gets its own per-cloud numbers
  const N = placements.length;
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geometry.setAttribute('tint', tint);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped,
    uniforms: {
      uPuff: { value: cloud.texture }, uSun: { value: sun }, uOpacity: { value: 1 }, uNear: { value: near },
      // Sunset light (from the reference photos and the model's own page): gold, rose, lavender, violet.
      uLit: { value: new THREE.Color('#FFD68C') }, uMid: { value: new THREE.Color('#F6A79C') },
      uShade: { value: new THREE.Color('#9A8BD0') }, uDeep: { value: new THREE.Color('#5F5AA8') },
    },
    vertexShader: /* glsl */`
      attribute float shade; attribute float tint;
      uniform vec3 uSun;
      varying vec2 vUv; varying float vLight; varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        vec3 centre = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        // How much of the low sun reaches this card: on the cloud's top (in the world, so a cloud laid
        // over still glows on top), on the sun's side, and pale in the model's own shading (each cloud
        // a little warmer or cooler than the next).
        vec3 out_ = normalize(w.xyz - centre + vec3(0., 1e-4, 0.));
        float up = out_.y * .5 + .5, side = dot(out_, uSun);
        vLight = clamp(up * .55 + shade * .3 + side * .45 + (tint - .5) * .2, 0., 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uPuff; uniform vec3 uLit, uMid, uShade, uDeep; uniform float uOpacity, uNear;
      varying vec2 vUv; varying float vLight; varying vec3 vW;
      void main() {
        vec4 t = texture2D(uPuff, vUv);
        // The model's own see-through-ness per card; hundreds of them build up the cloud.
        float a = t.a * .085 * uOpacity * smoothstep(uNear * .35, uNear, length(cameraPosition - vW));
        if (a < .002) discard;
        vec3 col = mix(uDeep, uShade, smoothstep(0., .3, vLight));
        col = mix(col, uMid, smoothstep(.25, .62, vLight));
        col = mix(col, uLit, smoothstep(.55, .95, vLight));
        col *= .72 + .42 * t.r;      // the puff's own soft light and shade
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, N);
  mesh.frustumCulled = false;      // the bank is wide and sorted by hand; just draw it when it's shown
  const at = placements.map(p => new THREE.Vector3(p.x, p.y, p.z));
  const matrices = placements.map((p, i) => new THREE.Matrix4().compose(at[i],
    new THREE.Quaternion().setFromEuler(new THREE.Euler(p.tilt || 0, p.turn || 0, 0, 'YXZ')),
    new THREE.Vector3(p.s, p.s * (p.squash || 1), p.s)));
  const tints = placements.map((p, i) => hash(i, 3, 11));
  const order = placements.map((_, i) => i), dist = new Float32Array(N);
  function sort(camera) {
    for (let i = 0; i < N; i++) dist[i] = at[i].distanceToSquared(camera.position);
    order.sort((a, b) => dist[b] - dist[a]);
    order.forEach((k, i) => { mesh.setMatrixAt(i, matrices[k]); tint.setX(i, tints[k]); });
    mesh.instanceMatrix.needsUpdate = true; tint.needsUpdate = true;
  }
  order.forEach((k, i) => { mesh.setMatrixAt(i, matrices[k]); tint.setX(i, tints[k]); });
  mesh.userData.sort = sort;
  return mesh;
}
