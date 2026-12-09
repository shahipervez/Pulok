import { useEffect, useState } from "react";
import { api } from "../../api";

/**
 * Roadmap builder — sections and steps you arrange yourself.
 * Add a step from the library (it brings its documentation) or write your own (title, hours, notes, a link).
 * Move steps up/down, mark optional, rename or delete sections.
 */
const blank = () => ({ title: "", hours: 5, notes: "", link: "" });

export default function Builder({ initial, onSave, onCancel, L }) {
  const [title, setTitle] = useState(initial?.title || "");
  const [sections, setSections] = useState(() => (initial?.sections?.length ? initial.sections : [{ title: L ? "শুরু" : "Start here", nodes: [] }])
    .map((s) => ({ ...s, nodes: s.nodes.map((n) => ({ ...n })) })));
  const [addTo, setAddTo] = useState(null); // section index the picker adds to
  const [q, setQ] = useState("");
  const [lib, setLib] = useState([]);
  const [own, setOwn] = useState(blank());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (addTo === null) return undefined;
    const t = setTimeout(() => api(`/api/learning/nodes/?q=${encodeURIComponent(q)}`).then(setLib).catch(() => setLib([])), 200);
    return () => clearTimeout(t);
  }, [q, addTo]);

  const ids = new Set(sections.flatMap((s) => s.nodes.map((n) => n.id)));
  const edit = (fn) => setSections((xs) => { const c = xs.map((s) => ({ ...s, nodes: [...s.nodes] })); fn(c); return c; });
  const move = (si, ni, d) => edit((c) => {
    const flat = c.flatMap((s, a) => s.nodes.map((n, b) => [a, b]));
    const at = flat.findIndex(([a, b]) => a === si && b === ni);
    const to = flat[at + d];
    if (!to) return;
    const [node] = c[si].nodes.splice(ni, 1);
    if (to[0] === si) c[si].nodes.splice(to[1], 0, node);
    else c[to[0]].nodes.splice(d > 0 ? 0 : c[to[0]].nodes.length, 0, node);
  });
  const addLib = (n) => edit((c) => { c[addTo].nodes.push({ id: n.id, title: n.title, hours: n.hours, optional: false }); });
  const addOwn = () => {
    if (!own.title.trim()) return;
    edit((c) => { c[addTo].nodes.push({ id: `c-${Math.random().toString(36).slice(2, 10)}`, title: own.title.trim(), hours: Number(own.hours) || 5,
      notes: own.notes, links: own.link ? [own.link] : [], custom: true, optional: false }); });
    setOwn(blank());
  };
  const save = async () => {
    setBusy(true);
    try { await onSave({ title: title.trim() || (L ? "আমার রোডম্যাপ" : "My roadmap"), sections }); } finally { setBusy(false); }
  };
  const total = sections.reduce((a, s) => a + s.nodes.filter((n) => !n.optional).reduce((b, n) => b + (Number(n.hours) || 0), 0), 0);

  return (
    <div className="lb">
      <div className="lb-top">
        <input className="lb-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80}
          placeholder={L ? "রোডম্যাপের নাম — যেমন: আমার ডেটা অ্যানালিস্ট পথ" : "Name it — e.g. My data analyst path"} />
        <span className="lb-total">~{total}h</span>
      </div>
      {sections.map((s, si) => (
        <div key={si} className="lb-sec">
          <div className="lb-sec-head">
            <span>{String(si + 1).padStart(2, "0")}</span>
            <input value={s.title} maxLength={60} onChange={(e) => edit((c) => { c[si].title = e.target.value; })} aria-label={L ? "সেকশনের নাম" : "Section name"} />
            <button type="button" className="lb-ghost" onClick={() => edit((c) => c.splice(si, 1))} disabled={sections.length === 1}>{L ? "সেকশন মুছো" : "Delete section"}</button>
          </div>
          {s.nodes.map((n, ni) => (
            <div key={n.id} className={`lb-node ${n.optional ? "opt" : ""}`}>
              <div className="lb-move">
                <button type="button" onClick={() => move(si, ni, -1)} aria-label={L ? "উপরে" : "Move up"}>↑</button>
                <button type="button" onClick={() => move(si, ni, 1)} aria-label={L ? "নিচে" : "Move down"}>↓</button>
              </div>
              <b>{n.title}{n.custom && <em> ✎</em>}</b>
              <small>~{n.hours}h</small>
              <label className="lb-opt"><input type="checkbox" checked={!!n.optional} onChange={(e) => edit((c) => { c[si].nodes[ni].optional = e.target.checked; })} />{L ? "ঐচ্ছিক" : "optional"}</label>
              <button type="button" className="lb-x" onClick={() => edit((c) => c[si].nodes.splice(ni, 1))} aria-label={L ? "মুছো" : "Remove"}>✕</button>
            </div>
          ))}
          {addTo === si ? (
            <div className="lb-picker">
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L ? "লাইব্রেরিতে খোঁজো: SQL, Figma, Docker…" : "Search the library: SQL, Figma, Docker…"} />
              <div className="lb-lib">{lib.filter((n) => !ids.has(n.id)).slice(0, 12).map((n) => (
                <button key={n.id} type="button" onClick={() => addLib(n)}><b>＋ {n.title}</b><small>{n.what}</small></button>))}</div>
              <div className="lb-own">
                <span>{L ? "অথবা নিজের ধাপ" : "Or your own step"}</span>
                <input value={own.title} maxLength={80} onChange={(e) => setOwn({ ...own, title: e.target.value })} placeholder={L ? "ধাপের নাম" : "Step name"} />
                <input type="number" min={1} max={200} value={own.hours} onChange={(e) => setOwn({ ...own, hours: e.target.value })} aria-label={L ? "ঘণ্টা" : "Hours"} />
                <textarea rows={2} value={own.notes} maxLength={2000} onChange={(e) => setOwn({ ...own, notes: e.target.value })} placeholder={L ? "নোট — কী শিখবে, কেন" : "Notes — what to learn, why"} />
                <input value={own.link} onChange={(e) => setOwn({ ...own, link: e.target.value })} placeholder="https://…" />
                <button type="button" className="lb-add" onClick={addOwn} disabled={!own.title.trim()}>{L ? "যোগ করো" : "Add step"}</button>
              </div>
              <button type="button" className="lb-ghost" onClick={() => setAddTo(null)}>{L ? "বন্ধ" : "Done adding"}</button>
            </div>
          ) : (
            <button type="button" className="lb-addstep" onClick={() => { setAddTo(si); setQ(""); }}>＋ {L ? "ধাপ যোগ করো" : "Add a step"}</button>
          )}
        </div>
      ))}
      <button type="button" className="lb-addsec" onClick={() => setSections((xs) => [...xs, { title: L ? "নতুন সেকশন" : "New section", nodes: [] }])}>＋ {L ? "সেকশন যোগ করো" : "Add a section"}</button>
      <div className="lb-actions">
        {onCancel && <button type="button" className="lb-ghost" onClick={onCancel}>{L ? "বাতিল" : "Cancel"}</button>}
        <button type="button" className="lb-save" onClick={save} disabled={busy || !sections.some((s) => s.nodes.length)}>{busy ? "…" : (L ? "সেভ করো" : "Save roadmap")}</button>
      </div>
    </div>
  );
}
