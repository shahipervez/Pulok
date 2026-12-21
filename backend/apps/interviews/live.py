"""Live voice interview — a real-feeling interview for one job, without a language model.

Flow: intro → 4–5 role questions (easy → deep) → one question about the job post's own skills → one behavioural →
closing. The interviewer reacts to each answer in one short line, and when an answer misses the key ideas it asks
ONE follow-up on the most important missed idea (at most three follow-ups per interview), like a human would.
It is a conversation: "can you repeat that?", "I don't understand", "give me a hint", "one moment" and "I don't know"
are understood and answered (see `intent`), without using up the question.

Each answer is scored on four things (shown in the report and spoken at the end):
  content        — which of the question's key concepts the answer covered
  depth          — a concrete example, numbers, enough detail
  communication  — filler words, rambling or too-short answers, speaking pace
  confidence     — hedging ("I'm not sure", "maybe I think")
"""
import copy
import random
import re

from . import live_bank as bank

FILLERS = re.compile(r"\b(um+|uh+|er+|hmm+|like|you know|basically|actually|literally|kind of|sort of)\b", re.I)
HEDGES = re.compile(r"\b(i('m| am) not sure|i don'?t know|maybe|i guess|i think maybe|probably not|no idea|i forgot)\b", re.I)
EXAMPLE = re.compile(r"\b(for example|for instance|in my (project|internship|thesis|job|club)|i (built|made|led|used|did|created|trained|designed|wrote|organized|analy[sz]ed)|we (built|used|made)|e\.g\.)\b", re.I)
NUMBER = re.compile(r"\d|\b(one|two|three|four|five|ten|hundred|thousand|percent|lakh|crore)\b", re.I)
MAX_FOLLOWUPS = 3


# ------------------------------------------------------------------ picking the questions
def pick_track(title, text="", major=""):
    hay = f"{title} {text[:600]}".lower()
    title_l = (title or "").lower()
    for key, t in bank.TRACKS.items():  # the title decides first, then the rest of the post
        if key != "general" and re.search(t["match"], title_l):
            return key
    for key, t in bank.TRACKS.items():
        if key != "general" and re.search(t["match"], hay):
            return key
    return {"CSE": "software", "EEE": "electrical", "BBA": "general"}.get(major, "general")


# job titles and skill names can't be recorded beforehand: the recording points at the screen, where they are written
SKILL_Q_SPOKEN = ("This role asks for the skill you can see on your screen. Tell me about a time you used it. "
                  "What did you do, and what was the result?")


def _job_skill_questions(job_text, track_key, rnd, n=1):
    """Questions about the skills THIS job post asks for that the role bank didn't already cover."""
    try:
        from apps.career.services import job_keywords, pretty
    except Exception:  # pragma: no cover
        return []
    covered = " ".join(" ".join(sum(q["c"].values(), [])) for q in bank.TRACKS[track_key]["questions"]).lower()
    terms = [t for t in job_keywords(job_text or "", 16) if len(t) > 2 and t.lower() not in covered][:6]
    rnd.shuffle(terms)
    out = []
    for t in terms[:n]:
        p = pretty(t)
        out.append({"q": f"This role asks for {p}. Tell me about a time you used {p} — what did you do, and what was the result?",
                    "spoken": SKILL_Q_SPOKEN,
                    "c": {f"{p} itself": [t.lower()], "a real example": ["project", "internship", "course", "built", "used it", "when i"],
                          "how you used it": ["i used", "i built", "i wrote", "i set", "i made", "i analy", "i designed", "with"],
                          "the result": ["result", "improved", "saved", "finished", "%", "users", "grade", "faster"]},
                    "m": f"Name one real situation where you used {p}, what you did with it step by step, and a result — a number if you have one. "
                         f"If you haven't used it yet, say so honestly and describe how you're learning it.",
                    "d": 2, "kind": "job"})
    return out


def build_plan(title, job_text="", major="", seed=None):
    rnd = random.Random(seed)
    key = pick_track(title, job_text, major)
    t = bank.TRACKS[key]
    qs = list(t["questions"])
    rnd.shuffle(qs)
    role_qs = sorted(qs[:5 if len(qs) >= 5 else len(qs)], key=lambda q: q["d"])
    if len(role_qs) < 4:  # thin tracks borrow general graduate questions
        role_qs += [q for q in bank.TRACKS["general"]["questions"] if q not in role_qs][:4 - len(role_qs)]
    plan = [{**bank.INTRO, "kind": "intro"}]
    plan += [{**q, "kind": "role"} for q in role_qs]
    plan += _job_skill_questions(job_text, key, rnd)
    plan.append({**rnd.choice(bank.BEHAVIOURAL), "kind": "behavioural"})
    plan.append({**bank.CLOSING, "kind": "closing"})
    for i, q in enumerate(plan):
        q["id"] = f"q{i}"
    return key, t["name"], plan


# ------------------------------------------------------------------ scoring one answer
def _hit(low, kw):
    kw = kw.lower()
    if not re.match(r"^[a-z0-9]", kw):
        return kw in low
    if len(kw) <= 3:
        return re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", low) is not None
    return kw in low


def score_answer(q, text, seconds=0):
    text = (text or "").strip()
    low = " " + re.sub(r"\s+", " ", text.lower()) + " "
    words = len(text.split())
    if words < 3:
        return {"score": 0, "content": 0, "depth": 0, "communication": 0, "confidence": 0, "covered": [],
                "missed": list(q["c"].keys()), "words": words, "wpm": None, "fillers": 0, "empty": True}
    covered = [label for label, kws in q["c"].items() if any(_hit(low, k) for k in kws)]
    missed = [label for label in q["c"] if label not in covered]
    need = max(2, round(len(q["c"]) * 0.75))
    content = min(100, round(100 * len(covered) / need))

    depth = 35
    if EXAMPLE.search(text):
        depth += 30
    if NUMBER.search(text):
        depth += 15
    depth += 20 if words >= 60 else 12 if words >= 35 else 5 if words >= 18 else -10
    depth = max(0, min(100, depth))

    fillers = len(FILLERS.findall(text))
    comm = 100 - min(40, round(fillers / max(1, words) * 400))
    if words < 15:
        comm -= 25
    elif words > 260:
        comm -= 15  # rambling
    wpm = round(words / (seconds / 60)) if seconds and seconds > 4 else None
    if wpm and (wpm < 80 or wpm > 200):
        comm -= 10
    comm = max(0, min(100, comm))

    conf = max(0, 100 - 25 * len(HEDGES.findall(text)))
    overall = round(0.5 * content + 0.2 * depth + 0.2 * comm + 0.1 * conf)
    return {"score": overall, "content": content, "depth": depth, "communication": comm, "confidence": conf,
            "covered": covered, "missed": missed, "words": words, "wpm": wpm, "fillers": fillers, "empty": False}


# ------------------------------------------------------------------ what the candidate wants (not every reply is an answer)
INTENTS = [  # (name, longest reply it can be, pattern)
    ("repeat", 16, re.compile(r"\b(repeat|pardon|come again|one more time|say (that|it|this) again|didn'?t (hear|catch|get) (you|that|it|the)|"
                              r"what was the question|abar bol(o|en|un)|again please)\b", re.I)),
    ("hint", 14, re.compile(r"\b(hint|help me (out|with)|any clue)\b", re.I)),
    ("clarify", 16, re.compile(r"\b(what do you mean|(don'?t|do not|didn'?t) (understand|follow)|not clear|clarify|rephrase|"
                               r"explain (the|this|that|your) question|bujhi ?ni|bujhlam na)\b", re.I)),
    ("wait", 14, re.compile(r"\b(give me (a|one|some) (second|sec|minute|moment|time)|(just )?(a|one) (second|sec|minute|moment)( please)?$|"
                            r"let me think|hold on|wait (a|one)|ektu (time|somoy|wait))\b", re.I)),
    ("skip", 9, re.compile(r"\b(skip|next question|pass on this|move on)\b", re.I)),
    ("dontknow", 12, re.compile(r"\b(i (really )?(don'?t|do not) know|no idea|never (heard|learned|learnt|studied)|can'?t answer|jani na)\b", re.I)),
    ("hello", 9, re.compile(r"^\W*(hi|hello|hey|salam|assalamu ?alaikum)\b|how are you|can you hear me|are you there", re.I)),
]


def intent(text):
    """What a short reply is asking for, or None when it is an answer."""
    text = (text or "").strip()
    n = len(text.split())
    for name, longest, rx in INTENTS:
        if 0 < n <= longest and rx.search(text):
            return name
    return None


# ------------------------------------------------------------------ the interviewer's voice
def said(label):
    """A concept label from the question bank, as words someone would say."""
    for a, b in ((" / ", " and "), ("/", " and "), (" + ", " and "), (" = ", ", meaning "), (" − ", " minus "), (" → ", " to ")):
        label = label.replace(a, b)
    return label


PROBES = {  # what a person would ask, for the points a plain "tell me about …" doesn't fit
    "skills": "Which skills did you use the most there?", "concrete skills": "Which skills would you bring to this job?",
    "education": "What did you study, and what did you like about it?", "why this role": "And why this role in particular?",
    "experience / project": "Tell me about one project you're proud of.", "your action": "What did you do yourself?",
    "the action": "What did you actually do?", "action": "What did you do next?", "situation": "What was the situation at the start?",
    "your own part": "Which part of that was your own work?", "your motivation": "What motivates you to do this work?",
    "your value": "What would you add to our team?", "contribution": "What would you contribute here?", "lesson": "What did you learn from it?",
    "solution": "How did you solve it in the end?", "solve": "How did you solve it?", "the hard part": "What was the hardest part?",
    "how it was resolved": "How was it resolved in the end?", "how you solved it / result": "How did you solve it, and what came out of it?",
    "how you used it": "How did you use it yourself?", "what you did to fix it": "What did you do to fix it?",
    "why it matters": "Why does that matter?", "what it does": "What does it actually do?", "how to prove": "How would you prove it?",
    "how they link": "How do those link together?", "own the mistake": "What was your part in the mistake?", "proof": "What shows that you can do it?",
    "role fit": "Why are you a good fit for this role?", "fit": "Why are you a good fit here?", "a question for them": "What would you like to ask us?",
    "company facts": "What do you know about our company?", "linked to the company": "How does that connect to our company?",
    "growth in this field": "How do you want to grow in this field?", "timeframe / experiment": "How long would you run it, and how would you test it?",
    "understand why missing": "Why do you think the values are missing?", "the problem": "What was the problem you were solving?",
    "the data": "What data did you use?", "the data / method": "What data did you use, and how?", "the model": "Which model did you choose, and why?",
    "the method": "Which method did you use?", "the tech": "Which tools did you build it with?", "the deadline": "How did you handle the deadline?",
    "worst case": "What happens in the worst case?", "use-case example": "When would you use it? Give me an example.", "no labels": "What do you do when there are no labels?",
    "realistic": "How would you keep it realistic?", "user goal achieved": "How do you know the user reached their goal?", "options": "What options did you consider?",
    "merge / conflicts": "What do you do when there's a merge conflict?", "test dead": "How do you make sure the line is dead?",
    "define problem": "How would you define the problem first?", "handle objection": "How would you handle an objection?",
    "keep relationship": "How would you keep the relationship good?", "plan visits / pipeline": "How would you plan your visits and your pipeline?",
    "prioritise / roadmap": "How would you decide what goes first on the roadmap?", "redirect + caching": "How would the redirect work, and what would you cache?",
    "tie to business goal": "How would you connect it to a business goal?", "narrow down": "How would you narrow it down?",
    "more / better data": "Would more data help here? Why?", "runs after render": "When does it run?", "shares host kernel": "What does it share with the host?",
    "not proof": "Does that prove it? Why, or why not?", "main stays stable": "How do you keep the main branch stable?", "lower current": "What happens to the current?",
    "delegate / ask help": "Who would you ask for help?", "conversion / CAC": "How would you look at conversion and cost per customer?",
    "own memory": "How is memory handled there?", "technical / speed": "What about page speed and the technical side?",
}
RESULTS = {"result", "the result", "a concrete result", "the impact", "the metric / result", "metric", "metrics", "the insight"}
EXAMPLES = {"example", "examples", "a real example", "supervised example", "unsupervised example"}
DOING = set("""ask assets break build check close communicate compare create define delegate drop empathise find fix flag handle impute investigate
isolate keep list listen manage map measure merge narrow pause pick plan prioritise rebuild redirect reproduce segment serve show solve start steps test tie track
understand update work""".split()) - {"assets", "steps"}
CLAUSE = re.compile(r"^(.{2,40}?) (?:filters|has|increase|runs|stays|share[s]?|achieved)\b")
CLOSER = "Can you go a little deeper into that part?"


def probe(label):
    """The follow-up question for one point of the answer. It never says the answer itself."""
    if label in PROBES:
        return PROBES[label]
    if label in RESULTS:
        return "What was the result, in numbers if you can?"
    if label in EXAMPLES or label.startswith("examples"):
        return "Can you give me a real example?"
    if " = " in label:
        return f"What does {said(label.split(' = ')[0])} mean, in your own words?"
    if m := CLAUSE.match(label):
        return f"What can you tell me about {said(m.group(1))}?"
    words = re.split(r"[ /+]+", label)
    if words[0].lower() in DOING:
        return CLOSER if len(words) < 2 else f"How would you {said(label)}?"
    if len(words) > 5:
        return CLOSER
    return f"What about {said(label)}?"


def praise(label):
    simple = label not in PROBES and label not in RESULTS and label not in EXAMPLES and probe(label).startswith("What about")
    return f"You explained {said(label)} well." if simple else "You covered that part well."


def _about(q, label):
    if q.get("kind") == "job" and label.endswith(" itself"):
        return f"Can you tell me about {said(label)}?", "Can you tell me about that skill itself?"
    return probe(label)


def ask(q):
    """The question as a spoken line."""
    return (q["q"], q["spoken"]) if q.get("spoken") else q["q"]


GREETING_2 = ["We have about ten minutes, so just talk to me the way you would in a real interview.",
              "If you need me to repeat something, or you want a hint, just ask."]


def greeting(first_name, title, company):
    who = f" at {company}" if company else ""
    return [(f"Hi {first_name}, I'm Mitu. It's really nice to meet you.", "Hi, I'm Mitu. It's really nice to meet you.") if first_name
            else "Hi, I'm Mitu. It's really nice to meet you.",
            (f"I'll be interviewing you today for the {title} role{who}.", "I'll be interviewing you today, for the role you can see on your screen."),
            *GREETING_2]


SIDE = {  # replies that keep the same question open
    "repeat": ["Of course. Here it is again.", "Sure, let me say that again."],
    "clarify": ["Sure, let me put it another way. I'm not looking for a perfect definition.", "Good question. Explain it as if I'm new to the topic."],
    "wait": ["Take your time, I'm listening.", "Of course, no rush. Start whenever you're ready."],
    "hint": ["Sure, here's a small hint.", "Okay, let me help you a little."],
    "hello": ["I can hear you well. Whenever you're ready, go ahead.", "Hello! I'm right here. Take a breath, and go ahead."],
}
DONT_KNOW = ["That's completely fine, and thank you for being honest.", "No problem at all. Saying so is better than guessing."]
SKIP = ["Sure, let's leave that one.", "Okay, no problem. We'll skip it."]
EMPTY = ["I didn't catch an answer there. That's okay, let's keep going.", "No problem, let's move on."]
GREAT = ["That's a really clear answer.", "Nice, I followed all of that.", "Great, you know this well."]
GREAT_EXAMPLE = ["I like that you gave me a real example.", "Good, that example made it easy to picture."]
GREAT_NUMBER = "And it helps that you put a number on it."
GOOD = ["Okay, I got the main idea.", "Alright, that makes sense.", "Mm-hmm, fair enough."]
WEAK = ["Alright, thank you.", "Okay, thanks for trying that one.", "Got it, thank you."]
UNSURE = "You sounded a little unsure there. Trust yourself, you're doing fine."
SHORT = "Can you tell me a bit more about that? Maybe with an example from your own work."
PUSH = ["Let me push a little on that.", "I'd like to go one step deeper.", "Hmm, one more thing on this."]
LEADS = ["Next question.", "Let's move on.", "Okay, here's the next one.", ""]
LAST_LEAD = "We're almost done."


def side_reply(kind, q, rnd):
    """What Mitu says when the candidate asked for something instead of answering."""
    lines = [rnd.choice(SIDE[kind])]
    if kind == "hint":
        labels = list(q["c"])[:2]
        lines += ["Think about these points."] + [_about(q, x) for x in labels]
    elif kind in ("repeat", "clarify"):
        lines.append(ask(q))
    return lines


def reaction(ev, rnd, text="", kind=None):
    """What she says right after an answer: short, about THIS answer, honest, never a full verdict mid-interview. → lines"""
    if kind == "dontknow":
        return [rnd.choice(DONT_KNOW)]
    if kind == "skip":
        return [rnd.choice(SKIP)]
    if ev["empty"]:
        return [rnd.choice(EMPTY)]
    s = ev["score"]
    if s >= 75:
        out = []
        if ev["covered"] and rnd.random() < 0.5 and not ev["covered"][0].endswith(" itself"):
            out.append(praise(rnd.choice(ev['covered'][:3])))
        elif EXAMPLE.search(text):
            out.append(rnd.choice(GREAT_EXAMPLE))
        else:
            out.append(rnd.choice(GREAT))
        if NUMBER.search(text) and len(text.split()) > 40 and rnd.random() < 0.5:
            out.append(GREAT_NUMBER)
        return out
    if s >= 50:
        return [rnd.choice(GOOD)]
    return [UNSURE] if len(HEDGES.findall(text)) >= 2 else [rnd.choice(WEAK)]


def follow_up(q, ev):
    """A follow-up on the most important missed concept (or "tell me more" after a very short answer), or None."""
    if ev["empty"] or q.get("kind") in ("closing",):
        return None
    if ev["words"] < 15 and ev["content"] < 100:
        return {"q": SHORT, "c": q["c"], "m": q["m"], "d": q.get("d", 2), "kind": "followup", "parent": q["id"]}
    if ev["content"] >= 70 or not ev["missed"]:
        return None
    m = ev["missed"][0]
    line = _about(q, m)
    out = {"q": line if isinstance(line, str) else line[0], "c": {m: q["c"][m]}, "m": q["m"], "d": q.get("d", 2),
           "kind": "followup", "parent": q["id"], "push": True}
    if not isinstance(line, str):
        out["spoken"] = line[1]
    return out


def _join(xs):
    xs = list(xs)
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " and " + xs[-1]


# ------------------------------------------------------------------ the final report
def hire_signal(score):
    if score >= 80:
        return "Strong hire"
    if score >= 65:
        return "Lean hire"
    if score >= 50:
        return "Borderline"
    return "Not yet"


DIM_TIPS = {
    "content": "Before answering, name the 3–4 key ideas the question is really about, then cover each one in a sentence.",
    "depth": "Back every answer with one real example from a project, internship or course, and a number if you have one.",
    "communication": "Answer in three parts: the point, one example, the result. Pause instead of saying 'um' or 'like'.",
    "confidence": "Say what you know plainly. If you don't know, say so once and explain how you would find out.",
}
DIM_NAMES = {"content": "Content", "depth": "Depth & examples", "communication": "Communication", "confidence": "Confidence"}


LEVELS = [(85, "That was an excellent interview."), (75, "That was a strong interview."), (60, "That's a solid base to build on."),
          (40, "That's a real start, with clear things to work on."), (0, "It's early days. Practise a little, and come back to me.")]
END = "And that's the end of our interview. Thank you, I enjoyed talking with you."
NO_ANSWERS = "We ended before any answers, so there is no score yet. Try again when you're ready."
FILLER_LINE = "I also heard quite a few filler words, like um and like. Try a short pause instead."
SCREEN = "Your full report is on the screen."


def _score_line(n):
    return f"Your interview score is {n} out of 100."


def _best_line(name):
    return f"Your strongest area was {name.lower()}."


def _work_line(name):
    return f"The area to work on is {name.lower()}."


def _signal_line(sig):
    return f"Based on today, my signal would be: {sig.lower()}."


def all_lines():
    """Every line that is known beforehand: what the voice pack records (tools/voice/make_pack.py)."""
    qs = [bank.INTRO, bank.CLOSING, *bank.BEHAVIOURAL] + [q for t in bank.TRACKS.values() for q in t["questions"]]
    labels = {lb for q in qs for lb in q["c"]} | {"a real example", "how you used it", "the result"}
    out = [x if isinstance(x, str) else x[1] for x in greeting("x", "x", "x")] + [q["q"] for q in qs] + [SKILL_Q_SPOKEN]
    out += [x for v in SIDE.values() for x in v] + DONT_KNOW + SKIP + EMPTY + GREAT + GREAT_EXAMPLE + GOOD + WEAK + PUSH + LEADS
    out += [GREAT_NUMBER, UNSURE, SHORT, LAST_LEAD, "Think about these points.", "Can you tell me about that skill itself?",
            END, NO_ANSWERS, FILLER_LINE, SCREEN]
    for lb in sorted(labels):
        out += [probe(lb), praise(lb)]
    out += [_score_line(n) for n in range(101)] + [t for _, t in LEVELS] + [_signal_line(hire_signal(n)) for n in (90, 70, 55, 10)]
    for k, n in DIM_NAMES.items():
        out += [_best_line(n), _work_line(n), DIM_TIPS[k]]
    return [x for x in dict.fromkeys(out) if x]


def spoken_report(rep):
    """The report as the lines she says at the end."""
    if not rep.get("dims"):
        return [NO_ANSWERS]
    best = max(rep["dims"], key=lambda x: x["score"])
    worst = min(rep["dims"], key=lambda x: x["score"])
    n = rep["overall"]
    out = [END, _score_line(n), next(t for lo, t in LEVELS if n >= lo), _best_line(best["name"])]
    if worst["score"] < 70 and worst["key"] != best["key"]:
        out += [_work_line(worst["name"]), DIM_TIPS[worst["key"]]]
    if rep.get("fillers", 0) >= 5:
        out.append(FILLER_LINE)
    return out + [_signal_line(rep["signal"]), SCREEN]


def build_report(turns, track_name, job_title):
    turns = copy.deepcopy(turns)  # follow-ups adjust their parent's score in the report only
    answered = [t for t in turns if t.get("eval")]
    if not answered:
        return {"overall": 0, "signal": "Not yet", "dims": [], "questions": [], "strengths": [], "improve": [],
                "spoken": NO_ANSWERS}
    # a follow-up's answer improves its parent question's content instead of counting twice
    main = [t for t in answered if t["kind"] != "followup"]
    for f in (t for t in answered if t["kind"] == "followup"):
        p = next((t for t in main if t["id"] == f.get("parent")), None)
        if p and f["eval"]["covered"]:
            e = p["eval"]
            e["covered"] = e["covered"] + [c for c in f["eval"]["covered"] if c not in e["covered"]]
            e["missed"] = [c for c in e["missed"] if c not in e["covered"]]
            e["content"] = min(100, e["content"] + 20)
            e["score"] = round(0.5 * e["content"] + 0.2 * e["depth"] + 0.2 * e["communication"] + 0.1 * e["confidence"])
    weights = {"intro": 0.8, "role": 1.3, "job": 1.2, "behavioural": 1.0, "closing": 0.7}
    tot = sum(weights.get(t["kind"], 1) for t in main) or 1
    overall = round(sum(t["eval"]["score"] * weights.get(t["kind"], 1) for t in main) / tot)
    dims = []
    for d in ("content", "depth", "communication", "confidence"):
        v = round(sum(t["eval"][d] for t in main) / len(main))
        dims.append({"key": d, "name": DIM_NAMES[d], "score": v})
    wpms = [t["eval"]["wpm"] for t in answered if t["eval"].get("wpm")]
    pace = round(sum(wpms) / len(wpms)) if wpms else None
    fillers = sum(t["eval"]["fillers"] for t in answered)
    improve = [{"area": x["name"], "tip": DIM_TIPS[x["key"]]} for x in sorted(dims, key=lambda x: x["score"]) if x["score"] < 70][:3]
    weak_q = sorted((t for t in main if t["kind"] in ("role", "job")), key=lambda t: t["eval"]["score"])[:2]
    for t in weak_q:
        if t["eval"]["missed"] and t["eval"]["score"] < 70:
            improve.append({"area": "Revise", "tip": f"“{t['q']}” — you missed {_join(t['eval']['missed'][:3])}.", "model": t["m"]})
    strengths = [x["name"] for x in dims if x["score"] >= 75]
    strong_q = [t["q"] for t in main if t["eval"]["score"] >= 80][:3]
    signal = hire_signal(overall)
    rep = {"overall": overall, "signal": signal, "dims": dims, "pace": pace, "fillers": fillers, "strengths": strengths,
            "strong_answers": strong_q, "improve": improve,
            "questions": [{"q": t["q"], "kind": t["kind"], "answer": t.get("answer", ""), "score": t["eval"]["score"],
                           "covered": t["eval"]["covered"], "missed": t["eval"]["missed"], "model": t["m"]} for t in answered]}
    rep["spoken"] = " ".join(spoken_report(rep))
    return rep
