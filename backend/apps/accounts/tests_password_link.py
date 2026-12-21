from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase


class PasswordLinkTests(TestCase):
    def test_link_sets_a_new_password_once(self):
        U = get_user_model()
        u = U.objects.create_superuser(email="boss@example.com", password="Old-pass-4471", **({"username": "boss"} if U.USERNAME_FIELD == "username" else {}))
        out = StringIO()
        call_command("password_link", stdout=out)
        uid, token = out.getvalue().strip().rstrip("/").split("/")[-2:]
        body = {"uid": uid, "token": token, "new_password": "New-pass-9923x"}
        self.assertEqual(self.client.post("/api/auth/password/reset/", body, content_type="application/json").status_code, 200)
        u.refresh_from_db()
        self.assertTrue(u.check_password("New-pass-9923x"))
        self.assertEqual(self.client.post("/api/auth/password/reset/", body, content_type="application/json").status_code, 400)

    def test_refuses_when_no_single_account_matches(self):
        with self.assertRaises(CommandError):
            call_command("password_link", stdout=StringIO())
