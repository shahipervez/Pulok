import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, fetchWithTimeout, refreshAccess, timeoutFor, tokens } from "./api";
import { HttpResponse, http, server } from "./test/server";

afterEach(() => tokens.clear());

describe("timeoutFor", () => {
  it("gives slow AI-like work 60 s and everything else 15 s", () => {
    expect(timeoutFor("/api/cv/analyze/")).toBe(60000);
    expect(timeoutFor("/api/interviews/5/answer/")).toBe(60000);
    expect(timeoutFor("/api/career/kits/1/chat/")).toBe(60000);
    expect(timeoutFor("/api/autopilot/preview/")).toBe(60000);
    expect(timeoutFor("/api/jobs/12/apply/")).toBe(60000);
    expect(timeoutFor("/api/jobs/")).toBe(15000);
    expect(timeoutFor("/api/auth/me/")).toBe(15000);
    expect(timeoutFor("")).toBe(15000);
  });
});

describe("api()", () => {
  it("returns parsed JSON", async () => {
    server.use(http.get("*/api/jobs/", () => HttpResponse.json({ jobs: [{ id: 1 }] })));
    await expect(api("/api/jobs/")).resolves.toEqual({ jobs: [{ id: 1 }] });
  });

  it("sends JSON bodies with the access token", async () => {
    let seen;
    server.use(http.post("*/api/x/", async ({ request }) => { seen = { auth: request.headers.get("authorization"), ct: request.headers.get("content-type"), body: await request.json() }; return HttpResponse.json({ ok: 1 }); }));
    tokens.set("abc");
    await api("/api/x/", { method: "POST", body: { a: "বাংলা" } });
    expect(seen).toEqual({ auth: "Bearer abc", ct: "application/json", body: { a: "বাংলা" } });
  });

  it("turns 4xx into an ApiError with the server's message", async () => {
    server.use(http.post("*/api/auth/login/", () => HttpResponse.json({ detail: "Wrong phone number or password." }, { status: 400 })));
    const e = await api("/api/auth/login/", { method: "POST", body: {} }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(400);
    expect(e.message).toBe("Wrong phone number or password.");
  });

  it("uses the first field error when there is no detail", async () => {
    server.use(http.post("*/api/auth/register/", () => HttpResponse.json({ email: ["Enter a valid email address."] }, { status: 400 })));
    const e = await api("/api/auth/register/", { method: "POST", body: {} }).catch((x) => x);
    expect(e.message).toBe("email: Enter a valid email address.");
  });

  it("handles a 5xx with an HTML page (malformed JSON)", async () => {
    server.use(http.get("*/api/jobs/", () => new HttpResponse("<html>Server Error (500)</html>", { status: 500, headers: { "Content-Type": "text/html" } })));
    const e = await api("/api/jobs/").catch((x) => x);
    expect(e.status).toBe(500);
    expect(e.message).toMatch(/500/);
  });

  it("returns text when a 200 answer is not JSON", async () => {
    server.use(http.get("*/api/plain/", () => new HttpResponse("hello", { status: 200 })));
    await expect(api("/api/plain/")).resolves.toBe("hello");
  });

  it("returns null for an empty 204", async () => {
    server.use(http.post("*/api/empty/", () => new HttpResponse(null, { status: 204 })));
    await expect(api("/api/empty/", { method: "POST" })).resolves.toBeNull();
  });

  it("refreshes once on 401 and retries with the new token", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/auth/me/", ({ request }) => { calls++; return request.headers.get("authorization") === "Bearer fresh" ? HttpResponse.json({ id: 7 }) : new HttpResponse(null, { status: 401 }); }),
      http.post("*/api/auth/refresh/", () => HttpResponse.json({ access: "fresh" })),
    );
    await expect(api("/api/auth/me/")).resolves.toEqual({ id: 7 });
    expect(calls).toBe(2);
    expect(tokens.access).toBe("fresh");
  });

  it("gives up after one retry when the session is gone", async () => {
    server.use(http.get("*/api/auth/me/", () => new HttpResponse(null, { status: 401 })));
    const e = await api("/api/auth/me/").catch((x) => x);
    expect(e.status).toBe(401);
  });

  it("explains a network failure", async () => {
    server.use(http.get("*/api/jobs/", () => HttpResponse.error()));
    const e = await api("/api/jobs/").catch((x) => x);
    expect(e.status).toBe(0);
    expect(e.message).toMatch(/internet connection/i);
  });

  it("ends a request that never answers with a timeout error", async () => {
    server.use(http.get("*/api/slow/", () => new Promise(() => {})));
    const e = await api("/api/slow/", { timeout: 50 }).catch((x) => x);
    expect(e.status).toBe(408);
    expect(e.message).toMatch(/too long/i);
  });

  it("returns a Blob for downloads", async () => {
    server.use(http.get("*/api/file/", () => new HttpResponse("PDF", { headers: { "Content-Type": "application/pdf" } })));
    const b = await api("/api/file/", { blob: true });
    expect(b.size).toBe(3);
  });
});

describe("fetchWithTimeout", () => {
  it("lets a caller cancel on purpose without turning it into an error message", async () => {
    server.use(http.get("*/api/slow/", () => new Promise(() => {})));
    const ctl = new AbortController();
    const p = fetchWithTimeout("http://localhost/api/slow/", { signal: ctl.signal }, 5000);
    ctl.abort();
    const e = await p.catch((x) => x);
    expect(e).not.toBeInstanceOf(ApiError);
  });
});

describe("refreshAccess", () => {
  it("is false when signed out (204) and shares one request between parallel callers", async () => {
    const spy = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(http.post("*/api/auth/refresh/", spy));
    const [a, b] = await Promise.all([refreshAccess(), refreshAccess()]);
    expect([a, b]).toEqual([false, false]);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
