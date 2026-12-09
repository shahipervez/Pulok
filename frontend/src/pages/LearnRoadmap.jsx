import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLang } from "../i18n";
import { confetti, toast } from "../utils";
import Builder from "../components/learning/Builder";
import DocDrawer from "../components/learning/DocDrawer";
import RoadmapGraph, { progressOf } from "../components/learning/RoadmapGraph";
import "../styles/learning.css";

/**
 * One roadmap: /learn/:slug (curated) · /learn/my/:id (yours) · /learn/new (builder from scratch).
 * Click a step → its documentation; mark it done / learning / known; "Make it mine" copies a curated roadmap so you
 * can edit it.
 */
export default function LearnRoadmap() {
  const { lang } = useLang();
  const L = lang === "bn";
  const { slug, id } = useParams();
  const [sp, setSp] = useSearchParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const isNew = !slug && !id;
  const [rm, setRm] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);
  const editing = isNew || sp.get("edit") === "1";

  useEffect(() => {
    setRm(null); setErr("");
    if (isNew) return;
    api(slug ? `/api/learning/roadmaps/${slug}/` : `/api/learning/mine/${id}/`).then(setRm).catch((x) => setErr(x.message));
  }, [slug, id, isNew]);

  const progress = rm?.progress || {};
  const p = rm ? progressOf(rm.sections, progress) : { done: 0, total: 0, pct: 0 };

  const setStatus = async (node, status) => {
    if (!user) { nav(`/login?next=${encodeURIComponent(location.pathname)}`); return; }
    try {
      const r = await api("/api/learning/progress/", { method: "POST", body: { ...(id ? { roadmap_id: id } : { slug }), node: node.id, status } });
      const next = { ...rm, progress: r.progress };
      setRm(next);
      const q = progressOf(next.sections, r.progress);
      if (status === "done" && q.pct === 100) { confetti(); toast(L ? "রোডম্যাপ শেষ! 🎯 এবার আবেদন করো" : "Roadmap complete! 🎯 Time to apply"); }
    } catch (x) { toast(x.message); }
  };

  const fork = async () => {
    if (!user) { nav(`/login?next=${encodeURIComponent(location.pathname)}`); return; }
    try {
      const r = await api("/api/learning/mine/", { method: "POST", body: { title: `${rm.title} — ${L ? "আমার" : "mine"}`, source: rm.slug, sections: rm.sections } });
      nav(`/learn/my/${r.id}?edit=1`);
    } catch (x) { toast(x.message); }
  };

  const saveBuilt = async (data) => {
    try {
      if (isNew) {
        const r = await api("/api/learning/mine/", { method: "POST", body: data });
        toast(L ? "সেভ হয়েছে ✓" : "Saved ✓");
        nav(`/learn/my/${r.id}`, { replace: true });
      } else {
        const r = await api(`/api/learning/mine/${id}/`, { method: "PUT", body: data });
        setRm(r); setSp({}); toast(L ? "সেভ হয়েছে ✓" : "Saved ✓");
      }
    } catch (x) { toast(x.message); }
  };

  const remove = async () => {
    if (!window.confirm(L ? "এই রোডম্যাপ মুছে ফেলবে? ফেরত আনা যাবে না।" : "Delete this roadmap? This can't be undone.")) return;
    try { await api(`/api/learning/mine/${id}/`, { method: "DELETE" }); nav("/learn"); } catch (x) { toast(x.message); }
  };

  if (err) return <div className="lx-page"><p className="lx-err">{err} · <Link to="/learn">{L ? "লার্নিং-এ ফেরো" : "Back to Learning"}</Link></p></div>;

  return (
    <div className="lx-page" style={{ "--h": rm?.hue ?? 270 }}>
      <div className="lx-cosmos" aria-hidden="true"><i /><i /><i /></div>
      <p className="lx-crumb"><Link to="/learn">← {L ? "লার্নিং" : "Learning"}</Link></p>
      {isNew ? (
        <header className="lr-head"><p className="lx-k">{L ? "নিজের রোডম্যাপ" : "YOUR OWN ROADMAP"}</p>
          <h1>{L ? "নিজের পথ নিজে বানাও" : "Build your own path"}</h1>
          <p className="lx-sub">{L ? "লাইব্রেরি থেকে ধাপ নাও (ডকুমেন্টেশনসহ) বা নিজের ধাপ লেখো।" : "Pick steps from the library (they come with documentation) or write your own."}</p></header>
      ) : !rm ? <div className="lr-skel" /> : (
        <header className="lr-head">
          <span className="lr-emoji">{rm.emoji}</span>
          <p className="lx-k">{slug ? (L ? "পাথওয়ে" : "PATHWAY") : (L ? "তোমার রোডম্যাপ" : "YOUR ROADMAP")}</p>
          <h1>{rm.title}</h1>
          {(rm.summary || rm.goal) && <p className="lx-sub">{rm.summary || rm.goal}</p>}
          <div className="lr-progress" style={{ "--p": `${p.pct}%` }}>
            <i><b /></i><span>{p.pct}% · {p.done}/{p.total} {L ? "জরুরি ধাপ" : "required steps"} · ~{rm.hours}h</span>
          </div>
          {!editing && (
            <div className="lr-actions">
              {slug && <button type="button" className="lr-btn" onClick={fork}>✎ {L ? "নিজের মতো করো" : "Make it mine & edit"}</button>}
              {id && <button type="button" className="lr-btn" onClick={() => setSp({ edit: "1" })}>✎ {L ? "এডিট" : "Edit"}</button>}
              {id && <button type="button" className="lr-btn ghost" onClick={remove}>{L ? "মুছো" : "Delete"}</button>}
              <span className="lr-legend"><i className="done" />{L ? "শেষ" : "done"}<i className="doing" />{L ? "চলছে" : "learning"}<i className="opt" />{L ? "ঐচ্ছিক" : "optional"}</span>
            </div>
          )}
          {rm.plan?.steps && !editing && (
            <details className="lx-plan"><summary>{L ? "সপ্তাহ-ভিত্তিক প্ল্যান" : "Week-by-week plan"} · {rm.plan.hours_per_week}h/{L ? "সপ্তাহ" : "week"}</summary>
              <ol>{rm.plan.steps.map((s) => <li key={s.id}><b>{s.weeks}</b>{s.title}</li>)}</ol></details>
          )}
        </header>
      )}

      {editing ? (
        (isNew || rm) && <Builder L={L} initial={isNew ? null : rm} onSave={saveBuilt} onCancel={isNew ? () => nav("/learn") : () => setSp({})} />
      ) : rm && (
        <RoadmapGraph sections={rm.sections} progress={progress} hue={rm.hue} L={L} onOpen={setOpen} active={open?.id} />
      )}

      {open && <DocDrawer node={open} L={L} canTrack status={progress[open.id] || (open.known ? "skip" : "")}
        onStatus={(s) => setStatus(open, s)} onClose={() => setOpen(null)} />}
    </div>
  );
}
