// How much 3D this device gets (DESIGN.md section 7, fallbacks):
//   0 = still mode: no 3D at all, the plain stacked page (reduced motion, Data Saver or a slow
//       connection, very low memory, no WebGL 2, or too slow)
//   1 = light: the same journey with fewer, simpler things (phones and modest machines)
//   2 = full
// ?tier=0|1|2 in the address forces one, for testing.
export function chooseTier() {
  const forced = new URLSearchParams(location.search).get('tier');
  if (forced !== null && /^[012]$/.test(forced)) return Number(forced);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  // Slow or costly data (the brief: pages used in the Solomon Islands stay under 1 MB and are
  // readable on slow 3G). The 3D downloads about 2.5 MB of models, textures and terrain, so it's
  // skipped when the phone has Data Saver on, reports a 2G/3G-class connection, or has very
  // little memory (a low-cost Android). Those visitors get the complete plain page instead.
  // navigator.connection only exists in Chromium browsers (Android Chrome included, which is
  // what matters here); elsewhere these checks are simply skipped.
  const net = navigator.connection;
  if (net && (net.saveData || /^(slow-2g|2g|3g)$/.test(net.effectiveType || ''))) return 0;
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) return 0;
  if (!('DecompressionStream' in window)) return 0;            // needed to unpack the terrain files
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 0;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();   // free the test context
  } catch (e) { return 0; }
  const small = Math.min(screen.width, screen.height) < 700 || matchMedia('(pointer: coarse)').matches;
  const modest = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  return small || modest ? 1 : 2;
}

// Watches the frame rate while the 3D runs. If it stays low it first lowers the resolution, and
// if that isn't enough it gives up on 3D for this visit (onGiveUp switches to still mode).
export function createFpsWatch({ onLower, onGiveUp }) {
  let frames = 0, time = 0, lowered = false, checks = 0;
  return function tick(dt) {
    if (checks > 12) return;                 // only judge the first minute or so of real scrolling
    frames++; time += dt;
    if (time < 2.5) return;
    const fps = frames / time;
    frames = 0; time = 0; checks++;
    if (fps < 24 && lowered) { checks = 99; onGiveUp(); }
    else if (fps < 38 && !lowered) { lowered = true; onLower(); }
  };
}
