"""Jobs in Bangladesh from Careerjet's official publisher API (https://www.careerjet.com.bd/partners/api/).

* Needs a free publisher API key: set CAREERJET_API_KEY in .env (Careerjet → Publisher account). Without it this source is off.
* Careerjet's robots.txt forbids reading its job pages, search and RSS, so jobs come only through this API.
* Each job keeps Careerjet's own tracking link as its "Apply" link, as the API terms ask.
* Searches a few keywords (CAREERJET_KEYWORDS, comma separated) — by default pharma and telecom first.
* Jobs that no longer come back are closed. Turn the source off by removing the key.
"""
import base64
import hashlib
import logging
import os
import re
import time
import urllib.parse
from datetime import datetime
from email.utils import parsedate_to_datetime

from django.utils import timezone
from django.utils.text import slugify

from . import ats as A
from .models import Company, Job

log = logging.getLogger(__name__)
API = "https://search.api.careerjet.net/v4/query"
PREFIX = "cj:"
DEFAULT_KEYWORDS = "pharmaceutical,medical promotion officer,pharmacist,telecom,telecommunication,network engineer"
# the industry a new employer gets, from the keyword that found it (only when we know nothing else about it)
INDUSTRY_OF = {"pharma": "Pharmaceuticals", "medical promotion": "Pharmaceuticals", "pharmacist": "Pharmaceuticals",
               "telecom": "Telecom", "network": ""}


def key():
    return os.environ.get("CAREERJET_API_KEY", "").strip()


def _company(name, industry):
    name = re.sub(r"\s+", " ", name or "").strip()[:140]
    if not name:
        return None
    c = Company.objects.filter(name__iexact=name).first()
    if c:
        return c
    base = slugify(name)[:150] or "company"
    slug, n = base, 2
    while Company.objects.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return Company.objects.create(name=name, slug=slug, industry=industry, city="Bangladesh")


def _when(s):
    try:
        return parsedate_to_datetime(s) if s else None
    except (TypeError, ValueError):
        return None


def import_careerjet(fetch=A.http, sleep=time.sleep, now=None, max_pages=3):
    now = now or timezone.now()
    stats = {"source": "Careerjet", "created": 0, "updated": 0, "closed": 0, "skipped": 0, "error": ""}
    k = key()
    if not k:
        stats["error"] = "off — set CAREERJET_API_KEY (free Careerjet publisher key)"
        return stats
    auth = "Basic " + base64.b64encode(f"{k}:".encode()).decode()
    site = os.environ.get("SITE_URL", "https://sonarhorin.com")
    headers = {"Authorization": auth, "Referer": site + "/jobs"}
    seen, ok_calls = [], 0
    for kw in [x.strip() for x in os.environ.get("CAREERJET_KEYWORDS", DEFAULT_KEYWORDS).split(",") if x.strip()]:
        industry = next((v for k2, v in INDUSTRY_OF.items() if k2 in kw.lower()), "")
        for page in range(1, max_pages + 1):
            q = urllib.parse.urlencode({"locale_code": "en_BD", "keywords": kw, "sort": "date", "page": page, "page_size": 100,
                                        "fragment_size": 400, "user_ip": os.environ.get("CAREERJET_USER_IP", "127.0.0.1"),
                                        "user_agent": A.UA})
            try:
                st, d = fetch(f"{API}?{q}", headers=headers)
            except Exception as exc:  # noqa: BLE001
                stats["error"] = str(exc)[:200]
                break
            if st != 200 or not isinstance(d, dict) or d.get("type") != "JOBS":
                stats["error"] = f"Careerjet answered {st}: {str(d)[:120]}"
                break
            ok_calls += 1
            for j in d.get("jobs") or []:
                title = re.sub(r"\s+", " ", j.get("title") or "").strip()
                url = (j.get("url") or "").strip()
                company = _company(j.get("company"), industry)
                if not title or not url or not company:
                    stats["skipped"] += 1
                    continue
                ext = PREFIX + hashlib.sha1(f"{company.name}|{title}|{j.get('locations', '')}".encode()).hexdigest()[:20]
                seen.append(ext)
                text = A._text(j.get("description") or "")
                years = A.experience_years(text)
                sal_min = j.get("salary_min") if j.get("salary_currency_code") == "BDT" and j.get("salary_type") == "M" else None
                sal_max = j.get("salary_max") if sal_min else None
                fields = {
                    "title": title[:160], "location": (j.get("locations") or "Bangladesh")[:100], "remote": False,
                    "job_type": A._job_type(title, text, ""), "majors": A.infer_majors(title)[:120],
                    "experience_max_years": years, "experience_stated": years > 0 or bool(A.FRESHER_WORDS.search(text)),
                    "description": text, "requirements": A.extract_skills(title, text)[:12],
                    "salary_min": int(sal_min) if sal_min else None, "salary_max": int(sal_max) if sal_max else None,
                    "apply_channel": "portal", "apply_url": url[:200], "source": "import", "source_url": url[:200], "is_active": True,
                }
                job, created = Job.objects.update_or_create(company=company, external_id=ext, defaults=fields,
                                                            create_defaults={**fields, "posted_at": _when(j.get("date")) or now})
                stats["created" if created else "updated"] += 1
            if page >= int(d.get("pages") or 1):
                break
            sleep(1)
    if ok_calls:  # only close when Careerjet actually answered
        stats["closed"] = (Job.objects.filter(external_id__startswith=PREFIX, is_active=True)
                           .exclude(external_id__in=seen).update(is_active=False))
    return stats
