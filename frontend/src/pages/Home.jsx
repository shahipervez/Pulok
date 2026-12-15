import { useEffect, useState } from "react";
import LazySection from "../components/LazySection";
import { useNavigate } from "react-router-dom";
import { getTrack, hasChosenTrack, useTrack } from "../track";
import { useLang } from "../i18n";
import EntryGate from "../landing/EntryGate";
import FeaturedCompanies from "../components/FeaturedCompanies";
const Experience = lazyRetry(() => import("../landing/Experience"));
import Hero from "../landing/Hero";
const Painter = lazyRetry(() => import("../landing/Painter"));
const Playlist = lazyRetry(() => import("../landing/Playlist"));
import Popups from "../landing/Popups";
import { lazyRetry } from "../lib/lazy";
const Roadmap = lazyRetry(() => import("../landing/Roadmap"));
const Services = lazyRetry(() => import("../landing/Services"));
const StoryAnimation = lazyRetry(() => import("../landing/StoryAnimation"));
const SuccessStories = lazyRetry(() => import("../landing/SuccessStories"));
const Tutorial = lazyRetry(() => import("../landing/Tutorial"));

/**
 * Page 1. First visit → “তুমি কেন এসেছো?” (Job / Internship / Startup). Everything below then follows that choice:
 * hero world (Categories with Living Visual Background) → interactive tutorial walkthrough → services (horizontal) → the film → your road → সোনারহরিণ TV → experience → painter → stories.
 */
export default function Home() {
  const nav = useNavigate();
  const [track, setTrack] = useTrack();
  const [gate, setGate] = useState(() => !hasChosenTrack());

  useEffect(() => {
    if (track === "startup") {
      nav("/startup", { replace: true });
      return;
    }
    if (track === "internship") {
      nav("/internships", { replace: true });
      return;
    }
  }, [track, nav]);

  useEffect(() => {
    // Record initial history state if not yet set
    if (typeof window !== "undefined") {
      if (!window.history.state) {
        window.history.replaceState({ gate: !hasChosenTrack(), track: getTrack() }, "");
      }
    }

    const onPopState = (e) => {
      // Whenever the user clicks the browser Back or Forward button:
      if (e.state && e.state.gate) {
        setGate(true);
      } else if (!e.state || (!e.state.track && e.state.gate !== false)) {
        setGate(true);
      } else if (e.state && e.state.track) {
        setTrack(e.state.track);
        setGate(false);
      }
    };

    const onOpen = () => {
      if (typeof window !== "undefined") {
        window.history.pushState({ gate: true }, "", "/?gate=1");
      }
      setGate(true);
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("open_track_gate", onOpen);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("open_track_gate", onOpen);
    };
  }, [setTrack]);

  const handleOpenGate = () => {
    if (typeof window !== "undefined") {
      window.history.pushState({ gate: true }, "", "/?gate=1");
    }
    setGate(true);
  };

  const [lang] = useLang();
  const L = lang === "bn" ? 1 : 0;

  return (
    <>
      {gate && <EntryGate onDone={() => setGate(false)} />}
      <Hero ready={!gate} />
      {!gate && (
        <button
          type="button"
          className="floating-back-gate"
          onClick={handleOpenGate}
          title={L ? "৩টি অপশনে ফিরে যাও" : "Go back to 3 options"}
        >
          <span className="fbg-arrow">←</span>
          <span className="fbg-lbl">
            {track === "job"
              ? L ? "💼 জব খুঁজছি" : "💼 Find a Job"
              : track === "internship"
              ? L ? "🎓 ইন্টার্নশিপ" : "🎓 Internship"
              : L ? "🚀 স্টার্টআপ" : "🚀 Idea to Business"}
          </span>
          <span className="fbg-badge">{L ? "বদলান" : "Switch Track"}</span>
        </button>
      )}
      {!gate && <Popups />}
      {/* Behind the full-screen entry gate nothing below the hero is visible: don't run it yet. Below the fold, each
          section loads (code + data + animation) only as the visitor scrolls near it. */}
      {!gate && (
        <>
          <LazySection minHeight={900} margin="400px"><FeaturedCompanies /></LazySection>
          {/* Job Galaxy now lives in the "Find a Job" hero background (JobStarSky) */}
          <LazySection><Tutorial /></LazySection>
          <LazySection><Services /></LazySection>
          <LazySection minHeight={900}><StoryAnimation /></LazySection>
          <LazySection><Roadmap /></LazySection>
          <LazySection><Playlist /></LazySection>
          {track !== "startup" && <LazySection><Experience /></LazySection>}
          <LazySection><Painter /></LazySection>
          <LazySection><SuccessStories /></LazySection>
        </>
      )}
    </>
  );
}
