import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { applyWithExtension, useApplyExtension } from "../components/applyExtension";
import { useLang } from "../i18n";
import { fmt, toast } from "../utils";
import { CompanyLogo, getCH } from "./Jobs";
import "../styles/applications.css";

const STEPS = [["sent", "Sent", "পাঠানো"], ["opened", "Opened", "খুলেছে"], ["viewed", "Viewed", "দেখেছে"], ["decided", "Decision", "সিদ্ধান্ত"]];
const DECIDED = { shortlisted: ["Shortlisted", "শর্টলিস্ট"], interview: ["Interview", "ইন্টারভিউ"], hired: ["Hired", "নিয়োগ"], rejected: ["Not selected", "নির্বাচিত নয়"] };

const when = (d, L) => (d ? new Date(d).toLocaleString(L ? "bn-BD" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

/** One sentence that says what is known, and nothing more than that. */
export function statusLine(a, L) {
  const t = a.tracking || {}, co = a.job.company.name;
  if (t.stage === "failed") return a.error && !/codec|errno|traceback/i.test(a.error) ? a.error : L ? "এই আবেদনটি যায়নি। আবার পাঠাও।" : "This application did not go out. Send it again.";
  if (t.stage === "todo") return L ? "কোম্পানির ওয়েবসাইটে শেষ করো।" : "Finish it on the company's website.";
  if (t.stage === "withdrawn") return L ? "তুমি প্রত্যাহার করেছ।" : "You withdrew this application.";
  if (t.stage === "decided") return a.status === "rejected" ? (L ? `${co} এবার অন্য কাউকে বেছে নিয়েছে।` : `${co} chose someone else this time.`) : (L ? `${co} তোমাকে এগিয়ে নিয়েছে: ${DECIDED[a.status]?.[1]}` : `${co} moved you forward: ${DECIDED[a.status]?.[0]}.`);
  if (t.stage === "viewed") return L ? `রিক্রুটার দেখেছে · ${when(t.viewed_at, L)}` : `Recruiter viewed your application · ${when(t.viewed_at, L)}`;
  if (t.stage === "opened") return L ? `ইমেইল খোলা হয়েছে · ${when(t.opened_at, L)}` : `Your email was opened · ${when(t.opened_at, L)}`;
  if (a.channel === "portal" || a.channel === "ats") return L ? "কোম্পানির নিজের সিস্টেমে আছে। তারা দেখেছে কি না, আমরা জানতে পারি না।" : "In the company's own system. We can't see whether they opened it.";
  return L ? "পাঠানো হয়েছে। এখনও দেখা হয়নি।" : "Sent. Not seen yet.";
}

function Tracker({ a, L }) {
  const t = a.tracking || {};
  if (["failed", "todo", "withdrawn"].includes(t.stage)) return null;
  const own = a.channel === "portal" || a.channel === "ats";
  const steps = STEPS.filter(([k]) => (own ? !["opened", "viewed"].includes(k) : k !== "opened" || a.channel === "email"));
  const at = steps.findIndex(([k]) => k === t.stage);
  return (
    <ol className="ap-steps" aria-label={L ? "আবেদনের অগ্রগতি" : "Application progress"}>
      {steps.map(([k, en, bn], i) => (
        <li key={k} className={`${i <= at ? "on" : ""} ${i === at ? "now" : ""} ${k === "decided" && a.status === "rejected" ? "no" : ""}`} aria-current={i === at ? "step" : undefined}>
          <i aria-hidden="true" /><span>{k === "decided" && t.stage === "decided" ? DECIDED[a.status]?.[L] : L ? bn : en}</span>
        </li>
      ))}
    </ol>
  );
}

function AddEmail({ L, onDone }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const { updateMe } = useAuth();
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api("/api/auth/me/email/", { method: "POST", body: { email: v.trim() } }); await updateMe({}).catch(() => {}); toast(L ? "ইমেইল যোগ হয়েছে" : "Email added"); onDone(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <form className="ap-mail" onSubmit={save}>
      <label htmlFor="ap-mail"><b>{L ? "তোমার ইমেইল দাও" : "Add your email"}</b>
        <span>{L ? "আবেদন পাঠানো ও দেখা হলে ইমেইল পাবে, আর রিক্রুটার উত্তর দিতে পারবে।" : "Get an email when an application is sent and viewed, and let recruiters reply to you."}</span></label>
      <div><input id="ap-mail" type="email" required autoComplete="email" placeholder="you@email.com" value={v} onChange={(e) => setV(e.target.value)} />
        <button className="btn btn-ink sm" disabled={busy}>{L ? "সেভ" : "Save"}</button></div>
      {err && <p className="err small" role="alert">{err}</p>}
    </form>
  );
}

export default function Applications() {
  const [d, setD] = useState(null);
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState("");
  const [lang] = useLang();
  const L = lang === "bn" ? 1 : 0;
  const CH = getCH(L);
  const [ext, extEv] = useApplyExtension();

  const load = () => api("/api/jobs/applications/").then((x) => { setD(x); setErr(""); }).catch((x) => setErr(x.message));
  useEffect(() => { load(); }, [extEv]); // reload when the extension reports a submission
  useEffect(() => { // a recruiter may open it while this page is showing
    const id = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!view) return undefined;
    const esc = (e) => e.key === "Escape" && setView(null);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [view]);

  const act = async (a, action) => {
    setBusy(a.id);
    try {
      const r = await api(`/api/jobs/applications/${a.id}/${action}/`, { method: "POST" });
      if (action === "retry") toast(r.status === "failed" ? r.error : L ? "আবেদন পাঠানো হয়েছে!" : "Application sent!");
      await load();
    } catch (x) { toast(x.message); } finally { setBusy(0); }
  };

  const list = d?.applications || [];
  const n = (...s) => list.filter((a) => s.includes(a.tracking?.stage)).length;
  const live = list.length - n("failed", "withdrawn", "todo");
  const sums = [[live, L ? "পাঠানো" : "Sent"], [n("opened", "viewed", "decided"), L ? "দেখা হয়েছে" : "Seen"], [n("sent"), L ? "এখনও দেখেনি" : "Not seen yet"], [n("failed", "todo"), L ? "তোমার কাজ বাকি" : "Needs you"]];

  return (
    <div className="page ap-page">
      <div className="wrap">
        <div className="page-head">
          <div>
            <p className="eyebrow">{L ? "আমার আবেদনসমূহ" : "My applications"}</p>
            <h1 className="h2">
              {!d ? (L ? "আবেদন লোড হচ্ছে…" : "Loading…")
                : live ? (L ? <>মোট {fmt(live)}টি আবেদন <em>চলমান।</em></> : <>{fmt(live)} application{live === 1 ? "" : "s"} <em>out there.</em></>)
                : list.length ? (L ? "এখনও কোনো আবেদন যায়নি।" : "Nothing sent yet.")
                : (L ? "এখনও কোনো আবেদন করা হয়নি।" : "No applications yet.")}
            </h1>
            <p className="muted lead2">{L ? "প্রতিটি আবেদন কোথায় আছে, আর রিক্রুটার দেখেছে কি না।" : "Where each application is, and whether the recruiter has seen it."}</p>
          </div>
          <Link to="/jobs" className="btn btn-ink">{L ? "আরও চাকরি ব্রাউজ করো →" : "Find more jobs →"}</Link>
        </div>

        {err && <p className="err" role="alert">{err} <button className="link" onClick={load}>{L ? "আবার চেষ্টা" : "Try again"}</button></p>}
        {d && !d.email && <AddEmail L={L} onDone={load} />}
        {list.length > 0 && <dl className="ap-sums">{sums.map(([v, l]) => <div key={l}><dt>{l}</dt><dd>{fmt(v)}</dd></div>)}</dl>}

        <div className="ap-list">
          {list.map((a) => {
            const st = a.tracking?.stage;
            return (
              <article key={a.id} className={`ap-card st-${st}`}>
                <header>
                  <CompanyLogo company={a.job.company} />
                  <div className="ap-t">
                    <h2><Link to={`/jobs/${a.job.id}`}>{a.job.title}</Link></h2>
                    <p>{a.job.company.name} · {new Date(a.created_at).toLocaleDateString(L ? "bn-BD" : "en-GB", { day: "numeric", month: "short", year: "numeric" })} · {CH[a.channel]?.t}{a.auto && (L ? " · অটো" : " · auto")}</p>
                  </div>
                </header>
                <Tracker a={a} L={L} />
                <p className="ap-line">{statusLine(a, L)}</p>
                <div className="ap-acts">
                  {st === "failed" && <button className="btn btn-ink sm" disabled={busy === a.id} onClick={() => act(a, "retry")}>{busy === a.id ? (L ? "পাঠানো হচ্ছে…" : "Sending…") : (L ? "আবার পাঠাও" : "Send again")}</button>}
                  {st === "todo" && (<>
                    {ext && a.channel === "portal"
                      ? <button className="btn btn-out sm" onClick={() => applyWithExtension(a.id).catch((x) => toast(x.message))}>{L ? "ফর্ম অটো-ফিল ⚡" : "Autofill form ⚡"}</button>
                      : <a className="btn btn-out sm" href={a.job.apply_url} target="_blank" rel="noopener noreferrer">{L ? "পোর্টাল ↗" : "Open website ↗"}</a>}
                    <button className="btn btn-ink sm" disabled={busy === a.id} onClick={() => act(a, "done")}>{L ? "সাবমিট করেছি ✓" : "I submitted it ✓"}</button>
                  </>)}
                  <button className="link small" onClick={() => setView(a)}>{L ? "কভার লেটার" : "Cover letter"}</button>
                  {["needs_action", "submitted", "sent", "done"].includes(a.status) && <button className="link small" disabled={busy === a.id} onClick={() => act(a, "withdraw")}>{L ? "প্রত্যাহার" : "Withdraw"}</button>}
                </div>
              </article>
            );
          })}
        </div>
        {d && !list.length && (
          <div className="card share-cta">
            <p className="muted">{L ? "তোমার প্রথম ফ্রেশার চাকরিতে আবেদন করো।" : "Apply to your first fresher job."}</p>
            <Link className="btn btn-ink" to="/jobs">{L ? "চাকরি ব্রাউজ করো" : "Browse jobs"}</Link>
          </div>
        )}
        {list.some((a) => a.channel === "email") && (
          <p className="ap-note">{L ? "কিছু মেইল অ্যাপ ছবি বন্ধ রাখে, তাই রিক্রুটার পড়লেও এখানে “এখনও দেখা হয়নি” থাকতে পারে।" : "Some mail apps block tracking, so a recruiter may have read your email even when it says “Not seen yet”."}</p>
        )}
        {view && (
          <div className="modal-bg" onClick={() => setView(null)}>
            <div className="modal" role="dialog" aria-modal="true" aria-label={L ? "কভার লেটার" : "Cover letter"} onClick={(e) => e.stopPropagation()}>
              <button className="modal-x" onClick={() => setView(null)} aria-label="Close" autoFocus>✕</button>
              <h2 className="h3">{L ? `কভার লেটার — ${view.job.title}` : `Cover letter — ${view.job.title}`}</h2>
              <pre className="letter">{view.cover_letter}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
