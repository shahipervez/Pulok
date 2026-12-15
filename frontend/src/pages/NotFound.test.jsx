import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound from "./NotFound";
import { renderAt } from "../test/render";

describe("NotFound", () => {
  it("names the missing address and links to jobs and home", () => {
    renderAt(<NotFound />, { path: "/jobz/12" });
    expect(screen.getByRole("heading", { name: /wandered off/i })).toBeInTheDocument();
    expect(screen.getByText("/jobz/12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /browse jobs/i })).toHaveAttribute("href", "/jobs");
    expect(screen.getByRole("link", { name: /go home/i })).toHaveAttribute("href", "/");
    expect(document.title).toMatch(/not found/i);
  });
});
