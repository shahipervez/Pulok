/** Listening for one short spoken answer (assessments), and working out what was meant. */
export const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

/** onText(said) once, after a short pause · onInterim(words) while talking · onBlocked() when the mic isn't allowed. → { stop } */
export function listenOnce({ onText, onInterim, onBlocked, pause = 900 }) {
  let live = true, rec = null, timer = null, final = "";
  const finish = (said) => { if (!live) return; live = false; clearTimeout(timer); try { rec?.abort(); } catch { /* stopped */ } onText(said); };
  const boot = () => {
    if (!live) return;
    rec = new SR();
    rec.lang = "en-IN"; rec.continuous = true; rec.interimResults = true;
    let base = final;
    rec.onresult = (e) => {
      let fin = "", mid = "";
      for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript + " ") : (mid += e.results[i][0].transcript));
      final = base + fin;
      const said = (final + mid).trim();
      if (!said || !live) return;
      onInterim?.(said);
      clearTimeout(timer);
      timer = setTimeout(() => finish(said), pause);
    };
    rec.onerror = (e) => { if (/not-allowed/.test(e.error)) { live = false; onBlocked?.(); } };
    rec.onend = () => { if (live) setTimeout(boot, 150); };
    try { rec.start(); } catch { /* starting twice */ }
  };
  boot();
  return { stop() { live = false; clearTimeout(timer); try { rec?.abort(); } catch { /* stopped */ } } };
}

const words = (s) => String(s).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9+#]+/g, " ").trim().split(" ").filter(Boolean);
const LETTER = { a: 0, ay: 0, eh: 0, hey: 0, b: 1, be: 1, bee: 1, bi: 1, c: 2, see: 2, sea: 2, si: 2, d: 3, dee: 3, the: 3, di: 3 };
const PLACE = { one: 0, first: 0, 1: 0, "1st": 0, two: 1, to: 1, too: 1, second: 1, 2: 1, "2nd": 1, three: 2, third: 2, 3: 2, "3rd": 2, four: 3, for: 3, fourth: 3, 4: 3, "4th": 3, last: 3 };
const SMALL = new Set("the a an of to in is it and or for on that this i think its with be are by my answer option".split(" "));

/** → {do: "pick", k} | {do: "repeat"|"options"|"skip"|"back"|"submit"|"wait"|"hint"} | null (not understood) */
export function understand(said, options = []) {
  const w = words(said), t = w.join(" ");
  if (!w.length) return null;
  // "option B", "answer is C", "number two", "the first one" — the last one said wins ("A… no, B")
  const named = [...t.matchAll(/\b(?:option|answer is|answer|letter|number|choose|pick|go with|its|select)\s+(?:is\s+|option\s+|number\s+)?(\w+)/g)].map((m) => LETTER[m[1]] ?? PLACE[m[1]]).filter((x) => x !== undefined);
  if (named.length) return { do: "pick", k: named[named.length - 1] };
  const nth = t.match(/\b(first|second|third|fourth|last) (one|option|answer)\b/);
  if (nth) return { do: "pick", k: PLACE[nth[1]] };
  if (/\b(submit|finish( the)? test|im done|i am done)\b/.test(t)) return { do: "submit" };
  if (/\b(repeat|again|say that|pardon|come again|read it|once more|abar)\b/.test(t)) return { do: /option/.test(t) ? "options" : "repeat" };
  if (/\b(go back|previous|back)\b/.test(t) && w.length < 7) return { do: "back" };
  if (/\b(skip|next|pass|dont know|do not know|no idea|not sure|jani na)\b/.test(t) && w.length < 9) return { do: "skip" };
  if (/\b(wait|hold on|one (second|minute|moment)|let me think|thinking|give me)\b/.test(t)) return { do: "wait" };
  if (/\b(hint|help|explain|clue)\b/.test(t) && w.length < 9) return { do: "hint" };
  // saying the answer itself: the option that shares clearly the most words
  const mine = new Set(w.filter((x) => !SMALL.has(x)));
  const hit = options.map((o) => { const ow = [...new Set(words(o).filter((x) => !SMALL.has(x)))]; const n = ow.filter((x) => mine.has(x)).length; return ow.length ? n / Math.min(ow.length, Math.max(mine.size, 1)) * Math.min(1, n / Math.min(2, ow.length)) : 0; });
  const best = Math.max(0, ...hit);
  if (best >= 0.6 && hit.filter((x) => x > best - 0.2).length === 1) return { do: "pick", k: hit.indexOf(best) };
  if (w.length <= 4) { // a bare letter, however the browser spelled it
    for (let i = w.length - 1; i >= 0; i--) if (w[i] in LETTER && !(w[i] === "the" && i < w.length - 1)) return { do: "pick", k: LETTER[w[i]] };
    if (w.length === 1 && w[0] in PLACE) return { do: "pick", k: PLACE[w[0]] };
  }
  return null;
}
