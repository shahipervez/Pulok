import datetime as dt

from django.core import mail
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.jobs.models import Company, Job

from . import services as S
from .models import Match, PageOpen, Pilot


def job(company, title, **kw):
    kw.setdefault("description", "We need React, SQL and Git. " * 20)
    kw.setdefault("posted_at", timezone.now())
    return Job.objects.create(company=company, title=title, **kw)


class AutopilotTests(TestCase):
    def setUp(self):
        self.u = User.objects.create_user(email="a@x.test", password="pw-12345678", full_name="Rafi Ahmed", major="CSE",
                                          university="IUBAT", graduation_year=2026, skills="React, SQL, Git, Python")
        self.c = APIClient(); self.c.force_authenticate(self.u)
        co = Company.objects.create(name="Acme Soft", city="Dhaka")
        self.j1 = job(co, "Software Engineer", location="Dhaka", experience_max_years=0, apply_email="hr@acme.test")
        self.j2 = job(co, "Software Engineer", location="Sylhet")
        self.j3 = job(co, "Accounts Officer", location="Dhaka", description="Tally and accounting.")
        self.j4 = job(co, "Software Engineer (old)", location="Dhaka", posted_at=timezone.now() - dt.timedelta(days=40))
        self.scam = job(co, "Web Developer", location="Dhaka", description="Pay a registration fee of 500 tk by bKash to join.")

    def setup_pilot(self, **kw):
        body = {"roles": ["Software Engineer", "Web Developer"], "categories": ["it"], "locations": ["Dhaka"], **kw}
        r = self.c.put("/api/autopilot/pilot/", body, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def test_needs_role_or_field(self):
        self.assertEqual(self.c.put("/api/autopilot/pilot/", {"roles": [], "categories": []}, format="json").status_code, 400)

    def test_free_run_does_not_save(self):
        r = self.c.post("/api/autopilot/preview/", {"roles": ["Software Engineer"], "locations": ["Dhaka"]}, format="json").json()
        self.assertGreaterEqual(r["count"], 1)
        self.assertFalse(Pilot.objects.exists())

    def test_first_save_makes_the_drop_with_rules(self):
        self.setup_pilot()
        ids = set(Match.objects.values_list("job_id", flat=True))
        self.assertIn(self.j1.id, ids)
        self.assertNotIn(self.j2.id, ids)   # wrong city
        self.assertNotIn(self.j3.id, ids)   # wrong role and field
        self.assertNotIn(self.j4.id, ids)   # too old
        self.assertTrue(Match.objects.get(job=self.scam).caution)  # flagged, not hidden

    def test_flight_plan_ticks_what_really_happened(self):
        self.setup_pilot()
        plan = self.c.get("/api/autopilot/plan/").json()
        steps = {s["k"]: s for s in plan["steps"]}
        self.assertEqual((steps["apply"]["n"], steps["apply"]["done"], steps["apply"]["job"]), (0, False, self.j1.id))  # never the scam
        self.assertFalse(steps["tailor"]["done"])
        self.assertNotIn("follow", steps)
        q = self.c.post("/api/autopilot/prepare/").json()["queue"]
        self.assertNotIn(Match.objects.get(job=self.scam).id, q)
        m = Match.objects.get(job=self.j1)
        self.assertEqual(q[0], m.id)
        self.c.post(f"/api/autopilot/matches/{m.id}/sent/")
        pt = Match.objects.get(pk=m.id).pitch
        pt.followups[0]["due"] = (timezone.localdate() - dt.timedelta(days=1)).isoformat()
        pt.save()
        plan = self.c.get("/api/autopilot/plan/").json()
        steps = {s["k"]: s for s in plan["steps"]}
        self.assertEqual(steps["apply"]["n"], 1)
        self.assertEqual((steps["follow"]["goal"], steps["follow"]["done"]), (1, False))
        self.assertEqual(dict(plan["funnel"])["sent"], 1)
        self.c.post(f"/api/autopilot/matches/{m.id}/followups/{pt.followups[0]['day']}/sent/")
        steps = {s["k"]: s for s in self.c.get("/api/autopilot/plan/").json()["steps"]}
        self.assertTrue(steps["follow"]["done"])

    def test_plan_is_private(self):
        self.assertEqual(APIClient().get("/api/autopilot/plan/").status_code, 401)
        self.assertEqual(self.c.get("/api/autopilot/plan/").status_code, 404)  # no autopilot set up yet

    def test_email_is_true_and_short(self):
        self.setup_pilot(pitch="I built a bus-ticket app used by my campus.")
        m = Match.objects.get(job=self.j1)
        b = m.pitch.body
        self.assertEqual(m.pitch.to_email, "hr@acme.test")
        self.assertIn("Rafi Ahmed", b); self.assertIn("React", b); self.assertIn("bus-ticket", b)
        self.assertNotIn("Python", b)         # not asked for in the posting → not claimed
        self.assertIn(f"/p/{m.pilot.slug}?r={m.pitch.token}", b)
        self.assertLess(len(b.split()), 130)

    def test_rewrite_in_bangla_and_edit(self):
        self.setup_pilot()
        m = Match.objects.get(job=self.j1)
        r = self.c.post(f"/api/autopilot/matches/{m.id}/pitch/", {"lang": "bn", "tone": "formal", "to_name": "Nusrat Jahan"}, format="json").json()
        self.assertIn("প্রিয় Nusrat", r["pitch"]["body"])
        self.assertEqual(self.c.patch(f"/api/autopilot/matches/{m.id}/pitch/", {"to_email": "nope"}, format="json").status_code, 400)
        r = self.c.patch(f"/api/autopilot/matches/{m.id}/pitch/", {"to_email": "nusrat@acme.test"}, format="json").json()
        self.assertEqual(r["pitch"]["contact_kind"], "manual")
        self.assertIn("mail.google.com", r["pitch"]["compose"]["gmail"])

    def test_sent_followups_and_reply_stops_them(self):
        self.setup_pilot()
        m = Match.objects.get(job=self.j1)
        r = self.c.post(f"/api/autopilot/matches/{m.id}/sent/").json()
        self.assertEqual(r["status"], "sent")
        self.assertEqual([f["day"] for f in r["pitch"]["followups"]], [3, 5, 7])
        self.assertEqual(len(self.c.get("/api/autopilot/followups/").json()), 1)
        self.c.patch(f"/api/autopilot/matches/{m.id}/", {"status": "replied"}, format="json")
        self.assertEqual(self.c.get("/api/autopilot/followups/").json(), [])
        st = self.c.get("/api/autopilot/stats/").json()
        self.assertEqual((st["sent"], st["heard"], st["reply_rate"], st["streak"]), (1, 1, 100, 1))

    def test_page_open_alerts_once(self):
        p = self.setup_pilot()
        m = Match.objects.get(job=self.j1)
        anon = APIClient()
        url = f"/api/autopilot/page/{p['slug']}/?r={m.pitch.token}"
        r = anon.get(url)
        self.assertEqual(r.json()["name"], "Rafi Ahmed")
        anon.get(url)  # a refresh within half an hour is not a new open
        self.assertEqual(PageOpen.objects.count(), 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Acme Soft", mail.outbox[0].subject)
        opens = self.c.get("/api/autopilot/opens/").json()
        self.assertEqual(opens[0]["company"], "Acme Soft")
        self.assertEqual(self.c.get("/api/autopilot/stats/").json()["unseen_opens"], 0)

    def test_page_off_is_hidden(self):
        p = self.setup_pilot(page_on=False)
        self.assertEqual(APIClient().get(f"/api/autopilot/page/{p['slug']}/").status_code, 404)

    def test_other_users_cannot_touch_matches(self):
        self.setup_pilot()
        m = Match.objects.first()
        other = User.objects.create_user(email="b@x.test", password="pw-12345678", full_name="B")
        c = APIClient(); c.force_authenticate(other)
        self.assertEqual(c.get(f"/api/autopilot/matches/{m.id}/").status_code, 404)
        self.assertEqual(c.post(f"/api/autopilot/matches/{m.id}/sent/").status_code, 404)

    def test_drop_once_a_day_and_morning_run(self):
        self.setup_pilot()
        p = Pilot.objects.get()
        self.assertEqual(S.run_drop(p), 0)  # already ran today
        p.last_drop = timezone.localdate() - dt.timedelta(days=1); p.save()
        seven = timezone.localtime().replace(hour=8)
        S.morning_run(seven)
        p.refresh_from_db()
        self.assertEqual(p.last_drop, timezone.localdate())

    def test_job_of_the_day_is_stable_and_public(self):
        a = APIClient().get("/api/autopilot/jotd/").json()
        b = APIClient().get("/api/autopilot/jotd/").json()
        self.assertEqual(a["job"]["id"], b["job"]["id"])
        self.assertNotEqual(a["job"]["id"], self.scam.id)
        self.assertGreaterEqual(a["today_count"], 4)

    def test_cold_email_tool(self):
        r = APIClient().post("/api/autopilot/tools/cold-email/", {"name": "Mim", "title": "Data Analyst", "company": "Shop BD",
                                                                 "skills": "Excel, SQL, Dancing", "posting": "Excel and SQL needed"}, format="json").json()
        self.assertIn("Excel and SQL", r["body"])
        self.assertNotIn("Dancing", r["body"])
        self.assertEqual(APIClient().post("/api/autopilot/tools/cold-email/", {}, format="json").status_code, 400)


class CronTests(TestCase):
    def test_needs_the_secret(self):
        import os
        from unittest import mock
        c = APIClient()
        self.assertEqual(c.get("/api/cron/daily/").status_code, 401)
        with mock.patch.dict(os.environ, {"CRON_SECRET": "s3cret-value-for-test"}), \
                mock.patch("apps.jobs.ats.import_company", return_value={"created": 0}):
            self.assertEqual(c.get("/api/cron/daily/", HTTP_AUTHORIZATION="Bearer wrong").status_code, 401)
            r = c.get("/api/cron/daily/", HTTP_AUTHORIZATION="Bearer s3cret-value-for-test")
            self.assertEqual(r.status_code, 200)
            self.assertIn("drops", r.json())
