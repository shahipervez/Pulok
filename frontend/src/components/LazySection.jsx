import { Suspense, useEffect, useRef, useState } from "react";

/**
 * Renders its children only when they come near the screen (default: 800 px before), so a long page doesn't run
 * every animation and request at load. Until then a placeholder keeps roughly the right height (no big jumps).
 * Once shown, it stays shown, but its CSS animations pause while it is off the screen. Browsers without IntersectionObserver get the content at once.
 */
export default function LazySection({ children, minHeight = 600, margin = "800px", id }) {
  const ref = useRef(null);
  const [show, setShow] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (show || !ref.current) return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setShow(true); io.disconnect(); } }, { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [show, margin]);
  const box = useRef(null);
  useEffect(() => {
    if (!show || !box.current || typeof IntersectionObserver === "undefined") return undefined;
    const el = box.current, near = new Set();
    // the box itself has no size (display: contents), so its real children are watched; they arrive after a lazy load
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? near.add(e.target) : near.delete(e.target)));
      el.classList.toggle("lz-off", !near.size);
    }, { rootMargin: "150px" });
    const watch = () => { near.clear(); io.disconnect(); [...el.children].forEach((c) => io.observe(c)); };
    watch();
    const mo = new MutationObserver(watch); mo.observe(el, { childList: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [show]);
  const hold = <div ref={ref} id={id} style={{ minHeight }} aria-hidden="true" />;
  if (!show) return hold;
  return <div className="lz" ref={box}><Suspense fallback={<div style={{ minHeight }} aria-hidden="true" />}>{children}</Suspense></div>;
}
