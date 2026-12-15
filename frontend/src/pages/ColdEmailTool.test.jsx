import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import ColdEmailTool from "./ColdEmailTool";
import { HttpResponse, http, server } from "../test/server";
import { renderAt } from "../test/render";

describe("ColdEmailTool", () => {
  it("asks for the required fields before calling the server", async () => {
    renderAt(<ColdEmailTool />);
    await userEvent.click(screen.getAllByRole("button", { name: /write/i }).at(-1));
    expect(screen.getByRole("alert")).toHaveTextContent(/name, the job title and the company/i);
  });
  it("writes the email from the server answer", async () => {
    let body;
    server.use(http.post("*/api/autopilot/tools/cold-email/", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ subject: "Data Analyst — Mim", body: "Hi there,\n\nI bring Excel and SQL.", words: 7, skills_used: ["Excel", "SQL"], compose: { gmail: "https://mail.google.com/x", mailto: "mailto:" } });
    }));
    renderAt(<ColdEmailTool />);
    await userEvent.type(screen.getByPlaceholderText(/junior data analyst/i), "Data Analyst");
    await userEvent.type(screen.getByPlaceholderText(/bkash/i), "Shop BD");
    const name = [...document.querySelectorAll("input")].find((i) => i.closest("label")?.textContent.match(/your name/i));
    await userEvent.type(name, "Mim");
    await userEvent.click(screen.getAllByRole("button", { name: /write/i }).at(-1));
    expect(await screen.findByDisplayValue("Data Analyst — Mim")).toBeInTheDocument();
    expect(body).toMatchObject({ title: "Data Analyst", company: "Shop BD", name: "Mim" });
  });
  it("shows the server's 400 message", async () => {
    server.use(http.post("*/api/autopilot/tools/cold-email/", () => HttpResponse.json({ detail: "Your name, the role and the company are needed." }, { status: 400 })));
    renderAt(<ColdEmailTool />);
    await userEvent.type(screen.getByPlaceholderText(/junior data analyst/i), "X");
    await userEvent.type(screen.getByPlaceholderText(/bkash/i), "Y");
    const name = [...document.querySelectorAll("input")].find((i) => i.closest("label")?.textContent.match(/your name/i));
    await userEvent.type(name, "Z");
    await userEvent.click(screen.getAllByRole("button", { name: /write/i }).at(-1));
    expect(await screen.findByRole("alert")).toHaveTextContent(/are needed/);
  });
});
