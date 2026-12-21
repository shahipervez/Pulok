import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { useConfig } from "../config";
import { PHONE, loadPack, sayLines, unlock, useGemini } from "../lib/voice";
import { toast } from "../utils";
import { ScoreRing } from "../components/career/kit";
import VoiceOrb from "../components/VoiceOrb";
import "../styles/live-interview.css";

/**
 * LIVE INTERVIEW ROOM: a spoken conversation with Mitu for one job.
 *   She speaks (lib/voice.js picks the best voice) → the mic opens by itself → your words appear live → when you have
 *   clearly finished, the answer goes → she reacts to what you said, may dig deeper, and asks the next question.
 *   You can cut in while she talks (just start speaking, or tap the orb), and ask her to repeat, explain, give a hint
 *   or wait: that never uses up the question. At the end she SAYS your score, then the full report appears.
 * Listening is the browser's own (Chrome / Edge / Safari); anywhere else you type the answers.
 */
const ROLES = ["Machine Learning Engineer", "Data Scientist", "Data Analyst", "Backend Developer", "Frontend Developer",
  "Software Engineer", "Product Manager", "UI/UX Designer", "Marketing Executive", "Sales Officer", "Accountant",
  "HR Executive", "Electrical Engineer", "Management Trainee"];
const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

/** How long a pause means "I'm done": short after a full answer, longer when the last word shows more is coming. */
export function pauseFor(text) {
  const t = text.trim().toLowerCase();
  const n = t.split(/\s+/).filter(Boolean).length;
  if (n <= 8 && /^(can|could|would|will|sorry|please|repeat|pardon|give|wait|skip|one|i dont|i don't|what)\b.*\b(repeat|again|hint|skip|understand|mean|minute|moment|second)\b/.test(t)) return 1100; // asking her something
  if (/(^|\s)(and|but|so|because|like|then|with|the|a|an|to|of|for|or|um+|uh+|which|that|is|was|my|i)$/.test(t)) return 4600;
  if (n <= 6) return /\b(repeat|again|hint|skip|understand|mean|know|minute|moment|second|pardon|hello)\b/.test(t) ? 1500 : 3400;
  return n < 20 ? 2900 : 2100;
}

/**
 * The microphone's loudness (computers only: on phones the speech recogniser needs the mic for itself).
 * While Mitu talks it also notices you starting to speak: louder than what's left of her own voice, for a third of a second.
 */
function useMic({ on, speaking, onCutIn }) {
  const level = useRef(0);
  const st = useRef({});
  st.current.speaking = speaking;
  st.current.onCutIn = onCutIn;
  useEffect(() => {
    if (!on || PHONE || !navigator.mediaDevices?.getUserMedia) return undefined;
    let stream, ctx, raf, dead = false, base = 0, since = 0, loud = 0, was = false;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then((s) => {
      if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Float32Array(an.fftSize);
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length), now = performance.now();
        level.current = Math.min(1, rms * 9);
        if (st.current.speaking) {
          if (!was) { since = now; base = 0; loud = 0; }
          if (now - since < 900) base = Math.max(base, rms); // what the mic still hears of her
          else if (rms > Math.max(0.05, base * 2.4)) { loud ||= now; if (now - loud > 330) { loud = 0; st.current.onCutIn?.(); } }
          else loud = 0;
        }
        was = st.current.speaking;
        raf = requestAnimationFrame(loop);
      };
      loop();
    }).catch(() => {});
    return () => { dead = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.(); level.current = 0; };
  }, [on]);
  return level;
}

export default function LiveInterview() {
  const [lang] = useLang();
  const L = lang === "bn";
  const [sp] = useSearchParams();
  const jobId = sp.get("job");
  const [job, setJob] = useState(null);
  const [role, setRole] = useState(sp.get("role") || "");
  const [st, setSt] = useState(null); // server state
  const [mode, setMode] = useState("idle"); // idle · speaking · listening · thinking · done
  const [caption, setCaption] = useState("");
  const [heard, setHeard] = useState("");
  const [interim, setInterim] = useState("");
  const [typing, setTyping] = useState(!SR);
  const [typed, setTyped] = useState("");
  const [slow, setSlow] = useState(false); // nothing heard for a while
  const [showTalk, setShowTalk] = useState(false);
  const { voice } = useConfig();
  const [elapsed, setElapsed] = useState(0);
  const [history, setHistory] = useState([]);
  const [past, setPast] = useState([]);
  const herLevel = useRef(0);

  const recRef = useRef(null);
  const speechRef = useRef(null);
  const silenceRef = useRef(null);
  const startedRef = useRef(0);
  const finalRef = useRef("");
  const stRef = useRef(null);
  const listeningRef = useRef(false);
  const typingRef = useRef(typing);
  const interimRef = useRef("");
  const slowRef = useRef(null);
  const talkRef = useRef(null);
  stRef.current = st;
  typingRef.current = typing;

  useEffect(() => {
    if (jobId) api(`/api/jobs/${jobId}/`).then(setJob).catch(() => {});
    api("/api/interviews/live/").then(setPast).catch(() => {});
    loadPack();
    return () => { stopListening(); speechRef.current?.cancel(); };
  }, [jobId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { useGemini(voice === "gemini"); }, [voice]);
  const inCall = !!st && mode !== "done";
  useEffect(() => { document.body.classList.toggle("in-call", inCall); return () => document.body.classList.remove("in-call"); }, [inCall]);
  useEffect(() => { talkRef.current?.scrollTo?.({ top: 1e6, behavior: "smooth" }); }, [history, showTalk, caption]);

  useEffect(() => { // interview clock
    if (!st || st.status !== "active") return undefined;
    const t0 = Date.now() - elapsed * 1000;
    const id = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [st?.id, st?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ voice out
  const say = (r, then) => {
    const segs = r.segments?.length ? r.segments : [{ text: r.say }];
    setMode("speaking");
    setCaption(segs[0].text);
    setHistory((h) => [...h, { who: "mitu", text: r.say }]);
    speechRef.current?.cancel();
    speechRef.current = sayLines(segs, {
      onLine: (_, text) => setCaption(text),
      onLevel: (v) => { herLevel.current = v; },
      onEnd: () => then && then(),
    });
  };

  // ------------------------------------------------------------ voice in
  const stopListening = () => {
    listeningRef.current = false;
    clearTimeout(silenceRef.current);
    clearTimeout(slowRef.current);
    setSlow(false);
    try { recRef.current?.stop(); } catch { /* already stopped */ }
    recRef.current = null;
  };

  const listen = () => {
    finalRef.current = ""; interimRef.current = ""; setHeard(""); setInterim(""); setTyped("");
    startedRef.current = Date.now();
    setMode("listening");
    if (!SR || typingRef.current) return;
    stopListening();
    listeningRef.current = true;
    slowRef.current = setTimeout(() => setSlow(true), 9000);
    const boot = () => {
      if (!listeningRef.current) return;
      const r = new SR();
      r.lang = "en-IN"; // closest to how English is spoken in Bangladesh
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        let fin = "", mid = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) fin += e.results[i][0].transcript + " ";
          else mid += e.results[i][0].transcript;
        }
        if (fin) { finalRef.current += fin; setHeard(finalRef.current); }
        setInterim(mid);
        interimRef.current = mid;
        clearTimeout(silenceRef.current);
        clearTimeout(slowRef.current);
        setSlow(false);
        const said = (finalRef.current + mid).trim();
        if (said) silenceRef.current = setTimeout(() => submitRef.current(), pauseFor(said));
      };
      r.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          listeningRef.current = false;
          setTyping(true);
          toast(L ? "মাইকের অনুমতি নেই — লিখে উত্তর দাও" : "Mic blocked — you can type your answers instead");
        }
      };
      r.onend = () => { if (listeningRef.current) setTimeout(boot, 120); }; // Chrome stops after a pause — keep going
      recRef.current = r;
      try { r.start(); } catch { /* starting twice */ }
    };
    boot();
  };

  // ------------------------------------------------------------ the conversation
  const start = async () => {
    const body = jobId ? { job_id: jobId } : { role: role.trim() };
    if (!jobId && !body.role) { toast(L ? "রোল লেখো বা বেছে নাও" : "Type or pick a role first"); return; }
    unlock(); // sound on phones needs this tap
    setMode("thinking");
    try {
      const r = await api("/api/interviews/live/", { method: "POST", body });
      setSt(r); setHistory([]); setElapsed(0);
      window.scrollTo({ top: 0, behavior: "smooth" });
      say(r, listen);
    } catch (x) { setMode("idle"); toast(x.message); }
  };

  const submit = async (forcedText) => {
    const cur = stRef.current;
    if (!cur?.question) return;
    const text = (forcedText ?? `${finalRef.current} ${interimRef.current}`).trim();
    stopListening();
    setInterim("");
    setMode("thinking");
    const seconds = (Date.now() - startedRef.current) / 1000;
    try {
      const r = await api(`/api/interviews/live/${cur.id}/answer/`, { method: "POST", body: { question_id: cur.question.id, text, seconds } });
      setHistory((h) => [...h, { who: "you", text: text || "…", last: r.last }]);
      setSt(r);
      if (r.status === "done") { say(r, () => setMode("done")); }
      else say(r, listen);
    } catch (x) { toast(x.message); listen(); }
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const finishNow = () => {
    submit(typing ? typed.trim() : undefined);
  };

  const endEarly = async () => {
    if (!st) return;
    stopListening();
    speechRef.current?.cancel();
    try {
      const r = await api(`/api/interviews/live/${st.id}/end/`, { method: "POST" });
      setSt(r);
      say(r, () => setMode("done"));
    } catch (x) { toast(x.message); }
  };

  /** Cut in: she stops at once and listens (or the report opens, when she was reading the score). */
  const cutIn = () => { speechRef.current?.cancel(); if (stRef.current?.status === "done") setMode("done"); else listen(); };
  const micLevel = useMic({ on: inCall && !typing, speaking: mode === "speaking" && st?.status === "active", onCutIn: cutIn });
  const orbLevel = () => (mode === "listening" ? (PHONE || typing ? 0.25 : micLevel.current) : mode === "speaking" ? herLevel.current : 0);
  const orbTap = () => { if (mode === "speaking") cutIn(); else if (mode === "listening") finishNow(); };

  const hear = async () => { try { say(await api(`/api/interviews/live/${st.id}/end/`, { method: "POST" }), () => setMode("done")); } catch (x) { toast(x.message); } };

  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  const title = job?.title || role || "";
  const rep = st?.report;

  // ------------------------------------------------------------ lobby
  if (!st) {
    return (
      <div className="lv-page">
        <div className="li-stars" aria-hidden="true" />
        <section className="li-lobby">
          <VoiceOrb mode="idle" size={210} />
          <p className="li-k">{L ? "লাইভ ভয়েস ইন্টারভিউ" : "LIVE VOICE INTERVIEW"}</p>
          <h1>{L ? <>মিতু তোমার <em>ইন্টারভিউ</em> নেবে — মুখে।</> : <>Mitu will <em>interview</em> you. Out loud.</>}</h1>
          <p className="li-sub">{L ? "জব-নির্দিষ্ট প্রশ্ন, তোমার উত্তরে ফলো-আপ, আর শেষে মিতু নিজে তোমার স্কোর বলে দেবে। ~১০ মিনিট।"
            : "Questions for this exact job, follow-ups on what you say, and Mitu tells you your score — by voice. About 10 minutes."}</p>
          {jobId ? (
            <div className="li-job"><span>{L ? "যে জবের জন্য" : "Interviewing for"}</span><b>{job ? job.title : "…"}</b>{job?.company?.name && <small>{job.company.name}</small>}</div>
          ) : (
            <div className="li-pick">
              <input value={role} onChange={(e) => setRole(e.target.value)} onKeyDown={(e) => e.key === "Enter" && start()}
                placeholder={L ? "যে রোলের ইন্টারভিউ: যেমন Machine Learning Engineer" : "The role you're interviewing for — e.g. Machine Learning Engineer"} />
              <div className="li-chips">{ROLES.map((r) => (
                <button key={r} type="button" className={role === r ? "on" : ""} onClick={() => setRole(r)}>{r}</button>))}</div>
            </div>
          )}
          <button type="button" className="li-go" onClick={start} disabled={mode === "thinking"}>
            {mode === "thinking" ? (L ? "রুম রেডি হচ্ছে…" : "Opening the room…") : (L ? "ইন্টারভিউ শুরু করো 🎙" : "Start the interview 🎙")}
          </button>
          <p className="li-note">{SR ? (L ? "মাইক ব্যবহার হবে, অনুমতি চাইলে Allow দাও। স্বাভাবিকভাবে কথা বলো: মাঝখানে থামাতে পারো, আবার বলতে বা হিন্ট চাইতে পারো।" : "Uses your mic, so allow it when asked. Talk naturally: you can cut in, or ask her to repeat or give a hint.")
            : (L ? "এই ব্রাউজারে ভয়েস-ইনপুট নেই — Chrome/Edge-এ বলতে পারবে, এখানে লিখে উত্তর দাও।" : "This browser can't listen — use Chrome or Edge to speak, or type your answers here.")}</p>
          {past.length > 0 && (
            <div className="li-past"><span>{L ? "আগের ইন্টারভিউ" : "Your past interviews"}</span>
              {past.slice(0, 5).map((p) => <div key={p.id}><b>{p.job_title}</b><em>{p.score ?? "—"}</em></div>)}</div>
          )}
        </section>
      </div>
    );
  }

  // ------------------------------------------------------------ room + report
  const words = (heard + " " + interim).trim();
  return (
    <div className={`lv-page ${mode}`}>
      <div className="li-stars" aria-hidden="true" />
      <header className="li-top">
        <span className="li-chip">● {L ? "লাইভ" : "LIVE"}</span>
        <b>{st.job_title}</b><small>{st.track_name}</small>
        <div className="li-dots" aria-label={`${st.index} / ${st.total}`}>
          {Array.from({ length: st.total }).map((_, i) => <i key={i} className={i < st.index - 1 || st.status === "done" ? "done" : i === st.index - 1 ? "on" : ""} />)}
        </div>
        <span className="li-clock">{mmss}</span>
        {st.status === "active" && <button type="button" className="li-end" onClick={endEarly}>{L ? "শেষ করো" : "End"}</button>}
      </header>

      {mode !== "done" && (
        <section className="li-stage">
          <button type="button" className="li-orbbtn" onClick={orbTap} aria-label={mode === "speaking" ? (L ? "থামিয়ে কথা বলো" : "Interrupt and speak") : (L ? "উত্তর শেষ" : "I'm done")}>
            <VoiceOrb mode={mode} level={orbLevel} size={PHONE ? 230 : 270} />
          </button>
          <p className="li-state">{mode === "speaking" ? (L ? "মিতু বলছে…" : "Mitu is speaking…") : mode === "listening" ? (L ? "শুনছি — বলো" : "Listening — go ahead")
            : mode === "thinking" ? (L ? "ভাবছে…" : "Thinking…") : ""}</p>
          <p className="li-caption" key={caption} aria-live="polite">{caption}</p>
          {st.question && mode !== "thinking" && caption !== st.question.text && <p className="li-ask"><small>{L ? "প্রশ্ন" : "THE QUESTION"}</small>{st.question.text}</p>}
          {mode === "speaking" && <button type="button" className="li-skip" onClick={cutIn}>{st.status === "done" ? (L ? "রিপোর্ট দেখো →" : "Show my report →") : PHONE || typing ? (L ? "✋ থামিয়ে উত্তর দাও" : "✋ Tap to cut in") : (L ? "✋ কথা বললেই মিতু থামবে" : "✋ Just start talking to cut in")}</button>}

          {mode === "listening" && (
            <div className="li-you">
              {typing ? (
                <textarea autoFocus rows={4} value={typed} onChange={(e) => setTyped(e.target.value)}
                  placeholder={L ? "তোমার উত্তর লেখো…" : "Type your answer…"} />
              ) : (
                <p className={`li-heard ${words ? "" : "empty"}`}>{heard}<span>{interim}</span>{!words && (L ? "বলা শুরু করো…" : "Start speaking…")}</p>
              )}
              <div className="li-actions">
                <button type="button" className="li-done" onClick={finishNow}>{L ? "উত্তর শেষ ✓" : "I'm done ✓"}</button>
                {SR && <button type="button" className="li-ghost" onClick={() => { stopListening(); typingRef.current = !typing; setTyping(!typing); setTimeout(listen, 50); }}>
                  {typing ? (L ? "🎙 বলে উত্তর" : "🎙 Speak instead") : (L ? "⌨ লিখে উত্তর" : "⌨ Type instead")}</button>}
              </div>
              {slow && !words && <p className="li-slow">{L ? "তাড়া নেই। আটকে গেলে নিচের যেকোনো একটা চাপো বা মুখে বলো।" : "No rush. Stuck? Tap one of these, or just say it."}</p>}
              <div className="li-asks">
                {[["Can you repeat that?", "🔁", "Repeat", "আবার বলো"], ["What do you mean?", "🤔", "Explain", "বুঝিয়ে বলো"], ["Give me a hint", "💡", "Hint", "হিন্ট"], ["Skip this one", "⏭", "Skip", "বাদ দাও"]].map(([send, ic, en, bn]) => (
                  <button key={send} type="button" onClick={() => submit(send)}>{ic} {L ? bn : en}</button>))}
              </div>
            </div>
          )}
          {history.length > 1 && (
            <div className="li-talk">
              <button type="button" className="li-ghost" aria-expanded={showTalk} onClick={() => setShowTalk(!showTalk)}>💬 {showTalk ? (L ? "কথোপকথন লুকাও" : "Hide conversation") : (L ? "কথোপকথন দেখো" : "Show conversation")}</button>
              {showTalk && <div className="li-chat" ref={talkRef}>{history.map((h, i) => <p key={i} className={h.who}>{h.text}</p>)}</div>}
            </div>
          )}
        </section>
      )}

      {mode === "done" && rep && (
        <section className="li-report">
          <div className="li-score">
            <ScoreRing value={rep.overall} size={190} label={L ? "ইন্টারভিউ স্কোর" : "interview score"} sub={rep.signal} />
            <div>
              <p className="li-k">{L ? "ফলাফল" : "RESULT"}</p>
              <h2>{rep.signal}</h2>
              <p className="li-spoken">“{rep.spoken}”</p>
              <div className="li-row">
                <button type="button" className="li-ghost" onClick={() => { unlock(); hear(); }}>🔊 {L ? "আবার শোনো" : "Hear it again"}</button>
                <button type="button" className="li-go sm" onClick={() => { setSt(null); setMode("idle"); setCaption(""); }}>{L ? "আবার ইন্টারভিউ" : "Interview again"} ↻</button>
              </div>
            </div>
          </div>
          <div className="li-dims">
            {rep.dims.map((d) => (
              <div key={d.key} className="li-dim" style={{ "--p": `${d.score}%` }}><span>{d.name}</span><b>{d.score}</b><i><em /></i></div>
            ))}
            <div className="li-meta">
              {rep.pace && <span>🗣 {rep.pace} {L ? "শব্দ/মিনিট" : "words/min"}</span>}
              <span>〰 {rep.fillers} {L ? "ফিলার শব্দ" : "filler words"}</span>
              <span>⏱ {mmss}</span>
            </div>
          </div>
          {rep.improve?.length > 0 && (
            <div className="li-card"><h3>{L ? "যা ঠিক করতে হবে" : "What to work on"}</h3>
              <ul className="li-fix">{rep.improve.map((f, i) => <li key={i}><b>{f.area}</b><span>{f.tip}</span>{f.model && <em>{f.model}</em>}</li>)}</ul></div>
          )}
          <div className="li-card"><h3>{L ? "প্রতিটা প্রশ্ন" : "Every question"}</h3>
            {rep.questions.map((q, i) => (
              <details key={i} className="li-q">
                <summary><i style={{ "--h": q.score >= 75 ? 150 : q.score >= 50 ? 45 : 350 }}>{q.score}</i><span>{q.q}</span></summary>
                <p className="li-ans"><small>{L ? "তোমার উত্তর" : "Your answer"}</small>{q.answer || "—"}</p>
                <div className="li-tags">{q.covered.map((c) => <span key={c} className="ok">✓ {c}</span>)}{q.missed.map((c) => <span key={c} className="no">✗ {c}</span>)}</div>
                <p className="li-model"><small>{L ? "শক্তিশালী উত্তর" : "A strong answer"}</small>{q.model}</p>
              </details>
            ))}
          </div>
          <p className="li-foot"><Link to="/jobs">{L ? "জব দেখো →" : "Find jobs →"}</Link> · <Link to="/coach">{L ? "প্রশ্ন ধরে প্র্যাকটিস →" : "Practise question by question →"}</Link></p>
        </section>
      )}
    </div>
  );
}
