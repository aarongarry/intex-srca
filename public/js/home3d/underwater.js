// The look of the water below the surface: sunset light pouring down into it (from reference photos:
// a warm golden glow toward the surface and the sun, turquoise water fading to deep blue below,
// light shafts, golden ripples of light on the sand).
//
// One function, waterColour(), gives the colour the water itself shows in any direction. It's used
// three ways so they always agree: as the backdrop (what you see where there's nothing in the way),
// as the "fog" that every underwater object fades into with distance, and for the surface seen from
// below. three.js's own fog fades everything to one flat colour, mixed in after the picture's
// brightness has already been set for the screen, so faraway objects never quite matched the open
// water (the far edge of the seabed showed as a line). installWaterFog() replaces it.
import * as THREE from 'three';
import { L } from './util.js';

// Where the light comes from under water. Art-directed, like the photos: from above and in front of
// the cameras at the underwater stops (they look east), so the glow sits at the top of the picture and
// the shafts fan down toward the viewer. (Above water the sun sets in the west-south-west; under the
// surface nobody can compare the two.) 40 degrees from straight up, so the shafts fall on a slant.
const TILT = 40 * Math.PI / 180;
const across = new THREE.Vector2(1, .35).normalize();
export const SUN_UNDER = new THREE.Vector3(across.x * Math.sin(TILT), Math.cos(TILT), across.y * Math.sin(TILT));

const v3 = v => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
export const WATER_GLSL = /* glsl */`
  // dir: the direction looked in (unit length); camY: the camera's height (metres, 0 = surface).
  vec3 waterColour(vec3 dir, float camY) {
    float deep = clamp(-camY / 40., 0., 1.);                  // 0 just under the surface .. 1 at the seabed
    float near = 1. - deep * .65;
    vec3 below = mix(${L('#0C3A55')}, ${L('#051827')}, deep);   // looking down: deep blue
    vec3 level = mix(${L('#1A8796')}, ${L('#0A465D')}, deep);   // looking across: teal
    vec3 above = mix(${L('#5CC3C2')}, ${L('#25889A')}, deep);   // looking up: turquoise
    vec3 c = mix(level, below, smoothstep(-.05, -.75, dir.y));
    c = mix(c, above, smoothstep(-.12, .65, dir.y));
    // The whole surface glows with the sunset, and the light it sends down brightens the water above
    // the eye (gently near eye level, so text over the water stays readable)...
    c += ${L('#FFB86A')} * pow(max(dir.y + .1, 0.), 1.7) * .5 * near;
    // ... most of all toward the sun: a wide warm glow, golden close to it.
    // A golden core with a rose and violet halo around it, like the sunset sky above.
    float s = max(dot(dir, ${v3(SUN_UNDER)}), 0.);
    c += ${L('#C98EDF')} * pow(s, 3.) * .3 * near;                       // violet, widest
    c += ${L('#F29AB9')} * pow(s, 6.) * .22 * near;                      // rose
    c += ${L('#FFAF58')} * (pow(s, 9.) * .32 + pow(s, 22.) * .6) * near; // gold
    c += ${L('#FFE3A6')} * pow(s, 180.) * 1.5 * near;
    return c;
  }
`;

// Swap three.js's fog for the water's own colour (only scenes with fog use it: here, the sea scene,
// and only while the camera is under water, since the fog's density is 0 above it).
let installed = false;
export function installWaterFog() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n  varying float vFogDepth;\n  varying vec3 vFogView;\n#endif\n';
  C.fog_vertex = '#ifdef USE_FOG\n  vFogDepth = - mvPosition.z;\n  vFogView = mvPosition.xyz;\n#endif\n';
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogView;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  ${WATER_GLSL}
#endif
`;
  // The picture is already toned and encoded for the screen when fog is applied, so the water's
  // colour gets the same treatment first; that's what makes far objects melt into the backdrop.
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 fogDir = normalize( ( vec4( vFogView, 0.0 ) * viewMatrix ).xyz );   // view direction, in the world
  vec4 fogWater = vec4( waterColour( fogDir, cameraPosition.y ), 1.0 );
  #ifdef TONE_MAPPING
    fogWater.rgb = toneMapping( fogWater.rgb );
  #endif
  fogWater = linearToOutputTexel( fogWater );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogWater.rgb, fogFactor );
#endif
`;
}

// The open water around the camera (a big sphere drawn behind everything), toned like the rest.
export function waterBackdrop() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vDir; ${WATER_GLSL}
      void main(){ gl_FragColor = vec4(waterColour(normalize(vDir), cameraPosition.y), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

// The light the turtle's glossy shell reflects under water: the same water, seen from a few metres down.
export function waterEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vDir; ${WATER_GLSL}
      void main(){ gl_FragColor = vec4(waterColour(normalize(vDir), -8.), 1.); }`,
  })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, .02).texture;
  pmrem.dispose();
  return tex;
}
