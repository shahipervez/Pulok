/**
 * Roadmap graph — roadmap.sh style, Gen-Z skin: a glowing spine, section stations, steps zig-zagging off it.
 * Step state comes from `progress` (done · doing · skip) or the node itself (known · optional).
 */
export const STATE = { done: "✓", doing: "◐", skip: "–" };

export default function RoadmapGraph({ sections = [], progress = {}, onOpen, active, hue = 270, L }) {
  let k = 0;
  return (
    <div className="rg" style={{ "--h": hue }}>
      <i className="rg-spine" aria-hidden="true" />
      {sections.map((s, si) => (
        <section key={si} className="rg-sec">
          <h3 className="rg-station"><span>{String(si + 1).padStart(2, "0")}</span>{s.title}</h3>
          <div className="rg-nodes">
            {s.nodes.map((n) => {
              const st = progress[n.id] || (n.known ? "skip" : "");
              const side = k++ % 2 ? "r" : "l";
              return (
                <button key={n.id} type="button" style={{ "--i": k }}
                  className={`rg-node ${side} ${st} ${n.optional ? "opt" : ""} ${active === n.id ? "on" : ""}`}
                  onClick={() => onOpen && onOpen(n)}>
                  <i className="rg-dot" aria-hidden="true">{STATE[st] || ""}</i>
                  <b>{n.title}</b>
                  <small>{n.optional ? (L ? "ঐচ্ছিক · " : "optional · ") : ""}{n.known ? (L ? "জানা · " : "known · ") : ""}~{n.hours}h{n.custom ? " · ✎" : ""}</small>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <div className="rg-end"><span>🎯</span>{L ? "চাকরির জন্য তৈরি" : "Job-ready"}</div>
    </div>
  );
}

export function progressOf(sections, progress) {
  const all = sections.flatMap((s) => s.nodes).filter((n) => !n.optional && !n.known);
  const done = all.filter((n) => progress[n.id] === "done" || progress[n.id] === "skip").length;
  return { done, total: all.length, pct: all.length ? Math.round((done / all.length) * 100) : 0 };
}
