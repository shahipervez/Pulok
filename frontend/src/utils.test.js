import { describe, expect, it, vi } from "vitest";
import { fmt, mmss, pickVoice, toast } from "./utils";

describe("fmt / mmss", () => {
  it("formats numbers with separators", () => { expect(fmt(12609)).toBe("12,609"); expect(fmt("0")).toBe("0"); });
  it("formats seconds as m:ss and never goes below 0:00", () => {
    expect(mmss(0)).toBe("0:00"); expect(mmss(65)).toBe("1:05"); expect(mmss(899.7)).toBe("14:59"); expect(mmss(-3)).toBe("0:00"); expect(mmss(undefined)).toBe("0:00");
  });
});

describe("toast", () => {
  it("shows a message and hides it after 3 s", () => {
    vi.useFakeTimers();
    toast("সেভ হয়েছে");
    const t = document.getElementById("toast");
    expect(t).toHaveTextContent("সেভ হয়েছে");
    expect(t).toHaveClass("on");
    vi.advanceTimersByTime(3100);
    expect(t).not.toHaveClass("on");
  });
});

describe("pickVoice", () => {
  it("returns null when the browser has no voices", () => { expect(pickVoice("en")).toBeNull(); });
  it("prefers a natural English voice", () => {
    window.speechSynthesis = { getVoices: () => [{ name: "Robot", lang: "en-US" }, { name: "Google UK English Female", lang: "en-GB" }] };
    expect(pickVoice("en").name).toBe("Google UK English Female");
    delete window.speechSynthesis;
  });
});
