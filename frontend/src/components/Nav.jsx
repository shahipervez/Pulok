import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { useLang, useT } from "../i18n";
import { setTrack } from "../track";
import Logo from "./Logo";

const I = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  cv: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  test: <><path d="M9 11l2 2 4-4" /><rect x="3" y="3" width="18" height="18" rx="3" /></>,
  bot: <><rect x="4" y="7" width="16" height="12" rx="3" /><circle cx="9" cy="13" r="1.3" /><circle cx="15" cy="13" r="1.3" /><path d="M12 7V4" /></>,
  prog: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" /></>,
  cert: <><circle cx="12" cy="9" r="6" /><path d="M8.5 14L7 21l5-3 5 3-1.5-7" /></>,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  chat: <path d="M4 5h16v10H9l-5 4z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  bag: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2M12 12v3" /></>,
  web: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></>,
  rocket: <path d="M12 3c4 2 6 6 6 10l-3 3H9l-3-3c0-4 2-8 6-10zM9 16l-2 5 3-2M15 16l2 5-3-2" />,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
};
const Icon = ({ n }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">{I[n]}</svg>
);

const GROW = [
  { to: "/studio", ic: "📄", hue: 45, t: ["CV Studio", "সিভি স্টুডিও"], d: ["Score, strengthen & tailor your CV", "সিভি স্কোর, শক্ত আর টেইলর করো"] },
  { to: "/interview/live", ic: "🎙", hue: 300, t: ["Live interview", "লাইভ ইন্টারভিউ"], d: ["Mitu interviews you out loud", "মিতু মুখে ইন্টারভিউ নেবে"] },
  { to: "/coach", ic: "🧭", hue: 260, t: ["Interview Coach", "ইন্টারভিউ কোচ"], d: ["Questions & answers for one job", "এক জবের প্রশ্ন-উত্তর"] },
  { to: "/learn", ic: "🛰", hue: 190, t: ["Learning", "লার্নিং"], d: ["Roadmaps for any career + guide chat", "যেকোনো ক্যারিয়ারের রোডম্যাপ"] },
  { to: "/assessments", ic: "🏆", hue: 150, t: ["Assessments", "অ্যাসেসমেন্ট"], d: ["Get ranked, share on LinkedIn", "র‍্যাঙ্ক পাও, লিংকডইনে শেয়ার"] },
];

/** Navbar icon tile — each section has its own gradient, all share one shape. */
const NAV_IC = {
  jobs: <><rect x="3" y="7.5" width="18" height="12.5" rx="2.5" /><path d="M8.5 7.5V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5v2M3 13h18" /></>,
  intern: <path d="M21.5 2.5 10.5 13.5M21.5 2.5l-7 19-4-8.5-8.5-4z" />,
  startup: <><path d="M12 2.5c3.6 2 5.6 5.8 5.4 10.2L15 15.5H9l-2.4-2.8C6.4 8.3 8.4 4.5 12 2.5z" /><circle cx="12" cy="9" r="1.8" /><path d="M9 15.5 7 20l3-1.6M15 15.5l2 4.5-3-1.6" /></>,
  grow: <><path d="M11 3.5l1.7 4.6 4.6 1.7-4.6 1.7L11 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z" /><path d="M18.5 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></>,
  net: <><circle cx="9" cy="8" r="3.3" /><path d="M2.8 20c.7-3.5 3.2-5.4 6.2-5.4s5.5 1.9 6.2 5.4" /><circle cx="17.2" cy="8.8" r="2.5" /><path d="M16.6 14c2.4.2 4.1 2 4.7 4.6" /></>,
};
const NI = ({ n }) => (
  <i className="nl-ic" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">{NAV_IC[n]}</svg>
  </i>
);

export default function Nav() {
  const { pathname } = useLocation();
  const home = pathname === "/";
  const [solid, setSolid] = useState(!home);
  const [open, setOpen] = useState(false);
  const [growOpen, setGrowOpen] = useState(false);
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const menuRef = useRef(null);
  const [lang, setLang] = useLang();
  const t = useT();
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(false);
  const search = (e) => { e.preventDefault(); nav(`/jobs${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`); setQ(""); e.currentTarget.querySelector("input")?.blur(); };

  useEffect(() => {
    if (!home) { setSolid(true); return; }
    const on = () => setSolid(scrollY > 40);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, [home]);

  useEffect(() => { setOpen(false); setGrowOpen(false); }, [pathname]);
  useEffect(() => {
    const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false); if (!e.target.closest?.(".nl-grow")) setGrowOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { setOpen(false); setGrowOpen(false); } };
    document.addEventListener("click", close); addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", close); removeEventListener("keydown", esc); };
  }, []);

  return (
    <nav className={`nav ${solid ? "solid" : ""}`}>
      <Link to="/" className="logo" onClick={() => setTrack("job")} aria-label="সোনারহরিণ home"><Logo bangla={home} /></Link>
      <div className={`nav-links ${focus ? "searching" : ""}`}>
        <form className="nav-search" role="search" onSubmit={search}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
            placeholder={t("Search jobs, companies…", "জব, কোম্পানি খোঁজো…")} aria-label={t("Search jobs", "জব খোঁজো")} />
          <kbd>↵</kbd>
        </form>
        <NavLink to="/jobs" end className="nl nl-jobs"><NI n="jobs" /><span>{t("Jobs", "চাকরি")}</span></NavLink>
        <NavLink to="/internships" className="nl nl-intern"><NI n="intern" /><span>{t("Internship", "ইন্টার্নশিপ")}</span></NavLink>
        <NavLink to="/startup" className="nl nl-startup"><NI n="startup" /><span>{t("Startup", "স্টার্টআপ")}</span></NavLink>
        <div className={`nl-grow nl-grow-wrap ${growOpen ? "open" : ""} ${GROW.some((g) => pathname.startsWith(g.to.split("?")[0])) ? "here" : ""}`}
          onMouseLeave={() => setGrowOpen(false)}>
          <button type="button" className={`nl nl-growbtn ${GROW.some((g) => pathname.startsWith(g.to.split("?")[0])) ? "active" : ""}`}
            aria-expanded={growOpen} aria-haspopup="true" onClick={(e) => { e.stopPropagation(); setGrowOpen(!growOpen); }}
            onMouseEnter={() => setGrowOpen(true)}>
            <NI n="grow" /><span>{t("Grow", "গ্রো")}</span>
            <svg className="nl-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
          </button>
          <div className="nl-grow-panel" role="menu">
            <p className="nl-grow-k">{t("LEVEL UP · AI TOOLS", "লেভেল আপ · এআই টুলস")}</p>
            {GROW.map((g) => (
              <Link key={g.to} to={g.to} role="menuitem" className="nl-grow-item" style={{ "--h": g.hue }} onClick={() => setGrowOpen(false)}>
                <span className="nl-grow-ic" aria-hidden="true">{g.ic}</span>
                <b>{t(g.t[0], g.t[1])}</b><small>{t(g.d[0], g.d[1])}</small>
              </Link>
            ))}
          </div>
        </div>
        <NavLink to="/network" className="nl nl-net"><NI n="net" /><span>{t("Network", "নেটওয়ার্ক")}</span></NavLink>
      </div>
      <div className="nav-right" ref={menuRef}>
        <button className="lang" onClick={() => setLang(lang === "bn" ? "en" : "bn")} aria-label={lang === "bn" ? "Switch to English" : "বাংলায় দেখুন"}>
          <span className={lang === "en" ? "on" : ""}>EN</span><span className={`bn ${lang === "bn" ? "on" : ""}`}>বাং</span><i />
        </button>
        <button className={`menu-btn ${open ? "open" : ""}`} aria-label="Menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}><span /></button>
        {user ? (
          <Link to={user.role === "admin" ? "/admin-panel" : user.role === "employer" ? "/employer" : "/me"} className="signin"><Icon n="user" />{user.full_name.split(" ")[0]}</Link>
        ) : (
          <Link to="/login" className="signin">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /></svg>
            {t("Sign in", "লগইন")}
          </Link>
        )}
        <div className={`menu ${open ? "open" : ""}`}>
          <Link className="mi" to="/" onClick={() => setTrack("job")}><Icon n="home" />{t("Home", "হোম")}</Link>
          {user?.role === "admin" && <Link className="mi mi-dash" to="/admin-panel"><Icon n="shield" />{t("Admin dashboard", "অ্যাডমিন ড্যাশবোর্ড")}</Link>}
          {user?.role === "employer" && <Link className="mi mi-dash" to="/employer"><Icon n="bag" />{t("Employer panel · post jobs", "এমপ্লয়ার প্যানেল")}</Link>}
          {!user && <Link className="mi" to="/register?as=employer"><Icon n="bag" />{t("For employers · hire freshers", "নিয়োগকর্তাদের জন্য")}</Link>}
          <Link className="mi" to="/jobs"><Icon n="bag" />{t("Fresher jobs · 1-tap apply", "ফ্রেশার জব")}</Link>
          <Link className="mi" to="/internships"><Icon n="prog" />{t("Internships · boarding passes", "ইন্টার্নশিপ")}</Link>
          <Link className="mi" to="/startup"><Icon n="rocket" />{t("Startup · find funders", "স্টার্টআপ · ফান্ডার খোঁজো")}</Link>
          <Link className="mi" to="/applications"><Icon n="test" />{t("My applications", "আমার আবেদন")}</Link>
          <Link className="mi" to="/studio"><Icon n="cv" />{t("CV Studio · tailor your CV to a job", "সিভি স্টুডিও")}</Link>
          <Link className="mi" to="/learn"><Icon n="prog" />{t("Learning · roadmaps for any career", "লার্নিং · যেকোনো ক্যারিয়ারের রোডম্যাপ")}</Link>
          <Link className="mi" to="/interview/live"><Icon n="bot" />{t("Live voice interview · get your score", "লাইভ ভয়েস ইন্টারভিউ")}</Link>
          <Link className="mi" to="/coach"><Icon n="bot" />{t("Interview Coach · AI prep for one job", "ইন্টারভিউ কোচ")}</Link>
          <Link className="mi" to="/cv"><Icon n="cv" />{t("Judge Yourself (CV check)", "সিভি চেক")}</Link>
          <Link className="mi" to="/assessments"><Icon n="test" />{t("Skill assessments · percentile + LinkedIn", "স্কিল অ্যাসেসমেন্ট")}</Link>
          <Link className="mi" to="/quick-test"><Icon n="test" />{t("Quick Test", "কুইক টেস্ট")}</Link>
          <Link className="mi" to="/interview"><Icon n="bot" />{t("AI Interview", "এআই ইন্টারভিউ")}</Link>
          <Link className="mi" to="/programs"><Icon n="prog" />{t("Graduate · Internship · Training", "প্রোগ্রাম ও ট্রেনিং")}</Link>
          <Link className="mi" to="/portfolio"><Icon n="web" />{t("Portfolio website builder", "পোর্টফোলিও ওয়েবসাইট")}</Link>
          <Link className="mi" to="/network"><Icon n="chat" />{t("Network · chat with your people", "নেটওয়ার্ক")}</Link>
          <Link className="mi" to="/certificates"><Icon n="cert" />{t("Certifications", "সার্টিফিকেট")}</Link>
          <Link className="mi" to="/stories"><Icon n="star" />{t("Success stories", "সাফল্যের গল্প")}</Link>
          <Link className="mi" to="/efficiency"><Icon n="shield" />{t("Efficiency Test · for employers", "এফিশিয়েন্সি টেস্ট")}</Link>
          {user && <button className="mi" onClick={async () => { await logout(); nav("/"); }}><Icon n="user" />{t("Sign out", "লগআউট")}</button>}
          <div className="mfine">Help · Terms of Use · Privacy<br />Dhaka, Bangladesh<br />© 2026 সোনারহরিণ. All rights reserved.</div>
        </div>
      </div>
    </nav>
  );
}
