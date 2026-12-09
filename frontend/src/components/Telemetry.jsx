import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Tells the admin monitor what happens in the browser: one page view per route change and any JavaScript error.
 * No personal data: only the path (without query string) and a random per-tab id. Browsers that send
 * "Do Not Track" send no page views. Events are batched and flushed every few seconds or when the tab closes.
 */
const BASE = import.meta.env.VITE_API_URL || "";
const queue = [];
let timer = null;

function sid() {
  try {
    let s = sessionStorage.getItem("sh_sid");
    if (!s) { s = Math.random().toString(36).slice(2, 14); sessionStorage.setItem("sh_sid", s); }
    return s;
  } catch { return ""; }
}

function flush() {
  clearTimeout(timer); timer = null;
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue.splice(0, 20) });
  try {
    fetch(`${BASE}/api/monitor/beacon/`, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true, credentials: "omit" }).catch(() => {});
  } catch { /* never let telemetry break the page */ }
  if (queue.length) timer = setTimeout(flush, 1000);
}

function push(ev) {
  queue.push({ ...ev, sid: sid() });
  if (queue.length >= 10) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

let seen = 0;
function onError(msg, stack) {
  if (seen++ > 20) return; // a broken loop shouldn't flood the server
  push({ t: "err", path: location.pathname, msg: String(msg || "Script error").slice(0, 500), stack: String(stack || "").slice(0, 6000) });
}

export default function Telemetry() {
  const { pathname } = useLocation();
  const dnt = typeof navigator !== "undefined" && (navigator.doNotTrack === "1" || window.doNotTrack === "1");

  useEffect(() => { if (!dnt) push({ t: "pv", path: pathname }); }, [pathname, dnt]);

  useEffect(() => {
    const err = (e) => onError(e.message || e.error?.message, e.error?.stack || `${e.filename || ""}:${e.lineno || ""}:${e.colno || ""}`);
    const rej = (e) => onError(e.reason?.message || `Unhandled promise: ${String(e.reason).slice(0, 200)}`, e.reason?.stack);
    const hide = () => document.visibilityState === "hidden" && flush();
    addEventListener("error", err);
    addEventListener("unhandledrejection", rej);
    document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("error", err); removeEventListener("unhandledrejection", rej); document.removeEventListener("visibilitychange", hide); };
  }, []);
  return null;
}
