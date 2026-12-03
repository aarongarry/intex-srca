// The scroll timeline of the 3D home page (DESIGN.md section 6). It reads where each stop sits on
// the page, so the content's length sets the pacing, and turns the scroll position into:
// which scene to draw, the camera, the turtle, the cloud's whiteness, the sideways What We Do strip,
// the rising Clean Water banner, and the menu's colour.
//
// Stops are <section data-seg> elements with a sticky, screen-high inner part: while it's stuck the
// scene "holds" (it slows and drifts while you read). Between stops, the scroll distance is travel.
import * as THREE from 'three';
import { clamp, lerp, smooth, ease } from './util.js';
import { waveH, REST, BED } from './sea-scene.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const curve = pts => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
const easeOut = t => 1 - Math.pow(1 - t, 3), easeIn = t => t * t * t;

// The turtle's swim, piece by piece (metres; +z is south, toward Guadalcanal).
const DIVE = curve([V(0, 0, 0), V(0, -1.6, 3.5), V(.6, -7, 8.5), V(.2, -13, 12.5), V(0, -19, 15)]);
const DEEPER = curve([V(0, -21, 31), V(0, -25.5, 33.5), V(0, -30, 36)]);
const DOWN = curve([V(0, -32.8, 47), V(0, -36, 50.5), V(0, -38.6, 53.6), V(REST.x, REST.y + .5, REST.z - 1.2)]);

export function createJourney() {
  const $ = s => document.querySelector(s);
  const el = {
    cloud: $('[data-seg="cloud"]'), surface: $('[data-seg="surface"]'), clean: $('[data-seg="clean"]'),
    help: $('[data-seg="help"]'), seabed: $('[data-seg="seabed"]'),
    strip: $('.j-strip'), track: $('.j-strip__track'), heroCta: $('.j-hero__bottom .btn'),
    cleanBanner: $('.j-clean .j-banner'), helpCards: [...document.querySelectorAll('.j-help .help-card')],
    results: [...document.querySelectorAll('.j-results .result')],
    // Parts that fade out as they slide up under the see-through menu, so text never runs into its links.
    fades: [...document.querySelectorAll('.j-hero__map-title, .j-hero__bottom, .j-strip, .j-results, .j-clean .j-banner, .j-help__head, .help__list, .j-partners')],
    footer: $('.site-footer'), white: $('.home3d__white'), header: $('.site-header'),
  };
  let K = null, vw = innerWidth, vh = innerHeight, slideX = [], yS = scrollY;
  const top = e => e.getBoundingClientRect().top + scrollY;

  function measure() {
    vw = innerWidth; vh = innerHeight;
    // The cloud stop: the rectangle rises into the middle, then about a screen of scrolling per slide.
    const slides = el.track ? [...el.track.querySelectorAll('.j-strip__intro, .pillar')] : [];
    slideX = slides.map(s => s.offsetLeft - slides[0].offsetLeft);
    el.cloud.style.height = Math.round(vh * (1.4 + Math.max(0, slides.length - 1) * .95)) + 'px';
    const hold = s => ({ a: top(s), b: top(s) + s.offsetHeight - vh });
    K = { cloud: hold(el.cloud), surface: hold(el.surface), clean: hold(el.clean), help: hold(el.help), seabed: hold(el.seabed),
      max: document.documentElement.scrollHeight - vh };
  }

  const p = (y, a, b) => clamp((y - a) / Math.max(1, b - a));
  // Slide position for progress t through n slides: each one holds, then glides to the next.
  function paged(t, n) {
    const segs = n - 1, u = clamp(t / .92) * segs;          // the last 8%: hold on the last slide
    const i = Math.min(segs - 1, Math.floor(u)), f = u - i;
    return i + ease(smooth(.3, .85, f));
  }
  // The result count-up (the same feel as the old home page: ease-out over 1.8 s, a small cascade).
  const fmt = n => Math.round(n).toLocaleString('en-US');
  let counting = null;
  function countUp(y, time) {
    if (!el.results.length) return;
    const docked = y >= K.surface.a - vh * .15, gone = y < K.surface.a - vh * 1.05;
    if (docked && counting === null) {
      counting = time;
      el.results.forEach(r => r.classList.add('is-counting'));
    }
    if (gone && counting !== null) {                        // scrolled back up: count again next time
      counting = null;
      el.results.forEach(r => { r.classList.add('is-counting'); r.querySelector('.result__count').textContent = '0'; });
    }
    if (counting === null) return;
    el.results.forEach((r, i) => {
      if (!r.classList.contains('is-counting')) return;
      const k = clamp((time - counting - i * .12) / 1.8), e = 1 - Math.pow(1 - k, 3);
      r.querySelector('.result__count').textContent = fmt(Number(r.dataset.value) * e);
      if (k >= 1) r.classList.remove('is-counting');
    });
  }
  const aspect = () => vw / vh;

  // Camera and turtle in the sea scene for a scroll position (y).
  const tmp = new THREE.Vector3();
  const prev = { pos: new THREE.Vector3(), set: false };
  function sea(y, time, dt, fr) {
    const fx = clamp(aspect() / 1.6, .45, 1);
    const back = (1 - fx) * 2.4;             // tall screens: step back so the turtle stays in frame
    const T0 = V(0, waveH(0, 0, time) - .02, 0);
    const S = V(-1.25 * fx, 1.15, -3.6 - back), LS = V(-1.25 * fx, 2.6 - (1 - fx) * 4, 30);   // tall screens look a touch lower
    const C0 = S.clone().add(V(-25, 165, -700)), L0 = V(0, 25, 700);
    const K0 = V(-7 - back * 2, -18.5, 21.5), LK0 = V(0, -20, 22);
    const H0 = V(-8 - back * 2, -26.5, 39), LH0 = V(0, -28, 39);
    const B0 = V(-9 - back * 2, -35.5, 47.5), LB0 = V(0, -38.2, 51);
    // The last shot: level with the sleeping turtle's side; a sideways lens shift puts it at the
    // left of the screen, beside the partners (centred on tall phones).
    const F = V(REST.x - 5.6 - back, BED + .02, REST.z), LF = V(REST.x, BED + .02, REST.z);

    let cam = new THREE.Vector3(), look = new THREE.Vector3(), pos = new THREE.Vector3(), dir = V(0, 0, 1);
    let roll = 0, rest = 0, lookUp = 0, droop = 0, final = null, white = 0;

    if (y < K.surface.a) {                                   // out of the cloud, down to the turtle
      const t = p(y, K.cloud.b, K.surface.a), e = easeOut(t);
      white = 1 - smooth(0, .55, t);
      pos.copy(T0);
      cam.copy(C0).lerp(S, e); look.copy(L0).lerp(LS, e);
    } else if (y < K.surface.b) {                            // Stop 2: reading the results
      const t = p(y, K.surface.a, K.surface.b);
      pos.copy(T0); roll = Math.sin(time * .9) * .05;
      lookUp = smooth(0, .25, t) * (1 - smooth(.85, 1, t));
      cam.copy(S).add(V(.15 * t, 0, .25 * t)); look.copy(LS);   // a slow drift while you read
    } else if (y < K.clean.a) {                              // the dive
      // A chase camera follows the turtle down through the waterline, then swings out to the
      // side for the Clean Water stop in the last stretch.
      const t = p(y, K.surface.b, K.clean.a), e = ease(t);
      DIVE.getPointAt(t * .5 + e * .5, pos);
      if (t < .06) pos.y = Math.min(pos.y, lerp(T0.y, pos.y, t / .06));
      DIVE.getTangentAt(Math.min(.999, Math.max(.001, t)), dir);
      const a = smooth(0, .3, t), b = smooth(.72, 1, t);
      const offS = V(S.x + .15, S.y, S.z + .25).sub(T0), chase = V(-1.5 * fx, 1.3, -4.4 - back), offK = V(K0.x, K0.y, K0.z).sub(V(0, -19, 15));
      const lookS = V(LS.x, LS.y, LS.z).sub(T0), lookChase = V(0, -.8, 5), lookK = V(LK0.x, LK0.y, LK0.z).sub(V(0, -19, 15));
      cam.copy(pos).add(offS.lerp(chase, a).lerp(offK, b));
      look.copy(pos).add(lookS.lerp(lookChase, a).lerp(lookK, b));
    } else if (y < K.clean.b) {                              // Stop 3: behind the Clean Water banner
      const t = p(y, K.clean.a, K.clean.b);
      const z = t < .32 ? lerp(15, 22.5, easeOut(t / .32)) : t < .68 ? lerp(22.5, 24.4, (t - .32) / .36) : lerp(24.4, 31, easeIn((t - .68) / .32));
      pos.set(0, -19 - 2 * t, z); dir.set(0, -.08, 1);
      cam.copy(K0).add(V(0, -.6 * t, 3 * t)); look.copy(LK0).add(V(0, -.6 * t, 3 * t));
    } else if (y < K.help.a) {                               // deeper
      const t = p(y, K.clean.b, K.help.a), e = ease(t);
      DEEPER.getPointAt(t, pos); DEEPER.getTangentAt(Math.min(.999, t), dir);
      cam.copy(K0).add(V(0, -.6, 3)).lerp(H0, e); look.copy(LK0).add(V(0, -.6, 3)).lerp(LH0, e);
    } else if (y < K.help.b) {                               // Stop 4: under the How You Can Help cards
      const t = p(y, K.help.a, K.help.b);
      pos.copy(V(0, -30, 36)).lerp(V(0, -32.8, 47), t); dir.set(0, -.25, 1);
      cam.copy(H0).add(V(0, 0, 4 * t)); look.copy(LH0).add(V(0, 0, 4 * t));
    } else if (y < K.seabed.a) {                             // down to the seabed
      const t = p(y, K.help.b, K.seabed.a), e = ease(t);
      DOWN.getPointAt(t, pos); DOWN.getTangentAt(Math.min(.999, t), dir);
      cam.copy(H0).add(V(0, 0, 4)).lerp(B0, e); look.copy(LH0).add(V(0, 0, 4)).lerp(LB0, e);
    } else {                                                 // Stop 5 and the footer: asleep on the seabed
      const t = p(y, K.seabed.a, K.seabed.b);
      // It settles facing right (+z is to the right of the screen from this camera): a side view.
      const settle = smooth(0, .45, t);
      pos.copy(V(REST.x, REST.y + .5, REST.z - 1.2)).lerp(REST, settle);
      dir.set(0, -.2 * (1 - settle), 1).normalize();
      rest = smooth(.35, .8, t);
      const e = ease(smooth(0, .7, t));
      cam.copy(B0).lerp(F, e); look.copy(LB0).lerp(LF, e);
      // The seabed line follows the footer's top edge once the camera is down at sand level
      // (until the footer arrives, the turtle rests a little above the bottom of the screen).
      const line = Math.min(fr.top, vh * .8);
      const w = smooth(.5, .72, t);
      final = { lineY: lerp(vh / 2, line, w), bandY: w >= 1 ? fr.top : vh, shiftX: (aspect() > .85 ? vw * .19 : 0) * w };
      droop = smooth(0, .35, (vh - fr.top) / vh) * w * .28;  // just the front flippers, a little way over the edge
    }
    const speed = prev.set ? pos.distanceTo(prev.pos) / Math.max(dt, 1e-3) : 0;
    prev.pos.copy(pos); prev.set = true;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    return { camPos: cam, camLook: look, white, final,
      turtle: { pos, dir: dir.normalize(), roll, speed: speed * .6, rest, lookUp, droop, visible: true } };
  }

  // Everything for one frame. Scroll is eased a little so mouse-wheel steps glide; the 3D and the
  // JavaScript-moved page parts (strip, banner) use the same eased value, so they stay in step.
  function frame(dt, time) {
    if (!K) measure();
    const fr = el.footer.getBoundingClientRect();   // read layout first, before moving anything this frame
    const hh = el.header.offsetHeight;
    const fadeTops = el.fades.map(f => f.getBoundingClientRect().top);
    yS += (scrollY - yS) * (1 - Math.exp(-dt * 11));
    if (Math.abs(scrollY - yS) < .5) yS = scrollY;
    const y = yS;

    // The cloud: white fades in as the map zoom ends, stays for What We Do, then clears.
    let white;
    if (y < K.cloud.a) white = smooth(K.cloud.a - 1.9 * vh, K.cloud.a - vh, y);
    else if (y < K.cloud.b) white = 1;
    else white = 1 - smooth(K.cloud.b, K.cloud.b + .6 * vh, y);
    el.white.style.opacity = white.toFixed(3);

    // What We Do: the rectangle's slides move sideways one at a time, holding on each.
    if (el.track && slideX.length > 1) {
      const pos = paged(p(y, K.cloud.a, K.cloud.b), slideX.length);
      const i = Math.min(slideX.length - 2, Math.floor(pos)), f = pos - i;
      el.track.style.transform = `translate3d(${(-lerp(slideX[i], slideX[i + 1], f)).toFixed(1)}px,0,0)`;
    }
    // The hero's Get Involved button goes as soon as you start scrolling.
    if (el.heroCta) {
      const o = 1 - smooth(0, vh * .18, y);
      el.heroCta.style.opacity = o.toFixed(3);
      el.heroCta.style.visibility = o < .02 ? 'hidden' : '';
    }
    // What We've Done So Far: the numbers count up from 0 once the banner has risen into place,
    // and again each time you come back down to it.
    countUp(y, time);
    // The Clean Water banner floats up, holds while you read, then floats away.
    if (el.cleanBanner) {
      const t = p(y, K.clean.a, K.clean.b);
      const off = t < .3 ? lerp(.75, 0, easeOut(t / .3)) : t < .62 ? Math.sin(time * 1.2) * .006 : lerp(0, -1.15, easeIn((t - .62) / .38));
      el.cleanBanner.style.transform = `translate3d(0,${(off * vh).toFixed(1)}px,0) rotate(${(Math.sin(time * .8) * .8).toFixed(2)}deg)`;
    }
    // How You Can Help: the three cards drift up into place, one after another.
    el.helpCards.forEach((c, i) => {
      const t = p(y, K.help.a - vh * .9, K.help.a + vh * .2);
      c.style.transform = `translate3d(0,${((1 - smooth(i * .12, .7 + i * .1, t)) * (60 + i * 40)).toFixed(1)}px,0)`;
    });

    // Fade each part as its top edge slides up under the menu bar (it's see-through on this page).
    el.fades.forEach((f, i) => { f.style.opacity = smooth(hh - 50, hh + 6, fadeTops[i]).toFixed(3); });

    let out;
    if (y < K.cloud.a - .2 * vh) out = { scene: 'map', mapT: p(y, 0, K.cloud.a - vh) };
    else if (y < K.cloud.b) out = { scene: white > .999 ? 'none' : 'map', mapT: p(y, 0, K.cloud.a - vh) };
    else out = { scene: 'sea', sea: sea(y, time, dt, fr) };
    out.white = white; out.footerTop = fr.top;
    return out;
  }

  // The menu is see-through on the home page: green over light backgrounds, beige over dark water.
  function setDark(dark, footerTop) {
    document.body.classList.toggle('home3d-dark', dark && footerTop > el.header.offsetHeight / 2);
  }

  return { measure, frame, setDark };
}
