import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import Certificates from "./Certificates";
import { renderAt } from "../test/render";

describe("Certificates", () => {
  it("verifies a code by opening its public page (code upper-cased and trimmed)", async () => {
    renderAt(<Certificates />, { path: "/certificates", route: "/certificates", auth: true });
    await userEvent.type(screen.getByPlaceholderText("SH-XXXXXXXX"), "  sh-ab12cd34 ");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("elsewhere")).toBeInTheDocument();
  });
});
