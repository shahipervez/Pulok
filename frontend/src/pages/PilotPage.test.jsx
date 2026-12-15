import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PilotPage from "./PilotPage";
import { HttpResponse, http, server } from "../test/server";
import { renderAt } from "../test/render";

describe("PilotPage", () => {
  it("passes the email token through (so the open is recorded) and shows the profile", async () => {
    let url;
    server.use(http.get("*/api/autopilot/page/:slug/", ({ request }) => { url = new URL(request.url); return HttpResponse.json({
      name: "Rafi Ahmed", headline: "", pitch: "I built a bus-ticket app.", major: "CSE", university: "IUBAT", year: 2026,
      skills: ["React", "SQL"], proof: [{ title: "Bus app", url: "https://example.com" }], roles: ["Web Developer"], linkedin: "", github: "", portfolio: "", assessments: [] }); }));
    renderAt(<PilotPage />, { path: "/p/abc123?r=tok-1", route: "/p/:slug" });
    expect(await screen.findByText("Rafi Ahmed")).toBeInTheDocument();
    expect(url.pathname).toBe("/api/autopilot/page/abc123/");
    expect(url.searchParams.get("r")).toBe("tok-1");
    expect(screen.getByText("Web Developer")).toBeInTheDocument();
  });
  it("shows a friendly not-found page", async () => {
    server.use(http.get("*/api/autopilot/page/:slug/", () => HttpResponse.json({ detail: "Not found." }, { status: 404 })));
    renderAt(<PilotPage />, { path: "/p/nope", route: "/p/:slug" });
    expect(await screen.findByText(/not|isn't|নেই/i, { selector: "h1, h2, p" })).toBeInTheDocument();
  });
});
