import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useT } from "../i18n";
import "../styles/autopilot-public.css";

/**
 * PILOT PAGE — /p/:slug
 * The candidate's one-page profile that recruiters open from the candidate's emails.
 * The `r` query param is passed through to the API unchanged (it records the open).
 */

/** Accepts a full URL or a bare handle and returns a safe https URL (or "" for anything odd). */
function extUrl(v, base) {
  const s = (v || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return `https://${s}`;
  if (base && /^@?[\w.-]+$/.test(s)) return `${base}${s.replace(/^@/, "")}`;
  return "";
}
const safeHref = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

function Skeleton() {
  return (
    <div className="app-pp-card" aria-busy="true">
      <div className="app-skel app-skel-light" style={{ width: 72, height: 72, borderRadius: 20 }} />
      <div className="app-skel app-skel-light app-skel-line" style={{ width: "60%", height: 34, marginTop: 20 }} />
      <div className="app-skel app-skel-light app-skel-line" style={{ width: "85%" }} />
      <div className="app-skel app-skel-light app-skel-line" style={{ width: "40%" }} />
      <div className="app-skel app-skel-light app-skel-block" style={{ height: 120, marginTop: 24 }} />
    </div>
  );
}

function Footer() {
  const t = useT();
  return (
    <footer className="app-pp-foot">
      {t("Made with", "তৈরি হয়েছে")} <Link to="/">Sonarhorin</Link>{t("", " দিয়ে")}
    </footer>
  );
}

export default function PilotPage() {
  const t = useT();
  const { slug } = useParams();
  const [params] = useSearchParams();
  const r = params.get("r");
  const [p, setP] = useState(null);
  const [state, setState] = useState("loading"); // loading | ok | missing | error
  const asked = useRef("");

  const load = () => {
    setState("loading");
    const qs = r != null ? `?r=${encodeURIComponent(r)}` : "";
    api(`/api/autopilot/page/${encodeURIComponent(slug)}/${qs}`)
      .then((d) => { setP(d); setState("ok"); })
      .catch((e) => setState(e.status === 404 ? "missing" : "error"));
  };

  useEffect(() => {
    // Fetch once per slug + token (StrictMode runs effects twice in dev; don't record two opens).
    const key = `${slug}|${r ?? ""}`;
    if (asked.current === key) return;
    asked.current = key;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, r]);

  useEffect(() => {
    if (!p?.name) return undefined;
    const prev = document.title;
    document.title = `${p.name}${p.headline ? ` — ${p.headline}` : ""}`;
    return () => { document.title = prev; };
  }, [p]);

  if (state === "loading") return <div className="app-pp"><Skeleton /><Footer /></div>;

  if (state === "missing" || state === "error") {
    const missing = state === "missing";
    return (
      <div className="app-pp">
        <div className="app-pp-card app-pp-404">
          <span className="app-pp-404-mark" aria-hidden="true">{missing ? "?" : "!"}</span>
          <h1>{missing ? t("This page isn't available", "এই পেজটি পাওয়া যাচ্ছে না") : t("Couldn't load this page", "পেজটি লোড করা গেল না")}</h1>
          <p>{missing
            ? t("The link may be old, or the candidate has turned their page off for now.", "লিংকটা পুরনো হতে পারে, অথবা প্রার্থী আপাতত পেজটি বন্ধ রেখেছেন।")
            : t("Something went wrong on our side. Please try again in a moment.", "আমাদের দিকে একটা সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।")}</p>
          {missing
            ? <Link to="/" className="app-pp-btn">{t("Go to Sonarhorin", "সোনার হরিণে যান")}</Link>
            : <button type="button" className="app-pp-btn" onClick={load}>{t("Try again", "আবার চেষ্টা করুন")}</button>}
        </div>
        <Footer />
      </div>
    );
  }

  const initials = (p.name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const degree = [p.major, p.university].filter(Boolean).join(t(", ", ", "));
  const degreeLine = [degree, p.year ? t(`Class of ${p.year}`, `${p.year} ব্যাচ`) : ""].filter(Boolean).join(" · ");
  const roles = p.roles || [];
  const skills = p.skills || [];
  const proof = (p.proof || []).filter((x) => x && (x.title || x.url));
  const tests = (p.assessments || []).filter((a) => a && a.code);
  const linkedin = extUrl(p.linkedin, "https://www.linkedin.com/in/");
  const github = extUrl(p.github, "https://github.com/");

  return (
    <div className="app-pp">
      <main className="app-pp-card">
        <header className="app-pp-head">
          <span className="app-pp-avatar" aria-hidden="true">{initials}</span>
          <div>
            <h1 className="app-pp-name">{p.name}</h1>
            {p.headline && <p className="app-pp-headline">{p.headline}</p>}
            {degreeLine && <p className="app-pp-degree">🎓 {degreeLine}</p>}
          </div>
        </header>

        {p.pitch && <blockquote className="app-pp-pitch">{p.pitch}</blockquote>}

        {(linkedin || github || p.portfolio) && (
          <nav className="app-pp-links" aria-label={t("Links", "লিংক")}>
            {linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>}
            {github && <a href={github} target="_blank" rel="noopener noreferrer">GitHub ↗</a>}
            {p.portfolio && <Link to={`/u/${encodeURIComponent(p.portfolio)}`}>{t("Portfolio", "পোর্টফোলিও")} →</Link>}
          </nav>
        )}

        {roles.length > 0 && (
          <section className="app-pp-sec">
            <h2>{t("Looking for", "যে ধরনের কাজ খুঁজছি")}</h2>
            <ul className="app-pp-chips app-pp-chips-role">{roles.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        )}

        {skills.length > 0 && (
          <section className="app-pp-sec">
            <h2>{t("Skills", "স্কিল")}</h2>
            <ul className="app-pp-chips">{skills.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        )}

        {tests.length > 0 && (
          <section className="app-pp-sec">
            <h2>{t("Verified assessments", "যাচাই করা অ্যাসেসমেন্ট")}</h2>
            <ul className="app-pp-badges">
              {tests.map((a) => (
                <li key={a.code}>
                  <Link to={`/assessments/r/${encodeURIComponent(a.code)}`} className="app-pp-badge">
                    <span className="app-pp-badge-score">{a.score}</span>
                    <span className="app-pp-badge-txt">
                      <b>{a.track}</b>
                      <small>✓ {t("Verified result", "যাচাই করা ফলাফল")}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {proof.length > 0 && (
          <section className="app-pp-sec">
            <h2>{t("Things I made", "আমার বানানো কাজ")}</h2>
            <ul className="app-pp-proof">
              {proof.map((x, i) => {
                const href = safeHref(x.url);
                const inner = (
                  <>
                    <b>{x.title || hostOf(href) || x.url}</b>
                    {href && <small>{hostOf(href)} ↗</small>}
                  </>
                );
                return (
                  <li key={`${x.url}-${i}`}>
                    {href
                      ? <a href={href} target="_blank" rel="noopener noreferrer" className="app-pp-proof-card">{inner}</a>
                      : <div className="app-pp-proof-card">{inner}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
