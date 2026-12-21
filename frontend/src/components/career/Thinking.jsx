import { useEffect, useRef, useState } from "react";
import { reduced } from "./kit";
import "../../styles/thinking.css";

/**
 * CV Studio thinks out loud, like Claude does: while the CV is being tailored you see what it is doing, then the real
 * notes for THIS CV (backend/apps/career/thinking.py) appear line by line, and fold into "Thought for 8s".
 */
const TITLES = {
  read: ["Reading your CV", "তোমার সিভি পড়ছি"],
  job: ["Understanding the job", "জবটা বুঝছি"],
  compare: ["Comparing the two", "দুটো মিলিয়ে দেখছি"],
  plan: ["Deciding what goes first", "কোনটা আগে যাবে ঠিক করছি"],
  write: ["Rewriting", "নতুন করে লিখছি"],
  check: ["Checking that it's all true", "সব সত্যি কি না মিলিয়ে দেখছি"],
};
const KEYS = Object.keys(TITLES);

/** steps: null while the server works · onDone: every note has been shown · replay=false: open folded (an older CV) */
export default function Thinking({ steps, L, replay = true, onDone }) {
  const total = (steps || []).reduce((n, s) => n + 1 + s.lines.length, 0);
  const [shown, setShown] = useState(replay ? 0 : 1e6);
  const [phase, setPhase] = useState(0); // while waiting for the server
  const [open, setOpen] = useState(replay);
  const [secs, setSecs] = useState(null);
  const t0 = useRef(Date.now());
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const busy = !steps || shown < total;

  useEffect(() => {
    if (steps) return undefined;
    const id = setInterval(() => setPhase((p) => Math.min(p + 1, KEYS.length - 2)), 900);
    return () => clearInterval(id);
  }, [steps]);

  useEffect(() => {
    if (!steps || !replay) return undefined;
    if (reduced()) { setShown(1e6); return undefined; }
    const id = setInterval(() => setShown((n) => n + 1), 260);
    return () => clearInterval(id);
  }, [steps, replay]);

  useEffect(() => {
    if (!steps || !replay || busy || secs !== null) return undefined;
    setSecs(Math.max(1, Math.round((Date.now() - t0.current) / 1000)));
    doneRef.current?.();
    const id = setTimeout(() => setOpen(false), 1400);
    return () => clearTimeout(id);
  }, [steps, replay, busy, secs]);

  let n = 0;
  const now = steps ? steps.find((s) => { n += 1 + s.lines.length; return n > shown; })?.k : KEYS[phase];
  n = 0;
  return (
    <section className={`th ${busy ? "busy" : ""} ${open ? "open" : ""}`} aria-live="polite" aria-busy={busy}>
      <button type="button" className="th-top" aria-expanded={open} onClick={() => setOpen(!open)}>
        <i className="th-star" aria-hidden="true">✳</i>
        <span>{busy ? `${TITLES[now || "read"][L ? 1 : 0]}…` : secs ? (L ? `${secs} সেকেন্ড ভেবেছি` : `Thought for ${secs}s`) : (L ? "যেভাবে ভেবেছি" : "How I thought about this")}</span>
        <em aria-hidden="true">⌄</em>
      </button>
      {open && (
        <ol className="th-list">
          {!steps && KEYS.slice(0, phase + 1).map((k) => <li key={k} className={k === KEYS[phase] ? "now" : ""}><b>{TITLES[k][L ? 1 : 0]}</b></li>)}
          {steps?.map((s) => {
            const at = n; n += 1 + s.lines.length;
            if (shown <= at) return null;
            return (
              <li key={s.k} className={`${shown < n ? "now" : "done"} ${s.k === "check" && s.ok ? "ok" : ""}`}>
                <b>{TITLES[s.k]?.[L ? 1 : 0] || s.k}</b>
                {s.lines.map((ln, i) => shown > at + 1 + i && <p key={i}>{ln}</p>)}
              </li>
            );
          })}
          {busy && steps && <li className="th-skip"><button type="button" onClick={() => setShown(1e6)}>{L ? "সোজা রেজাল্টে যাও" : "Skip to the result"} →</button></li>}
        </ol>
      )}
    </section>
  );
}
