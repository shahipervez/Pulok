import { describe, expect, it, vi } from "vitest";
import { caf, raf, startLevel, tooSlow } from "../lib/frames";

describe("the shared animation clock", () => {
  it("starts lower on phones, weak computers and data saver", () => {
    expect(startLevel({ hardwareConcurrency: 8 })).toBe(0);
    expect(startLevel({ hardwareConcurrency: 8 }, true)).toBe(1);
    expect(startLevel({ hardwareConcurrency: 2 })).toBe(2);
    expect(startLevel({ hardwareConcurrency: 8, connection: { saveData: true } })).toBe(2);
  });
  it("only calls a device slow when many refreshes are late", () => {
    expect(tooSlow(Array(40).fill(16))).toBe(false);
    expect(tooSlow([...Array(35).fill(16), ...Array(5).fill(200)])).toBe(false);
    expect(tooSlow(Array(40).fill(60))).toBe(true);
    expect(tooSlow(Array(40).fill(33), 1)).toBe(false); // battery saver: 30 fps by design
  });
  it("runs a callback once, and never one that was stopped", async () => {
    const a = vi.fn(), b = vi.fn();
    raf(a); caf(raf(b));
    await vi.waitFor(() => expect(a).toHaveBeenCalledTimes(1));
    expect(b).not.toHaveBeenCalled();
  });
  it("stops a loop that another one cancels during the same refresh", async () => {
    const late = vi.fn(); let id = 0;
    const first = vi.fn(() => caf(id));
    raf(first); id = raf(late);
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    expect(late).not.toHaveBeenCalled();
  });
});
