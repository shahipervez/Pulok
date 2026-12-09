import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * The site-wide Gen-Z layer: a gradient scroll-progress line, a soft light that follows the cursor (mouse only),
 * a faint film grain, and a blur-in each time the page changes. Pure decoration: pointer-events off, hidden from
 * screen readers, and motion is skipped for people who ask for reduced motion.
 */
export default function GenZLayer() {
  const { pathname } = useLocation();
  const barRef = useRef(null);
  const glowRef = useRef(null);

  useEffect(() => { // page-enter blur-in without remounting the page
    const m = document.querySelector("main");
    if (!m) return;
    m.classList.remove("gz-enter");
    if (m.querySelector(".gate")) return; // full-screen entry gate: no fade under it
    void m.offsetWidth; // restart the animation
    m.classList.add("gz-enter");
  }, [pathname]);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement.scrollHeight - innerHeight;
        if (barRef.current) barRef.current.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
      });
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); };
  }, [pathname]);

  useEffect(() => {
    const fine = matchMedia("(pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = glowRef.current;
    if (!fine || !el) return undefined;
    let x = innerWidth / 2, y = innerHeight / 3, tx = x, ty = y, raf = 0, on = false;
    const loop = () => {
      x += (tx - x) * 0.12; y += (ty - y) * 0.12;
      el.style.transform = `translate3d(${x - 260}px, ${y - 260}px, 0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(loop) : 0;
    };
    const move = (e) => {
      tx = e.clientX; ty = e.clientY;
      if (!on) { on = true; el.classList.add("on"); }
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const leave = () => { on = false; el.classList.remove("on"); };
    addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); document.removeEventListener("pointerleave", leave); };
  }, []);

  return (
    <div className="gz" aria-hidden="true">
      <i className="gz-bar" ref={barRef} />
      <i className="gz-glow" ref={glowRef} />
      <i className="gz-grain" />
    </div>
  );
}
