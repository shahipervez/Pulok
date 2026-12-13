import { createContext, useContext, useEffect, useState } from "react";
import { api, refreshAccess, tokens } from "./api";

const AuthCtx = createContext(null);
// A plain "this browser has signed in before" hint — not a token, no secret. Without it a visitor is shown the
// site at once instead of waiting a server round-trip for a session check (that check still runs in the background).
const HINT = "sh_signed_in";
const hint = { get: () => { try { return localStorage.getItem(HINT) === "1"; } catch { return false; } },
  set: (on) => { try { on ? localStorage.setItem(HINT, "1") : localStorage.removeItem(HINT); } catch { /* private mode */ } } };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);     // public pages may render
  const [checked, setChecked] = useState(false); // the session check finished (protected pages wait for this)

  // Restore the session from the HttpOnly refresh cookie (silent; no token is ever stored in JS storage).
  useEffect(() => {
    if (!hint.get()) setReady(true); // first-time / signed-out visitor: render now
    refreshAccess()
      .then((ok) => { hint.set(ok); return ok ? api("/api/auth/me/").then(setUser) : null; })
      .catch(() => tokens.clear())
      .finally(() => { setReady(true); setChecked(true); });
  }, []);

  const login = async (email, password) => {
    const d = await api("/api/auth/login/", { method: "POST", body: { email, password } });
    tokens.set(d.access);
    hint.set(true);
    setUser(d.user);
    return d.user;
  };
  const register = async (form) => {
    const d = await api("/api/auth/register/", { method: "POST", body: form });
    tokens.set(d.access);
    hint.set(true);
    setUser(d.user);
    return d.user;
  };
  const logout = async () => {
    try { await api("/api/auth/logout/", { method: "POST", retry: false }); } catch { /* already signed out */ }
    tokens.clear();
    hint.set(false);
    setUser(null);
  };
  const updateMe = async (patch) => { const u = await api("/api/auth/me/", { method: "PATCH", body: patch }); setUser(u); return u; };

  return <AuthCtx.Provider value={{ user, ready, checked, login, register, logout, updateMe }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
