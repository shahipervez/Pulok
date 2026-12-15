// The test object every spec uses. When testing a protected Vercel preview (BASE_URL + VERCEL_BYPASS), the bypass
// header is added to requests to our own site only — never to third parties like Google Fonts (their CORS would refuse it).
import { test as base, expect } from "@playwright/test";

export const BYPASS = process.env.BASE_URL && process.env.VERCEL_BYPASS ? process.env.VERCEL_BYPASS : "";
export const bypassHeaders = BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {};

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    if (BYPASS) {
      const origin = new URL(baseURL).origin;
      await page.route((url) => url.origin === origin, (route) => route.continue({ headers: { ...route.request().headers(), ...bypassHeaders } }));
    }
    await use(page);
  },
});
export { expect };
