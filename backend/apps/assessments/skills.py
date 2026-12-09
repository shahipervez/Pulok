"""Skill assessments — build an attempt, grade it, and place it against everyone else.

* 12 questions: 4 easy · 5 core · 3 hard (topped up from the nearest level when a bank is short), options shuffled
  per attempt, 15 minutes on the server's clock (a reload never buys time).
* Score = difficulty-weighted: easy 1 point, core 2, hard 3 → 0–100.
* Percentile = share of other people's BEST score on the track that is lower (ties count half). Until a track has
  enough takers (LIVE_MIN), the percentile is an ESTIMATE against a typical fresher curve and is labelled as such.
"""
import math
import random
from datetime import timedelta

from django.db.models import Max
from django.utils import timezone

from .skill_bank import TRACKS

PICK = {1: 4, 2: 5, 3: 3}
MINUTES = 15
GRACE_S = 20
COOLDOWN_H = 24
LIVE_MIN = 30
REF_MEAN, REF_SD = 55, 18  # typical fresher curve used only while a track has fewer than LIVE_MIN takers
CERT_AT = 60
QMAP = {q["id"]: q for t in TRACKS.values() for q in t["questions"]}


def level(score):
    return "Expert" if score >= 85 else "Advanced" if score >= 70 else "Intermediate" if score >= 50 else "Beginner"


def pick_questions(track_key, rnd):
    qs = TRACKS[track_key]["questions"]
    by = {d: [q for q in qs if q["d"] == d] for d in (1, 2, 3)}
    for v in by.values():
        rnd.shuffle(v)
    chosen = []
    short = 0
    for d in (3, 2, 1):  # hardest first so a short hard pool is topped up from core, then easy
        want = PICK[d] + short
        got = by[d][:want]
        by[d] = by[d][want:]
        chosen += got
        short = want - len(got)
    if short:
        chosen += [q for d in (2, 1, 3) for q in by[d]][:short]
    chosen.sort(key=lambda q: q["d"])  # easy → hard feels fair
    return chosen


def start(user, track_key):
    """→ (attempt, error). Resumes an open attempt; enforces the retake cooldown."""
    from .models import SkillAttempt
    if track_key not in TRACKS:
        return None, "No such assessment."
    now = timezone.now()
    open_ = SkillAttempt.objects.filter(user=user, track=track_key, submitted_at__isnull=True, expires_at__gt=now).first()
    if open_:
        return open_, None
    last = SkillAttempt.objects.filter(user=user, track=track_key, submitted_at__isnull=False).order_by("-submitted_at").first()
    if last and now - last.submitted_at < timedelta(hours=COOLDOWN_H):
        wait = timedelta(hours=COOLDOWN_H) - (now - last.submitted_at)
        hrs = max(1, math.ceil(wait.total_seconds() / 3600))
        return None, f"You can retake this assessment in about {hrs} hour{'s' if hrs > 1 else ''} — use the time to revise the topics you missed."
    rnd = random.Random()
    qs = pick_questions(track_key, rnd)
    orders = {}
    for q in qs:
        o = list(range(4))
        rnd.shuffle(o)
        orders[q["id"]] = o
    a = SkillAttempt.objects.create(user=user, track=track_key, question_ids=[q["id"] for q in qs], option_orders=orders,
                                    total=len(qs), expires_at=now + timedelta(minutes=MINUTES))
    return a, None


def public_questions(a):
    out = []
    for qid in a.question_ids:
        q = QMAP[qid]
        out.append({"id": qid, "topic": q["topic"], "difficulty": q["d"], "text": q["text"],
                    "options": [q["options"][i] for i in a.option_orders[qid]]})
    return out


def grade(a, answers):
    """answers: {question id: shown option index}. Late answers past the deadline + grace are not counted."""
    now = timezone.now()
    late = now > a.expires_at + timedelta(seconds=GRACE_S)
    clean = {}
    for qid in a.question_ids:
        v = (answers or {}).get(qid)
        try:
            v = int(v)
        except (TypeError, ValueError):
            v = None
        clean[qid] = v if v is not None and 0 <= v < 4 and not late else None
    earned = possible = correct = 0
    topics = {}
    for qid in a.question_ids:
        q = QMAP[qid]
        right_shown = a.option_orders[qid].index(0)  # the bank stores the correct option first
        ok = clean[qid] == right_shown
        possible += q["d"]
        earned += q["d"] if ok else 0
        correct += ok
        t = topics.setdefault(q["topic"], [0, 0])
        t[0] += ok
        t[1] += 1
    a.answers = clean
    a.correct = correct
    a.score = round(100 * earned / possible) if possible else 0
    a.topics = sorted(({"topic": k, "correct": v[0], "total": v[1], "pct": round(100 * v[0] / v[1])} for k, v in topics.items()),
                      key=lambda x: x["pct"])
    a.submitted_at = now
    return late


def _phi(z):
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


def percentile(a):
    """→ {value, basis: live|estimated, takers}. Compares with every OTHER person's best score on this track."""
    from .models import SkillAttempt
    bests = list(SkillAttempt.objects.filter(track=a.track, submitted_at__isnull=False).exclude(user=a.user_id)
                 .values("user").annotate(best=Max("score")).values_list("best", flat=True))
    takers = len(bests) + 1
    if len(bests) >= LIVE_MIN:
        below = sum(1 for b in bests if b < a.score)
        same = sum(1 for b in bests if b == a.score)
        value = round(100 * (below + 0.5 * same) / len(bests))
        basis = "live"
    else:
        value = round(100 * _phi((a.score - REF_MEAN) / REF_SD))
        basis = "estimated"
    return {"value": max(1, min(99, value)), "basis": basis, "takers": takers}


def review(a):
    out = []
    for qid in a.question_ids:
        q = QMAP[qid]
        order = a.option_orders[qid]
        out.append({"id": qid, "topic": q["topic"], "difficulty": q["d"], "text": q["text"],
                    "options": [q["options"][i] for i in order], "answer": order.index(0),
                    "chosen": (a.answers or {}).get(qid), "why": q["why"]})
    return out


def summary(a, pct=None):
    t = TRACKS[a.track]
    pct = pct or percentile(a)
    return {"code": a.code, "track": a.track, "track_name": t["name"], "emoji": t["emoji"], "hue": t["hue"], "roadmap": t["roadmap"],
            "score": a.score, "level": level(a.score), "correct": a.correct, "total": a.total, "percentile": pct,
            "topics": a.topics, "date": a.submitted_at, "certificate": a.certificate.code if a.certificate_id else None,
            "name": display_name(a.user)}


def display_name(user):
    """The name shown on a public result — never the email; a neutral label when the profile has no name."""
    return (getattr(user, "full_name", "") or "").strip()[:60] or "A Sonarhorin candidate"
