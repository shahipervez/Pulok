"""Sending email.

SendmailBackend hands each email to the server's own mail program (cPanel has one), so the site can send without a
mailbox password. The domain's SPF and DKIM records already cover that server.
"""
import re
import shutil
import subprocess
from email.utils import parseaddr

from django.conf import settings
from django.core.mail import message as mail_message
from django.core.mail.backends.base import BaseEmailBackend

PHONE_DOMAIN = "@phone.sonarhorin.com"  # stand-in address of people who signed up with a phone number only
ADDRESS = re.compile(r"[^\s@<>,;\"-][^\s@<>,;\"]*@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")


def sendmail_path():
    return shutil.which(getattr(settings, "SENDMAIL_PATH", "") or "/usr/sbin/sendmail") or ""


def can_send():
    """False when emails would only be printed on the server's screen: then nobody may be told that one was sent."""
    backend = settings.EMAIL_BACKEND
    if backend.endswith("SendmailBackend"):
        return bool(sendmail_path())
    if "smtp" in backend:
        return bool(settings.EMAIL_HOST)
    return settings.DEBUG or not re.search(r"\.(console|dummy)\.", backend)


def real_email(user):
    """The person's own address, or '' when they only gave a phone number."""
    return "" if not user.email or user.email.endswith(PHONE_DOMAIN) else user.email


class SendmailBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        sent = 0
        for m in email_messages or []:
            to = [parseaddr(a)[1] for a in m.recipients()]
            if not to:
                continue
            try:
                if not all(ADDRESS.fullmatch(a) for a in to):
                    raise ValueError("That email address isn't valid.")
                envelope = mail_message.sanitize_address(parseaddr(m.from_email or settings.DEFAULT_FROM_EMAIL)[1], "utf-8")
                r = subprocess.run([sendmail_path() or "/usr/sbin/sendmail", "-i", "-f", envelope, "--", *to],
                                   input=m.message().as_bytes(linesep="\n"), capture_output=True, timeout=40)
                if r.returncode:
                    raise OSError(f"sendmail stopped with {r.returncode}: {r.stderr.decode(errors='replace')[:200]}")
                sent += 1
            except Exception:
                if not self.fail_silently:
                    raise
        return sent
