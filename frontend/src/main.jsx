import { toast } from "./utils";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./auth";
import { SiteProvider } from "./site";
import { ConfigProvider } from "./config";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "@fontsource/hind-siliguri/700.css";
import "@fontsource/caveat/600.css";
import "@fontsource/galada/400.css";
import "./styles/landing.css";
import "./styles/app.css";
import "./styles/v3.css";
import "./styles/stories.css";
import "./styles/career.css";
import "./styles/login.css";
import "./styles/featured.css";
import "./styles/refresh.css";
import "./styles/genz.css";
import "./styles/brand.css";
import "./styles/showcase.css";
import "./styles/mobile-a11y.css";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <ConfigProvider>
      <AuthProvider>
        <SiteProvider>
        <App />
        </SiteProvider>
      </AuthProvider>
    </ConfigProvider>
  </BrowserRouter>,
);

// Safety net: an action whose error nobody caught (a click that failed on the server or the network) still tells
// the person what happened instead of silently doing nothing.
{
  addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    if (r && (r.name === "AbortError" || r === "timeout")) return;
    if (r && typeof r.status === "number") {
      e.preventDefault();
      toast(r.status === 401 ? "Please log in again." : r.message || "Something went wrong. Please try again.");
    }
  });
}

// A page's CSS/JS chunk failed to preload. Usually a navigation cut it short (Safari does this) — harmless, the file
// loads again when needed. After a new deploy the old file may be gone (404): then reload once to get the new site.
addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  const url = String(e.payload?.message || "").match(/\/assets\/[^\s"')]+/)?.[0];
  if (!url) return;
  fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => {
    if (r.status !== 404) return;
    let tried = false;
    try { tried = sessionStorage.getItem("sh_chunk_reload") === "1"; sessionStorage.setItem("sh_chunk_reload", "1"); } catch { /* private mode */ }
    if (!tried) location.reload();
  }).catch(() => {});
});

