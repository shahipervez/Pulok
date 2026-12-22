import { useEffect, useRef } from "react";
import { STORY_LEN, drawAnime } from "./anime/story";
import { raf as nextFrame, caf as stopFrame, pixelRatio } from "../lib/frames";

/**
 * The gate's long story — "Episode 01: প্রথম সুযোগ", a ~24 s anime short drawn live on canvas
 * (see ./anime/story.js). It starts when the girl pulls the curtain (`active` turns true),
 * plays once on its own clock, then holds on the animated title card.
 * Toggling `active` off and on again replays it from the start.
 */
export default function StoryCanvas({ active, className = "" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const W = 1280, H = 720;
    // as many pixels as the screen shows, not more: on a phone the story is 350 px wide, not 1280
    let dpr = 1;
    const resize = () => {
      const sharp = Math.min(window.devicePixelRatio || 1, Math.max(1.75, pixelRatio())); // it has small text to read
      dpr = Math.min(pixelRatio(), (Math.max(320, canvas.clientWidth || W) * sharp) / W);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    };
    resize();
    window.addEventListener("resize", resize);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let raf = 0, start = 0, running = true;
    const render = (now) => {
      if (!running) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!active) {
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      } else {
        if (!start) start = now;
        const t = still ? STORY_LEN : (now - start) / 1000;
        drawAnime(ctx, t, W, H);
      }
      raf = nextFrame(render);
    };
    raf = nextFrame(render);
    return () => { running = false; stopFrame(raf); window.removeEventListener("resize", resize); };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      className={`ex8-story-left-canvas ${className}`}
      role="img"
      aria-label="সোনারহরিণ — Episode 01: প্রথম সুযোগ (anime story)"
    />
  );
}
