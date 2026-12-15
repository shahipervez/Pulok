import { render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";
import { lazyRetry } from "./lazy";

describe("lazyRetry", () => {
  it("retries a failed import once", async () => {
    const factory = vi.fn()
      .mockRejectedValueOnce(new Error("Unable to preload CSS for /assets/x.css"))
      .mockResolvedValueOnce({ default: () => <p>loaded</p> });
    const C = lazyRetry(factory, 1);
    render(<Suspense fallback={<p>wait</p>}><C /></Suspense>);
    expect(await screen.findByText("loaded")).toBeInTheDocument();
    expect(factory).toHaveBeenCalledTimes(2);
  });
});
