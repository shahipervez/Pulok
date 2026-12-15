import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setLang, useLang, useT } from "./i18n";

function Probe() {
  const t = useT();
  const [l] = useLang();
  return <p data-l={l}>{t("Jobs", "চাকরি")} · {t("Only English")}</p>;
}

describe("i18n", () => {
  it("shows English by default and switches every component to Bangla", () => {
    render(<Probe />);
    expect(screen.getByText("Jobs · Only English")).toBeInTheDocument();
    act(() => setLang("bn"));
    expect(screen.getByText("চাকরি · Only English")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("bn");
    expect(localStorage.getItem("prothom_lang")).toBe("bn");
    act(() => setLang("en"));
    expect(screen.getByText("Jobs · Only English")).toHaveAttribute("data-l", "en");
  });
});
