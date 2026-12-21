"""All of the API and admin, plus the website: any address that is not a file or the API gets the React app."""
from functools import lru_cache

from django.conf import settings
from django.http import HttpResponse, HttpResponseRedirect
from django.urls import path, re_path
from django.views.static import serve

from .urls import urlpatterns as api_urlpatterns

BUILT_FOR = "https://sonarhorin.vercel.app"  # the address written in the built pages (canonical link, share image)


@lru_cache(maxsize=None)
def _page(name):
    return (settings.PAGES_DIR / name).read_text(encoding="utf-8").replace(BUILT_FOR, settings.SITE_URL)


def website(request, **kwargs):
    r = HttpResponse(_page("index.html"))
    r["Cache-Control"] = "no-cache"  # so a new version shows at once; the files it names are cached for good
    r["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"  # the live interview uses both
    return r


def text_page(name, content_type):
    return lambda request: HttpResponse(_page(name), content_type=content_type)


def logo(request, path):  # company logos only: other uploads (exam camera pictures) must stay private
    r = serve(request, path, document_root=settings.MEDIA_ROOT / "logos")
    r["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"  # uploads never run scripts
    r["X-Content-Type-Options"] = "nosniff"
    return r


urlpatterns = [
    path("", website),
    path("robots.txt", text_page("robots.txt", "text/plain")),
    path("sitemap.xml", text_page("sitemap.xml", "application/xml")),
    path("admin", lambda request: HttpResponseRedirect("/admin/")),
    re_path(r"^media/logos/(?P<path>.+)$", logo),
] + [p for p in api_urlpatterns if str(p.pattern)] + [
    re_path(r"^(?!api/|admin/|static/|assets/|media/).*$", website),
]
