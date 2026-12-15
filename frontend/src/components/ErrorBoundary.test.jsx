import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ErrorBoundary from "./ErrorBoundary";

let explode = true;
function Bomb() { if (explode) throw new Error("boom"); return <p>fine now</p>; }

describe("ErrorBoundary", () => {
  it("shows a friendly message with Try again, and recovers", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<MemoryRouter><ErrorBoundary resetKey="/a"><Bomb /></ErrorBoundary></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent(/something went wrong/i);
    explode = false;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(screen.getByText("fine now")).toBeInTheDocument();
    spy.mockRestore();
  });
  it("clears the error when the page changes", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    explode = true;
    const { rerender } = render(<MemoryRouter><ErrorBoundary resetKey="/a"><Bomb /></ErrorBoundary></MemoryRouter>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    explode = false;
    rerender(<MemoryRouter><ErrorBoundary resetKey="/b"><Bomb /></ErrorBoundary></MemoryRouter>);
    expect(screen.getByText("fine now")).toBeInTheDocument();
    spy.mockRestore();
  });
  it("reloads once when a page file is missing after a new deploy", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, writable: true });
    function Chunk() { throw new Error("Failed to fetch dynamically imported module: /assets/x.js"); }
    render(<MemoryRouter><ErrorBoundary resetKey="/a"><Chunk /></ErrorBoundary></MemoryRouter>);
    expect(reload).toHaveBeenCalledTimes(1);
    render(<MemoryRouter><ErrorBoundary resetKey="/a"><Chunk /></ErrorBoundary></MemoryRouter>);
    expect(reload).toHaveBeenCalledTimes(1); // not a reload loop
    spy.mockRestore();
  });
});
