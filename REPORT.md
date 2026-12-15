# Sonarhorin — reliability, responsive, testing and deploy report (2026-12-15)

## Inventory
See `INVENTORY.md`: 42 frontend routes, 140 frontend modules, 164 API endpoints, integrations, env vars, 10 user flows.

## Bugs found and fixed
| Bug | Fix |
|---|---|
| Requests had no timeout — a hung server meant a spinner forever | `api()` 15 s / 60 s (AI-like work) deadline with clear network/timeout errors, also for the session refresh |
| A page crash took down the whole app | ErrorBoundary per page (Try again / Go home); missing chunk after a deploy reloads once |
| 404 was a bare heading | Proper 404 page |
| Clicks whose request failed did nothing | Global toast for uncaught API errors |
| Program apply could be submitted twice | Button disabled while sending |
| CV upload: no size/type check, drop zone not keyboard-usable | Client checks (type, empty, >5 MB) + keyboard drop zone |
| Timers could show negative time | `mmss` clamps at 0:00 |
| CV / interview / quick-test crashed if user not loaded yet | `user?.major` fallback |
| Signing out on a members-only page bounced to /login | Leave the page first, then log out |
| Sign out hidden at the bottom of a long menu | Account row (name, My profile, Sign out) at the top; menu opens without scaling |
| Guide bot covered "Skip to login" | Bot hidden on auth pages |
| Safari aborted chunk preloads → uncaught error | `lazyRetry()` retries a failed lazy import once |
| Inputs <16 px (iOS zoom), tap targets <44 px on phones | `mobile-a11y.css` |
| Lighthouse: render-blocking fonts, everything running behind the gate, no robots.txt, CLS on /jobs, a11y issues | Async Google Fonts, lazy below-fold sections, robots.txt + sitemap, job skeletons, labels/roles/headings fixed, Login + guide bot code-split |

## Tests
- Frontend (Vitest + Testing Library + MSW): **125 tests, all passing**. Line coverage **24–38 %** of `src/` (target 80 % not reached — see below).
- Backend (Django): **177 tests, all passing**, incl. an auth matrix over every API endpoint (login-only endpoints refuse signed-out users; public ones never 500).
- E2E (Playwright, desktop Chrome / Pixel 7 / iPhone 14): 10 user flows × 3 devices = **30/30 passing** on the preview (1 worker); responsive sweep **34 routes × 14 sizes, 28/28 passing** on preview; public sweep **14/14** on production. Under 4 parallel workers against a cold preview 6/60 flow runs timed out (load/timing, not reproducible with 1 worker).

## Lighthouse (mobile)
| Page | Before (perf/a11y/bp/seo) | After, preview |
|---|---|---|
| `/` | 28 / 92 / 96 / 92 | 60 / 100 / 96 / 61* |
| `/jobs` | 56 / 86 / 100 / 92 | 72 / 100 / 96 / 61* |
\* Vercel adds `noindex` to previews; production has robots.txt + sitemap. Performance is still below 85 (see below).

## URLs
- Production: https://sonarhorin.vercel.app
- Last tested preview: see the Vercel dashboard (login-protected; tests use a protection-bypass secret kept in `frontend/.env.e2e.local`).

## Still open — and what you must do
1. **Performance < 85**: the global CSS (~480 KB, mostly `v3.css`) blocks first paint. Splitting it per page is a larger refactor.
2. **Coverage < 80 %**: most of `src/` is canvas/animation code; reaching 80 % needs many more interaction tests.
3. **Email**: no SMTP set (`EMAIL_*`) — password-reset and alert emails are not delivered. Add SMTP credentials in Vercel.
4. **Admin account**: none exists in the live database yet — finish `createsuperuser` in the "admin setup" terminal tab.
5. **Job import every 30 min**: `.github/workflows/import-jobs.yml` is not pushed; run `gh auth refresh -h github.com -s workflow` and add the `NEON_DATABASE_URL` secret.
6. Dev-only npm advisories (Vite 5 / esbuild dev server); production dependencies have 0.
