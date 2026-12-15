import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { tokens } from "./api";
import { AuthProvider, useAuth } from "./auth";
import { HttpResponse, http, server } from "./test/server";

let ctx;
function Probe() { ctx = useAuth(); return <p>{ctx.ready ? "ready" : "wait"} {ctx.checked ? "checked" : "-"} {ctx.user?.full_name || "anon"}</p>; }

describe("AuthProvider", () => {
  it("renders a signed-out visitor at once, then finishes the session check", async () => {
    let release;
    server.use(http.post("*/api/auth/refresh/", () => new Promise((ok) => { release = () => ok(new HttpResponse(null, { status: 204 })); })));
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByText(/ready - anon/)).toBeInTheDocument(); // no hint → no waiting
    await waitFor(() => expect(release).toBeTypeOf("function"));
    release();
    await screen.findByText(/ready checked anon/);
  });

  it("restores a session from the refresh cookie and sets the hint", async () => {
    localStorage.setItem("sh_signed_in", "1");
    server.use(
      http.post("*/api/auth/refresh/", () => HttpResponse.json({ access: "t1" })),
      http.get("*/api/auth/me/", () => HttpResponse.json({ id: 1, full_name: "Rafi Ahmed" })),
    );
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByText(/wait/)).toBeInTheDocument(); // signed in before → wait for the user
    await screen.findByText(/ready checked Rafi Ahmed/);
    expect(localStorage.getItem("sh_signed_in")).toBe("1");
  });

  it("logs in, shows the error on bad credentials, and logs out", async () => {
    server.use(
      http.post("*/api/auth/login/", async ({ request }) => {
        const b = await request.json();
        return b.password === "right" ? HttpResponse.json({ access: "tok", user: { id: 2, full_name: "Mim" } })
          : HttpResponse.json({ detail: "Wrong phone number or password." }, { status: 400 });
      }),
      http.post("*/api/auth/logout/", () => new HttpResponse(null, { status: 205 })),
    );
    render(<AuthProvider><Probe /></AuthProvider>);
    await screen.findByText(/checked/);
    await expect(ctx.login("m@x.com", "wrong")).rejects.toThrow("Wrong phone number or password.");
    await act(() => ctx.login("m@x.com", "right"));
    expect(screen.getByText(/Mim/)).toBeInTheDocument();
    expect(tokens.access).toBe("tok");
    expect(localStorage.getItem("sh_signed_in")).toBe("1");
    await act(() => ctx.logout());
    expect(screen.getByText(/anon/)).toBeInTheDocument();
    expect(tokens.access).toBeNull();
    expect(localStorage.getItem("sh_signed_in")).toBeNull();
  });

  it("logs out locally even when the server can't be reached", async () => {
    server.use(http.post("*/api/auth/logout/", () => HttpResponse.error()));
    render(<AuthProvider><Probe /></AuthProvider>);
    await screen.findByText(/checked/);
    tokens.set("x");
    await act(() => ctx.logout());
    await waitFor(() => expect(tokens.access).toBeNull());
  });
});
