"""Settings for cPanel hosting: the normal settings, plus Django serving the built website itself.

Values come from settings.env next to manage.py. On cPanel one Python app answers the whole domain, so the website,
/api/ and /admin/ share one address and the sign-in cookie stays first-party.
"""
import os
import secrets
from pathlib import Path
from urllib.parse import urlparse

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

APP_DIR = Path(__file__).resolve().parent.parent
load_dotenv(APP_DIR / "settings.env")

SITE = os.getenv("SITE_URL", "").strip().rstrip("/")
if not urlparse(SITE).hostname or "yourdomain" in SITE:
    raise ImproperlyConfigured("settings.env: set SITE_URL to your own address, for example https://example.com")
os.environ["SITE_URL"] = SITE
if not (os.getenv("DATABASE_URL") or os.getenv("POSTGRES_DB") or os.getenv("USE_SQLITE") == "1"):
    raise ImproperlyConfigured("settings.env: set DATABASE_URL (or USE_SQLITE=1 for a new, empty database).")


def _secret_key():
    """A random key made once on this server and kept in secret_key.txt (readable by this account only)."""
    f = APP_DIR / "secret_key.txt"
    try:
        fd = os.open(f, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        return f.read_text().strip()
    key = secrets.token_urlsafe(60)
    with os.fdopen(fd, "w") as out:
        out.write(key)
    return key


_host = urlparse(SITE).hostname
_bare = _host.removeprefix("www.")
os.environ["DJANGO_DEBUG"] = "False"
if not os.getenv("DJANGO_SECRET_KEY"):
    os.environ["DJANGO_SECRET_KEY"] = _secret_key()
if not os.getenv("ALLOWED_HOSTS"):
    os.environ["ALLOWED_HOSTS"] = f"{_bare},www.{_bare}"
if not os.getenv("CORS_ALLOWED_ORIGINS"):
    os.environ["CORS_ALLOWED_ORIGINS"] = f"https://{_bare},https://www.{_bare}"
if not os.getenv("EMAIL_BACKEND"):  # the server's own mail program: no mailbox or password needed
    os.environ["EMAIL_BACKEND"] = "apps.core.mail.SendmailBackend"
if not os.getenv("DEFAULT_FROM_EMAIL"):
    os.environ["DEFAULT_FROM_EMAIL"] = f"Sonarhorin <apply@{_bare}>"

from .settings import *  # noqa: E402,F401,F403

ROOT_URLCONF = "config.cpanel_urls"

if DATABASES["default"]["ENGINE"].endswith("sqlite3"):  # noqa: F405
    # WAL: visitors can keep reading while the job import writes. IMMEDIATE: a busy database makes a writer wait its
    # turn (up to timeout) instead of failing half way. temp_store: shared hosts limit disk speed (1 MB/s on some), so
    # sorting the job list in a temporary file took 5 seconds; in memory it is instant.
    DATABASES["default"]["OPTIONS"] = {  # noqa: F405
        "timeout": 30, "transaction_mode": "IMMEDIATE",
        "init_command": "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; "
                        "PRAGMA temp_store=MEMORY; PRAGMA cache_size=-16000;",
    }

# Shared hosting has little processor time: many visitors at once get the same prepared job list, and visit logs are
# written in small batches, so nobody waits for the database while a job import is saving.
JOB_LIST_CACHE = 60
REQUEST_LOG_BATCH = 25

# Other things on the same domain (webmail, cpanel, other subdomains) may not have HTTPS: don't force it on them.
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False

WEB_DIR = APP_DIR / "web"      # built website files, served as they are
PAGES_DIR = APP_DIR / "pages"  # index.html, robots.txt, sitemap.xml: served with this site's own address
WHITENOISE_ROOT = WEB_DIR
WHITENOISE_AUTOREFRESH = False
WHITENOISE_USE_FINDERS = False


def WHITENOISE_IMMUTABLE_FILE_TEST(path, url):  # Vite puts a content hash in every /assets/ name
    return url.startswith("/assets/")
