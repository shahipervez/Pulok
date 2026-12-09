import re
from collections import Counter, defaultdict
from datetime import timedelta

from django.db.models import Avg, Count, Q
from django.db.models.functions import TruncHour
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.console.permissions import IsStaff

from . import code
from .activity import _actor, record_error
from .models import ActivityEvent, CodeChange, ErrorLog, PageView, RequestLog

PAGE = 50


def _ev(e):
    return {"id": e.id, "at": e.created, "actor": e.actor_label or "System", "actor_id": e.actor_id, "action": e.action, "model": e.model,
            "object_id": e.object_id, "object": e.object_repr, "changes": e.changes, "url": e.url, "source": e.source}


class Activity(APIView):
    """GET ?q=&model=&action=&since_id=&page= → newest first. `since_id` returns only newer events (live polling)."""
    permission_classes = [IsStaff]

    def get(self, request):
        qs = ActivityEvent.objects.all()
        p = request.query_params
        if p.get("q"):
            q = p["q"].strip()
            qs = qs.filter(Q(object_repr__icontains=q) | Q(actor_label__icontains=q) | Q(model__icontains=q))
        if p.get("model"):
            qs = qs.filter(model=p["model"])
        if p.get("action"):
            qs = qs.filter(action=p["action"])
        if p.get("since_id", "").isdigit():
            return Response({"results": [_ev(e) for e in qs.filter(id__gt=int(p["since_id"]))[:PAGE]]})
        page = max(1, int(p.get("page", 1)) if str(p.get("page", "1")).isdigit() else 1)
        total = qs.count()
        models = list(ActivityEvent.objects.values_list("model", flat=True).distinct().order_by("model"))
        return Response({"total": total, "page": page, "pages": max(1, -(-total // PAGE)), "models": models,
                         "results": [_ev(e) for e in qs[(page - 1) * PAGE: page * PAGE]]})


def _p95(values):
    if not values:
        return None
    v = sorted(values)
    return v[min(len(v) - 1, int(len(v) * 0.95))]


class Traffic(APIView):
    """GET ?hours=24|168 → page views, visitors, top pages, API volume, speed, slowest endpoints, status mix."""
    permission_classes = [IsStaff]

    def get(self, request):
        hours = 168 if request.query_params.get("hours") == "168" else 24
        since = timezone.now() - timedelta(hours=hours)
        pv = PageView.objects.filter(created__gte=since)
        rq = RequestLog.objects.filter(created__gte=since)
        ms = list(rq.values_list("ms", flat=True)[:50000])
        by_route = defaultdict(list)
        for route, m in rq.values_list("route", "ms")[:50000]:
            by_route[route].append(m)
        slow = sorted(({"route": r, "count": len(v), "avg": round(sum(v) / len(v)), "p95": _p95(v)} for r, v in by_route.items() if len(v) >= 2),
                      key=lambda x: -x["avg"])[:8]
        busiest = sorted(({"route": r, "count": len(v), "avg": round(sum(v) / len(v))} for r, v in by_route.items()), key=lambda x: -x["count"])[:8]
        status = Counter()
        for s in rq.values_list("status", flat=True)[:50000]:
            status[f"{s // 100}xx"] += 1
        series = defaultdict(lambda: {"views": 0, "api": 0, "errors": 0})
        start = timezone.localtime(since).replace(minute=0, second=0, microsecond=0)  # same zone as TruncHour
        for k in range(hours + 1):  # every hour gets a bar, even quiet ones
            series[(start + timedelta(hours=k)).isoformat()]
        for row in pv.annotate(h=TruncHour("created")).values("h").annotate(n=Count("id")):
            series[row["h"].isoformat()]["views"] = row["n"]
        for row in rq.annotate(h=TruncHour("created")).values("h").annotate(n=Count("id"), e=Count("id", filter=Q(status__gte=500))):
            series[row["h"].isoformat()]["api"] = row["n"]
            series[row["h"].isoformat()]["errors"] = row["e"]
        return Response({
            "hours": hours,
            "views": pv.count(), "visitors": pv.values("sid").distinct().count(),
            "signed_in": pv.exclude(user=None).values("user").distinct().count(),
            "top_pages": [{"path": r["path"], "n": r["n"]} for r in pv.values("path").annotate(n=Count("id")).order_by("-n")[:10]],
            "api": len(ms), "avg_ms": round(sum(ms) / len(ms)) if ms else None, "p95_ms": _p95(ms),
            "status": dict(status), "slow": slow, "busiest": busiest,
            "series": [{"at": k, **v} for k, v in sorted(series.items())],
            "errors_open": ErrorLog.objects.filter(resolved=False).count(),
        })


class Errors(APIView):
    """GET ?side=backend|frontend&resolved=0|1 → grouped errors. POST {id, resolved} → mark."""
    permission_classes = [IsStaff]

    def get(self, request):
        qs = ErrorLog.objects.all()
        side = request.query_params.get("side")
        if side in ("backend", "frontend"):
            qs = qs.filter(side=side)
        qs = qs.filter(resolved=request.query_params.get("resolved") == "1")
        return Response([{"id": e.id, "side": e.side, "message": e.message, "detail": e.detail, "path": e.path, "count": e.count,
                          "first_seen": e.first_seen, "last_seen": e.last_seen, "resolved": e.resolved} for e in qs[:100]])

    def post(self, request):
        e = get_object_or_404(ErrorLog, pk=request.data.get("id"))
        e.resolved = bool(request.data.get("resolved", True))
        e.save(update_fields=["resolved"])
        return Response({"id": e.id, "resolved": e.resolved})


class Code(APIView):
    """GET ?side=&q=&page= → code changes (scans first when the last scan is older than 20 s). POST → scan now."""
    permission_classes = [IsStaff]

    def get(self, request):
        last = CodeChange.objects.order_by("-created").values_list("created", flat=True).first()
        from .models import CodeFile
        stale = not CodeFile.objects.exists() or not CodeFile.objects.filter(updated__gte=timezone.now() - timedelta(seconds=20)).exists()
        scanned = code.scan() if stale and request.query_params.get("scan", "1") == "1" else None
        qs = CodeChange.objects.all()
        p = request.query_params
        if p.get("side") in ("backend", "frontend"):
            qs = qs.filter(side=p["side"])
        if p.get("q"):
            qs = qs.filter(path__icontains=p["q"].strip())
        page = int(p["page"]) if str(p.get("page", "")).isdigit() and int(p["page"]) > 0 else 1
        total = qs.count()
        rows = [{"id": c.id, "at": c.created, "scan": c.scan, "path": c.path, "side": c.side, "kind": c.kind, "plus": c.plus, "minus": c.minus}
                for c in qs[(page - 1) * PAGE: page * PAGE]]
        return Response({"total": total, "page": page, "pages": max(1, -(-total // PAGE)), "results": rows, "scanned": scanned,
                         "last_change": last, "files": CodeFile.objects.count(),
                         "by_side": dict(CodeChange.objects.values_list("side").annotate(n=Count("id")).values_list("side", "n"))})

    def post(self, request):
        return Response(code.scan())


class CodeDiff(APIView):
    permission_classes = [IsStaff]

    def get(self, request, pk):
        c = get_object_or_404(CodeChange, pk=pk)
        return Response({"id": c.id, "path": c.path, "side": c.side, "kind": c.kind, "at": c.created, "diff": c.diff, "plus": c.plus, "minus": c.minus})


class BeaconThrottle(AnonRateThrottle):
    rate = "240/hour"


class Beacon(APIView):
    """The website reports page views and JavaScript errors here: POST {events: [{t: pv|err, path, msg?, stack?, sid}]}.
    Nothing personal is sent; `sid` is a random id per browser tab."""
    permission_classes = [AllowAny]
    throttle_classes = [BeaconThrottle]
    authentication_classes = []  # anonymous beacon — the signed-in user (if any) comes from a header-less lookup below

    def post(self, request):
        from rest_framework_simplejwt.authentication import JWTAuthentication
        user = None
        try:
            res = JWTAuthentication().authenticate(request)
            user = res[0] if res else None
        except Exception:  # noqa: BLE001 — an expired token just means "visitor"
            user = None
        events = request.data.get("events") if isinstance(request.data.get("events"), list) else []
        views = []
        for ev in events[:20]:
            if not isinstance(ev, dict):
                continue
            path = re.sub(r"[?#].*$", "", str(ev.get("path", "")))[:300] or "/"
            sid = re.sub(r"[^A-Za-z0-9_-]", "", str(ev.get("sid", "")))[:40]
            if ev.get("t") == "pv":
                views.append(PageView(path=path, sid=sid, user=user))
            elif ev.get("t") == "err":
                record_error("frontend", str(ev.get("msg", "Script error"))[:500], str(ev.get("stack", ""))[:6000], path)
        if views:
            PageView.objects.bulk_create(views)
        return Response(status=204)
