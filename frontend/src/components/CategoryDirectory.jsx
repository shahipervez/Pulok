import { useEffect, useState } from "react";
import { api } from "../api";
import "../styles/category-directory.css";

/** The number of open jobs on the site right now (refreshed every minute). */
export default function LiveJobCount({ L, kind = "job" }) {
  const [n, setN] = useState(null);
  useEffect(() => {
    let live = true;
    const get = () => api(`/api/jobs/categories/${kind === "internship" ? "?type=internship" : ""}`).then((x) => live && setN(x?.stats?.live_jobs ?? null)).catch(() => {});
    get();
    const id = setInterval(get, 60 * 1000);
    return () => { live = false; clearInterval(id); };
  }, [kind]);
  if (n == null) return null;
  return (
    <span className="live-count" title={L ? "এখন খোলা চাকরি" : "Jobs open right now"}>
      <i aria-hidden="true" />
      {n.toLocaleString(L ? "bn-BD" : "en-US")} {L ? "টি লাইভ জব" : "live jobs"}
    </span>
  );
}
