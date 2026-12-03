// The scroll timeline of the 3D home page (DESIGN.md section 7). It reads where each stop sits on
// the page, so the content's length sets the pacing, and turns the scroll position into: which scene
// to draw (the aerial map, the sea, or the hand-over between them), the camera, the turtle, the row
// of banners above the sea, the rising Clean Water banner, and the menu's colour.
//
// Stops are elements with data-seg and a sticky, screen-high inner part: while it's stuck the scene
// "holds" (it slows and drifts while you read). Between stops, the scroll distance is travel.
import * as THREE from 'three';
import { clamp, lerp, smooth, ease } from './util.js';
import { REST, BED } from './sea-scene.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0);
const curve = pts => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
const easeOut = t => 1 - Math.pow(1 - t, 3), easeIn = t => t * t * t;
const DEG = Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));     // an angle as the shortest turn, -π..π
const turnToward = (a, b, k) => a + wrap(b - a) * k;        // eases angle a toward angle b
// A point turned about the vertical axis through the origin (where the turtle floats); + turns +z toward +x.
const turnY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return v.set(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };

// The turtle's swim, piece by piece (metres; +z is south, toward Guadalcanal).
const DIVE = curve([V(0, 0, 0), V(0, -1.6, 3.5), V(.6, -7, 8.5), V(.2, -13, 12.5), V(0, -19, 15)]);
const DEEPER = curve([V(0, -21, 31), V(0, -25.5, 33.5), V(0, -30, 36)]);

// The way down from the opening view: one continuous fall, even on a log scale and eased at both
// ends, from the height that shows the whole island chain to eye level just above the waves. Above
// HANDOVER[0] the aerial map is drawn, below HANDOVER[1] the sea scene, and in between the map fades
// out over the sea. By then both look straight down at open water, so nothing jumps and nothing
// flashes: the only difference is the water's shading, and that crossfades.
const EYE = 1.15;                     // m: the camera's height at the surface stop
const HANDOVER = [2.4, .12];          // km
// The row of banners above the sea: What We Do, its three areas of work, then the results. Each
// holds still for a while (in screens of scrolling; the results longest, there are four numbers to
// take in), then glides aside for the next, and the camera circles the turtle one step to the right.
const HOLD = { first: .55, each: .4, last: .9 }, GLIDE = .6, STEP = 15 * DEG;
// The turtle turns toward the banner it's reading, at most this far either side of the camera's heading.
const LOOK_MAX = 45 * DEG;

// seaScene: the sea scene, for the water's height where the turtle floats; mapScene: the aerial map,
// for the height of the opening view.
export function createJourney(seaScene, mapScene) {
  // Built here (not at load) because the sea scene sets the resting height from the turtle's belly.
  const DOWN = curve([V(0, -32.8, 47), V(0, -36, 50.5), V(0, -38.6, 53.6), V(REST.x, REST.y + .5, REST.z - 1.2)]);
  const $ = s => document.querySelector(s);
  const el = {
    surface: $('[data-seg="surface"]'), clean: $('[data-seg="clean"]'),
    help: $('[data-seg="help"]'), seabed: $('[data-seg="seabed"]'),
    row: $('[data-row]'), heroCta: $('.j-hero__bottom .btn'),
    cleanBanner: $('.j-clean .j-banner'), helpCards: [...document.querySelectorAll('.j-help .help-card')],
    results: [...document.querySelectorAll('.j-results .result')],
    // Parts that fade out as they slide up under the see-through menu, so text never runs into its links.
    // The help cards go one by one: on phones the three are taller than the screen and scroll past, and
    // fading the whole list by its top edge hid the lower cards while they were still in view.
    fades: [...document.querySelectorAll('.j-hero__map-title, .j-hero__bottom, .j-row, .j-clean .j-banner, .j-help__head, .j-help .help-card, .j-partners')],
    footer: $('.site-footer'), header: $('.site-header'),
  };
  // Where each stop of the journey strand begins on the stacked page (for main.js, if the 3D gives up).
  const stopEls = ['.j-hero', '[aria-labelledby="pillars-title"]', '[aria-labelledby="results-title"]', '[data-seg="clean"]', '[data-seg="help"]', '[data-seg="seabed"]'].map($);
  let K = null, vw = innerWidth, vh = innerHeight, yS = scrollY;
  // The row: each banner's place (a screen wide), the banners' heights, and when each one holds.
  let slots = [], cardH = [], plan = [], rowW = innerWidth;
  // Which way the turtle is heading: 0 = down its path (scrolling down), 1 = turned around to swim
  // back up it (scrolling up). It turns smoothly, and keeps its heading while you pause.
  let turn = 0, goingUp = 0, yPrev = null, turnSide = 1;
  const top = e => e.getBoundingClientRect().top + scrollY;

  function measure() {
    vw = innerWidth; vh = innerHeight;
    slots = el.row ? [...el.row.querySelectorAll('.j-slot')] : [];
    rowW = el.row ? el.row.parentElement.clientWidth : vw;
    cardH = slots.map(s => (s.firstElementChild || s).offsetHeight);
    // The surface stop is as long as the row needs: a hold per banner, a glide between each two.
    plan = [];
    let s = 0;
    slots.forEach((_, k) => {
      const hold = k === 0 ? HOLD.first : k === slots.length - 1 ? HOLD.last : HOLD.each;
      plan.push({ a: s, b: s + hold });
      s += hold + (k < slots.length - 1 ? GLIDE : 0);
    });
    el.surface.style.height = Math.round(vh * (1 + Math.max(s, 1))) + 'px';
    const hold = st => ({ a: top(st), b: top(st) + st.offsetHeight - vh });
    K = { surface: hold(el.surface), clean: hold(el.clean), help: hold(el.help), seabed: hold(el.seabed),
      max: document.documentElement.scrollHeight - vh };
    // The fall ends half a screen before the row has risen into place, so the banners come up over a
    // settled view of the island.
    K.down = K.surface.a - .5 * vh;
  }

  const p = (y, a, b) => clamp((y - a) / Math.max(1, b - a));
  const aspect = () => vw / vh;

  // The fall: the camera's height in km at progress v (0 at the opening view, 1 at the water).
  const altAt = v => Math.exp(lerp(Math.log(mapScene.startAlt()), Math.log(EYE / 1000), ease(v)));
  // ...and its inverse: the progress at which the fall passes a height (smoothstep, inverted).
  function vAtAlt(km) {
    const a = Math.log(mapScene.startAlt()), b = Math.log(EYE / 1000);
    return .5 - Math.sin(Math.asin(1 - 2 * clamp((a - Math.log(km)) / (a - b))) / 3);
  }

  // Where the row is for a scroll position: 0 on the first banner, 1 on the second, 2.5 halfway
  // between the third and the fourth...
  function rowPos(y) {
    const s = (y - K.surface.a) / vh;
    for (let k = 0; k < plan.length; k++) {
      if (s <= plan[k].b) return k;
      if (k + 1 < plan.length && s < plan[k + 1].a) return k + ease((s - plan[k].b) / GLIDE);
    }
    return Math.max(0, plan.length - 1);
  }
  // The scroll position f of the way through banner k's hold.
  const atSlot = (k, f) => K.surface.a + lerp(plan[k].a, plan[k].b, f) * vh;

  // The result count-up (ease-out over 1.8 s, a small cascade), with each number's strand of discs
  // threading on as it climbs (main.js builds the strands). It starts as the results banner begins
  // to slide in, so by the time it settles the numbers are real (never a row of zeros), and it runs
  // once a visit.
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const strands = window.SRCA_STRANDS;
  let counting = null;
  function countUp(pos, time) {
    if (!el.results.length) return;
    if (counting === null && plan.length && pos >= plan.length - 1.9) {
      counting = time;
      el.results.forEach(r => r.classList.add('is-counting'));
    }
    if (counting === null) return;
    el.results.forEach((r, i) => {
      if (!r.classList.contains('is-counting')) return;
      const k = clamp((time - counting - i * .12) / 1.8), e = 1 - Math.pow(1 - k, 3), n = Number(r.dataset.value) * e;
      r.querySelector('.result__count').textContent = fmt(n);
      if (strands) strands.show(r, n);
      if (k >= 1) r.classList.remove('is-counting');
    });
  }

  // The journey strand: which stop you're at, and a button per stop that takes you there. What We Do
  // and the results share the row above the sea: their buttons go to the first and the last banner.
  const stops = [...document.querySelectorAll('[data-journey-stop]')];
  const stopY = i => {
    const at = (seg, t) => K[seg].a + t * (K[seg].b - K[seg].a);
    const first = plan.length ? atSlot(0, .3) : K.surface.a, last = plan.length ? atSlot(plan.length - 1, .3) : K.surface.a;
    return [0, first, last, at('clean', .45), at('help', .5), at('seabed', .96)][i] || 0;
  };
  stops.forEach((b, i) => b.addEventListener('click', () => {
    if (!K) measure();
    window.scrollTo({ top: Math.round(stopY(i)), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }));
  let stopNow = -1;
  function markStop(y) {
    if (!stops.length) return;
    // The results count as reached halfway through the glide that brings them in.
    const results = plan.length > 1 ? K.surface.a + (plan[plan.length - 1].a - GLIDE / 2) * vh : K.surface.a;
    const edges = [K.surface.a - vh * .5, results, K.clean.a - vh * .5, K.help.a - vh * .5, K.seabed.a - vh * .5];
    const i = edges.filter(e => y >= e).length;
    if (i === stopNow) return;
    stopNow = i;
    stops.forEach((b, k) => {
      b.classList.toggle('is-passed', k < i);
      if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }

  // Tabbing into the row: scroll the page to the banner that took the focus, so it slides into view
  // (the row itself can't scroll: the stop clips it). On the next frame, because the browser scrolls
  // the focused link into view itself just after this event, which would otherwise undo it.
  if (el.row) el.row.addEventListener('focusin', e => {
    const k = slots.indexOf(e.target.closest('.j-slot'));
    if (k < 0 || !K) return;
    // 'instant': the page's CSS asks for smooth scrolling, which would race the browser's own.
    requestAnimationFrame(() => window.scrollTo({ top: Math.round(atSlot(k, .3)), behavior: 'instant' }));
  });

  // Leaving the 3D (still mode, quality.js gave up): clear everything this file moved, so the stacked
  // page shows every section in place. Returns the stop the reader was at, for main.js to scroll back to.
  function reset() {
    const back = stopEls[Math.max(0, stopNow)];
    for (const node of [el.surface, el.row, el.cleanBanner, el.heroCta, ...el.helpCards, ...el.fades]) {
      if (node) node.removeAttribute('style');
    }
    el.results.forEach(r => { r.classList.remove('is-counting'); if (strands) strands.show(r, Infinity); });
    return back;
  }

  // Camera and turtle in the sea scene for a scroll position (y). rowTop: the row's top edge on
  // screen; hh: the menu bar's height.
  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const prev = { pos: new THREE.Vector3(), set: false };
  let bodyYaw = null, headYaw = 0;
  function sea(y, time, dt, fr, rowTop, hh) {
    const fx = clamp(aspect() / 1.6, .45, 1);
    const back = (1 - fx) * 2.4;             // tall screens: step back so the turtle stays in frame
    const T0 = V(0, seaScene.surfaceAt(0, 0, time) - .02, 0);
    const S = V(-1.25 * fx, EYE, -3.6 - back), LS = V(-1.25 * fx, 2.6 - (1 - fx) * 4, 30);   // tall screens look a touch lower
    const K0 = V(-7 - back * 2, -18.5, 21.5), LK0 = V(0, -20, 22);
    const H0 = V(-8 - back * 2, -26.5, 39), LH0 = V(0, -28, 39);
    const B0 = V(-9 - back * 2, -35.5, 47.5), LB0 = V(0, -38.2, 51);
    // The last shot: level with the sleeping turtle's side; a sideways lens shift puts it at the
    // left of the screen, beside the partners (centred on tall phones).
    const F = V(REST.x - 5.6 - back, BED + .02, REST.z), LF = V(REST.x, BED + .02, REST.z);
    const half = seaScene.camera.fov / 2 * DEG;

    let cam = new THREE.Vector3(), look = new THREE.Vector3(), pos = new THREE.Vector3(), dir = V(0, 0, 1);
    let roll = 0, rest = 0, lookUp = 0, lookSide = 0, droop = 0, final = null, dark = null, spin = 0;

    if (y < K.surface.b) {
      // At the surface, facing the row of banners. The camera circles the turtle as the row slides,
      // one step to the right per banner, so the turtle stays at the lower left of the screen while
      // the island and the sky turn past behind it.
      const n = Math.max(1, plan.length), at = y < K.surface.a ? 0 : rowPos(y);
      const th = (n - 1 - at) * STEP;
      const camRow = turnY(V(S.x, 0, S.z), th).setY(S.y), lookRow = turnY(V(LS.x, 0, LS.z), th).setY(LS.y);
      camRow.add(V(.15, 0, .25).multiplyScalar(p(y, K.down, K.surface.b)));   // a slow drift while you read
      pos.copy(T0);
      roll = Math.sin(time * .9) * .05;
      if (y < K.down) {
        // The fall, the last of it: straight down at the turtle from a touch behind it (so "up" on
        // screen is the way it faces), then round behind it as the water comes up, and last of all,
        // level with it, the camera looks up at the island with it.
        const v = p(y, 0, K.down), h = altAt(v) * 1000;
        const heading = V(lookRow.x - camRow.x, 0, lookRow.z - camRow.z).normalize();
        cam.copy(heading).multiplyScalar(-h * .035).lerp(V(camRow.x, 0, camRow.z), smooth(.62, .93, v)).setY(h);
        look.copy(T0).add(V(0, .3, 0)).lerp(lookRow, smooth(.86, 1, v));
        // The menu's text is white while water fills the top of the screen, dark once sky shows behind it.
        fwd.copy(look).sub(cam).normalize();
        right.crossVectors(fwd, Y).normalize(); up.crossVectors(right, fwd);
        dark = tmp.copy(fwd).addScaledVector(up, (1 - hh / vh) * Math.tan(half)).y < 0;
      } else {
        cam.copy(camRow); look.copy(lookRow);
      }
      // The head lifts to read as the row rises, and lowers again before the dive.
      lookUp = smooth(K.surface.a - vh, K.surface.a - .1 * vh, y) * (1 - smooth(K.surface.b - .3 * vh, K.surface.b, y));

      // Which banner the turtle watches: the one on screen, or, while the row glides, the one coming
      // in (it turns to it as soon as it starts to move, then follows it to the middle). Its place on
      // screen gives a point out in the scene; the turtle turns its head, then its body, toward it.
      fwd.copy(look).sub(cam).normalize();
      const ahead = Math.atan2(fwd.x, fwd.z);
      let want = ahead;
      if (plan.length && y >= K.surface.a - vh) {
        const i = Math.floor(at), g = at - i;
        const k = Math.min(n - 1, goingUp ? (g > .98 ? i + 1 : i) : (g > .02 ? i + 1 : i));
        const sx = 2 * (k - at) * rowW / vw, sy = 1 - 2 * (rowTop + (cardH[k] || 0) * .4) / vh;
        right.crossVectors(fwd, Y).normalize(); up.crossVectors(right, fwd);
        tmp.copy(fwd).addScaledVector(right, sx * Math.tan(half) * aspect()).addScaledVector(up, sy * Math.tan(half))
          .normalize().multiplyScalar(30).add(cam);
        want = ahead + clamp(wrap(Math.atan2(tmp.x - pos.x, tmp.z - pos.z) - ahead), -LOOK_MAX, LOOK_MAX);
      }
      if (bodyYaw === null) bodyYaw = headYaw = want;
      const before = bodyYaw;
      bodyYaw = turnToward(bodyYaw, want, 1 - Math.exp(-dt * 2.4));   // the body follows...
      headYaw = turnToward(headYaw, want, 1 - Math.exp(-dt * 7));     // ...the head, which gets there first
      spin = wrap(bodyYaw - before) / Math.max(dt, 1e-3);
      dir.set(Math.sin(bodyYaw), 0, Math.cos(bodyYaw));
      lookSide = clamp(wrap(headYaw - bodyYaw), -.8, .8);
      roll += clamp(-spin * .12, -.12, .12);   // it banks a little into the turn
    } else if (y < K.clean.a) {                              // the dive
      // A chase camera follows the turtle down through the waterline, then swings out to the
      // side for the Clean Water stop in the last stretch.
      const t = p(y, K.surface.b, K.clean.a), e = ease(t);
      DIVE.getPointAt(t * .5 + e * .5, pos);
      if (t < .06) pos.y = Math.min(pos.y, lerp(T0.y, pos.y, t / .06));
      DIVE.getTangentAt(Math.min(.999, Math.max(.001, t)), dir);
      dir.lerp(V(0, 0, 1), 1 - smooth(0, .1, t)).normalize();   // tips its head down into the dive, rather than at once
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
    // Scrolling back up: the turtle turns around and swims head first up the same path. Not while it
    // floats at the surface (there it faces the banners, so it turns back as it arrives) or sleeps.
    const k = turn * smooth(K.surface.b, K.surface.b + vh * .35, y) * (1 - smooth(.1, .5, rest));   // wakes up before it turns
    if (k < .02) {
      // Choose the way round now, while it isn't turning: the way that shows its face to the camera.
      const tx = cam.x - pos.x, tz = cam.z - pos.z;
      turnSide = dir.z * tx - dir.x * tz >= 0 ? 1 : -1;
    }
    if (k > 1e-3) {
      const a = Math.PI * k * turnSide, c = Math.cos(a), s = Math.sin(a);
      dir.set(dir.x * c + dir.z * s, lerp(dir.y, -dir.y, k), -dir.x * s + dir.z * c);
      roll += Math.sin(Math.PI * k) * .35 * turnSide;   // it banks into the turn
    }
    // Away from the surface the path sets its heading; keep the surface's turn in step with it, so it
    // carries on from there when you scroll back up.
    if (y >= K.surface.b) bodyYaw = headYaw = Math.atan2(dir.x, dir.z);
    const speed = (prev.set ? pos.distanceTo(prev.pos) / Math.max(dt, 1e-3) : 0) + Math.abs(spin) * 1.5;   // turning paddles too
    prev.pos.copy(pos); prev.set = true;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    return { camPos: cam, camLook: look, final, dark,
      turtle: { pos, dir: dir.normalize(), roll, speed: speed * .6, rest, lookUp, lookSide, droop, visible: true } };
  }

  // Everything for one frame. Scroll is eased a little so mouse-wheel steps glide; the 3D and the
  // JavaScript-moved page parts (the row, the banner) use the same eased value, so they stay in step.
  function frame(dt, time) {
    if (!K) measure();
    const fr = el.footer.getBoundingClientRect();   // read layout first, before moving anything this frame
    const hh = el.header.offsetHeight;
    const fadeTops = el.fades.map(f => f.getBoundingClientRect().top);
    const rowTop = el.row ? el.row.getBoundingClientRect().top : vh;
    yS += (scrollY - yS) * (1 - Math.exp(-dt * 11));
    if (Math.abs(scrollY - yS) < .5) yS = scrollY;
    const y = yS;
    // Heading: up or down the path, by the way you're scrolling (ignoring tiny drifts).
    if (yPrev !== null && dt > 0) {
      const v = (y - yPrev) / dt;
      if (v < -60) goingUp = 1; else if (v > 60) goingUp = 0;
    }
    yPrev = y;
    turn += (goingUp - turn) * (1 - Math.exp(-dt * 2.6));

    // The row of banners slides sideways one banner at a time, holding on each.
    const at = plan.length && y >= K.surface.a ? rowPos(y) : 0;
    if (el.row && slots.length > 1) el.row.style.transform = `translate3d(${(-at * rowW).toFixed(1)}px,0,0)`;
    // The hero's Get Involved button goes as soon as you start scrolling.
    if (el.heroCta) {
      const o = 1 - smooth(0, vh * .18, y);
      el.heroCta.style.opacity = o.toFixed(3);
      el.heroCta.style.visibility = o < .02 ? 'hidden' : '';
    }
    // Counted So Far: the numbers count up (and the strands thread on) as the results banner slides in.
    countUp(at, time);
    markStop(y);
    // The Clean Water banner floats up, holds while you read, then floats away. While it holds it
    // bobs very slightly (3px, slowly), as if floating; it doesn't tilt, so the text stays easy to read.
    if (el.cleanBanner) {
      const t = p(y, K.clean.a, K.clean.b);
      const off = t < .3 ? lerp(.75, 0, easeOut(t / .3)) : t < .62 ? 0 : lerp(0, -1.15, easeIn((t - .62) / .38));
      const bob = Math.sin(time * .9) * 3 * smooth(.3, .38, t) * (1 - smooth(.56, .62, t));
      el.cleanBanner.style.transform = `translate3d(0,${(off * vh + bob).toFixed(1)}px,0)`;
    }
    // How You Can Help: the three cards drift up into place, one after another.
    el.helpCards.forEach((c, i) => {
      const t = p(y, K.help.a - vh * .9, K.help.a + vh * .2);
      c.style.transform = `translate3d(0,${((1 - smooth(i * .12, .7 + i * .1, t)) * (60 + i * 40)).toFixed(1)}px,0)`;
    });

    // Fade each part as its top edge slides up under the menu bar (it's see-through on this page).
    el.fades.forEach((f, i) => { f.style.opacity = smooth(hh - 50, hh + 6, fadeTops[i]).toFixed(3); });

    // Which scene: the aerial map high up, the sea low down, both on the way between (map.mix: how
    // far the map has faded out over the sea).
    let out;
    const v = p(y, 0, K.down), alt = y < K.down ? altAt(v) : EYE / 1000;
    if (alt > HANDOVER[0]) out = { scene: 'map', mapT: clamp(v / vAtAlt(HANDOVER[0])), alt };
    else {
      const s = sea(y, time, dt, fr, rowTop, hh);
      const mix = smooth(Math.log(HANDOVER[0]), Math.log(HANDOVER[1]), Math.log(alt));
      out = mix < 1 ? { scene: 'blend', mix, mapT: 1, alt, sea: s } : { scene: 'sea', sea: s };
    }
    out.footerTop = fr.top;
    return out;
  }

  // The menu is see-through on the home page: dark text over light backgrounds, white over dark water.
  // The journey strand steps aside once the footer has risen past half the screen: the journey is over,
  // and its discs would only sit on top of the footer's text.
  const nav = $('[data-journey]');
  // Its names behave like tooltips (styles.css): the first waits a moment, then, once one has shown,
  // the others show at once while the pointer stays on the strand.
  if (nav) {
    let warm = 0;
    const onButton = n => n && n.closest && n.closest('[data-journey] button');
    nav.addEventListener('pointerover', e => {
      if (!onButton(e.target) || nav.classList.contains('is-warm')) return;
      clearTimeout(warm);
      warm = setTimeout(() => nav.classList.add('is-warm'), 350);
    });
    nav.addEventListener('pointerout', e => { if (!onButton(e.relatedTarget)) clearTimeout(warm); });
    nav.addEventListener('pointerleave', () => { clearTimeout(warm); nav.classList.remove('is-warm'); });
  }
  // A change of text colour waits 150 ms before it shows: at the waterline the camera bobs with the
  // waves, and without the wait the menu would flicker between dark and white text.
  let darkNow = null, darkWant = null, darkSince = 0;
  function setDark(dark, footerTop) {
    const want = dark && footerTop > el.header.offsetHeight / 2, now = performance.now();
    if (want !== darkWant) { darkWant = want; darkSince = now; }
    if (want !== darkNow && (darkNow === null || now - darkSince > 150)) {
      darkNow = want;
      document.body.classList.toggle('home3d-dark', want);
    }
    // Once the footer slides under the see-through bar, the bar takes the footer's beige, so the menu
    // never sits on top of the footer's own text (phones scroll the whole footer under it).
    document.body.classList.toggle('home3d-on-footer', footerTop <= el.header.offsetHeight);
    if (nav) nav.classList.toggle('is-away', footerTop < vh * .55);
  }

  return { measure, frame, setDark, reset };
}
