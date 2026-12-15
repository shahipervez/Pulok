// Every route at 9 widths (320–1920) in portrait and phones/tablets in landscape: no sideways scrolling, no uncaught errors, nothing left loading.
import { test, expect } from "./base";
import { bypassHeaders } from "./base";
import { expectNoSideScroll, expectSettled, signUp, skipGate, watch } from "./helpers";

// portrait phones/tablets/desktops, then landscape phones/tablets
const SIZES = [[320, 568], [360, 740], [375, 812], [414, 896], [768, 1024], [1024, 1366], [1280, 800], [1440, 900], [1920, 1080],
  [568, 320], [740, 360], [812, 375], [896, 414], [1024, 768]];

const PUBLIC = ["/", "/login", "/register", "/forgot-password", "/reset-password/x/y", "/jobs", "/internships", "/programs",
  "/certificates", "/verify/NOTACODE", "/stories", "/portfolio", "/u/no-such-site", "/startup", "/assessments", "/assessments/r/NOTACODE",
  "/learn", "/efficiency", "/jotd", "/tools/cold-email", "/p/no-such-page", "/apply-extension", "/no-such-page-404"];
const PRIVATE = ["/me", "/cv", "/quick-test", "/interview", "/applications", "/network", "/studio", "/coach", "/interview/live",
  "/learn/new", "/autopilot"];

test.describe.configure({ mode: "serial" });

test.describe("responsive — public pages", () => {
  test.beforeEach(() => test.skip(test.info().project.name !== "desktop-chrome", "widths are set by hand; once is enough"));
  let dynamic = [];
  test.beforeAll(async ({ request }) => {
    if (test.info().project.name !== "desktop-chrome") return;
    const jobs = await (await request.get("/api/jobs/", { headers: bypassHeaders })).json();
    const maps = await (await request.get("/api/learning/roadmaps/", { headers: bypassHeaders })).json();
    const job = jobs.jobs?.[0]?.id;
    const slug = (Array.isArray(maps) ? maps : maps.roadmaps || [])[0]?.slug;
    dynamic = [job && `/jobs/${job}`, slug && `/learn/${slug}`].filter(Boolean);
  });
  for (const [w, h] of SIZES) {
    test(`public routes at ${w}×${h}`, async ({ page }) => {
      await skipGate(page);
      await page.setViewportSize({ width: w, height: h });
      for (const path of [...PUBLIC, ...dynamic]) {
        const wch = watch(page);
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await expectSettled(page, wch);
        await page.waitForTimeout(300);
        await expectNoSideScroll(page).catch((e) => { throw new Error(`${path} @${w}px: ${e.message}`); });
        expect(wch.errors, `${path} @${w}px`).toEqual([]);
        page.removeAllListeners("console"); page.removeAllListeners("pageerror");
      }
    });
  }
});

test.describe("responsive — signed-in pages", () => {
  test.beforeEach(() => test.skip(test.info().project.name !== "desktop-chrome", "widths are set by hand; once is enough"));
  for (const [w, h] of SIZES) {
    test(`signed-in routes at ${w}×${h}`, async ({ page }) => {
      await signUp(page, `resp${w}`);
      await page.setViewportSize({ width: w, height: h });
      for (const path of PRIVATE) {
        const wch = watch(page);
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await expect(page).not.toHaveURL(/\/login/);
        await expectSettled(page, wch);
        await page.waitForTimeout(300);
        await expectNoSideScroll(page).catch((e) => { throw new Error(`${path} @${w}px: ${e.message}`); });
        expect(wch.errors, `${path} @${w}px`).toEqual([]);
        page.removeAllListeners("console"); page.removeAllListeners("pageerror");
      }
    });
  }
});
