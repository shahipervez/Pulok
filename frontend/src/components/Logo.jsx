import { useT } from "../i18n";

/**
 * The Sonarhorin logo: the golden deer in a dark badge with a gold ring and glow, so it stands out on any
 * background (light pages, the dark home sky, the footer), next to the wordmark in a gold gradient.
 */
export default function Logo({ light = false, size = "md", showText = true, bangla = false }) {
  const t = useT();
  return (
    <span className={`brand ${light ? "light" : ""} logo-size-${size}`}>
      <span className="brand-mark">
        <img src="/logo-icon.webp" srcSet="/logo-icon.webp 1x, /logo-icon-256.webp 2x" width="64" height="64" alt={showText ? "" : "Sonarhorin"} className="brand-golden-deer-logo" draggable="false" />
      </span>
      {showText && (bangla
        ? <span className="word word-bn" lang="bn">সোনারহরিণ</span>
        : <span className="word">{t("Sonarhorin", "সোনারহরিণ")}</span>)}
    </span>
  );
}
