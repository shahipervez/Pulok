"""Let the CDN (Vercel's edge) cache public, anonymous API answers for a short while, so a page loads in well
under 2 seconds instead of waking a function and querying the database each time.

Only GET/HEAD, only without an Authorization header (never a logged-in person's data), only 200 answers, and only
the paths below. `stale-while-revalidate` keeps serving the last answer while a fresh one is fetched in the background.
"""
RULES = [  # path prefix → seconds fresh at the edge
    ("/api/jobs/logo/", 86400),
    ("/api/config/", 600),
    ("/api/console/site/", 300),
    ("/api/jobs/categories/", 300),
    ("/api/jobs/companies/", 600),
    ("/api/autopilot/jotd/", 300),
    ("/api/stories/", 600),
    ("/api/videos/", 600),
    ("/api/jobs/", 120),   # the job list itself (anonymous view only)
]
EXACT_ONLY = {"/api/jobs/"}  # job details and personal sub-paths stay uncached


class EdgeCacheMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.method not in ("GET", "HEAD") or response.status_code != 200 or "HTTP_AUTHORIZATION" in request.META:
            return response
        if response.has_header("Set-Cookie") or response.get("Cache-Control"):
            return response
        path = request.path
        for prefix, secs in RULES:
            if (path == prefix) if prefix in EXACT_ONLY else path.startswith(prefix):
                response["Cache-Control"] = f"public, max-age=60, s-maxage={secs}, stale-while-revalidate={secs * 12}"
                response["Vary"] = "Authorization, Accept-Language"
                break
        return response
