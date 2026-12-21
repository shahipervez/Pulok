"""A one-time link to choose a new password, for hosts without email or a terminal (cPanel "Execute python script").

Only someone who can already run commands on the server can use this. The link is a secret: open it yourself.
"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.password_reset import reset_link


class Command(BaseCommand):
    help = "Print a one-time password link for the admin, or for the account with --email."

    def add_arguments(self, parser):
        parser.add_argument("--email", default="")

    def handle(self, *args, email="", **opts):
        users = get_user_model().objects.filter(is_active=True)
        users = users.filter(email__iexact=email) if email else users.filter(is_superuser=True)
        if users.count() != 1:
            raise CommandError(f"{users.count()} accounts match; choose one with --email.")
        user = users.get()
        self.stdout.write(f"account: {user.email}\nlink: {reset_link(user)}")
