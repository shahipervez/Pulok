from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User


class EdgeCacheTests(TestCase):
    def test_public_answers_are_cached_at_the_edge(self):
        r = APIClient().get("/api/jobs/categories/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("s-maxage=300", r["Cache-Control"])

    def test_logged_in_answers_are_never_cached(self):
        u = User.objects.create_user(email="c@x.test", password="pw-12345678", full_name="C")
        c = APIClient()
        r = c.post("/api/auth/login/", {"email": "c@x.test", "password": "pw-12345678"}, format="json")
        token = r.json().get("access")
        r = c.get("/api/jobs/categories/", HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertNotIn("s-maxage", r.get("Cache-Control", ""))

    def test_personal_paths_are_not_cached(self):
        r = APIClient().get("/api/autopilot/pilot/")
        self.assertNotIn("s-maxage", r.get("Cache-Control", ""))
