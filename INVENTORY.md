# Sonarhorin — inventory

Generated from the code on 2026-12-15 (routes from `frontend/src/App.jsx`, endpoints from Django's URL resolver).

## Architecture

- **Frontend:** React 18 + Vite 5 single-page app (`frontend/`), React Router 7, plain CSS (no Tailwind). Fonts: Hind Siliguri, Galada, Caveat via `@fontsource` (bundled, `font-display: swap`).
- **Backend:** Django 5 + Django REST Framework (`backend/`), JWT auth (15-min access token kept in memory + rotating HttpOnly refresh cookie `sh_refresh`).
- **Hosting:** Vercel project `sonarhorin`. Static build from `frontend/dist`; the whole Django app runs as one Python serverless function (`api/index.py`, region `sin1`), reached through the `/api/*` and `/admin/*` rewrites in `vercel.json`. All other paths rewrite to `index.html` (deep links work).
- **Database:** Neon Postgres (Vercel Marketplace, Singapore) in production; SQLite locally.
- **AI:** no client-side AI keys exist. Every "AI" feature (CV judging, interview scoring, coach, autopilot emails) is rule-based Python on the server; `ANTHROPIC_API_KEY` optionally upgrades some texts on the server only.

## Frontend routes (42)

| Path | Page component | Access |
|---|---|---|
| `/` | Home | public |
| `/login` | Login | public |
| `/forgot-password` | ForgotPassword | public |
| `/reset-password/:uid/:token` | ResetPassword | public |
| `/register` | Register | public |
| `/me` | Dashboard | login required |
| `/cv` | CVJudge | login required |
| `/quick-test` | QuickTest | login required |
| `/interview` | Interview | login required |
| `/jobs` | Jobs | public |
| `/jobs/:id` | JobDetail | public |
| `/apply-extension` | ApplyExtension | public |
| `/internships` | Internships | public |
| `/applications` | Applications | login required |
| `/programs` | Programs | public |
| `/certificates` | Certificates | public |
| `/verify/:code` | Verify | public |
| `/stories` | Stories | public |
| `/portfolio` | Portfolio | public |
| `/u/:slug` | PublicSite | public |
| `/network` | Network | login required |
| `/startup` | Startup | public |
| `/studio` | Studio | login required |
| `/coach` | Coach | login required |
| `/interview/live` | LiveInterview | login required |
| `/assessments` | Assessments | public |
| `/assessments/:key/take` | AssessmentTake | login required |
| `/assessments/result/:id` | AssessmentResult | login required |
| `/assessments/r/:code` | AssessmentPublic | public |
| `/learn` | Learn | public |
| `/learn/new` | LearnRoadmap | login required |
| `/learn/my/:id` | LearnRoadmap | login required |
| `/learn/:slug` | LearnRoadmap | public |
| `/autopilot` | Autopilot | login required |
| `/jotd` | JobOfDay | public |
| `/tools/cold-email` | ColdEmailTool | public |
| `/p/:slug` | PilotPage | public |
| `/efficiency` | Efficiency | public |
| `/efficiency/:id` | EfficiencyRun | login required |
| `/employer` | EmployerPanel | login (employer) |
| `/admin-panel` | AdminPanel | login (admin) |
| `*` | div | public |

Reached from: the navbar (Jobs, Internship, Startup, Grow menu, Network), the mobile drawer (☰), the footer, the entry gate's three track cards, and the galaxy (black hole → `/autopilot`, category galaxies → `/jobs?cat=`).

## Frontend modules (140 files)

| File | Lines | Exports |
|---|---|---|
| `App.jsx` | 159 | App |
| `api.js` | 126 | tokens, ApiError, refreshAccess, api, stream, download |
| `auth.jsx` | 50 | AuthProvider, useAuth |
| `components/BeyondStartupHero.jsx` | 208 | BeyondStartupHero |
| `components/CategoryBoxes.jsx` | 420 | SUB_CATEGORIES, CATEGORY_BOXES, CategoryBoxes |
| `components/CategoryDirectory.jsx` | 22 | LiveJobCount |
| `components/FeaturedCompanies.jsx` | 783 | FeaturedCompanies |
| `components/Footer.jsx` | 40 | Footer |
| `components/GalaxyOrbit.jsx` | 351 | GalaxyOrbit |
| `components/GalaxyRail.jsx` | 235 | GalaxyRail |
| `components/GenZLayer.jsx` | 66 | GenZLayer |
| `components/InternPlanets.jsx` | 417 | CATEGORY_PLANETS, PLANET_ORDER, Planet, InternPlanets |
| `components/InternStory.jsx` | 168 | InternStory |
| `components/InternSystem.jsx` | 188 | InternSystem |
| `components/InternUniverse.jsx` | 219 | InternUniverse |
| `components/InternshipReadinessHub.jsx` | 316 | INTERNSHIP_CATEGORIES, InternshipReadinessHub |
| `components/JobCategoryHub.jsx` | 184 | JOB_CATEGORIES, JobCategoryHub |
| `components/JobGalaxy.jsx` | 208 | JobGalaxy |
| `components/LiveHub.jsx` | 172 | useLive, LiveHub |
| `components/Logo.jsx` | 19 | Logo |
| `components/Mitu.jsx` | 47 | Mitu |
| `components/Motion.jsx` | 50 | Motion |
| `components/Nav.jsx` | 144 | Nav |
| `components/NavSearch.jsx` | 199 | NavSearch |
| `components/NetConstellation.jsx` | 76 | NetConstellation |
| `components/RequireAuth.jsx` | 24 | RequireAuth |
| `components/Ring.jsx` | 8 | Ring |
| `components/RunningDeerHeader.jsx` | 237 | RunningDeerHeader |
| `components/Scribble.jsx` | 61 | Scribble, Circled, Underline |
| `components/Signature.jsx` | 70 | Signature |
| `components/SonarGuideBot.jsx` | 277 | SonarGuideBot |
| `components/StartupStoryExperience.jsx` | 678 | StartupStoryExperience |
| `components/StoryCard.jsx` | 61 | StoryCard |
| `components/StoryRail.jsx` | 210 | STORY_SETS, storyLink, StoryRail |
| `components/Telemetry.jsx` | 59 | Telemetry |
| `components/Vibe.jsx` | 55 | Vibe |
| `components/admin/Monitor.jsx` | 240 | ActivityTab, TrafficTab, CodeTab |
| `components/applyExtension.js` | 68 | pingExtension, useApplyExtension, applyWithExtension |
| `components/autopilot/HoleCore.jsx` | 110 | HoleCore |
| `components/career/CVHealth.jsx` | 145 | CVHealth |
| `components/career/MockInterview.jsx` | 328 | MockInterview |
| `components/career/VoiceCoach.jsx` | 213 | VoiceCoach |
| `components/career/kit.jsx` | 303 | reduced, Aurora, Magnetic, Tilt, ScoreRing, Typewriter, Md, ResumePicker, JobPicker, jobFromId, KeywordFlight, jobReady |
| `components/galaxyShapes.js` | 39 | SHAPES, makeGalaxy |
| `components/learning/Builder.jsx` | 104 | Builder |
| `components/learning/DocDrawer.jsx` | 60 | DocDrawer |
| `components/learning/Md.jsx` | 25 | Md |
| `components/learning/RoadmapGraph.jsx` | 41 | STATE, RoadmapGraph, progressOf |
| `components/startup/CartoonStory.jsx` | 352 | Person, Say, Ground, CartoonStory |
| `components/startup/ClayScene.jsx` | 247 | ClayScene |
| `components/startup/FounderStory.jsx` | 192 | FounderStory |
| `components/startup/FunderBoard.jsx` | 61 | FunderBoard |
| `components/startup/HeroPhoneStory.jsx` | 168 | HeroPhoneStory |
| `components/startup/StartupVideos.jsx` | 52 | StartupVideos |
| `components/useLogo.js` | 15 | useLogo |
| `config.jsx` | 18 | MAJORS, ConfigProvider, useConfig |
| `i18n.js` | 22 | setLang, useLang, useT |
| `landing/CardVisual.jsx` | 131 | CardVisual |
| `landing/DynamicCTA.jsx` | 255 | DynamicCTA |
| `landing/EntryGate.jsx` | 249 | EntryGate |
| `landing/Experience.jsx` | 588 | Experience |
| `landing/FunnyTyper.jsx` | 126 | HEADLINES, INTERN_HEADLINES, STARTUP_HEADLINES, HEADLINES_EN, INTERN_HEADLINES_EN, STARTUP_HEADLINES_EN, LINES, FunnyTyper |
| `landing/GateFX.jsx` | 153 | — |
| `landing/Hero.jsx` | 410 | HERO_JOB_CATEGORIES, HERO_INTERN_CATEGORIES, Hero |
| `landing/HowItWorks.jsx` | 236 | HowItWorks |
| `landing/IntroStory.jsx` | 46 | introSeen, IntroStory |
| `landing/JoinCTA.jsx` | 196 | JoinCTA |
| `landing/LiveWallpaper.jsx` | 168 | LiveWallpaper |
| `landing/MituVideo.jsx` | 157 | MituVideo |
| `landing/Painter.jsx` | 148 | Painter |
| `landing/Playlist.jsx` | 189 | REELS, Reel, Playlist |
| `landing/Popups.jsx` | 116 | Popups |
| `landing/Roadmap.jsx` | 101 | Roadmap |
| `landing/Services.jsx` | 522 | Services |
| `landing/StormCloud.jsx` | 28 | — |
| `landing/StoryAnimation.jsx` | 193 | FILMS, StoryPlayer, StoryAnimation |
| `landing/StoryCanvas.jsx` | 49 | StoryCanvas |
| `landing/SuccessStories.jsx` | 94 | SuccessStories |
| `landing/ThreeFriendsStory.jsx` | 399 | ThreeFriendsStory |
| `landing/Tutorial.jsx` | 220 | Tutorial |
| `landing/WhyAntlers.jsx` | 109 | WhyAntlers |
| `landing/anime/story.js` | 734 | STORY_LEN, drawAnime |
| `landing/anime/welcome.js` | 469 | bouquet, createWelcome |
| `landing/arts.js` | 4 | ART_STORY, ART_CLOCHE, ART_BEES |
| `landing/hero/JobRain.jsx` | 226 | PERSONAS, JobRain |
| `landing/hero/JobStarSky.jsx` | 144 | FALLBACK, catOf, JobStarSky, toBn, clamp01, hexA |
| `landing/hero/JobStoryIntro.jsx` | 95 | STORY_END, useJobStory, JobStoryIntro |
| `landing/hero/LanternSky.jsx` | 156 | LanternSky |
| `landing/hero/PlaneSky.jsx` | 957 | PlaneSky |
| `landing/story/chorus.jsx` | 566 | DUR, CHORUS |
| `landing/story/people.jsx` | 382 | ARMS, blendArms, RAFI, RAFI_FORMAL, BABA, MA, NILA, HR, Person, Bubble, DeerMark |
| `landing/story/scenes.jsx` | 529 | DUR, SC, CHAPTERS, LINES, clamp, prog, ease, Defs, TitleScene, HomeScene, ParkScene, PhoneScene, AppScene, OfficeScene, PhotoScene |
| `landing/story/sfx.js` | 98 | SFX, CUES |
| `landing/story/startup.jsx` | 461 | DUR, STARTUP |
| `landing/story/voice.js` | 43 | Voices |
| `main.jsx` | 34 | — |
| `pages/AdminPanel.jsx` | 333 | AdminPanel |
| `pages/ApplyExtension.jsx` | 57 | ApplyExtension |
| `pages/Assessments.jsx` | 359 | Assessments, AssessmentTake, AssessmentResult, AssessmentPublic |
| `pages/Autopilot.jsx` | 565 | Autopilot |
| `pages/CVJudge.jsx` | 171 | CVJudge |
| `pages/Certificates.jsx` | 65 | Certificates |
| `pages/Coach.jsx` | 379 | Coach |
| `pages/ColdEmailTool.jsx` | 253 | ColdEmailTool |
| `pages/Dashboard.jsx` | 199 | Dashboard |
| `pages/DemoInterview.jsx` | 769 | DemoInterview |
| `pages/Efficiency.jsx` | 67 | Efficiency |
| `pages/EfficiencyRun.jsx` | 237 | EfficiencyRun |
| `pages/EmployerPanel.jsx` | 279 | EmployerPanel |
| `pages/Home.jsx` | 118 | Home |
| `pages/InternSolar.jsx` | 167 | InternSolar |
| `pages/Internships.jsx` | 323 | Internships |
| `pages/Interview.jsx` | 195 | Interview |
| `pages/JobDetail.jsx` | 236 | JobDetail |
| `pages/JobOfDay.jsx` | 277 | JobOfDay |
| `pages/Jobs.jsx` | 1488 | CATEGORIES, getCH, CH, daysLeft, money, Jobs, CompanyLogo, LinkedInJobsLink, ApplyModal, Applications |
| `pages/Learn.jsx` | 176 | Learn |
| `pages/LearnRoadmap.jsx` | 120 | LearnRoadmap |
| `pages/LiveInterview.jsx` | 340 | LiveInterview |
| `pages/Login.jsx` | 237 | Login |
| `pages/Network.jsx` | 503 | Network |
| `pages/PasswordReset.jsx` | 83 | ForgotPassword, ResetPassword |
| `pages/PilotPage.jsx` | 192 | PilotPage |
| `pages/Portfolio.jsx` | 278 | Portfolio, PublicSite |
| `pages/Programs.jsx` | 128 | Programs |
| `pages/QuickTest.jsx` | 133 | QuickTest |
| `pages/Register.jsx` | 213 | Register |
| `pages/Startup.jsx` | 672 | Startup |
| `pages/Stories.jsx` | 83 | Stories |
| `pages/Studio.jsx` | 542 | Studio |
| `pages/Verify.jsx` | 28 | Verify |
| `pages/internshipStories.js` | 90 | GATE_STORIES, GATE_FACTS |
| `pages/startupFunders.js` | 303 | FUNDERS_CHECKED, FUNDERS, KIND, stageOf, VIDEOS, GLOBAL_STORIES |
| `portfolio/creative.js` | 255 | cosmos, bento, magazine, neo, story, CREATIVE |
| `portfolio/professional.js` | 105 | harvard, corporate, PROFESSIONAL |
| `portfolio/templates.js` | 195 | TEMPLATES, ACCENTS, DEFAULT_SECTIONS, SAMPLE, buildSite |
| `site.jsx` | 39 | applyColors, SiteProvider, useSite, AnnouncementBar |
| `theme.js` | 63 | THEME_TOKENS, THEME_PRESETS, themeCss, applyTheme |
| `track.js` | 49 | TRACKS, getTrack, hasChosenTrack, setTrack, resetTrack, useTrack |
| `utils.js` | 94 | fmt, mmss, toast, confetti, pickVoice, voicesReady, speak |

## Backend API endpoints (164)

Default permission is `IsAuthenticated` (JWT); the column shows overrides.

| Path | View | Permission override |
|---|---|---|
| `/api/auth/register/` | `accounts.views.RegisterView` | AllowAny |
| `/api/auth/login/` | `accounts.views.LoginView` | AllowAny |
| `/api/auth/refresh/` | `accounts.views.RefreshView` | AllowAny |
| `/api/auth/logout/` | `accounts.views.LogoutView` | AllowAny |
| `/api/auth/password/` | `accounts.views.ChangePasswordView` | IsAuthenticated |
| `/api/auth/password/forgot/` | `accounts.password_reset.ForgotPasswordView` | AllowAny |
| `/api/auth/password/reset/` | `accounts.password_reset.ResetPasswordView` | AllowAny |
| `/api/auth/me/` | `accounts.views.MeView` | IsAuthenticated |
| `/api/auth/parse-cv/` | `accounts.views.ParseCVView` | AllowAny |
| `/api/config/` | `core.views.public_config` | AllowAny |
| `/api/health/` | `core.views.health` | AllowAny |
| `/api/waitlist/` | `core.views.waitlist` | AllowAny |
| `/api/videos/` | `core.views.videos` | AllowAny |
| `/api/guide/` | `core.views.guide` | AllowAny |
| `/api/cv/analyze/` | `cv.views.AnalyzeCVView` | IsAuthenticated |
| `/api/cv/analyses/` | `cv.views.MyAnalysesView` | IsAuthenticated |
| `/api/cv/analyses/<int:pk>/` | `cv.views.AnalysisDetailView` | IsAuthenticated |
| `/api/cv/analyses/<int:pk>/pdf/` | `cv.views.AnalysisPDFView` | IsAuthenticated |
| `/api/assessments/skills/` | `assessments.views.SkillTracksView` | AllowAny |
| `/api/assessments/skills/history/` | `assessments.views.SkillHistoryView` | IsAuthenticated |
| `/api/assessments/skills/attempts/<int:pk>/` | `assessments.views.SkillAttemptView` | IsAuthenticated |
| `/api/assessments/skills/attempts/<int:pk>/submit/` | `assessments.views.SkillSubmitView` | IsAuthenticated |
| `/api/assessments/skills/r/<str:code>/` | `assessments.views.SkillPublicView` | AllowAny |
| `/api/assessments/skills/r/<str:code>/image.png` | `assessments.views.SkillImageView` | AllowAny |
| `/api/assessments/skills/share/<str:code>/` | `assessments.views.SkillSharePage` | AllowAny |
| `/api/assessments/skills/<str:key>/start/` | `assessments.views.SkillStartView` | IsAuthenticated |
| `/api/assessments/quick/start/` | `assessments.views.QuickTestStartView` | IsAuthenticated |
| `/api/assessments/quick/<int:pk>/submit/` | `assessments.views.QuickTestSubmitView` | IsAuthenticated |
| `/api/assessments/quick/history/` | `assessments.views.QuickTestHistoryView` | IsAuthenticated |
| `/api/assessments/efficiency/` | `assessments.views.EfficiencyTestListView` | AllowAny |
| `/api/assessments/efficiency/code/<str:code>/` | `assessments.views.EfficiencyByCodeView` | AllowAny |
| `/api/assessments/efficiency/<int:pk>/` | `assessments.views.EfficiencyDetailView` | AllowAny |
| `/api/assessments/efficiency/<int:pk>/start/` | `assessments.views.EfficiencyStartView` | IsAuthenticated |
| `/api/assessments/efficiency/<int:pk>/results/` | `assessments.views.EmployerResultsView` | IsAuthenticated |
| `/api/assessments/efficiency/sessions/<int:sid>/current/` | `assessments.views.EfficiencyCurrentView` | IsAuthenticated |
| `/api/assessments/efficiency/sessions/<int:sid>/answer/` | `assessments.views.EfficiencyAnswerView` | IsAuthenticated |
| `/api/assessments/efficiency/sessions/<int:sid>/event/` | `assessments.views.EfficiencyEventView` | IsAuthenticated |
| `/api/assessments/efficiency/sessions/<int:sid>/snapshot/` | `assessments.views.EfficiencySnapshotView` | IsAuthenticated |
| `/api/assessments/efficiency/sessions/<int:sid>/result/` | `assessments.views.EfficiencyResultView` | IsAuthenticated |
| `/api/interviews/live/` | `interviews.views.LiveListStart` | IsAuthenticated |
| `/api/interviews/live/<int:pk>/` | `interviews.views.LiveDetail` | IsAuthenticated |
| `/api/interviews/live/<int:pk>/answer/` | `interviews.views.LiveAnswer` | IsAuthenticated |
| `/api/interviews/live/<int:pk>/end/` | `interviews.views.LiveEnd` | IsAuthenticated |
| `/api/interviews/start/` | `interviews.views.StartInterviewView` | IsAuthenticated |
| `/api/interviews/history/` | `interviews.views.InterviewHistoryView` | IsAuthenticated |
| `/api/interviews/<int:pk>/` | `interviews.views.InterviewDetailView` | IsAuthenticated |
| `/api/interviews/<int:pk>/answer/` | `interviews.views.AnswerView` | IsAuthenticated |
| `/api/interviews/<int:pk>/finish/` | `interviews.views.FinishInterviewView` | IsAuthenticated |
| `/api/programs/` | `programs.views.ProgramListView` | AllowAny |
| `/api/programs/mine/` | `programs.views.MyApplicationsView` | IsAuthenticated |
| `/api/programs/<int:pk>/` | `programs.views.ProgramDetailView` | AllowAny |
| `/api/programs/<int:pk>/apply/` | `programs.views.ApplyView` | IsAuthenticated |
| `/api/certificates/` | `certifications.views.MyCertificatesView` | IsAuthenticated |
| `/api/certificates/<int:pk>/pdf/` | `certifications.views.CertificatePDFView` | IsAuthenticated |
| `/api/certificates/verify/<str:code>/` | `certifications.views.VerifyCertificateView` | AllowAny |
| `/api/stories/` | `stories.views.StoryListView` | IsAuthenticated |
| `/api/stories/mine/` | `stories.views.MyStoriesView` | IsAuthenticated |
| `/api/jobs/cv-gate/` | `jobs.views.CVGateView` | IsAuthenticated |
| `/api/jobs/` | `jobs.views.JobListView` | AllowAny |
| `/api/jobs/companies/featured/` | `jobs.views.FeaturedCompaniesView` | AllowAny |
| `/api/jobs/scraper/run/` | `jobs.views.ScraperTriggerView` | IsAdminUser |
| `/api/jobs/scraper/status/` | `jobs.views.ScraperStatusView` | AllowAny |
| `/api/jobs/scrape/` | `jobs.views.ScraperTriggerView` | IsAdminUser |
| `/api/jobs/live/` | `jobs.live.LiveDashboardView` | IsAuthenticated |
| `/api/jobs/categories/` | `jobs.views.CategoryDirectoryView` | AllowAny |
| `/api/jobs/logo/<slug:slug>/` | `jobs.views.company_logo` | — |
| `/api/jobs/matches/` | `jobs.views.MatchesView` | IsAuthenticated |
| `/api/jobs/apply-bulk/` | `jobs.views.BulkApplyView` | IsAuthenticated |
| `/api/jobs/auto-apply/` | `jobs.views.AutoApplyView` | IsAuthenticated |
| `/api/jobs/auto-apply/run/` | `jobs.views.AutoApplyRunView` | IsAuthenticated |
| `/api/jobs/applications/` | `jobs.views.MyApplicationsView` | IsAuthenticated |
| `/api/jobs/applications/<int:pk>/autofill/` | `jobs.views.AutofillPacketView` | IsAuthenticated |
| `/api/jobs/applications/<int:pk>/<str:action>/` | `jobs.views.ApplicationActionView` | IsAuthenticated |
| `/api/jobs/employer/applicants/` | `jobs.views.EmployerApplicantsView` | IsAuthenticated |
| `/api/jobs/<int:pk>/` | `jobs.views.JobDetailView` | AllowAny |
| `/api/jobs/<int:pk>/preview/` | `jobs.views.PreviewView` | IsAuthenticated |
| `/api/jobs/<int:pk>/apply/` | `jobs.views.ApplyView` | IsAuthenticated |
| `/api/portfolio/mine/` | `portfolio.views.MinePortfolio` | IsAuthenticated |
| `/api/portfolio/prefill/` | `portfolio.views.Prefill` | IsAuthenticated |
| `/api/portfolio/slug-check/` | `portfolio.views.SlugCheck` | AllowAny |
| `/api/portfolio/design/` | `portfolio.views.DesignForMe` | AllowAny |
| `/api/portfolio/u/<slug:slug>/` | `portfolio.views.PublicPortfolio` | AllowAny |
| `/api/network/` | `network.views.Overview` | IsAuthenticated |
| `/api/network/people/` | `network.views.People` | IsAuthenticated |
| `/api/network/connect/<int:user_id>/` | `network.views.Connect` | IsAuthenticated |
| `/api/network/requests/<int:request_id>/<str:action>/` | `network.views.Respond` | IsAuthenticated |
| `/api/network/dm/<int:user_id>/` | `network.views.Direct` | IsAuthenticated |
| `/api/network/rooms/<slug:slug>/` | `network.views.Room` | IsAuthenticated |
| `/api/network/posts/` | `network.posts.Posts` | IsAuthenticated |
| `/api/network/posts/<int:pk>/` | `network.posts.PostDetail` | IsAuthenticated |
| `/api/network/posts/<int:pk>/like/` | `network.posts.Like` | IsAuthenticated |
| `/api/network/posts/<int:pk>/comments/` | `network.posts.Comments` | IsAuthenticated |
| `/api/startups/pitches/` | `startups.views.Pitches` | IsAuthenticated |
| `/api/startups/pitches/<int:pk>/` | `startups.views.PitchDetail` | IsAuthenticated |
| `/api/startups/pitches/<int:pk>/deck/` | `startups.views.PitchDeck` | IsAuthenticated |
| `/api/startups/pitches/<int:pk>/submit/` | `startups.views.PitchSubmit` | IsAuthenticated |
| `/api/startups/funded/` | `startups.views.Funded` | AllowAny |
| `/api/career/` | `career.views.Overview` | IsAuthenticated |
| `/api/career/resumes/` | `career.views.ResumeListCreate` | IsAuthenticated |
| `/api/career/resumes/<int:pk>/` | `career.views.ResumeDetail` | IsAuthenticated |
| `/api/career/resumes/<int:pk>/file/` | `career.views.ResumeFile` | IsAuthenticated |
| `/api/career/tailor/` | `career.views.TailorListCreate` | IsAuthenticated |
| `/api/career/tailor/<int:pk>/` | `career.views.TailorDetail` | IsAuthenticated |
| `/api/career/tailor/<int:pk>/export/` | `career.views.TailorExport` | IsAuthenticated |
| `/api/career/tailor/<int:pk>/bullet/` | `career.views.TailorBullet` | IsAuthenticated |
| `/api/career/tailor/<int:pk>/gap/` | `career.views.TailorGap` | IsAuthenticated |
| `/api/career/kits/` | `career.views.KitListCreate` | IsAuthenticated |
| `/api/career/kits/<int:pk>/` | `career.views.KitDetail` | IsAuthenticated |
| `/api/career/kits/<int:pk>/practice/` | `career.views.Practice` | IsAuthenticated |
| `/api/career/kits/<int:pk>/chat/` | `career.views.CoachChat` | IsAuthenticated |
| `/api/career/mock/` | `career.views.MockListCreate` | IsAuthenticated |
| `/api/career/mock/<int:pk>/` | `career.views.MockDetail` | IsAuthenticated |
| `/api/career/mock/<int:pk>/answer/` | `career.views.MockAnswer` | IsAuthenticated |
| `/api/career/mock/<int:pk>/next/` | `career.views.MockNext` | IsAuthenticated |
| `/api/console/site/` | `console.views.SiteView` | AllowAny |
| `/api/console/employer/me/` | `console.views.EmployerMe` | IsAuthenticated |
| `/api/console/employer/company/` | `console.views.EmployerCompany` | IsVerifiedEmployer |
| `/api/console/employer/company/logo/` | `console.views.EmployerLogo` | IsVerifiedEmployer |
| `/api/console/employer/jobs/` | `console.views.EmployerJobs` | IsVerifiedEmployer |
| `/api/console/employer/jobs/<int:pk>/` | `console.views.EmployerJob` | IsVerifiedEmployer |
| `/api/console/employer/applicants/` | `console.views.EmployerApplicants` | IsVerifiedEmployer |
| `/api/console/employer/applicants/<int:pk>/` | `console.views.EmployerApplicants` | IsVerifiedEmployer |
| `/api/console/admin/stats/` | `console.views.AdminStats` | IsStaff |
| `/api/console/admin/users/` | `console.views.AdminUsers` | IsStaff |
| `/api/console/admin/users/<int:pk>/` | `console.views.AdminUser` | IsStaff |
| `/api/console/admin/users/<int:pk>/reset-link/` | `console.views.AdminResetLink` | IsStaff |
| `/api/console/admin/employers/` | `console.views.AdminEmployers` | IsStaff |
| `/api/console/admin/employers/<int:pk>/<str:action>/` | `console.views.AdminEmployerAction` | IsStaff |
| `/api/console/admin/jobs/` | `console.views.AdminReviewJobs` | IsStaff |
| `/api/console/admin/jobs/<int:pk>/<str:action>/` | `console.views.AdminReviewJob` | IsStaff |
| `/api/console/admin/settings/` | `console.views.AdminSettings` | IsStaff |
| `/api/console/admin/import/` | `console.views.AdminRunImport` | IsStaff |
| `/api/console/admin/cvs/` | `console.views.AdminCVs` | IsStaff |
| `/api/console/admin/cvs/<int:pk>/file/` | `console.views.AdminCVFile` | IsStaff |
| `/api/learning/roadmaps/` | `learning.views.Roadmaps` | AllowAny |
| `/api/learning/roadmaps/<slug:slug>/` | `learning.views.RoadmapDetail` | AllowAny |
| `/api/learning/nodes/` | `learning.views.NodeSearch` | AllowAny |
| `/api/learning/nodes/<slug:node_id>/` | `learning.views.NodeDoc` | AllowAny |
| `/api/learning/progress/` | `learning.views.Progress` | IsAuthenticated |
| `/api/learning/mine/` | `learning.views.MineList` | IsAuthenticated |
| `/api/learning/mine/<int:pk>/` | `learning.views.MineDetail` | IsAuthenticated |
| `/api/learning/chat/` | `learning.views.Chat` | AllowAny |
| `/api/monitor/activity/` | `monitor.views.Activity` | IsStaff |
| `/api/monitor/traffic/` | `monitor.views.Traffic` | IsStaff |
| `/api/monitor/errors/` | `monitor.views.Errors` | IsStaff |
| `/api/monitor/code/` | `monitor.views.Code` | IsStaff |
| `/api/monitor/code/<int:pk>/` | `monitor.views.CodeDiff` | IsStaff |
| `/api/monitor/beacon/` | `monitor.views.Beacon` | AllowAny |
| `/api/autopilot/options/` | `autopilot.views.Options` | AllowAny |
| `/api/autopilot/pilot/` | `autopilot.views.PilotView` | IsAuthenticated |
| `/api/autopilot/preview/` | `autopilot.views.Preview` | IsAuthenticated |
| `/api/autopilot/drop/` | `autopilot.views.Drop` | IsAuthenticated |
| `/api/autopilot/matches/` | `autopilot.views.Matches` | IsAuthenticated |
| `/api/autopilot/matches/<int:pk>/` | `autopilot.views.MatchDetail` | IsAuthenticated |
| `/api/autopilot/matches/<int:pk>/pitch/` | `autopilot.views.PitchView` | IsAuthenticated |
| `/api/autopilot/matches/<int:pk>/sent/` | `autopilot.views.Sent` | IsAuthenticated |
| `/api/autopilot/matches/<int:pk>/followups/<int:day>/sent/` | `autopilot.views.FollowupSent` | IsAuthenticated |
| `/api/autopilot/followups/` | `autopilot.views.Followups` | IsAuthenticated |
| `/api/autopilot/stats/` | `autopilot.views.Stats` | IsAuthenticated |
| `/api/autopilot/opens/` | `autopilot.views.Opens` | IsAuthenticated |
| `/api/autopilot/page/<slug:slug>/` | `autopilot.views.PublicPage` | AllowAny |
| `/api/autopilot/jotd/` | `autopilot.views.JotD` | AllowAny |
| `/api/autopilot/tools/cold-email/` | `autopilot.views.ColdEmail` | AllowAny |
| `/api/cron/daily/` | `autopilot.cron.daily` | — |

## External integrations

| Integration | Where | Env vars | Status in production |
|---|---|---|---|
| Postgres (Neon via Vercel Marketplace) | all data | `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (migrations, imports); `POSTGRES_*` / `PG*` set by the integration | ✅ Production only |
| Django signing / JWT | auth, tokens, password-reset links | `DJANGO_SECRET_KEY` | ✅ Production only |
| Daily Vercel Cron | `/api/cron/daily/` (autopilot drop + some company imports) | `CRON_SECRET` | ✅ Production only |
| Site URL in emails / autopilot page links | password reset, autopilot emails | `SITE_URL` | ✅ Production |
| Email (SMTP) | password reset, "a company opened your page" alerts | `EMAIL_BACKEND`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `DEFAULT_FROM_EMAIL` | ❌ not set — falls back to the console backend, so **no email is ever delivered** |
| Anthropic (optional LLM wording) | cover letters, some coach texts — server only | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_RATE` | ⚪ not set by design (rule-based fallback is used) |
| Job sources | importers (`apps/jobs/*`) | `ENABLE_NEXTJOBZ`, `ENABLE_TELETALK`, `ENABLE_HIMALAYAS`, `ENABLE_JOBICY`, `CAREERJET_API_KEY`, `CAREERJET_*`, `HIMALAYAS_*`, `RELIEFWEB_*`, `NEXTJOBZ_*`, `IMPORT_WORKERS`, `WORKDAY_GAP_SECONDS`, `MIN_OPEN_JOBS`, `FIRST_FILL_BELOW` | ⚪ defaults; importers run from the GitHub Actions workflow once its secret exists |
| Discord link | community button | `DISCORD_INVITE_URL` | ⚪ default |
| Telemetry (own) | `/api/monitor/beacon/` page views + JS errors | — | ✅ (Do Not Track respected) |
| Storage (S3-compatible, from the Neon integration) | not used by the code | `AWS_*` | ⚪ unused — uploaded files go to `/tmp` and do not persist |
| Frontend build | API base, admin link | `VITE_API_URL` (empty = same origin), `VITE_DJANGO_ADMIN_URL` | ✅ |

## Environment variables: code vs `.env.example` vs Vercel

| Variable | Read by code | In an `.env.example` | Vercel Production | Vercel Preview | Note |
|---|---|---|---|---|---|
| `DJANGO_SECRET_KEY` | ✅ | ✅ | ✅ | ❌ | preview deploys crash without it (DEBUG is off in the cloud) |
| `DATABASE_URL` | ✅ | ❌ | ✅ | ❌ | preview has no database |
| `CRON_SECRET` | ✅ | ❌ | ✅ | ❌ | |
| `SITE_URL` | ✅ | ✅ | ✅ | ❌ | |
| `DJANGO_DEBUG` | ✅ | ✅ | ✅ (False) | ❌ | defaults to False on Vercel anyway |
| `ALLOWED_HOSTS` | ✅ | ❌ (`DJANGO_ALLOWED_HOSTS` is listed but **never read**) | ❌ | ❌ | default covers `*.vercel.app` |
| `EMAIL_*`, `DEFAULT_FROM_EMAIL` | ✅ | only `EMAIL_BACKEND` | ❌ | ❌ | **missing → no emails** |
| `ANTHROPIC_API_KEY` | ✅ | ✅ | ❌ | ❌ | optional |
| `ENABLE_LINKEDIN_GUEST_SCRAPER` | ❌ never read | ✅ (root example) | ❌ | ❌ | stale; LinkedIn is never scraped |
| `CORS_ALLOWED_ORIGINS` | ✅ | ✅ | ❌ | ❌ | not needed (same-origin `/api`) |
| importer variables (see above) | ✅ | ❌ | ❌ | ❌ | defaults are fine |

## User flows

1. **Sign up** — `/register` → `POST /api/auth/register/` (optional CV parse: `POST /api/auth/parse-cv/`) → access token in memory + refresh cookie → `/me`.
2. **Log in / log out** — `/login` → `POST /api/auth/login/` (5 failures lock for 15 min); session restored on reload with `POST /api/auth/refresh/`; logout `POST /api/auth/logout/` blacklists the refresh token. Password reset: `/forgot-password` → `POST /api/auth/password/forgot/` → emailed link `/reset-password/:uid/:token` → `POST /api/auth/password/reset/`.
3. **Profile** — `/me` (Dashboard) → `GET/PATCH /api/auth/me/`; public portfolio site `/portfolio` → `/u/:slug`.
4. **Job listing & search** — `/jobs` (`GET /api/jobs/?q=&cat=&type=…`, `GET /api/jobs/categories/`), home galaxy and Top jobs, `/jobs/:id` (`GET /api/jobs/:id/`), `/internships`.
5. **Job apply** — `/jobs/:id` → `GET /api/jobs/:id/preview/` (CV gate: blocked below CV score 60) → `POST /api/jobs/:id/apply/` (email / partner / portal) → `/applications` (`GET /api/jobs/applications/`); bulk auto-apply `POST /api/jobs/apply-bulk/`.
6. **CV upload → judging → result** — `/cv` → `POST /api/cv/analyze/` (PDF/DOCX) → score, rejection probability, fixes → `GET /api/cv/analyses/:id/pdf/`; CV Studio `/studio` (`/api/career/resumes/`, `/api/career/tailor/…`).
7. **AI interviewer** — `/interview` (`POST /api/interviews/start/` → `POST /api/interviews/:id/answer/` × n → `POST /api/interviews/:id/finish/` → feedback); live voice `/interview/live` (`/api/interviews/live/…` start, answer, end with spoken report); coach `/coach` (`/api/career/kits/…`, mock `/api/career/mock/…`).
8. **Certification** — earn by passing the quick test (`/quick-test`), efficiency test (`/efficiency/:id`) or a skill assessment (≥ 60, `/assessments/:key/take`) → view `/certificates` (`GET /api/certificates/`) → download `GET /api/certificates/:id/pdf/` → public verify `/verify/:code` (`GET /api/certificates/verify/:code/`).
9. **Autopilot** — black hole → `/autopilot` (`/api/autopilot/pilot|drop|matches|followups|stats|opens`), public `/p/:slug`, `/jotd`, `/tools/cold-email`.
10. **Admin** — `/admin-panel` (staff; `/api/console/*`, `/api/monitor/*`), employer `/employer` (`/api/console/employer/*`), Django admin `/admin/`.
