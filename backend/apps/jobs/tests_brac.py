from unittest import mock

from django.test import SimpleTestCase

from . import ats as A


class BracFetcherTests(SimpleTestCase):
    ROW = {"id": "9", "status": "Live", "is_external_job": "True", "job_title": "Programme Officer", "slug": "programme-officer",
           "job_purpose": "<p>Run field work.</p>", "key_responsibilities": "<ul><li>Visit branches</li></ul>",
           "education_details": "Bachelor's degree", "required_skills": "<ul><li>MS Excel</li></ul>", "job_location_details": "Sylhet",
           "application_deadline": "2099-01-05 00:00:00", "published_date": "2026-12-01 00:00:00", "is_intern": "False", "employee_type": "REGULAR"}

    def test_reads_every_part_and_links_to_brac(self):
        with mock.patch.object(A, "http", return_value=(200, {"results": [self.ROW, {**self.ROW, "id": "10", "is_external_job": "False"}], "next": None})):
            out = A.fetch_brac("")
        self.assertEqual(len(out), 1)  # internal-only posts are skipped
        j = out[0]
        self.assertEqual(j["external_id"], "br:9")
        self.assertEqual(j["location"], "Sylhet, Bangladesh")
        self.assertIn("Key responsibilities:", j["description"])
        self.assertIn("Required skills:", j["description"])
        self.assertEqual(j["apply_url"], "https://careers.brac.net/jobs/programme-officer-9?bulk=false")
        self.assertEqual(str(j["deadline"]), "2099-01-05")
