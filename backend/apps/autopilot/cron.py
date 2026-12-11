"""Daily job for hosts without background threads (Vercel Cron calls GET /api/cron/daily/ with
Authorization: Bearer <CRON_SECRET>). It does what the background scheduler does elsewhere, inside a time box:
  1. every active autopilot gets today's drop
  2. refresh the companies whose job boards were checked longest ago, until the time is up
"""
import hmac
import os
import time

from django.http import JsonResponse
from django.views.decorators.http import require_GET

BUDGET_SECONDS = 45


@require_GET
def daily(request):
    secret = os.getenv("CRON_SECRET", "")
    given = request.headers.get("Authorization", "")
    if not secret or not hmac.compare_digest(given, f"Bearer {secret}"):
        return JsonResponse({"detail": "Not allowed."}, status=401)
    t0 = time.monotonic()
    from .services import morning_run
    out = {"drops": morning_run(), "companies": 0, "created": 0}
    try:
        from django.db.models import F

        from apps.jobs.ats import SUPPORTED, import_company
        from apps.jobs.models import Company
        qs = (Company.objects.filter(auto_import=True, ats__in=SUPPORTED).exclude(ats="careerpage", careers_url="", website="")
              .order_by(F("last_imported_at").asc(nulls_first=True))[:40])
        for c in qs:
            if time.monotonic() - t0 > BUDGET_SECONDS:
                break
            try:
                r = import_company(c)
                out["companies"] += 1
                out["created"] += r.get("created", 0)
            except Exception:  # one broken site never stops the run
                continue
    except Exception as e:  # noqa: BLE001
        out["error"] = str(e)[:200]
    out["seconds"] = round(time.monotonic() - t0, 1)
    return JsonResponse(out)
