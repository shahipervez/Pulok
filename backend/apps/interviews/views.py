from datetime import timedelta

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.certifications.services import issue_certificate

from . import interviewer
from .models import InterviewSession, InterviewTurn


def _state(s: InterviewSession):
    current = s.turns.filter(answer="").order_by("order").last()
    left = max(0, int((s.ends_at - timezone.now()).total_seconds()))
    return {"session_id": s.id, "status": s.status, "seconds_left": left, "total_questions": len(s.plan),
            "asked": s.turns.count(),
            "current": {"turn_id": current.id, "kind": current.kind, "question": current.question} if current and s.status == "active" else None}


def _finish(s: InterviewSession, status="completed"):
    s.status = status
    s.finished_at = timezone.now()
    s.report = interviewer.final_report(list(s.turns.all()))
    s.overall = s.report["overall"]
    if s.overall >= 70 and not s.certificate:
        s.certificate = issue_certificate(s.user, "interview", f"AI Mock Interview — {s.role or s.major}", s.overall,
                                          {"scores": s.report["scores"]})
        s.report["certificate_code"] = s.certificate.code
    s.save()


class StartInterviewView(APIView):
    """POST {major?, role?, language?} → 10-minute session + first question."""

    def post(self, request):
        InterviewSession.objects.filter(user=request.user, status="active").update(status="expired")
        major = request.data.get("major") or request.user.major
        role = (request.data.get("role") or "")[:120]
        plan = interviewer.build_plan(major, role)
        s = InterviewSession.objects.create(
            user=request.user, major=major, role=role, language=request.data.get("language", "en")[:5], plan=plan,
            ends_at=timezone.now() + timedelta(minutes=settings.INTERVIEW_MINUTES),
        )
        InterviewTurn.objects.create(session=s, order=0, kind=plan[0]["kind"], question=plan[0]["q"])
        return Response({**_state(s), "greeting": f"Hi {request.user.full_name.split()[0]}! I'm Mitu, your AI interviewer. "
                         f"We have {settings.INTERVIEW_MINUTES} minutes. Answer like it's the real thing."}, status=201)


class AnswerView(APIView):
    """POST {turn_id, answer} → evaluation of that answer + next question (or the final report)."""

    def post(self, request, pk):
        s = get_object_or_404(InterviewSession, pk=pk, user=request.user)
        if s.status != "active":
            return Response({"finished": True, "report": s.report, **_state(s)})
        turn = get_object_or_404(InterviewTurn, pk=request.data.get("turn_id"), session=s)
        if turn.answer:
            return Response({"detail": "Already answered."}, status=409)
        answer = (request.data.get("answer") or "").strip()[:4000] or "(no answer)"
        item = s.plan[turn.order] if turn.order < len(s.plan) else {"kind": turn.kind, "q": turn.question, "kw": []}
        item = dict(item, q=turn.question)
        time_up = timezone.now() >= s.ends_at
        next_item = None if time_up or turn.order + 1 >= len(s.plan) else s.plan[turn.order + 1]
        ev, next_q = interviewer.evaluate_and_next(s, item, answer, next_item)
        turn.answer, turn.evaluation, turn.answered_at = answer, ev, timezone.now()
        turn.save()
        if next_q and not time_up:
            InterviewTurn.objects.create(session=s, order=turn.order + 1, kind=next_item["kind"], question=next_q)
            return Response({"finished": False, "evaluation": ev, **_state(s)})
        _finish(s, "expired" if time_up else "completed")
        return Response({"finished": True, "evaluation": ev, "report": s.report, **_state(s)})


class FinishInterviewView(APIView):
    def post(self, request, pk):
        s = get_object_or_404(InterviewSession, pk=pk, user=request.user)
        if s.status == "active":
            _finish(s, "expired" if timezone.now() >= s.ends_at else "completed")
        return Response({"finished": True, "report": s.report, **_state(s)})


class InterviewDetailView(APIView):
    def get(self, request, pk):
        s = get_object_or_404(InterviewSession, pk=pk, user=request.user)
        if s.status == "active" and timezone.now() >= s.ends_at + timedelta(seconds=30):
            _finish(s, "expired")
        return Response({**_state(s), "report": s.report, "major": s.major, "role": s.role})


class InterviewHistoryView(APIView):
    def get(self, request):
        return Response([{"id": s.id, "major": s.major, "role": s.role, "status": s.status, "overall": s.overall,
                          "started_at": s.started_at} for s in InterviewSession.objects.filter(user=request.user)[:20]])


# ------------------------------------------------------------------ live voice interview
def _speech(lines):
    """Lines → what the browser needs: the whole text, and each line with its recording's name (see core/voice.py)."""
    from apps.core import voice
    segs = voice.segments(lines)
    return {"say": " ".join(x["text"] for x in segs), "segments": segs}


def _live_state(m, extra=None):
    total = len(m.plan)
    cur = m.plan[m.pos] if m.status == "active" and m.pos < total else None
    out = {"id": m.id, "job_title": m.job_title, "company": m.company, "track": m.track, "track_name": m.track_name,
           "status": m.status, "index": min(m.pos + 1, total), "total": total,
           "question": {"id": cur["id"], "text": cur["q"], "kind": cur["kind"]} if cur else None,
           "report": m.report if m.status == "done" else None, "score": m.score}
    if extra:
        out.update(extra)
    return out


def _live_finish(m):
    from . import live
    m.report = live.build_report(m.turns, m.track_name, m.job_title)
    m.score = m.report["overall"]
    m.status = "done"
    m.finished_at = timezone.now()


class LiveListStart(APIView):
    """GET → my live interviews. POST {job_id} or {role} → plan + greeting + the first question."""

    def get(self, request):
        from .models import LiveInterview
        return Response([{"id": m.id, "job_title": m.job_title, "company": m.company, "track_name": m.track_name,
                          "score": m.score, "status": m.status, "created_at": m.created_at}
                         for m in LiveInterview.objects.filter(user=request.user)[:20]])

    def post(self, request):
        from apps.jobs.models import Job

        from . import live
        from .models import LiveInterview
        job, title, company, text = None, str(request.data.get("role", "")).strip()[:160], "", ""
        if request.data.get("job_id"):
            job = get_object_or_404(Job, pk=request.data["job_id"])
            title, company = job.title, getattr(job.company, "name", "") if job.company_id else ""
            reqs = job.requirements if isinstance(job.requirements, list) else [str(job.requirements or "")]
            text = f"{job.title}\n{job.description}\n" + "\n".join(map(str, reqs))
        if not title:
            return Response({"detail": "Pick a job or type the role you're interviewing for."}, status=400)
        key, name, plan = live.build_plan(title, text, getattr(request.user, "major", ""))
        LiveInterview.objects.filter(user=request.user, status="active").update(status="done")
        m = LiveInterview.objects.create(user=request.user, job=job, job_title=title, company=company, track=key,
                                         track_name=name, plan=plan)
        first = (getattr(request.user, "full_name", "") or "").split(" ")[0]
        return Response(_live_state(m, _speech([*live.greeting(first, title, company), live.ask(plan[0])])), status=201)


class LiveDetail(APIView):
    def get(self, request, pk):
        from .models import LiveInterview
        return Response(_live_state(get_object_or_404(LiveInterview, pk=pk, user=request.user)))


class LiveAnswer(APIView):
    """POST {question_id, text, seconds} → what the interviewer says next (a reaction + the next question,
    a follow-up, or the spoken score) and the new state."""

    def post(self, request, pk):
        import random

        from django.db import transaction

        from . import live
        from .models import LiveInterview
        with transaction.atomic():
            m = get_object_or_404(LiveInterview.objects.select_for_update(), pk=pk, user=request.user)
            if m.status != "active" or m.pos >= len(m.plan):
                return Response({"detail": "This interview has finished.", **_live_state(m)}, status=409)
            q = m.plan[m.pos]
            if str(request.data.get("question_id", "")) != q["id"]:
                return Response({"detail": "That question is no longer open.", **_live_state(m)}, status=409)
            text = str(request.data.get("text", ""))[:6000]
            try:
                secs = max(0.0, min(900.0, float(request.data.get("seconds") or 0)))
            except (TypeError, ValueError):
                secs = 0.0
            rnd = random.Random(f"{m.pk}-{m.pos}-{text[:40]}")
            want = live.intent(text)
            if want in live.SIDE:  # they asked for something: answer them, the question stays open
                return Response(_live_state(m, {**_speech(live.side_reply(want, q, rnd)), "again": want}))
            ev = live.score_answer(q, "" if want else text, secs)
            m.turns = m.turns + [{"id": q["id"], "q": q["q"], "kind": q["kind"], "parent": q.get("parent"),
                                  "m": q["m"], "answer": text.strip(), "seconds": round(secs, 1), "eval": ev}]
            say = live.reaction(ev, rnd, text, want)
            fu = live.follow_up(q, ev) if m.followups < live.MAX_FOLLOWUPS and q["kind"] != "followup" else None
            plan = list(m.plan)
            if fu:
                fu["id"] = f"f{m.followups}"
                plan.insert(m.pos + 1, fu)
                m.followups += 1
            m.plan = plan
            m.pos += 1
            if m.pos >= len(m.plan):
                _live_finish(m)
                say += live.spoken_report(m.report)
            else:
                nxt = m.plan[m.pos]
                if nxt.get("push"):
                    say = [live.PUSH[m.pos % len(live.PUSH)]]
                elif nxt["kind"] == "closing":
                    say.append(live.LAST_LEAD)
                elif nxt["kind"] != "followup":
                    say.append(rnd.choice(live.LEADS))
                say.append(live.ask(nxt))
            m.save()
        return Response(_live_state(m, {**_speech(say), "last": {"score": ev["score"], "covered": ev["covered"], "missed": ev["missed"]}}))


class LiveEnd(APIView):
    """POST → end early; the report covers the questions answered so far."""

    def post(self, request, pk):
        from . import live
        from .models import LiveInterview
        m = get_object_or_404(LiveInterview, pk=pk, user=request.user)
        if m.status != "done":
            _live_finish(m)
            m.save()
        return Response(_live_state(m, _speech(live.spoken_report(m.report))))
