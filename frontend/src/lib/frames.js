/**
 * One clock for every canvas animation on the site.
 *
 * raf()/caf() replace requestAnimationFrame()/cancelAnimationFrame() in the drawing loops, and pixelRatio() replaces
 * min(2, devicePixelRatio). On a fast device nothing changes. When the page can't keep up, the animations step down
 * together: fewer pixels first, then fewer frames per second, so scrolling and typing stay smooth.
 */
const LEVELS = [
  { ratio: 2, gap: 0, every: 1 },     // full quality
  { ratio: 1.5, gap: 30, every: 1 },  // ~30 frames a second
  { ratio: 1.25, gap: 45, every: 2 }, // ~20, half of the tiny dots
  { ratio: 1, gap: 80, every: 3 },    // ~12, weak phones
];
const KEY = "sh_draw_level";

/** Where to start: phones and small computers begin one step down instead of stuttering first. */
export function startLevel(nav = globalThis.navigator || {}, coarse = false) {
  if (nav.connection?.saveData) return 2;
  if ((nav.deviceMemory && nav.deviceMemory <= 2) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2)) return 2;
  if (coarse || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4)) return 1;
  return 0;
}

let level = 0;
try {
  level = Math.min(LEVELS.length - 1, Math.max(Number(sessionStorage.getItem(KEY)) || 0, startLevel(navigator, !!window.matchMedia?.("(pointer: coarse)")?.matches)));
} catch { /* private mode: start at full quality */ }

let queue = new Map(), running = null, nextId = 1, native = 0, lastRun = 0, lastTick = 0, ticks = [];

export const drawLevel = () => level;
/** Drawings made of thousands of dots draw every n-th one. */
export const dotStep = () => LEVELS[level].every;
export const pixelRatio = () => Math.min(LEVELS[level].ratio, window.devicePixelRatio || 1);

function stepDown() {
  ticks = [];
  if (level >= LEVELS.length - 1) return;
  level += 1;
  try { sessionStorage.setItem(KEY, String(level)); } catch { /* fine */ }
  window.dispatchEvent(new Event("resize")); // every loop picks its canvas size again
}

/** More than a third of the last 40 screen refreshes came late → the device is struggling. A phone in battery saver
 *  refreshes every 33 ms by design, so below full quality only longer waits count. */
export function tooSlow(gaps, lvl = 0) {
  const late = lvl ? 40 : 24;
  return gaps.length >= 40 && gaps.filter((g) => g > late).length > gaps.length / 3;
}

function tick(now) {
  native = 0;
  const gap = now - lastTick;
  lastTick = now;
  if (gap > 0 && gap < 1500) { // longer: the tab was in the background
    ticks.push(gap);
    if (tooSlow(ticks, level)) stepDown();
    else if (ticks.length >= 40) ticks = [];
    // very slow: don't wait for 40 refreshes, that could take ten seconds
    else if (ticks.length >= 8 && ticks.reduce((a, b) => a + b, 0) / ticks.length > 90) stepDown();
  }
  if (now - lastRun >= LEVELS[level].gap) {
    lastRun = now;
    running = queue;
    queue = new Map();
    for (const [, cb] of running) { // caf() also removes from this list, so a stopped loop never draws again
      // one broken drawing must not stop the others; the error still reaches the site's error log
      try { cb(now); } catch (e) { (globalThis.reportError || console.error)(e); }
    }
  }
  if (queue.size && !native) native = requestAnimationFrame(tick);
}

export function raf(cb) {
  const id = nextId++;
  queue.set(id, cb);
  if (!native) native = requestAnimationFrame(tick);
  return id;
}

export function caf(id) {
  queue.delete(id);
  running?.delete(id);
}
