import datetime as dt

from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models import Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.jobs.categories import CATEGORY_LIST, LABELS
from apps.jobs.models import Job

from . import services as S
from .models import LANGS, SIZES, TONES, Match, PageOpen, Pilot, Pitch

JOB_TYPES = {"full_time", "part_time", "internship", "trainee", "contract"}
STATUSES = {k for k, _ in Match.STATUS}


def _strs(v, n=12, ln=60):
    return [str(x).strip()[:ln] for x in (v or []) if str(x).strip()][:n] if isinstance(v, list) else []


def _prefill(user):
    """A first guess from what we already know: the CV's target role, the major's field, the user's city."""
    from apps.jobs.categories import CATEGORY_LIST as CL
    from apps.jobs.services import latest_cv
    cv = latest_cv(user)
    roles = [cv.target_role] if cv and cv.target_role else []
    cats = [cid for cid, _, _, _, majors, _ in CL if user.major and any(user.major.lower() == m.lower() for m in majors)][:2]
    return Pilot(user=user, roles=roles, categories=cats, pitch=(user.headline or "")[:240],
                 proof=[{"title": "GitHub", "url": user.github}] if user.github else [])


def pilot_json(p):
    return {"exists": bool(p.pk), "active": p.active, "roles": p.roles, "categories": p.categories, "locations": p.locations,
            "salary_floor": p.salary_floor, "company_size": p.company_size, "job_types": p.job_types, "tone": p.tone, "lang": p.lang,
            "pitch": p.pitch, "proof": p.proof, "per_day": p.per_day, "slug": p.slug if p.pk else "", "page_on": p.page_on,
            "email_alerts": p.email_alerts, "last_drop": p.last_drop, "page_url": S.page_url(p) if p.pk else "",
            "skills": S.user_skills(p.user), "name": p.user.full_name}


def _apply(p, d):
    if "roles" in d: p.roles = _strs(d["roles"], 8, 80)
    if "categories" in d: p.categories = [c for c in _strs(d["categories"], 6) if c in LABELS]
    if "locations" in d: p.locations = _strs(d["locations"], 8, 40)
    if "salary_floor" in d:
        try: p.salary_floor = max(0, min(2_000_000, int(d["salary_floor"]))) or None
        except (TypeError, ValueError): p.salary_floor = None
    if d.get("company_size") in dict(SIZES): p.company_size = d["company_size"]
    if "job_types" in d: p.job_types = [t for t in _strs(d["job_types"], 5) if t in JOB_TYPES]
    if d.get("tone") in dict(TONES): p.tone = d["tone"]
    if d.get("lang") in dict(LANGS): p.lang = d["lang"]
    if "pitch" in d: p.pitch = str(d["pitch"] or "").strip()[:240]
    if "proof" in d and isinstance(d["proof"], list):
        p.proof = [{"title": str(x.get("title", ""))[:80], "url": str(x.get("url", ""))[:300]} for x in d["proof"][:5]
                   if isinstance(x, dict) and str(x.get("url", "")).startswith(("http://", "https://"))]
    if "per_day" in d:
        try: p.per_day = max(1, min(S.MAX_PER_DAY, int(d["per_day"])))
        except (TypeError, ValueError): pass
    for k in ("active", "page_on", "email_alerts"):
        if k in d: setattr(p, k, bool(d[k]))


class Options(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"categories": [{"id": c, "en": en, "bn": bn, "icon": ic} for c, en, bn, ic, _, _ in CATEGORY_LIST],
                         "sizes": SIZES, "tones": TONES, "langs": LANGS, "max_per_day": S.MAX_PER_DAY,
                         "cities": ["Dhaka", "Chattogram", "Khulna", "Rajshahi", "Sylhet", "Barishal", "Rangpur", "Mymensingh", "Gazipur", "Narayanganj", "Remote"]})


class PilotView(APIView):
    def get(self, request):
        p = Pilot.objects.filter(user=request.user).first() or _prefill(request.user)
        return Response(pilot_json(p))

    def put(self, request):
        p = Pilot.objects.filter(user=request.user).first() or _prefill(request.user)
        first = not p.pk
        _apply(p, request.data)
        if not p.roles and not p.categories:
            return Response({"detail": "Pick at least one role or field."}, status=400)
        p.save()
        if first:
            S.run_drop(p)  # the first drop right away — no waiting until tomorrow morning
        return Response(pilot_json(p))


class Preview(APIView):
    """The free run: how many live roles fit these answers (nothing is saved)."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"
    def post(self, request):
        p = Pilot.objects.filter(user=request.user).first() or _prefill(request.user)
        _apply(p, request.data)
        if not p.roles and not p.categories:
            return Response({"count": 0, "today": 0, "sample": []})
        key = f"ap-prev-{request.user.pk}-{hash(str(sorted(request.data.items(), key=str)))}"
        out = cache.get(key)
        if out is None:
            out = S.free_run(p)
            cache.set(key, out, 120)
        return Response(out)


def match_json(m, full=False):
    pt = getattr(m, "pitch", None)
    out = {"id": m.id, "status": m.status, "score": m.score, "reasons": m.reasons, "gaps": m.gaps, "caution": m.caution,
           "drop_date": m.drop_date, "job": S.job_card(m.job)}
    if pt:
        out["pitch"] = {"to_email": pt.to_email, "to_name": pt.to_name, "contact_kind": pt.contact_kind, "subject": pt.subject, "body": pt.body,
                        "tone": pt.tone, "lang": pt.lang, "sent_at": pt.sent_at, "opened_at": pt.opened_at, "opens": pt.opens,
                        "reminders": pt.reminders, "followups": pt.followups,
                        "compose": S.compose_urls(pt.to_email, pt.subject, pt.body)}
    if full:
        out["help"] = S.contact_help(m.job)
        out["job"]["description"] = (m.job.description or "")[:4000]
    return out


def _mine(request):
    return get_object_or_404(Pilot, user=request.user)


class Drop(APIView):
    def get(self, request):
        p = Pilot.objects.filter(user=request.user).first()
        if not p:
            return Response({"exists": False, "matches": []})
        if p.active and p.last_drop != timezone.localdate() and timezone.localtime().hour >= 7:
            S.run_drop(p)  # the scheduler missed it (server asleep): catch up on first visit
        today = timezone.localdate()
        qs = p.matches.filter(drop_date=today).select_related("job__company", "pitch")
        nxt = timezone.localtime().replace(hour=7, minute=0, second=0, microsecond=0)
        if timezone.localtime() >= nxt:
            nxt += dt.timedelta(days=1)
        live = cache.get("ap-live")
        if live is None:
            live = Job.objects.filter(is_active=True).count()
            cache.set("ap-live", live, 600)
        return Response({"exists": True, "date": today, "next_drop": nxt, "live": live, "matches": [match_json(m) for m in qs]})

    def post(self, request):
        """Refresh: look again now (a few times a day at most)."""
        p = _mine(request)
        key = f"ap-refresh-{p.pk}-{timezone.localdate()}"
        n = cache.get(key, 0)
        if n >= 5:
            return Response({"detail": "That's 5 refreshes today. New roles arrive every morning.", "made": 0}, status=429)
        cache.set(key, n + 1, 86400)
        return Response({"made": S.run_drop(p, force=True)})


class Matches(APIView):
    def get(self, request):
        p = _mine(request)
        qs = p.matches.select_related("job__company", "pitch")
        st = request.query_params.get("status")
        if st:
            qs = qs.filter(status__in=st.split(","))
        return Response([match_json(m) for m in qs[:300]])


class MatchDetail(APIView):
    def get(self, request, pk):
        m = get_object_or_404(Match.objects.select_related("job__company", "pitch"), pk=pk, pilot__user=request.user)
        return Response(match_json(m, full=True))

    def patch(self, request, pk):
        m = get_object_or_404(Match.objects.select_related("job__company", "pitch"), pk=pk, pilot__user=request.user)
        st = request.data.get("status")
        if st in STATUSES:
            m.status = st
            m.save(update_fields=["status", "updated_at"])
            if st in ("replied", "interview", "offer", "closed") and hasattr(m, "pitch"):
                m.pitch.reminders = False  # heard back: no more nudges
                m.pitch.save(update_fields=["reminders", "updated_at"])
        return Response(match_json(m, full=True))


class PitchView(APIView):
    def post(self, request, pk):
        """Rewrite the email (another tone / language / the person's name)."""
        m = get_object_or_404(Match.objects.select_related("job__company", "pilot__user"), pk=pk, pilot__user=request.user)
        d = request.data
        S.draft_pitch(m, tone=d.get("tone") if d.get("tone") in dict(TONES) else None,
                      lang=d.get("lang") if d.get("lang") in dict(LANGS) else None, to_name=d.get("to_name"))
        m.refresh_from_db()
        return Response(match_json(m, full=True))

    def patch(self, request, pk):
        """The person's own edits (address, subject, body, reminders)."""
        pt = get_object_or_404(Pitch.objects.select_related("match__job__company"), match_id=pk, match__pilot__user=request.user)
        d = request.data
        if "to_email" in d:
            e = str(d["to_email"] or "").strip()[:254]
            if e and ("@" not in e or "." not in e.split("@")[-1]):
                return Response({"detail": "That email address doesn't look right."}, status=400)
            if e != pt.to_email:
                pt.to_email, pt.contact_kind = e, "manual" if e else ""
        if "to_name" in d: pt.to_name = str(d["to_name"] or "").strip()[:120]
        if "subject" in d: pt.subject = str(d["subject"] or "").strip()[:200] or pt.subject
        if "body" in d: pt.body = str(d["body"] or "")[:5000] or pt.body
        if "reminders" in d: pt.reminders = bool(d["reminders"])
        pt.save()
        return Response(match_json(pt.match, full=True))


class Sent(APIView):
    def post(self, request, pk):
        pt = get_object_or_404(Pitch.objects.select_related("match__job__company", "match__pilot__user"), match_id=pk, match__pilot__user=request.user)
        S.mark_sent(pt)
        return Response(match_json(pt.match, full=True))


class FollowupSent(APIView):
    def post(self, request, pk, day):
        pt = get_object_or_404(Pitch, match_id=pk, match__pilot__user=request.user)
        for f in pt.followups:
            if f["day"] == day:
                f["sent_at"] = timezone.now().isoformat()
        pt.save(update_fields=["followups", "updated_at"])
        return Response(match_json(pt.match, full=True))


class Followups(APIView):
    def get(self, request):
        p = _mine(request)
        today = timezone.localdate().isoformat()
        out = []
        for pt in Pitch.objects.filter(match__pilot=p, sent_at__isnull=False, reminders=True).select_related("match__job__company"):
            for f in pt.followups:
                if not f.get("sent_at"):
                    out.append({"match": pt.match_id, "day": f["day"], "due": f["due"], "overdue": f["due"] < today, "today": f["due"] == today,
                                "subject": f["subject"], "body": f["body"], "to_email": pt.to_email, "job": S.job_card(pt.match.job),
                                "compose": S.compose_urls(pt.to_email, f["subject"], f["body"])})
                    break  # only the next one per email
        out.sort(key=lambda x: x["due"])
        return Response(out)


class Stats(APIView):
    def get(self, request):
        p = _mine(request)
        by = dict(p.matches.values_list("status").annotate(n=Count("id")))
        sent = Pitch.objects.filter(match__pilot=p, sent_at__isnull=False)
        week = sent.filter(sent_at__gte=timezone.now() - dt.timedelta(days=7)).count()
        days = sorted({timezone.localdate(t) for t in sent.values_list("sent_at", flat=True)}, reverse=True)
        streak, d = 0, timezone.localdate()
        if days and days[0] < d:
            d -= dt.timedelta(days=1)  # yesterday still counts until today ends
        for day in days:
            if day == d:
                streak += 1; d -= dt.timedelta(days=1)
            elif day < d:
                break
        total_sent = sent.count()
        heard = sum(by.get(k, 0) for k in ("replied", "interview", "offer"))
        return Response({"by_status": by, "sent": total_sent, "sent_week": week, "streak": streak, "goal_week": 10,
                         "opened": sent.filter(opens__gt=0).count(), "heard": heard,
                         "reply_rate": round(100 * heard / total_sent) if total_sent else 0,
                         "unseen_opens": p.opens.filter(seen=False).count()})


APPLY_GOAL = 3  # emails a day that people actually keep up


class Plan(APIView):
    """Today's flight plan: the few things worth doing now, ticked off from what really happened today, plus the funnel
    and the skills that would open the most of the person's own matches."""

    def get(self, request):
        from collections import Counter

        from apps.career.models import TailoredResume
        from apps.interviews.models import LiveInterview
        p = _mine(request)
        today = timezone.localdate()
        start = timezone.make_aware(dt.datetime.combine(today, dt.time()))
        ms = list(p.matches.select_related("job__company", "pitch").order_by("-drop_date", "-score")[:300])
        brief = lambda m: {"match": m.id, "job": m.job_id, "title": m.job.title, "company": m.job.company.name} if m else {}
        waiting = [m for m in ms if m.status in ("new", "saved") and not m.caution and m.job.is_active]
        best = next(iter(sorted((m for m in waiting if m.drop_date == today), key=lambda m: -m.score)), waiting[0] if waiting else None)
        pitches = [m.pitch for m in ms if hasattr(m, "pitch") and m.pitch.sent_at]
        sent_today = sum(1 for pt in pitches if pt.sent_at >= start)
        steps = []
        if best or sent_today:
            steps.append({"k": "apply", "n": min(sent_today, APPLY_GOAL), "goal": APPLY_GOAL, "done": sent_today >= APPLY_GOAL, **brief(best)})
        due = handled = 0
        for pt in pitches:
            for f in pt.followups:
                if f.get("sent_at"):
                    handled += (parse_datetime(f["sent_at"]) or start) >= start
                elif pt.reminders and f["due"] <= today.isoformat():
                    due += 1
                    break
        if due or handled:
            steps.append({"k": "follow", "n": handled, "goal": handled + due, "done": due == 0})
        soon = next((m for m in ms if m.status == "interview"), None)
        target = soon or best
        if target:
            steps.append({"k": "tailor", "done": TailoredResume.objects.filter(user=request.user, created_at__gte=start).exists(), **brief(best or soon)})
            steps.append({"k": "practise", "soon": bool(soon), **brief(target),
                          "done": LiveInterview.objects.filter(user=request.user, status="done", finished_at__gte=start).exists()})
        by = Counter(m.status for m in ms)
        heard, iv, offer = by["replied"] + by["interview"] + by["offer"], by["interview"] + by["offer"], by["offer"]
        gaps = Counter(g for m in ms if m.status != "skipped" for g in m.gaps)
        return Response({
            "date": today, "steps": steps,
            "funnel": [["found", len(ms)], ["sent", len(pitches)], ["opened", sum(1 for pt in pitches if pt.opens)],
                       ["heard", heard], ["interview", iv], ["offer", offer]],
            "gaps": [{"name": g, "jobs": n} for g, n in gaps.most_common(6)], "gap_pool": len(ms),
        })


class Prepare(APIView):
    """POST → write the email for every waiting role of today at once. Nothing is sent: the person reads and sends each one."""

    def post(self, request):
        p = _mine(request)
        qs = p.matches.filter(drop_date=timezone.localdate(), status__in=("new", "saved"), caution="").select_related("job__company", "pilot__user")
        made = 0
        for m in qs[:25]:
            if not hasattr(m, "pitch"):
                S.draft_pitch(m)
                made += 1
        rows = p.matches.filter(drop_date=timezone.localdate(), status__in=("new", "saved"), caution="").select_related("job__company", "pitch")
        return Response({"made": made, "queue": [m.id for m in sorted(rows, key=lambda m: (not (hasattr(m, "pitch") and m.pitch.to_email), -m.score))]})


class Opens(APIView):
    def get(self, request):
        p = _mine(request)
        rows = list(p.opens.select_related("pitch__match__job__company")[:50])
        out = [{"at": o.created_at, "seen": o.seen, "company": o.pitch.match.job.company.name if o.pitch else "",
                "role": o.pitch.match.job.title if o.pitch else "", "match": o.pitch.match_id if o.pitch else None} for o in rows]
        p.opens.filter(seen=False).update(seen=True)
        return Response(out)


class PublicPage(APIView):
    """The person's page that every email links to. ?r=<token> says which email it was opened from."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, slug):
        p = get_object_or_404(Pilot.objects.select_related("user"), slug=slug, page_on=True)
        u = p.user
        tok = request.query_params.get("r", "")[:16]
        if tok and request.query_params.get("preview") != "1":
            pt = Pitch.objects.filter(token=tok, match__pilot=p).select_related("match__job__company").first()
            if pt and cache.add(f"ap-open-{pt.pk}", 1, 1800):  # one open per email per half hour
                now = timezone.now()
                first = pt.opened_at is None
                pt.opens += 1
                pt.opened_at = pt.opened_at or now
                pt.save(update_fields=["opens", "opened_at", "updated_at"])
                PageOpen.objects.create(pilot=p, pitch=pt)
                if first and p.email_alerts and u.email:
                    try:
                        send_mail(f"{pt.match.job.company.name} just opened your page",
                                  f"Someone at {pt.match.job.company.name} opened your Sonarhorin page from your email about "
                                  f"the {pt.match.job.title} role. A good moment to follow up.\n\n— Sonarhorin Autopilot",
                                  None, [u.email], fail_silently=True)
                    except Exception:
                        pass
        from apps.assessments.models import SkillAttempt
        from apps.assessments.skill_bank import TRACKS
        best = {}
        for a in SkillAttempt.objects.filter(user=u, public=True, score__gte=60).order_by("-score"):
            if a.track not in best and a.track in TRACKS:
                best[a.track] = {"track": TRACKS[a.track].get("name", a.track), "score": a.score, "code": a.code}
        port = getattr(u, "portfolio", None)
        return Response({
            "name": u.full_name, "headline": u.headline, "pitch": p.pitch, "major": u.get_major_display() if u.major else "",
            "university": u.university, "year": u.graduation_year, "skills": S.user_skills(u)[:16], "proof": p.proof,
            "roles": p.roles, "linkedin": u.linkedin, "github": u.github,
            "portfolio": port.slug if port and port.published else "", "assessments": list(best.values())[:4],
        })


class JotD(APIView):
    """Job of the day: one fresher role a day, free; plus the live wire of what came in today."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        today = timezone.localdate()
        job = S.pick_of_day(today)
        earlier = []
        for i in range(1, 7):
            j = S.pick_of_day(today - dt.timedelta(days=i))
            if j:
                earlier.append({"date": today - dt.timedelta(days=i), **S.job_card(j)})
        since = timezone.now() - dt.timedelta(hours=24)
        fresh = Job.objects.filter(is_active=True, posted_at__gte=since)
        wire = [S.job_card(j) for j in fresh.select_related("company").order_by("-posted_at")[:14]]
        nxt = timezone.make_aware(dt.datetime.combine(today + dt.timedelta(days=1), dt.time()))
        out = {"date": today, "next_at": nxt, "today_count": fresh.count(), "wire": wire, "earlier": earlier}
        if job:
            out["job"] = {**S.job_card(job), "description": (job.description or "")[:1800]}
        return Response(out)


class ColdEmail(APIView):
    """Free tool: a short email to the hiring person from a posting and your background — nothing invented."""
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def post(self, request):
        d = request.data
        name = str(d.get("name") or "").strip()[:80]
        title = str(d.get("title") or "").strip()[:120]
        company = str(d.get("company") or "").strip()[:120]
        posting = str(d.get("posting") or "")[:6000].lower()
        if not (name and title and company):
            return Response({"detail": "Your name, the role and the company are needed."}, status=400)
        skills = [s.strip() for s in str(d.get("skills") or "").split(",") if s.strip()][:20]
        if posting:
            skills = [s for s in skills if s.lower() in posting] or skills[:2]
        proof = None
        if str(d.get("proof_url") or "").startswith(("http://", "https://")):
            proof = {"title": str(d.get("proof_title") or "My work")[:80], "url": str(d["proof_url"])[:300]}
        tone = d.get("tone") if d.get("tone") in dict(TONES) else "warm"
        lang = d.get("lang") if d.get("lang") in dict(LANGS) else "en"
        subject, body = S.write_email(name=name, major=str(d.get("major") or "")[:60], university=str(d.get("university") or "")[:120],
                                      skills=skills, pitch=str(d.get("pitch") or "")[:240], proof=proof, title=title, company=company,
                                      to_name=str(d.get("to_name") or "")[:80], tone=tone, lang=lang, seed=f"{name}{title}{company}{tone}")
        return Response({"subject": subject, "body": body, "words": len(body.split()), "skills_used": skills[:3],
                         "compose": S.compose_urls(str(d.get("to_email") or ""), subject, body)})
