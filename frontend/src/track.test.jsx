import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getTrack, hasChosenTrack, resetTrack, setTrack, TRACKS, useTrack } from "./track";

function Probe() { const [t] = useTrack(); return <p>{TRACKS[t].en}</p>; }

describe("track", () => {
  it("defaults to job and ignores unknown values", () => {
    expect(getTrack()).toBe("job");
    localStorage.setItem("prothom_track", "pirate");
    expect(getTrack()).toBe("job");
    setTrack("pirate");
    expect(getTrack()).toBe("job");
  });
  it("remembers the choice for this visit and tells listeners", () => {
    render(<Probe />);
    expect(hasChosenTrack()).toBe(false);
    act(() => setTrack("startup"));
    expect(screen.getByText("Startup")).toBeInTheDocument();
    expect(hasChosenTrack()).toBe(true);
    resetTrack();
    expect(hasChosenTrack()).toBe(false);
    expect(getTrack()).toBe("startup");
  });
});
