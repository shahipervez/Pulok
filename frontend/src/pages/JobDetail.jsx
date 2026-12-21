import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLang } from "../i18n";
import { toast } from "../utils";
import { ApplyModal, CompanyLogo, getCH } from "./Jobs";
import "../styles/job-detail.css";

function left(deadline) {
  if (!deadline) return null;
  return Math.ceil((new Date(deadline + "T23:59:59") - Date.now()) / 86400000);
}

// the four parts every job page shows, in this order; each collects the matching sections of the posting
const PARTS = [
  { id: "description", n: 1, ico: "📝", name: ["Job description", "জবের বিবরণ"], kinds: ["summary", "responsibilities", "benefits", "other", "apply"] },
  { id: "requirements", n: 2, ico: "🧰", name: ["Requirements", "যোগ্যতা ও চাহিদা"], kinds: ["requirements", "qualifications", "experience"] },
  { id: "skills", n: 3, ico: "🎯", name: ["Skills & area of expertise", "স্কিল ও দক্ষতার ক্ষেত্র"], kinds: ["soft_skills"] },
  { id: "company", n: 4, ico: "🏢", name: ["Company overview", "কোম্পানি পরিচিতি"], kinds: ["about"] },
];

function Body({ list, L }) {
  return list.map((s, i) => (
    <div key={i} className="jd-sub">
      {list.length > 1 && s.title && <h3>{s.title}</h3>}
      {s.paragraphs.map((p, k) => <p key={k}>{p}</p>)}
      {s.bullets.length > 0 && <ul>{s.bullets.map((x, k) => <li key={k}>{x}</li>)}</ul>}
    </div>
  ));
}

function Part({ part, L, children, empty }) {
  return (
    <section className={`jd-sec jd-part k-${part.id}`} id={`part-${part.id}`}>
      <h2><span className="jd-num" aria-hidden="true">{part.n}</span><span className="jd-ico" aria-hidden="true">{part.ico}</span>{part.name[L ? 1 : 0]}</h2>
      {children || <p className="jd-note">{empty}</p>}
    </section>
  );
}

export default function JobDetail() {
  const { id } = useParams();
  const [lang] = useLang();
  const L = lang === "bn";
  const CH = getCH(L);
  const { user } = useAuth();
  const nav = useNavigate();
  const [j, setJ] = useState(null);
  const [err, setErr] = useState("");
  const [apply, setApply] = useState(false);

  const load = () => api(`/api/jobs/${id}/`).then(setJ).catch((e) => setErr(e.message));
  useEffect(() => { setJ(null); load(); window.scrollTo(0, 0); }, [id]);
  useEffect(() => { if (j) document.title = `${j.title} — ${j.company.name} · Sonarhorin`; }, [j]);

  if (err) return <main className="jd-page"><div className="jd-wrap"><p className="err">{err}</p><Link to="/jobs">← {L ? "সব জব" : "All jobs"}</Link></div></main>;
  if (!j) return <main className="jd-page"><div className="jd-wrap jd-skel"><i /><i /><i /></div></main>;

  const dl = left(j.deadline);
  const c = CH[j.channel];
  const direct = j.apply?.direct;
  const start = () => (user ? setApply(true) : nav(`/login?next=/jobs/${j.id}`));
  const share = async () => {
    const url = location.href;
    try { if (navigator.share) await navigator.share({ title: j.title, url }); else { await navigator.clipboard.writeText(url); toast(L ? "লিংক কপি হয়েছে" : "Link copied"); } } catch { /* cancelled */ }
  };

  return (
    <main className="jd-page">
      <div className="jd-wrap">
        <Link to="/jobs" className="jd-back">← {L ? "সব জব" : "All jobs"}</Link>

        <header className="jd-top" style={{ "--cc": j.company.color }}>
          <div className="jd-top-main">
            <CompanyLogo company={j.company} className="jd-logo" />
            <div className="jd-top-text">
              <h1>{j.title}</h1>
              <p className="jd-co">
                <Link to={`/jobs?company=${j.company.slug}`}>{j.company.name}</Link>
                {j.company_info?.verified && <span className="jd-ver" title={L ? "যাচাই করা কোম্পানি" : "Verified company"}>✓</span>}
                {j.company.industry && <span className="jd-ind"> · {j.company.industry}</span>}
              </p>
              {j.my_status && j.my_status !== "failed" ? (
                <Link className="jd-top-apply done" to="/applications">✓ {L ? "আবেদন করেছ" : "Applied"}</Link>
              ) : (
                <button type="button" className="jd-top-apply" disabled={!j.is_open}
                  onClick={() => document.getElementById("apply")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                  {j.is_open ? (L ? "আবেদন করো" : "Apply") : (L ? "আবেদন বন্ধ" : "Closed")}
                </button>
              )}
            </div>
          </div>
          {/* the four facts, one box each */}
          <div className="jd-facts">
            {[
              ["💼", L ? "চাকরির ধরন" : "Job Type", j.job_type_label],
              [j.remote ? "🌍" : "📍", L ? "লোকেশন" : "Location", j.location],
              ["🗓", L ? "পোস্টের তারিখ" : "Date Posted", j.posted_at ? new Date(j.posted_at).toLocaleDateString(L ? "bn-BD" : "en-GB", { day: "2-digit", month: "long", year: "numeric" }) : "—"],
              ["⏳", L ? "শেষ তারিখ" : "Closing Date", j.deadline
                ? `${new Date(j.deadline + "T00:00:00").toLocaleDateString(L ? "bn-BD" : "en-GB", { day: "2-digit", month: "long", year: "numeric" })}${dl != null && dl >= 0 && dl <= 5 ? (L ? ` · ${dl} দিন বাকি` : ` · ${dl}d left`) : ""}`
                : (L ? "উল্লেখ নেই" : "Not stated")],
            ].map(([ic, k, v], i) => (
              <div key={k} className={`jd-fact ${i === 3 && dl != null && dl >= 0 && dl <= 5 ? "hot" : ""}`}>
                <span className="jd-fact-ic" aria-hidden="true">{ic}</span>
                <span><small>{k}</small><b>{v}</b></span>
              </div>
            ))}
          </div>
        </header>

        {/* jump links to the four parts */}
        <nav className="jd-toc" aria-label={L ? "এই পেজে" : "On this page"}>
          {PARTS.map((p) => (
            <a key={p.id} href={`#part-${p.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`part-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
              {p.n}. {p.name[L ? 1 : 0]}
            </a>
          ))}
          <a href="#apply" onClick={(e) => { e.preventDefault(); document.getElementById("apply")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
            ✓ {L ? "আবেদন" : "Apply"}
          </a>
        </nav>

        <article className="jd-main jd-parts">
          {(() => {
            // a section titled "Required skills / knowledge / competencies" belongs to part 3, whatever kind the parser gave it
            const SKILL_T = /\b(skills?|knowledge|competenc|expertise)\b/i;
            const partOf = (x) => (SKILL_T.test(x.title || "") ? "skills" : (PARTS.find((p) => p.kinds.includes(x.kind)) || PARTS[0]).id);
            const of = (part) => j.sections.filter((x) => partOf(x) === part.id);
            const [d, r, sk, co] = PARTS;
            const desc = of(d), req = of(r), soft = of(sk), about = of(co);
            const tags = j.requirements || [];
            const area = [...(j.major_list || []), j.category ? (L ? j.category.bn : j.category.en) : ""].filter(Boolean);
            return (
              <>
                <Part part={d} L={L} empty={L ? "কোম্পানি এই পোস্টে বিস্তারিত বিবরণ দেয়নি।" : "The company didn't publish a full description for this post."}>
                  {desc.length > 0 && <Body list={desc} L={L} />}
                </Part>

                <Part part={r} L={L} empty={j.experience_stated === false
                  ? (L ? "আলাদা করে চাহিদা লেখা নেই — বিবরণ দেখো।" : "No separate requirements listed — see the description.")
                  : !j.experience_max_years ? (L ? "অভিজ্ঞতা লাগবে না — ফ্রেশাররা আবেদন করতে পারবে।" : "No experience needed — freshers can apply.")
                  : (L ? `কমপক্ষে ${j.experience_max_years} বছরের অভিজ্ঞতা।` : `At least ${j.experience_max_years} year${j.experience_max_years > 1 ? "s" : ""} of experience.`)}>
                  {req.length > 0 && <Body list={req} L={L} />}
                </Part>

                <Part part={sk} L={L} empty={L ? "এই পোস্টে আলাদা স্কিল লেখা নেই।" : "No specific skills listed for this post."}>
                  {(tags.length > 0 || area.length > 0 || soft.length > 0) && (
                    <>
                      {tags.length > 0 && (
                        <div className="jd-sub">
                          <h3>{L ? "যে স্কিল চাওয়া হয়েছে" : "Skills asked for"}</h3>
                          <div className="jd-tags">{tags.map((t) => <span key={t}>{t}</span>)}</div>
                        </div>
                      )}
                      {area.length > 0 && (
                        <div className="jd-sub">
                          <h3>{L ? "দক্ষতার ক্ষেত্র" : "Area of expertise"}</h3>
                          <div className="jd-tags area">{area.map((t) => <span key={t}>{t}</span>)}</div>
                        </div>
                      )}
                      {soft.length > 0 && <Body list={soft.map((x) => ({ ...x, title: x.title || (L ? "সফট স্কিল" : "Soft skills") }))} L={L} />}
                    </>
                  )}
                </Part>

                <Part part={co} L={L}>
                  <div className="jd-company in">
                    <div className="jd-company-top">
                      <CompanyLogo company={j.company} className="jd-logo sm" />
                      <div><b>{j.company.name}</b><small>{[j.company_info?.industry || j.company.industry, j.company.city].filter(Boolean).join(" · ")}</small></div>
                    </div>
                    {about.length > 0 ? <Body list={about} L={L} /> : j.company_info?.about ? <p>{j.company_info.about}</p> : null}
                    <div className="jd-links">
                      <Link to={`/jobs?company=${j.company.slug}`}>{L ? `${j.company_info?.open_jobs || 0}টি খোলা জব` : `${j.company_info?.open_jobs || 0} open job${j.company_info?.open_jobs === 1 ? "" : "s"}`} →</Link>
                      {j.company_info?.website && <a href={j.company_info.website} target="_blank" rel="noopener noreferrer">{L ? "ওয়েবসাইট" : "Website"} ↗</a>}
                      {j.company.linkedin_jobs_url && <a href={j.company.linkedin_jobs_url} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>}
                    </div>
                  </div>
                </Part>
              </>
            );
          })()}

          {j.source_url && !/nextjobz|bdjobs|himalayas|jobicy|linkedin/i.test(j.source_url) && (
            <p className="jd-src">{L ? "সূত্র: " : "Source: "}<a href={j.source_url} target="_blank" rel="noopener noreferrer">{(() => { try { return new URL(j.source_url).host; } catch { return j.source_url; } })()} ↗</a></p>
          )}

          {/* apply — at the end, after reading everything */}
          <section className="jd-apply jd-apply-end" id="apply">
            <h2>{L ? "আবেদন করো" : "Apply for this job"}</h2>
            <span className={`jd-ch ${direct ? "ok" : ""}`}>{c?.ic} {direct ? (L ? "সরাসরি আবেদন" : "Direct apply") : c?.t}</span>
            {j.my_status && j.my_status !== "failed" ? (
              <p className="jd-done">✓ {L ? "তুমি আবেদন করেছ" : "You've applied"} · <Link to="/applications">{L ? "ট্র্যাক করো" : "Track it"}</Link></p>
            ) : !j.is_open ? (
              <p className="jd-done closed">{L ? "এই জবের আবেদন বন্ধ" : "Applications are closed"}</p>
            ) : (
              <button className="jd-go" onClick={start}>{direct ? (L ? "এখানেই আবেদন করো" : "Apply on Sonarhorin") : (L ? "আবেদন শুরু করো" : "Start application")} →</button>
            )}
            <p className="jd-how">
              {j.apply?.channel === "email"
                ? (L ? <>তোমার সিভি আর কভার লেটার আমরা সরাসরি <b>{j.apply.to}</b>-এ পাঠাব। উত্তর আসবে তোমার ইমেইলে।</>
                  : <>We send your CV and cover letter straight to <b>{j.apply.to}</b>. Replies come to your email.</>)
                : j.apply?.channel === "ats"
                ? (L ? "সরাসরি কোম্পানির নিজের হায়ারিং সিস্টেমে জমা হবে।" : "Goes straight into the company's own hiring system.")
                : j.apply?.channel === "partner"
                ? (L ? "সরাসরি নিয়োগকর্তার সোনারহরিণ ড্যাশবোর্ডে যাবে।" : "Lands in the employer's Sonarhorin dashboard.")
                : (L ? "এখানে সিভি আর কভার লেটার তৈরি করো, তারপর কোম্পানির নিজের সাইটে ১ মিনিটে জমা দাও — আমরা ট্র্যাক রাখব।"
                  : "Get your CV and cover letter ready here, then submit on the company's own site in a minute — we keep track for you.")}
            </p>
            <div className="jd-prep">
              <Link to={`/studio?job=${j.id}`}>✦ {L ? "এই জবের জন্য সিভি টেইলর" : "Tailor my CV for this job"}</Link>
              <Link to={`/interview/live?job=${j.id}`}>🎙 {L ? "লাইভ মক ইন্টারভিউ" : "Live mock interview"}</Link>
              <button type="button" onClick={share}>↗ {L ? "শেয়ার" : "Share"}</button>
            </div>
          </section>
        </article>

        {j.similar?.length > 0 && (
          <section className="jd-similar">
            <h2>{L ? "এরকম আরও জব" : "Similar jobs"}</h2>
            <div className="jd-sim-grid">
              {j.similar.map((s) => (
                <Link key={s.id} to={`/jobs/${s.id}`} className="jd-sim">
                  <CompanyLogo company={s.company} className="jd-logo xs" />
                  <span><b>{s.title}</b><small>{s.company.name} · {s.location}</small></span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
      {apply && <ApplyModal j={j} L={L} CH={CH} onClose={() => setApply(false)} onApplied={load} />}
    </main>
  );
}
