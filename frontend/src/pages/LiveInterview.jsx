import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { speak, toast, voicesReady } from "../utils";
import { ScoreRing } from "../components/career/kit";
import "../styles/live-interview.css";

/**
 * LIVE INTERVIEW ROOM — Mitu interviews you out loud for one job.
 *   Mitu speaks (the orb breathes with her words, subtitles underneath) → the mic opens by itself → your words appear
 *   live → a few seconds of silence (or "I'm done") sends the answer → Mitu reacts, may ask a follow-up, asks the
 *   next question → at the end she SAYS your score, then the full report appears.
 * Speech is the browser's own (Web Speech API: Chrome / Edge); anywhere else you can type the answers.
 */
const ROLES = ["Machine Learning Engineer", "Data Scientist", "Data Analyst", "Backend Developer", "Frontend Developer",
  "Software Engineer", "Product Manager", "UI/UX Designer", "Marketing Executive", "Sales Officer", "Accountant",
  "HR Executive", "Electrical Engineer", "Management Trainee"];
const SILENCE_MS = 3800;
const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

function useMicLevel(active) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!active || !navigator.mediaDevices?.getUserMedia) return undefined;
    let stream, ctx, raf, dead = false;
    navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
      if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const loop = () => {
        an.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        setLevel(Math.min(1, sum / buf.length / 70));
        raf = requestAnimationFrame(loop);
      };
      loop();
    }).catch(() => {});
    return () => { dead = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.(); setLevel(0); };
  }, [active]);
  return level;
}

function Orb({ mode, level, pulse }) {
  const s = mode === "listening" ? 1 + level * 0.35 : mode === "speaking" ? 1.04 + pulse * 0.06 : 1;
  return (
    <div className={`li-orb ${mode}`} style={{ "--s": s }} aria-hidden="true">
      <i className="li-ring r1" /><i className="li-ring r2" /><i className="li-ring r3" />
      <div className="li-core"><span className="li-swirl" /><span className="li-swirl b" /><b className="li-glint" /></div>
    </div>
  );
}

export default function LiveInterview() {
  const { lang } = useLang();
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
  const [pulse, setPulse] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [history, setHistory] = useState([]);
  const [past, setPast] = useState([]);
  const level = useMicLevel(mode === "listening" && !typing);

  const recRef = useRef(null);
  const speechRef = useRef(null);
  const silenceRef = useRef(null);
  const startedRef = useRef(0);
  const finalRef = useRef("");
  const stRef = useRef(null);
  const listeningRef = useRef(false);
  const typingRef = useRef(typing);
  const interimRef = useRef("");
  stRef.current = st;
  typingRef.current = typing;

  useEffect(() => {
    if (jobId) api(`/api/jobs/${jobId}/`).then(setJob).catch(() => {});
    api("/api/interviews/live/").then(setPast).catch(() => {});
    voicesReady();
    return () => { stopListening(); speechRef.current?.cancel(); window.speechSynthesis?.cancel(); };
  }, [jobId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // interview clock
    if (!st || st.status !== "active") return undefined;
    const t0 = Date.now() - elapsed * 1000;
    const id = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [st?.id, st?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ voice out
  const say = (text, then) => {
    setMode("speaking");
    setCaption(text);
    speechRef.current?.cancel();
    speechRef.current = speak(text, {
      rate: 1.0, pitch: 1.05,
      onword: () => { setPulse(1); setTimeout(() => setPulse(0), 140); },
      onend: () => then && then(),
    });
  };

  // ------------------------------------------------------------ voice in
  const stopListening = () => {
    listeningRef.current = false;
    clearTimeout(silenceRef.current);
    try { recRef.current?.stop(); } catch { /* already stopped */ }
    recRef.current = null;
  };

  const listen = () => {
    finalRef.current = ""; interimRef.current = ""; setHeard(""); setInterim(""); setTyped("");
    startedRef.current = Date.now();
    setMode("listening");
    if (!SR || typingRef.current) return;
    listeningRef.current = true;
    const boot = () => {
      if (!listeningRef.current) return;
      const r = new SR();
      r.lang = "en-US";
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
        const words = (finalRef.current + mid).trim().split(/\s+/).filter(Boolean).length;
        if (words >= 4) silenceRef.current = setTimeout(() => submitRef.current(), SILENCE_MS);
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
    setMode("thinking");
    try {
      const r = await api("/api/interviews/live/", { method: "POST", body });
      setSt(r); setHistory([]); setElapsed(0);
      window.scrollTo({ top: 0, behavior: "smooth" });
      say(r.say, listen);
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
      setHistory((h) => [...h, { q: cur.question.text, a: text, last: r.last }]);
      setSt(r);
      if (r.status === "done") { say(r.say, () => setMode("done")); }
      else say(r.say, listen);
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
      say(r.say, () => setMode("done"));
    } catch (x) { toast(x.message); }
  };

  const skipVoice = () => { speechRef.current?.cancel(); window.speechSynthesis?.cancel(); if (st?.status === "done") setMode("done"); else listen(); };

  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  const title = job?.title || role || "";
  const rep = st?.report;

  // ------------------------------------------------------------ lobby
  if (!st) {
    return (
      <div className="li-page">
        <div className="li-stars" aria-hidden="true" />
        <section className="li-lobby">
          <Orb mode="idle" level={0} pulse={0} />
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
          <p className="li-note">{SR ? (L ? "মাইক ব্যবহার হবে — অনুমতি চাইলে Allow দাও। হেডফোন ভালো।" : "Uses your mic — allow it when asked. Headphones help.")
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
    <div className={`li-page ${mode}`}>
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
          <Orb mode={mode} level={level} pulse={pulse} />
          <p className="li-state">{mode === "speaking" ? (L ? "মিতু বলছে…" : "Mitu is speaking…") : mode === "listening" ? (L ? "শুনছি — বলো" : "Listening — go ahead")
            : mode === "thinking" ? (L ? "ভাবছে…" : "Thinking…") : ""}</p>
          <p className="li-caption" aria-live="polite">{caption}</p>
          {mode === "speaking" && <button type="button" className="li-skip" onClick={skipVoice}>{L ? "স্কিপ ⏭" : "Skip ⏭"}</button>}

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
              {!typing && <small className="li-hint">{L ? "চুপ থাকলে কয়েক সেকেন্ড পর উত্তর নিজে পাঠানো হবে" : "A few seconds of silence sends your answer"}</small>}
            </div>
          )}
          {history.length > 0 && history[history.length - 1].last && mode !== "listening" && (
            <p className="li-last">{L ? "আগের উত্তরে ছুঁয়েছ:" : "Last answer touched:"} {history[history.length - 1].last.covered.join(" · ") || "—"}</p>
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
                <button type="button" className="li-ghost" onClick={() => say(rep.spoken, () => setMode("done"))}>🔊 {L ? "আবার শোনো" : "Hear it again"}</button>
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
