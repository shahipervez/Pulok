import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useT } from "../i18n";

/** 404 — the address doesn't match any page. Points to the places people usually want. */
export default function NotFound() {
  const t = useT();
  const { pathname } = useLocation();
  useEffect(() => { document.title = t("Page not found — Sonarhorin", "পেজ পাওয়া যায়নি — সোনারহরিণ"); }, [t]);
  return (
    <div className="page nf-page">
      <div className="wrap narrow nf-box">
        <p className="nf-code" aria-hidden="true">404</p>
        <h1 className="h2">{t("This page wandered off", "এই পেজটা হারিয়ে গেছে")}</h1>
        <p className="muted">{t("We couldn't find", "খুঁজে পাইনি")} <code>{pathname}</code>. {t("It may have moved, or the link is mistyped.", "হয়তো সরানো হয়েছে, বা লিংকে ভুল আছে।")}</p>
        <div className="eb-actions">
          <Link className="btn btn-ink" to="/jobs">{t("Browse jobs", "জব দেখো")}</Link>
          <Link className="btn btn-ghost" to="/">{t("Go home", "হোমে যাও")}</Link>
        </div>
      </div>
    </div>
  );
}
