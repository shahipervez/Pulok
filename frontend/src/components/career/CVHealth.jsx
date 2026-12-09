import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { toast } from "../../utils";
import { ScoreRing } from "./kit";
import "../../styles/cv-health.css";

/**
 * CV HEALTH — the first thing in CV Studio.
 *   upload / re-score → animated score, the apply lock (unlocked at the minimum score), what each part scored,
 *   every weak line rewritten as a strong statement (copy with one tap), a truthful summary line, top fixes.
 * Nothing is invented: bracketed "[add the real result …]" slots ask for the person's own numbers.
 */
export default function CVHealth({ L }) {
  const [cv, setCv] = useState(undefined); // undefined = loading, null = none yet
  const [gate, setGate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState("");
  const [prev, setPrev] = useState(0);
  const fileRef = useRef(null);

  const loadGate = () => api("/api/jobs/cv-gate/").then(setGate).catch(() => {});
  useEffect(() => {
    api("/api/cv/analyses/").then((l) => { const list = l?.results || l || []; setCv(list[0] || null); if (list[0]) setRole(list[0].target_role || ""); })
      .catch(() => setCv(null));
    loadGate();
  }, []);

  const upload = async (f) => {
    if (!f) return;
    const form = new FormData();
    form.append("file", f);
    if (role.trim()) form.append("target_role", role.trim());
    setBusy(true);
    setPrev(cv?.score || 0);
    try {
      const [r] = await Promise.all([api("/api/cv/analyze/", { method: "POST", form }), new Promise((ok) => setTimeout(ok, 1400))]);
      setCv(r);
      loadGate();
      toast(L ? "সিভি স্কোর হয়েছে ✓" : "CV scored ✓");
    } catch (x) { toast(x.message); }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast(L ? "কপি হয়েছে — সিভিতে বসাও, [ ] অংশে নিজের আসল সংখ্যা দাও" : "Copied — paste it into your CV and fill the [ ] with your real number"); }
    catch { window.prompt(L ? "কপি করো:" : "Copy:", text); }
  };

  const r = cv?.report || {};
  const need = gate?.min ?? 60;
  const ok = gate?.ok;
  const rewrites = r.rewrites || [];

  return (
    <section className="ch" aria-label={L ? "সিভি হেলথ" : "CV health"}>
      <div className="ch-glow" aria-hidden="true" />
      <header className="ch-head">
        <p className="ch-k">{L ? "ধাপ ০ · সিভি হেলথ" : "STEP 0 · CV HEALTH"}</p>
        <h2 className={L ? "bn" : ""}>{L ? <>আগে সিভিটা <em>শক্ত</em> করো।</> : <>First, make your CV <em>hit hard.</em></>}</h2>
        <p className="ch-sub">{L ? `${need}/১০০ স্কোর না হলে আবেদন খুলবে না — দুর্বল সিভি কেউ পড়ার আগেই বাদ পড়ে।`
          : `Applying unlocks at ${need}/100 — a weak CV is rejected before anyone reads it.`}</p>
      </header>

      <div className="ch-grid">
        {/* score + lock */}
        <div className="chx-card ch-score">
          {cv === undefined ? <div className="ch-skel" /> : cv ? (
            <>
              <ScoreRing value={cv.score} from={prev} size={168} label={L ? "স্কোর" : "score"} sub={r.verdict} />
              <div className={`ch-lock ${ok ? "open" : ""}`}>
                <i aria-hidden="true">{ok ? "🔓" : "🔒"}</i>
                <span><b>{ok ? (L ? "আবেদন খোলা" : "Apply unlocked") : (L ? "আবেদন বন্ধ" : "Apply locked")}</b>
                  <small>{ok ? (L ? "এখন যেকোনো জবে আবেদন করতে পারবে" : "You can apply to any job now")
                    : (L ? `আরও ${need - cv.score} পয়েন্ট দরকার` : `${need - cv.score} more points to go`)}</small></span>
              </div>
              <p className="ch-file">📄 {cv.original_name}</p>
            </>
          ) : (
            <div className="ch-empty"><span aria-hidden="true">📄</span><b>{L ? "এখনো কোনো সিভি নেই" : "No CV yet"}</b>
              <small>{L ? "আপলোড করো — ৫ সেকেন্ডে স্কোর" : "Upload one — scored in 5 seconds"}</small></div>
          )}
          <label className="ch-role">
            <span>{L ? "যে রোলের জন্য (ঐচ্ছিক)" : "Target role (optional)"}</span>
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder={L ? "যেমন: Software Engineer" : "e.g. Software Engineer"} />
          </label>
          <button type="button" className="ch-upload" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? (L ? "পড়ছি ও স্কোর করছি…" : "Reading & scoring…") : cv ? (L ? "নতুন সংস্করণ আপলোড করো ↻" : "Upload new version ↻") : (L ? "সিভি আপলোড করো ↑" : "Upload CV ↑")}
          </button>
          <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.txt" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </div>

        {/* breakdown */}
        <div className="chx-card ch-break">
          <h3>{L ? "কোথায় কত পেলে" : "Where the points went"}</h3>
          {(r.breakdown || []).length ? r.breakdown.map((b) => {
            const pct = Math.round((b.earned / Math.max(1, b.possible)) * 100);
            return (
              <div key={b.name} className="ch-bar" style={{ "--p": `${pct}%` }}>
                <span>{b.name}</span><em>{b.earned}/{b.possible}</em><i><b /></i>
              </div>
            );
          }) : <p className="ch-dim">{L ? "সিভি আপলোড করলে এখানে ভাগে ভাগে স্কোর দেখাবে।" : "Upload a CV to see the score part by part."}</p>}
          {r.keywords?.missing?.length > 0 && (
            <div className="ch-miss"><small>{L ? "রোলের যে কিওয়ার্ড নেই:" : "Role keywords missing:"}</small>
              <div>{r.keywords.missing.slice(0, 8).map((k) => <span key={k}>{k}</span>)}</div></div>
          )}
        </div>
      </div>

      {/* weak → strong */}
      {cv && (
        <div className="chx-card ch-rw">
          <h3>{L ? "দুর্বল লাইন → শক্তিশালী স্টেটমেন্ট" : "Weak line → strong statement"}<small>{rewrites.length}</small></h3>
          <p className="ch-dim">{L ? "আমরা কোনো সংখ্যা বানাই না — [ ] অংশে নিজের আসল ফলাফল লেখো।" : "We never invent numbers — fill each [ ] with your own real result."}</p>
          {r.summary_suggestion && (
            <div className="ch-sum"><span>{L ? "সামারি লাইন" : "Summary line"}</span><p>{r.summary_suggestion}</p>
              <button type="button" onClick={() => copy(r.summary_suggestion)}>{L ? "কপি" : "Copy"}</button></div>
          )}
          {rewrites.length === 0 ? (
            <p className="ch-good">✨ {L ? "দুর্বল লাইন পাইনি — দারুণ!" : "No weak lines found — nice."}</p>
          ) : (
            <ol className="ch-list">
              {rewrites.map((w, i) => (
                <li key={i} style={{ "--i": i }}>
                  <p className="ch-before"><s>{w.before}</s></p>
                  <p className="ch-after">{w.after.split(/(\[[^\]]+\])/).map((part, k) => (part.startsWith("[") ? <mark key={k}>{part}</mark> : part))}</p>
                  <div className="ch-why">{w.why.map((y) => <span key={y}>{y}</span>)}
                    <button type="button" onClick={() => copy(w.after)}>{L ? "কপি" : "Copy"}</button></div>
                </li>
              ))}
            </ol>
          )}
          {(r.improvements || []).length > 0 && (
            <details className="ch-fix">
              <summary>{L ? `আরও ${r.improvements.length}টি ঠিক করার জিনিস` : `${r.improvements.length} more things to fix`}</summary>
              <ul>{r.improvements.slice(0, 10).map((f, i) => (
                <li key={i} className={`p-${f.priority}`}><b>{f.title}</b><span>{f.tip}</span>{f.example && <em>{f.example}</em>}</li>
              ))}</ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
