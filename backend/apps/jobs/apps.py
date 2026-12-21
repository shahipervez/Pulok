import os
import sys
from django.apps import AppConfig


class JobsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.jobs"
    verbose_name = "Jobs & auto-apply"

    def ready(self):
        # The importers run only where the site itself is served: `runserver` or a WSGI server (gunicorn). Any other
        # manage.py command (createsuperuser, shell, migrate, test, import_cycle...) must not start them: they would
        # import jobs into whichever database that command points at and print over its prompts.
        if os.path.basename(sys.argv[0]) in ("manage.py", "django-admin") and "runserver" not in sys.argv:
            return
        if "runserver" in sys.argv and os.environ.get("RUN_MAIN") != "true":
            return
        if os.environ.get("VERCEL"):  # serverless: no background threads — Vercel Cron calls /api/cron/daily/ instead
            return
        if os.environ.get("NO_SCHEDULER"):  # cPanel: a cron job runs import_cycle (see tools/cpanel)
            return

        try:
            from . import scheduler
            scheduler.start_scheduler()
        except Exception:
            pass
