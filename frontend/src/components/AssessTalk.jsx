import { useEffect, useRef, useState } from "react";
import { listenOnce, SR, understand } from "../lib/ears";
import { loadPack, sayLines, unlock, useGemini } from "../lib/voice";
import { useConfig } from "../config";
import { toast } from "../utils";
import VoiceOrb from "./VoiceOrb";

/**
 * Taking an assessment by talking. Mitu reads the question and its options (the one she is reading lights up), then
 * listens: "B", "option two", the answer's own words, "repeat", "skip", "go back", "submit". Tapping still works all the time.
 */
export default function AssessTalk({ L, script, q, i, total, review, onPick, onNext, onBack, onSubmit, onReading }) {
  const { voice } = useConfig();
  const [on, setOn] = useState(false);
  const [mode, setMode] = useState("idle");
  const [heard, setHeard] = useState("");
  const say = useRef(null), ear = useRef(null), level = useRef(0), tries = useRef(0), greeted = useRef(false), from = useRef(null);
  const now = useRef({});
  now.current = { q, i, review, on, onPick, onNext, onBack, onSubmit };
  useEffect(() => { useGemini(voice === "gemini"); loadPack(); }, [voice]);

  const hush = () => { say.current?.cancel(); ear.current?.stop(); onReading(-1); };
  useEffect(() => () => { say.current?.cancel(); ear.current?.stop(); }, []);

  const speak = (segs, then, reading) => {
    hush(); setMode("speaking");
    say.current = sayLines(segs, {
      onLine: (n) => onReading(reading === undefined ? -1 : n < reading ? -1 : Math.floor((n - reading) / 2)),
      onLevel: (v) => { level.current = v; },
      onEnd: () => { onReading(-1); then?.(); },
    });
  };
  const line = (...names) => names.map((n) => script.lines[n]);

  const listen = () => {
    if (!now.current.on) return;
    if (!SR) { setMode("idle"); return; }
    setHeard(""); setMode("listening");
    ear.current?.stop();
    ear.current = listenOnce({ onInterim: setHeard, onText: hearing, onBlocked: () => { setMode("idle"); toast(L ? "মাইকের অনুমতি নেই। শুনে শুনে ট্যাপ করে উত্তর দাও।" : "Mic blocked. Listen, and tap your answer."); } });
  };
  const read = (lead = [], only) => {
    const s = script.questions[now.current.q.id];
    const body = only === "options" ? s.slice(1) : s;
    speak([...lead, ...body], listen, lead.length + (only === "options" ? 0 : 1));
  };

  const hearing = (said) => {
    const c = now.current, x = understand(said, c.review ? [] : c.q.options);
    if (x) tries.current = 0;
    if (c.review) {
      if (x?.do === "submit") speak(line("submit"), c.onSubmit);
      else if (x?.do === "back") c.onBack();
      else speak(line("review"), listen);
      return;
    }
    if (!x) { tries.current += 1; if (tries.current < 3) speak(line("huh"), listen); else listen(); return; }
    if (x.do === "pick") { c.onPick(x.k); speak(line("ABCD"[x.k]), c.onNext); }
    else if (x.do === "skip") speak(line("skip"), c.onNext);
    else if (x.do === "back") c.onBack();
    else if (x.do === "wait") speak(line("think"), listen);
    else if (x.do === "hint") speak(line("nohint"), listen);
    else if (x.do === "submit") listen();
    else read([], x.do);
  };

  useEffect(() => { // a new question (by voice, tap or keyboard): she reads it
    if (!on) return;
    const prev = from.current;
    from.current = i;
    if (review) { speak(line("review"), listen); return; }
    if (!greeted.current) { greeted.current = true; read(line(i ? "back" : "hello")); return; }
    read(prev !== null && i === prev + 1 ? line(i === total - 1 ? "last" : "next") : []);
  }, [on, i, review]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    if (on) { hush(); setOn(false); setMode("idle"); return; }
    unlock(); setOn(true);
  };
  const tapOrb = () => (mode === "speaking" ? (hush(), listen()) : read());

  if (!on) {
    return (
      <button type="button" className="at-start" onClick={toggle}>
        <VoiceOrb mode="idle" size={52} />
        <span><b>{L ? "মিতুর সাথে কথা বলে টেস্ট দাও" : "Take it by talking with Mitu"}</b>
          <small>{SR ? (L ? "সে প্রশ্ন পড়বে, তুমি মুখে উত্তর দেবে" : "She reads the questions, you say your answer") : (L ? "সে প্রশ্ন পড়বে, তুমি ট্যাপ করে উত্তর দেবে" : "She reads the questions, you tap your answer")}</small></span>
        <em>🎙</em>
      </button>
    );
  }
  return (
    <div className={`at-bar ${mode}`} aria-live="polite">
      <button type="button" className="at-orb" onClick={tapOrb} aria-label={mode === "speaking" ? (L ? "থামাও, আমি বলব" : "Stop, I'll answer") : (L ? "আবার পড়ো" : "Read it again")}>
        <VoiceOrb mode={mode} level={() => (mode === "speaking" ? level.current : 0.25)} size={74} />
      </button>
      <div><b>{mode === "speaking" ? (L ? "মিতু বলছে…" : "Mitu is reading…") : mode === "listening" ? (L ? "বলো, শুনছি" : "Your turn, I'm listening") : (L ? "উত্তর ট্যাপ করো" : "Tap your answer")}</b>
        <small>{mode === "listening" ? (heard ? `“${heard}”` : (L ? "বলো: A, B, C, D · repeat · skip · go back" : "Say: A, B, C or D · repeat · skip · go back")) : (L ? "থামাতে অর্বে ট্যাপ করো" : "Tap the orb to cut in")}</small></div>
      <button type="button" className="as-ghost" onClick={toggle}>{L ? "ভয়েস বন্ধ" : "Voice off"}</button>
    </div>
  );
}
