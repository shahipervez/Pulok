"""Apply engine.

Three channels, chosen per job:
  partner — employer is on Sonarhorin: the application lands in their dashboard instantly.
  email   — job says "send your CV to hr@…": we email HR from Sonarhorin with the CV attached,
            reply-to the candidate. Fully automatic.
  ats     — company gave us its Greenhouse/Lever key: the application goes straight into their own ATS
            from Sonarhorin (see ats.py). If their API refuses it, the candidate finishes on the portal.
  portal  — job lives on the company's own career site (no API). The server never submits to third-party
            sites (captchas, logins, terms of use). The candidate's own browser does it: the Sonarhorin
            Chrome extension (extension/) opens the company form, fills it from autofill_packet() and attaches
            the CV; the candidate checks it and presses Submit, and the application is marked done.
Auto-apply only uses partner + email, respects a daily cap and never applies twice.
"""
import logging
import re
from datetime import timedelta

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from apps.core.mail import can_send, real_email
from apps.cv.models import CVAnalysis

from .models import AutoApplySettings, Job, JobApplication

log = logging.getLogger(__name__)
FRESHER_MAX_YEARS = 1


def latest_cv(user):
    return CVAnalysis.objects.filter(user=user).order_by("-created_at").first()


def cv_min_score():
    import os
    try:
        return max(0, min(100, int(os.environ.get("CV_MIN_SCORE", "60"))))
    except ValueError:
        return 60


def cv_gate(user):
    """Can this person apply yet? Only with a CV that scored at least CV_MIN_SCORE (default 60/100)."""
    cv = latest_cv(user)
    need = cv_min_score()
    score = cv.score if cv else None
    return {"min": need, "score": score, "ok": bool(cv) and cv.score >= need, "cv_id": cv.id if cv else None,
            "verdict": (cv.report or {}).get("verdict", "") if cv else ""}


def apply_packet(user, job):
    """Everything a candidate needs to paste into a company portal."""
    return {
        "full_name": user.full_name, "email": real_email(user), "phone": user.phone, "university": user.university,
        "major": user.get_major_display(), "graduation_year": user.graduation_year,
        "cgpa": str(user.cgpa) if user.cgpa is not None else "", "linkedin": user.linkedin, "github": user.github,
        "skills": user.skills, "apply_url": job.best_apply_url,
    }


AUTOFILL_CV_MAX = 8 * 1024 * 1024


def autofill_packet(app):
    """What the browser extension types into the company's application form (the candidate's own data only)."""
    import base64
    import mimetypes

    user, job = app.user, app.job
    first, _, last = (user.full_name or "").strip().partition(" ")
    site = ""
    pf = getattr(user, "portfolio", None)
    if pf is not None and getattr(pf, "published", False):
        site = pf.url
    cv = app.cv or latest_cv(user)
    cv_out = None
    if cv and cv.file:
        try:
            cv.file.open("rb")
            data = cv.file.read(AUTOFILL_CV_MAX + 1)
        except (OSError, ValueError):
            data = b""
        finally:
            try:
                cv.file.close()
            except (OSError, ValueError):
                pass
        if data and len(data) <= AUTOFILL_CV_MAX:
            name = cv.original_name or "CV.pdf"
            cv_out = {"name": name, "type": mimetypes.guess_type(name)[0] or "application/pdf",
                      "b64": base64.b64encode(data).decode()}
    return {
        "application_id": app.id, "job": job.title, "company": job.company.name, "apply_url": job.best_apply_url,
        "fields": {
            "full_name": user.full_name, "first_name": first, "last_name": last, "email": real_email(user),
            "phone": user.phone, "linkedin": user.linkedin,
            "github": user.github, "website": site, "university": user.university, "major": user.get_major_display(),
            "graduation_year": str(user.graduation_year or ""), "cgpa": str(user.cgpa) if user.cgpa is not None else "",
            "cover_letter": app.cover_letter, "headline": user.headline,
        },
        "cv": cv_out,
    }


# Building blocks for the template letter — picked at random, so two letters for the same job read differently.
_OPEN = [
    "I'm writing to apply for the {title} role at {company}.",
    "I'd like to be considered for the {title} position at {company}.",
    "Your opening for a {title} at {company} caught my attention, and I'm applying with real interest.",
    "I'm excited to apply for the {title} role on your team at {company}.",
    "Please accept my application for the {title} position at {company}.",
]
_WHO = [
    "I'm a {major} graduate{school}{year}{cgpa}, looking for a first role where I can learn fast and contribute from week one.",
    "I recently finished my {major} degree{school}{year}{cgpa}, and I want my first job to be one where I'm trusted with real work early.",
    "As a {major} graduate{school}{year}{cgpa}, I'm ready to turn what I've studied into work that matters to a team.",
    "I studied {major}{at}{year}{cgpa}; what I enjoyed most was solving practical problems, and that's what I want to do in this role.",
]
_SKILLS = [
    "The role asks for skills I've practised in my projects and coursework: {skills}.",
    "I've already worked with {skills} in my projects, which lines up with what you're looking for.",
    "Several things you list — {skills} — are things I've used hands-on, not just read about.",
    "My strongest overlap with this job is {skills}, which I've applied in coursework and personal projects.",
]
_WHY = [
    "{company} stands out to me because of the work you do{industry}, and I'd like to grow with a team like yours.",
    "What draws me to {company} is the chance to learn from people who are good at what they do{industry}.",
    "I'd value the chance to start my career at {company}{industry}, where I can learn quickly and be useful.",
    "",
]
_CLOSE = [
    "My CV is attached. I'd be glad to take any test or assignment as part of your process.",
    "I've attached my CV and would welcome the chance to talk, or to complete a short task to show how I work.",
    "My CV is attached — I'm happy to sit an assessment or interview whenever it suits you.",
    "You'll find my CV attached. Thank you for considering me; I'd be glad to show what I can do.",
]
_SIGN = ["Thank you for your time,", "Kind regards,", "Best regards,", "With thanks,", "Sincerely,"]
_ANGLES = [
    "Lead with one concrete thing the candidate could do in the first month.",
    "Lead with why this particular company appeals to the candidate.",
    "Lead with the skill overlap between the candidate and the job.",
    "Lead with the candidate's eagerness to learn, backed by a specific example from their studies.",
    "Open with a short, confident one-line statement of fit, then explain it.",
]


def cover_letter(user, job, note=""):
    """Short tailored cover letter — a different wording every time it's asked for.
    Uses the LLM when configured (with a random angle), otherwise a template assembled from random building blocks."""
    import random

    from apps.core import ai

    rnd = random.Random()
    skills = [s.strip() for s in (user.skills or "").split(",") if s.strip()]
    want = " ".join(job.requirements).lower() + " " + job.description.lower()
    matched = [s for s in skills if s.lower() in want][:4]  # only claim skills the job actually asks for
    rnd.shuffle(matched)
    if ai.enabled():
        text = ai.complete(
            "You write short, specific cover letters for fresh graduates in Bangladesh. 120-170 words, no clichés, no placeholders. "
            "Every letter you write must be worded differently from any other.",
            f"Candidate: {user.full_name}, {user.get_major_display()} graduate ({user.graduation_year or ''}) from {user.university or 'a Bangladeshi university'}"
            f"{', CGPA ' + str(user.cgpa) if user.cgpa else ''}. Skills: {', '.join(skills[:12])}.\n"
            f"Personal note: {note}\nJob: {job.title} at {job.company.name}, {job.location}.\nDescription: {job.description[:1500]}\n"
            f"Style for this version: {rnd.choice(_ANGLES)}\n"
            "Write the letter body only, starting with 'Dear Hiring Team,' and ending with the candidate's name.",
            max_tokens=450, temperature=1.0,
        )
        if text and len(text) > 200:
            return text.strip()
    v = {
        "title": job.title, "company": job.company.name, "major": user.get_major_display(),
        "school": f" of {user.university}" if user.university else "",
        "at": f" at {user.university}" if user.university else "",
        "year": f" ({user.graduation_year})" if user.graduation_year else "",
        "cgpa": f", CGPA {user.cgpa}" if user.cgpa else "",
        "industry": f" in {job.company.industry.split('·')[-1].strip().lower()}" if job.company.industry else "",
        "skills": ", ".join(matched),
    }
    body = [rnd.choice(_OPEN).format(**v), rnd.choice(_WHO).format(**v)]
    if matched:
        body.append(rnd.choice(_SKILLS).format(**v))
    why = rnd.choice(_WHY).format(**v)
    if why:
        body.append(why)
    if note:
        body.append(note.strip())
    lines = [rnd.choice(["Dear Hiring Team,", "Dear Hiring Manager,", f"Dear {job.company.name} Team,"]), "",
             " ".join(body[:2]), *body[2:], rnd.choice(_CLOSE), "", rnd.choice(_SIGN), user.full_name,
             " · ".join(x for x in [user.phone, real_email(user), user.linkedin] if x)]
    return "\n".join(lines)


EMAILS_PER_DAY = 40  # per person: keeps the site's address out of spam lists


def _send_email(app, user, job, cv):
    from email.utils import formataddr, parseaddr

    from . import track
    name = " ".join((user.full_name or "").split()) or "Applicant"
    mine = real_email(user)
    url = track.link(app)
    foot = (f"Sent through Sonarhorin for {name}. " + ("Reply to this email to reach them directly." if mine else f"Reach them by phone: {user.phone}.")
            + " The applicant is told when this application is opened.")
    msg = EmailMultiAlternatives(
        f"Application: {' '.join(job.title.split())} — {name}", f"{app.cover_letter}\n\nView the application and CV: {url}\n\n--\n{foot}",
        formataddr((f"{name} via Sonarhorin", parseaddr(settings.DEFAULT_FROM_EMAIL)[1])), [job.inbox], reply_to=[mine] if mine else None,
        headers={"X-Sonarhorin-Application": str(app.id)})
    msg.attach_alternative(track.page(app.cover_letter.split("\n\n") if "\n\n" in app.cover_letter else [app.cover_letter],
                                      ("View application and CV", url), foot,
                                      f"{settings.SITE_URL}/api/jobs/shared/{track.token(app)}/open.gif"), "text/html")
    try:
        cv.file.open("rb")
        data = cv.file.read()
    except (OSError, ValueError) as exc:
        raise ApplyError("Your CV file is missing. Upload it again in CV Studio, then try again.") from exc
    finally:
        try:
            cv.file.close()
        except (OSError, ValueError):
            pass
    msg.attach(" ".join((cv.original_name or "CV.pdf").split()), data)
    msg.send(fail_silently=False)


class ApplyError(Exception):
    pass


def deliver(app):
    """Send a saved application through its channel, then email the applicant that it went out."""
    from . import track
    user, job = app.user, app.job
    app.error = ""
    if app.channel == "email":
        try:
            if not can_send():
                raise ApplyError("Email sending is not set up on this site yet. Your application is saved; try again later.")
            _send_email(app, user, job, app.cv)
            app.status, app.sent_at = "sent", timezone.now()
        except ApplyError as exc:
            app.status, app.error = "failed", str(exc)
        except Exception as exc:  # noqa: BLE001 — mail server down, bad address…
            log.warning("email apply failed for application %s: %r", app.pk, exc)
            app.status, app.error = "failed", "The email could not be sent. Your application is saved; please try again."
    elif app.channel == "partner":
        app.status, app.sent_at = "submitted", timezone.now()
    elif app.channel == "ats":
        from .ats import submit_application
        try:
            submit_application(job, user, app.cv, app.cover_letter)
            app.status, app.sent_at = "submitted", timezone.now()
        except Exception as exc:  # key revoked, required custom question, ATS down…
            log.warning("ATS apply failed for job %s: %s", job.id, exc)
            app.status, app.error = "needs_action", f"Couldn't submit automatically — finish on the company page. ({str(exc)[:200]})"
    app.save(update_fields=["status", "sent_at", "error"])
    if app.status in ("sent", "submitted"):
        track.confirm(app)
    return app


def apply(user, job, note="", auto=False, letter=None):
    """Create the application and deliver it through the job's channel. Returns JobApplication.
    One that failed before is sent again instead of being refused."""
    if not job.is_open:
        raise ApplyError("This job is closed.")
    old = JobApplication.objects.filter(user=user, job=job).first()
    if old and old.status != "failed":
        raise ApplyError("You've already applied to this job.")
    channel = job.effective_channel()
    cv = latest_cv(user)
    gate = cv_gate(user)
    if not cv:
        raise ApplyError("Upload your CV first — we score it and attach it to every application.")
    if not gate["ok"]:
        raise ApplyError(f"Your CV scores {gate['score']}/100. Strengthen it to at least {gate['min']} in CV Studio, "
                         "then apply — a weak CV gets rejected before anyone reads it.")
    if channel == "email" and JobApplication.objects.filter(
            user=user, channel="email", sent_at__gte=timezone.now() - timedelta(days=1)).count() >= EMAILS_PER_DAY:
        raise ApplyError(f"You've sent {EMAILS_PER_DAY} email applications in 24 hours. Please continue tomorrow.")
    status = {"partner": "submitted", "email": "sent", "ats": "submitted", "portal": "needs_action"}[channel]
    if old:
        fresh = {"status": status, "channel": channel, "cv": cv, "error": ""}
        if letter:
            fresh["cover_letter"] = letter
        if not JobApplication.objects.filter(pk=old.pk, status="failed").update(**fresh):  # pressed twice: send once
            raise ApplyError("This application is already being sent.")
        app = JobApplication.objects.select_related("job__company", "cv", "user").get(pk=old.pk)
    else:
        try:
            with transaction.atomic():
                app = JobApplication.objects.create(user=user, job=job, channel=channel, auto=auto, cv=cv, status=status,
                                                    cover_letter=letter or cover_letter(user, job, note))
        except IntegrityError:
            raise ApplyError("You've already applied to this job.")
    return app if channel == "portal" else deliver(app)


def matching_jobs(user, prefs=None, channels=None):
    """Open, fresher-friendly jobs that fit the user's major and preferences and that they haven't applied to."""
    prefs = prefs or AutoApplySettings(user=user)
    majors = [m.strip() for m in (prefs.majors or user.major).split(",") if m.strip()]
    qs = (Job.objects.filter(is_active=True, experience_max_years__lte=FRESHER_MAX_YEARS)
          .filter(Q(deadline__isnull=True) | Q(deadline__gte=timezone.localdate()))
          .exclude(applications__user=user).select_related("company"))
    mq = Q(majors="")
    for m in majors:
        mq |= Q(majors__icontains=m)
    qs = qs.filter(mq)
    if prefs.locations:
        lq = Q(remote=True)
        for loc in [x.strip() for x in prefs.locations.split(",") if x.strip()]:
            lq |= Q(location__icontains=loc)
        qs = qs.filter(lq)
    if prefs.remote_only:
        qs = qs.filter(remote=True)
    if prefs.job_types:
        qs = qs.filter(job_type__in=[x.strip() for x in prefs.job_types.split(",") if x.strip()])
    if prefs.min_salary:
        qs = qs.filter(Q(salary_max__isnull=True) | Q(salary_max__gte=prefs.min_salary))
    jobs = list(qs)
    if channels:
        jobs = [j for j in jobs if j.effective_channel() in channels]
    return jobs


def run_auto_apply(user, now=None):
    """Apply to new matching partner/email jobs, up to the user's daily cap. Returns list of (job, app|error)."""
    prefs = getattr(user, "auto_apply", None)
    if not prefs or not prefs.enabled:
        return []
    now = now or timezone.now()
    today = timezone.localtime(now).date()
    used = JobApplication.objects.filter(user=user, auto=True, created_at__date=today).count()
    room = max(0, min(prefs.max_per_day, 20) - used)
    allowed = {c for c in prefs.channels.split(",") if c in ("partner", "email", "ats")}
    results = []
    if room and latest_cv(user):
        for job in matching_jobs(user, prefs, channels=allowed)[:room]:
            try:
                results.append((job, apply(user, job, note=prefs.note, auto=True)))
            except ApplyError as e:
                results.append((job, str(e)))
    prefs.last_run = now
    prefs.save(update_fields=["last_run"])
    return results


# ---------------------------------------------------------------- careers-page importer
FRESHER_RX = re.compile(r"fresher|entry[- ]level|graduate trainee|management trainee|\bmto\b|internship|intern\b|0\s*[-–to]+\s*1\s*year|no experience|trainee", re.I)
SENIOR_RX = re.compile(r"\b([2-9]|1\d)\+?\s*(?:-\s*\d+\s*)?years?\b", re.I)
MAIL_RX = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
TAG_RX = re.compile(r"<[^>]+>")


def _text(html):
    import html as h
    return h.unescape(TAG_RX.sub(" ", html or "")).replace("\xa0", " ").strip()


def postings_from_html(html):
    """Yield schema.org JobPosting dicts from a page's JSON-LD blocks."""
    import json

    for block in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', html, re.S | re.I):
        try:
            data = json.loads(block.strip())
        except json.JSONDecodeError:
            continue
        stack = data if isinstance(data, list) else [data]
        while stack:
            d = stack.pop(0)  # keep page order
            if isinstance(d, dict):
                if d.get("@type") == "JobPosting" or (isinstance(d.get("@type"), list) and "JobPosting" in d["@type"]):
                    yield d
                stack.extend(d.get("@graph", []) if isinstance(d.get("@graph"), list) else [])
            elif isinstance(d, list):
                stack.extend(d)


def posting_to_fields(p):
    desc = _text(p.get("description", ""))
    exp = p.get("experienceRequirements")
    months = None
    if isinstance(exp, dict):
        months = exp.get("monthsOfExperience")
    blob = f"{p.get('title', '')} {desc} {exp if isinstance(exp, str) else ''}"
    years = None
    if months is not None:
        try:
            years = int(float(months) // 12)
        except (TypeError, ValueError):
            years = None
    if years is None:
        m = SENIOR_RX.search(blob)
        years = int(m.group(1)) if m and not FRESHER_RX.search(p.get("title", "")) else 0
    loc = p.get("jobLocation") or {}
    if isinstance(loc, list):
        loc = loc[0] if loc else {}
    addr = loc.get("address", {}) if isinstance(loc, dict) else {}
    city = addr.get("addressLocality") or addr.get("addressRegion") or "Dhaka" if isinstance(addr, dict) else "Dhaka"
    sal = p.get("baseSalary") or {}
    val = sal.get("value", {}) if isinstance(sal, dict) else {}
    etype = p.get("employmentType", "")
    etype = etype[0] if isinstance(etype, list) and etype else etype
    jt = "internship" if "INTERN" in str(etype).upper() or re.search(r"intern", p.get("title", ""), re.I) else \
         "trainee" if re.search(r"trainee|\bmto\b", p.get("title", ""), re.I) else \
         "part_time" if "PART" in str(etype).upper() else "full_time"
    mail = MAIL_RX.search(desc)
    deadline = (p.get("validThrough") or "")[:10] or None
    return {
        "title": (p.get("title") or "").strip()[:160],
        "description": desc[:5000],
        "location": str(city)[:100],
        "remote": p.get("jobLocationType") == "TELECOMMUTE",
        "experience_max_years": years,
        "fresher": years <= FRESHER_MAX_YEARS or bool(FRESHER_RX.search(blob)),
        "salary_min": int(val["minValue"]) if isinstance(val, dict) and val.get("minValue") else None,
        "salary_max": int(val["maxValue"]) if isinstance(val, dict) and val.get("maxValue") else None,
        "job_type": jt,
        "deadline": deadline,
        "apply_url": p.get("url", "") or "",
        "apply_email": mail.group(0) if mail else "",
        "external_id": str((p.get("identifier") or {}).get("value", "") if isinstance(p.get("identifier"), dict) else p.get("identifier") or p.get("url") or p.get("title"))[:200],
        "company_name": ((p.get("hiringOrganization") or {}).get("name") if isinstance(p.get("hiringOrganization"), dict) else None),
    }
