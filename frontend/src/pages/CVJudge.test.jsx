import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import CVJudge from "./CVJudge";
import { HttpResponse, http, server } from "../test/server";
import { renderAt } from "../test/render";

const pdf = (size = 2000, name = "cv.pdf") => new File([new Uint8Array(size)], name, { type: "application/pdf" });
const choose = (f) => fireEvent.change(document.querySelector("input[type=file]"), { target: { files: [f] } });

// a signed-in student (the page sits behind RequireAuth)
const signedIn = () => {
  localStorage.setItem("sh_signed_in", "1");
  server.use(http.post("*/api/auth/refresh/", () => HttpResponse.json({ access: "a" })),
    http.get("*/api/auth/me/", () => HttpResponse.json({ id: 1, full_name: "Rafi", major: "CSE" })));
};
beforeEach(signedIn);

describe("CVJudge", () => {
  it("refuses the wrong file type before uploading anything", async () => {
    server.use(http.get("*/api/cv/analyses/", () => HttpResponse.json([])));
    renderAt(<CVJudge />, { auth: true });
    await screen.findByRole("button", { name: /judge my cv/i });
    choose(new File(["x"], "selfie.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/pdf, docx or txt/i);
  });

  it("refuses a file over 5 MB", async () => {
    server.use(http.get("*/api/cv/analyses/", () => HttpResponse.json([])));
    renderAt(<CVJudge />, { auth: true });
    await screen.findByRole("button", { name: /judge my cv/i });
    choose(pdf(6 * 1048576));
    expect(await screen.findByRole("alert")).toHaveTextContent(/limit is 5 MB/i);
  });

  it("asks for a file when nothing is chosen", async () => {
    server.use(http.get("*/api/cv/analyses/", () => HttpResponse.json([])));
    renderAt(<CVJudge />, { auth: true });
    await screen.findByRole("button", { name: /judge my cv/i });
    await userEvent.click(screen.getByRole("button", { name: /judge my cv/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/choose your cv/i);
  });

  it("shows the server's message when the file can't be read, and lets you try again", async () => {
    server.use(
      http.get("*/api/cv/analyses/", () => HttpResponse.json([])),
      http.post("*/api/cv/analyze/", async () => { await new Promise((r) => setTimeout(r, 300)); return HttpResponse.json({ detail: "Could not read this file. Is it password-protected or corrupted?" }, { status: 400 }); }),
    );
    renderAt(<CVJudge />, { auth: true });
    await screen.findByRole("button", { name: /judge my cv/i });
    choose(pdf());
    const btn = screen.getByRole("button", { name: /judge my cv/i });
    await userEvent.click(btn);
    expect(screen.getByRole("button", { name: /judging/i })).toBeDisabled(); // no double submit
    expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent(/password-protected/);
    expect(screen.getByRole("button", { name: /judge my cv/i })).toBeEnabled();
  });

  it("the drop zone works from the keyboard", async () => {
    server.use(http.get("*/api/cv/analyses/", () => HttpResponse.json([])));
    renderAt(<CVJudge />, { auth: true });
    await screen.findByRole("button", { name: /judge my cv/i });
    const zone = screen.getByRole("button", { name: /choose your cv file/i });
    expect(zone).toHaveAttribute("tabindex", "0");
  });
});
