import { expect } from "@playwright/test";
import { bypassHeaders } from "./base";

/** Messages from the browser that are not our bugs (third-party sites' favicons, the silent session check). */
const IGNORE = [
  /ERR_CERT|net::ERR_|Failed to load resource/i,       // company favicons / logos from other sites
  /status of 401/i,                                     // the silent refresh when signed out
  /Download the React DevTools/i,
  /\[vite\]/i,
  /React Router Future Flag/i,
  /Blocked script execution in 'about:srcdoc'/i,          // Playwright's own init script trying to run in the sandboxed preview
];

/** Collects page errors and console errors, and every request that hasn't finished. */
export function watch(page) {
  const errors = [];
  const pending = new Map();
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !IGNORE.some((rx) => rx.test(m.text()))) errors.push(`console: ${m.text()}`);
  });
  const sameOrigin = (u) => u.startsWith(page.context()._options?.baseURL || "") || u.includes("/api/");
  page.on("request", (r) => { if (sameOrigin(r.url()) && r.resourceType() !== "media") pending.set(r, r.url()); });
  page.on("requestfinished", (r) => pending.delete(r));
  page.on("requestfailed", (r) => pending.delete(r));
  return { errors, pending };
}

/** No spinner or skeleton still showing, and no request of ours still waiting, after 20 s at most. */
export async function expectSettled(page, w) {
  await expect(page.locator(".spin:visible, .skel:visible, [aria-busy='true']:visible")).toHaveCount(0, { timeout: 20_000 });
  const open = () => [...w.pending.values()].filter((u) => u.includes("/api/") && !u.includes("/beacon/"));
  await expect.poll(() => open().length, { timeout: 20_000, message: `API requests still pending on ${page.url()}: ${open().join(", ")}` }).toBe(0)
    .catch(() => { throw new Error(`API requests still pending after 20 s on ${page.url()}: ${open().join(", ")}`); });
}

/** The page is no wider than the screen. */
export async function expectNoSideScroll(page) {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(sw, `page is ${sw}px wide in a ${iw}px window`).toBeLessThanOrEqual(iw + 1);
}

/** A fresh account for this test run, signed in in this browser context (refresh cookie set by the API). */
export async function signUp(page, tag = "e2e") {
  const email = `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const password = `Pw-${Math.random().toString(36).slice(2, 10)}-9a`;
  const r = await page.request.post("/api/auth/register/", {
    data: { email, password, full_name: "E2E Tester", major: "CSE", phone: `017${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, university: "Test University" },
    headers: { "X-Requested-With": "sonarhorin", ...bypassHeaders },
  });
  expect(r.ok(), `register failed: ${r.status()} ${await r.text()}`).toBeTruthy();
  await page.addInitScript(() => { try { localStorage.setItem("sh_signed_in", "1"); localStorage.setItem("prothom_track", "job"); sessionStorage.setItem("prothom_track_session_chosen", "1"); } catch { /* */ } });
  return { email, password };
}

/** Skip the full-screen entry gate on the home page. */
export async function skipGate(page) {
  await page.addInitScript(() => { try { localStorage.setItem("prothom_track", "job"); sessionStorage.setItem("prothom_track_session_chosen", "1"); } catch { /* */ } });
}
