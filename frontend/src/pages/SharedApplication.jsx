import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { BASE, api } from "../api";
import "../styles/applications.css";

const web = (v) => (/^https?:\/\//i.test(v || "") ? v : "");

/** /a/:token: one application, opened by the recruiter from the email. In English, no sign-in. */
export default function SharedApplication() {
  const { token } = useParams();
  const [a, setA] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots"; m.content = "noindex"; document.head.append(m);
    const url = `/api/jobs/shared/${encodeURIComponent(token)}/`;
    api(url).then((d) => { setA(d); document.title = `${d.name}: ${d.job}`; api(url, { method: "POST" }).catch(() => {}); })
      .catch((x) => setErr(x.status === 404 ? "This application is no longer available." : x.message));
    return () => m.remove();
  }, [token]);
  if (err) return <div className="page ap-shared"><div className="ap-paper"><h1>Not available</h1><p>{err}</p></div></div>;
  if (!a) return <div className="page ap-shared"><div className="ap-paper" aria-busy="true"><p>Loading…</p></div></div>;
  return (
    <div className="page ap-shared">
      <article className="ap-paper">
        <p className="ap-for">Application for {a.job} at {a.company}</p>
        <h1>{a.name}</h1>
        <p className="ap-who">{[a.major, a.university, a.graduation_year, a.cgpa && `CGPA ${a.cgpa}`].filter(Boolean).join(" · ")}</p>
        <div className="ap-acts">
          {a.cv && <a className="btn btn-ink" href={`${BASE}/api/jobs/shared/${encodeURIComponent(token)}/cv/`} download>Download CV</a>}
          {a.email && <a className="btn btn-out" href={`mailto:${a.email}?subject=${encodeURIComponent(`Your application: ${a.job}`)}`}>Email {a.name.split(" ")[0]}</a>}
          {a.phone && <a className="btn btn-out" href={`tel:${a.phone.replace(/[^\d+]/g, "")}`}>Call {a.phone}</a>}
        </div>
        <h2>Cover letter</h2>
        <pre className="letter">{a.cover_letter}</pre>
        {a.skills.length > 0 && <><h2>Skills</h2><ul className="ap-skills">{a.skills.map((s) => <li key={s}>{s}</li>)}</ul></>}
        {(web(a.linkedin) || web(a.github)) && <p>{web(a.linkedin) && <a className="link" href={a.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>} {web(a.github) && <a className="link" href={a.github} target="_blank" rel="noopener noreferrer">GitHub</a>}</p>}
        <p className="ap-note">Sent with Sonarhorin. {a.name.split(" ")[0]} is told that this application was opened.</p>
      </article>
    </div>
  );
}
