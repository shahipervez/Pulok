"""One full import cycle — what the background scheduler does every hour on a normal server. Used by the
GitHub Actions workflow (.github/workflows/import-jobs.yml) for hosts without background threads (Vercel).

Order: the companies' own career portals and ATS boards first (newest, apply-direct jobs), then the permitted feeds,
government circulars and remote boards, then NextJobz (slow: one page at a time) with the time that is left, then
everyone's autopilot drop, then company upkeep. No step starts once the time budget is spent; one failing source never
stops the others. robots.txt and each source's limits stay respected.
"""
import time

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Import new jobs from company portals and permitted feeds within a time budget."

    def add_arguments(self, parser):
        parser.add_argument("--minutes", type=float, default=20)

    def autopilot(self):
        from apps.autopilot.services import morning_run
        self.stdout.write(f"autopilot: {morning_run()} new matches")

    def handle(self, *args, minutes=20, **opts):
        from apps.jobs import scheduler as s
        from apps.jobs.ats import import_all
        t0, budget = time.monotonic(), minutes * 60
        steps = [("company portals", import_all), ("feeds", s._feeds), ("govt circulars", s._teletalk),
                 ("careerjet", s._careerjet), ("remote boards", s._remote_boards),
                 # a different part of the list on each run (a run every 3 hours, about 38 pages fit)
                 ("nextjobz", lambda: s._nextjobz(stop_at=t0 + budget, start=int(time.time() // 10800) * 35)),
                 ("autopilot", self.autopilot), ("company upkeep", lambda: (s._company_upkeep(), [])[1])]
        total = {"created": 0, "updated": 0, "closed": 0}
        for name, fn in steps:
            if time.monotonic() - t0 > budget and name != "autopilot":  # people's matches are always made
                self.stdout.write(f"time budget spent — skipped {name}")
                continue
            a = time.monotonic()
            try:
                boards = fn() or []
            except Exception as e:  # noqa: BLE001
                self.stdout.write(f"{name}: failed ({str(e)[:160]})")
                continue
            got = {k: sum(b.get(k, 0) for b in boards if isinstance(b, dict)) for k in total}
            for k in total:
                total[k] += got[k]
            if name != "autopilot":
                self.stdout.write(f"{name}: +{got['created']} new, {got['updated']} updated, {got['closed']} closed ({time.monotonic() - a:.0f}s)")
        s._monitor_log({**total, "boards": []}, "Scheduled job import (GitHub Actions)")
        self.stdout.write(f"done in {time.monotonic() - t0:.0f}s — {total}")
