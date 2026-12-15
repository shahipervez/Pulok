// Every page renders without crashing — signed out and signed in — with the API answering empty data.
// A crash would show the error boundary's "Something went wrong" screen.
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { AuthProvider } from "./auth";
import { ConfigProvider } from "./config";
import { SiteProvider } from "./site";
import fixtures from "./test/fixtures/api.json";
import { HttpResponse, http, server } from "./test/server";

const PUBLIC = ["/", "/login", "/register", "/forgot-password", "/reset-password/x/y", "/jobs", "/jobs/1", "/internships", "/programs",
  "/certificates", "/verify/SH-NOPE", "/stories", "/portfolio", "/u/nobody", "/startup", "/assessments", "/assessments/r/NOPE", "/learn",
  "/learn/frontend", "/efficiency", "/jotd", "/tools/cold-email", "/p/nobody", "/apply-extension", "/nowhere"];
const PRIVATE = ["/me", "/cv", "/quick-test", "/interview", "/applications", "/network", "/studio", "/coach", "/interview/live",
  "/assessments/ml/take", "/assessments/result/1", "/learn/new", "/learn/my/1", "/autopilot", "/efficiency/1"];

// Real answers recorded from the backend for a fresh student (src/test/fixtures/api.json); ids that don't exist → 404.
const emptyApi = [
  http.get("*/api/*", ({ request }) => {
    const path = new URL(request.url).pathname;
    if (fixtures[path] !== undefined) return HttpResponse.json(fixtures[path]);
    // a specific item we have no recording for (an id, a code, a slug) → the real API's 404
    if (/\/\d+\/|\/[A-Z]{2}-|NOPE|nobody|SH-/.test(path) || path.split("/").filter(Boolean).length >= 4) {
      return HttpResponse.json({ detail: "Not found." }, { status: 404 });
    }
    return HttpResponse.json({});
  }),
  http.post("*/api/*", () => HttpResponse.json({ detail: "Not available in this test." }, { status: 400 })),
];

function mount(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><ConfigProvider><SiteProvider><App /></SiteProvider></ConfigProvider></AuthProvider>
    </MemoryRouter>,
  );
}

async function expectRendered() {
  await waitFor(() => expect(document.querySelector("main")?.children.length).toBeGreaterThan(0), { timeout: 4000 });
  await new Promise((r) => setTimeout(r, 400));
  if (screen.queryByText(/something went wrong on this page/i)) {
    const errs = console.error.mock?.calls?.map((c) => String(c[0]?.message || c[0]).split("\n")[0]).filter((m) => /Error|TypeError|undefined|null/.test(m)) || [];
    throw new Error(`crashed: ${errs.slice(0, 2).join(" | ")}`);
  }
}

describe("every route renders (signed out)", () => {
  it.each(PUBLIC)("%s", async (path) => {
    server.use(...emptyApi);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mount(path);
    await expectRendered();
    spy.mockRestore();
  });
});

describe("every route renders (signed in)", () => {
  it.each([...PUBLIC.slice(0, 6), ...PRIVATE])("%s", async (path) => {
    localStorage.setItem("sh_signed_in", "1");
    server.use(
      http.post("*/api/auth/refresh/", () => HttpResponse.json({ access: "a" })),
      http.get("*/api/auth/me/", () => HttpResponse.json({ id: 1, full_name: "Test Student", email: "t@x.test", major: "CSE", track: "job", skills: "" })),
      ...emptyApi,
    );
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mount(path);
    await expectRendered();
    spy.mockRestore();
  });
});
