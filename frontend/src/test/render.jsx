import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../auth";

/** Render a component inside a router (and optionally the auth provider) at a given URL. */
export function renderAt(ui, { path = "/", route = "*", auth = false } = {}) {
  const tree = <MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={ui} /><Route path="*" element={<p>elsewhere</p>} /></Routes></MemoryRouter>;
  return render(auth ? <AuthProvider>{tree}</AuthProvider> : tree);
}
