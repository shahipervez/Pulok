"""Roadmap chat — "I want to become a Product Manager" → a roadmap you can shape by talking.

Rule-based (no language model), stateless: the client sends back the roadmap it is holding as `context`.
Understands, in this order:
  · a goal            "I want to become / be a …", "roadmap for …", "how to become …", Banglish "… hote chai"
  · skills you have   "I already know Python and SQL"            → those steps are marked known and skipped
  · your time         "10 hours a week", "2 hours a day", "in 6 months" → a week-by-week plan
  · explain a step    "what is Docker?", "explain RAG"            → that step's documentation
  · edit              "add Docker", "remove Kotlin / skip Kotlin"
"""
import math
import re

from .library import NODES
from .roadmaps import BY_SLUG, HIRED, ROADMAPS, expand

GOAL_RX = re.compile(r"(?:want to (?:become|be|work as|get into|learn)|wanna be|become an?|be an?\s|career in|roadmap (?:for|to)|"
                     r"how (?:do i|to|can i) (?:become|get into|start)|interested in|switch to|path to|hote chai|hobo|hoite chai|"
                     r"i(?:'m| am) (?:aiming|planning) for)\s*(.+)", re.I)
KNOW_RX = re.compile(r"\b(?:i (?:already )?know|already know|i(?:'m| am) (?:good|comfortable|fluent) (?:at|with|in)|i(?:'ve| have) (?:learned|learnt|done|studied)|"
                     r"i can (?:already )?(?:use|write|code)|done with|ami (?:jani|pari))\b(.+)", re.I)
EXPLAIN_RX = re.compile(r"^(?:what(?:'s| is| are)|explain|tell me about|define|why (?:do i need|learn)|ki eta|eta ki)\s+(.+?)\??$", re.I)
ADD_RX = re.compile(r"^(?:please )?(?:add|include|also learn|put)\s+(.+)", re.I)
REMOVE_RX = re.compile(r"^(?:please )?(?:remove|skip|drop|delete|no need for|without)\s+(.+)", re.I)
HOURS_RX = re.compile(r"(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s*(?:a|per|/|every|each)?\s*(day|week|daily|weekly)", re.I)
MONTHS_RX = re.compile(r"(?:in|within|by)\s*(\d+)\s*(months?|weeks?)", re.I)

STARTERS = ["I want to become a Product Manager", "I want to become a Machine Learning Engineer", "Roadmap for Data Analyst",
            "How do I become a Backend Developer?"]
ALIASES = {  # extra words people use for a node
    "python": ["python"], "git": ["git", "github", "version control"], "sql": ["sql", "mysql", "postgres", "database queries"],
    "stats": ["statistics", "stats", "probability"], "linalg": ["linear algebra", "calculus", "maths", "math"],
    "dsa": ["dsa", "algorithms", "data structures", "leetcode", "problem solving"], "cs-basics": ["networking", "operating system", "how the internet works"],
    "excel": ["excel", "spreadsheet", "google sheets"], "pandas": ["pandas", "numpy"], "dataviz": ["visualization", "visualisation", "matplotlib", "charts", "storytelling"],
    "bi": ["power bi", "tableau", "powerbi", "dashboards"], "eda": ["eda", "exploratory"], "ab-testing": ["a/b", "ab test", "a/b testing", "experiments"],
    "ml-basics": ["machine learning", "ml", "scikit", "sklearn"], "deep-learning": ["deep learning", "neural network", "pytorch", "tensorflow", "cnn"],
    "nlp-llm": ["nlp", "llm", "transformer", "rag", "gpt", "chatgpt", "generative ai", "genai"], "mlops": ["mlops", "model deployment", "deploy models"],
    "ml-portfolio": ["kaggle", "ml portfolio"], "html-css": ["html", "css", "tailwind"], "javascript": ["javascript", "js"], "typescript": ["typescript", "ts"],
    "react": ["react", "next.js", "nextjs"], "frontend-perf": ["web performance", "accessibility", "testing"], "backend-lang": ["django", "laravel", "node", "express", "spring", "flask", "backend framework"],
    "rest-api": ["rest", "api", "apis"], "databases": ["database design", "redis", "mongodb", "nosql"], "security": ["security", "owasp"],
    "system-design": ["system design", "architecture"], "linux": ["linux", "command line", "terminal", "bash"], "docker": ["docker", "containers"],
    "cicd": ["ci/cd", "cicd", "github actions", "pipelines"], "cloud": ["cloud", "aws", "azure", "gcp"], "k8s": ["kubernetes", "k8s"],
    "iac-monitoring": ["terraform", "monitoring", "grafana", "prometheus"], "kotlin-android": ["kotlin", "android"], "flutter": ["flutter", "dart"],
    "pm-basics": ["product management"], "user-research": ["user research", "user interviews"], "prioritization": ["prioritisation", "prioritization", "roadmapping", "okr"],
    "metrics": ["product metrics", "analytics", "kpi"], "prd": ["prd", "agile", "scrum", "requirements"], "pm-case": ["pm interview", "product case"],
    "design-basics": ["visual design", "typography", "colour", "color theory"], "figma": ["figma"], "ux-process": ["ux", "usability", "wireframes"],
    "design-portfolio": ["design portfolio", "case study"], "marketing-basics": ["marketing basics", "branding", "4ps"],
    "social-ads": ["facebook ads", "meta ads", "social media", "paid ads"], "seo-content": ["seo", "content writing"],
    "marketing-analytics": ["google analytics", "ga4", "marketing analytics"], "cv": ["cv", "resume"], "interview": ["interview"],
    "linkedin-network": ["linkedin", "networking"],
}


def _norm(s):
    return " " + re.sub(r"[^a-z0-9+#/.\s-]", " ", (s or "").lower()) + " "


def find_nodes(text):
    """Node ids mentioned in free text, longest alias first, no overlaps."""
    low = _norm(text)
    found, taken = [], []
    pairs = sorted(((a, nid) for nid, al in ALIASES.items() for a in al + [NODES[nid]["title"].lower()]), key=lambda p: -len(p[0]))
    for alias, nid in pairs:
        for m in re.finditer(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", low):
            if any(a <= m.start() < b for a, b in taken):
                continue
            taken.append((m.start(), m.end()))
            if nid not in found:
                found.append(nid)
    return found


def find_roadmap(text):
    low = _norm(text)
    best, score = None, 0
    for r in ROADMAPS:
        for a in r["aka"] + [r["title"].lower()]:
            if re.search(rf"(?<![a-z0-9]){re.escape(a)}(?![a-z0-9])", low) and len(a) > score:
                best, score = r, len(a)
    return best


def _payload(rm, goal, source=""):
    d = expand(rm) if isinstance(rm, dict) and "aka" in rm else rm
    out = {"title": d["title"], "goal": goal, "source": source or d.get("slug", ""), "emoji": d.get("emoji", "✨"),
           "hue": d.get("hue", 260), "sections": d["sections"]}
    return _recount(out)


def _recount(rm):
    rm["hours"] = sum(n["hours"] for s in rm["sections"] for n in s["nodes"] if not n.get("optional") and not n.get("known"))
    rm["count"] = sum(len(s["nodes"]) for s in rm["sections"])
    return rm


def _custom_roadmap(goal, nids):
    """No curated match: build one from the steps the goal mentions, plus foundations and getting hired."""
    base = ["git"] + (["python"] if any(n in nids for n in ("ml-basics", "pandas", "deep-learning", "nlp-llm", "mlops")) else [])
    core = [n for n in nids if n not in base and n not in HIRED[1]]
    sections = [{"title": "Foundations", "nodes": [_ref(n) for n in base]}] if base else []
    sections.append({"title": "Core of your goal", "nodes": [_ref(n) for n in core]})
    sections.append({"title": HIRED[0], "nodes": [_ref(n) for n in HIRED[1]]})
    title = goal.strip().rstrip(".!?")
    title = title[:1].upper() + title[1:]
    return _recount({"title": title[:60], "goal": goal, "source": "", "emoji": "✨", "hue": 260, "sections": sections})


def _ref(nid, optional=False):
    n = NODES[nid]
    return {"id": nid, "title": n["title"], "hours": n["hours"], "optional": optional}


def _all_ids(rm):
    return [n["id"] for s in rm["sections"] for n in s["nodes"]]


def _weeks_plan(rm, hours_per_week):
    """Lay the required steps end to end on a calendar; a short step can share a week with the next one."""
    todo = [n for s in rm["sections"] for n in s["nodes"] if not n.get("optional") and not n.get("known")]
    plan, done = [], 0.0
    for n in todo:
        start = int(done // hours_per_week) + 1
        done += n["hours"]
        end = max(start, math.ceil(done / hours_per_week - 1e-9))
        plan.append({"weeks": f"Week {start}" if end == start else f"Weeks {start}–{end}", "id": n["id"], "title": n["title"]})
    return plan, max(1, math.ceil(done / hours_per_week - 1e-9)) if todo else 0


def _doc_reply(nid):
    n = NODES[nid]
    d = n["doc"]
    steps = "\n".join(f"{i}. {x}" for i, x in enumerate(d["learn"], 1))
    return (f"**{n['title']}** — {d['what']}\n\n**Why it matters:** {d['why']}\n\n**Learn it in this order:**\n{steps}\n\n"
            f"**Prove it:** {d['project']}\n\n_About {n['hours']} hours._")


def reply(message, context=None):
    msg = (message or "").strip()[:600]
    rm = context.get("roadmap") if isinstance(context, dict) else None
    if rm and not isinstance(rm.get("sections"), list):
        rm = None
    low = msg.lower()
    if not msg or re.fullmatch(r"(hi|hello|hey|salam|assalamu ?alaikum|hii+)[.! ]*", low):
        return {"reply": "Hi! Tell me what you want to become — for example **“I want to become a Product Manager”** — and I'll build your roadmap, "
                         "with documentation for every step. Then tell me what you already know and how much time you have, and I'll shape it to you.",
                "roadmap": rm, "suggestions": STARTERS}

    # explain a step
    m = EXPLAIN_RX.match(msg)
    if m and not GOAL_RX.search(msg):
        nids = find_nodes(m.group(1))
        if nids:
            return {"reply": _doc_reply(nids[0]), "roadmap": rm, "focus": nids[0],
                    "suggestions": [f"Add {NODES[nids[0]]['title']}"] if rm and nids[0] not in _all_ids(rm) else ["I have 10 hours a week"]}

    # a goal → a roadmap
    g = GOAL_RX.search(msg)
    target = find_roadmap(g.group(1) if g else msg)
    if g or (target and not rm):
        goal = re.sub(r"^(?:an?|the)\s+", "", (g.group(1) if g else msg).strip(), flags=re.I).rstrip(".!? ")
        if target:
            new = _payload(target, goal)
            lines = "\n".join(f"**{s['title']}** — " + ", ".join(n["title"] + (" (optional)" if n["optional"] else "") for n in s["nodes"]) for s in new["sections"])
            return {"reply": f"Here's your **{target['title']}** roadmap — {target['summary']}\n\n{lines}\n\n"
                             f"That's about **{new['hours']} hours** of focused learning for the required steps. Tap any step for its documentation. "
                             "Tell me what you already know, or how many hours a week you have, and I'll tailor it.",
                    "roadmap": new, "suggestions": ["I already know Python and Git", "I have 10 hours a week", "Save this roadmap"]}
        nids = find_nodes(goal)
        if len(nids) >= 1:
            new = _custom_roadmap(goal, nids)
            return {"reply": f"I don't have a ready-made roadmap called that, so I built one from what you described: "
                             + ", ".join(NODES[n]["title"] for n in nids) + f". About **{new['hours']} hours**. Add or remove steps by telling me (“add Docker”).",
                    "roadmap": new, "suggestions": ["I have 10 hours a week", "Add Docker", "Save this roadmap"]}
        return {"reply": f"I don't have a roadmap for “{goal}” yet. The closest ones I have are below — or tell me the skills it needs "
                         "(“I want to learn SQL, Power BI and Excel”) and I'll build a custom one.",
                "roadmap": rm, "suggestions": [f"I want to become a {r['title']}" for r in ROADMAPS[:6]]}

    if not rm:
        nids = find_nodes(msg)
        if nids:
            return {"reply": _doc_reply(nids[0]), "roadmap": None, "focus": nids[0], "suggestions": STARTERS[:2]}
        return {"reply": "Tell me the role you're aiming for first — e.g. **“I want to become a Data Analyst”**.", "roadmap": None, "suggestions": STARTERS}

    rm = {**rm, "sections": [{**s, "nodes": [dict(n) for n in s["nodes"]]} for s in rm["sections"]]}
    ids = _all_ids(rm)

    # skills I already have
    k = KNOW_RX.search(msg)
    h, mo = HOURS_RX.search(msg), MONTHS_RX.search(msg)
    lead = ""
    if k:
        said = HOURS_RX.sub("", MONTHS_RX.sub("", k.group(1)))
        nids = [n for n in find_nodes(said) if n in ids]
        missing = [NODES[n]["title"] for n in find_nodes(said) if n not in ids]
        if not nids and not (h or mo):
            return {"reply": "I couldn't match that to a step on your roadmap — name the skill the way it appears (e.g. “Python”, “SQL”)."
                             + (f" ({', '.join(missing)} isn't on this roadmap — useful extra, though.)" if missing else ""), "roadmap": rm}
        for s in rm["sections"]:
            for n in s["nodes"]:
                if n["id"] in nids:
                    n["known"] = True
        _recount(rm)
        if nids:
            lead = ("Nice — I've marked **" + ", ".join(NODES[n]["title"] for n in nids) + f"** as known, so you can skip {'it' if len(nids) == 1 else 'them'}. "
                    f"Your roadmap is now about **{rm['hours']} hours**. Skim their documentation once to fill gaps.")
            if missing:
                lead += f" ({', '.join(missing)} isn't on this roadmap — a nice extra, though.)"
        if not (h or mo):
            return {"reply": lead, "roadmap": rm, "suggestions": ["I have 10 hours a week", "Save this roadmap"]}
        lead += "\n\n"

    # how much time I have
    if h or mo:
        if h:
            per_week = float(h.group(1)) * (7 if h.group(2).lower().startswith(("day", "daily")) else 1)
        else:
            weeks = int(mo.group(1)) * (4.3 if mo.group(2).lower().startswith("month") else 1)
            per_week = max(3, math.ceil(rm["hours"] / max(1, weeks)))
        per_week = max(1, min(80, per_week))
        plan, total = _weeks_plan(rm, per_week)
        rm["plan"] = {"hours_per_week": per_week, "weeks": total, "steps": plan}
        lines = "\n".join(f"- **{p['weeks']}:** {p['title']}" for p in plan)
        return {"reply": lead + f"At **{per_week:g} hours a week**, this takes about **{total} weeks** (~{max(1, round(total / 4.3))} months):\n\n{lines}\n\n"
                         "Optional steps aren't in the plan — add them after your first job offer. Consistency beats intensity: same time, every day.",
                "roadmap": rm, "suggestions": ["Save this roadmap", "What is the first step?"]}

    # add / remove
    a, r = ADD_RX.match(msg), REMOVE_RX.match(msg)
    if a:
        nids = [n for n in find_nodes(a.group(1)) if n not in ids]
        if not nids:
            return {"reply": "That's already on your roadmap, or I don't have documentation for it yet.", "roadmap": rm}
        target_sec = next((s for s in rm["sections"] if s["title"] != HIRED[0]), rm["sections"][0])
        target_sec["nodes"] += [_ref(n) for n in nids]
        _recount(rm)
        return {"reply": "Added **" + ", ".join(NODES[n]["title"] for n in nids) + f"**. Now about **{rm['hours']} hours**.", "roadmap": rm}
    if r:
        nids = [n for n in find_nodes(r.group(1)) if n in ids]
        if not nids:
            return {"reply": "I couldn't find that step on your roadmap.", "roadmap": rm}
        for s in rm["sections"]:
            s["nodes"] = [n for n in s["nodes"] if n["id"] not in nids]
        rm["sections"] = [s for s in rm["sections"] if s["nodes"]]
        _recount(rm)
        return {"reply": "Removed **" + ", ".join(NODES[n]["title"] for n in nids) + f"**. Now about **{rm['hours']} hours**.", "roadmap": rm}

    if re.search(r"first step|where (?:do i|to) start|start", low):
        first = next((n for s in rm["sections"] for n in s["nodes"] if not n.get("known") and not n.get("optional")), None)
        if first:
            return {"reply": "Start with this one:\n\n" + _doc_reply(first["id"]), "roadmap": rm, "focus": first["id"]}

    nids = find_nodes(msg)
    if nids:
        return {"reply": _doc_reply(nids[0]), "roadmap": rm, "focus": nids[0]}
    return {"reply": "I can tailor this roadmap: tell me what you already know (“I know Python”), your time (“8 hours a week”), "
                     "ask about a step (“what is Docker?”), or add/remove steps.", "roadmap": rm,
            "suggestions": ["I already know Excel", "I have 2 hours a day", "What is the first step?"]}


def roadmap_for_slug(slug):
    r = BY_SLUG.get(slug)
    return _payload(r, r["title"]) if r else None
