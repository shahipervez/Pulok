import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import "../styles/app-shell.css";
import "../styles/dark-nav.css";

/**
 * The phone app: a bottom tab bar (phones only) and an "install" card.
 * The website itself is the app: public/manifest.json + public/sw.js make it installable on Android, iPhone and desktop.
 */
const P = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  jobs: <><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M9 7V5h6v2M3 12.5h18" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>,
  auto: <><circle cx="12" cy="12" r="3.2" /><path d="M2.8 14.5C6 17.6 18 17.6 21.2 14.5M21.2 9.5C18 6.4 6 6.4 2.8 9.5" /></>,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
};
const Ico = ({ n }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{P[n]}</svg>;

/** Full-screen pages (a running test or interview) have their own controls: no tab bar over them. */
const FULL = [/^\/(login|register|forgot-password|reset-password)/, /^\/assessments\/[^/]+\/take/, /^\/efficiency\/\d+/, /^\/u\//, /^\/p\//, /^\/a\//, /^\/admin-panel/];

export const isInstalled = () => typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);

function TabBar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const t = useT();
  const me = user?.role === "admin" ? "/admin-panel" : user?.role === "employer" ? "/employer" : user ? "/me" : "/login";
  const tabs = [
    ["/", "home", t("Home", "হোম"), pathname === "/"],
    ["/jobs", "jobs", t("Jobs", "চাকরি"), /^\/(jobs|internships|applications)/.test(pathname)],
    ["/interview/live", "mic", t("Interview", "ইন্টারভিউ"), /^\/(interview|coach)/.test(pathname)],
    ["/autopilot", "auto", t("Autopilot", "অটোপাইলট"), pathname.startsWith("/autopilot")],
    [me, "me", user ? t("Me", "আমি") : t("Sign in", "লগইন"), pathname === me],
  ];
  return (
    <nav className="tabbar" aria-label={t("Main tabs", "মূল মেনু")}>
      {tabs.map(([to, ic, label, on]) => (
        <Link key={ic} to={to} className={`${on ? "on" : ""} t-${ic}`} aria-current={on ? "page" : undefined}><i><Ico n={ic} /></i><span>{label}</span></Link>
      ))}
    </nav>
  );
}

const KEY = "sh_install_later";
const later = () => { try { return Number(localStorage.getItem(KEY)) > Date.now(); } catch { return false; } };

function InstallCard() {
  const t = useT();
  const { pathname } = useLocation();
  const [ev, setEv] = useState(() => window.__shInstall || null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const got = (e) => { e.preventDefault(); window.__shInstall = e; setEv(e); };
    const done = () => { window.__shInstall = null; setShow(false); };
    addEventListener("beforeinstallprompt", got);
    addEventListener("appinstalled", done);
    const ua = navigator.userAgent;
    setIos(/iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua));
    return () => { removeEventListener("beforeinstallprompt", got); removeEventListener("appinstalled", done); };
  }, []);
  // offered after the person has looked at a second page, never on top of the first screen
  useEffect(() => {
    if (pathname === "/" || isInstalled() || later() || !(ev || ios)) return undefined;
    const id = setTimeout(() => setShow(true), 6000);
    return () => clearTimeout(id);
  }, [pathname, ev, ios]);
  if (!show || isInstalled()) return null;
  const hide = () => { setShow(false); try { localStorage.setItem(KEY, String(Date.now() + 14 * 864e5)); } catch { /* private mode */ } };
  const install = async () => { try { await ev.prompt(); await ev.userChoice; } catch { /* closed */ } hide(); };
  return (
    <aside className="inst" role="dialog" aria-label={t("Install the app", "অ্যাপ ইনস্টল করো")}>
      <img src="/icon-192.png" alt="" width="46" height="46" />
      <div>
        <b>{t("Get the Sonarhorin app", "সোনারহরিণ অ্যাপ নাও")}</b>
        <small>{ev ? t("Free. Opens from your home screen, no store needed.", "ফ্রি। হোম স্ক্রিন থেকেই খুলবে, স্টোর লাগবে না।")
          : t("Tap Share, then “Add to Home Screen”.", "Share চাপো, তারপর “Add to Home Screen”।")}</small>
      </div>
      {ev && <button type="button" className="inst-go" onClick={install}>{t("Install", "ইনস্টল")}</button>}
      <button type="button" className="inst-x" onClick={hide} aria-label={t("Not now", "এখন না")}>×</button>
    </aside>
  );
}

export default function AppShell() {
  const { pathname } = useLocation();
  const off = FULL.some((r) => r.test(pathname));
  useEffect(() => {
    document.body.classList.toggle("has-tabs", !off);
    return () => document.body.classList.remove("has-tabs");
  }, [off]);
  return off ? null : <><TabBar /><InstallCard /></>;
}
