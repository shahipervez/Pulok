from pathlib import Path
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import ActivityEvent, CodeChange, ErrorLog, PageView, RequestLog


class MonitorTests(TestCase):
    def setUp(self):
        U = get_user_model()
        self.admin = U.objects.create_user(email="adm@example.test", password="x-test-pass-1", full_name="Admin A", is_staff=True)
        self.user = U.objects.create_user(email="u@example.test", password="x-test-pass-1", full_name="User U")
        self.a = APIClient(); self.a.force_authenticate(self.admin)
        self.c = APIClient(); self.c.force_authenticate(self.user)

    def test_activity_records_changes_with_old_and_new(self):
        r = self.c.post("/api/learning/mine/", {"title": "Path", "sections": [{"title": "S", "nodes": [{"id": "sql"}]}]}, format="json")
        rid = r.data["id"]
        self.c.put(f"/api/learning/mine/{rid}/", {"title": "Renamed path"}, format="json")
        ev = ActivityEvent.objects.filter(model="learning.UserRoadmap")
        self.assertEqual(set(ev.values_list("action", flat=True)), {"created", "updated"})
        up = ev.get(action="updated")
        self.assertEqual(up.changes["title"], ["Path", "Renamed path"])
        self.assertEqual(up.actor, self.user)
        self.assertEqual(up.url, f"/learn/my/{rid}")
        feed = self.a.get("/api/monitor/activity/").data
        self.assertTrue(any(e["object"] for e in feed["results"]))
        self.assertEqual(self.c.get("/api/monitor/activity/").status_code, 403)

    def test_secrets_never_recorded(self):
        self.c.post("/api/auth/change-password/", {"old_password": "x", "new_password": "y"}, format="json")
        for e in ActivityEvent.objects.all():
            self.assertFalse(any("pass" in k for k in e.changes))

    def test_request_log_and_traffic(self):
        self.c.get("/api/learning/roadmaps/")
        self.assertTrue(RequestLog.objects.filter(route="/api/learning/roadmaps/", status=200).exists())
        anon = APIClient()
        anon.post("/api/monitor/beacon/", {"events": [{"t": "pv", "path": "/jobs?q=x", "sid": "abc"},
                                                      {"t": "err", "path": "/jobs", "msg": "TypeError: x is undefined", "stack": "at a (b.js:1)"},
                                                      {"t": "err", "path": "/jobs", "msg": "TypeError: x is undefined", "stack": "at a (b.js:1)"}]}, format="json")
        self.assertEqual(PageView.objects.get().path, "/jobs")
        self.assertEqual(ErrorLog.objects.get(side="frontend").count, 2)
        t = self.a.get("/api/monitor/traffic/").data
        self.assertEqual(t["views"], 1)
        self.assertEqual(t["visitors"], 1)
        self.assertGreaterEqual(t["api"], 1)
        errs = self.a.get("/api/monitor/errors/?side=frontend").data
        self.a.post("/api/monitor/errors/", {"id": errs[0]["id"], "resolved": True}, format="json")
        self.assertTrue(ErrorLog.objects.get().resolved)

    def test_code_scan_baseline_then_diff(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            be = Path(d) / "backend"
            (be / "app").mkdir(parents=True)
            (be / "app" / "x.py").write_text("a = 1\n")
            (be / ".env").write_text("SECRET=1\n")
            (be / "keys.py").write_text('API_KEY = "sk-live-123456789"\n')
            with override_settings(BASE_DIR=be):
                first = self.a.post("/api/monitor/code/").data
                self.assertTrue(first["baseline"])
                (be / "app" / "x.py").write_text("a = 2\nb = 3\n")
                (be / "app" / "new.py").write_text("print('hi')\n")
                second = self.a.post("/api/monitor/code/").data
                self.assertEqual((second["modified"], second["added"]), (1, 1))
                ch = CodeChange.objects.get(path="backend/app/x.py")
                self.assertIn("+a = 2", ch.diff)
                self.assertEqual((ch.plus, ch.minus), (2, 1))
                self.assertFalse(CodeChange.objects.filter(path__contains=".env").exists())
                from .models import CodeFile
                self.assertIn("••••", CodeFile.objects.get(path="backend/keys.py").content)
                diff = self.a.get(f"/api/monitor/code/{ch.id}/").data
                self.assertEqual(diff["kind"], "modified")

    def test_quiet_bulk_work(self):
        from .activity import log, quiet
        with quiet():
            self.c.post("/api/learning/mine/", {"title": "Q", "sections": [{"title": "S", "nodes": [{"id": "sql"}]}]}, format="json")
        self.assertFalse(ActivityEvent.objects.filter(model="learning.UserRoadmap").exists())
        log("ran", "jobs.Import", "Job import: 3 new")
        self.assertTrue(ActivityEvent.objects.filter(model="jobs.Import").exists())
