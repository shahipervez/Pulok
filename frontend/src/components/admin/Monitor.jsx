import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { toast } from "../../utils";
import "../../styles/monitor.css";

/**
 * Admin monitor tabs:
 *   Activity — every change people make (who · what · old → new · where it shows on the site), live
 *   Traffic  — page views, visitors, API speed, slowest endpoints, backend + browser errors
 *   Code     — which backend / frontend files changed, with the diff
 */
const ago = (d) => {
  const s = Math.round((Date.now() - new Date(d)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(d).toLocaleString();
};
const ACT = { created: ["＋", "add"], updated: ["✎", "edit"], deleted: ["✕", "del"], ran: ["⚡", "ran"] };
const nice = (m) => ({ "jobs.Job": "Job", "jobs.Company": "Company", "accounts.User": "User", "cv.CVAnalysis": "CV", "console.SiteSettings": "Site settings",
  "jobs.JobApplication": "Application", "learning.UserRoadmap": "Roadmap", "assessments.SkillAttempt": "Assessment", "certifications.Certificate": "Certificate",
  "interviews.LiveInterview": "Live interview", "jobs.Import": "Job import", "monitor.Code": "Code", "console.EmployerProfile": "Employer" }[m] || m.split(".").pop());

/* ================================================================= activity */
export function ActivityTab() {
  const [d, setD] = useState(null);
  const [q, setQ] = useState("");
  const [model, setModel] = useState("");
  const [page, setPage] = useState(1);
  const [live, setLive] = useState(true);
  const [fresh, setFresh] = useState(new Set());
  const dRef = useRef(null);
  dRef.current = d;

  const load = () => api(`/api/monitor/activity/?page=${page}&q=${encodeURIComponent(q)}&model=${encodeURIComponent(model)}`).then(setD).catch((x) => toast(x.message));
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [q, model, page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // live: pull only newer events every 5 s
    if (!live || page !== 1 || q || model) return undefined;
    const id = setInterval(async () => {
      const top = dRef.current?.results?.[0]?.id || 0;
      try {
        const r = await api(`/api/monitor/activity/?since_id=${top}`);
        if (r.results.length) {
          setFresh(new Set(r.results.map((e) => e.id)));
          setD((x) => x && { ...x, total: x.total + r.results.length, results: [...r.results, ...x.results].slice(0, 50) });
        }
      } catch { /* next tick */ }
    }, 5000);
    return () => clearInterval(id);
  }, [live, page, q, model]);

  return (
    <div className="cs-card mo">
      <div className="mo-bar">
        <input className="mo-search" placeholder="Search person, job, company…" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} />
        <select value={model} onChange={(e) => { setPage(1); setModel(e.target.value); }} aria-label="What changed">
          <option value="">Everything</option>{(d?.models || []).map((m) => <option key={m} value={m}>{nice(m)}</option>)}
        </select>
        <label className="mo-live"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /><i />Live</label>
      </div>
      {!d ? <p className="muted">Loading…</p> : d.results.length === 0 ? (
        <p className="muted">Nothing yet. Every change made on the site or in Django admin shows up here — try editing a job.</p>
      ) : (
        <ol className="mo-feed">
          {d.results.map((e) => {
            const [ic, cls] = ACT[e.action] || ["•", "ran"];
            const keys = Object.keys(e.changes || {});
            return (
              <li key={e.id} className={`mo-ev ${cls} ${fresh.has(e.id) ? "new" : ""}`}>
                <i className="mo-ic" aria-hidden="true">{ic}</i>
                <div className="mo-body">
                  <p><b>{e.actor}</b> {e.action} <span className="mo-model">{nice(e.model)}</span> <em>{e.object}</em>
                    {e.source === "django-admin" && <span className="mo-src">Django admin</span>}</p>
                  {keys.length > 0 && e.action === "updated" && (
                    <ul className="mo-diff">{keys.slice(0, 6).map((k) => (
                      <li key={k}><code>{k}</code><s>{String(e.changes[k][0] ?? "—")}</s><span>→</span><b>{String(e.changes[k][1] ?? "—")}</b></li>))}
                      {keys.length > 6 && <li className="muted">+{keys.length - 6} more fields</li>}</ul>
                  )}
                  {e.action === "ran" && keys.length > 0 && (
                    <p className="mo-nums">{keys.map((k) => <span key={k}>{k}: <b>{e.changes[k][1]}</b></span>)}</p>
                  )}
                </div>
                <div className="mo-side">
                  <small title={new Date(e.at).toLocaleString()}>{ago(e.at)}</small>
                  {e.url && <Link to={e.url} className="mo-see">See on site →</Link>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {d && d.pages > 1 && (
        <div className="mo-pager">
          <button className="btn btn-out sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Newer</button>
          <span className="muted">Page {page} of {d.pages} · {d.total} events</span>
          <button className="btn btn-out sm" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Older →</button>
        </div>
      )}
    </div>
  );
}

/* ================================================================= traffic & errors */
function Spark({ series, k, label }) {
  const max = Math.max(1, ...series.map((s) => s[k]));
  return (
    <div className="mo-spark" role="img" aria-label={label}>
      {series.map((s) => <i key={s.at} style={{ "--v": s[k] / max }} title={`${new Date(s.at).toLocaleString()} · ${s[k]}`} />)}
    </div>
  );
}

export function TrafficTab() {
  const [hours, setHours] = useState(24);
  const [t, setT] = useState(null);
  const [side, setSide] = useState("");
  const [errs, setErrs] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => {
    api(`/api/monitor/traffic/?hours=${hours}`).then(setT).catch((x) => toast(x.message));
    api(`/api/monitor/errors/?side=${side}`).then(setErrs).catch(() => {});
  };
  useEffect(() => { load(); const id = setInterval(load, 15000); return () => clearInterval(id); }, [hours, side]); // eslint-disable-line react-hooks/exhaustive-deps
  const resolve = async (id) => { await api("/api/monitor/errors/", { method: "POST", body: { id, resolved: true } }); load(); };
  if (!t) return <div className="cs-card"><p className="muted">Loading…</p></div>;
  const ok = t.status["2xx"] || 0, all = Object.values(t.status).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="mo-traffic">
      <div className="mo-seg">{[[24, "Last 24 hours"], [168, "Last 7 days"]].map(([h, l]) => (
        <button key={h} className={hours === h ? "on" : ""} onClick={() => setHours(h)}>{l}</button>))}<span className="muted">refreshes every 15 s</span></div>
      <div className="cs-stats">
        <div className="cs-stat"><b>{t.views}</b><span>Page views</span><small>{t.visitors} visitors · {t.signed_in} signed in</small></div>
        <div className="cs-stat"><b>{t.api}</b><span>API requests</span><small>{Math.round((ok / all) * 100)}% OK</small></div>
        <div className="cs-stat"><b>{t.avg_ms ?? "—"}<em>ms</em></b><span>Average response</span><small>95% under {t.p95_ms ?? "—"} ms</small></div>
        <div className={`cs-stat ${t.errors_open ? "bad" : ""}`}><b>{t.errors_open}</b><span>Open errors</span><small>{(t.status["5xx"] || 0)} server errors · {(t.status["4xx"] || 0)} 4xx</small></div>
      </div>
      <div className="cs-grid two">
        <div className="cs-card"><h2 className="cs-h2">Page views by hour</h2><Spark series={t.series} k="views" label="Page views by hour" /></div>
        <div className="cs-card"><h2 className="cs-h2">API requests by hour</h2><Spark series={t.series} k="api" label="API requests by hour" /></div>
      </div>
      <div className="cs-grid two">
        <div className="cs-card"><h2 className="cs-h2">Top pages (frontend)</h2>
          <table className="mo-table"><tbody>{t.top_pages.map((p) => <tr key={p.path}><td><Link to={p.path}>{p.path}</Link></td><td>{p.n}</td></tr>)}</tbody></table>
          {t.top_pages.length === 0 && <p className="muted">No page views yet.</p>}</div>
        <div className="cs-card"><h2 className="cs-h2">Slowest endpoints (backend)</h2>
          <table className="mo-table"><thead><tr><th>Endpoint</th><th>avg</th><th>p95</th><th>calls</th></tr></thead>
            <tbody>{t.slow.map((s) => <tr key={s.route} className={s.avg > 800 ? "slow" : ""}><td><code>{s.route}</code></td><td>{s.avg} ms</td><td>{s.p95} ms</td><td>{s.count}</td></tr>)}</tbody></table></div>
      </div>
      <div className="cs-card">
        <div className="mo-bar"><h2 className="cs-h2">Errors</h2>
          <div className="mo-seg">{[["", "All"], ["backend", "Backend"], ["frontend", "Frontend (browser)"]].map(([k, l]) => (
            <button key={k} className={side === k ? "on" : ""} onClick={() => setSide(k)}>{l}</button>))}</div></div>
        {!errs ? <p className="muted">Loading…</p> : errs.length === 0 ? <p className="mo-good">✓ No open errors. Nice.</p> : (
          <ul className="mo-errs">{errs.map((e) => (
            <li key={e.id} className={e.side}>
              <button type="button" className="mo-err-h" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <span className="mo-tag">{e.side}</span><b>{e.message}</b><em>×{e.count}</em><small>{ago(e.last_seen)}{e.path ? ` · ${e.path}` : ""}</small>
              </button>
              {open === e.id && (<><pre className="mo-pre">{e.detail || "No stack trace."}</pre>
                <button className="btn btn-out sm" onClick={() => resolve(e.id)}>Mark fixed ✓</button></>)}
            </li>))}</ul>
        )}
      </div>
    </div>
  );
}

/* ================================================================= code changes */
function DiffView({ text }) {
  return (
    <pre className="mo-pre mo-code">{text.split("\n").map((ln, i) => (
      <span key={i} className={ln.startsWith("+++") || ln.startsWith("---") ? "h" : ln.startsWith("+") ? "a" : ln.startsWith("-") ? "d" : ln.startsWith("@@") ? "at" : ""}>{ln}{"\n"}</span>))}</pre>
  );
}

export function CodeTab() {
  const [d, setD] = useState(null);
  const [side, setSide] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [diff, setDiff] = useState({});
  const [busy, setBusy] = useState(false);
  const load = (scan = 1) => api(`/api/monitor/code/?side=${side}&q=${encodeURIComponent(q)}&page=${page}&scan=${scan}`).then(setD).catch((x) => toast(x.message));
  useEffect(() => { const t = setTimeout(() => load(1), 200); return () => clearTimeout(t); }, [side, q, page]); // eslint-disable-line react-hooks/exhaustive-deps
  const scanNow = async () => {
    setBusy(true);
    try {
      const r = await api("/api/monitor/code/", { method: "POST" });
      toast(r.baseline ? `Baseline saved — ${r.files} files` : `${r.added} added · ${r.modified} changed · ${r.deleted} deleted`);
      await load(0);
    } catch (x) { toast(x.message); }
    setBusy(false);
  };
  const toggle = async (c) => {
    if (open === c.id) { setOpen(null); return; }
    setOpen(c.id);
    if (!diff[c.id]) { try { const r = await api(`/api/monitor/code/${c.id}/`); setDiff((x) => ({ ...x, [c.id]: r.diff })); } catch (x) { toast(x.message); } }
  };
  // group rows by scan, newest first
  const groups = [];
  for (const c of d?.results || []) {
    const g = groups[groups.length - 1];
    if (g && g.scan === c.scan) g.rows.push(c); else groups.push({ scan: c.scan, at: c.at, rows: [c] });
  }
  return (
    <div className="cs-card mo">
      <div className="mo-bar">
        <div className="mo-seg">{[["", "All"], ["backend", "Backend"], ["frontend", "Frontend"]].map(([k, l]) => (
          <button key={k} className={side === k ? "on" : ""} onClick={() => { setPage(1); setSide(k); }}>{l}{k && d?.by_side?.[k] ? ` · ${d.by_side[k]}` : ""}</button>))}</div>
        <input className="mo-search" placeholder="Filter by file path…" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} />
        <button className="btn btn-lime sm" onClick={scanNow} disabled={busy}>{busy ? "Scanning…" : "Scan now ↻"}</button>
      </div>
      <p className="muted small">Watching {d?.files ?? "…"} source files. Secrets (.env, keys, databases) are never read, and hard-coded secret values are blanked out.</p>
      {!d ? <p className="muted">Scanning…</p> : groups.length === 0 ? (
        <p className="muted">No changes since the baseline. Edit any file in backend/ or frontend/ and press “Scan now” (it also scans each time you open this tab).</p>
      ) : groups.map((g) => (
        <section key={g.scan} className="mo-scan">
          <h3>{new Date(g.at).toLocaleString()} <span className="muted">· {g.rows.length} file{g.rows.length > 1 ? "s" : ""}</span></h3>
          <ul className="mo-files">{g.rows.map((c) => (
            <li key={c.id} className={c.kind}>
              <button type="button" onClick={() => toggle(c)} aria-expanded={open === c.id}>
                <span className={`mo-tag ${c.side}`}>{c.side}</span><span className={`mo-kind ${c.kind}`}>{c.kind}</span>
                <code>{c.path}</code><em className="a">+{c.plus}</em><em className="d">−{c.minus}</em>
              </button>
              {open === c.id && (diff[c.id] !== undefined ? <DiffView text={diff[c.id] || "(empty)"} /> : <p className="muted">Loading diff…</p>)}
            </li>))}</ul>
        </section>
      ))}
      {d && d.pages > 1 && (
        <div className="mo-pager">
          <button className="btn btn-out sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Newer</button>
          <span className="muted">Page {page} of {d.pages}</span>
          <button className="btn btn-out sm" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Older →</button>
        </div>
      )}
    </div>
  );
}
