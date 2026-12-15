"""Every API endpoint that needs a login must refuse a signed-out visitor — for every HTTP method it accepts —
and no endpoint may crash (500) for one. Endpoints come straight from Django's URL resolver, so new ones are checked too."""
import re

from django.test import TestCase, override_settings
from django.urls import get_resolver
from django.urls.resolvers import URLPattern, URLResolver
from rest_framework.permissions import AllowAny
from rest_framework.test import APIClient


def _walk(patterns, prefix=""):
    for p in patterns:
        if isinstance(p, URLResolver):
            yield from _walk(p.url_patterns, prefix + str(p.pattern))
        elif isinstance(p, URLPattern):
            yield prefix + str(p.pattern), p.callback


def _concrete(path):
    path = re.sub(r"<int:[^>]+>", "1", path)
    path = re.sub(r"<(?:str|slug):[^>]+>", "x", path)
    path = re.sub(r"<[^>]+>", "x", path)
    return "/" + path


def is_public(cls, method):
    """AllowAny for this method — either class-wide or chosen per method in get_permissions()."""
    if any(p is AllowAny for p in getattr(cls, "permission_classes", ())):
        return True
    from rest_framework.views import APIView
    if getattr(cls, "get_permissions", APIView.get_permissions) is not APIView.get_permissions:
        view = cls()
        view.request = type("R", (), {"method": method.upper()})()
        view.kwargs, view.args = {}, ()
        try:
            return any(isinstance(p, AllowAny) for p in view.get_permissions())
        except Exception:
            return False
    return False


def api_views():
    for path, cb in _walk(get_resolver().url_patterns):
        if not path.startswith("api/"):
            continue
        cls = getattr(cb, "view_class", None) or getattr(cb, "cls", None)
        yield path, cb, cls


@override_settings(REST_FRAMEWORK={"DEFAULT_AUTHENTICATION_CLASSES": ("rest_framework_simplejwt.authentication.JWTAuthentication",),
                                   "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
                                   "DEFAULT_THROTTLE_CLASSES": [], "DEFAULT_THROTTLE_RATES": {k: None for k in
                                   ("user", "anon", "login", "register", "ai", "upload", "password_reset")}})
class AuthMatrixTests(TestCase):
    def test_protected_endpoints_refuse_signed_out_visitors(self):
        c = APIClient()
        checked, problems = 0, []
        for path, cb, cls in api_views():
            if cls is None:
                continue
            url = _concrete(path)
            for method in ("get", "post", "put", "patch", "delete"):
                if not hasattr(cls, method) or is_public(cls, method):
                    continue
                r = getattr(c, method)(url, {}, format="json")
                checked += 1
                if r.status_code not in (401, 403, 404, 405):
                    problems.append(f"{method.upper()} {url} → {r.status_code}")
        self.assertGreater(checked, 100)
        self.assertEqual(problems, [], "\n".join(problems))

    def test_public_endpoints_never_crash_for_signed_out_visitors(self):
        c = APIClient()
        problems = []
        for path, cb, cls in api_views():
            if cls is None or "cron" in path:
                continue
            url = _concrete(path)
            for method in ("get", "post"):
                if not hasattr(cls, method) or not is_public(cls, method):
                    continue
                r = getattr(c, method)(url, {}, format="json")
                if r.status_code >= 500:
                    problems.append(f"{method.upper()} {url} → {r.status_code}")
        self.assertEqual(problems, [], "\n".join(problems))
