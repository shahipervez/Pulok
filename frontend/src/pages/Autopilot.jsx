import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang } from "../i18n";
import { confetti, toast } from "../utils";
import { FlightPlan, Insights, OrbitMap } from "../components/autopilot/FlightDeck";
import HoleCore from "../components/autopilot/HoleCore";
import "../styles/autopilot.css";

/**
 * AUTOPILOT — inside the black hole. The job search on autopilot, free.
 *   setup      a few quick answers (roles, field, city, pay floor, voice) with a live count of roles that fit
 *   today      every morning's drop: roles that fit, why they fit, who to write to and a short email in your voice
 *              plus a flight plan that ticks itself, a map of today's roles, and all emails written in one go
 *   pipeline   saved → emailed → replied → interview → offer
 *   follow-ups nudges 3, 5 and 7 days after you send; off as soon as they reply
 *   my page    the page your emails link to — and who opened it
 * Nothing is ever sent for you: every email opens in your own Gmail / mail app.
 */
const gmail = (to, su, body) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to || "")}&su=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
const mailto = (to, su, body) => `mailto:${encodeURIComponent(to || "")}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
const bnNum = (s) => String(s).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
const ago = (iso, L) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000));
  const v = m < 60 ? [m, L ? "মিনিট" : "m"] : m < 1440 ? [Math.round(m / 60), L ? "ঘণ্টা" : "h"] : [Math.round(m / 1440), L ? "দিন" : "d"];
  return L ? `${bnNum(v[0])} ${v[1]} আগে` : `${v[0]}${v[1]} ago`;
};
const money = (j, L) => {
  if (!j.salary_min && !j.salary_max) return "";
  const f = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : n);
  const s = j.salary_min && j.salary_max ? `৳${f(j.salary_min)}–${f(j.salary_max)}` : `৳${f(j.salary_min || j.salary_max)}`;
  return `${L ? bnNum(s) : s}${L ? "/মাস" : "/mo"}`;
};

function useCountdown(to) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!to) return ["--:--:--", 0];
  const s = Math.max(0, Math.floor((new Date(to) - now) / 1000));
  return [[Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":"), s];
}

/* ================================================================ page */
export default function Autopilot() {
  const [lang] = useLang();
  const L = lang === "bn";
  const [opts, setOpts] = useState(null);
  const [pilot, setPilot] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    Promise.all([api("/api/autopilot/options/"), api("/api/autopilot/pilot/")])
      .then(([o, p]) => { setOpts(o); setPilot(p); })
      .catch((e) => setErr(e.message));
  }, []);
  return (
    <div className="ap-page">
      <div className="ap-sky" aria-hidden="true"><i className="ap-disk" /><i className="ap-stars" /></div>
      {err ? <div className="ap-wrap"><p className="ap-err">{err}</p></div>
        : !pilot || !opts ? <div className="ap-wrap"><div className="ap-skel tall" /><div className="ap-skel" /><div className="ap-skel" /></div>
          : !pilot.exists ? <Setup L={L} opts={opts} pilot={pilot} onDone={(p) => { setPilot(p); confetti(); }} />
            : <Dash L={L} opts={opts} pilot={pilot} setPilot={setPilot} />}
    </div>
  );
}

/* ================================================================ setup (and settings) */
const STEPS = [["What role do you want?", "কোন পদ চাও?"], ["Which field?", "কোন ফিল্ড?"], ["Where?", "কোথায়?"], ["Pay and kind of job", "বেতন আর জবের ধরন"], ["How should your emails sound?", "ইমেইল কেমন শোনাবে?"]];
const ROLE_IDEAS = ["Software Engineer", "Web Developer", "Data Analyst", "SQA Engineer", "Graphic Designer", "Digital Marketing", "Management Trainee",
  "Accounts Officer", "HR Executive", "Merchandiser", "Customer Service", "Sales Executive", "Civil Engineer", "Electrical Engineer", "Content Writer"];
const TYPES = [["full_time", "Full time", "ফুল টাইম"], ["internship", "Internship", "ইন্টার্নশিপ"], ["trainee", "Trainee", "ট্রেইনি"], ["part_time", "Part time", "পার্ট টাইম"], ["contract", "Contract", "কন্ট্রাক্ট"]];
const SIZE_BN = { any: "যেকোনো", startup: "স্টার্টআপ / ছোট", local: "দেশি কোম্পানি", large: "বড় / মাল্টিন্যাশনাল", govt: "সরকারি" };
const TONE_TXT = { warm: ["Warm", "আন্তরিক", "Friendly and human"], formal: ["Formal", "ফরমাল", "Polite and proper"], bold: ["Bold", "সাহসী", "Short and confident"] };

function Chips({ items, value, onChange, max = 12 }) {
  const on = new Set(value);
  return (
    <div className="ap-chips">
      {items.map(([v, label]) => (
        <button key={v} type="button" className={on.has(v) ? "on" : ""} aria-pressed={on.has(v)}
          onClick={() => onChange(on.has(v) ? value.filter((x) => x !== v) : value.length < max ? [...value, v] : value)}>{label}</button>
      ))}
    </div>
  );
}

function RoleInput({ L, value, onChange }) {
  const [txt, setTxt] = useState("");
  const add = (r) => { const v = r.trim(); if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase()) && value.length < 8) onChange([...value, v]); setTxt(""); };
  return (
    <div>
      <div className="ap-tags">
        {value.map((r) => <span key={r}>{r}<button type="button" aria-label={`Remove ${r}`} onClick={() => onChange(value.filter((x) => x !== r))}>×</button></span>)}
        <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={L ? "পদের নাম লিখে Enter চাপো" : "Type a role and press Enter"}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(txt); } else if (e.key === "Backspace" && !txt && value.length) onChange(value.slice(0, -1)); }}
          onBlur={() => txt && add(txt)} aria-label={L ? "পদ" : "Role"} />
      </div>
      <div className="ap-ideas">{ROLE_IDEAS.filter((r) => !value.includes(r)).slice(0, 10).map((r) => <button key={r} type="button" onClick={() => add(r)}>+ {r}</button>)}</div>
    </div>
  );
}

function PilotForm({ L, opts, form, set, step }) {
  const cats = opts.categories.filter((c) => c.id !== "remote").map((c) => [c.id, `${c.icon} ${L ? c.bn : c.en}`]);
  const show = (i) => step === undefined || step === i;
  return (
    <>
      {show(0) && <section className="ap-q"><h3>{L ? STEPS[0][1] : STEPS[0][0]}</h3><p className="ap-hint">{L ? "এক বা একাধিক। যত নির্দিষ্ট, তত ভালো মিল।" : "One or more. The more specific, the better the matches."}</p>
        <RoleInput L={L} value={form.roles} onChange={(v) => set({ roles: v })} /></section>}
      {show(1) && <section className="ap-q"><h3>{L ? STEPS[1][1] : STEPS[1][0]}</h3><p className="ap-hint">{L ? "পদের নাম না মিললেও এই ফিল্ডের জব আসবে (৬টা পর্যন্ত)।" : "Roles in these fields come in even when the title is different (up to 6)."}</p>
        <Chips items={cats} value={form.categories} onChange={(v) => set({ categories: v })} max={6} /></section>}
      {show(2) && <section className="ap-q"><h3>{L ? STEPS[2][1] : STEPS[2][0]}</h3><p className="ap-hint">{L ? "কিছু না বাছলে সারা দেশ।" : "Pick none for anywhere in Bangladesh."}</p>
        <Chips items={opts.cities.map((c) => [c, c === "Remote" ? (L ? "🌍 রিমোট" : "🌍 Remote") : c])} value={form.locations} onChange={(v) => set({ locations: v })} /></section>}
      {show(3) && <section className="ap-q"><h3>{L ? STEPS[3][1] : STEPS[3][0]}</h3>
        <label className="ap-field"><span>{L ? "সর্বনিম্ন বেতন (৳/মাস) — যারা কম লেখে, বাদ" : "Salary floor (৳/month) — postings that state less are skipped"}</span>
          <input type="number" min="0" step="1000" value={form.salary_floor ?? ""} placeholder={L ? "যেমন ২৫০০০" : "e.g. 25000"}
            onChange={(e) => set({ salary_floor: e.target.value ? Number(e.target.value) : null })} /></label>
        <p className="ap-mini">{L ? "জবের ধরন (কিছু না বাছলে সব)" : "Job type (none = all)"}</p>
        <Chips items={TYPES.map(([v, en, bn]) => [v, L ? bn : en])} value={form.job_types} onChange={(v) => set({ job_types: v })} />
        <p className="ap-mini">{L ? "কেমন কোম্পানি" : "Kind of company"}</p>
        <div className="ap-seg">{opts.sizes.map(([v, en]) => <button key={v} type="button" className={form.company_size === v ? "on" : ""} onClick={() => set({ company_size: v })}>{L ? SIZE_BN[v] : en}</button>)}</div>
      </section>}
      {show(4) && <section className="ap-q"><h3>{L ? STEPS[4][1] : STEPS[4][0]}</h3>
        <div className="ap-tones">{Object.entries(TONE_TXT).map(([v, [en, bn, d]]) => (
          <button key={v} type="button" className={form.tone === v ? "on" : ""} onClick={() => set({ tone: v })}><b>{L ? bn : en}</b><small>{d}</small></button>))}</div>
        <div className="ap-seg sm"><button type="button" className={form.lang === "en" ? "on" : ""} onClick={() => set({ lang: "en" })}>English</button>
          <button type="button" className={form.lang === "bn" ? "on" : ""} onClick={() => set({ lang: "bn" })}>বাংলা</button></div>
        <label className="ap-field"><span>{L ? "তোমার সম্পর্কে একটা সত্যি লাইন (ইমেইল এটা দিয়ে শুরু হবে)" : "One true line about you (your emails lead with it)"}</span>
          <input maxLength={240} value={form.pitch} onChange={(e) => set({ pitch: e.target.value })}
            placeholder={L ? "যেমন: আমি একটা বাস-টিকিট অ্যাপ বানিয়েছি যা আমার ক্যাম্পাসে চলে।" : "e.g. I built a bus-ticket app my whole campus uses."} /></label>
        <label className="ap-field"><span>{L ? "তোমার বানানো কিছুর লিংক (GitHub, ডিজাইন, লেখা…)" : "A link to something you made (GitHub, a design, writing…)"}</span>
          <input type="url" value={form.proof?.[0]?.url || ""} placeholder="https://"
            onChange={(e) => set({ proof: e.target.value ? [{ title: form.proof?.[0]?.title || (L ? "আমার কাজ" : "My work"), url: e.target.value }] : [] })} /></label>
        {form.proof?.[0]?.url && <label className="ap-field"><span>{L ? "ওটার নাম" : "What is it called?"}</span>
          <input maxLength={80} value={form.proof[0].title} onChange={(e) => set({ proof: [{ ...form.proof[0], title: e.target.value }] })} /></label>}
        <p className="ap-hint">{L ? "ইমেইলে শুধু তোমার আসল তথ্য থাকে: নাম, ডিগ্রি, পোস্টিং যে স্কিল চায় তার মধ্যে তোমার যেগুলো আছে। কোনো সংখ্যা বানানো হয় না।"
          : "Emails only use true facts: your name, degree, and the skills the posting asks for that you have. No numbers are ever invented."}</p>
        <p className="ap-hint">🔗 {L ? "প্রতিটা ইমেইলে তোমার একটা পাবলিক পেজের লিংক থাকবে (নাম, ডিগ্রি, স্কিল, তোমার কাজ)। ফোন নম্বর বা ইমেইল সেখানে দেখানো হয় না। সেটিংস থেকে যেকোনো সময় বন্ধ করা যায়।"
          : "Each email links to a public page about you (name, degree, skills, your work). Your phone and email are never shown there. Turn it off any time in Settings."}</p>
      </section>}
    </>
  );
}

const pick = (p) => ({ roles: p.roles || [], categories: p.categories || [], locations: p.locations || [], salary_floor: p.salary_floor, company_size: p.company_size || "any",
  job_types: p.job_types || [], tone: p.tone || "warm", lang: p.lang || "en", pitch: p.pitch || "", proof: p.proof || [] });

function FitCounter({ L, form }) {
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(form);
  useEffect(() => {
    if (!form.roles.length && !form.categories.length) { setRes({ count: 0, sample: [] }); return undefined; }
    setBusy(true);
    const t = setTimeout(() => api("/api/autopilot/preview/", { method: "POST", body: form }).then(setRes).catch(() => {}).finally(() => setBusy(false)), 450);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <aside className={`ap-fit ${busy ? "busy" : ""}`} aria-live="polite">
      <span className="ap-fit-radar" aria-hidden="true"><i />{(res?.sample || []).map((j, k) => <b key={j.id} style={{ "--a": `${k * 115 + 30}deg`, "--d": `${0.55 - j.score / 260}` }} />)}</span>
      <small>{L ? "ফ্রি রান · এখন খোলা" : "Free run · live right now"}</small>
      <b>{res ? (L ? bnNum(res.count) : res.count) : "…"}</b>
      <span>{L ? "টি জব তোমার সাথে মেলে" : res?.count === 1 ? "role fits you" : "roles fit you"}</span>
      {res?.sample?.length > 0 && <ul>{res.sample.map((j) => <li key={j.id}><i style={{ background: j.company.color }}>{j.company.name[0]}</i><div><b>{j.title}</b><small>{j.company.name}</small></div><em>{j.score}</em></li>)}</ul>}
    </aside>
  );
}

function Setup({ L, opts, pilot, onDone }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => pick(pilot));
  const [busy, setBusy] = useState(false);
  const set = (d) => setForm((f) => ({ ...f, ...d }));
  const can = step !== 0 || form.roles.length > 0 || form.categories.length > 0;
  const finish = async () => {
    setBusy(true);
    try { onDone(await api("/api/autopilot/pilot/", { method: "PUT", body: form })); }
    catch (e) { toast(e.message); setBusy(false); }
  };
  return (
    <div className="ap-wrap ap-setup">
      <header className="ap-hero">
        <div className="ap-hero-core"><HoleCore size={220} progress={0.999} /></div>
        <p className="ap-k">{L ? "ব্ল্যাক হোলের ভেতরে" : "INSIDE THE BLACK HOLE"}</p>
        <h1>{L ? <>তোমার চাকরি খোঁজা, <em>অটোপাইলটে।</em></> : <>Your job search, <em>on autopilot.</em></>}</h1>
        <p className="ap-sub">{L ? "প্রতিদিন সকালে নতুন মিলে যাওয়া জব, কাকে লিখবে, আর তোমার ভাষায় একটা ছোট ইমেইল। তুমি পড়বে, তুমি পাঠাবে। পুরোটাই ফ্রি।"
          : "Every morning: new roles that fit, who to write to, and a short email in your voice. You read it, you send it. All of it free."}</p>
      </header>
      <div className="ap-setup-grid">
        <div className="ap-card">
          <ol className="ap-steps">{STEPS.map((s, i) => <li key={i} className={i === step ? "on" : i < step ? "done" : ""}><button type="button" onClick={() => (i <= step || can) && setStep(i)}>{i + 1}</button></li>)}</ol>
          <PilotForm L={L} opts={opts} form={form} set={set} step={step} />
          <div className="ap-nav">
            {step > 0 && <button type="button" className="ap-btn ghost" onClick={() => setStep(step - 1)}>← {L ? "আগে" : "Back"}</button>}
            {step < STEPS.length - 1
              ? <button type="button" className="ap-btn" disabled={!can} onClick={() => setStep(step + 1)}>{L ? "পরে" : "Next"} →</button>
              : <button type="button" className="ap-btn gold" disabled={busy || (!form.roles.length && !form.categories.length)} onClick={finish}>{busy ? "…" : L ? "অটোপাইলট চালু করো 🚀" : "Start autopilot 🚀"}</button>}
          </div>
        </div>
        <FitCounter L={L} form={form} />
      </div>
    </div>
  );
}

/* ================================================================ dashboard */
const TABS = [["today", "Today", "আজ"], ["pipeline", "Pipeline", "পাইপলাইন"], ["follow", "Follow-ups", "ফলো-আপ"], ["page", "My page", "আমার পেজ"], ["settings", "Settings", "সেটিংস"]];

function Dash({ L, opts, pilot, setPilot }) {
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get("tab") || "today");
  const [drop, setDrop] = useState(null);
  const [stats, setStats] = useState(null);
  const [follow, setFollow] = useState([]);
  const [all, setAll] = useState(null);
  const [open, setOpen] = useState(null);
  const [plan, setPlan] = useState(null);
  const [queue, setQueue] = useState([]); // roles to write to, one after the other
  const loadStats = useCallback(() => {
    api("/api/autopilot/plan/").then(setPlan).catch(() => {});
    api("/api/autopilot/stats/").then(setStats).catch(() => {});
    api("/api/autopilot/followups/").then(setFollow).catch(() => {});
  }, []);
  const loadDrop = useCallback(() => api("/api/autopilot/drop/").then(setDrop).catch((e) => toast(e.message)), []);
  const loadAll = useCallback(() => api("/api/autopilot/matches/").then(setAll).catch(() => {}), []);
  useEffect(() => { loadDrop(); loadStats(); }, [loadDrop, loadStats]);
  useEffect(() => { if (tab === "pipeline") loadAll(); }, [tab, loadAll]);
  const go = (t) => { setTab(t); history.replaceState(null, "", t === "today" ? "/autopilot" : `/autopilot?tab=${t}`); };
  const [left, secs] = useCountdown(drop?.next_drop);
  const dayP = drop?.next_drop ? 1 - Math.min(1, secs / 86400) : 0;
  const nNew = drop?.matches?.filter((m) => m.status === "new").length || 0;
  const live = drop?.live ? (L ? bnNum(drop.live.toLocaleString("en-IN")) : drop.live.toLocaleString("en-IN")) : "…";

  const upd = (m) => {
    setDrop((d) => d && { ...d, matches: d.matches.map((x) => (x.id === m.id ? m : x)) });
    setAll((a) => a && a.map((x) => (x.id === m.id ? m : x)));
    if (open?.id === m.id) setOpen(m);
    loadStats();
  };
  const toggle = async () => {
    const p = await api("/api/autopilot/pilot/", { method: "PUT", body: { active: !pilot.active } });
    setPilot(p);
    toast(p.active ? (L ? "অটোপাইলট চালু" : "Autopilot is on") : (L ? "অটোপাইলট বিরতিতে" : "Autopilot paused"));
  };
  const refresh = async () => {
    try { const r = await api("/api/autopilot/drop/", { method: "POST" }); toast(r.made ? (L ? `${bnNum(r.made)}টা নতুন জব` : `${r.made} new role${r.made > 1 ? "s" : ""}`) : (L ? "এই মুহূর্তে নতুন কিছু নেই" : "Nothing new right now")); loadDrop(); }
    catch (e) { toast(e.message); }
  };
  /** Write every email of today at once, then go through them one by one. Each is still read and sent by the person. */
  const startQueue = async () => {
    try {
      const { queue: ids } = await api("/api/autopilot/prepare/", { method: "POST" });
      const d = await api("/api/autopilot/drop/");
      setDrop(d);
      const list = ids.map((id) => d.matches.find((m) => m.id === id)).filter(Boolean);
      if (!list.length) { const m = plan?.steps?.find((x) => x.k === "apply" && x.match); if (m) setOpen(await api(`/api/autopilot/matches/${m.match}/`)); return; }
      setQueue(list.slice(1)); setOpen(list[0]);
    } catch (e) { toast(e.message); }
  };
  const next = () => { setOpen(queue[0] || null); setQueue(queue.slice(1)); };
  const shut = () => { setOpen(null); setQueue([]); };
  const goal = stats ? Math.min(1, stats.sent_week / stats.goal_week) : 0;
  const nf = follow.filter((f) => f.overdue || f.today).length;

  return (
    <div className="ap-wrap">
      <header className="ap-top">
        <div className="ap-core-wrap"><HoleCore size={260} progress={dayP} pulse={drop?.matches?.length || 0} paused={!pilot.active} /></div>
        <div className="ap-top-txt">
          <p className="ap-k"><i className="ap-live" aria-hidden="true" />{L ? "মিশন কন্ট্রোল · ইভেন্ট হরাইজন" : "MISSION CONTROL · EVENT HORIZON"}</p>
          <h1 className="ap-h1">{L ? <>{pilot.name?.split(" ")[0] || "তুমি"}, আজকের <em>সিগন্যাল</em> এসে গেছে।</> : <>{pilot.name?.split(" ")[0] || "Hey"}, today's <em>signals</em> are in.</>}</h1>
          <div className="ap-scan" aria-hidden={!pilot.active}>
            <span className="ap-radar"><i /></span>
            <p>{pilot.active
              ? (L ? <><b>{live}</b>টা লাইভ জব স্ক্যান করা হয়েছে → <b>{bnNum(drop?.matches?.length ?? 0)}</b>টা তোমার জন্য লক করা</>
                : <>Scanned <b>{live}</b> live roles → <b>{drop?.matches?.length ?? 0}</b> locked in for you</>)
              : (L ? "অটোপাইলট বিরতিতে — সকালের ড্রপ বন্ধ" : "Autopilot paused — no morning drops")}</p>
          </div>
          <div className="ap-clock">
            <div><small>{L ? "পরের ড্রপ" : "NEXT DROP IN"}</small><b className="ap-mono">{pilot.active ? left : "— — —"}</b></div>
            <div><small>{L ? "লক্ষ্য" : "TARGETING"}</small><span>{pilot.roles.slice(0, 2).join(" · ") || (L ? "তোমার ফিল্ড" : "your fields")}</span></div>
            <button type="button" className={`ap-switch ${pilot.active ? "on" : ""}`} onClick={toggle} aria-pressed={pilot.active}>
              <i /><span>{pilot.active ? (L ? "চালু" : "Engaged") : (L ? "বিরতি" : "Paused")}</span></button>
          </div>
        </div>
      </header>

      <div className="ap-stats">
        <div className="ap-stat ap-goal" style={{ "--p": goal }}>
          <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle cx="22" cy="22" r="19" className="v" /></svg>
          <div><b>{stats ? `${stats.sent_week}/${stats.goal_week}` : "–"}</b><small>{L ? "এই সপ্তাহে পাঠানো" : "sent this week"}</small></div>
        </div>
        <div className="ap-stat"><small>{L ? "স্ট্রিক" : "STREAK"}</small><b>{stats?.streak ?? "–"}<em>{L ? " দিন" : " days"}</em></b><i className="ap-bars" style={{ "--n": Math.min(7, stats?.streak || 0) }} aria-hidden="true" /></div>
        <div className="ap-stat"><small>{L ? "পেজ খুলেছে" : "PAGE OPENS"}</small><b>{stats?.opened ?? "–"}</b>{stats?.unseen_opens > 0 && <em className="ap-new">+{stats.unseen_opens} {L ? "নতুন" : "new"}</em>}</div>
        <div className="ap-stat"><small>{L ? "উত্তরের হার" : "REPLY RATE"}</small><b>{stats ? stats.reply_rate : "–"}<em>%</em></b></div>
      </div>

      <nav className="ap-tabs" role="tablist">
        {TABS.map(([k, en, bn]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => go(k)}>
            {L ? bn : en}
            {k === "today" && nNew > 0 && <em>{nNew}</em>}
            {k === "follow" && nf > 0 && <em>{nf}</em>}
            {k === "page" && stats?.unseen_opens > 0 && <em className="hot">{stats.unseen_opens}</em>}
          </button>
        ))}
      </nav>

      {tab === "today" && (
        <section>
          <div className="fd-grid">
            <FlightPlan L={L} plan={plan} onApply={startQueue} onFollow={() => go("follow")} />
            {drop?.matches?.length > 1 && <OrbitMap L={L} matches={drop.matches} onOpen={setOpen} />}
          </div>
          {!drop ? <><div className="ap-skel" /><div className="ap-skel" /></> : drop.matches.length === 0 ? (
            <div className="ap-empty"><b>🌌</b><p>{L ? "আজ নতুন মিল পাওয়া যায়নি। আরও পদ বা শহর যোগ করো, অথবা আবার দেখো।" : "No new fits yet today. Add a few roles or cities, or look again."}</p>
              <div className="ap-row"><button type="button" className="ap-btn" onClick={refresh}>{L ? "আবার দেখো" : "Look again"}</button>
                <button type="button" className="ap-btn ghost" onClick={() => go("settings")}>{L ? "পছন্দ বদলাও" : "Change what I want"}</button></div></div>
          ) : (
            <>
              <div className="ap-bar"><p>{L ? `আজ ${bnNum(drop.matches.length)}টা জব তোমার জন্য বাছা হয়েছে` : `${drop.matches.length} roles picked for you today`}</p>
                <div className="ap-row"><button type="button" className="ap-btn sm" onClick={startQueue}>✍️ {L ? "সব ইমেইল লিখে দাও" : "Write all the emails"}</button>
                  <button type="button" className="ap-btn ghost sm" onClick={refresh}>↻ {L ? "আবার দেখো" : "Look again"}</button></div></div>
              <div className="ap-list">{drop.matches.map((m, i) => <MatchCard key={m.id} L={L} m={m} i={i} onChange={upd} onOpen={() => setOpen(m)} />)}</div>
            </>
          )}
        </section>
      )}
      {tab === "pipeline" && <><Insights L={L} plan={plan} /><Pipeline L={L} all={all} onOpen={setOpen} onChange={upd} /></>}
      {tab === "follow" && <Followups L={L} items={follow} reload={loadStats} />}
      {tab === "page" && <MyPage L={L} pilot={pilot} />}
      {tab === "settings" && <Settings L={L} opts={opts} pilot={pilot} onSaved={(p) => { setPilot(p); loadDrop(); }} />}

      {open && createPortal(<div className="ap-page ap-portal"><Drawer key={open.id} L={L} m={open} onClose={shut} onChange={upd} left={queue.length} onNext={queue.length ? next : null} /></div>, document.body)}
    </div>
  );
}

/* ---------------------------------------------------------------- one match */
function Score({ v }) {
  return <span className="ap-score" style={{ "--v": v / 100 }}><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" className="v" /></svg><b>{v}</b></span>;
}

function JobHead({ L, j, score }) {
  return (
    <div className="ap-jh">
      <i className="ap-logo" style={{ background: j.company.color || "#6D28D9" }}>{j.company.name[0]}</i>
      <div className="ap-jt">
        <Link to={`/jobs/${j.id}`} className="ap-title">{j.title}</Link>
        <p>{j.company.name} · {j.remote ? (L ? "রিমোট" : "Remote") : j.location}{money(j, L) && <> · <b className="ap-pay">{money(j, L)}</b></>} · {ago(j.posted_at, L)}</p>
      </div>
      {score != null && <Score v={score} />}
    </div>
  );
}

function MatchCard({ L, m, i, onChange, onOpen }) {
  const [busy, setBusy] = useState(false);
  const set = async (status) => {
    setBusy(true);
    try { onChange(await api(`/api/autopilot/matches/${m.id}/`, { method: "PATCH", body: { status } })); } catch (e) { toast(e.message); }
    setBusy(false);
  };
  const st = m.status;
  return (
    <article className={`ap-match st-${st}`} style={{ "--i": i }}>
      <JobHead L={L} j={m.job} score={m.score} />
      {m.caution && <p className="ap-caution">⚠️ {L ? "সাবধান: এই পোস্টিং" : "Careful: this posting"} {m.caution}. {L ? "কখনো টাকা দিয়ে চাকরি নিও না।" : "Never pay to get a job."}</p>}
      <div className="ap-why">{m.reasons.map((r) => <span key={r.k} className={`k-${r.k}`}>{L ? r.bn : r.en}</span>)}</div>
      {m.gaps?.length > 0 && <p className="ap-gap">{L ? "পোস্টিং আরও চায়:" : "The posting also asks for:"} {m.gaps.map((g) => <Link key={g} to="/learn">{g}</Link>)}</p>}
      <div className="ap-acts">
        {st === "sent" || st === "replied" || st === "interview" || st === "offer"
          ? <button type="button" className="ap-btn sm ghost" onClick={onOpen}>✉️ {L ? "ইমেইল দেখো" : "See email"}</button>
          : <button type="button" className="ap-btn sm gold" onClick={onOpen}>✍️ {L ? "ইমেইল লেখো ও পাঠাও" : "Write & send email"}</button>}
        {st === "new" && <button type="button" className="ap-btn sm ghost" disabled={busy} onClick={() => set("saved")}>☆ {L ? "রাখো" : "Save"}</button>}
        {(st === "new" || st === "saved") && <button type="button" className="ap-btn sm ghost" disabled={busy} onClick={() => set("skipped")}>{L ? "বাদ দাও" : "Skip"}</button>}
        {st === "skipped" && <button type="button" className="ap-btn sm ghost" disabled={busy} onClick={() => set("new")}>↺ {L ? "ফিরিয়ে আনো" : "Undo"}</button>}
        {st !== "skipped" && <Link className="ap-btn sm ghost" to={`/studio?job=${m.job.id}`}>📄 {L ? "সিভি সাজাও" : "Tailor CV"}</Link>}
        {st !== "skipped" && <Link className="ap-btn sm ghost" to={`/interview/live?job=${m.job.id}`}>🎙 {L ? "প্র্যাকটিস" : "Practise"}</Link>}
        {st !== "new" && st !== "skipped" && <span className={`ap-st st-${st}`}>{STATUS_TXT[st]?.[L ? 1 : 0]}</span>}
        {m.pitch?.opens > 0 && <span className="ap-opened">👀 {L ? "পেজ খুলেছে" : "Opened your page"}</span>}
      </div>
    </article>
  );
}

const STATUS_TXT = { new: ["New", "নতুন"], saved: ["Saved", "রাখা"], skipped: ["Skipped", "বাদ"], sent: ["Emailed", "ইমেইল পাঠানো"], replied: ["Replied", "উত্তর দিয়েছে"],
  interview: ["Interview", "ইন্টারভিউ"], offer: ["Offer 🎉", "অফার 🎉"], closed: ["Closed", "বন্ধ"] };

/* ---------------------------------------------------------------- the email drawer */
function Drawer({ L, m: m0, onClose, onChange, left = 0, onNext }) {
  const [m, setM] = useState(m0);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    api(`/api/autopilot/matches/${m0.id}/`).then((x) => { setM(x); setD(x.pitch); }).catch((e) => toast(e.message));
    const k = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => { removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [m0.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (x) => { setM(x); setD(x.pitch); onChange(x); };
  const rewrite = async (body) => {
    setBusy("rw");
    try { take(await api(`/api/autopilot/matches/${m.id}/pitch/`, { method: "POST", body: { to_name: d.to_name, ...body } })); } catch (e) { toast(e.message); }
    setBusy("");
  };
  const save = async () => {
    const x = await api(`/api/autopilot/matches/${m.id}/pitch/`, { method: "PATCH", body: { to_email: d.to_email, to_name: d.to_name, subject: d.subject, body: d.body } });
    take(x);
    return x;
  };
  const send = async (how) => {
    try {
      await save();
      if (how === "copy") { await navigator.clipboard.writeText(`${d.subject}\n\n${d.body}`); toast(L ? "কপি হয়েছে" : "Copied"); return; }
      open(how === "gmail" ? gmail(d.to_email, d.subject, d.body) : mailto(d.to_email, d.subject, d.body), "_blank", "noopener");
    } catch (e) { toast(e.message); }
  };
  const sent = async () => {
    setBusy("sent");
    try { await save(); take(await api(`/api/autopilot/matches/${m.id}/sent/`, { method: "POST" })); confetti(); toast(L ? "দারুণ! ৩ দিন পর ফলো-আপ মনে করিয়ে দেব।" : "Nice! I'll remind you to follow up in 3 days."); }
    catch (e) { toast(e.message); }
    setBusy("");
  };
  const status = async (s) => take(await api(`/api/autopilot/matches/${m.id}/`, { method: "PATCH", body: { status: s } }));
  const isSent = !!d?.sent_at;
  return (
    <div className="ap-drawer-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="ap-drawer" role="dialog" aria-modal="true" aria-label={m.job.title} tabIndex={-1} ref={ref}>
        <button type="button" className="ap-x" onClick={onClose} aria-label={L ? "বন্ধ" : "Close"}>×</button>
        <JobHead L={L} j={m.job} score={m.score} />
        {!d ? <div className="ap-skel tall" /> : (
          <>
            <div className="ap-to">
              <label><span>{L ? "কাকে" : "To"}</span>
                <input type="email" value={d.to_email} onChange={(e) => setD({ ...d, to_email: e.target.value })} placeholder={L ? "এইচআর-এর ইমেইল" : "Hiring person's email"} disabled={isSent} /></label>
              <label><span>{L ? "নাম (জানলে)" : "Name (if you know)"}</span>
                <input value={d.to_name} onChange={(e) => setD({ ...d, to_name: e.target.value })} onBlur={() => d.to_name !== m.pitch.to_name && !isSent && rewrite({})} placeholder={L ? "যেমন নুসরাত জাহান" : "e.g. Nusrat Jahan"} disabled={isSent} /></label>
            </div>
            {d.contact_kind && <p className="ap-src">✓ {d.contact_kind === "posting" ? (L ? "ঠিকানাটা পোস্টিং থেকে" : "Address from the posting") : d.contact_kind === "company" ? (L ? "কোম্পানির এইচআর ইনবক্স" : "The company's HR inbox") : (L ? "তুমি দিয়েছ" : "Added by you")}</p>}
            {!d.to_email && (
              <div className="ap-help"><b>{L ? "কাকে লিখবে খুঁজে নাও:" : "Find who to write to:"}</b>
                {(m.help || []).map((h) => <a key={h.k} href={h.url} target="_blank" rel="noopener noreferrer">{L ? h.bn : h.en} ↗</a>)}
                <small>{L ? "আমরা কারো ঠিকানা আন্দাজ করি না — শুধু যা প্রকাশিত।" : "We never guess anyone's address — only what's published."}</small></div>
            )}
            {!isSent && (
              <div className="ap-row wrap">
                <div className="ap-seg sm">{Object.entries(TONE_TXT).map(([v, [en, bn]]) => <button key={v} type="button" className={d.tone === v ? "on" : ""} disabled={!!busy} onClick={() => rewrite({ tone: v })}>{L ? bn : en}</button>)}</div>
                <div className="ap-seg sm"><button type="button" className={d.lang === "en" ? "on" : ""} disabled={!!busy} onClick={() => rewrite({ lang: "en" })}>EN</button>
                  <button type="button" className={d.lang === "bn" ? "on" : ""} disabled={!!busy} onClick={() => rewrite({ lang: "bn" })}>বাং</button></div>
              </div>
            )}
            <label className="ap-field"><span>{L ? "বিষয়" : "Subject"}</span><input value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} disabled={isSent} /></label>
            <label className="ap-field"><span>{L ? "ইমেইল" : "Email"} <em>{d.body.split(/\s+/).filter(Boolean).length} {L ? "শব্দ" : "words"}</em></span>
              <textarea rows={12} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} disabled={isSent} className={busy === "rw" ? "busy" : ""} /></label>
            {!isSent ? (
              <>
                <div className="ap-row wrap">
                  <button type="button" className="ap-btn gold" onClick={() => send("gmail")}>✉️ {L ? "Gmail-এ খোলো" : "Open in Gmail"}</button>
                  <button type="button" className="ap-btn ghost" onClick={() => send("mail")}>{L ? "মেইল অ্যাপ" : "Mail app"}</button>
                  <button type="button" className="ap-btn ghost" onClick={() => send("copy")}>{L ? "কপি" : "Copy"}</button>
                </div>
                <button type="button" className="ap-btn wide" disabled={busy === "sent"} onClick={sent}>✓ {L ? "পাঠিয়েছি — ফলো-আপ মনে করিয়ে দিও" : "I sent it — remind me to follow up"}</button>
                <p className="ap-hint">{L ? "আমরা তোমার হয়ে কিছু পাঠাই না। Gmail খুলবে, তুমি দেখে Send চাপবে।" : "Nothing is sent for you. Gmail opens with the email ready; you check it and press Send."}</p>
                {m.job.apply_url && <p className="ap-hint">{L ? "সাথে তাদের সাইটেও আবেদন করো:" : "Also apply on their site:"} <a href={m.job.apply_url} target="_blank" rel="noopener noreferrer">{L ? "আবেদন পেজ" : "application page"} ↗</a></p>}
              </>
            ) : (
              <div className="ap-sentbox">
                <p>✓ {L ? "পাঠানো হয়েছে" : "Sent"} {ago(d.sent_at, L)}{d.opens > 0 && <> · 👀 {L ? `পেজ ${bnNum(d.opens)} বার খুলেছে` : `page opened ${d.opens}×`}</>}</p>
                <ol className="ap-fu">{d.followups.map((f) => <li key={f.day} className={f.sent_at ? "done" : ""}>{L ? `দিন ${bnNum(f.day)}` : `Day ${f.day}`} · {f.due}{f.sent_at && " ✓"}</li>)}</ol>
                <p className="ap-mini">{L ? "কী হলো?" : "What happened?"}</p>
                <div className="ap-row wrap">{["replied", "interview", "offer", "closed"].map((s) => (
                  <button key={s} type="button" className={`ap-btn sm ${m.status === s ? "gold" : "ghost"}`} onClick={() => { status(s); if (s === "offer") confetti(); }}>{STATUS_TXT[s][L ? 1 : 0]}</button>))}</div>
              </div>
            )}
          </>
        )}
        {d && onNext && <div className="ap-next"><span>{L ? `আরও ${bnNum(left)}টা ইমেইল তৈরি আছে` : `${left} more ready to read`}</span><button type="button" className="ap-btn sm gold" onClick={onNext}>{L ? "পরেরটা" : isSent ? "Next role" : "Skip to next"} →</button></div>}
      </aside>
    </div>
  );
}

/* ---------------------------------------------------------------- pipeline */
const COLS = [["saved", "☆"], ["sent", "✉️"], ["replied", "💬"], ["interview", "🎤"], ["offer", "🎉"]];
function Pipeline({ L, all, onOpen, onChange }) {
  if (!all) return <div className="ap-skel tall" />;
  const move = async (m, status) => onChange(await api(`/api/autopilot/matches/${m.id}/`, { method: "PATCH", body: { status } }));
  return (
    <div className="ap-kanban">
      {COLS.map(([c, ic]) => {
        const items = all.filter((m) => m.status === c);
        return (
          <section key={c} className={`ap-col c-${c}`}>
            <h3>{ic} {STATUS_TXT[c][L ? 1 : 0]} <em>{items.length}</em></h3>
            {items.length === 0 ? <p className="ap-none">{L ? "এখনো কিছু নেই" : "Nothing yet"}</p> : items.map((m) => (
              <article key={m.id} className="ap-kcard">
                <button type="button" onClick={() => onOpen(m)}><b>{m.job.title}</b><small>{m.job.company.name}</small>{m.pitch?.opens > 0 && <i>👀</i>}</button>
                <select value={m.status} onChange={(e) => move(m, e.target.value)} aria-label={L ? "অবস্থা বদলাও" : "Move to"}>
                  {[...COLS.map((x) => x[0]), "closed"].map((s) => <option key={s} value={s}>{STATUS_TXT[s][L ? 1 : 0]}</option>)}
                </select>
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- follow-ups */
function Followups({ L, items, reload }) {
  const done = async (f, status) => {
    if (status) await api(`/api/autopilot/matches/${f.match}/`, { method: "PATCH", body: { status } });
    else await api(`/api/autopilot/matches/${f.match}/followups/${f.day}/sent/`, { method: "POST" });
    reload();
  };
  if (!items.length) return <div className="ap-empty"><b>📭</b><p>{L ? "কোনো ফলো-আপ বাকি নেই। ইমেইল পাঠালে ৩, ৫ আর ৭ দিন পর এখানে আসবে।" : "No follow-ups waiting. After you send an email, nudges appear here on day 3, 5 and 7."}</p></div>;
  return (
    <div className="ap-list">
      {items.map((f) => (
        <article key={`${f.match}-${f.day}`} className={`ap-match ${f.overdue ? "late" : f.today ? "due" : ""}`}>
          <JobHead L={L} j={f.job} />
          <p className="ap-due">{f.overdue ? (L ? "সময় পেরিয়ে গেছে" : "Overdue") : f.today ? (L ? "আজ" : "Due today") : (L ? "আসছে" : "Coming up")} · {L ? `দিন ${bnNum(f.day)}` : `Day ${f.day}`} · {f.due}</p>
          <pre className="ap-pre">{f.body}</pre>
          <div className="ap-acts">
            <a className="ap-btn sm gold" href={gmail(f.to_email, f.subject, f.body)} target="_blank" rel="noopener noreferrer">✉️ {L ? "Gmail-এ খোলো" : "Open in Gmail"}</a>
            <button type="button" className="ap-btn sm ghost" onClick={() => done(f)}>✓ {L ? "পাঠিয়েছি" : "Sent"}</button>
            <button type="button" className="ap-btn sm ghost" onClick={() => done(f, "replied")}>💬 {L ? "উত্তর দিয়েছে" : "They replied"}</button>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- my page */
function MyPage({ L, pilot }) {
  const [opens, setOpens] = useState(null);
  useEffect(() => { api("/api/autopilot/opens/").then(setOpens).catch(() => setOpens([])); }, []);
  const url = pilot.page_url;
  const path = useMemo(() => { try { return new URL(url).pathname; } catch { return `/p/${pilot.slug}`; } }, [url, pilot.slug]);
  return (
    <div className="ap-pagegrid">
      <section className="ap-card">
        <h3>{L ? "তোমার পেজ" : "Your page"}</h3>
        <p className="ap-hint">{L ? "প্রতিটা ইমেইলে এই পেজের লিংক থাকে। কোনো কোম্পানি ইমেইল থেকে খুললেই তুমি জানবে — এখানে আর ইমেইলে।"
          : "Every email links to this page. The moment a company opens it from your email, you'll know — here and by email."}</p>
        <div className="ap-link"><code>{url}</code><button type="button" className="ap-btn sm" onClick={() => { navigator.clipboard.writeText(url); toast(L ? "কপি হয়েছে" : "Copied"); }}>{L ? "কপি" : "Copy"}</button></div>
        <div className="ap-row wrap"><Link className="ap-btn ghost sm" to={`${path}?preview=1`} target="_blank">{L ? "পেজ দেখো" : "View page"} ↗</Link>
          <Link className="ap-btn ghost sm" to="/me">{L ? "নাম, স্কিল বদলাও" : "Edit name & skills"}</Link></div>
        {!pilot.page_on && <p className="ap-caution">{L ? "পেজ বন্ধ আছে — সেটিংসে চালু করো।" : "Your page is off — turn it on in Settings."}</p>}
      </section>
      <section className="ap-card">
        <h3>{L ? "কে দেখেছে" : "Who looked"}</h3>
        {!opens ? <div className="ap-skel" /> : opens.length === 0 ? <p className="ap-none">{L ? "এখনো কেউ খোলেনি। ইমেইল পাঠাও, তারপর এখানে দেখো।" : "Nobody yet. Send a few emails, then watch this space."}</p> : (
          <ul className="ap-opens">{opens.map((o, i) => <li key={i} className={o.seen ? "" : "new"}><i>👀</i><div><b>{o.company || (L ? "কেউ একজন" : "Someone")}</b><small>{o.role}</small></div><time>{ago(o.at, L)}</time></li>)}</ul>
        )}
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- settings */
function Settings({ L, opts, pilot, onSaved }) {
  const [form, setForm] = useState(() => ({ ...pick(pilot), per_day: pilot.per_day, page_on: pilot.page_on, email_alerts: pilot.email_alerts }));
  const [busy, setBusy] = useState(false);
  const set = (d) => setForm((f) => ({ ...f, ...d }));
  const save = async () => {
    setBusy(true);
    try { onSaved(await api("/api/autopilot/pilot/", { method: "PUT", body: form })); toast(L ? "সেভ হয়েছে" : "Saved"); } catch (e) { toast(e.message); }
    setBusy(false);
  };
  return (
    <div className="ap-setup-grid">
      <div className="ap-card">
        <PilotForm L={L} opts={opts} form={form} set={set} />
        <section className="ap-q"><h3>{L ? "অটোপাইলট" : "Autopilot"}</h3>
          <label className="ap-field"><span>{L ? `দিনে কতটা জব (সর্বোচ্চ ${bnNum(opts.max_per_day)})` : `Roles per day (up to ${opts.max_per_day})`}: <b>{form.per_day}</b></span>
            <input type="range" min="1" max={opts.max_per_day} value={form.per_day} onChange={(e) => set({ per_day: Number(e.target.value) })} /></label>
          <label className="ap-check"><input type="checkbox" checked={form.page_on} onChange={(e) => set({ page_on: e.target.checked })} />{L ? "আমার পেজ চালু (ইমেইলে লিংক যাবে)" : "My page is on (emails link to it)"}</label>
          <label className="ap-check"><input type="checkbox" checked={form.email_alerts} onChange={(e) => set({ email_alerts: e.target.checked })} />{L ? "কেউ পেজ খুললে আমাকে ইমেইল করো" : "Email me when a company opens my page"}</label>
        </section>
        <button type="button" className="ap-btn gold wide" disabled={busy || (!form.roles.length && !form.categories.length)} onClick={save}>{busy ? "…" : L ? "সেভ করো" : "Save"}</button>
      </div>
      <FitCounter L={L} form={pick(form)} />
    </div>
  );
}
