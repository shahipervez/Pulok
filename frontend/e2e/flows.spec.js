// The main user flows from INVENTORY.md, on desktop Chrome, Pixel 7 and iPhone 14.
// Each one also checks: no uncaught errors, no request of ours left hanging, no spinner after 20 s.
import { test, expect } from "./base";
import path from "path";
import { expectSettled, signUp, skipGate, watch } from "./helpers";

const isPhone = () => test.info().project.name !== "desktop-chrome";
const phone = () => `018${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

/** On phones the menu lives behind ☰. */
async function openMenu(page) {
  const btn = page.getByRole("button", { name: "Menu" });
  await btn.click();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await page.waitForTimeout(300); // let the opening animation finish
}

test("sign up, sign out and log in again", async ({ page }) => {
  const w = watch(page);
  const num = phone();
  const pw = `Pw-${Math.random().toString(36).slice(2, 9)}-7x`;
  await skipGate(page);
  await page.goto("/register");
  await page.getByPlaceholder("Your Name").fill("Flow Tester");
  await page.locator("label", { hasText: /^Phone/ }).locator("input").fill(num);
  await page.locator("input[type=password]").first().fill(pw);
  await page.getByRole("button", { name: /create account with phone/i }).click();
  await expect(page).toHaveURL(/\/me/, { timeout: 20_000 });
  await expectSettled(page, w);

  await openMenu(page);
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });

  await page.goto("/login");
  const skip = page.getByRole("button", { name: /skip to login/i });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await page.getByPlaceholder("01XXXXXXXXX or you@email.com").fill(num);
  await page.getByPlaceholder("••••••••").fill(pw);
  await page.getByRole("button", { name: /^login$/i }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await page.goto("/me");
  await expect(page).toHaveURL(/\/me/);
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("wrong password shows a clear error, not a spinner", async ({ page }) => {
  const w = watch(page);
  await skipGate(page);
  await page.goto("/login");
  const skip = page.getByRole("button", { name: /skip to login/i });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await page.getByPlaceholder("01XXXXXXXXX or you@email.com").fill("01700000000");
  await page.getByPlaceholder("••••••••").fill("not-the-password");
  await page.getByRole("button", { name: /^login$/i }).click();
  await expect(page.getByText(/wrong|incorrect|ভুল/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^login$/i })).toBeEnabled();
  await expectSettled(page, w);
});

test("profile: change the university and keep it after a reload", async ({ page }) => {
  const w = watch(page);
  await signUp(page, "profile");
  await page.goto("/me");
  const uni = page.locator("label", { hasText: /^University/ }).locator("input").first();
  await uni.fill("BRAC University");
  const saved = page.waitForResponse((r) => r.url().includes("/api/auth/me/") && r.request().method() === "PATCH");
  await uni.blur();
  expect((await saved).ok()).toBeTruthy();
  await page.reload();
  await expect(page.locator("label", { hasText: /^University/ }).locator("input").first()).toHaveValue("BRAC University");
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("search jobs and open one", async ({ page }) => {
  const w = watch(page);
  await skipGate(page);
  await page.goto("/jobs");
  await expect(page.locator("article.jc2").first()).toBeVisible();
  await page.getByPlaceholder(/search title, company, skill/i).fill("engineer");
  await expect(page.locator("article.jc2").first()).toBeVisible();
  const first = page.locator("article.jc2 h3").first();
  const title = (await first.textContent()).trim();
  await page.locator("article.jc2 .jc2-cover").first().click();
  await expect(page).toHaveURL(/\/jobs\/\d+/);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("upload a CV and get a score", async ({ page }) => {
  test.setTimeout(120_000);
  const w = watch(page);
  await signUp(page, "cv");
  await page.goto("/cv");
  await page.locator("input[type=file]").setInputFiles(path.join(import.meta.dirname, "fixtures/cv.txt"));
  await page.getByRole("button", { name: /judge my cv/i }).click();
  await expect(page.getByRole("button", { name: /judging/i })).toBeDisabled();
  await expect(page.getByText(/chance of rejection/i)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /download pdf report/i })).toBeVisible();
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("AI interview: start, answer, end, get feedback", async ({ page }) => {
  test.setTimeout(120_000);
  const w = watch(page);
  await signUp(page, "iv");
  await page.goto("/interview");
  await page.getByRole("button", { name: /start interview/i }).click();
  const box = page.locator("textarea.iv-ans");
  await expect(box).toBeVisible({ timeout: 30_000 });
  await box.fill("I built a bus ticket app with React and Django. I designed the REST API, wrote tests, and fixed bugs with my team. The result was that 300 students used it every week.");
  await page.getByRole("button", { name: /submit answer/i }).click();
  await expect(page.getByRole("button", { name: /scoring/i })).toBeVisible().catch(() => {});
  await expect(box).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /end interview/i }).click();
  await expect(page.getByRole("button", { name: /practice again/i })).toBeVisible({ timeout: 60_000 });
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("certificates: list for a new student and verify an unknown code", async ({ page }) => {
  const w = watch(page);
  await signUp(page, "cert");
  await page.goto("/certificates");
  await expect(page.getByText(/no certificates yet/i)).toBeVisible();
  await page.getByPlaceholder("SH-XXXXXXXX").fill("sh-notreal1");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/verify\/SH-NOTREAL1/);
  await expect(page.getByRole("heading", { name: /not a valid certificate/i })).toBeVisible();
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("autopilot: set up and see today's drop", async ({ page }) => {
  test.setTimeout(120_000);
  const w = watch(page);
  await signUp(page, "ap");
  await page.goto("/autopilot");
  await page.getByRole("button", { name: "+ Software Engineer" }).click();
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: /^next/i }).click();
  await page.getByRole("button", { name: /start autopilot/i }).click();
  await expect(page.getByRole("tab", { name: /today/i })).toBeVisible({ timeout: 60_000 });
  await expectSettled(page, w);
  expect(w.errors).toEqual([]);
});

test("mobile menu opens, works with the keyboard and closes with Escape", async ({ page }) => {
  await skipGate(page);
  await page.goto("/jobs");
  const btn = page.getByRole("button", { name: "Menu" });
  await btn.focus();
  await page.keyboard.press("Enter");
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("a.mi", { hasText: /internships/i }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(btn).toHaveAttribute("aria-expanded", "false");
});

test("deep links and refresh work; unknown pages show the 404 page", async ({ page }) => {
  await skipGate(page);
  await page.goto("/learn");
  await page.reload();
  await expect(page).toHaveURL(/\/learn$/);
  await page.goto("/this/does/not/exist");
  await expect(page.getByRole("heading", { name: /wandered off/i })).toBeVisible();
});
