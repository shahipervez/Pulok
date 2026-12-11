import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useLang, useT } from "../i18n";
import "../styles/autopilot-public.css";

/**
 * COLD EMAIL WRITER — /tools/cold-email
 * Paste a posting, add who you are, get a short email that only mentions skills the posting asks for.
 */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnNum = (s, bn) => (bn ? String(s).replace(/\d/g, (d) => BN_DIGITS[d]) : String(s));

const EMPTY = {
  name: "", title: "", company: "", to_name: "", to_email: "", skills: "", posting: "",
  pitch: "", proof_title: "", proof_url: "", major: "", university: "",
};

function Field({ label, hint, required, children, wide }) {
  return (
    <label className={`app-ce-field${wide ? " app-ce-wide" : ""}`}>
      <span className="app-ce-label">{label}{required && <i aria-hidden="true"> *</i>}</span>
      {children}
      {hint && <small className="app-ce-hint">{hint}</small>}
    </label>
  );
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

/** Rebuild the compose links from the (possibly edited) subject and body. */
function composeLinks(to, subject, body) {
  const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  return {
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&${q({ to: to || "", su: subject, body })}`,
    mailto: `mailto:${encodeURIComponent(to || "")}?${q({ subject, body })}`,
  };
}

export default function ColdEmailTool() {
  const t = useT();
  const [lang] = useLang();
  const bn = lang === "bn";
  const [f, setF] = useState(EMPTY);
  const [tone, setTone] = useState("warm");
  const [mailLang, setMailLang] = useState(bn ? "bn" : "en");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const prev = document.title;
    document.title = bn ? "কোল্ড ইমেইল রাইটার — সোনার হরিণ" : "Cold email writer — Sonarhorin";
    return () => { document.title = prev; };
  }, [bn]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim() || !f.title.trim() || !f.company.trim()) {
      setErr(t("Add your name, the job title and the company.", "তোমার নাম, পদের নাম আর কোম্পানির নাম দাও।"));
      return;
    }
    setBusy(true); setErr(""); setCopied(false);
    const payload = { tone, lang: mailLang };
    Object.entries(f).forEach(([k, v]) => { if (v.trim()) payload[k] = v.trim(); });
    try {
      const r = await api("/api/autopilot/tools/cold-email/", { method: "POST", body: payload });
      setRes(r); setSubject(r.subject || ""); setBody(r.body || "");
      requestAnimationFrame(() => document.getElementById("app-ce-out")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
    } catch (ex) {
      setErr(ex.status === 400 && ex.message ? ex.message : t("Couldn't write the email. Please try again.", "ইমেইল লেখা গেল না। আবার চেষ্টা করো।"));
    } finally {
      setBusy(false);
    }
  };

  const edited = res && (subject !== (res.subject || "") || body !== (res.body || ""));
  const links = res ? (edited ? composeLinks(f.to_email.trim(), subject, body) : res.compose || composeLinks(f.to_email.trim(), subject, body)) : null;
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  const onCopy = async () => {
    const ok = await copyText(`${t("Subject", "বিষয়")}: ${subject}\n\n${body}`);
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2200);
  };

  const tones = [
    ["warm", t("Warm", "আন্তরিক")],
    ["formal", t("Formal", "ফরমাল")],
    ["bold", t("Bold", "সাহসী")],
  ];
  const langs = [["en", "English"], ["bn", "বাংলা"]];

  return (
    <div className="app-cosmos app-ce">
      <div className="app-cosmos-stars" aria-hidden="true"><i /><i /><i /></div>
      <header className="app-jotd-head">
        <p className="app-cosmos-k">{t("FREE TOOL", "ফ্রি টুল")}</p>
        <h1 className="app-cosmos-h1">{t("Cold email", "কোল্ড ইমেইল")} <em>{t("writer", "রাইটার")}</em></h1>
        <p className="app-cosmos-sub">
          {t("Paste the job posting, add a little about you, and get a short, honest email to the hiring manager.",
            "চাকরির বিজ্ঞপ্তি পেস্ট করো, নিজের সম্পর্কে একটু লেখো — হায়ারিং ম্যানেজারের জন্য ছোট, সৎ একটা ইমেইল পাবে।")}
        </p>
      </header>

      <div className="app-ce-grid">
        <form className="app-ce-form app-glass" onSubmit={submit} noValidate>
          <div className="app-ce-row">
            <span className="app-ce-label" id="app-ce-tone">{t("Tone", "ধরন")}</span>
            <div className="app-seg" role="radiogroup" aria-labelledby="app-ce-tone">
              {tones.map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={tone === k} className={tone === k ? "on" : ""} onClick={() => setTone(k)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="app-ce-row">
            <span className="app-ce-label" id="app-ce-lang">{t("Email language", "ইমেইলের ভাষা")}</span>
            <div className="app-seg" role="radiogroup" aria-labelledby="app-ce-lang">
              {langs.map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={mailLang === k} className={mailLang === k ? "on" : ""} onClick={() => setMailLang(k)} lang={k}>{label}</button>
              ))}
            </div>
          </div>

          <fieldset className="app-ce-set">
            <legend>{t("The job", "চাকরিটা")}</legend>
            <Field label={t("Job title", "পদের নাম")} required>
              <input value={f.title} onChange={set("title")} placeholder={t("e.g. Junior Data Analyst", "যেমন: জুনিয়র ডেটা অ্যানালিস্ট")} required />
            </Field>
            <Field label={t("Company", "কোম্পানি")} required>
              <input value={f.company} onChange={set("company")} placeholder={t("e.g. bKash", "যেমন: বিকাশ")} required />
            </Field>
            <Field label={t("Hiring manager's name", "হায়ারিং ম্যানেজারের নাম")}>
              <input value={f.to_name} onChange={set("to_name")} placeholder={t("Optional", "ঐচ্ছিক")} />
            </Field>
            <Field label={t("Their email", "তার ইমেইল")}>
              <input type="email" inputMode="email" value={f.to_email} onChange={set("to_email")} placeholder={t("Optional", "ঐচ্ছিক")} />
            </Field>
            <Field label={t("Paste the job posting", "চাকরির বিজ্ঞপ্তি পেস্ট করো")} wide
              hint={t("We read it to find which of your skills they actually want.", "তোমার কোন স্কিলগুলো ওরা আসলে চায়, সেটা বের করতে এটা পড়া হয়।")}>
              <textarea rows={6} value={f.posting} onChange={set("posting")} />
            </Field>
          </fieldset>

          <fieldset className="app-ce-set">
            <legend>{t("About you", "তোমার সম্পর্কে")}</legend>
            <Field label={t("Your name", "তোমার নাম")} required>
              <input value={f.name} onChange={set("name")} autoComplete="name" required />
            </Field>
            <Field label={t("Your skills", "তোমার স্কিল")} hint={t("Separate with commas", "কমা দিয়ে আলাদা করো")}>
              <input value={f.skills} onChange={set("skills")} placeholder="Python, SQL, Excel" />
            </Field>
            <Field label={t("Major", "বিষয়")}>
              <input value={f.major} onChange={set("major")} placeholder={t("e.g. CSE", "যেমন: সিএসই")} />
            </Field>
            <Field label={t("University", "বিশ্ববিদ্যালয়")}>
              <input value={f.university} onChange={set("university")} />
            </Field>
            <Field label={t("One true line about you", "তোমার সম্পর্কে একটা সত্যি লাইন")} wide
              hint={t("Something real, e.g. “I cleaned 40k rows of sales data for my thesis.”", "সত্যি কিছু, যেমন: “থিসিসের জন্য ৪০ হাজার সারির সেলস ডেটা পরিষ্কার করেছি।”")}>
              <input value={f.pitch} onChange={set("pitch")} />
            </Field>
            <Field label={t("Something you made", "তোমার বানানো কিছু")}>
              <input value={f.proof_title} onChange={set("proof_title")} placeholder={t("Project name", "প্রজেক্টের নাম")} />
            </Field>
            <Field label={t("Its link", "তার লিংক")}>
              <input type="url" inputMode="url" value={f.proof_url} onChange={set("proof_url")} placeholder="https://" />
            </Field>
          </fieldset>

          {err && <p className="app-ce-err" role="alert">{err}</p>}
          <button type="submit" className="app-jotd-btn app-jotd-btn-gold app-ce-submit" disabled={busy}>
            {busy ? t("Writing…", "লিখছি…") : res ? t("Write it again", "আবার লেখো") : t("Write my email", "আমার ইমেইল লেখো")}
          </button>
          <p className="app-ce-note">
            {t("Only skills the posting asks for are mentioned. Nothing is invented.", "বিজ্ঞপ্তিতে যে স্কিল চাওয়া হয়েছে, শুধু সেগুলোই উল্লেখ করা হয়। কিছুই বানিয়ে লেখা হয় না।")}
          </p>
        </form>

        <section id="app-ce-out" className="app-ce-out app-glass" aria-live="polite" aria-busy={busy}>
          {busy && !res ? (
            <div aria-label={t("Writing", "লিখছি")}>
              <div className="app-skel app-skel-line" style={{ width: "55%" }} />
              <div className="app-skel app-skel-block" />
            </div>
          ) : !res ? (
            <div className="app-ce-empty">
              <span className="app-ce-empty-orb" aria-hidden="true">✉</span>
              <p>{t("Your email shows up here. You can edit it before sending.", "তোমার ইমেইল এখানে দেখাবে। পাঠানোর আগে এডিট করতে পারবে।")}</p>
            </div>
          ) : (
            <div className={busy ? "app-ce-dim" : ""}>
              <label className="app-ce-field app-ce-wide">
                <span className="app-ce-label">{t("Subject", "বিষয়")}</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} className="app-ce-subject" />
              </label>
              <label className="app-ce-field app-ce-wide">
                <span className="app-ce-label">{t("Email", "ইমেইল")}</span>
                <textarea className="app-ce-body" rows={14} value={body} onChange={(e) => setBody(e.target.value)} lang={mailLang} />
              </label>
              <div className="app-ce-meta">
                <span>{bn ? `${bnNum(words, true)} শব্দ` : `${words} words`}</span>
                {res.skills_used?.length > 0 ? (
                  <span className="app-ce-used">
                    {t("Skills used:", "যে স্কিলগুলো এসেছে:")}
                    {res.skills_used.map((s) => <em key={s} className="app-jotd-chip">{s}</em>)}
                  </span>
                ) : (
                  <span className="app-ce-used">{t("None of your listed skills matched the posting, so none were named.", "তোমার কোনো স্কিল বিজ্ঞপ্তির সাথে মেলেনি, তাই কোনোটাই উল্লেখ করা হয়নি।")}</span>
                )}
              </div>
              <div className="app-jotd-actions">
                <button type="button" className="app-jotd-btn app-jotd-btn-gold" onClick={onCopy}>
                  {copied ? t("Copied ✓", "কপি হয়েছে ✓") : t("Copy", "কপি")}
                </button>
                <a className="app-jotd-btn app-jotd-btn-ghost" href={links.gmail} target="_blank" rel="noopener noreferrer">{t("Open in Gmail", "জিমেইলে খোলো")} ↗</a>
                <a className="app-jotd-btn app-jotd-btn-ghost" href={links.mailto}>{t("Mail app", "মেইল অ্যাপ")}</a>
              </div>
            </div>
          )}
        </section>
      </div>

      <Link to="/jotd" className="app-jotd-cta">
        <span className="app-jotd-cta-orb" aria-hidden="true" />
        <span className="app-jotd-cta-text">
          <b>{t("Need a role to write to? See today's Job of the day", "কাকে লিখবে খুঁজছ? আজকের চাকরিটা দেখো")}</b>
          <small>{t("One hand-picked fresher role every day — free.", "প্রতিদিন একটা বাছাই করা ফ্রেশার চাকরি — ফ্রি।")}</small>
        </span>
        <span className="app-jotd-cta-go" aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
