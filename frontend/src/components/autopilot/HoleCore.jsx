import { useEffect, useRef } from "react";
import { raf as nextFrame, caf as stopFrame, pixelRatio } from "../../lib/frames";

/**
 * HOLE CORE — the black hole you're standing in, drawn live: a hot accretion disk turning around the event
 * horizon (inner gas faster, the side coming towards you brighter), the lensed far side bending over the top,
 * the golden deer breathing inside. `progress` (0–1) draws a gold arc around it: time until the next morning drop.
 * `pulse` bumps the glow (e.g. when new roles land). Pure decoration — hidden from screen readers.
 */
const TAU = Math.PI * 2;

export default function HoleCore({ size = 280, progress = 0, pulse = 0, paused = false }) {
  const cv = useRef(null);
  const prog = useRef(progress);
  const kick = useRef(0);
  prog.current = progress;
  useEffect(() => { kick.current = 1; }, [pulse]);

  useEffect(() => {
    const canvas = cv.current, ctx = canvas.getContext("2d");
    const still = paused || matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const dpr = pixelRatio();
    canvas.width = size * dpr; canvas.height = size * dpr;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const DISK = Array.from({ length: 1500 }, () => ({ r: 1.45 + Math.pow(rnd(), 1.6) * 1.55, th: rnd() * TAU, s: 0.7 + rnd() * 1.3, b: 0.5 + rnd() * 0.5, tw: rnd() * TAU }));
    const LENS = Array.from({ length: 600 }, () => ({ r: 1.06 + Math.pow(rnd(), 2) * 0.5, th: rnd() * TAU, s: 0.5 + rnd(), b: 0.4 + rnd() * 0.6 }));
    const heat = (r) => (r < 1.8 ? "#FFF8E7" : r < 2.2 ? "#FFE08A" : r < 2.8 ? "#FFB347" : r < 3.4 ? "#FF7A1A" : "#C2410C");
    const LOGO = new Image(); LOGO.src = "/logo-icon-256.webp";
    let raf, vis = true, glow = 0;
    const io = new IntersectionObserver((e) => (vis = e[0].isIntersecting)); io.observe(canvas);
    const cx = size / 2, cy = size / 2, Rh = size * 0.15, flat = 0.26, tilt = -0.12;
    const tc = Math.cos(tilt), ts = Math.sin(tilt);
    const put = (x, y) => [cx + x * tc - y * ts, cy + x * ts + y * tc];

    const frame = (now) => {
      raf = nextFrame(frame);
      if (!vis || document.hidden) return;
      const t = still ? 0 : now / 1000;
      kick.current *= 0.97; glow += (kick.current - glow) * 0.08;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      // halo
      const h = ctx.createRadialGradient(cx, cy, Rh * 0.8, cx, cy, size * 0.5);
      h.addColorStop(0, `rgba(255,170,80,${0.32 + glow * 0.3})`); h.addColorStop(0.4, "rgba(255,100,40,.08)"); h.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = h; ctx.fillRect(0, 0, size, size);

      // countdown arc (behind everything else)
      const R = size * 0.465;
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
      ctx.save(); ctx.strokeStyle = "#FFC23D"; ctx.shadowColor = "#FFB347"; ctx.shadowBlur = 12; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.002, prog.current)); ctx.stroke(); ctx.restore();
      for (let k = 0; k < 24; k++) { // hour ticks
        const a = (k / 24) * TAU - Math.PI / 2, r1 = R + 6, r2 = R + (k % 6 ? 9 : 13);
        ctx.strokeStyle = `rgba(255,214,140,${k % 6 ? 0.18 : 0.45})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
      }
      const ea = -Math.PI / 2 + TAU * prog.current; // a bright bead at the arc's head
      const bx = cx + Math.cos(ea) * R, by = cy + Math.sin(ea) * R;
      const bead = ctx.createRadialGradient(bx, by, 0, bx, by, 9);
      bead.addColorStop(0, "rgba(255,250,230,1)"); bead.addColorStop(1, "rgba(255,180,60,0)");
      ctx.fillStyle = bead; ctx.beginPath(); ctx.arc(bx, by, 9, 0, TAU); ctx.fill();

      ctx.globalCompositeOperation = "lighter";
      const orbit = (r) => t * 0.8 * Math.pow(r, -1.5);
      const disk = (front) => {
        for (const p of DISK) {
          const th = p.th + orbit(p.r), sn = Math.sin(th);
          if ((sn > 0) !== front) continue;
          const [x, y] = put(Math.cos(th) * p.r * Rh, sn * p.r * Rh * flat);
          ctx.globalAlpha = p.b * (0.55 + 0.45 * -Math.cos(th)) * (0.8 + 0.2 * Math.sin(t * 3 + p.tw)) * (1 + glow * 0.4);
          ctx.fillStyle = heat(p.r); ctx.fillRect(x, y, p.s, p.s);
        }
      };
      disk(false);
      for (const [from, to, a0] of [[Math.PI, TAU, 0.85], [0, Math.PI, 0.3]]) {
        for (const [r, w, rgb] of [[1.14, 0.13, "255,246,220"], [1.3, 0.2, "255,200,112"], [1.48, 0.28, "255,140,46"]]) {
          ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * Rh, from, to);
          ctx.strokeStyle = `rgba(${rgb},${a0 * (r < 1.2 ? 1 : 0.7)})`; ctx.lineWidth = Rh * w; ctx.shadowColor = `rgba(${rgb},.9)`; ctx.shadowBlur = Rh * 0.4;
          ctx.stroke(); ctx.restore();
        }
      }
      for (const p of LENS) {
        const th = p.th + orbit(p.r + 1), sn = Math.sin(th);
        ctx.globalAlpha = p.b * (sn < 0 ? 0.9 : 0.35);
        ctx.fillStyle = p.r < 1.2 ? "#FFF1D0" : "#FFB45A";
        ctx.fillRect(cx + Math.cos(th) * p.r * Rh, cy + sn * p.r * Rh * 0.96, p.s, p.s);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      const sh = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rh * 1.05);
      sh.addColorStop(0, "#000"); sh.addColorStop(0.9, "#000"); sh.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(cx, cy, Rh * 1.05, 0, TAU); ctx.fill();
      ctx.save(); ctx.strokeStyle = "rgba(255,236,190,.9)"; ctx.lineWidth = 1.2; ctx.shadowColor = "#FFB347"; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(cx, cy, Rh * 1.01, 0, TAU); ctx.stroke(); ctx.restore();
      if (LOGO.complete && LOGO.naturalWidth) {
        const lh = Rh * 1.3, lw = lh * (LOGO.naturalWidth / LOGO.naturalHeight);
        ctx.save(); ctx.globalAlpha = 0.8 + 0.15 * Math.sin(t * 1.6); ctx.shadowColor = "rgba(255,179,71,.9)"; ctx.shadowBlur = Rh * 0.5;
        ctx.drawImage(LOGO, cx - lw / 2, cy - lh * 0.56, lw, lh); ctx.restore();
      }
      ctx.globalCompositeOperation = "lighter"; disk(true);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    };
    raf = nextFrame(frame);
    return () => { stopFrame(raf); io.disconnect(); };
  }, [size, paused]);

  return <canvas ref={cv} className="ap-core" style={{ width: size, height: size }} aria-hidden="true" />;
}
