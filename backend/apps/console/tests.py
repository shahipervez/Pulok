import io

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.jobs.models import Company, Job, JobApplication

from .models import EmployerProfile, SiteSettings


def png():
    from PIL import Image
    b = io.BytesIO(); Image.new("RGB", (64, 64), "blue").save(b, "PNG")
    return SimpleUploadedFile("logo.png", b.getvalue(), content_type="image/png")


class RolesAndPanelsTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(email="admin@x.com", password="Adm1n!pass#", full_name="Admin", is_staff=True)
        self.seeker = User.objects.create_user(email="s@x.com", password="Seek3r!pass#", full_name="Seeker", phone="01711111111")

    def register_employer(self):
        r = self.client.post("/api/auth/register/", {"account_type": "employer", "full_name": "Hira HR", "email": "hr@acme.com.bd",
                                                     "phone": "01722222222", "password": "Empl0yer!pass#", "company_name": "Acme Foods Ltd",
                                                     "designation": "HR Manager", "company_website": "https://acme.com.bd"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()["user"]["role"], r.json()["user"]["employer_status"]), ("employer", "pending"))
        return User.objects.get(email="hr@acme.com.bd")

    def test_full_employer_flow_with_admin_review(self):
        emp = self.register_employer()
        self.client.force_authenticate(emp)
        self.assertEqual(self.client.get("/api/console/employer/me/").json()["status"], "pending")
        self.assertEqual(self.client.get("/api/console/employer/jobs/").status_code, 200)  # works before any check
        self.assertEqual(self.client.get("/api/console/admin/stats/").status_code, 403)    # never admin

        self.client.force_authenticate(self.admin)
        pend = self.client.get("/api/console/admin/employers/").json()
        self.assertEqual(pend[0]["company_name"], "Acme Foods Ltd")
        self.assertEqual(self.client.post(f"/api/console/admin/employers/{pend[0]['id']}/approve/").json()["status"], "approved")
        c = Company.objects.get(name="Acme Foods Ltd")
        self.assertTrue(c.verified and c.employer_users.filter(pk=emp.pk).exists())

        emp = User.objects.get(pk=emp.pk)  # fresh, as on a real request
        self.client.force_authenticate(emp)
        r = self.client.patch("/api/console/employer/company/", {"color": "#0A66C2", "about": "Food company", "city": "Dhaka"}, format="json")
        self.assertEqual(r.json().get("color"), "#0A66C2", r.content)
        self.assertEqual(self.client.patch("/api/console/employer/company/", {"color": "red"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/console/employer/company/logo/", {"file": png()}, format="multipart").status_code, 200)
        bad = SimpleUploadedFile("x.png", b"<svg onload=alert(1)>", content_type="image/png")
        self.assertEqual(self.client.post("/api/console/employer/company/logo/", {"file": bad}, format="multipart").status_code, 400)

        r = self.client.post("/api/console/employer/jobs/", {"title": "Management Trainee", "location": "Dhaka", "job_type": "trainee",
                                                             "description": "Join our MTO programme.", "apply_channel": "partner"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        jid = r.json()["id"]
        self.assertEqual(r.json()["review"], "pending")
        self.assertNotIn(jid, [j["id"] for j in self.client.get("/api/jobs/").json()["jobs"]])  # hidden until approved

        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get("/api/console/admin/jobs/").json()[0]["id"], jid)
        self.assertEqual(self.client.post(f"/api/console/admin/jobs/{jid}/approve/").json()["review"], "approved")
        self.assertIn(jid, [j["id"] for j in self.client.get("/api/jobs/").json()["jobs"]])

        JobApplication.objects.create(user=self.seeker, job_id=jid, channel="partner", status="submitted")
        self.client.force_authenticate(emp)
        apps = self.client.get("/api/console/employer/applicants/").json()
        self.assertEqual(apps[0]["candidate"], "Seeker")
        self.assertEqual(self.client.patch(f"/api/console/employer/applicants/{apps[0]['id']}/", {"status": "shortlisted"}, format="json").json()["status"], "shortlisted")
        self.assertEqual(self.client.get("/api/console/employer/me/").json()["stats"]["shortlisted"], 1)
        # another company's job is invisible
        other = Job.objects.create(company=Company.objects.create(name="Other Co"), title="X")
        self.assertEqual(self.client.patch(f"/api/console/employer/jobs/{other.id}/", {"title": "Hacked"}, format="json").status_code, 404)

    def test_seekers_and_employers_cannot_use_admin(self):
        for u in (self.seeker, self.register_employer()):
            self.client.force_authenticate(u)
            for url in ("/api/console/admin/stats/", "/api/console/admin/users/", "/api/console/admin/settings/"):
                self.assertEqual(self.client.get(url).status_code, 403, url)
            self.assertEqual(self.client.post("/api/jobs/scraper/run/", {}, format="json").status_code, 403)
        self.client.force_authenticate(None)
        self.assertIn(self.client.get("/api/console/admin/stats/").status_code, (401, 403))
        self.client.force_login(self.seeker)
        self.assertEqual(self.client.get("/admin/").status_code, 302)  # Django admin: staff only

    def test_admin_settings_users_and_site(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch("/api/console/admin/settings/", {"primary_color": "#123456", "announcement": "Job fair Friday"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch("/api/console/admin/settings/", {"accent_color": "yellow"}, format="json").status_code, 400)
        self.client.force_authenticate(None)
        site = self.client.get("/api/console/site/").json()
        self.assertEqual((site["primary_color"], site["announcement"]), ("#123456", "Job fair Friday"))
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get("/api/console/admin/users/?role=seeker").json()["total"], 1)
        self.assertFalse(self.client.patch(f"/api/console/admin/users/{self.seeker.id}/", {"is_active": False}, format="json").json()["is_active"])
        self.assertEqual(self.client.patch(f"/api/console/admin/users/{self.admin.id}/", {"is_active": False}, format="json").status_code, 400)
        s = self.client.get("/api/console/admin/stats/").json()
        self.assertEqual(s["users"]["admins"], 1)
        self.assertEqual(len(s["daily"]), 14)

    def test_employer_signup_can_be_closed(self):
        SiteSettings.objects.update_or_create(pk=1, defaults={"allow_employer_signup": False})
        r = self.client.post("/api/auth/register/", {"account_type": "employer", "full_name": "X", "email": "x@y.com", "phone": "01733333333",
                                                     "password": "Empl0yer!pass#", "company_name": "Y"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertFalse(EmployerProfile.objects.exists())


class ThemeTests(APITestCase):
    def test_admin_sets_any_colour_and_bad_values_are_refused(self):
        admin = User.objects.create_user(email="a@x.com", password="Adm1n!pass#", full_name="A", is_staff=True)
        self.client.force_authenticate(admin)
        r = self.client.patch("/api/console/admin/settings/", {"theme": {"primary": "#0a66c2", "background": "#F4F8FB", "scPink": "#123456"}}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["primary_color"], "#0A66C2")
        bad = self.client.patch("/api/console/admin/settings/", {"theme": {"background": "red;}body{display:none"}}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.client.patch("/api/console/admin/settings/", {"theme": {"evil": "#000000"}}, format="json").status_code, 400)
        self.client.force_authenticate(None)
        t = self.client.get("/api/console/site/").json()["theme"]
        self.assertEqual((t["primary"], t["background"], t["scPink"]), ("#0A66C2", "#F4F8FB", "#123456"))


class CoachSettingsTests(APITestCase):
    def test_admin_sets_coach_timing_within_limits(self):
        admin = User.objects.create_user(email="a2@x.com", password="Adm1n!pass#", full_name="A", is_staff=True)
        self.client.force_authenticate(admin)
        ok = self.client.patch("/api/console/admin/settings/", {"coach_mcq_seconds": 6, "coach_answer_seconds": 90}, format="json")
        self.assertEqual((ok.status_code, ok.json()["coach_mcq_seconds"]), (200, 6))
        self.assertEqual(self.client.patch("/api/console/admin/settings/", {"coach_mcq_seconds": 0}, format="json").status_code, 400)


class DjangoAdminTests(APITestCase):
    def test_every_admin_page_opens_and_colours_save(self):
        from django.urls import reverse
        from django.contrib import admin as dj_admin
        from .models import SiteSettings
        admin = User.objects.create_superuser(email="root@x.com", password="Adm1n!pass#", full_name="Root")
        self.client.force_login(admin)
        self.assertEqual(self.client.get("/admin/").status_code, 200)
        for model in dj_admin.site._registry:
            url = reverse(f"admin:{model._meta.app_label}_{model._meta.model_name}_changelist")
            r = self.client.get(url, follow=True)
            self.assertEqual(r.status_code, 200, url)
        s = SiteSettings.get()
        url = reverse("admin:console_sitesettings_change", args=[s.pk])
        data = {"primary_color": "#006A4E", "secondary_color": "#6B4EFF", "accent_color": "#FFC23D", "t_background": "#F6FAF7",
                "announcement": "", "announcement_link": "", "allow_employer_signup": "on", "review_employer_jobs": "on",
                "coach_mcq_seconds": 5, "coach_mcq_count": 8, "coach_think_seconds": 4, "coach_answer_seconds": 60, "coach_open_count": 3}
        r = self.client.post(url, data)
        self.assertEqual(r.status_code, 302, r.content[:3000])
        s.refresh_from_db()
        self.assertEqual((s.primary_color, s.theme.get("background"), s.coach_mcq_seconds), ("#006A4E", "#F6FAF7", 5))
        bad = self.client.post(url, {**data, "t_background": "red;}"})
        self.assertEqual(bad.status_code, 200)  # form error, nothing saved


class OpenEmployerAccessTests(APITestCase):
    """Employers start without waiting for an admin — and can't take over a company that is already here."""

    def employer(self, email="hr@new.com", phone="01755555555", company="WOLT"):
        r = self.client.post("/api/auth/register/", {"account_type": "employer", "full_name": "Hira HR", "email": email, "phone": phone,
                                                     "password": "Empl0yer!pass#", "company_name": company, "designation": "HR"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return User.objects.get(email=email)

    def test_panel_opens_right_after_sign_up(self):
        emp = self.employer()
        self.client.force_authenticate(emp)
        me = self.client.get("/api/console/employer/me/").json()
        self.assertEqual((me["company"]["name"], me["company"]["verified"]), ("WOLT", False))
        self.client.get("/api/console/employer/me/")
        self.assertEqual(Company.objects.filter(name__startswith="WOLT").count(), 1)

    def test_same_name_never_gives_access_to_the_existing_company(self):
        admin = User.objects.create_user(email="a@x.com", password="Adm1n!pass#", full_name="A", is_staff=True)
        seeker = User.objects.create_user(email="s@x.com", password="Seek3r!pass#", full_name="S")
        real = Company.objects.create(name="bKash", apply_email="hr@bkash.example")
        job = Job.objects.create(company=real, title="Real job", source="import", external_id="x:1")
        JobApplication.objects.create(user=seeker, job=job, channel="email", status="sent")
        emp = self.employer(company="BKASH")
        self.client.force_authenticate(emp)
        self.assertEqual(self.client.get("/api/console/employer/applicants/").json(), [])
        self.client.patch("/api/console/employer/company/", {"apply_email": "evil@x.com"}, format="json")
        real.refresh_from_db()
        self.assertEqual(real.apply_email, "hr@bkash.example")
        jid = self.client.post("/api/console/employer/jobs/", {"title": "New one", "description": "d", "apply_channel": "partner"}, format="json").json()["id"]
        self.assertNotIn("BKASH (unverified)", [c["name"] for c in self.client.get("/api/jobs/companies/featured/").json()])
        # an admin checks them → joined to the real company, their job moves along
        self.client.force_authenticate(admin)
        pid = self.client.get("/api/console/admin/employers/").json()[0]["id"]
        self.assertEqual(self.client.post(f"/api/console/admin/employers/{pid}/approve/").json()["company"], "bKash")
        self.assertEqual(Job.objects.get(pk=jid).company_id, real.id)

    def test_blocked_employer_loses_panel_and_live_jobs(self):
        admin = User.objects.create_user(email="a@x.com", password="Adm1n!pass#", full_name="A", is_staff=True)
        SiteSettings.objects.update_or_create(pk=1, defaults={"review_employer_jobs": False})
        emp = self.employer()
        self.client.force_authenticate(emp)
        jid = self.client.post("/api/console/employer/jobs/", {"title": "J", "description": "d"}, format="json").json()["id"]
        self.assertTrue(Job.objects.get(pk=jid).is_active)
        self.assertIn(jid, [j["id"] for j in self.client.get("/api/jobs/").json()["jobs"]])  # live at once
        self.assertFalse(self.client.get("/api/console/employer/me/").json()["review_jobs"])
        self.client.force_authenticate(admin)
        self.client.post(f"/api/console/admin/employers/{emp.employer_profile.pk}/reject/", {"note": "Fake"}, format="json")
        self.assertFalse(Job.objects.get(pk=jid).is_active)
        self.client.force_authenticate(User.objects.get(pk=emp.pk))
        self.assertEqual(self.client.get("/api/console/employer/candidates/").status_code, 403)
        self.assertNotIn("company", self.client.get("/api/console/employer/me/").json())


class CandidateRatingTests(APITestCase):
    def setUp(self):
        from apps.cv.models import CVAnalysis
        from apps.assessments.models import SkillAttempt
        from django.core.cache import cache
        from django.utils import timezone
        cache.clear()
        self.emp = User.objects.create_user(email="hr@a.com", password="Empl0yer!pass#", full_name="Hira", is_employer=True)
        EmployerProfile.objects.create(user=self.emp, company_name="Acme", designation="HR")
        mk = lambda n, **k: User.objects.create_user(email=f"{n}@x.com", password="Seek3r!pass#", full_name=n, phone="01799999999", **k)
        self.none, self.one, self.two = mk("None"), mk("One"), mk("Two", skills="React, Python", major="CSE")
        mk("Boss", is_staff=True)
        for u in (self.one, self.two):
            CVAnalysis.objects.create(user=u, file="x.pdf", original_name="x.pdf", major="CSE", score=80)
        now = timezone.now()
        SkillAttempt.objects.create(user=self.two, track="frontend", score=80, public=True, submitted_at=now, expires_at=now)
        SkillAttempt.objects.create(user=self.one, track="frontend", score=99, public=False, submitted_at=now, expires_at=now)

    def test_only_employers_and_no_contact_details(self):
        for u in (self.one, None):
            self.client.force_authenticate(u)
            self.assertIn(self.client.get("/api/console/employer/candidates/").status_code, (401, 403))
        self.client.force_authenticate(self.emp)
        r = self.client.get("/api/console/employer/candidates/")
        self.assertEqual([c["name"] for c in r.json()["results"]], ["Two", "One", "None"])  # more proof first, unrated last
        self.assertNotIn("@x.com", r.content.decode())
        self.assertNotIn("01799999999", r.content.decode())
        one = r.json()["results"][1]
        self.assertEqual([p["key"] for p in one["rating"]["parts"]], ["cv"])  # the private test result stays private
        self.assertEqual(self.client.get("/api/console/employer/candidates/?q=react").json()["total"], 1)
        self.assertEqual(self.client.get("/api/console/employer/candidates/?min=1").json()["total"], 2)
        self.assertEqual(self.client.get("/api/console/employer/candidates/?min=x").status_code, 400)

    def test_invite_needs_the_candidates_yes(self):
        url = f"/api/console/employer/candidates/{self.two.id}/invite/"
        self.client.force_authenticate(self.emp)
        self.assertEqual(self.client.post(url, {"note": "Let's talk"}, format="json").json()["state"], "outgoing")
        self.assertEqual(self.client.get(f"/api/network/dm/{self.two.id}/").status_code, 403)
        self.client.force_authenticate(self.two)
        inv = self.client.get("/api/network/").json()["incoming"][0]
        self.assertEqual((inv["note"], inv["headline"]), ("💼 Acme: Let's talk", "HR · Acme"))
        self.client.post(f"/api/network/requests/{inv['request_id']}/decline/")
        self.client.force_authenticate(self.emp)
        self.assertEqual(self.client.post(url, {}, format="json").json()["state"], "outgoing")  # no second invitation
        self.client.force_authenticate(self.two)
        self.assertEqual(self.client.get("/api/network/").json()["incoming"], [])
        self.client.force_authenticate(self.emp)
        self.assertEqual(self.client.post(f"/api/console/employer/candidates/{self.emp.id}/invite/").status_code, 404)


class TopJobTests(APITestCase):
    def test_jobs_added_by_admin_lead_the_list(self):
        from datetime import timedelta
        from django.utils import timezone
        c = Company.objects.create(name="C")
        old = Job.objects.create(company=c, title="Admin job", source="admin", remote=True, posted_at=timezone.now() - timedelta(days=9))
        Job.objects.create(company=c, title="Fresh import", source="import", apply_channel="email", apply_email="a@b.com")
        self.assertEqual(self.client.get("/api/jobs/").json()["jobs"][0]["id"], old.id)
