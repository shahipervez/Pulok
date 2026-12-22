"""What happened to an application after it was sent.

The email to HR has a link to the application's own page (/a/<token>) and a small picture. Opening the page counts as
"viewed"; loading the picture counts as "email opened". The email says so in plain words. Each is stored once, as an
ActivityEvent. A mail program that blocks pictures shows nothing here, so "not seen yet" never means "ignored".
"""
import logging
from datetime import timedelta
from html import escape

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.utils import timezone

from apps.core.mail import can_send, real_email
from apps.monitor.models import ActivityEvent

log = logging.getLogger(__name__)
SALT = "job-application"
LINK_DAYS = 180
MODEL = "jobs.JobApplication"
OPENED, VIEWED = "email opened", "recruiter viewed"
SEEN_STATUS = {"shortlisted", "interview", "rejected", "hired"}


def token(app):
    return signing.Signer(salt=SALT).sign(str(app.pk)).replace(":", "-", 1)


def from_token(tok):
    """The application a link belongs to, or None (wrong, too old, or withdrawn)."""
    from .models import JobApplication
    try:
        pk = signing.Signer(salt=SALT).unsign(str(tok)[:120].replace("-", ":", 1))
    except signing.BadSignature:
        return None
    return (JobApplication.objects.select_related("user", "job__company", "cv").exclude(status="withdrawn")
            .filter(pk=pk, created_at__gte=timezone.now() - timedelta(days=LINK_DAYS)).first())


def link(app):
    return f"{settings.SITE_URL.rstrip('/')}/a/{token(app)}"


def record(app, action):
    """Store the first time only. The applicant gets one email when a recruiter views the application."""
    if not cache.add(f"seen-{action.replace(' ', '-')}-{app.pk}", 1, 3600):
        return False
    if ActivityEvent.objects.filter(model=MODEL, object_id=str(app.pk), action=action).exists():
        return False
    ActivityEvent.objects.create(action=action, model=MODEL, object_id=str(app.pk), object_repr=str(app.job)[:200],
                                 actor_label="Recruiter", url="/applications", source="site")
    if action == VIEWED:
        tell(app.user, f"{app.job.company.name} viewed your application",
             f"Good news: {app.job.company.name} opened your application for {app.job.title}.",
             ["This is a good time to prepare. If you hear nothing within a week, a short and polite follow-up is fine."])
    return True


def seen(apps):
    """{application id: {"opened_at", "viewed_at"}} for many applications with one query."""
    out = {}
    rows = ActivityEvent.objects.filter(model=MODEL, action__in=[OPENED, VIEWED], object_id__in=[str(a.pk) for a in apps])
    for e in rows.order_by("-created"):
        out.setdefault(int(e.object_id), {})["opened_at" if e.action == OPENED else "viewed_at"] = e.created
    return out


def stage(app, marks):
    """failed · todo · sent · opened · viewed · decided: how far this application got."""
    if app.status in ("failed", "withdrawn"):
        return app.status
    if app.status == "needs_action":
        return "todo"
    if app.status in SEEN_STATUS:
        return "decided"
    if app.channel in ("portal", "ats"):
        return "sent"
    return "viewed" if marks.get("viewed_at") else "opened" if marks.get("opened_at") else "sent"


def page(paragraphs, button=None, footer="", picture=""):
    """One simple email layout that every mail program can show."""
    p = "".join(f'<p style="margin:0 0 14px;line-height:1.6">{escape(x).replace(chr(10), "<br>")}</p>' for x in paragraphs if x.strip())
    b = (f'<p style="margin:22px 0"><a href="{escape(button[1])}" style="background:#17132B;color:#FFC23D;text-decoration:none;'
         f'font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">{escape(button[0])}</a></p>') if button else ""
    img = f'<img src="{escape(picture)}" width="1" height="1" alt="">' if picture else ""
    return (f'<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1B1830;max-width:620px">{p}{b}'
            f'<p style="font-size:12px;color:#77738A;border-top:1px solid #E6E2F0;padding-top:12px">{escape(footer)}</p>{img}</div>')


def tell(user, subject, first, more=()):
    """An email in English to the applicant. Never breaks the action that caused it."""
    to = real_email(user)
    if not to or not can_send():
        return False
    where = f"{settings.SITE_URL}/applications"
    paras = [f"Hi {user.full_name or 'there'},", first, *more]
    foot = "You get this because you applied for a job on Sonarhorin."
    try:
        m = EmailMultiAlternatives(" ".join(subject.split()), "\n\n".join([*paras, f"Track your application: {where}", foot]),
                                   settings.DEFAULT_FROM_EMAIL, [to])
        m.attach_alternative(page(paras, ("Track my application", where), foot), "text/html")
        m.send(fail_silently=False)
        return True
    except Exception as exc:  # noqa: BLE001
        log.warning("applicant email failed: %r", exc)
        return False


def catch_up(user):
    """One email listing the applications already sent, for someone who has just added their address."""
    from .models import JobApplication
    apps = list(JobApplication.objects.filter(user=user, sent_at__isnull=False).exclude(status__in=("failed", "withdrawn"))
                .select_related("job__company").order_by("-sent_at")[:10])
    if not apps:
        return False
    n = len(apps)
    return tell(user, f"Your {'latest applications' if n > 1 else 'application'} on Sonarhorin",
                "Your email address is now on your Sonarhorin account. " + ("These applications were" if n > 1 else "This application was") + " already sent:",
                [f"{a.job.title} at {a.job.company.name}, {timezone.localtime(a.sent_at):%d %B %Y}" for a in apps]
                + ["From now on we email you when an application is sent and when a recruiter first views it."])


def confirm(app):
    """'Your application was sent', right after it was."""
    job, co = app.job, app.job.company.name
    how = {"email": f"We emailed it to {co}'s hiring team with your CV attached.",
           "partner": f"It is now in {co}'s applicant list on Sonarhorin.",
           "ats": f"It is now in {co}'s own hiring system.",
           "portal": f"You submitted it on {co}'s careers page."}[app.channel]
    track = "" if app.channel in ("portal", "ats") else "My applications shows when the recruiter opens it, and we email you the first time they view it."
    return tell(app.user, f"Application sent: {job.title} at {co}",
                f"Your application for {job.title} at {co} was sent on {timezone.localtime(app.sent_at or timezone.now()):%d %B %Y, %I:%M %p}.",
                [how, track])
