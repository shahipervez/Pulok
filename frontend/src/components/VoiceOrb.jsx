import { useEffect, useRef } from "react";
import { raf as nextFrame, caf as stopFrame, pixelRatio } from "../lib/frames";

/**
 * Mitu's presence: a glowing liquid orb drawn on a canvas. It swells and ripples with the real loudness of whoever is
 * speaking (`level` is a function returning 0..1), changes colour with the mode, and is still for people who ask for less motion.
 */
const TONES = {
  idle: [[255, 208, 105], [167, 139, 250], [244, 114, 182]],
  speaking: [[244, 114, 182], [167, 139, 250], [255, 208, 105]],
  listening: [[110, 231, 183], [103, 232, 249], [129, 140, 248]],
  thinking: [[148, 163, 255], [167, 139, 250], [103, 232, 249]],
};

export default function VoiceOrb({ mode = "idle", level, size = 240 }) {
  const ref = useRef(null);
  const live = useRef({});
  live.current = { mode, level };
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext?.("2d");
    if (!c) return undefined;
    const dpr = pixelRatio(), S = size * 1.5;
    cv.width = S * dpr; cv.height = S * dpr;
    c.scale(dpr, dpr);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const sparks = Array.from({ length: 46 }, () => ({ a: Math.random() * 6.283, r: 0.9 + Math.random() * 0.55, s: 0.1 + Math.random() * 0.35, z: Math.random() }));
    const tone = TONES.idle.map((x) => [...x]);
    let raf = 0, v = 0, t = Math.random() * 100, last = performance.now();
    const R = size * 0.33, M = S / 2;
    const col = (i, a) => `rgba(${tone[i].map(Math.round).join(",")},${a})`;
    const draw = (now) => {
      const { mode: m, level: f } = live.current;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const want = typeof f === "function" ? f() : m === "idle" ? 0.12 : 0;
      v += (want - v) * (want > v ? 0.35 : 0.12);
      t += dt * (m === "thinking" ? 2.4 : 0.8 + v * 1.6);
      (TONES[m] || TONES.idle).forEach((c3, i) => c3.forEach((x, k) => { tone[i][k] += (x - tone[i][k]) * 0.06; }));
      c.clearRect(0, 0, S, S);
      const halo = c.createRadialGradient(M, M, R * 0.4, M, M, M);
      halo.addColorStop(0, col(1, 0.5 + v * 0.3)); halo.addColorStop(0.45, col(0, 0.16 + v * 0.16)); halo.addColorStop(1, col(0, 0));
      c.fillStyle = halo; c.fillRect(0, 0, S, S);
      c.globalCompositeOperation = "lighter";
      c.globalCompositeOperation = "source-over";
      for (let k = 0; k < 4; k++) { // four liquid skins, each a little out of step
        const amp = R * (0.05 + v * 0.24) * (1 - k * 0.12), rad = R * (1 + v * 0.13 - k * 0.07);
        c.beginPath();
        for (let i = 0; i <= 90; i++) {
          const a = (i / 90) * 6.2832;
          const w = Math.sin(a * 3 + t * 1.3 + k) * 0.5 + Math.sin(a * 5 - t * 1.7 + k * 2.1) * 0.3 + Math.sin(a * 2 + t * 0.7 - k) * 0.45;
          const r = rad + w * amp;
          c[i ? "lineTo" : "moveTo"](M + Math.cos(a) * r, M + Math.sin(a) * r);
        }
        c.closePath();
        const g = c.createLinearGradient(M - R * Math.cos(t * 0.4 + k), M - R, M + R * Math.cos(t * 0.4 + k), M + R);
        g.addColorStop(0, col(k % 3, k ? 0.42 : 0.95)); g.addColorStop(0.55, col((k + 1) % 3, k ? 0.2 : 0.8)); g.addColorStop(1, col((k + 2) % 3, k ? 0.42 : 0.95));
        c.fillStyle = g; c.fill();
        c.strokeStyle = col(k % 3, 0.5); c.lineWidth = 1; c.stroke();
      }
      const core = c.createRadialGradient(M - R * 0.3, M - R * 0.35, 0, M, M, R);
      core.addColorStop(0, `rgba(255,255,255,${0.6 + v * 0.3})`); core.addColorStop(0.22, "rgba(255,255,255,.16)"); core.addColorStop(0.7, "rgba(20,8,50,.12)"); core.addColorStop(1, "rgba(20,8,50,.42)");
      c.fillStyle = core; c.beginPath(); c.arc(M, M, R, 0, 6.2832); c.fill();
      c.globalCompositeOperation = "lighter";
      for (const p of sparks) {
        const a = p.a + t * p.s * (m === "thinking" ? 2 : 1), r = R * (p.r + 0.18 + v * 0.35 * p.z + Math.sin(t * 2 + p.a * 5) * 0.03);
        c.fillStyle = col(p.z > 0.5 ? 0 : 1, 0.35 + p.z * 0.55);
        c.beginPath(); c.arc(M + Math.cos(a) * r, M + Math.sin(a) * r * 0.96, 0.7 + p.z * 1.6, 0, 6.2832); c.fill();
      }
      c.globalCompositeOperation = "source-over";
      if (!still) raf = nextFrame(draw);
    };
    raf = nextFrame(draw);
    return () => stopFrame(raf);
  }, [size]);
  return <canvas ref={ref} className={`vorb ${mode}`} style={{ width: size * 1.5, height: size * 1.5, margin: -size * 0.25 }} aria-hidden="true" />;
}
