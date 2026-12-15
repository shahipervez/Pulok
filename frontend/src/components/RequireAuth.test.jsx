import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RequireAuth from "./RequireAuth";
import { HttpResponse, http, server } from "../test/server";
import { renderAt } from "../test/render";

describe("RequireAuth", () => {
  it("sends a signed-out visitor to the login page", async () => {
    renderAt(<RequireAuth><p>secret</p></RequireAuth>, { path: "/cv", route: "/cv", auth: true });
    await screen.findByText("elsewhere");
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
  });
  it("waits for the session check before deciding (no flash to login)", async () => {
    localStorage.setItem("sh_signed_in", "1");
    server.use(
      http.post("*/api/auth/refresh/", () => HttpResponse.json({ access: "a" })),
      http.get("*/api/auth/me/", () => HttpResponse.json({ id: 1, full_name: "R" })),
    );
    renderAt(<RequireAuth><p>secret</p></RequireAuth>, { path: "/cv", route: "/cv", auth: true });
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    await screen.findByText("secret");
  });
});
