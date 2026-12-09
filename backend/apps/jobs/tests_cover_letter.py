from django.test import TestCase

from apps.accounts.models import User

from .models import Company, Job
from .services import cover_letter


class CoverLetterTests(TestCase):
    def test_each_letter_is_worded_differently_and_names_the_job(self):
        u = User.objects.create_user(email="c@example.com", password="Pass12345!", full_name="Rafi Ahmed", skills="SQL, Python")
        c = Company.objects.create(name="Acme BD", slug="acme-bd", industry="IT · Software")
        j = Job.objects.create(company=c, title="Junior Developer", description="We use SQL and Python daily.", requirements=["SQL"])
        letters = {cover_letter(u, j) for _ in range(12)}
        self.assertGreater(len(letters), 6)
        for text in letters:
            self.assertIn("Junior Developer", text)
            self.assertIn("Rafi Ahmed", text)
