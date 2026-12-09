from django.core.management.base import BaseCommand

from apps.jobs.careerjet import import_careerjet


class Command(BaseCommand):
    help = "Import Bangladesh jobs from Careerjet's publisher API (needs CAREERJET_API_KEY)."

    def handle(self, *args, **o):
        self.stdout.write(str(import_careerjet()))
