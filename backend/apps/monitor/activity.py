"""Activity capture: who changed what.

A middleware keeps the current request in a thread-local, so model signals know the person behind a save. Only
changes made through a request (the website, the API, Django admin) are recorded one by one; background jobs such as
the job importer call `log()` once with a summary instead of flooding the feed. Secrets and private chats are never
recorded.
"""
import hashlib
import re
import threading
import time
import traceback
from collections import deque

from django.core.signals import got_request_exception
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

_local = threading.local()

SKIP_MODELS = {  # noise, private content, or the monitor itself
    "monitor.ActivityEvent", "monitor.RequestLog", "monitor.PageView", "monitor.ErrorLog", "monitor.CodeFile", "monitor.CodeChange",
    "network.Message", "career.CoachMessage", "autopilot.Pitch", "autopilot.PageOpen", "assessments.IntegrityEvent", "assessments.WebcamSnapshot",
    "interviews.InterviewTurn", "career.PracticeAttempt", "sessions.Session", "admin.LogEntry", "contenttypes.ContentType",
    "token_blacklist.OutstandingToken", "token_blacklist.BlacklistedToken", "learning.RoadmapProgress", "network.PostLike",
}
SECRET = re.compile(r"pass|token|secret|key|otp|code_hash|signature", re.I)
SKIP_FIELDS = {"last_login", "updated", "updated_at", "modified", "last_seen", "current", "question_served_at"}


def link(obj):
    """Where this object shows on the website (relative URL), or ''."""
    m = f"{obj._meta.app_label}.{obj.__class__.__name__}"
    try:
        return {
            "jobs.Job": lambda o: f"/jobs/{o.pk}",
            "jobs.Company": lambda o: f"/jobs?company={o.slug}" if o.slug else "",
            "jobs.JobApplication": lambda o: "/applications",
            "cv.CVAnalysis": lambda o: "/admin-panel?tab=cvs",
            "accounts.User": lambda o: "/admin-panel?tab=users",
            "console.SiteSettings": lambda o: "/",
            "console.EmployerProfile": lambda o: "/admin-panel?tab=employers",
            "learning.UserRoadmap": lambda o: f"/learn/my/{o.pk}",
            "assessments.SkillAttempt": lambda o: f"/assessments/r/{o.code}" if o.submitted_at else "",
            "certifications.Certificate": lambda o: f"/verify/{o.code}",
            "stories.SuccessStory": lambda o: "/stories",
            "programs.Program": lambda o: "/programs",
            "startups.Pitch": lambda o: "/startup",
            "network.Post": lambda o: "/network",
            "portfolio.Portfolio": lambda o: f"/u/{o.slug}" if getattr(o, "slug", "") else "/portfolio",
        }.get(m, lambda o: "")(obj)
    except Exception:  # noqa: BLE001 — a link is a nicety, never a failure
        return ""


def current_request():
    if getattr(_local, "quiet", 0):
        return None  # inside a bulk operation: per-object events are suppressed, the caller logs one summary
    return getattr(_local, "request", None)


class quiet:
    """with quiet(): … — bulk work (job imports) records one summary event instead of thousands."""

    def __enter__(self):
        _local.quiet = getattr(_local, "quiet", 0) + 1

    def __exit__(self, *exc):
        _local.quiet -= 1
        return False


def request_user():
    req = getattr(_local, "request", None)
    return _actor(req) if req else None


def _actor(req):
    u = getattr(req, "user", None)
    return u if u is not None and getattr(u, "is_authenticated", False) else None


def _label(u):
    if not u:
        return "Visitor"
    return (getattr(u, "full_name", "") or "").strip() or getattr(u, "email", "") or f"User {u.pk}"


def _short(v):
    if v is None:
        return None
    s = str(v)
    return s if len(s) <= 160 else s[:157] + "…"


def _fields(obj):
    out = {}
    for f in obj._meta.concrete_fields:
        if f.name in SKIP_FIELDS or SECRET.search(f.name):
            continue
        out[f.name] = getattr(obj, f.attname, None)
    return out


def log(action, model, obj_repr="", changes=None, url="", actor=None, object_id="", source="system"):
    """Record one event by hand (e.g. 'ran the job importer: 120 new jobs')."""
    from .models import ActivityEvent
    try:
        ActivityEvent.objects.create(actor=actor, actor_label=_label(actor) if actor else "System", action=action, model=model,
                                     object_id=str(object_id)[:40], object_repr=str(obj_repr)[:200], changes=changes or {},
                                     url=url[:300], source=source)
    except Exception:  # noqa: BLE001 — monitoring must never break the action it watches
        pass


def _key(sender):
    return f"{sender._meta.app_label}.{sender.__name__}"


@receiver(pre_save)
def _remember_old(sender, instance, raw=False, **kw):
    if raw or not current_request() or _key(sender) in SKIP_MODELS or not instance.pk:
        return
    try:
        old = sender._default_manager.filter(pk=instance.pk).first()
        instance._monitor_old = _fields(old) if old else None
    except Exception:  # noqa: BLE001
        instance._monitor_old = None


@receiver(post_save)
def _saved(sender, instance, created, raw=False, **kw):
    req = current_request()
    key = _key(sender)
    if raw or not req or key in SKIP_MODELS:
        return
    new = _fields(instance)
    if created:
        changes = {}
    else:
        old = getattr(instance, "_monitor_old", None) or {}
        changes = {k: [_short(old.get(k)), _short(v)] for k, v in new.items() if k in old and old.get(k) != v}
        if not changes:
            return  # a save that changed nothing worth showing
    u = _actor(req)
    log("created" if created else "updated", key, str(instance)[:200], changes, link(instance), u, instance.pk,
        "django-admin" if req.path.startswith("/admin/") else "site")


@receiver(post_delete)
def _deleted(sender, instance, **kw):
    req = current_request()
    key = _key(sender)
    if not req or key in SKIP_MODELS:
        return
    u = _actor(req)
    log("deleted", key, str(instance)[:200], {}, "", u, instance.pk, "django-admin" if req.path.startswith("/admin/") else "site")


def record_error(side, message, detail="", path=""):
    from django.db.models import F

    from .models import ErrorLog
    message = (message or "Error").strip()[:500]
    # group by the message without numbers/ids + the top of the stack
    top = "\n".join((detail or "").strip().splitlines()[-3:])
    norm_msg = re.sub(r"[0-9a-f]{6,}|\d+", "#", message)
    norm_top = re.sub(r"\d+", "#", top)
    fp = hashlib.sha1(f"{side}|{norm_msg}|{norm_top}".encode()).hexdigest()
    try:
        n = ErrorLog.objects.filter(side=side, fingerprint=fp).update(count=F("count") + 1, detail=(detail or "")[:8000],
                                                                    path=path[:300], resolved=False)
        if not n:
            ErrorLog.objects.create(side=side, fingerprint=fp, message=message, detail=(detail or "")[:8000], path=path[:300])
    except Exception:  # noqa: BLE001
        pass


@receiver(got_request_exception)
def _crashed(sender, request=None, **kw):
    import sys
    exc = sys.exc_info()[1]
    record_error("backend", f"{type(exc).__name__}: {exc}" if exc else "Server error", traceback.format_exc(),
                 getattr(request, "path", ""))


ID_RX = re.compile(r"/(?:\d+|[0-9a-f]{8}-[0-9a-f-]{27,}|[A-Za-z0-9_-]{12,})(?=/|$)")
_count = {"n": 0}
_pending = deque(maxlen=2000)  # visits not written yet
_flushed = {"at": 0.0}


def flush(force=False):
    """Write waiting visits: at once by default; with REQUEST_LOG_BATCH, when that many wait or 20 seconds passed."""
    from django.conf import settings
    from django.db import connection

    from .models import RequestLog
    batch = getattr(settings, "REQUEST_LOG_BATCH", 1)
    now = time.monotonic()
    if not _pending or not (force or len(_pending) >= batch or now - _flushed["at"] > 20):
        return
    _flushed["at"] = now
    rows = []
    while _pending:
        try:
            rows.append(_pending.popleft())
        except IndexError:  # another thread took the last one
            break
    hurry = batch > 1 and connection.vendor == "sqlite"  # a job import may hold the database: don't make the visitor wait
    try:
        if hurry:
            with connection.cursor() as c:
                c.execute("PRAGMA busy_timeout=150")
        RequestLog.objects.bulk_create(rows)
    except Exception:  # noqa: BLE001 — busy: try again with the next batch
        if batch > 1:
            _pending.extendleft(reversed(rows))
    finally:
        if hurry:
            wait = int(settings.DATABASES["default"].get("OPTIONS", {}).get("timeout", 5) * 1000)
            with connection.cursor() as c:
                c.execute(f"PRAGMA busy_timeout={wait}")


class MonitorMiddleware:
    """Keeps the request for the signals above and logs every /api/ call (method, route, status, time)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        _local.request = request
        t0 = time.perf_counter()
        try:
            response = self.get_response(request)
        finally:
            _local.request = None
        path = request.path
        if path.startswith("/api/") and not path.startswith("/api/monitor/"):
            ms = int((time.perf_counter() - t0) * 1000)
            try:
                from .models import RequestLog
                who = _actor(request)
                _pending.append(RequestLog(created=timezone.now(), method=request.method[:8], path=path[:300],
                                           route=ID_RX.sub("/:id", path)[:200], status=response.status_code, ms=ms,
                                           user_id=who.pk if who else None))
                flush()
                _count["n"] += 1
                if _count["n"] % 500 == 0:
                    prune()
            except Exception:  # noqa: BLE001
                pass
        return response


def prune(days=14, keep=60000):
    """Keep the logs small: two weeks and at most `keep` rows each."""
    from datetime import timedelta

    from .models import PageView, RequestLog
    cut = timezone.now() - timedelta(days=days)
    for M in (RequestLog, PageView):
        M.objects.filter(created__lt=cut).delete()
        last = M.objects.order_by("-id").values_list("id", flat=True)[keep:keep + 1]
        if last:
            M.objects.filter(id__lte=last[0]).delete()
