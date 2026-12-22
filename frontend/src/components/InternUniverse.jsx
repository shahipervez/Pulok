import { useEffect, useRef, useState } from "react";
import InternStory from "./InternStory";
import "../styles/intern-universe.css";
import { raf as nextFrame, caf as stopFrame, pixelRatio } from "../lib/frames";

/**
 * INTERNSHIP UNIVERSE — the Internships page hero.
 *   A sun with the Sonarhorin deer burns in the middle; Corporate, Paid, Learning, Versity Credit and Remote
 *   orbit it on a tilted plane (smaller + dimmer + behind it at the back, bigger + brighter in front).
 *   Behind: a spiral galaxy, nebula, twinkling stars, shooting stars; asteroids in the corners.
 *   Right: Rafi's story. Click a planet → its internships below.
 */
const TAU = Math.PI * 2;
// how each planet looks (CSS paints the sphere; these pick its colours, size, bands and ring)
const LOOK = {
  corporate: { size: 1.3, kind: "gas", a: "#F6D7A0", b: "#D99A55", c: "#8A4B22", ring: "#F5C98A" },
  paid: { size: 1, kind: "earth", a: "#7DD3FC", b: "#1E7A5A", c: "#0B3D5C" },
  unpaid: { size: 0.95, kind: "rock", a: "#F4B26A", b: "#B5612A", c: "#5A2A12" },
  versity: { size: 0.9, kind: "ice", a: "#BFDBFE", b: "#3B6FD8", c: "#13235E" },
  remote: { size: 1.02, kind: "ocean", a: "#99F6E4", b: "#1B8FB0", c: "#0B2F55", ring: "#7DD3FC" },
};

export default function InternUniverse({ cats, counts = {}, sel, L, n2, onPick, onSearch, onExplore }) {
  const wrap = useRef(null);
  const cv = useRef(null);
  const nodes = useRef([]);
  const hotRef = useRef(null);
  const [hot, setHot] = useState(null);
  const [q, setQ] = useState("");
  const orbiters = cats; // every internship type is a planet; the sun holds the centre

  useEffect(() => {
    const canvas = cv.current, ctx = canvas.getContext("2d"), el = wrap.current;
    const still = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1, raf, visible = true, last = performance.now(), orbitA = 0;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const STARS = Array.from({ length: 340 }, () => ({ x: rnd(), y: rnd(), s: rnd() * 1.5 + 0.3, tw: rnd() * TAU, c: rnd() }));
    // background spiral galaxy, top left
    const SPIRAL = Array.from({ length: 1600 }, (_, k) => {
      const r = Math.pow(rnd(), 0.8);
      const th = (k % 2) * Math.PI + r * 5.5 + gauss() * 0.35;
      return { r, th, s: 0.5 + rnd() * 1.3, b: 0.35 + rnd() * 0.65 };
    });
    let shots = [], next = 1.5;

    const resize = () => {
      dpr = pixelRatio();
      W = el.clientWidth; H = el.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      paintStill();
    };
    // nebula clouds and orbit rings never move: painted once, then copied each frame (blurs and big gradients are slow)
    const still2d = document.createElement("canvas");
    const paintStill = () => {
      still2d.width = canvas.width; still2d.height = canvas.height;
      const s = still2d.getContext("2d"), g = geo();
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const [x, y, r, col] of [[0.18, 0.2, 0.42, "rgba(168, 85, 247, .22)"], [0.62, 0.55, 0.5, "rgba(79, 70, 229, .18)"],
        [0.85, 0.15, 0.3, "rgba(236, 72, 153, .10)"], [0.35, 0.85, 0.4, "rgba(59, 130, 246, .12)"]]) {
        const gr = s.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * Math.max(W, H));
        gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
        s.fillStyle = gr; s.fillRect(0, 0, W, H);
      }
      for (const [grow, alpha] of [[1.28, 0.16], [1, 0.42], [0.62, 0.2]]) {
        s.save(); s.translate(g.cx, g.cy); s.rotate(g.tilt);
        s.beginPath(); s.ellipse(0, 0, g.rx * grow, g.ry * grow, 0, 0, TAU);
        s.strokeStyle = `rgba(167, 139, 250, ${alpha})`; s.lineWidth = 1.2; s.shadowColor = "rgba(167,139,250,.9)"; s.shadowBlur = 10;
        s.stroke(); s.restore();
      }
    };
    const io = new IntersectionObserver((e) => (visible = e[0].isIntersecting)); io.observe(el);

    const geo = () => {
      const narrow = W < 760;
      const stage = narrow ? { x: 0, w: W } : { x: 0, w: W - Math.min(420, W * 0.3) }; // leave room for the story panel
      return {
        narrow, cx: stage.x + stage.w / 2, cy: narrow ? H * 0.44 : H * 0.61,
        rx: stage.w * (narrow ? 0.36 : 0.38), ry: H * (narrow ? 0.12 : 0.19), tilt: -0.12,
      };
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    addEventListener("resize", resize);
    const onOrbit = (g, a, grow = 1) => {
      const x = Math.cos(a) * g.rx * grow, y = Math.sin(a) * g.ry * grow;
      const c = Math.cos(g.tilt), s = Math.sin(g.tilt);
      return [g.cx + x * c - y * s, g.cy + x * s + y * c];
    };

    const frame = (now) => {
      raf = nextFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || document.hidden) return;
      const t = still ? 0 : now / 1000;
      if (!still && !hotRef.current) orbitA += dt * 0.045;
      const g = geo();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      if (still2d.width && still2d.height) ctx.drawImage(still2d, 0, 0, W, H);
      // stars
      for (const s of STARS) {
        ctx.globalAlpha = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.tw));
        ctx.fillStyle = s.c > 0.85 ? "#FBCFE8" : s.c > 0.7 ? "#BFDBFE" : "#F1F5FF";
        ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
      }
      // spiral galaxy, top left
      ctx.globalCompositeOperation = "lighter";
      const sx = g.narrow ? W * 0.22 : W * 0.2, sy = H * 0.17, SR = Math.min(W, H) * (g.narrow ? 0.2 : 0.24);
      const sc = Math.cos(-0.5), ss = Math.sin(-0.5);
      for (const p of SPIRAL) {
        const th = p.th + t * 0.03 * (1.4 - p.r);
        const lx = Math.cos(th) * p.r * SR, ly = Math.sin(th) * p.r * SR * 0.42;
        ctx.globalAlpha = p.b * 0.7;
        ctx.fillStyle = p.r < 0.15 ? "#FFF1F7" : p.r < 0.5 ? "#F9A8D4" : "#A78BFA";
        ctx.fillRect(sx + lx * sc - ly * ss, sy + lx * ss + ly * sc, p.s, p.s);
      }
      const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, SR * 0.25);
      core.addColorStop(0, "rgba(255, 240, 250, .9)"); core.addColorStop(1, "rgba(244, 114, 182, 0)");
      ctx.globalAlpha = 1; ctx.fillStyle = core; ctx.fillRect(sx - SR, sy - SR, SR * 2, SR * 2);

      // shooting stars
      if (!still) {
        next -= dt;
        if (next <= 0) { shots.push({ x: rnd() * W, y: rnd() * H * 0.4, vx: -(320 + rnd() * 200), vy: 140 + rnd() * 80, life: 0 }); next = 2.5 + rnd() * 4; }
        shots = shots.filter((s) => s.life < 1.2);
        for (const s of shots) {
          s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt;
          const a = Math.max(0, 1 - s.life / 1.2);
          const tail = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.2, s.y - s.vy * 0.2);
          tail.addColorStop(0, `rgba(255, 220, 255, ${a})`); tail.addColorStop(1, "rgba(168, 85, 247, 0)");
          ctx.strokeStyle = tail; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.2, s.y - s.vy * 0.2); ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = "source-over";

      // a little light travelling round the orbit
      const [px, py] = onOrbit(g, t * 0.2);
      const pg = ctx.createRadialGradient(px, py, 0, px, py, 9);
      pg.addColorStop(0, "rgba(233, 213, 255, 1)"); pg.addColorStop(1, "rgba(167, 139, 250, 0)");
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 9, 0, TAU); ctx.fill();

      // the sun stays in the middle; the planets (buttons) move along the orbit
      const unit = g.narrow ? Math.max(54, W * 0.15) : Math.min(104, Math.max(70, W * 0.066));
      const c0 = nodes.current[0];
      if (c0) {
        c0.style.transform = `translate(${g.cx.toFixed(1)}px, ${g.cy.toFixed(1)}px) translate(-50%, -50%)`;
        c0.style.setProperty("--u", `${unit}px`);
      }
      orbiters.forEach((_, k) => {
        const node = nodes.current[k + 1];
        if (!node) return;
        const a = orbitA + (k / orbiters.length) * TAU + Math.PI * 0.25;
        const [x, y] = onOrbit(g, a);
        const depth = (Math.sin(a) + 1) / 2;
        node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(0.72 + depth * 0.36).toFixed(3)})`;
        node.style.setProperty("--u", `${unit}px`);
        node.style.zIndex = String(depth < 0.5 ? 5 : 15);
        node.style.filter = `brightness(${(0.72 + depth * 0.38).toFixed(2)})`;
      });
    };
    raf = nextFrame(frame);
    return () => { stopFrame(raf); removeEventListener("resize", resize); ro.disconnect(); io.disconnect(); };
  }, [orbiters.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const enter = (id) => { hotRef.current = id; setHot(id); };
  const leave = () => { hotRef.current = null; setHot(null); };
  const planet = (c, i) => {
    const look = LOOK[c.id] || LOOK.versity;
    const n = counts[c.id] ?? 0;
    return (
      <button key={c.id} type="button" ref={(el) => (nodes.current[i] = el)}
        className={`iu-planet k-${look.kind} ${hot === c.id ? "hot" : ""} ${sel === c.id ? "sel" : ""}`}
        style={{ "--s": look.size, "--a": look.a, "--b": look.b, "--c": look.c, "--ring": look.ring || "transparent" }}
        onMouseEnter={() => enter(c.id)} onMouseLeave={leave} onFocus={() => enter(c.id)} onBlur={leave}
        onClick={() => onPick(c.id)} aria-label={`${c.name[L]} — ${n} ${L ? "টি খোলা" : "open"}`}>
        <span className="iu-tag">
          <i aria-hidden="true">{c.icon}</i>
          <span><b className={L ? "bn" : ""}>{c.name[L]}</b><small>({n2(n, L)} {L ? "খোলা" : "open"})</small></span>
        </span>
        <span className="iu-stem" aria-hidden="true" />
        <span className="iu-body" aria-hidden="true">
          {look.ring && <span className="iu-ring back" />}
          <span className="iu-sphere"><span className="iu-surface" /></span>
          {look.ring && <span className="iu-ring front" />}
        </span>
      </button>
    );
  };

  return (
    <section className={`iu ${L ? "bn" : ""}`} ref={wrap}>
      <canvas ref={cv} className="iu-canvas" aria-hidden="true" />
      <span className="iu-rock l" aria-hidden="true" /><span className="iu-rock r" aria-hidden="true" />

      <header className="iu-head">
        <h1 className={`iu-title ${L ? "bn" : ""}`}>{L ? "ইন্টার্নশিপ" : "Internships"}<i aria-hidden="true">✦</i></h1>
        <p className="iu-motto"><span />{L ? "খোঁজো • শেখো • এগিয়ে যাও" : "EXPLORE • LEARN • GROW"}<span /></p>
      </header>

      <form className="iu-search" role="search" onSubmit={(e) => { e.preventDefault(); onSearch(q); }}>
        <span aria-hidden="true">⌕</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L ? "ইন্টার্নশিপ খোঁজো…" : "Search internships…"} aria-label={L ? "ইন্টার্নশিপ খোঁজো" : "Search internships"} />
      </form>

      <div className="iu-stage">
        {/* the sun, with the Sonarhorin deer at its heart */}
        <div className="iu-sun" ref={(el) => (nodes.current[0] = el)} aria-hidden="true">
          <span className="iu-sun-rays" />
          <span className="iu-sun-corona" />
          <span className="iu-sun-disc" />
          <img className="iu-sun-logo" src="/logo-icon-256.webp" alt="" />
        </div>
        {orbiters.map((c, k) => planet(c, k + 1))}
      </div>

      <aside className="iu-story">
        <InternStory L={L} onPlanets={() => wrap.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />
      </aside>

      <button type="button" className="iu-explore" onClick={onExplore}>
        <i aria-hidden="true">✦</i>{L ? "ইন্টার্নশিপ মহাবিশ্ব ঘুরে দেখো" : "EXPLORE THE INTERNSHIP UNIVERSE"}
      </button>
    </section>
  );
}
