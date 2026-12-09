"""Live voice interview — a real-feeling interview for one job, without a language model.

Flow: intro → 4–5 role questions (easy → deep) → one question about the job post's own skills → one behavioural →
closing. The interviewer reacts to each answer in one short line, and when an answer misses the key ideas it asks
ONE follow-up on the most important missed idea (at most two follow-ups per interview), like a human would.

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
MAX_FOLLOWUPS = 2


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


# ------------------------------------------------------------------ the interviewer's voice
def _join(xs):
    xs = list(xs)
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " and " + xs[-1]


def reaction(ev, rnd):
    """One short spoken line after an answer — warm but honest, never a full verdict mid-interview."""
    if ev["empty"]:
        return rnd.choice(["I didn't catch an answer there — that's okay, let's keep going.",
                           "No problem, let's move on."])
    s = ev["score"]
    if s >= 75:
        good = ev["covered"][:2]
        return rnd.choice([f"Good — you covered {_join(good)} clearly.", "Nice, that's a clear answer.",
                           f"Great, I liked how you explained {good[0]}." if good else "Great answer."])
    if s >= 50:
        return rnd.choice(["Okay, I got the main idea.", "Alright, thanks — that makes sense.", "Fair enough."])
    return rnd.choice(["Alright, thank you.", "Okay, let's move on.", "Thanks, noted."])


def follow_up(q, ev):
    """A follow-up on the most important missed concept, or None."""
    if ev["empty"] or ev["content"] >= 70 or not ev["missed"] or q.get("kind") in ("closing",):
        return None
    m = ev["missed"][0]
    said = m.replace(" / ", " or ").replace(" + ", " and ").replace(" = ", ", meaning ")
    return {"q": f"Let me push a little on that — can you tell me about {said}? How does it come in here?",
            "c": {m: q["c"][m]}, "m": q["m"], "d": q.get("d", 2), "kind": "followup", "parent": q["id"]}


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
    "depth": "Back every answer with one real example from a project, internship or course — and a number if you have one.",
    "communication": "Answer in three parts: the point, one example, the result. Pause instead of saying 'um' or 'like'.",
    "confidence": "Say what you know plainly. If you don't know, say so once and explain how you would find out — no 'maybe I think'.",
}
DIM_NAMES = {"content": "Content", "depth": "Depth & examples", "communication": "Communication", "confidence": "Confidence"}


def build_report(turns, track_name, job_title):
    turns = copy.deepcopy(turns)  # follow-ups adjust their parent's score in the report only
    answered = [t for t in turns if t.get("eval")]
    if not answered:
        return {"overall": 0, "signal": "Not yet", "dims": [], "questions": [], "strengths": [], "improve": [],
                "spoken": "We ended before any answers, so there is no score yet. Try again when you're ready."}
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
    best = max(dims, key=lambda x: x["score"])
    worst = min(dims, key=lambda x: x["score"])
    improve = [{"area": x["name"], "tip": DIM_TIPS[x["key"]]} for x in sorted(dims, key=lambda x: x["score"]) if x["score"] < 70][:3]
    weak_q = sorted((t for t in main if t["kind"] in ("role", "job")), key=lambda t: t["eval"]["score"])[:2]
    for t in weak_q:
        if t["eval"]["missed"] and t["eval"]["score"] < 70:
            improve.append({"area": "Revise", "tip": f"“{t['q']}” — you missed {_join(t['eval']['missed'][:3])}.", "model": t["m"]})
    strengths = [x["name"] for x in dims if x["score"] >= 75]
    strong_q = [t["q"] for t in main if t["eval"]["score"] >= 80][:3]
    signal = hire_signal(overall)
    level = ("an excellent interview" if overall >= 85 else "a strong interview" if overall >= 75 else "a solid base"
             if overall >= 60 else "a start, with clear things to work on" if overall >= 40 else "early days — practise and come back")
    spoken = (f"That's the end of the interview. Thank you. Your interview score is {overall} out of 100 — {level}. "
              f"Your strongest area was {best['name'].lower()}, at {best['score']}. ")
    if worst["score"] < 70 and worst["key"] != best["key"]:
        spoken += f"The area to work on is {worst['name'].lower()}: {DIM_TIPS[worst['key']]} "
    if fillers >= 5:
        spoken += f"I also counted {fillers} filler words like 'um' and 'like' — try pausing instead. "
    spoken += f"For a {job_title or track_name} role, my signal would be: {signal.lower()}. Your full report is on the screen."
    return {"overall": overall, "signal": signal, "dims": dims, "pace": pace, "fillers": fillers, "strengths": strengths,
            "strong_answers": strong_q, "improve": improve, "spoken": spoken,
            "questions": [{"q": t["q"], "kind": t["kind"], "answer": t.get("answer", ""), "score": t["eval"]["score"],
                           "covered": t["eval"]["covered"], "missed": t["eval"]["missed"], "model": t["m"]} for t in answered]}
