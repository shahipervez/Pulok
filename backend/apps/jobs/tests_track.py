"""Applying by email really sends, the applicant is told, and a recruiter's visit is tracked."""
import os
import stat
import tempfile
from email import message_from_bytes, policy
from unittest import mock

from django.core import mail
from django.core.files.base import ContentFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.console.models import EmployerProfile
from apps.core.mail import can_send
from apps.cv.models import CVAnalysis
from apps.monitor.models import ActivityEvent

from . import services, track
from .models import Company, Job, JobApplication


class Base(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.u = User.objects.create_user(email="mim@example.com", password="Pass12345!", full_name="Mim আক্তার", phone="01711111111")
        self.cv = CVAnalysis.objects.create(user=self.u, file=ContentFile(b"%PDF-1", name="cv.pdf"), original_name="Mim – CV.pdf", major="CSE", score=80, report={})
        self.co = Company.objects.create(name="Al Amar", slug="al-amar", apply_email="hr@alamar.test")
        self.job = Job.objects.create(company=self.co, title="Head Chef – Lebanese", apply_channel="email")
        self.c = APIClient()
        self.c.force_authenticate(self.u)

    def rows(self):
        return self.c.get("/api/jobs/applications/").json()["applications"]


class SendTests(Base):
    def test_company_and_applicant_both_get_an_email(self):
        r = self.c.post(f"/api/jobs/{self.job.id}/apply/", {"cover_letter": "Dear Team,\n\nআমি · I – apply."}, format="json")
        self.assertEqual((r.status_code, r.json()["status"], r.json()["tracking"]["stage"]), (201, "sent", "sent"))
        hr, me = mail.outbox
        self.assertEqual((hr.to, hr.reply_to, me.to), (["hr@alamar.test"], ["mim@example.com"], ["mim@example.com"]))
        self.assertIn("/a/", hr.body)
        self.assertIn("told when this application is opened", hr.body)
        self.assertEqual(hr.attachments[0][0], "Mim – CV.pdf")
        self.assertEqual(me.subject, "Application sent: Head Chef – Lebanese at Al Amar")
        self.assertNotIn("/a/", me.body)  # the recruiter's link is not in the applicant's copy

    def test_phone_only_person_gets_no_made_up_address(self):
        self.u.email = "8801711111111@phone.sonarhorin.com"
        self.u.save()
        self.assertNotIn("phone.sonarhorin", services.cover_letter(self.u, self.job))
        services.apply(self.u, self.job)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].reply_to, [])
        self.assertIn("01711111111", mail.outbox[0].body)
        self.assertEqual(self.c.get("/api/jobs/applications/").json()["email"], "")
        self.assertEqual(self.c.post("/api/auth/me/email/", {"email": "nope"}, format="json").status_code, 400)
        self.assertEqual(self.c.post("/api/auth/me/email/", {"email": "Mim2@example.com"}, format="json").json()["email"], "mim2@example.com")
        self.assertEqual(len(mail.outbox), 2)  # the application sent before there was an address to write to
        self.assertEqual(mail.outbox[1].to, ["mim2@example.com"])
        self.assertIn("Head Chef – Lebanese at Al Amar", mail.outbox[1].body)
        self.assertNotIn("/a/", mail.outbox[1].body)
        self.assertEqual(self.c.post("/api/auth/me/email/", {"email": "other@example.com"}, format="json").status_code, 400)

    def test_failed_one_can_be_sent_again_once(self):
        with mock.patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("ascii codec")):
            app = services.apply(self.u, self.job, letter="My own words")
        self.assertEqual(app.status, "failed")
        self.assertNotIn("codec", app.error)
        r = self.c.post(f"/api/jobs/applications/{app.id}/retry/")
        self.assertEqual((r.status_code, r.json()["status"], r.json()["error"]), (200, "sent", ""))
        self.assertIn("My own words", mail.outbox[0].body)
        self.assertEqual(self.c.post(f"/api/jobs/applications/{app.id}/retry/").status_code, 400)
        self.assertEqual(JobApplication.objects.count(), 1)

    def test_never_says_sent_when_email_is_not_set_up(self):
        with override_settings(EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend", DEBUG=False):
            self.assertFalse(can_send())
            app = services.apply(self.u, self.job)
        self.assertEqual(app.status, "failed")
        self.assertIn("not set up", app.error)

    def test_missing_cv_file_is_explained(self):
        self.cv.file.storage.delete(self.cv.file.name)
        self.assertIn("Upload it again", services.apply(self.u, self.job).error)

    def test_daily_limit(self):
        with mock.patch.object(services, "EMAILS_PER_DAY", 1):
            services.apply(self.u, self.job)
            with self.assertRaisesMessage(services.ApplyError, "in 24 hours"):
                services.apply(self.u, Job.objects.create(company=self.co, title="Cook", apply_channel="email"))

    def test_sendmail_backend(self):
        d = tempfile.mkdtemp()
        prog = os.path.join(d, "sendmail")
        with open(prog, "w") as f:
            f.write(f'#!/bin/sh\necho "$@" >> {d}/args\ncat > {d}/mail\n')
        os.chmod(prog, os.stat(prog).st_mode | stat.S_IXUSR)
        with override_settings(EMAIL_BACKEND="apps.core.mail.SendmailBackend", SENDMAIL_PATH=prog, DEFAULT_FROM_EMAIL="Sonarhorin <apply@site.test>"):
            self.assertTrue(can_send())
            mail.send_mail("Hi – আবেদন", "বাংলা · text", None, ["a@b.test"])
            m = message_from_bytes(open(f"{d}/mail", "rb").read(), policy=policy.default)
            self.assertEqual((m["Subject"], m.get_content().strip()), ("Hi – আবেদন", "বাংলা · text"))
            self.assertEqual(open(f"{d}/args").read().strip(), "-i -f apply@site.test -- a@b.test")
            self.assertEqual(services.apply(self.u, self.job).status, "sent")
            for bad in ("-oQ/tmp@x.test", "a b@x.test"):
                with self.assertRaises(ValueError):
                    mail.send_mail("x", "y", None, [bad])


class TrackTests(Base):
    def setUp(self):
        super().setUp()
        self.app = services.apply(self.u, self.job)
        self.url = f"/api/jobs/shared/{track.token(self.app)}/"
        self.hr = APIClient()
        mail.outbox.clear()

    def test_opened_then_viewed(self):
        self.assertEqual(self.rows()[0]["tracking"]["stage"], "sent")
        g = self.hr.get(self.url + "open.gif")
        self.assertEqual((g.status_code, g["Content-Type"]), (200, "image/gif"))
        self.assertEqual(self.rows()[0]["tracking"]["stage"], "opened")
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(self.hr.get(self.url).json()["name"], self.u.full_name)
        self.assertEqual(self.rows()[0]["tracking"]["stage"], "opened")  # reading alone (a link scanner) doesn't count
        for _ in range(3):
            self.assertEqual(self.hr.post(self.url).status_code, 204)
        t = self.rows()[0]["tracking"]
        self.assertEqual(t["stage"], "viewed")
        self.assertTrue(t["viewed_at"])
        self.assertEqual([m.subject for m in mail.outbox], ["Al Amar viewed your application"])
        self.assertEqual(ActivityEvent.objects.filter(action=track.VIEWED).count(), 1)

    def test_own_visit_does_not_count(self):
        self.c.post(self.url)
        self.assertEqual(self.rows()[0]["tracking"]["stage"], "sent")

    def test_cv_download_and_bad_links(self):
        r = self.hr.get(self.url + "cv/")
        self.assertEqual(b"".join(r.streaming_content), b"%PDF-1")
        self.assertIn("attachment", r["Content-Disposition"])
        for bad in (f"/api/jobs/shared/{self.app.id}-wrong/", "/api/jobs/shared/x/", f"/api/jobs/shared/{self.app.id + 1}{track.token(self.app)[len(str(self.app.id)):]}/"):
            self.assertEqual(self.hr.get(bad).status_code, 404)
            self.assertEqual(self.hr.get(bad + "cv/").status_code, 404)
        self.c.post(f"/api/jobs/applications/{self.app.id}/withdraw/")
        self.assertEqual(self.hr.get(self.url).status_code, 404)

    def test_employer_opening_an_applicant_counts_as_viewed(self):
        boss = User.objects.create_user(email="boss@alamar.test", password="Pass12345!", full_name="Boss", is_employer=True)
        EmployerProfile.objects.update_or_create(user=boss, defaults={"company_name": "Al Amar", "status": "approved", "company": self.co})
        self.co.employer_users.add(boss)
        e = APIClient()
        e.force_authenticate(boss)
        row = e.get("/api/console/employer/applicants/").json()[0]
        self.assertFalse(row["seen"])
        self.assertEqual(self.hr.get(row["cv_url"]).status_code, 200)
        self.assertEqual(e.patch(f"/api/console/employer/applicants/{self.app.id}/", {"seen": True}, format="json").status_code, 200)
        self.assertEqual(self.rows()[0]["tracking"]["stage"], "viewed")
        e.patch(f"/api/console/employer/applicants/{self.app.id}/", {"status": "interview"}, format="json")
        self.assertEqual(self.rows()[0]["tracking"]["stage"], "decided")
