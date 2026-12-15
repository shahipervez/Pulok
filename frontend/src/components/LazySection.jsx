import { Suspense, useEffect, useRef, useState } from "react";

/**
 * Renders its children only when they come near the screen (default: 800 px before), so a long page doesn't run
 * every animation and request at load. Until then a placeholder keeps roughly the right height (no big jumps).
 * Once shown, it stays shown. Browsers without IntersectionObserver get the content at once.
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
  const hold = <div ref={ref} id={id} style={{ minHeight }} aria-hidden="true" />;
  if (!show) return hold;
  return <Suspense fallback={<div style={{ minHeight }} aria-hidden="true" />}>{children}</Suspense>;
}
