import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "../../styles/flight-deck.css";

/**
 * FLIGHT DECK: what to do today, and where you stand.
 *   FlightPlan  a short list that ticks itself from what really happened (emails sent, follow-ups, a tailored CV, a practice)
 *   OrbitMap    today's roles circling the black hole: the closer to the centre, the better the fit. Tap one to open it.
 *   Insights    the funnel from "found" to "offer", and the skills that would open the most of your own matches
 */
const STEP = {
  apply: { ic: "✉️", t: (s) => [`Send ${s.goal} emails`, `${s.goal}টা ইমেইল পাঠাও`], d: (s) => s.title && [`Best one now: ${s.title} · ${s.company}`, `এখন সেরা: ${s.title} · ${s.company}`], go: ["Start", "শুরু করো"] },
  follow: { ic: "⏰", t: () => ["Send today's follow-ups", "আজকের ফলো-আপ পাঠাও"], d: () => ["Many replies come after a reminder", "অনেক উত্তর মনে করিয়ে দেওয়ার পরই আসে"], go: ["Open", "খোলো"] },
  tailor: { ic: "📄", t: () => ["Tailor your CV to one role", "একটা জবের জন্য সিভি সাজাও"], d: (s) => [`For ${s.title}`, `${s.title}-এর জন্য`], go: ["Tailor", "সাজাও"], to: (s) => `/studio?job=${s.job}` },
  practise: { ic: "🎙", t: (s) => (s.soon ? ["Your interview is coming: practise it", "ইন্টারভিউ আসছে: প্র্যাকটিস করো"] : ["Practise one interview", "একটা ইন্টারভিউ প্র্যাকটিস"]),
    d: (s) => [`Mitu asks for ${s.title}`, `মিতু ${s.title}-এর প্রশ্ন করবে`], go: ["Talk", "কথা বলো"], to: (s) => `/interview/live?job=${s.job}` },
};

export function FlightPlan({ L, plan, onApply, onFollow }) {
  if (!plan?.steps?.length) return null;
  const k = L ? 1 : 0;
  const done = plan.steps.filter((s) => s.done).length, all = plan.steps.length;
  return (
    <section className={`fd-plan ${done === all ? "all" : ""}`}>
      <header>
        <div><p className="ap-k">{L ? "আজকের ফ্লাইট প্ল্যান" : "TODAY'S FLIGHT PLAN"}</p>
          <h2>{done === all ? (L ? "আজকের কাজ শেষ। দারুণ! 🌟" : "All done for today. Well flown! 🌟") : (L ? `আর ${all - done}টা কাজ, তারপর আজ ছুটি` : `${all - done} thing${all - done > 1 ? "s" : ""} left, then you're done for today`)}</h2></div>
        <b className="fd-count">{done}<i>/{all}</i></b>
      </header>
      <div className="fd-track" style={{ "--p": done / all }} aria-hidden="true"><i /><span>🦌</span></div>
      <ol>
        {plan.steps.map((s) => {
          const x = STEP[s.k];
          const label = <>{x.go[k]} →</>;
          return (
            <li key={s.k} className={s.done ? "done" : ""}>
              <i className="fd-ic" aria-hidden="true">{s.done ? "✓" : x.ic}</i>
              <div><b>{x.t(s)[k]}{s.goal > 1 && <em>{s.n}/{s.goal}</em>}</b>{x.d(s) && <small>{x.d(s)[k]}</small>}</div>
              {!s.done && (x.to ? <Link className="ap-btn sm" to={x.to(s)}>{label}</Link>
                : <button type="button" className="ap-btn sm gold" onClick={s.k === "apply" ? onApply : onFollow}>{label}</button>)}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function OrbitMap({ L, matches, onOpen }) {
  const [hot, setHot] = useState(null);
  const pts = useMemo(() => {
    const ms = matches.filter((m) => m.status !== "skipped").sort((a, b) => b.score - a.score).slice(0, 14);
    const top = ms[0]?.score || 100, low = ms[ms.length - 1]?.score || 0;
    return ms.map((m, i) => ({ m, ring: ms.length < 2 ? 0 : Math.min(2, Math.floor(((top - m.score) / Math.max(1, top - low)) * 2.99)), a: i * 137.5 }));
  }, [matches]);
  if (pts.length < 2) return null;
  const sel = hot || pts[0].m;
  return (
    <section className="fd-orbit" aria-label={L ? "আজকের জবের ম্যাপ" : "Map of today's roles"}>
      <div className="fd-space">
        <span className="fd-hole" aria-hidden="true"><img src="/logo-icon-256.webp" alt="" width="54" height="54" /></span>
        {[0, 1, 2].map((r) => (
          <div key={r} className={`fd-ring r${r}`}>
            {pts.filter((p) => p.ring === r).map(({ m, a }) => (
              <span key={m.id} className="fd-arm" style={{ "--a": `${a}deg` }}>
                <button type="button" className={`${sel.id === m.id ? "on" : ""} st-${m.status}`} style={{ "--c": m.job.company.color || "#6D28D9" }}
                  onMouseEnter={() => setHot(m)} onFocus={() => setHot(m)} onClick={() => (sel.id === m.id ? onOpen(m) : setHot(m))}
                  aria-label={`${m.job.title}, ${m.job.company.name}, ${m.score}%`}><i>{m.job.company.name[0]}</i></button>
              </span>
            ))}
          </div>
        ))}
      </div>
      <button type="button" className="fd-sel" onClick={() => onOpen(sel)}>
        <b>{sel.score}<i>%</i></b>
        <span><strong>{sel.job.title}</strong><small>{sel.job.company.name} · {sel.job.location}</small></span>
        <em>{L ? "খোলো" : "Open"} →</em>
      </button>
      <p className="fd-note">{L ? "কেন্দ্রের যত কাছে, তোমার সাথে তত বেশি মিল" : "The closer to the centre, the better it fits you"}</p>
    </section>
  );
}

const FUN = { found: ["Found", "পাওয়া"], sent: ["Emailed", "ইমেইল"], opened: ["Opened", "খুলেছে"], heard: ["Replied", "উত্তর"], interview: ["Interview", "ইন্টারভিউ"], offer: ["Offer", "অফার"] };

export function Insights({ L, plan }) {
  if (!plan) return null;
  const k = L ? 1 : 0;
  const top = Math.max(1, plan.funnel[0][1]);
  return (
    <div className="fd-ins">
      <section className="ap-card">
        <h3>{L ? "খোঁজ থেকে অফার" : "From found to offer"}</h3>
        <div className="fd-fun">{plan.funnel.map(([key, n], i) => (
          <div key={key} style={{ "--w": `${Math.max(n ? 7 : 2, (Math.sqrt(n) / Math.sqrt(top)) * 100)}%`, "--i": i }}><span>{FUN[key][k]}</span><i><b /></i><em>{n}</em></div>
        ))}</div>
      </section>
      {plan.gaps.length > 0 && (
        <section className="ap-card">
          <h3>{L ? "এই স্কিলগুলো বেশি দরজা খুলবে" : "Skills that open more doors"}</h3>
          <p className="ap-hint">{L ? "তোমার সাথে মেলা জবগুলো যা চায়, কিন্তু তোমার প্রোফাইলে নেই।" : "What your own matches ask for and your profile doesn't have yet."}</p>
          <ul className="fd-gaps">{plan.gaps.map((g) => (
            <li key={g.name}><b>{g.name}</b><small>{L ? `${g.jobs}টা জব চায়` : `${g.jobs} ${g.jobs > 1 ? "jobs want" : "job wants"} it`}</small><Link to={`/learn?q=${encodeURIComponent(g.name)}`}>{L ? "শেখো" : "Learn"} →</Link></li>))}</ul>
        </section>
      )}
    </div>
  );
}
