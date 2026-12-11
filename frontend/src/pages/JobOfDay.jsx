import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang, useT } from "../i18n";
import "../styles/autopilot-public.css";

/**
 * JOB OF THE DAY — /jotd
 * One hand-picked fresher role a day, a live wire of the newest roles, and the last six picks.
 * Everything here is free and clickable.
 */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnNum = (s, bn) => (bn ? String(s).replace(/\d/g, (d) => BN_DIGITS[d]) : String(s));
const pad = (n) => String(n).padStart(2, "0");

function money(n, bn) {
  if (n == null) return "";
  return bnNum(Number(n).toLocaleString("en-IN"), bn);
}

function salaryText(job, t, bn) {
  const { salary_min: lo, salary_max: hi } = job;
  if (lo == null && hi == null) return "";
  const range = lo != null && hi != null && lo !== hi ? `${money(lo, bn)}–${money(hi, bn)}` : money(lo ?? hi, bn);
  return `৳${range} ${t("/month", "/মাস")}`;
}

function placeText(job, t) {
  const parts = [];
  if (job.location) parts.push(job.location);
  if (job.remote) parts.push(t("Remote", "রিমোট"));
  return parts.join(" · ");
}

function ago(iso, t, bn, now) {
  if (!iso) return "";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return t("just now", "এইমাত্র");
  const m = Math.round(s / 60);
  if (m < 60) return t(`${m}m ago`, `${bnNum(m, bn)} মিনিট আগে`);
  const h = Math.round(m / 60);
  if (h < 24) return t(`${h}h ago`, `${bnNum(h, bn)} ঘণ্টা আগে`);
  const d = Math.round(h / 24);
  return t(`${d}d ago`, `${bnNum(d, bn)} দিন আগে`);
}

function dayLabel(date, bn) {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(bn ? "bn-BD" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function catName(c, bn) {
  if (!c) return "";
  return (bn ? c.bn : c.en) || c.en || c.bn || "";
}

function Badge({ company, size = "md" }) {
  const name = company?.name || "?";
  return (
    <span className={`app-jotd-badge app-jotd-badge-${size}`} style={{ "--c": company?.color || "#7C5CFF" }} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Ticks every second; returns the current time in ms. Slower ticks when motion is reduced still keep it correct. */
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function Countdown({ nextAt, onDue }) {
  const t = useT();
  const [lang] = useLang();
  const bn = lang === "bn";
  const now = useNow(1000);
  const target = nextAt ? new Date(nextAt).getTime() : NaN;
  const left = Number.isNaN(target) ? 0 : Math.max(0, Math.floor((target - now) / 1000));
  useEffect(() => {
    if (!Number.isNaN(target) && left === 0) onDue?.();
  }, [left, target, onDue]);
  if (Number.isNaN(target)) return null;
  const hms = `${pad(Math.floor(left / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
  return (
    <p className="app-jotd-count" aria-live="off">
      <span className="app-jotd-pulse" aria-hidden="true" />
      {t("Next card in", "পরের কার্ড")} <time dateTime={nextAt}>{bnNum(hms, bn)}</time>
      {bn ? " পরে" : ""}
    </p>
  );
}

function Hero({ job, nextAt, onDue }) {
  const t = useT();
  const [lang] = useLang();
  const bn = lang === "bn";
  const salary = salaryText(job, t, bn);
  const place = placeText(job, t);
  return (
    <article className="app-jotd-hero" style={{ "--c": job.company?.color || "#7C5CFF" }}>
      <div className="app-jotd-hero-top">
        <span className="app-jotd-kicker">{t("TODAY'S PICK", "আজকের বাছাই")}</span>
        <Countdown nextAt={nextAt} onDue={onDue} />
      </div>
      <div className="app-jotd-hero-head">
        <Badge company={job.company} size="lg" />
        <div className="app-jotd-hero-id">
          <h2 className="app-jotd-hero-title">{job.title}</h2>
          <p className="app-jotd-hero-co">{job.company?.name}</p>
        </div>
      </div>
      <ul className="app-jotd-facts">
        {place && <li><span aria-hidden="true">📍</span>{place}</li>}
        {salary && <li className="app-jotd-gold"><span aria-hidden="true">৳</span>{salary.replace(/^৳/, "")}</li>}
        {job.category && <li>{catName(job.category, bn)}</li>}
        {job.job_type && <li>{job.job_type}</li>}
      </ul>
      {job.fresher && <span className="app-jotd-chip app-jotd-chip-fresh">✦ {t("Fresher friendly", "ফ্রেশারদের জন্য")}</span>}
      {job.description && <p className="app-jotd-desc">{job.description}</p>}
      <div className="app-jotd-actions">
        <Link to={`/jobs/${job.id}`} className="app-jotd-btn app-jotd-btn-gold">{t("See the job", "চাকরিটা দেখো")} →</Link>
        {job.apply_url && (
          <a href={job.apply_url} target="_blank" rel="noopener noreferrer" className="app-jotd-btn app-jotd-btn-ghost">
            {t("Apply on their site", "ওদের সাইটে আবেদন করো")} ↗
          </a>
        )}
      </div>
    </article>
  );
}

function WireRow({ job, now }) {
  const t = useT();
  const [lang] = useLang();
  const bn = lang === "bn";
  const place = placeText(job, t);
  return (
    <li>
      <Link to={`/jobs/${job.id}`} className="app-jotd-wire-row">
        <Badge company={job.company} size="sm" />
        <span className="app-jotd-wire-main">
          <b>{job.title}</b>
          <small>{[job.company?.name, place].filter(Boolean).join(" · ")}</small>
        </span>
        <time className="app-jotd-wire-ago" dateTime={job.posted_at}>{ago(job.posted_at, t, bn, now)}</time>
      </Link>
    </li>
  );
}

function Stars() {
  return <div className="app-cosmos-stars" aria-hidden="true"><i /><i /><i /></div>;
}

export default function JobOfDay() {
  const t = useT();
  const [lang] = useLang();
  const bn = lang === "bn";
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const now = useNow(30000);

  const load = useCallback(() => {
    setErr("");
    api("/api/autopilot/jotd/").then(setData).catch((e) => setErr(e.message || "error"));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const prev = document.title;
    document.title = bn ? "আজকের চাকরি — সোনার হরিণ" : "Job of the day — Sonarhorin";
    return () => { document.title = prev; };
  }, [bn]);

  // When the countdown hits zero, fetch tomorrow's card (once, a few seconds after midnight).
  const onDue = useCallback(() => { setTimeout(load, 3000); }, [load]);

  const wire = data?.wire || [];
  const earlier = data?.earlier || [];
  const count = data?.today_count ?? wire.length;

  return (
    <div className="app-cosmos app-jotd">
      <Stars />
      <header className="app-jotd-head">
        <p className="app-cosmos-k">{t("JOB OF THE DAY", "আজকের চাকরি")}</p>
        <h1 className="app-cosmos-h1">
          {t("One great fresher role.", "একটা দারুণ ফ্রেশার চাকরি।")} <em>{t("Every day.", "প্রতিদিন।")}</em>
        </h1>
        <p className="app-cosmos-sub">
          {t("Hand-picked each midnight (Dhaka time) from the newest openings. Free, no sign-up needed.",
            "প্রতি রাত ১২টায় (ঢাকা সময়) নতুন চাকরিগুলো থেকে বাছাই করা। ফ্রি, সাইন-আপ লাগবে না।")}
        </p>
      </header>

      {err ? (
        <div className="app-cosmos-error" role="alert">
          <p>{t("Couldn't load today's card.", "আজকের কার্ড লোড করা গেল না।")}</p>
          <button type="button" className="app-jotd-btn app-jotd-btn-ghost" onClick={load}>{t("Try again", "আবার চেষ্টা করো")}</button>
        </div>
      ) : !data ? (
        <div className="app-jotd-grid" aria-busy="true" aria-label={t("Loading", "লোড হচ্ছে")}>
          <div className="app-skel app-skel-hero" />
          <div className="app-skel app-skel-side" />
        </div>
      ) : (
        <>
          <div className="app-jotd-grid">
            {data.job ? (
              <Hero job={data.job} nextAt={data.next_at} onDue={onDue} />
            ) : (
              <article className="app-jotd-hero app-jotd-hero-empty">
                <span className="app-jotd-kicker">{t("TODAY'S PICK", "আজকের বাছাই")}</span>
                <h2 className="app-jotd-hero-title">{t("Today's card is being picked.", "আজকের কার্ড বাছাই চলছে।")}</h2>
                <p className="app-jotd-desc">{t("Check the live wire for fresh roles, or browse all jobs.", "নতুন চাকরি দেখতে লাইভ ওয়্যার দেখো, অথবা সব চাকরি ঘুরে দেখো।")}</p>
                <Countdown nextAt={data.next_at} onDue={onDue} />
                <div className="app-jotd-actions">
                  <Link to="/jobs" className="app-jotd-btn app-jotd-btn-gold">{t("Browse all jobs", "সব চাকরি দেখো")} →</Link>
                </div>
              </article>
            )}

            <section className="app-jotd-wire" aria-labelledby="app-jotd-wire-h">
              <header>
                <span className="app-jotd-live"><span className="app-jotd-pulse" aria-hidden="true" />{t("LIVE WIRE", "লাইভ ওয়্যার")}</span>
                <h2 id="app-jotd-wire-h">
                  {bn ? `আজ ${bnNum(count, true)}টি নতুন চাকরি` : `${count} new ${count === 1 ? "role" : "roles"} today`}
                </h2>
              </header>
              {wire.length ? (
                <ul className="app-jotd-wire-list">
                  {wire.map((j) => <WireRow key={j.id} job={j} now={now} />)}
                </ul>
              ) : (
                <p className="app-jotd-muted">{t("No new roles in the last 24 hours yet.", "গত ২৪ ঘণ্টায় এখনো নতুন চাকরি আসেনি।")}</p>
              )}
              <Link to="/jobs" className="app-jotd-more">{t("All jobs", "সব চাকরি")} →</Link>
            </section>
          </div>

          {earlier.length > 0 && (
            <section className="app-jotd-earlier" aria-labelledby="app-jotd-earlier-h">
              <h2 id="app-jotd-earlier-h">{t("Earlier picks", "আগের বাছাইগুলো")}</h2>
              <ul className="app-jotd-earlier-row">
                {earlier.map((j) => (
                  <li key={`${j.date}-${j.id}`}>
                    <Link to={`/jobs/${j.id}`} className="app-jotd-pick" style={{ "--c": j.company?.color || "#7C5CFF" }}>
                      <small className="app-jotd-pick-date">{dayLabel(j.date, bn)}</small>
                      <Badge company={j.company} size="sm" />
                      <b>{j.title}</b>
                      <span>{j.company?.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <Link to="/autopilot" className="app-jotd-cta">
        <span className="app-jotd-cta-orb" aria-hidden="true" />
        <span className="app-jotd-cta-text">
          <b>{t("Let Autopilot find roles that fit you every morning — free", "অটোপাইলট প্রতিদিন সকালে তোমার মতো চাকরি খুঁজে দেবে — ফ্রি")}</b>
          <small>{t("Tell it your skills once. It does the searching.", "একবার তোমার স্কিল বলো। খোঁজার কাজটা ও করবে।")}</small>
        </span>
        <span className="app-jotd-cta-go" aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
