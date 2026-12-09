from unittest import mock

from django.core.files.base import ContentFile
from django.test import TestCase

from apps.accounts.models import User
from apps.cv.models import CVAnalysis
from apps.cv.strengthen import strong_statements

from . import services
from .models import Company, Job


class CVGateTests(TestCase):
    def setUp(self):
        self.u = User.objects.create_user(email="g@example.com", password="Pass12345!", full_name="Gate Tester")
        c = Company.objects.create(name="Acme BD", slug="acme-bd", apply_email="hr@acme.test")
        self.job = Job.objects.create(company=c, title="Junior Developer", apply_channel="portal", apply_url="https://acme.test/jobs/1")

    def _cv(self, score):
        return CVAnalysis.objects.create(user=self.u, file=ContentFile(b"%PDF", name="cv.pdf"), original_name="cv.pdf",
                                         major="CSE", score=score, report={"verdict": "x"})

    def test_no_cv_cannot_apply(self):
        with self.assertRaisesMessage(services.ApplyError, "Upload your CV first"):
            services.apply(self.u, self.job)

    def test_weak_cv_cannot_apply_strong_cv_can(self):
        self._cv(45)
        with mock.patch.dict("os.environ", {"CV_MIN_SCORE": "60"}):
            self.assertFalse(services.cv_gate(self.u)["ok"])
            with self.assertRaisesMessage(services.ApplyError, "45/100"):
                services.apply(self.u, self.job)
            self._cv(72)  # the newest CV counts
            self.assertTrue(services.cv_gate(self.u)["ok"])
            app = services.apply(self.u, self.job)
            self.assertEqual(app.status, "needs_action")


class StrongStatementTests(TestCase):
    def test_rewrites_are_stronger_and_never_invent(self):
        out = {r["before"]: r["after"] for r in strong_statements(
            "• Responsible for the company website using React\n• Was part of a team of 5 members in a hackathon\n"
            "- Helped with organizing the university tech fest\n• Did tuition for HSC students in physics")}
        self.assertTrue(out["Responsible for the company website using React"].startswith("Built the company website using React"))
        self.assertIn("[add the real result", out["Responsible for the company website using React"])
        self.assertTrue(out["Was part of a team of 5 members in a hackathon"].startswith("Collaborated in"))  # never "Led"
        self.assertTrue(out["Helped with organizing the university tech fest"].startswith("Contributed to organizing"))
        self.assertTrue(out["Did tuition for HSC students in physics"].startswith("Tutored HSC students"))
        for after in out.values():  # no number appears that wasn't in the original
            self.assertNotRegex(after.replace("5 members", ""), r"\d")
