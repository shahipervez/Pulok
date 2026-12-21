import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLang } from "../i18n";
import { toast } from "../utils";
import DocDrawer from "../components/learning/DocDrawer";
import Md from "../components/learning/Md";
import RoadmapGraph from "../components/learning/RoadmapGraph";
import "../styles/learning.css";

/**
 * LEARNING HUB — ask the guide ("I want to become a Product Manager") and watch the roadmap build itself beside the
 * chat; shape it by talking, save it, or open any of the curated pathways / your own roadmaps.
 */
const KEY = "sh_learn_chat";
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } };

export default function Learn() {
  const [lang] = useLang();
  const L = lang === "bn";
  const { user } = useAuth();
  const nav = useNavigate();
  const saved = load();
  const [msgs, setMsgs] = useState(saved?.msgs || []);
  const [rm, setRm] = useState(saved?.rm || null);
  const [sugg, setSugg] = useState(saved?.sugg || []);
  const [text, setText] = useState(() => { const q = new URLSearchParams(location.search).get("q"); return q ? `Roadmap for ${q}` : ""; }); // from Autopilot's skill gaps
  const [busy, setBusy] = useState(false);
  const [paths, setPaths] = useState(null);
  const [mine, setMine] = useState(null);
  const [open, setOpen] = useState(null);
  const boxRef = useRef(null);

  useEffect(() => {
    api("/api/learning/roadmaps/").then(setPaths).catch(() => setPaths([]));
    if (user) api("/api/learning/mine/").then(setMine).catch(() => {});
  }, [user]);
  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ msgs: msgs.slice(-30), rm, sugg })); } catch { /* private mode */ }
    const el = boxRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs, rm, sugg]);

  const send = async (m) => {
    const message = (m ?? text).trim();
    if (!message || busy) return;
    if (/^save this roadmap$/i.test(message)) { save(); return; }
    setText("");
    setMsgs((x) => [...x, { role: "you", text: message }]);
    setBusy(true);
    try {
      const r = await api("/api/learning/chat/", { method: "POST", body: { message, context: { roadmap: rm } } });
      setMsgs((x) => [...x, { role: "guide", text: r.reply, built: r.roadmap && JSON.stringify(r.roadmap) !== JSON.stringify(rm) }]);
      setRm(r.roadmap || null);
      setSugg(r.suggestions || []);
      if (r.focus) setOpen({ id: r.focus, title: "", hours: 0, ...findNode(r.roadmap, r.focus) });
    } catch (x) { toast(x.message); }
    setBusy(false);
  };

  const save = async () => {
    if (!rm) return;
    if (!user) { nav(`/login?next=${encodeURIComponent("/learn")}`); return; }
    try {
      const r = await api("/api/learning/mine/", { method: "POST", body: { ...rm, title: rm.title } });
      toast(L ? "রোডম্যাপ সেভ হয়েছে ✓" : "Roadmap saved ✓");
      nav(`/learn/my/${r.id}`);
    } catch (x) { toast(x.message); }
  };
  const reset = () => { setMsgs([]); setRm(null); setSugg([]); };

  const starters = ["I want to become a Product Manager", "I want to become a Machine Learning Engineer", "Roadmap for Data Analyst", "How do I become a UI/UX Designer?"];

  return (
    <div className="lx-page">
      <div className="lx-cosmos" aria-hidden="true"><i /><i /><i /></div>
      <header className="lx-hero">
        <p className="lx-k">{L ? "লার্নিং" : "LEARNING"}</p>
        <h1>{L ? <>যা হতে চাও, <em>তার পথ</em> — ধাপে ধাপে।</> : <>Become anything. <em>Step by step.</em></>}</h1>
        <p className="lx-sub">{L ? "লেখো কী হতে চাও — গাইড তোমার রোডম্যাপ বানিয়ে দেবে, প্রতিটা ধাপের ডকুমেন্টেশনসহ। তারপর বলো কী জানো, কত সময় আছে।"
          : "Tell the guide what you want to become. It builds your roadmap with documentation for every step — then shapes it to what you know and the time you have."}</p>
      </header>

      <section className={`lx-studio ${rm ? "has-map" : ""}`}>
        <div className="lx-chat">
          <div className="lx-msgs" aria-live="polite" ref={boxRef}>
            {msgs.length === 0 && (
              <div className="lx-hello">
                <span className="lx-orb" aria-hidden="true" />
                <p>{L ? "হাই! কী হতে চাও?" : "Hi! What do you want to become?"}</p>
                <div className="lx-sugg">{starters.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}</div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`lx-msg ${m.role}`}>
                {m.role === "guide" && <span className="lx-av" aria-hidden="true" />}
                <div className="lx-bubble">{m.role === "guide" ? <Md text={m.text} /> : m.text}
                  {m.built && <small className="lx-built">✦ {L ? "রোডম্যাপ আপডেট হয়েছে →" : "Roadmap updated →"}</small>}</div>
              </div>
            ))}
            {busy && <div className="lx-msg guide"><span className="lx-av" aria-hidden="true" /><div className="lx-bubble lx-typing"><i /><i /><i /></div></div>}
          </div>
          {sugg.length > 0 && msgs.length > 0 && (
            <div className="lx-sugg inline">{sugg.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}</div>
          )}
          <form className="lx-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
              placeholder={rm ? (L ? "যেমন: আমি Python জানি · সপ্তাহে ১০ ঘণ্টা · Docker কী?" : "e.g. I already know Python · 10 hours a week · what is Docker?")
                : (L ? "যেমন: I want to become a Product Manager" : "e.g. I want to become a Product Manager")} />
            <button type="submit" disabled={busy || !text.trim()} aria-label={L ? "পাঠাও" : "Send"}>↑</button>
          </form>
          {msgs.length > 0 && <button type="button" className="lx-reset" onClick={reset}>{L ? "নতুন করে শুরু" : "Start over"}</button>}
        </div>

        {rm && (
          <aside className="lx-map" style={{ "--h": rm.hue || 270 }}>
            <div className="lx-map-head">
              <span className="lx-emoji">{rm.emoji || "✨"}</span>
              <div><b>{rm.title}</b><small>{rm.count} {L ? "ধাপ" : "steps"} · ~{rm.hours}h{rm.plan ? ` · ${rm.plan.weeks} ${L ? "সপ্তাহ" : "weeks"}` : ""}</small></div>
              <button type="button" className="lx-save" onClick={save}>{user ? (L ? "সেভ করো" : "Save") : (L ? "লগইন করে সেভ" : "Sign in to save")}</button>
            </div>
            {rm.plan && (
              <details className="lx-plan"><summary>{L ? "সপ্তাহ-ভিত্তিক প্ল্যান" : "Week-by-week plan"} · {rm.plan.hours_per_week}h/{L ? "সপ্তাহ" : "week"}</summary>
                <ol>{rm.plan.steps.map((p) => <li key={p.id}><b>{p.weeks}</b>{p.title}</li>)}</ol></details>
            )}
            <RoadmapGraph sections={rm.sections} hue={rm.hue} L={L} onOpen={setOpen} active={open?.id} />
          </aside>
        )}
      </section>

      {user && mine && (mine.mine.length > 0 || mine.started.length > 0) && (
        <section className="lx-block">
          <h2>{L ? "তোমার রোডম্যাপ" : "Your roadmaps"}</h2>
          <div className="lx-cards">
            {mine.mine.map((m) => {
              const done = Object.values(m.progress || {}).filter((v) => v === "done" || v === "skip").length;
              return <Card key={`m${m.id}`} to={`/learn/my/${m.id}`} r={m} meta={`${done}/${m.count} ${L ? "শেষ" : "done"}`} />;
            })}
            {mine.started.filter((s) => !mine.mine.some((m) => m.source === s.slug)).map((s) => (
              <Card key={s.slug} to={`/learn/${s.slug}`} r={s} meta={`${s.done}/${s.count} ${L ? "শেষ" : "done"}`} />))}
          </div>
        </section>
      )}

      <section className="lx-block">
        <div className="lx-block-head">
          <h2>{L ? "সব পাথওয়ে" : "All pathways"}</h2>
          <Link to={user ? "/learn/new" : "/login?next=%2Flearn%2Fnew"} className="lx-new">＋ {L ? "নিজের রোডম্যাপ বানাও" : "Build your own roadmap"}</Link>
        </div>
        <div className="lx-cards">
          {paths === null ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="lx-card skel" />)
            : paths.map((p) => <Card key={p.slug} to={`/learn/${p.slug}`} r={p} meta={`${p.count} ${L ? "ধাপ" : "steps"} · ~${p.hours}h`} />)}
        </div>
      </section>

      {open && <DocDrawer node={open} L={L} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Card({ to, r, meta }) {
  return (
    <Link to={to} className="lx-card" style={{ "--h": r.hue ?? 270 }}>
      <span className="lx-emoji">{r.emoji || "✨"}</span>
      <b>{r.title}</b>
      {r.summary && <p>{r.summary}</p>}
      <small>{meta}</small>
    </Link>
  );
}

function findNode(rm, id) {
  for (const s of rm?.sections || []) for (const n of s.nodes) if (n.id === id) return n;
  return {};
}
