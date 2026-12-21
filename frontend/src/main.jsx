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

// The installable app: opens fast and works from the home screen (public/sw.js). Only on the real site.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__shInstall = e; });
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
