import { api } from "../api";

/**
 * Mitu's voice. The server sends each line as a segment {text, key, token} (backend/apps/core/voice.py) and this plays
 * them one after another in the best voice there is:
 *   1. Google Gemini speech, when the server has a key (it makes the audio; no key ever reaches the browser)
 *   2. her recorded voice: /voice/<key>.mp3, listed in /voice/index.json
 *   3. the browser's most natural female voice
 * The next line is fetched while the current one plays, so she doesn't pause in odd places.
 */
export const PHONE = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
const GAP_MS = 170; // a breath between sentences

let audio = null, analyser = null, ctx = null, packP = null;
let gemini = false;

export const useGemini = (on) => { gemini = !!on; };

/** Names of the recorded lines (empty set when the pack isn't installed). */
export function loadPack() {
  packP ||= fetch("/voice/index.json").then((r) => (r.ok && /json/.test(r.headers.get("content-type") || "") ? r.json() : []))
    .then((l) => new Set(Array.isArray(l) ? l : [])).catch(() => new Set());
  return packP;
}

/** Call inside a tap: phones only let a page make sound after one. */
export function unlock() {
  if (typeof Audio === "undefined") return;
  loadPack();
  if (!audio) {
    audio = new Audio();
    audio.preload = "auto";
    audio.playsInline = true;
  }
  audio.src = SILENT;
  Promise.resolve(audio.play()).catch(() => {});
  if (!PHONE && !analyser) { // the orb moves with her real voice (phones: a gentle pulse, so sound also works in silent mode)
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaElementSource(audio).connect(analyser);
      analyser.connect(ctx.destination);
    } catch { analyser = null; }
  }
  ctx?.resume?.();
}

/* ------------------------------------------------------------------ the browser's own voices, best first */
const RANK = [/(aria|jenny|ava|emma|michelle|libby|sonia|neerja|natasha).*(online|natural|neural)/i, /(natural|neural|premium|enhanced).*(female|samantha|ava|zoe|allison|serena|karen)?/i,
  /siri/i, /google uk english female/i, /google us english/i, /\b(ava|zoe|allison|serena|samantha|karen|moira|tessa|veena|zira|susan|heera|female)\b/i];
const MALE = /\b(male|david|mark|daniel|alex|fred|guy|ryan|george|james|rishi|aaron|arthur|gordon|christopher|eric|roger|steffan|andrew|brian|ravi|prabhat|liam|thomas)\b/i;
export function bestVoice(voices) {
  const vs = (voices || []).filter((v) => /^en/i.test(v.lang || "") && !MALE.test(v.name));
  for (const rx of RANK) { const v = vs.find((x) => rx.test(x.name)); if (v) return v; }
  return vs[0] || (voices || []).find((v) => /^en/i.test(v.lang || "")) || null;
}

function voices() {
  const synth = window.speechSynthesis;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((ok) => {
    const done = () => { synth.removeEventListener?.("voiceschanged", done); ok(synth.getVoices()); };
    synth.addEventListener?.("voiceschanged", done);
    setTimeout(done, 1200);
  });
}

/** One line in the browser's voice. Resolves when it has been said (or after its reading time when there is no voice). */
function browserSay(text, job) {
  return voices().then((vs) => new Promise((ok) => {
    if (job.dead) { ok(); return; }
    const wait = Math.max(900, text.split(/\s+/).length * 300);
    const quiet = () => { job.timers.push(setTimeout(ok, wait)); };
    const synth = window.speechSynthesis;
    if (!synth || !vs.length) { quiet(); return; }
    const u = new SpeechSynthesisUtterance(text);
    const v = bestVoice(vs);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = /natural|online|neural/i.test(v?.name || "") ? 1.02 : 0.98;
    u.pitch = 1.04;
    let started = false;
    u.onstart = () => { started = true; };
    u.onend = ok;
    u.onerror = ok;
    synth.speak(u);
    if (synth.paused) synth.resume();
    job.timers.push(setTimeout(() => { if (!started) { synth.cancel(); quiet(); } }, 3000));
  }));
}

/* ------------------------------------------------------------------ audio lines */
async function source(seg) {
  if (gemini && seg.token) {
    try {
      const r = await api("/api/voice/", { method: "POST", body: { token: seg.token }, blob: true });
      if (r && r.size > 100) return { url: URL.createObjectURL(r), free: true };
    } catch { /* her recording is next */ }
  }
  if (seg.key && (await loadPack()).has(seg.key)) return { url: `/voice/${seg.key}.mp3` };
  return null;
}

function play(src, job) {
  return new Promise((ok, bad) => {
    if (!audio) audio = new Audio();
    const a = audio;
    job.stop = () => { a.pause(); ok(); };
    a.onended = () => ok();
    a.onerror = () => bad(new Error("audio"));
    a.src = src.url;
    Promise.resolve(a.play()).catch(bad);
  }).finally(() => { if (src.free) URL.revokeObjectURL(src.url); });
}

/**
 * Say the lines. onLine(i, text): a line starts · onLevel(0..1): how loud she is right now · onEnd: everything was said.
 * Returns { cancel }: stops at once, onEnd is not called.
 */
export function sayLines(segs, { onLine, onLevel, onEnd } = {}) {
  const job = { dead: false, timers: [], stop: null };
  let raf = 0;
  const buf = new Uint8Array(128);
  const t0 = performance.now();
  const meter = () => {
    if (job.dead) return;
    let v = 0;
    if (analyser && audio && !audio.paused) {
      analyser.getByteFrequencyData(buf);
      for (let i = 2; i < 60; i++) v += buf[i];
      v = Math.min(1, v / 58 / 110);
    } else {
      const t = (performance.now() - t0) / 1000;
      v = 0.35 + 0.3 * Math.abs(Math.sin(t * 5.1)) * Math.abs(Math.sin(t * 1.7 + 1));
    }
    onLevel?.(v);
    raf = requestAnimationFrame(meter);
  };
  (async () => {
    window.speechSynthesis?.cancel();
    if (onLevel) meter();
    let next = source(segs[0] || {});
    for (let i = 0; i < segs.length && !job.dead; i++) {
      const src = await next;
      next = i + 1 < segs.length ? source(segs[i + 1]) : null;
      if (job.dead) break;
      onLine?.(i, segs[i].text);
      if (src) await play(src, job).catch(() => browserSay(segs[i].text, job));
      else await browserSay(segs[i].text, job);
      if (!job.dead && i + 1 < segs.length) await new Promise((ok) => job.timers.push(setTimeout(ok, GAP_MS)));
    }
    cancelAnimationFrame(raf);
    onLevel?.(0);
    if (!job.dead) { job.dead = true; onEnd?.(); }
  })();
  return {
    cancel() {
      if (job.dead) return;
      job.dead = true;
      job.timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      job.stop?.();
      window.speechSynthesis?.cancel();
      onLevel?.(0);
    },
  };
}
