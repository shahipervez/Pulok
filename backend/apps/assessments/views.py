import base64
import uuid
from datetime import timedelta

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.certifications.services import issue_certificate

from . import services
from .models import EfficiencySession, EfficiencyTest, IntegrityEvent, Question, QuickTestAttempt, WebcamSnapshot

GRACE = timedelta(seconds=30)


# =================================================================== QUICK TEST

class QuickTestStartView(APIView):
    """POST {major?} → 10 random questions for the major, 10-minute timer."""

    def post(self, request):
        major = request.data.get("major") or request.user.major
        n = settings.QUICK_TEST_QUESTIONS
        ids, orders = services.pick_questions(major, n)
        if not ids:
            return Response({"detail": "Question bank is empty. Run `python manage.py seed`."}, status=503)
        att = QuickTestAttempt.objects.create(
            user=request.user, major=major, question_ids=ids, option_orders=orders, total=len(ids),
            expires_at=timezone.now() + timedelta(minutes=settings.QUICK_TEST_MINUTES),
        )
        qs = {q.id: q for q in Question.objects.filter(id__in=ids)}
        return Response({
            "attempt_id": att.id, "major": major, "expires_at": att.expires_at,
            "seconds": settings.QUICK_TEST_MINUTES * 60, "pass_percent": settings.QUICK_TEST_PASS_PERCENT,
            "questions": [services.client_question(qs[i], orders[str(i)], k) for k, i in enumerate(ids)],
        }, status=201)


class QuickTestSubmitView(APIView):
    """POST {answers: {question_id: displayed_option_index}} → graded result + explanations."""

    def post(self, request, pk):
        att = get_object_or_404(QuickTestAttempt, pk=pk, user=request.user)
        if att.submitted_at:
            return Response({"detail": "Already submitted.", "result": att.results}, status=409)
        late = timezone.now() > att.expires_at + GRACE
        answers = request.data.get("answers") or {}
        qs = {q.id: q for q in Question.objects.filter(id__in=att.question_ids)}
        review, correct, by_topic = [], 0, {}
        for qid in att.question_ids:
            q = qs.get(qid)
            if not q:
                continue
            order = att.option_orders[str(qid)]
            chosen = None if late else services.original_choice(order, answers.get(str(qid)))
            ok = chosen == q.answer_index
            correct += ok
            t = by_topic.setdefault(q.topic or q.category, [0, 0])
            t[0] += ok
            t[1] += 1
            review.append({"id": qid, "text": q.text, "options": q.options, "chosen": chosen,
                           "answer": q.answer_index, "correct": ok, "explanation": q.explanation, "topic": q.topic})
        percent = round(correct / max(1, att.total) * 100)
        passed = percent >= settings.QUICK_TEST_PASS_PERCENT
        att.correct, att.percent, att.passed, att.submitted_at = correct, percent, passed, timezone.now()
        weak = [k for k, (a, b) in by_topic.items() if a / b < 0.6]
        att.results = {"correct": correct, "total": att.total, "percent": percent, "passed": passed, "late": late,
                       "by_topic": [{"topic": k, "correct": a, "total": b} for k, (a, b) in by_topic.items()],
                       "weak_topics": weak, "review": review}
        if passed:
            att.certificate = issue_certificate(
                request.user, "skill_check", f"{att.major} Fundamentals — Skill Check", percent,
                {"correct": correct, "total": att.total},
            )
            att.results["certificate_code"] = att.certificate.code
        att.save()
        return Response(att.results)


class QuickTestHistoryView(APIView):
    def get(self, request):
        data = [{"id": a.id, "major": a.major, "percent": a.percent, "passed": a.passed,
                 "started_at": a.started_at, "submitted": bool(a.submitted_at)}
                for a in QuickTestAttempt.objects.filter(user=request.user)[:20]]
        return Response(data)


# =================================================================== EFFICIENCY TEST

def _test_card(t: EfficiencyTest, user=None):
    d = {"id": t.id, "title": t.title, "company_name": t.company_name or "Sonarhorin", "description": t.description,
         "major": t.major or "Your major", "question_count": t.question_count,
         "seconds_per_question": t.seconds_per_question, "total_minutes": t.total_minutes,
         "pass_percent": t.pass_percent, "min_integrity": t.min_integrity,
         "require_webcam": t.require_webcam, "require_fullscreen": t.require_fullscreen}
    if user and user.is_authenticated:
        s = EfficiencySession.objects.filter(test=t, user=user).first()
        d["my_session"] = {"id": s.id, "status": s.status} if s else None
    return d


class EfficiencyTestListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        tests = EfficiencyTest.objects.filter(active=True, is_public=True).order_by("-created_at")
        return Response([_test_card(t, request.user) for t in tests])


class EfficiencyDetailView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        t = get_object_or_404(EfficiencyTest, pk=pk, active=True)
        return Response(_test_card(t, request.user))


class EfficiencyByCodeView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, code):
        t = get_object_or_404(EfficiencyTest, invite_code=code.upper(), active=True)
        return Response(_test_card(t, request.user))


def _current_payload(s: EfficiencySession):
    test = s.test
    if s.current_index >= len(s.question_ids):
        return None
    qid = s.question_ids[s.current_index]
    q = Question.objects.get(id=qid)
    now = timezone.now()
    if not s.question_served_at:
        s.question_served_at = now
        s.save(update_fields=["question_served_at"])
    left = test.seconds_per_question - (now - s.question_served_at).total_seconds()
    return {"question": services.client_question(q, s.option_orders[str(qid)], s.current_index),
            "index": s.current_index, "total": len(s.question_ids), "seconds_left": max(0, round(left)),
            "seconds_per_question": test.seconds_per_question}


def _finish(s: EfficiencySession, status_="completed"):
    s.status = status_
    s.finished_at = timezone.now()
    s.correct = sum(1 for a in s.answers if a.get("correct"))
    s.percent = round(s.correct / max(1, len(s.question_ids)) * 100)
    if s.test.require_webcam and not s.snapshots.exists():
        s.flags["no_face"] = s.flags.get("no_face", 0) + 3
    s.integrity_score = services.integrity_from_flags(s.flags)
    s.passed = status_ == "completed" and s.percent >= s.test.pass_percent and s.integrity_score >= s.test.min_integrity
    if s.passed and not s.certificate:
        s.certificate = issue_certificate(
            s.user, "efficiency", f"Verified Efficiency Test — {s.test.title}", s.percent,
            {"integrity_score": s.integrity_score, "company": s.test.company_name or "Sonarhorin",
             "questions": len(s.question_ids)},
        )
    s.save()


def _result(s: EfficiencySession):
    return {"session_id": s.id, "status": s.status, "test": s.test.title, "correct": s.correct,
            "total": len(s.question_ids), "percent": s.percent, "integrity_score": s.integrity_score,
            "flags": s.flags, "passed": s.passed, "pass_percent": s.test.pass_percent,
            "min_integrity": s.test.min_integrity, "certificate_code": s.certificate.code if s.certificate else None,
            "finished_at": s.finished_at}


class EfficiencyStartView(APIView):
    def post(self, request, pk):
        test = get_object_or_404(EfficiencyTest, pk=pk, active=True)
        existing = EfficiencySession.objects.filter(test=test, user=request.user).first()
        if existing:
            if existing.status == "in_progress":
                return Response({"session_id": existing.id, "resumed": True, **_current_payload(existing)})
            return Response({"detail": "You have already taken this test. One genuine attempt per candidate.",
                             "result": _result(existing)}, status=409)
        major = test.major or request.user.major
        ids, orders = services.pick_questions(major, test.question_count, mix=(0.6, 0.25, 0.15))
        if not ids:
            return Response({"detail": "Question bank is empty."}, status=503)
        try:
            with transaction.atomic():
                s = EfficiencySession.objects.create(
                    test=test, user=request.user, major=major, question_ids=ids, option_orders=orders,
                    ip_address=request.META.get("REMOTE_ADDR"), user_agent=request.META.get("HTTP_USER_AGENT", "")[:300],
                )
        except IntegrityError:
            return Response({"detail": "Session already exists."}, status=409)
        return Response({"session_id": s.id, "resumed": False, **_current_payload(s)}, status=201)


class EfficiencyCurrentView(APIView):
    def get(self, request, sid):
        s = get_object_or_404(EfficiencySession, pk=sid, user=request.user)
        if s.status != "in_progress":
            return Response({"finished": True, "result": _result(s)})
        return Response(_current_payload(s))


class EfficiencyAnswerView(APIView):
    """POST {question_id, choice (displayed index or null)}. No going back, server-side timing."""

    def post(self, request, sid):
        with transaction.atomic():
            s = get_object_or_404(EfficiencySession.objects.select_for_update(), pk=sid, user=request.user)
            if s.status != "in_progress":
                return Response({"finished": True, "result": _result(s)})
            qid = s.question_ids[s.current_index]
            if int(request.data.get("question_id", -1)) != qid:
                return Response({"detail": "Out-of-order answer rejected."}, status=400)
            q = Question.objects.get(id=qid)
            now = timezone.now()
            served = s.question_served_at or now
            ms = int((now - served).total_seconds() * 1000)
            timed_out = ms > (s.test.seconds_per_question + 3) * 1000
            chosen = None if timed_out else services.original_choice(s.option_orders[str(qid)], request.data.get("choice"))
            correct = chosen == q.answer_index
            if timed_out:
                s.flags["timeout"] = s.flags.get("timeout", 0) + 1
            elif chosen is not None and ms < 1500 and len(q.text) > 40:
                s.flags["too_fast"] = s.flags.get("too_fast", 0) + 1
            s.answers.append({"question_id": qid, "choice": chosen, "correct": correct, "ms": ms, "timed_out": timed_out})
            s.current_index += 1
            s.question_served_at = None
            if s.current_index >= len(s.question_ids):
                _finish(s)
                return Response({"finished": True, "result": _result(s)})
            s.save()
        return Response({"finished": False, **_current_payload(s)})


class EfficiencyEventView(APIView):
    """POST {kind, detail} — browser reports integrity events (tab switch, paste, ...)."""

    def post(self, request, sid):
        s = get_object_or_404(EfficiencySession, pk=sid, user=request.user)
        kind = request.data.get("kind")
        if kind not in dict(IntegrityEvent.KINDS) or s.status != "in_progress":
            return Response({"ok": False}, status=400)
        IntegrityEvent.objects.create(session=s, kind=kind, detail=str(request.data.get("detail", ""))[:200])
        s.flags[kind] = s.flags.get(kind, 0) + 1
        s.integrity_score = services.integrity_from_flags(s.flags)
        if s.flags.get("tab_hidden", 0) >= services.TERMINATE_AFTER_TAB_SWITCHES:
            _finish(s, "terminated")
            return Response({"terminated": True, "result": _result(s)})
        s.save(update_fields=["flags", "integrity_score"])
        return Response({"ok": True, "integrity_score": s.integrity_score,
                         "warnings_left": services.TERMINATE_AFTER_TAB_SWITCHES - s.flags.get("tab_hidden", 0)})


class EfficiencySnapshotView(APIView):
    """POST {image: dataURL jpeg} — periodic webcam frame for employer review."""

    def post(self, request, sid):
        s = get_object_or_404(EfficiencySession, pk=sid, user=request.user, status="in_progress")
        data = request.data.get("image", "")
        if not data.startswith("data:image/jpeg;base64,") or len(data) > 400_000:
            return Response({"ok": False}, status=400)
        raw = base64.b64decode(data.split(",", 1)[1])
        WebcamSnapshot.objects.create(session=s, image=ContentFile(raw, name=f"{s.id}-{uuid.uuid4().hex[:8]}.jpg"))
        return Response({"ok": True})


class EfficiencyResultView(APIView):
    def get(self, request, sid):
        s = get_object_or_404(EfficiencySession, pk=sid, user=request.user)
        return Response(_result(s))


class EmployerResultsView(APIView):
    """Employer/staff: every candidate's score + integrity for a test they created."""

    def get(self, request, pk):
        test = get_object_or_404(EfficiencyTest, pk=pk)
        if not (request.user.is_staff or test.created_by_id == request.user.id):
            return Response({"detail": "Not allowed."}, status=status.HTTP_403_FORBIDDEN)
        rows = [{"candidate": s.user.full_name, "email": s.user.email, "major": s.major, "status": s.status,
                 "percent": s.percent, "integrity_score": s.integrity_score, "flags": s.flags, "passed": s.passed,
                 "snapshots": s.snapshots.count(), "finished_at": s.finished_at}
                for s in test.sessions.select_related("user")]
        return Response({"test": _test_card(test), "candidates": rows})


# ------------------------------------------------------------------ skill assessments (role tracks)
from django.db import transaction  # noqa: E402
from django.db.models import Count  # noqa: E402
from django.http import HttpResponse  # noqa: E402
from django.shortcuts import get_object_or_404 as _g404  # noqa: E402
from django.utils.html import escape  # noqa: E402

from . import skills  # noqa: E402
from .models import SkillAttempt  # noqa: E402
from .skill_bank import TRACKS  # noqa: E402


class SkillTracksView(APIView):
    """GET → every assessment track with takers, and my best + open attempt when signed in."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        takers = dict(SkillAttempt.objects.filter(submitted_at__isnull=False).values("track")
                      .annotate(n=Count("user", distinct=True)).values_list("track", "n"))
        mine = {}
        if request.user.is_authenticated:
            for a in SkillAttempt.objects.filter(user=request.user, submitted_at__isnull=False).order_by("-score"):
                mine.setdefault(a.track, {"score": a.score, "code": a.code, "level": skills.level(a.score)})
        return Response([{"key": k, "name": t["name"], "emoji": t["emoji"], "hue": t["hue"], "blurb": t["blurb"],
                          "questions": sum(skills.PICK.values()), "minutes": skills.MINUTES, "takers": takers.get(k, 0),
                          "topics": sorted({q["topic"] for q in t["questions"]}), "best": mine.get(k)} for k, t in TRACKS.items()])


class SkillStartView(APIView):
    def post(self, request, key):
        a, err = skills.start(request.user, key)
        if err:
            return Response({"detail": err}, status=400 if key in TRACKS else 404)
        t = TRACKS[key]
        return Response({"id": a.id, "track": key, "track_name": t["name"], "emoji": t["emoji"], "hue": t["hue"],
                         "questions": skills.public_questions(a), "answers": a.answers or {}, "voice": skills.voice_script(a),
                         "seconds_left": max(0, int((a.expires_at - timezone.now()).total_seconds()))})


class SkillSubmitView(APIView):
    """POST {answers: {question id: option index}} → result with percentile and review."""

    def post(self, request, pk):
        from apps.certifications.services import issue_certificate
        with transaction.atomic():
            a = _g404(SkillAttempt.objects.select_for_update(), pk=pk, user=request.user)
            if a.submitted_at:
                return Response(self._out(a, request))
            late = skills.grade(a, request.data.get("answers") if isinstance(request.data.get("answers"), dict) else {})
            if a.score >= skills.CERT_AT:
                a.certificate = issue_certificate(request.user, "assessment", f"{TRACKS[a.track]['name']} — Skill Assessment",
                                                  a.score, {"level": skills.level(a.score), "track": a.track, "result": a.code})
            a.save()
        out = self._out(a, request)
        out["late"] = late
        return Response(out)

    @staticmethod
    def _out(a, request):
        return {**skills.summary(a), "id": a.id, "public": a.public, "review": skills.review(a),
                "share_url": request.build_absolute_uri(f"/api/assessments/skills/share/{a.code}/"),
                "verify_url": f"{settings.SITE_URL.rstrip('/')}/verify/{a.certificate.code}" if a.certificate_id else None}


class SkillAttemptView(APIView):
    """GET → my result + review. PATCH {public} → show / hide the shareable page."""

    def get(self, request, pk):
        a = _g404(SkillAttempt, pk=pk, user=request.user, submitted_at__isnull=False)
        return Response(SkillSubmitView._out(a, request))

    def patch(self, request, pk):
        a = _g404(SkillAttempt, pk=pk, user=request.user, submitted_at__isnull=False)
        a.public = bool(request.data.get("public"))
        a.save(update_fields=["public"])
        return Response({"public": a.public})


class SkillHistoryView(APIView):
    def get(self, request):
        return Response([{"id": a.id, "code": a.code, "track": a.track, "track_name": TRACKS[a.track]["name"], "score": a.score,
                          "level": skills.level(a.score), "date": a.submitted_at}
                         for a in SkillAttempt.objects.filter(user=request.user, submitted_at__isnull=False)[:40] if a.track in TRACKS])


def _public_attempt(code):
    return _g404(SkillAttempt.objects.select_related("user", "certificate"), code=code, submitted_at__isnull=False, public=True)


class SkillPublicView(APIView):
    """GET → the shareable result (no answers). Only results the owner kept public."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, code):
        a = _public_attempt(code)
        out = skills.summary(a)
        out["share_url"] = request.build_absolute_uri(f"/api/assessments/skills/share/{code}/")
        return Response(out)


def _font(size, bold=False):
    from PIL import ImageFont
    for path in ("/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
                 "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def share_image(a, pct):
    """A 1200×627 result card (LinkedIn's preview size): score ring, track, level, percentile, name."""
    import io
    import colorsys

    from PIL import Image, ImageDraw, ImageFilter
    W, H = 1200, 627
    hue = TRACKS[a.track]["hue"] / 360
    c1 = tuple(int(x * 255) for x in colorsys.hls_to_rgb(hue, 0.68, 0.95))
    c2 = tuple(int(x * 255) for x in colorsys.hls_to_rgb((hue + 0.17) % 1, 0.66, 0.95))
    img = Image.new("RGB", (W, H), (9, 7, 18))
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse((-200, -260, 640, 520), fill=tuple(int(v * .55) for v in c1))
    g.ellipse((760, 300, 1420, 900), fill=tuple(int(v * .45) for v in c2))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(120)), 0.9)
    d = ImageDraw.Draw(img)
    # ring
    cx, cy, r = 920, 300, 170
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(40, 34, 64), width=26)
    steps = max(1, int(360 * a.score / 100))
    for i in range(steps):
        t = i / 360
        col = tuple(int(c1[k] + (c2[k] - c1[k]) * t) for k in range(3))
        d.arc((cx - r, cy - r, cx + r, cy + r), start=-90 + i, end=-90 + i + 1.6, fill=col, width=26)
    s = str(a.score)
    f_big, f_small = _font(112, True), _font(30)
    w = d.textlength(s, font=f_big)
    d.text((cx - w / 2, cy - 82), s, font=f_big, fill=(255, 255, 255))
    w = d.textlength("out of 100", font=f_small)
    d.text((cx - w / 2, cy + 44), "out of 100", font=f_small, fill=(200, 194, 224))
    # text
    d.text((70, 70), "SONARHORIN · SKILL ASSESSMENT", font=_font(26, True), fill=c1)
    d.text((70, 120), TRACKS[a.track]["name"], font=_font(64, True), fill=(255, 255, 255))
    top = 100 - pct["value"]
    d.text((70, 230), f"Top {max(1, top)}%" if pct["value"] >= 50 else f"{pct['value']}th percentile", font=_font(84, True), fill=c2)
    sub = "of everyone who took it" if pct["basis"] == "live" else "vs. a typical fresher (estimated)"
    d.text((72, 330), sub, font=_font(28), fill=(200, 194, 224))
    d.rounded_rectangle((70, 400, 70 + 30 + d.textlength(skills.level(a.score), font=_font(32, True)) + 30, 460), radius=30, outline=c1, width=3)
    d.text((100, 410), skills.level(a.score), font=_font(32, True), fill=(255, 255, 255))
    name = skills.display_name(a.user)[:40]
    d.text((70, 520), name, font=_font(34, True), fill=(255, 255, 255))
    d.text((70, 562), f"{a.correct}/{a.total} correct · {timezone.localtime(a.submitted_at):%d %b %Y}", font=_font(26), fill=(170, 164, 200))
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return buf.getvalue()


class SkillImageView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, code):
        a = _public_attempt(code)
        resp = HttpResponse(share_image(a, skills.percentile(a)), content_type="image/png")
        resp["Cache-Control"] = "public, max-age=3600"
        return resp


class SkillSharePage(APIView):
    """The link people post on LinkedIn: an HTML page with Open Graph tags (LinkedIn reads these for the preview card),
    which sends human visitors straight on to the result page on the website."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, code):
        a = _public_attempt(code)
        pct = skills.percentile(a)
        t = TRACKS[a.track]
        title = f"{skills.display_name(a.user)} scored {a.score}/100 in {t['name']} — {skills.level(a.score)}"
        desc = (f"Top {max(1, 100 - pct['value'])}% " if pct["value"] >= 50 else f"{pct['value']}th percentile ") + \
               ("of everyone who took the Sonarhorin skill assessment." if pct["basis"] == "live" else "(estimated) on the Sonarhorin skill assessment.")
        img = request.build_absolute_uri(f"/api/assessments/skills/r/{code}/image.png")
        page = request.build_absolute_uri()
        dest = f"{settings.SITE_URL.rstrip('/')}/assessments/r/{code}"
        html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{escape(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="website"><meta property="og:site_name" content="Sonarhorin">
<meta property="og:title" content="{escape(title)}"><meta property="og:description" content="{escape(desc)}">
<meta property="og:image" content="{escape(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="627">
<meta property="og:url" content="{escape(page)}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url={escape(dest)}"></head>
<body style="background:#09070F;color:#fff;font-family:system-ui"><p><a style="color:#C4B5FD" href="{escape(dest)}">See the result →</a></p></body></html>"""
        return HttpResponse(html, content_type="text/html; charset=utf-8")
