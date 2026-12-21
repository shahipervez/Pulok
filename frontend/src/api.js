export const BASE = import.meta.env.VITE_API_URL || "";

/**
 * Auth model: the short-lived access token lives only in memory (never localStorage → not readable by injected
 * scripts after a reload); the refresh token is an HttpOnly cookie the browser sends to /api/auth/ only.
 */
let ACCESS = null;
// Clean up tokens older versions kept in localStorage (readable by any injected script).
try { localStorage.removeItem("sh_access"); localStorage.removeItem("sh_refresh"); } catch { /* private mode */ }

export const tokens = {
  get access() { return ACCESS; },
  /** The refresh token is never visible to JavaScript — kept for API compatibility. */
  get refresh() { return null; },
  set(a) { ACCESS = a || null; },
  clear() { ACCESS = null; },
};

export class ApiError extends Error {
  constructor(status, data) {
    super(errorText(data) || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

function errorText(data) {
  if (!data) return "";
  if (typeof data === "string") return data.length < 200 ? data : "";
  if (data.detail) return data.detail;
  const first = Object.entries(data)[0];
  if (first) return `${first[0]}: ${Array.isArray(first[1]) ? first[1][0] : first[1]}`;
  return "";
}

let refreshing = null;
/** One refresh at a time — parallel 401s share the same promise. */
export function refreshAccess() {
  if (!refreshing) {
    refreshing = fetchWithTimeout(`${BASE}/api/auth/refresh/`, {
      method: "POST",
      credentials: "include",
      headers: { "X-Requested-With": "sonarhorin" },
    })
      .then(async (r) => {
        if (!r.ok || r.status === 204) {
          tokens.clear();
          return false;
        }
        const data = await r.json();
        tokens.set(data.access);
        return true;
      })
      .catch(() => false)
      .finally(() => setTimeout(() => { refreshing = null; }, 0));
  }
  return refreshing;
}

function authHeaders(extra = {}) {
  const h = { ...extra };
  if (ACCESS) h.Authorization = `Bearer ${ACCESS}`;
  return h;
}

/** Slow, CPU-heavy server work (CV judging, interviews, coaching, autopilot matching, chat) gets 60 s; everything else 15 s. */
const SLOW = [/^\/api\/cv\//, /^\/api\/interviews\//, /^\/api\/career\//, /^\/api\/autopilot\/(preview|drop|matches\/\d+\/pitch)/,
  /^\/api\/learning\/chat/, /^\/api\/auth\/parse-cv/, /^\/api\/assessments\//, /^\/api\/jobs\/(apply-bulk|\d+\/apply|applications\/\d+\/retry)/];
export const timeoutFor = (path) => (SLOW.some((rx) => rx.test(path)) ? 60000 : 15000);

/** fetch with a deadline: a request that never answers ends as a clear, retryable error instead of a spinner forever. */
export async function fetchWithTimeout(url, opts = {}, ms = 15000) {
  const ctl = new AbortController();
  const outer = opts.signal;
  if (outer) outer.addEventListener("abort", () => ctl.abort(), { once: true });
  const t = setTimeout(() => ctl.abort("timeout"), ms);
  try {
    return await fetch(url, { ...opts, signal: ctl.signal });
  } catch (e) {
    if (ctl.signal.aborted && ctl.signal.reason === "timeout") {
      throw new ApiError(408, { detail: "The server took too long to answer. Please try again." });
    }
    if (outer?.aborted) throw e; // the caller cancelled on purpose
    throw new ApiError(0, { detail: "Couldn't reach the server. Check your internet connection and try again." });
  } finally {
    clearTimeout(t);
  }
}

/** api("/api/x/", {method, body, form, blob}) — JSON by default, auto JWT + one silent refresh retry, and a timeout. */
export async function api(path, { method = "GET", body, form, blob = false, retry = true, timeout } = {}) {
  const headers = authHeaders();
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const r = await fetchWithTimeout(`${BASE}${path}`, { method, headers, body: payload, credentials: "include" }, timeout ?? timeoutFor(path));
  if (r.status === 401 && retry && !path.startsWith("/api/auth/login") && (await refreshAccess())) {
    return api(path, { method, body, form, blob, retry: false, timeout });
  }
  if (blob && r.ok) return r.blob();
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) throw new ApiError(r.status, data);
  return data;
}

/**
 * Server-sent events over POST. Calls onChunk(text) as tokens arrive; resolves with the full text.
 * Pass an AbortController's signal to stop generation.
 */
export async function stream(path, body, onChunk, { signal, retry = true } = {}) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST", credentials: "include", signal,
    headers: authHeaders({ "Content-Type": "application/json", Accept: "text/event-stream" }),
    body: JSON.stringify(body),
  });
  if (r.status === 401 && retry && (await refreshAccess())) return stream(path, body, onChunk, { signal, retry: false });
  if (!r.ok || !r.body) {
    let d = null; try { d = await r.json(); } catch { /* not json */ }
    throw new ApiError(r.status, d);
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "", full = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const ev = buf.slice(0, i); buf = buf.slice(i + 2);
      const line = ev.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      try {
        const d = JSON.parse(line.slice(5).trim());
        if (d.t) { full += d.t; onChunk?.(d.t, full); }
      } catch { /* partial */ }
    }
  }
  return full;
}

export async function download(path, filename) {
  const b = await api(path, { blob: true });
  const url = URL.createObjectURL(b);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
