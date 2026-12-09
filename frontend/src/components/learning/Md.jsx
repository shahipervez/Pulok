/** Tiny markdown for chat replies: **bold**, _italic_, lists, paragraphs. No HTML is ever injected. */
const inline = (s) => s.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((p, i) =>
  p.startsWith("**") && p.endsWith("**") ? <b key={i}>{p.slice(2, -2)}</b>
    : p.length > 2 && p.startsWith("_") && p.endsWith("_") ? <em key={i}>{p.slice(1, -1)}</em> : <span key={i}>{p}</span>);

export default function Md({ text = "" }) {
  const out = [];
  let list = null, ordered = false;
  const flush = () => { if (list) { out.push({ t: ordered ? "ol" : "ul", items: list }); list = null; } };
  text.split("\n").forEach((raw) => {
    const ln = raw.trimEnd();
    const b = ln.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
    if (b) { const o = /\d/.test(b[1]); if (list && o !== ordered) flush(); ordered = o; (list ??= []).push(b[2]); return; }
    flush();
    if (ln.trim()) out.push({ t: "p", text: ln });
  });
  flush();
  return (
    <div className="lm-md">
      {out.map((b, i) => b.t === "p" ? <p key={i}>{inline(b.text)}</p>
        : b.t === "ol" ? <ol key={i}>{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ol>
          : <ul key={i}>{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>)}
    </div>
  );
}
