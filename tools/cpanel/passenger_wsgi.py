"""cPanel (Phusion Passenger) starts the website from this file. Leave it as it is; your settings go in settings.env."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

os.environ["DJANGO_SETTINGS_MODULE"] = "config.cpanel"
# Passenger runs several copies of the site and stops idle ones, so job imports run from a cron job, never in here.
os.environ["NO_SCHEDULER"] = "1"

from django.core.wsgi import get_wsgi_application  # noqa: E402

application = get_wsgi_application()
