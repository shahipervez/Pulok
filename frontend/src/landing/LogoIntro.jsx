import { useEffect, useRef, useState } from "react";

/**
 * LOGO INTRO — the first ~4 seconds of the site, before the curtain video.
 *   gold dust drifts in → a sonar pulse ripples out and the deer rises through a beam of light →
 *   the wordmark সোনারহরিণ shimmers in → a gold "No. 01" seal stamps beside
 *   "Bangladesh's first fresher job site" → the deer flies into its place in the header and the curtain opens.
 * Plays once per visit (sessionStorage); Skip / Esc ends it; reduced motion gets a short calm fade.
 */
const SEEN = "sh_logo_intro";
export const logoIntroSeen = () => { try { return !!sessionStorage.getItem(SEEN); } catch { return false; } };

const DUST = Array.from({ length: 34 }, (_, i) => {
  const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.4;
  const r = 38 + ((i * 37) % 30); // start distance, in vmax
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, d: (i * 53) % 900, s: 2 + (i % 4) };
});

export default function LogoIntro({ L, onDone, targetSelector = ".ex8-bn-deer" }) {
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [phase, setPhase] = useState("play"); // play → fly → out
  const [fly, setFly] = useState(null);
  const logoRef = useRef(null);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    try { sessionStorage.setItem(SEEN, "1"); } catch { /* private mode */ }
    // fly the deer to the header logo, then dissolve
    const from = logoRef.current?.getBoundingClientRect();
    const to = document.querySelector(targetSelector)?.getBoundingClientRect();
    if (from && to && to.width && !reduce) {
      setFly({ x: to.left + to.width / 2 - (from.left + from.width / 2), y: to.top + to.height / 2 - (from.top + from.height / 2), s: to.height / from.height });
      setPhase("fly");
      setTimeout(() => setPhase("out"), 650);
      setTimeout(() => onDone?.(), 1050);
    } else {
      setPhase("out");
      setTimeout(() => onDone?.(), 450);
    }
  };

  useEffect(() => {
    const t = setTimeout(finish, reduce ? 1600 : 4300);
    const key = (e) => (e.key === "Escape" || e.key === "Enter" || e.key === " ") && finish();
    addEventListener("keydown", key);
    return () => { clearTimeout(t); removeEventListener("keydown", key); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`lgi-intro ${phase} ${reduce ? "calm" : ""}`} role="dialog" aria-label={L ? "সোনারহরিণ — বাংলাদেশের প্রথম ফ্রেশার জব সাইট" : "Sonarhorin — Bangladesh's first fresher job site"}
      style={fly ? { "--fx": `${fly.x}px`, "--fy": `${fly.y}px`, "--fs": fly.s } : undefined}>
      <div className="lgi-void" aria-hidden="true" />
      <div className="lgi-dust" aria-hidden="true">
        {DUST.map((p, i) => <i key={i} style={{ "--x": `${p.x}vmax`, "--y": `${p.y}vmax`, "--d": `${p.d}ms`, "--s": `${p.s}px` }} />)}
      </div>

      <div className="lgi-stage">
        <div className="lgi-mark">
          <span className="lgi-sonar" aria-hidden="true"><i /><i /><i /></span>
          <span className="lgi-beam" aria-hidden="true" />
          <img ref={logoRef} className="lgi-deer" src="/logo-gold-glow.png" alt="" draggable="false" />
        </div>

        <h1 className="lgi-word" lang="bn">
          <span className="lgi-w1">সোনার</span><span className="lgi-w2">হরিণ</span>
        </h1>

        <div className="lgi-claim">
          <span className="lgi-seal" aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <defs><path id="lgi-c" d="M60,60 m-43,0 a43,43 0 1,1 86,0 a43,43 0 1,1 -86,0" /></defs>
              <circle cx="60" cy="60" r="56" className="o" /><circle cx="60" cy="60" r="33" className="i" />
              <text className="ring"><textPath href="#lgi-c">{L ? "বাংলাদেশে প্রথম · FIRST IN BANGLADESH · " : "FIRST IN BANGLADESH · বাংলাদেশে প্রথম · "}</textPath></text>
              <text x="60" y="58" className="no">No.</text><text x="60" y="80" className="num">01</text>
            </svg>
          </span>
          <p className={L ? "bn" : ""}>
            {L ? <><b>বাংলাদেশের প্রথম</b><span>ফ্রেশার জব সাইট</span></>
              : <><b>Bangladesh&apos;s first</b><span>fresher job site</span></>}
          </p>
        </div>
      </div>

      <button type="button" className="lgi-skip" onClick={finish}>{L ? "স্কিপ" : "Skip"} <span aria-hidden="true">›</span></button>
    </div>
  );
}
