import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import JobOfDay from "./JobOfDay";
import { HttpResponse, http, server } from "../test/server";
import { renderAt } from "../test/render";

const card = (id, title) => ({ id, title, company: { name: "iFarmer", slug: "ifarmer", color: "#2C7" }, location: "Dhaka", remote: false,
  job_type: "full_time", salary_min: null, salary_max: null, posted_at: new Date().toISOString(), deadline: null,
  category: { id: "it", en: "IT & Software", bn: "আইটি" }, fresher: true, apply_url: "https://example.com/apply" });

describe("JobOfDay", () => {
  it("shows today's pick, the live wire and earlier picks", async () => {
    server.use(http.get("*/api/autopilot/jotd/", () => HttpResponse.json({ date: "2026-12-15", next_at: new Date(Date.now() + 3600e3).toISOString(),
      today_count: 4, job: { ...card(1, "Data Science Trainee"), description: "Build models." }, wire: [card(2, "QA Engineer")], earlier: [{ date: "2026-12-14", ...card(3, "Designer") }] })));
    renderAt(<JobOfDay />);
    expect(await screen.findByText("Data Science Trainee")).toBeInTheDocument();
    expect(screen.getByText("QA Engineer")).toBeInTheDocument();
    expect(screen.getByText("Designer")).toBeInTheDocument();
  });
  it("shows an error with Try again, and recovers", async () => {
    let fail = true;
    server.use(http.get("*/api/autopilot/jotd/", () => (fail ? new HttpResponse(null, { status: 500 })
      : HttpResponse.json({ date: "2026-12-15", next_at: new Date().toISOString(), today_count: 0, wire: [], earlier: [] }))));
    renderAt(<JobOfDay />);
    const alert = await screen.findByRole("alert");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(alert).not.toBeInTheDocument();
  });
});
