import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";

/** The documentation for one step: what · why · learn in order · prove it · resources · status buttons. */
export default function DocDrawer({ node, status, onStatus, onClose, canTrack, L }) {
  const [doc, setDoc] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setDoc(null); setErr("");
    if (!node) return undefined;
    if (node.custom) { setDoc({ title: node.title, hours: node.hours, custom: true, notes: node.notes, links: node.links || [] }); return undefined; }
    let live = true;
    api(`/api/learning/nodes/${node.id}/`).then((d) => live && setDoc(d)).catch((x) => live && setErr(x.message));
    const esc = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => { live = false; removeEventListener("keydown", esc); };
  }, [node?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!node) return null;
  const d = doc?.doc;
  const S = [["done", L ? "শেষ ✓" : "Done ✓"], ["doing", L ? "চলছে ◐" : "Learning ◐"], ["skip", L ? "জানি –" : "Know it –"]];
  return (
    <div className="ld-bg" onClick={onClose}>
      <aside className="ld" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={node.title}>
        <button type="button" className="ld-x" onClick={onClose} aria-label="Close">✕</button>
        <p className="ld-k">{node.optional ? (L ? "ঐচ্ছিক ধাপ" : "OPTIONAL STEP") : (L ? "ধাপ" : "STEP")} · ~{node.hours}h</p>
        <h2>{doc?.title || node.title}</h2>
        {canTrack && (
          <div className="ld-status">{S.map(([k, t]) => (
            <button key={k} type="button" className={`${k} ${status === k ? "on" : ""}`} onClick={() => onStatus(status === k ? "" : k)}>{t}</button>))}</div>
        )}
        {err && <p className="ld-err">{err}</p>}
        {!doc && !err && <div className="ld-skel" />}
        {doc?.custom && (
          <>
            <p className="ld-what">{doc.notes || (L ? "তোমার নিজের ধাপ — নোট যোগ করো রোডম্যাপ এডিট করে।" : "Your own step — add notes by editing the roadmap.")}</p>
            {doc.links?.length > 0 && <ul className="ld-res">{doc.links.map((u) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer">{u.replace(/^https?:\/\//, "")} ↗</a></li>)}</ul>}
          </>
        )}
        {d && (
          <>
            <p className="ld-what">{d.what}</p>
            <div className="ld-why"><span>{L ? "কেন দরকার" : "Why it matters"}</span><p>{d.why}</p></div>
            <h3>{L ? "এই ক্রমে শেখো" : "Learn it in this order"}</h3>
            <ol className="ld-learn">{d.learn.map((x, i) => <li key={i} style={{ "--i": i }}>{x}</li>)}</ol>
            <div className="ld-proj"><span>{L ? "প্রমাণ করো — একটা প্রজেক্ট" : "Prove it — one project"}</span><p>{d.project}</p></div>
            <h3>{L ? "ফ্রি রিসোর্স" : "Free resources"}</h3>
            <ul className="ld-res">{d.resources.map((r) => (
              <li key={r.url}>{r.url.startsWith("/") ? <Link to={r.url}>{r.title} →</Link>
                : <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title} ↗</a>}</li>))}</ul>
            {doc.used_in?.length > 1 && (
              <p className="ld-used">{L ? "এই রোডম্যাপেও আছে:" : "Also in:"} {doc.used_in.map((u, i) => (
                <span key={u.slug}>{i > 0 && " · "}<Link to={`/learn/${u.slug}`} onClick={onClose}>{u.title}</Link></span>))}</p>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
