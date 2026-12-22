import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { hexA, toBn } from "../landing/hero/JobStarSky";
import { SHAPES, makeGalaxy } from "./galaxyShapes";
import "../styles/galaxy-orbit.css";
import { raf as nextFrame, caf as stopFrame, pixelRatio, dotStep } from "../lib/frames";

/**
 * GALAXY ORBIT — every job category is its own small galaxy (barred spiral, ring, gear, 5-arm…) circling
 * a black hole (with the Sonarhorin deer inside) on a tilted orbit.
 *   depth    galaxies at the back pass BEHIND the black hole (smaller, dimmer); at the front they pass in front
 *   hover    the orbit stops, that galaxy spins up and glows, and a thread of light runs from it to the core
 *   sky      twinkling stars, a nebula haze, now and then a shooting star
 *   portal   the black hole is the door to Autopilot: hover and it swells; click and you fall in (warp) → /autopilot
 * One canvas draws everything; the labels are buttons on top (keyboard + screen readers, click → that category).
 */
const TAU = Math.PI * 2;
const short = (n, L) => {
  const s = n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n);
  return toBn(s, L);
};

export default function GalaxyOrbit({ items, counts = {}, L, onPick }) {
  const wrap = useRef(null);
  const cv = useRef(null);
  const tags = useRef([]);
  const hotRef = useRef(null);
  const [hot, setHot] = useState(null);
  const [coreOn, setCoreOn] = useState(false);
  const [warping, setWarping] = useState(false);
  const coreRef = useRef(false);
  const warpRef = useRef(0);
  const navigate = useNavigate();
  const ring = items; // every category — Remote too — is a galaxy on the orbit; the black hole holds the centre

  useEffect(() => {
    const canvas = cv.current, ctx = canvas.getContext("2d"), el = wrap.current;
    const still = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1, raf, visible = true, last = performance.now();
    let spin = 0, orbitA = 0, comet = 0, coreHeat = 0;

    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;

    // the black hole at the centre: accretion disk + the lensed image of its far side
    const DISK = Array.from({ length: 2800 }, () => ({
      r: 1.55 + Math.pow(rnd(), 1.7) * 2.9, th: rnd() * TAU, s: 0.9 + rnd() * 1.6, b: 0.55 + rnd() * 0.45, tw: rnd() * TAU,
    }));
    const LENS = Array.from({ length: 1100 }, () => ({
      r: 1.07 + Math.pow(rnd(), 2.2) * 0.55, th: rnd() * TAU, s: 0.6 + rnd() * 1.2, b: 0.4 + rnd() * 0.6, tw: rnd() * TAU,
    }));
    // white-hot inner edge → yellow → orange → deep red rim
    // the Sonarhorin deer, glowing inside the event horizon
    const LOGO = new Image();
    LOGO.src = "/logo-icon-256.webp";
    const heat = (r) => (r < 1.85 ? "#FFF8E7" : r < 2.3 ? "#FFE08A" : r < 2.9 ? "#FFB347" : r < 3.6 ? "#FF7A1A" : "#C2410C");

    // one small galaxy per category, each with its own shape
    const GAL = ring.map((s, i) => ({
      s, sh: SHAPES[s.id] || SHAPES.it, P: makeGalaxy(SHAPES[s.id] || SHAPES.it, 97 + i * 131, 300),
      spin: rnd() * TAU, heat: 0,
    }));
    const STARS = Array.from({ length: 280 }, () => ({ x: rnd(), y: rnd(), s: rnd() * 1.4 + 0.3, tw: rnd() * TAU }));
    let shooting = null, nextShot = 2.5;
    let sprites = null, backdrop = null; // soft glows are slow to draw: painted once per size, then copied each frame

    const resize = () => {
      dpr = pixelRatio();
      W = el.clientWidth; H = el.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      sprites = null; backdrop = null;
    };
    const ro = new ResizeObserver(resize); ro.observe(el);
    addEventListener("resize", resize);
    const io = new IntersectionObserver((e) => (visible = e[0].isIntersecting)); io.observe(el);

    const geo = () => {
      const narrow = W < 640;
      return {
        narrow, cx: W / 2, cy: H * 0.5,
        rx: W * (narrow ? 0.44 : 0.43), ry: H * (narrow ? 0.34 : 0.31),
        tilt: narrow ? -0.05 : -0.09, G: Math.min(W * (narrow ? 0.4 : 0.34), H * 0.6),
        gR: narrow ? Math.max(28, W * 0.085) : Math.min(84, Math.max(52, W * 0.056)),
      };
    };
    const onOrbit = (g, a, grow = 1) => {
      const x = Math.cos(a) * g.rx * grow, y = Math.sin(a) * g.ry * grow;
      const c = Math.cos(g.tilt), s = Math.sin(g.tilt);
      return [g.cx + x * c - y * s, g.cy + x * s + y * c];
    };

    const layer = (size, draw) => {
      const c = document.createElement("canvas");
      c.width = c.height = Math.max(2, Math.ceil(size * dpr));
      const x = c.getContext("2d");
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.translate(c.width / dpr / 2, c.height / dpr / 2);
      x.globalCompositeOperation = "lighter";
      draw(x);
      return c;
    };
    // the black hole's glows, centred on (0, 0). Canvas shadows are measured in real pixels, like before.
    const paintGlows = (g) => {
      if (sprites) return sprites;
      const Rh = g.G * 0.15, flat = 0.22, tilt = -0.08;
      const band = (front) => (x) => {
        // a smooth glowing band under the particles, so the disk reads as hot gas, not loose dots
        const BANDS = [[1.6, "255, 248, 231", 0.55], [2.0, "255, 224, 138", 0.42], [2.6, "255, 179, 71", 0.3], [3.3, "255, 122, 26", 0.2], [4.1, "194, 65, 12", 0.12]];
        for (const [r, rgb, a0] of BANDS) {
          x.beginPath();
          x.ellipse(0, 0, r * Rh, r * Rh * flat, tilt, front ? 0 : Math.PI, front ? Math.PI : TAU);
          x.strokeStyle = `rgba(${rgb}, ${a0})`; x.lineWidth = Rh * 0.42; x.shadowColor = `rgba(${rgb}, .9)`; x.shadowBlur = Rh * 0.5;
          x.stroke();
        }
      };
      sprites = {
        Rh,
        back: layer(Rh * 11, band(false)),
        front: layer(Rh * 11, band(true)),
        lens: layer(Rh * 5, (x) => {
          for (const [from, to, a0] of [[Math.PI, TAU, 0.85], [0, Math.PI, 0.32]]) {
            for (const [r, w, rgb] of [[1.16, 0.14, "255, 246, 220"], [1.3, 0.22, "255, 200, 112"], [1.5, 0.3, "255, 140, 46"]]) {
              x.beginPath(); x.arc(0, 0, r * Rh, from, to);
              x.strokeStyle = `rgba(${rgb}, ${a0 * (r < 1.2 ? 1 : 0.7)})`; x.lineWidth = Rh * w;
              x.shadowColor = `rgba(${rgb}, .9)`; x.shadowBlur = Rh * 0.45; x.stroke();
            }
          }
        }),
        ring: layer(Rh * 2.2 + 60, (x) => {
          x.strokeStyle = "rgba(255, 236, 190, .9)"; x.lineWidth = 1.4; x.shadowColor = "#FFB347"; x.shadowBlur = 14;
          x.beginPath(); x.arc(0, 0, Rh * 1.02, 0, TAU); x.stroke();
        }),
      };
      return sprites;
    };
    const paintLogo = (Rh) => layer(Rh * 4, (x) => {
      const lh = Rh * 1.32, lw = lh * (LOGO.naturalWidth / LOGO.naturalHeight);
      x.shadowColor = "rgba(255, 179, 71, .9)"; x.shadowBlur = Rh * 0.5;
      x.drawImage(LOGO, -lw / 2, -lh * 0.56, lw, lh);
    });
    const paintBackdrop = (g) => {
      if (backdrop) return backdrop;
      backdrop = document.createElement("canvas"); backdrop.width = canvas.width; backdrop.height = canvas.height;
      const x = backdrop.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const neb = x.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.G * 1.5);
      neb.addColorStop(0, "rgba(124, 58, 237, .22)"); neb.addColorStop(0.45, "rgba(30, 64, 175, .08)"); neb.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = neb; x.fillRect(0, 0, W, H);
      for (const [grow, alpha, width] of [[1.16, 0.14, 1], [1, 0.36, 1.2], [0.62, 0.1, 1]]) {
        x.save(); x.translate(g.cx, g.cy); x.rotate(g.tilt);
        x.beginPath(); x.ellipse(0, 0, g.rx * grow, g.ry * grow, 0, 0, TAU);
        x.strokeStyle = `rgba(129, 140, 248, ${alpha})`; x.lineWidth = width;
        x.shadowColor = "rgba(129, 140, 248, .8)"; x.shadowBlur = 8; x.stroke(); x.restore();
      }
      return backdrop;
    };
    resize();

    // the black hole: far half of the disk, its lensed arcs, the shadow + photon ring, then the near half in front
    const drawBlackHole = (g, t) => {
      const Rh = g.G * 0.15 * (1 + coreHeat * 0.12) * warpScale(), flat = 0.22, tilt = -0.08, tc = Math.cos(tilt), ts = Math.sin(tilt);
      const step = dotStep();
      const orbit = (r) => t * 0.9 * Math.pow(r, -1.5); // inner matter orbits faster (Kepler)
      const put = (lx, ly) => [g.cx + lx * tc - ly * ts, g.cy + lx * ts + ly * tc];

      // warm glow around it
      const glow = ctx.createRadialGradient(g.cx, g.cy, Rh * 0.8, g.cx, g.cy, Rh * 6);
      glow.addColorStop(0, `rgba(255, 170, 80, ${0.28 + coreHeat * 0.22})`); glow.addColorStop(0.35, "rgba(255, 110, 40, .10)"); glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow; ctx.fillRect(g.cx - Rh * 6, g.cy - Rh * 6, Rh * 12, Rh * 12);

      ctx.globalCompositeOperation = "lighter";
      const glowS = paintGlows(g), k = Rh / glowS.Rh;
      const glowOf = (c) => { const w = (c.width / dpr) * k; ctx.drawImage(c, g.cx - w / 2, g.cy - w / 2, w, w); };
      glowOf(glowS.back);
      const disk = (front) => {
        for (let i = 0; i < DISK.length; i += step) {
          const p = DISK[i];
          const th = p.th + orbit(p.r);
          const sn = Math.sin(th);
          if ((sn > 0) !== front) continue;
          const [x, y] = put(Math.cos(th) * p.r * Rh, sn * p.r * Rh * flat);
          const doppler = 0.55 + 0.45 * -Math.cos(th); // the side turning towards us is brighter
          ctx.globalAlpha = p.b * doppler * (0.8 + 0.2 * Math.sin(t * 3 + p.tw));
          ctx.fillStyle = heat(p.r);
          ctx.fillRect(x, y, p.s, p.s);
        }
      };
      disk(false); // far half (behind the hole)

      // lensing: light from the far side bends over the top (bright) and under the bottom (faint)
      ctx.globalAlpha = 0.85;
      glowOf(glowS.lens);
      for (let i = 0; i < LENS.length; i += step) {
        const p = LENS[i];
        const th = p.th + orbit(p.r + 1);
        const sn = Math.sin(th);
        const [x, y] = put(Math.cos(th) * p.r * Rh, sn * p.r * Rh * 0.96);
        ctx.globalAlpha = p.b * (sn < 0 ? 0.95 : 0.4) * (0.55 + 0.45 * -Math.cos(th)) * (0.8 + 0.2 * Math.sin(t * 3 + p.tw));
        ctx.fillStyle = p.r < 1.2 ? "#FFF1D0" : p.r < 1.4 ? "#FFC870" : "#FF8C2E";
        ctx.fillRect(x, y, p.s, p.s);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";

      // the shadow (event horizon) and the thin photon ring around it
      const sh = ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, Rh * 1.06);
      sh.addColorStop(0, "#000"); sh.addColorStop(0.9, "#000"); sh.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(g.cx, g.cy, Rh * 1.06, 0, TAU); ctx.fill();
      glowOf(glowS.ring);

      // the logo sits inside the shadow, breathing softly; the near half of the disk passes in front of it
      if (LOGO.complete && LOGO.naturalWidth) {
        glowS.logo ||= paintLogo(glowS.Rh);
        ctx.globalAlpha = 0.82 + 0.14 * Math.sin(t * 1.6);
        glowOf(glowS.logo);
        ctx.globalAlpha = 1;
      }

      ctx.globalCompositeOperation = "lighter";
      glowOf(glowS.front);
      disk(true); // near half, crossing in front of the shadow
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    };

    const drawGalaxy = (G, x, y, R, depth, t) => {
      const { sh, s, P } = G, h = G.heat;
      const alpha = 0.55 + depth * 0.45;
      ctx.globalCompositeOperation = "lighter";
      const halo = ctx.createRadialGradient(x, y, 0, x, y, R * 1.25);
      halo.addColorStop(0, hexA(s.c, (0.3 + h * 0.35) * alpha)); halo.addColorStop(0.5, hexA(s.c, 0.08 * alpha)); halo.addColorStop(1, hexA(s.c, 0));
      ctx.fillStyle = halo; ctx.fillRect(x - R * 1.3, y - R * 1.3, R * 2.6, R * 2.6);
      const cr = Math.cos(sh.rot), sr = Math.sin(sh.rot);
      const z = Math.max(1, Math.min(2, R / 34));
      for (let i = 0, step = dotStep(); i < P.length; i += step) {
        const p = P[i];
        const th = p.th + G.spin * (p.kind === "bar" ? 1 : 1 + (1 - Math.min(1, p.r)) * 0.35);
        const lx = Math.cos(th) * p.r * R, ly = Math.sin(th) * p.r * R * sh.tilt;
        ctx.globalAlpha = p.b * (0.75 + 0.25 * Math.sin(t * 2.2 + p.tw)) * alpha * (0.85 + h * 0.3);
        ctx.fillStyle = p.kind === "core" || p.r < 0.18 ? "#FFF4D6" : p.r > 0.75 && p.kind === "arm" ? "#C7D2FE" : s.c;
        const q = p.size * z * (1 + h * 0.2);
        ctx.fillRect(x + lx * cr - ly * sr - q / 2, y + lx * sr + ly * cr - q / 2, q, q);
      }
      ctx.globalAlpha = alpha;
      const nuc = ctx.createRadialGradient(x, y, 0, x, y, R * 0.22);
      nuc.addColorStop(0, "rgba(255,250,235,.95)"); nuc.addColorStop(0.4, hexA(s.c, 0.5)); nuc.addColorStop(1, hexA(s.c, 0));
      ctx.fillStyle = nuc; ctx.beginPath(); ctx.arc(x, y, R * 0.22, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    };

    // warp: after a click the hole swells until its shadow fills the sky (ease-in, ~0.9 s)
    let warpP = 0;
    const warpScale = () => 1 + Math.pow(warpP, 3) * 45;

    const frame = (now) => {
      raf = nextFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || document.hidden) return;
      const t = still ? 0 : now / 1000;
      const hotId = hotRef.current;
      coreHeat += ((coreRef.current ? 1 : 0) - coreHeat) * Math.min(1, dt * 6);
      warpP = warpRef.current ? Math.min(1, (now - warpRef.current) / 900) : 0;
      if (!still) {
        spin += dt * 0.05; comet += dt * 0.11;
        if (!hotId) orbitA += dt * 0.03;
      }
      const g = geo();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // sky
      for (const st of STARS) {
        ctx.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.3 + st.tw));
        ctx.fillStyle = "#DDE3FF"; ctx.fillRect(st.x * W, st.y * H, st.s, st.s);
      }
      ctx.globalAlpha = 1;
      if (canvas.width && canvas.height) ctx.drawImage(paintBackdrop(g), 0, 0, W, H);

      // shooting star now and then
      if (!still) {
        nextShot -= dt;
        if (!shooting && nextShot <= 0) {
          shooting = { x: rnd() * W * 0.7 + W * 0.15, y: rnd() * H * 0.25, vx: (rnd() > 0.5 ? 1 : -1) * (260 + rnd() * 180), vy: 120 + rnd() * 80, life: 0 };
          nextShot = 5 + rnd() * 6;
        }
        if (shooting) {
          const sh = shooting; sh.life += dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
          const a = Math.max(0, 1 - sh.life / 1.1);
          const tail = ctx.createLinearGradient(sh.x, sh.y, sh.x - sh.vx * 0.18, sh.y - sh.vy * 0.18);
          tail.addColorStop(0, `rgba(255,255,255,${a})`); tail.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = tail; ctx.lineWidth = 1.6; ctx.beginPath();
          ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x - sh.vx * 0.18, sh.y - sh.vy * 0.18); ctx.stroke();
          if (a <= 0) shooting = null;
        }
      }

      // comets on the orbit lines
      for (const [grow, off] of [[1, 0], [1.16, 2.2]]) {
        const [x, y] = onOrbit(g, comet + off, grow);
        const cg = ctx.createRadialGradient(x, y, 0, x, y, 10);
        cg.addColorStop(0, "rgba(224, 231, 255, .95)"); cg.addColorStop(1, "rgba(129, 140, 248, 0)");
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.fill();
      }

      // place the category galaxies; back ones are drawn before the black hole, front ones after
      const placed = GAL.map((G, k) => {
        // phones: the orbit holds still (one galaxy straight up, one straight down) so the labels never collide
        const a = (g.narrow ? 0 : orbitA) + (k / GAL.length) * TAU - Math.PI / 2;
        const [x, y] = onOrbit(g, a);
        const depth = (Math.sin(a) + 1) / 2;
        const isHot = hotId === G.s.id;
        G.heat += ((isHot ? 1 : 0) - G.heat) * Math.min(1, dt * 7);
        if (!still) G.spin += dt * (0.25 + G.heat * 1.6);
        const R = g.gR * (0.72 + depth * 0.4) * (1 + G.heat * 0.28);
        return { G, k, x, y, depth, R };
      });
      const back = placed.filter((p) => p.depth < 0.5), front = placed.filter((p) => p.depth >= 0.5);
      back.sort((a, b) => a.depth - b.depth).forEach((p) => drawGalaxy(p.G, p.x, p.y, p.R, p.depth, t));
      drawBlackHole(g, t);
      front.sort((a, b) => a.depth - b.depth).forEach((p) => drawGalaxy(p.G, p.x, p.y, p.R, p.depth, t));

      // hovered galaxy: a thread of light to the core with a pulse running along it
      const hp = placed.find((p) => p.G.heat > 0.05);
      if (hp) {
        const h = hp.G.heat, c = hp.G.s.c;
        const line = ctx.createLinearGradient(hp.x, hp.y, g.cx, g.cy);
        line.addColorStop(0, hexA(c, 0.8 * h)); line.addColorStop(1, `rgba(240, 220, 255, ${0.5 * h})`);
        ctx.save(); ctx.strokeStyle = line; ctx.lineWidth = 1.4; ctx.shadowColor = c; ctx.shadowBlur = 12;
        ctx.setLineDash([2, 6]); ctx.lineDashOffset = -t * 30;
        ctx.beginPath(); ctx.moveTo(hp.x, hp.y); ctx.lineTo(g.cx, g.cy); ctx.stroke(); ctx.restore();
        const f = (t * 0.6) % 1;
        const px = hp.x + (g.cx - hp.x) * f, py = hp.y + (g.cy - hp.y) * f;
        const pg = ctx.createRadialGradient(px, py, 0, px, py, 8);
        pg.addColorStop(0, `rgba(255,255,255,${h})`); pg.addColorStop(1, hexA(c, 0));
        ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 8, 0, TAU); ctx.fill();
      }

      // the labels (buttons) follow their galaxies
      placed.forEach(({ k, x, y, depth, R }) => {
        const node = tags.current[k];
        if (!node) return;
        node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
        // keep the label inside the screen: near an edge it slides inwards a little
        const tag = node.lastElementChild, half = (tag?.offsetWidth || 0) / 2;
        const shift = x - half < 4 ? 4 - (x - half) : x + half > W - 4 ? W - 4 - (x + half) : 0;
        node.style.setProperty("--tx", `${shift.toFixed(1)}px`);
        node.style.setProperty("--r", `${(R * 1.05).toFixed(1)}px`);
        node.style.opacity = (0.6 + depth * 0.4).toFixed(2);
        node.style.zIndex = String(depth < 0.5 ? 5 : 20 + Math.round(depth * 10));
      });
    };
    raf = nextFrame(frame);
    return () => { stopFrame(raf); removeEventListener("resize", resize); ro.disconnect(); io.disconnect(); };
  }, [ring.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const enter = (id) => { hotRef.current = id; setHot(id); };
  const coreIn = (on) => { coreRef.current = on; setCoreOn(on); };
  const fallIn = () => {
    if (warpRef.current) return;
    if (matchMedia?.("(prefers-reduced-motion: reduce)").matches) { navigate("/autopilot"); return; }
    warpRef.current = performance.now();
    setWarping(true);
    setTimeout(() => { scrollTo(0, 0); navigate("/autopilot"); }, 950);
  };
  const leave = () => { hotRef.current = null; setHot(null); };

  return (
    <div className={`go-wrap ${warping ? "warping" : ""}`} ref={wrap}>
      <canvas ref={cv} className="go-canvas" aria-hidden="true" />
      <button type="button" className={`go-core ${coreOn ? "on" : ""}`} onClick={fallIn}
        onMouseEnter={() => coreIn(true)} onMouseLeave={() => coreIn(false)} onFocus={() => coreIn(true)} onBlur={() => coreIn(false)}
        aria-label={L ? "অটোপাইলট — তোমার চাকরি খোঁজা, অটোপাইলটে" : "Autopilot — your job search on autopilot"}>
        <span className="go-core-hit" aria-hidden="true" />
        <span className="go-core-tag">
          <em>{L ? "ব্ল্যাক হোলে ঢোকো" : "ENTER THE BLACK HOLE"}</em>
          <b className={L ? "bn" : ""}>{L ? "অটোপাইলট" : "Autopilot"}</b>
          <small className={L ? "bn" : ""}>{L ? "প্রতিদিন সকালে মিলে যাওয়া জব + এইচআর-কে ইমেইল · ফ্রি" : "Fitting roles every morning + the email to the person hiring · free"}</small>
        </span>
      </button>
      <span className="go-warp" aria-hidden="true" />


      {ring.map((s, k) => (
        <button key={s.id} type="button" ref={(n) => (tags.current[k] = n)}
          className={`go-gal ${hot === s.id ? "on" : ""}`} style={{ "--c": s.c, "--k": k }}
          onMouseEnter={() => enter(s.id)} onMouseLeave={leave} onFocus={() => enter(s.id)} onBlur={leave}
          onClick={() => onPick(s)} aria-label={`${s.name[L]} — ${counts[s.id] ?? 0} ${L ? "টি পদ" : "open jobs"}`}>
          <span className="go-hit" aria-hidden="true" />
          <span className="go-tag">
            <b className={L ? "bn" : ""}><i aria-hidden="true">{s.icon}</i>{s.name[L]}</b>
            <small>{short(counts[s.id] ?? 0, L)} {L ? "টি জব" : "jobs"}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
