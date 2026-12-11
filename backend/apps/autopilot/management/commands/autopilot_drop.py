from django.core.management.base import BaseCommand

from apps.autopilot.services import morning_run


class Command(BaseCommand):
    help = "Run today's autopilot drop for every active profile (the background scheduler does this after 7 am)."

    def handle(self, *args, **opts):
        self.stdout.write(f"{morning_run()} new matches.")
