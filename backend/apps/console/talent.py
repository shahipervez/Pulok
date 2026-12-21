"""Candidate rating shown to employers.

One number (0–100, drawn as stars) made only from what the person actually did on Sonarhorin:
CV score, skill assessments they left public, quick tests and proctored efficiency tests.
A person with more kinds of proof ranks above someone with the same average from a single result.
E-mail, phone, CV files, private results and mock-interview practice are never part of it.
"""
from collections import defaultdict

from django.db.models import Count, Max

from apps.accounts.models import User

WEIGHTS = {"cv": 35, "skills": 30, "efficiency": 25, "quick": 10}
LABELS = {"cv": "CV", "skills": "Skill tests", "efficiency": "Proctored test", "quick": "Quick test"}


def combine(parts):
    """{"cv": 80, …} → overall 0–100, or None without any result. One kind of proof counts 70 %, all four 100 %."""
    if not parts:
        return None
    weight = sum(WEIGHTS[k] for k in parts)
    avg = sum(WEIGHTS[k] * v for k, v in parts.items()) / weight
    return round(avg * (0.7 + 0.3 * (len(parts) - 1) / (len(WEIGHTS) - 1)))


def ratings(user_ids=None):
    """{user_id: {"score", "stars", "parts", "certificates"}} — a handful of grouped queries, however many people."""
    from apps.assessments.models import EfficiencySession, QuickTestAttempt, SkillAttempt
    from apps.certifications.models import Certificate
    from apps.cv.models import CVAnalysis

    def scoped(qs):
        return qs.order_by() if user_ids is None else qs.order_by().filter(user_id__in=user_ids)

    parts = defaultdict(dict)

    def best(key, qs, field):
        for uid, v in scoped(qs).values_list("user_id").annotate(v=Max(field)):
            if v is not None:
                parts[uid][key] = min(100, int(v))

    best("cv", CVAnalysis.objects.all(), "score")
    best("quick", QuickTestAttempt.objects.filter(submitted_at__isnull=False), "percent")
    # a test stopped for cheating never helps
    best("efficiency", EfficiencySession.objects.filter(status="completed"), "percent")
    per_track = defaultdict(list)
    for uid, _track, v in (scoped(SkillAttempt.objects.filter(submitted_at__isnull=False, public=True, score__isnull=False))
                           .values_list("user_id", "track").annotate(v=Max("score"))):
        per_track[uid].append(v)
    for uid, vals in per_track.items():
        parts[uid]["skills"] = min(100, round(sum(vals) / len(vals)))
    certs = dict(scoped(Certificate.objects.filter(revoked=False)).values_list("user_id").annotate(n=Count("id")))

    out = {}
    for uid in set(parts) | set(certs):
        score = combine(parts.get(uid))
        out[uid] = {"score": score, "stars": round(score / 20, 1) if score is not None else None,
                    "parts": [{"key": k, "label": LABELS[k], "score": parts[uid][k]} for k in WEIGHTS if k in parts.get(uid, {})],
                    "certificates": certs.get(uid, 0)}
    return out


NO_RATING = {"score": None, "stars": None, "parts": [], "certificates": 0}


def candidates():
    """Active job seekers: never employers, admins or blocked accounts."""
    return User.objects.filter(is_active=True, is_employer=False, is_staff=False, is_superuser=False)


def card(u, rating, portfolio="", state="none"):
    """What an employer sees. No e-mail or phone: they reach the person with an invitation."""
    return {"id": u.id, "name": u.full_name, "major": u.major, "university": u.university, "graduation_year": u.graduation_year,
            "headline": u.headline, "track": u.track, "skills": [s.strip() for s in u.skills.split(",") if s.strip()][:12],
            "portfolio": portfolio, "rating": rating or NO_RATING, "state": state}
