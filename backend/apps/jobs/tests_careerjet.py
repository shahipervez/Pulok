from unittest import mock

from django.test import TestCase

from .careerjet import import_careerjet
from .categories import categorize
from .models import Job


def fake(jobs):
    def fetch(url, headers=None, **kw):
        assert headers["Authorization"].startswith("Basic ")
        return 200, {"type": "JOBS", "hits": len(jobs), "pages": 1, "jobs": jobs}
    return fetch


class CareerjetTests(TestCase):
    JOB = {"title": "Medical Promotion Officer", "company": "Acme Pharma Ltd", "date": "Mon, 07 Dec 2026 10:00:00 GMT",
           "description": "Freshers can apply. Graduate in any discipline.", "locations": "Dhaka", "url": "https://jobviewtrack.com/v2/abc"}

    def test_off_without_key(self):
        with mock.patch.dict("os.environ", {"CAREERJET_API_KEY": ""}):
            self.assertIn("CAREERJET_API_KEY", import_careerjet(fetch=fake([]))["error"])

    def test_imports_with_careerjet_link_and_pharma_category(self):
        with mock.patch.dict("os.environ", {"CAREERJET_API_KEY": "k", "CAREERJET_KEYWORDS": "pharmaceutical"}):
            s = import_careerjet(fetch=fake([self.JOB]), sleep=lambda *_: None)
            self.assertEqual(s["created"], 1)
            j = Job.objects.get(external_id__startswith="cj:")
            self.assertEqual(j.apply_url, "https://jobviewtrack.com/v2/abc")
            self.assertEqual(categorize(j), "pharma")
            s = import_careerjet(fetch=fake([]), sleep=lambda *_: None)
            self.assertEqual(s["closed"], 1)
