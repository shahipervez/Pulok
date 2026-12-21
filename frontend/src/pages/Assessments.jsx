import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import AssessTalk from "../components/AssessTalk";
import { useLang } from "../i18n";
import { confetti, toast } from "../utils";
import "../styles/assessments.css";

/**
 * SKILL ASSESSMENTS
 *   /assessments             — the tracks (ML, GenAI, Data Science, Backend …) with your best badge
 *   /assessments/:key/take   — 12 questions, 15 minutes on the server's clock, by tap, keyboard or voice (AssessTalk), review before submit
 *   /assessments/result/:id  — your score, percentile on a bell curve, topic breakdown, LinkedIn share, answer review
 *   /assessments/r/:code     — the public result people see from LinkedIn
 */
const ord = (n) => `${n}${["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th"}`;
const pctLabel = (p) => (p.value >= 50 ? `Top ${Math.max(1, 100 - p.value)}%` : `${ord(p.value)} percentile`);

/* ================================================================= hub */
export default function Assessments() {
  const [lang] = useLang();
  const L = lang === "bn";
  const { user } = useAuth();
  const [tracks, setTracks] = useState(null);
  const [hist, setHist] = useState([]);
  useEffect(() => {
    api("/api/assessments/skills/").then(setTracks).catch(() => setTracks([]));
    if (user) api("/api/assessments/skills/history/").then(setHist).catch(() => {});
  }, [user]);
  return (
    <div className="as-page">
      <div className="as-bg" aria-hidden="true"><i /><i /></div>
      <header className="as-hero">
        <p className="as-k">{L ? "স্কিল অ্যাসেসমেন্ট" : "SKILL ASSESSMENTS"}</p>
        <h1>{L ? <>প্রমাণ করো। <em>র‍্যাঙ্ক পাও।</em></> : <>Prove it. <em>Get ranked.</em></>}</h1>
        <p className="as-sub">{L ? "১২টা প্রশ্ন, ১৫ মিনিট। স্কোর, সবার মধ্যে তোমার পার্সেন্টাইল, আর লিংকডইনে শেয়ার করার মতো রেজাল্ট কার্ড।"
          : "12 questions, 15 minutes. Get a score, your percentile against everyone who took it, and a result card made for LinkedIn."}</p>
      </header>
      <div className="as-grid">
        {tracks === null ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="as-card skel" />) : tracks.map((t, i) => (
          <Link key={t.key} to={user ? `/assessments/${t.key}/take` : `/login?next=${encodeURIComponent(`/assessments/${t.key}/take`)}`}
            className="as-card" style={{ "--h": t.hue, "--i": i }}>
            <span className="as-emoji">{t.emoji}</span>
            <b>{t.name}</b>
            <p>{t.blurb}</p>
            <div className="as-tags">{t.topics.slice(0, 4).map((x) => <span key={x}>{x}</span>)}</div>
            <footer>
              <small>{t.questions} Q · {t.minutes} min · {t.takers} {L ? "জন দিয়েছে" : t.takers === 1 ? "taker" : "takers"}</small>
              {t.best ? <em className="as-best">{t.best.level} · {t.best.score}</em> : <em className="as-go">{L ? "শুরু →" : "Start →"}</em>}
            </footer>
          </Link>
        ))}
      </div>
      {hist.length > 0 && (
        <section className="as-hist">
          <h2>{L ? "তোমার ফলাফল" : "Your results"}</h2>
          {hist.map((h) => (
            <Link key={h.id} to={`/assessments/result/${h.id}`} className="as-hrow">
              <b>{h.track_name}</b><span>{h.level}</span><em>{h.score}</em><small>{new Date(h.date).toLocaleDateString()}</small>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}

/* ================================================================= taking the test */
export function AssessmentTake() {
  const [lang] = useLang();
  const L = lang === "bn";
  const { key } = useParams();
  const nav = useNavigate();
  const [t, setT] = useState(null);
  const [err, setErr] = useState("");
  const [i, setI] = useState(0);
  const [ans, setAns] = useState({});
  const [left, setLeft] = useState(0);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(-1); // the option Mitu is reading right now
  const sentRef = useRef(false);
  const store = (id) => `sh_as_${id}`;

  useEffect(() => {
    api(`/api/assessments/skills/${key}/start/`, { method: "POST" }).then((r) => {
      let saved = {};
      try { saved = JSON.parse(sessionStorage.getItem(store(r.id))) || {}; } catch { /* private mode */ }
      setT(r); setAns({ ...r.answers, ...saved }); setLeft(r.seconds_left);
    }).catch((x) => setErr(x.message));
  }, [key]);

  const submit = useCallback(async (auto) => {
    if (!t || sentRef.current) return;
    sentRef.current = true;
    setBusy(true);
    try {
      await api(`/api/assessments/skills/attempts/${t.id}/submit/`, { method: "POST", body: { answers: ans } });
      try { sessionStorage.removeItem(store(t.id)); } catch { /* */ }
      if (auto) toast(L ? "সময় শেষ — জমা দেওয়া হয়েছে" : "Time's up — submitted");
      nav(`/assessments/result/${t.id}`, { replace: true });
    } catch (x) { sentRef.current = false; setBusy(false); toast(x.message); }
  }, [t, ans, nav, L]);

  useEffect(() => {
    if (!t) return undefined;
    const end = Date.now() + left * 1000;
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(id); submit(true); }
    }, 1000);
    return () => clearInterval(id);
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (qid, k) => {
    const next = { ...ans, [qid]: k };
    setAns(next);
    try { sessionStorage.setItem(store(t.id), JSON.stringify(next)); } catch { /* */ }
  };

  useEffect(() => { // keyboard: 1–4 choose, ←/→ move
    if (!t || review) return undefined;
    const h = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      const q = t.questions[i];
      if (/^[1-4]$/.test(e.key)) choose(q.id, Number(e.key) - 1);
      if (/^[a-d]$/i.test(e.key) && !e.metaKey && !e.ctrlKey) choose(q.id, "abcd".indexOf(e.key.toLowerCase()));
      if (e.key === "ArrowRight" || e.key === "Enter") setI((x) => (x < t.questions.length - 1 ? x + 1 : (setReview(true), x)));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    addEventListener("keydown", h);
    return () => removeEventListener("keydown", h);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <div className="as-page"><div className="as-msg"><p>{err}</p><Link to="/assessments">← {L ? "সব অ্যাসেসমেন্ট" : "All assessments"}</Link></div></div>;
  if (!t) return <div className="as-page"><div className="as-msg"><div className="as-spin" /></div></div>;
  const q = t.questions[i];
  const done = t.questions.filter((x) => ans[x.id] !== undefined && ans[x.id] !== null).length;
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className="as-page take" style={{ "--h": t.hue }}>
      <div className="as-bg" aria-hidden="true"><i /><i /></div>
      <header className="as-bar">
        <span className="as-emoji sm">{t.emoji}</span><b>{t.track_name}</b>
        <div className="as-dots">{t.questions.map((x, k) => (
          <button key={x.id} type="button" aria-label={`${L ? "প্রশ্ন" : "Question"} ${k + 1}`} onClick={() => { setReview(false); setI(k); }}
            className={`as-dot ${k === i && !review ? "on" : ""} ${ans[x.id] != null ? "done" : ""}`} />))}</div>
        <span className={`as-timer ${left < 60 ? "low" : ""}`}>⏱ {mm}</span>
      </header>
      {t.voice && (
        <div className="at-wrap"><AssessTalk L={L} script={t.voice} q={q} i={i} total={t.questions.length} review={review} onReading={setReading}
          onPick={(k) => choose(q.id, k)} onNext={() => (i < t.questions.length - 1 ? setI(i + 1) : setReview(true))}
          onBack={() => (review ? setReview(false) : setI(Math.max(0, i - 1)))} onSubmit={() => submit(false)} /></div>
      )}
      {!review ? (
        <section className="as-q" key={q.id}>
          <p className="as-meta">{L ? "প্রশ্ন" : "Question"} {i + 1}/{t.questions.length} · {q.topic} · {"●".repeat(q.difficulty)}{"○".repeat(3 - q.difficulty)}</p>
          <h2>{q.text}</h2>
          <div className="as-opts">{q.options.map((o, k) => (
            <button key={k} type="button" className={`${ans[q.id] === k ? "on" : ""} ${reading === k ? "say" : ""}`} onClick={() => choose(q.id, k)}>
              <i>{"ABCD"[k]}</i><span>{o}</span></button>))}</div>
          <div className="as-nav">
            <button type="button" className="as-ghost" disabled={i === 0} onClick={() => setI(i - 1)}>← {L ? "আগের" : "Back"}</button>
            {i < t.questions.length - 1
              ? <button type="button" className="as-next" onClick={() => setI(i + 1)}>{L ? "পরের" : "Next"} →</button>
              : <button type="button" className="as-next" onClick={() => setReview(true)}>{L ? "রিভিউ" : "Review"} →</button>}
          </div>
          <small className="as-hint">{L ? "কীবোর্ড: A–D বা ১–৪ বেছে নাও, ← → সরাও" : "Keyboard: A–D or 1–4 to choose, ← → to move"}</small>
        </section>
      ) : (
        <section className="as-q">
          <h2>{L ? "জমা দেওয়ার আগে দেখে নাও" : "Ready to submit?"}</h2>
          <p className="as-sub">{done}/{t.questions.length} {L ? "টার উত্তর দিয়েছ।" : "answered."} {done < t.questions.length && (L ? "উত্তর না দেওয়া প্রশ্ন ভুল ধরা হবে।" : "Unanswered questions count as wrong.")}</p>
          <div className="as-revgrid">{t.questions.map((x, k) => (
            <button key={x.id} type="button" className={ans[x.id] != null ? "done" : ""} onClick={() => { setReview(false); setI(k); }}>
              <b>{k + 1}</b><span>{x.topic}</span></button>))}</div>
          <div className="as-nav">
            <button type="button" className="as-ghost" onClick={() => setReview(false)}>← {L ? "ফিরে যাও" : "Keep checking"}</button>
            <button type="button" className="as-next" disabled={busy} onClick={() => submit(false)}>{busy ? "…" : (L ? "জমা দাও ✓" : "Submit ✓")}</button>
          </div>
        </section>
      )}
    </div>
  );
}

/* ================================================================= result pieces */
function Curve({ pct, score, L }) {
  // a bell curve with your position marked — x = percentile
  const W = 600, H = 170, pts = [];
  for (let k = 0; k <= 60; k++) {
    const x = k / 60, z = (x - 0.5) * 6;
    pts.push([x * W, H - 18 - Math.exp(-z * z / 2) * (H - 40)]);
  }
  const path = "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L");
  const px = (pct.value / 100) * W;
  const cut = pts.filter((p) => p[0] <= px);
  const area = cut.length ? `M0,${H - 18}L` + cut.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L") + `L${px.toFixed(1)},${H - 18}Z` : "";
  return (
    <figure className="as-curve">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${pctLabel(pct)}`}>
        <defs><linearGradient id="asg" x1="0" x2="1"><stop offset="0" stopColor="hsl(var(--h) 95% 70%)" stopOpacity=".15" />
          <stop offset="1" stopColor="hsl(calc(var(--h) + 60) 95% 68%)" stopOpacity=".55" /></linearGradient></defs>
        <path d={area} fill="url(#asg)" />
        <path d={path} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="2" />
        <line x1={px} x2={px} y1="10" y2={H - 18} stroke="hsl(calc(var(--h) + 60) 95% 72%)" strokeWidth="3" />
        <circle cx={px} cy="12" r="7" fill="hsl(calc(var(--h) + 60) 95% 72%)" />
        <line x1="0" x2={W} y1={H - 18} y2={H - 18} stroke="rgba(255,255,255,.15)" />
      </svg>
      <figcaption>
        <b>{pctLabel(pct)}</b>
        <span>{pct.basis === "live"
          ? (L ? `${pct.takers} জনের মধ্যে — তুমি ${pct.value}% এর চেয়ে বেশি পেয়েছ` : `You scored higher than ${pct.value}% of ${pct.takers - 1} other takers`)
          : (L ? `আনুমানিক — সাধারণ ফ্রেশারের তুলনায় (${score} স্কোরে)। ৩০ জন দিলে আসল পার্সেন্টাইল দেখাবে।`
            : `Estimated against a typical fresher — becomes live once 30 people take this track (${pct.takers} so far).`)}</span>
      </figcaption>
    </figure>
  );
}

function Ring({ value }) {
  const r = 70, c = 2 * Math.PI * r;
  return (
    <svg className="as-ring" viewBox="0 0 180 180" aria-hidden="true">
      <circle cx="90" cy="90" r={r} className="bg" />
      <circle cx="90" cy="90" r={r} className="fg" style={{ strokeDasharray: c, strokeDashoffset: c * (1 - value / 100) }} />
      <text x="90" y="98" textAnchor="middle">{value}</text>
    </svg>
  );
}

function ResultCard({ r, L }) {
  return (
    <div className="as-result">
      <Ring value={r.score} />
      <div>
        <p className="as-k">{r.emoji} {r.track_name}</p>
        <h1>{r.level}</h1>
        <p className="as-sub">{r.correct}/{r.total} {L ? "সঠিক" : "correct"} · {new Date(r.date).toLocaleDateString()}{r.name ? ` · ${r.name}` : ""}</p>
      </div>
    </div>
  );
}

function Topics({ topics, L }) {
  return (
    <div className="as-card2"><h3>{L ? "টপিক অনুযায়ী" : "By topic"}</h3>
      {topics.map((x) => (
        <div key={x.topic} className="as-tbar" style={{ "--p": `${x.pct}%` }}>
          <span>{x.topic}</span><em>{x.correct}/{x.total}</em><i><b /></i>
        </div>
      ))}
    </div>
  );
}

/* ================================================================= my result */
export function AssessmentResult() {
  const [lang] = useLang();
  const L = lang === "bn";
  const { id } = useParams();
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api(`/api/assessments/skills/attempts/${id}/`).then((d) => { setR(d); if (d.score >= 70) confetti(); }).catch((x) => setErr(x.message));
  }, [id]);
  if (err) return <div className="as-page"><div className="as-msg"><p>{err}</p><Link to="/assessments">← {L ? "সব অ্যাসেসমেন্ট" : "All assessments"}</Link></div></div>;
  if (!r) return <div className="as-page"><div className="as-msg"><div className="as-spin" /></div></div>;

  const post = `I just completed the ${r.track_name} skill assessment on Sonarhorin — ${r.score}/100 (${r.level}), ${pctLabel(r.percentile)}${r.percentile.basis === "live" ? " of everyone who took it" : ""}.\n\nNext up: ${r.topics[0]?.topic || "keep learning"}. 🚀\n\n#Sonarhorin #${r.track_name.replace(/[^A-Za-z]/g, "")} #CareerGrowth`;
  const d = new Date(r.date);
  const addUrl = r.certificate ? "https://www.linkedin.com/profile/add?" + new URLSearchParams({
    startTask: "CERTIFICATION_NAME", name: `${r.track_name} — Skill Assessment (${r.level})`, organizationName: "Sonarhorin",
    issueYear: String(d.getFullYear()), issueMonth: String(d.getMonth() + 1), certUrl: r.verify_url || "", certId: r.certificate,
  }).toString() : null;
  const shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(r.share_url)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(post); toast(L ? "পোস্ট কপি হয়েছে — লিংকডইনে পেস্ট করো" : "Post copied — paste it on LinkedIn"); }
    catch { window.prompt("Copy:", post); }
  };
  const togglePublic = async () => {
    try { const x = await api(`/api/assessments/skills/attempts/${id}/`, { method: "PATCH", body: { public: !r.public } }); setR({ ...r, public: x.public }); }
    catch (x) { toast(x.message); }
  };
  const imgUrl = `/api/assessments/skills/r/${r.code}/image.png`;

  return (
    <div className="as-page" style={{ "--h": r.hue }}>
      <div className="as-bg" aria-hidden="true"><i /><i /></div>
      <p className="as-crumb"><Link to="/assessments">← {L ? "সব অ্যাসেসমেন্ট" : "All assessments"}</Link></p>
      <ResultCard r={r} L={L} />
      <Curve pct={r.percentile} score={r.score} L={L} />

      <div className="as-two">
        <div className="as-card2 as-share">
          <h3>{L ? "লিংকডইনে শেয়ার করো" : "Share it on LinkedIn"}</h3>
          {r.public && <img src={imgUrl} alt={L ? "রেজাল্ট কার্ড" : "Result card"} className="as-preview" loading="lazy" />}
          {r.public ? (
            <div className="as-sharebtns">
              <a className="as-li" href={shareUrl} target="_blank" rel="noopener noreferrer"><b>in</b>{L ? "লিংকডইনে পোস্ট করো" : "Post on LinkedIn"}</a>
              <button type="button" className="as-ghost" onClick={copy}>{L ? "পোস্টের লেখা কপি" : "Copy post text"}</button>
              <a className="as-ghost" href={imgUrl} download={`sonarhorin-${r.track}-${r.score}.png`}>{L ? "ছবি ডাউনলোড" : "Download image"}</a>
              {addUrl && <a className="as-ghost" href={addUrl} target="_blank" rel="noopener noreferrer">＋ {L ? "প্রোফাইলে সার্টিফিকেট যোগ করো" : "Add to LinkedIn profile"}</a>}
            </div>
          ) : <p className="as-sub">{L ? "রেজাল্ট এখন প্রাইভেট — শেয়ার করতে পাবলিক করো।" : "This result is private — make it public to share it."}</p>}
          <label className="as-public"><input type="checkbox" checked={r.public} onChange={togglePublic} />
            {L ? "পাবলিক লিংক চালু (নাম, স্কোর, পার্সেন্টাইল দেখাবে — উত্তর নয়)" : "Public link on (shows your name, score and percentile — never your answers)"}</label>
          {r.certificate && <p className="as-cert">🎓 {L ? "সার্টিফিকেট" : "Certificate"} <Link to={`/verify/${r.certificate}`}>{r.certificate}</Link></p>}
        </div>
        <div>
          <Topics topics={r.topics} L={L} />
          <div className="as-card2 as-next2">
            <h3>{L ? "এরপর" : "What next"}</h3>
            <Link to={`/learn/${r.roadmap}`}>📚 {L ? "দুর্বল টপিকগুলো শেখো — রোডম্যাপ" : "Fill the gaps — open the roadmap"} →</Link>
            <Link to={`/interview/live?role=${encodeURIComponent(r.track_name)}`}>🎙 {L ? "লাইভ মক ইন্টারভিউ দাও" : "Take a live mock interview"} →</Link>
            <Link to="/jobs">💼 {L ? "জব দেখো" : "Find jobs"} →</Link>
          </div>
        </div>
      </div>

      <div className="as-card2">
        <h3>{L ? "উত্তর রিভিউ" : "Review your answers"}</h3>
        {r.review.map((q, k) => {
          const ok = q.chosen === q.answer;
          return (
            <details key={q.id} className={`as-rv ${ok ? "ok" : "no"}`}>
              <summary><i>{ok ? "✓" : "✗"}</i><span>{k + 1}. {q.text}</span></summary>
              <ul>{q.options.map((o, j) => <li key={j} className={j === q.answer ? "right" : j === q.chosen ? "wrong" : ""}>{o}</li>)}</ul>
              <p>{q.why}</p>
            </details>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================= public result */
export function AssessmentPublic() {
  const [lang] = useLang();
  const L = lang === "bn";
  const { code } = useParams();
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { api(`/api/assessments/skills/r/${code}/`).then(setR).catch((x) => setErr(x.message)); }, [code]);
  if (err) return <div className="as-page"><div className="as-msg"><p>{L ? "এই রেজাল্ট পাওয়া যায়নি বা প্রাইভেট।" : "This result doesn't exist or is private."}</p><Link to="/assessments">{L ? "অ্যাসেসমেন্ট দাও →" : "Take an assessment →"}</Link></div></div>;
  if (!r) return <div className="as-page"><div className="as-msg"><div className="as-spin" /></div></div>;
  return (
    <div className="as-page" style={{ "--h": r.hue }}>
      <div className="as-bg" aria-hidden="true"><i /><i /></div>
      <p className="as-k as-center">{L ? "যাচাইকৃত স্কিল রেজাল্ট" : "VERIFIED SKILL RESULT"}</p>
      <ResultCard r={r} L={L} />
      <Curve pct={r.percentile} score={r.score} L={L} />
      <div className="as-two">
        <Topics topics={r.topics} L={L} />
        <div className="as-card2 as-next2">
          <h3>{L ? "তুমিও দাও" : "Your turn"}</h3>
          <p className="as-sub">{L ? "১৫ মিনিটে নিজের স্কিল যাচাই করো, দেখো তুমি কোথায় দাঁড়িয়ে।" : "Check your own skills in 15 minutes and see where you stand."}</p>
          <Link to={`/assessments/${r.track}/take`}>{r.emoji} {L ? `${r.track_name} অ্যাসেসমেন্ট দাও` : `Take the ${r.track_name} assessment`} →</Link>
          {r.certificate && <Link to={`/verify/${r.certificate}`}>🎓 {L ? "সার্টিফিকেট যাচাই" : "Verify certificate"} {r.certificate} →</Link>}
        </div>
      </div>
    </div>
  );
}
