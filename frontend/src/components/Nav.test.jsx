import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import Nav from "./Nav";
import { renderAt } from "../test/render";

describe("Nav (mobile menu)", () => {
  it("opens and closes the menu with the keyboard", async () => {
    renderAt(<Nav />, { path: "/jobs", auth: true });
    const btn = screen.getByRole("button", { name: "Menu" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    btn.focus();
    await userEvent.keyboard("{Enter}");
    expect(btn).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{Escape}");
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });
  it("has the main sections as links", () => {
    renderAt(<Nav />, { path: "/", auth: true });
    for (const href of ["/jobs", "/internships", "/startup", "/network"]) {
      expect(document.querySelector(`a[href="${href}"]`)).toBeTruthy();
    }
  });
});
