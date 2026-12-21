import { Suspense, useEffect, useState } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import "./components/applyExtension"; // records applications the extension saw submitted, on any page
import Footer from "./components/Footer";
import Signature from "./components/Signature";
import { setTrack } from "./track";
import AppShell from "./components/AppShell";
import Motion from "./components/Motion";
import Nav from "./components/Nav";
import GenZLayer from "./components/GenZLayer";
import Telemetry from "./components/Telemetry";
import RequireAuth from "./components/RequireAuth";
const SonarGuideBot = lazyRetry(() => import("./components/SonarGuideBot"));
import { AnnouncementBar } from "./site";

// Core routes eagerly loaded for instant initial render
import Home from "./pages/Home";
import { lazyRetry } from "./lib/lazy";
const Login = lazyRetry(() => import("./pages/Login"));

// Code-split lazy routes for ultra-fast (< 1s) initial load
const Register = lazyRetry(() => import("./pages/Register"));
const Dashboard = lazyRetry(() => import("./pages/Dashboard"));
const CVJudge = lazyRetry(() => import("./pages/CVJudge"));
const QuickTest = lazyRetry(() => import("./pages/QuickTest"));
const Interview = lazyRetry(() => import("./pages/Interview"));
const Jobs = lazyRetry(() => import("./pages/Jobs"));
const JobDetail = lazyRetry(() => import("./pages/JobDetail"));
const NotFound = lazyRetry(() => import("./pages/NotFound"));
const Autopilot = lazyRetry(() => import("./pages/Autopilot"));
const JobOfDay = lazyRetry(() => import("./pages/JobOfDay"));
const ColdEmailTool = lazyRetry(() => import("./pages/ColdEmailTool"));
const PilotPage = lazyRetry(() => import("./pages/PilotPage"));
const Applications = lazyRetry(() => import("./pages/Applications"));
const SharedApplication = lazyRetry(() => import("./pages/SharedApplication"));
const Internships = lazyRetry(() => import("./pages/Internships"));
const Programs = lazyRetry(() => import("./pages/Programs"));
const Certificates = lazyRetry(() => import("./pages/Certificates"));
const Verify = lazyRetry(() => import("./pages/Verify"));
const Stories = lazyRetry(() => import("./pages/Stories"));
const Portfolio = lazyRetry(() => import("./pages/Portfolio"));
const PublicSite = lazyRetry(() => import("./pages/Portfolio").then((m) => ({ default: m.PublicSite })));
const Network = lazyRetry(() => import("./pages/Network"));
const Startup = lazyRetry(() => import("./pages/Startup"));
const Studio = lazyRetry(() => import("./pages/Studio"));
const Coach = lazyRetry(() => import("./pages/Coach"));
const LiveInterview = lazyRetry(() => import("./pages/LiveInterview"));
const Learn = lazyRetry(() => import("./pages/Learn"));
const Assessments = lazyRetry(() => import("./pages/Assessments"));
const AssessmentTake = lazyRetry(() => import("./pages/Assessments").then((m) => ({ default: m.AssessmentTake })));
const AssessmentResult = lazyRetry(() => import("./pages/Assessments").then((m) => ({ default: m.AssessmentResult })));
const AssessmentPublic = lazyRetry(() => import("./pages/Assessments").then((m) => ({ default: m.AssessmentPublic })));
const LearnRoadmap = lazyRetry(() => import("./pages/LearnRoadmap"));
const Efficiency = lazyRetry(() => import("./pages/Efficiency"));
const EfficiencyRun = lazyRetry(() => import("./pages/EfficiencyRun"));
const EmployerPanel = lazyRetry(() => import("./pages/EmployerPanel"));
const AdminPanel = lazyRetry(() => import("./pages/AdminPanel"));
const ForgotPassword = lazyRetry(() => import("./pages/PasswordReset").then((m) => ({ default: m.ForgotPassword })));
const ApplyExtension = lazyRetry(() => import("./pages/ApplyExtension"));
const ResetPassword = lazyRetry(() => import("./pages/PasswordReset").then((m) => ({ default: m.ResetPassword })));

function PageFallback() {
  return (
    <div style={{ minHeight: "50vh", display: "grid", placeItems: "center" }}>
      <div
        style={{
          width: 32,
          height: 32,
          border: "3px solid rgba(255,194,61,0.2)",
          borderTopColor: "#FFC23D",
          borderRadius: "50%",
          animation: "shSpin 0.6s linear infinite",
        }}
      />
      <style>{`@keyframes shSpin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

function ScrollTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" }), 80);
    else scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

const P = (el) => <RequireAuth>{el}</RequireAuth>;

function TrackSync() {
  const { user } = useAuth();
  useEffect(() => { if (user?.track) setTrack(user.track); }, [user?.track]);
  return null;
}

/** Mounts its children once the browser is idle after the first paint (helpers that aren't needed to read the page). */
function IdleMount({ children }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const go = () => setOn(true);
    const id = typeof requestIdleCallback === "function" ? requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 2500);
    return () => (typeof cancelIdleCallback === "function" ? cancelIdleCallback(id) : clearTimeout(id));
  }, []);
  return on ? children : null;
}

export default function App() {
  const { pathname } = useLocation();
  const exam = /^\/efficiency\/\d+/.test(pathname) || pathname.startsWith("/u/");
  return (
    <>
      <ScrollTop />
      <TrackSync />
      {!exam && <Motion />}
      {!exam && <Signature />}
      {!exam && <AnnouncementBar />}
      {!exam && <Nav />}
      {!exam && <GenZLayer />}
      <Telemetry />
      <main>
        <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:uid/:token" element={<ResetPassword />} />
            <Route path="/register" element={<Register />} />
            <Route path="/me" element={P(<Dashboard />)} />
            <Route path="/cv" element={P(<CVJudge />)} />
            <Route path="/quick-test" element={P(<QuickTest />)} />
            <Route path="/interview" element={P(<Interview />)} />
            <Route path="/jobs" element={<Jobs />} />
            <Route path="/jobs/:id" element={<JobDetail />} />
            <Route path="/apply-extension" element={<ApplyExtension />} />
            <Route path="/internships" element={<Internships />} />
            <Route path="/applications" element={P(<Applications />)} />
            <Route path="/programs" element={<Programs />} />
            <Route path="/certificates" element={<Certificates />} />
            <Route path="/verify/:code" element={<Verify />} />
            <Route path="/stories" element={<Stories />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/u/:slug" element={<PublicSite />} />
            <Route path="/network" element={P(<Network />)} />
            <Route path="/startup" element={<Startup />} />
            <Route path="/studio" element={P(<Studio />)} />
            <Route path="/coach" element={P(<Coach />)} />
            <Route path="/interview/live" element={P(<LiveInterview />)} />
            <Route path="/assessments" element={<Assessments />} />
            <Route path="/assessments/:key/take" element={P(<AssessmentTake />)} />
            <Route path="/assessments/result/:id" element={P(<AssessmentResult />)} />
            <Route path="/assessments/r/:code" element={<AssessmentPublic />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/learn/new" element={P(<LearnRoadmap />)} />
            <Route path="/learn/my/:id" element={P(<LearnRoadmap />)} />
            <Route path="/learn/:slug" element={<LearnRoadmap />} />
            <Route path="/autopilot" element={P(<Autopilot />)} />
            <Route path="/jotd" element={<JobOfDay />} />
            <Route path="/tools/cold-email" element={<ColdEmailTool />} />
            <Route path="/a/:token" element={<SharedApplication />} />
            <Route path="/p/:slug" element={<PilotPage />} />
            <Route path="/efficiency" element={<Efficiency />} />
            <Route path="/efficiency/:id" element={P(<EfficiencyRun />)} />
            <Route path="/employer" element={<RequireAuth role="employer"><EmployerPanel /></RequireAuth>} />
            <Route path="/admin-panel" element={<RequireAuth role="admin"><AdminPanel /></RequireAuth>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      {!exam && <Footer />}
      <AppShell />
      {!exam && <IdleMount><Suspense fallback={null}><SonarGuideBot /></Suspense></IdleMount>}
    </>
  );
}