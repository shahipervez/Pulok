"""AUTOPILOT engine — rule-based, free, no API key.

  match      score live roles against what the person wants (role, field, city, pay floor, job type, company kind)
  contact    who to write to: the posting's own address, then the company's HR inbox; never a guessed address
  write      a short email in the person's voice (warm / formal / bold, English or Bangla) from true facts only:
             their name, degree, skills the posting asks for, their one-line pitch and something they made
  follow-up  short nudges 3, 5 and 7 days after sending
  page       a public page the email links to; opening it from an email tells the person which company looked
Nothing is ever sent for the person: every email opens in their own Gmail (or mail app) for them to send.
"""
import datetime as dt
import hashlib
import re
from urllib.parse import quote

from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone

from apps.jobs.categories import LABELS, categorize, division_of
from apps.jobs.models import Job

from .models import Match, Pilot, Pitch

WINDOW_DAYS = 14          # roles posted in the last two weeks are "live and new"
POOL = 5000               # newest roles scored per drop
MIN_SCORE = 35
FOLLOW_DAYS = (3, 5, 7)
MAX_PER_DAY = 25

# ---------------------------------------------------------------- scam guard
SCAM = [
    (r"registration fee|processing fee|security deposit|training fee|joining fee|application fee", "asks for a fee"),
    (r"\b(bkash|bikash|nagad|rocket)\b.{0,40}\b(send|pay|payment|fee|tk|taka)", "asks for mobile-money payment"),
    (r"জামানত|রেজিস্ট্রেশন ফি|প্রসেসিং ফি|ট্রেনিং ফি", "asks for a fee"),
    (r"earn (?:tk\.?|bdt|\$)?\s?\d[\d,]* (?:daily|per day)|work from home.{0,30}daily (?:income|earning)", "promises easy daily money"),
]


def caution(job):
    text = f"{job.title} {job.description}".lower()
    for rx, why in SCAM:
        if re.search(rx, text, re.I):
            return why
    return ""


# ---------------------------------------------------------------- matching
SKILL_WORDS = [
    "python", "java", "javascript", "typescript", "react", "node", "django", "laravel", "php", "sql", "mysql", "postgresql",
    "excel", "power bi", "tableau", "figma", "photoshop", "illustrator", "autocad", "solidworks", "matlab", "c++", "c#", ".net",
    "flutter", "kotlin", "swift", "android", "aws", "docker", "linux", "git", "machine learning", "data analysis", "seo",
    "content writing", "communication", "presentation", "negotiation", "english", "accounting", "tally", "sap", "erp",
    "merchandising", "quality control", "customer service", "sales", "digital marketing", "social media", "research",
]


def _words(s):
    return {w for w in re.findall(r"[a-zঀ-৿][a-z0-9+#.ঀ-৿]*", (s or "").lower()) if len(w) > 1}


STOP = {"and", "the", "for", "of", "in", "at", "senior", "junior", "sr", "jr", "executive", "officer", "assistant", "associate", "-", "&"}


def user_skills(user):
    return [s.strip() for s in (user.skills or "").split(",") if s.strip()]


def _company_kind(job, sizes):
    c = job.company
    if categorize(job) == "govt":
        return "govt"
    n = sizes.get(c.id, 0)
    if c.verified or c.is_partner or n >= 20:
        return "large"
    if n <= 3:
        return "startup"
    return "local"


def score_job(pilot, job, skills, sizes=None):
    """(score 0-100, reasons, gaps) or None when the job breaks a hard rule (city, pay floor, job type, company kind)."""
    title = f" {job.title.lower()} "
    text = f"{job.title} {job.description} {' '.join(job.requirements or [])}".lower()
    reasons, s = [], 0

    # hard rules first
    if pilot.job_types and job.job_type not in pilot.job_types:
        return None
    if pilot.salary_floor and job.salary_max and job.salary_max < pilot.salary_floor:
        return None
    if pilot.locations:
        locs = [l.lower() for l in pilot.locations]
        want_remote = "remote" in locs
        div = division_of(job.location).lower()
        here = any(l != "remote" and (l in (job.location or "").lower() or l == div) for l in locs)
        if not (here or (want_remote and job.remote)):
            return None
        if here:
            s += 10; reasons.append({"k": "city", "en": f"In {job.location}", "bn": f"{job.location}-এ"})
        else:
            s += 10; reasons.append({"k": "remote", "en": "Remote", "bn": "রিমোট"})
    if sizes is not None and pilot.company_size != "any" and _company_kind(job, sizes) != pilot.company_size:
        return None

    # the role
    best = 0
    for role in pilot.roles:
        r = role.lower().strip()
        if not r:
            continue
        if f" {r} " in title or r in title:
            best = max(best, 42)
        else:
            rw = _words(r) - STOP
            if rw:
                hit = len(rw & _words(title)) / len(rw)
                best = max(best, int(30 * hit))
    if best:
        s += best
        reasons.append({"k": "role", "en": "The role you asked for" if best >= 42 else "Close to the role you want",
                        "bn": "তুমি যে পদ চেয়েছ" if best >= 42 else "তোমার পছন্দের পদের কাছাকাছি"})
    cat = categorize(job)
    if cat in (pilot.categories or []):
        s += 18
        en, bn = LABELS.get(cat, ("", ""))
        reasons.append({"k": "field", "en": f"Your field: {en}", "bn": f"তোমার ফিল্ড: {bn}"})
    if not best and cat not in (pilot.categories or []):
        return None  # neither the role nor the field — not for this person

    # skills the posting asks for that the person has
    have = [k for k in skills if len(k) > 1 and k.lower() in text][:4]
    if have:
        s += min(20, 6 * len(have))
        reasons.append({"k": "skills", "en": "You have " + ", ".join(have), "bn": "তোমার আছে: " + ", ".join(have)})
    lower = {k.lower() for k in skills}
    gaps = [w for w in SKILL_WORDS if w not in lower and re.search(r"(?<![a-z])" + re.escape(w) + r"(?![a-z+#])", text)][:3]

    if job.experience_max_years <= 1 and job.experience_stated:
        s += 8; reasons.append({"k": "fresher", "en": "Fresher friendly", "bn": "ফ্রেশারদের জন্য"})
    elif not job.experience_stated:
        s += 3
    age = (timezone.now() - job.posted_at).days
    if age <= 1:
        s += 6; reasons.append({"k": "new", "en": "Posted today", "bn": "আজ পোস্ট হয়েছে"})
    elif age <= 3:
        s += 3
    if pilot.salary_floor and job.salary_min and job.salary_min >= pilot.salary_floor:
        s += 4; reasons.append({"k": "pay", "en": "Pays above your floor", "bn": "তোমার চাওয়া বেতনের বেশি"})
    if job.deadline and (job.deadline - timezone.localdate()).days <= 3:
        reasons.append({"k": "soon", "en": "Deadline soon", "bn": "ডেডলাইন কাছে"})
    return min(100, s), reasons, gaps


def candidates(pilot, exclude_matched=True):
    since = timezone.now() - dt.timedelta(days=WINDOW_DAYS)
    qs = (Job.objects.filter(is_active=True, posted_at__gte=since, experience_max_years__lte=2)
          .filter(Q(deadline__isnull=True) | Q(deadline__gte=timezone.localdate()))
          .select_related("company").order_by("-posted_at"))
    if exclude_matched and pilot.pk:
        qs = qs.exclude(pilot_matches__pilot=pilot)
    return qs[:POOL]


def _sizes(jobs):
    ids = {j.company_id for j in jobs}
    return dict(Job.objects.filter(is_active=True, company_id__in=ids).values_list("company_id").annotate(n=Count("id")))


def rank(pilot, limit=None, exclude_matched=True):
    jobs = list(candidates(pilot, exclude_matched))
    sizes = _sizes(jobs) if pilot.company_size != "any" else None
    skills = user_skills(pilot.user)
    out = []
    for j in jobs:
        r = score_job(pilot, j, skills, sizes)
        if r and r[0] >= MIN_SCORE:
            out.append((r[0], j, r[1], r[2]))
    out.sort(key=lambda x: (-x[0], -x[1].posted_at.timestamp()))
    return out[:limit] if limit else out


def free_run(pilot):
    """Before anything is saved: how many live roles fit, and the three best."""
    ranked = rank(pilot, exclude_matched=False)
    return {"count": len(ranked), "today": sum(1 for x in ranked if (timezone.now() - x[1].posted_at).days < 1),
            "sample": [job_card(j, s, r) for s, j, r, _ in ranked[:3]]}


def run_drop(pilot, force=False):
    """Today's drop: the best new roles, each with a drafted email. Once a day unless forced (Refresh)."""
    today = timezone.localdate()
    if pilot.last_drop == today and not force:
        return 0
    n = max(1, min(MAX_PER_DAY, pilot.per_day))
    made = 0
    for s, job, reasons, gaps in rank(pilot, limit=n):
        m, created = Match.objects.get_or_create(pilot=pilot, job=job, defaults={
            "score": s, "reasons": reasons, "gaps": gaps, "caution": caution(job), "drop_date": today})
        if created:
            draft_pitch(m)
            made += 1
    pilot.last_drop = today
    pilot.save(update_fields=["last_drop", "updated_at"])
    return made


def morning_run(now=None):
    """Called by the background scheduler: every active autopilot gets its drop after 7 am Dhaka time."""
    now = timezone.localtime(now)
    if now.hour < 7:
        return 0
    total = 0
    for p in Pilot.objects.filter(active=True).exclude(last_drop=now.date()).select_related("user"):
        try:
            total += run_drop(p)
        except Exception:  # one bad profile never stops the others
            continue
    return total


# ---------------------------------------------------------------- contact
def contact(job):
    """Who to write to. Only addresses the employer published — no guessing people's addresses."""
    if job.apply_email:
        return {"email": job.apply_email, "kind": "posting", "label": "From the posting"}
    if job.company.apply_email:
        return {"email": job.company.apply_email, "kind": "company", "label": "Company HR inbox"}
    return {"email": "", "kind": "", "label": ""}


def contact_help(job):
    """Where to find the hiring person yourself (links only; nothing is scraped)."""
    c = job.company
    q = quote(f"{c.name} HR recruiter")
    out = [{"k": "linkedin", "url": f"https://www.linkedin.com/search/results/people/?keywords={q}", "en": "Find their HR team on LinkedIn",
            "bn": "লিংকডইনে তাদের এইচআর খোঁজো"}]
    if c.website:
        out.append({"k": "site", "url": c.website, "en": "Company website (Contact / Careers page)", "bn": "কোম্পানির ওয়েবসাইট"})
    if job.apply_url:
        out.append({"k": "apply", "url": job.apply_url, "en": "Apply on their site too", "bn": "তাদের সাইটেও আবেদন করো"})
    return out


# ---------------------------------------------------------------- writing
def page_url(pilot, pitch=None):
    base = settings.SITE_URL.rstrip("/")
    return f"{base}/p/{pilot.slug}" + (f"?r={pitch.token}" if pitch and pitch.token else "")


def _first(name):
    return (name or "").split()[0] if name else ""


def _pick(options, seed):
    return options[int(hashlib.md5(seed.encode()).hexdigest(), 16) % len(options)]


def write_email(*, name, major="", university="", year=None, skills=(), pitch="", proof=None, title, company,
                to_name="", tone="warm", lang="en", link="", seed=""):
    """Short (under ~120 words), specific, true. Returns (subject, body)."""
    sk = list(skills)[:3]
    hello_name = _first(to_name)
    if lang == "bn":
        hi = f"প্রিয় {hello_name}," if hello_name else "প্রিয় হায়ারিং টিম,"
        who = f"আমি {name}" + (f", {university} থেকে {major} পড়েছি" if university and major else (f", {major} গ্র্যাজুয়েট" if major else "")) + "।"
        if year:
            who = who[:-1] + f" ({year})।"
        lead = {"warm": f"{company}-এর {title} পদটি দেখে খুব আগ্রহী হলাম।",
                "formal": f"{company}-এর {title} পদের জন্য আগ্রহ জানাতে লিখছি।",
                "bold": f"{company}-এর {title} পদের জন্য আমি তৈরি, তাই সরাসরি লিখছি।"}[tone]
        lines = [hi, "", lead + " " + who]
        if pitch:
            lines.append(pitch.strip())
        if sk:
            lines.append(f"পোস্টিংয়ে যা চাওয়া হয়েছে তার মধ্যে আমার আছে: {', '.join(sk)}।")
        if proof:
            lines.append(f"আমার একটি কাজ: {proof['title']} — {proof['url']}")
        if link:
            lines.append(f"আমার সম্পর্কে এক পাতায়: {link}")
        lines += ["", {"warm": "১০ মিনিট কথা বলার সুযোগ পেলে খুশি হব।", "formal": "আপনার সুবিধামতো সময়ে কথা বলার সুযোগ পেলে কৃতজ্ঞ থাকব।",
                       "bold": "এই সপ্তাহে ১০ মিনিট সময় হবে?"}[tone], "", "ধন্যবাদ,", name]
        subject = _pick([f"{title} পদ — {name}", f"{company}-এ {title}: একটি ছোট পরিচয়", f"{title} — ফ্রেশার, কাজ শুরু করতে প্রস্তুত"], seed + "s")
        return subject, "\n".join(lines)

    hi = f"Hi {hello_name}," if hello_name else ("Dear Hiring Team," if tone == "formal" else "Hi there,")
    school = f" from {university}" if university else ""
    who = f"I'm {name}, a {major} graduate{school}" if major else f"I'm {name}{school}"
    who += f" ({year})." if year else "."
    lead = {"warm": _pick([f"I saw the {title} role at {company} and it's exactly the work I want to do.",
                           f"The {title} opening at {company} caught my eye straight away."], seed + "l"),
            "formal": f"I am writing about the {title} position at {company}.",
            "bold": _pick([f"I want to be your next {title} at {company}, so I'm writing to you directly.",
                           f"Short version: I'd be a strong {title} for {company}."], seed + "l")}[tone]
    lines = [hi, "", lead + " " + who]
    if pitch:
        lines.append(pitch.strip())
    if sk:
        lines.append(f"From what the posting asks for, I bring {', '.join(sk[:-1]) + ' and ' + sk[-1] if len(sk) > 1 else sk[0]}.")
    if proof:
        lines.append(f"Something I made: {proof['title']} — {proof['url']}")
    if link:
        lines.append(f"A one-page look at my work: {link}")
    close = {"warm": "Would you be open to a 10-minute chat this week?",
             "formal": "I would be grateful for the chance to speak at a time that suits you.",
             "bold": "Do you have 10 minutes this week?"}[tone]
    lines += ["", close, "", "Thanks," if tone != "formal" else "Kind regards,", name]
    subject = _pick([f"{title} — {name}", f"{title} at {company}: a short note", f"Fresher for your {title} role"], seed + "s")
    return subject, "\n".join(lines)


def _facts(pilot, job):
    u = pilot.user
    text = f"{job.title} {job.description} {' '.join(job.requirements or [])}".lower()
    skills = [k for k in user_skills(u) if k.lower() in text]  # only skills the posting actually asks for
    return {
        "name": u.full_name or u.email.split("@")[0], "major": u.get_major_display() if u.major else "",
        "university": u.university, "year": u.graduation_year, "skills": skills, "pitch": pilot.pitch,
        "proof": (pilot.proof or [None])[0] if pilot.proof else None,
    }


def draft_pitch(match, tone=None, lang=None, to_name=None):
    """Write (or rewrite) the email for one match. The contact found for the job is kept unless the person changed it."""
    p, job = match.pilot, match.job
    pitch = Pitch.objects.filter(match=match).first()
    if pitch is None:
        c = contact(job)
        pitch = Pitch(match=match, to_email=c["email"], contact_kind=c["kind"], subject="", body="")
        pitch.save()  # gets its tracking token
    pitch.tone = tone or pitch.tone or p.tone
    pitch.lang = lang or pitch.lang or p.lang
    if to_name is not None:
        pitch.to_name = to_name.strip()[:120]
    pitch.subject, pitch.body = write_email(
        **_facts(p, job), title=job.title, company=job.company.name, to_name=pitch.to_name, tone=pitch.tone, lang=pitch.lang,
        link=page_url(p, pitch) if p.page_on else "", seed=f"{match.pk}-{pitch.tone}-{pitch.lang}")
    pitch.save()
    return pitch


def followup_text(pitch, n, lang):
    job = pitch.match.job
    name = pitch.match.pilot.user.full_name
    hi = _first(pitch.to_name)
    if lang == "bn":
        body = {3: f"{'প্রিয় ' + hi + ',' if hi else 'নমস্কার,'}\n\n{job.title} পদ নিয়ে আমার আগের ইমেইলটি একবার মনে করিয়ে দিচ্ছি। এখনো খুব আগ্রহী — একটি ছোট কথা হলে ভালো লাগবে।\n\nধন্যবাদ,\n{name}",
                5: f"{'প্রিয় ' + hi + ',' if hi else 'নমস্কার,'}\n\n{job.company.name}-এর {job.title} পদ নিয়ে আবার লিখছি। আমার কাজ এক পাতায়: {page_url(pitch.match.pilot, pitch)}\n\nধন্যবাদ,\n{name}",
                7: f"{'প্রিয় ' + hi + ',' if hi else 'নমস্কার,'}\n\nশেষবার লিখছি, বিরক্ত করতে চাই না। পদটি যদি এখনো খোলা থাকে, আমি প্রস্তুত। শুভকামনা।\n\n{name}"}[n]
        return f"Re: {pitch.subject}", body
    body = {3: f"Hi{' ' + hi if hi else ''},\n\nJust bringing my note about the {job.title} role back to the top of your inbox. I'm still very keen and happy to chat whenever suits you.\n\nThanks,\n{name}",
            5: f"Hi{' ' + hi if hi else ''},\n\nFollowing up on the {job.title} role at {job.company.name}. In case it helps, here's my work on one page: {page_url(pitch.match.pilot, pitch)}\n\nThanks,\n{name}",
            7: f"Hi{' ' + hi if hi else ''},\n\nLast note from me, I don't want to crowd your inbox. If the {job.title} role is still open, I'd love to be considered. All the best either way.\n\n{name}"}[n]
    return f"Re: {pitch.subject}", body


def mark_sent(pitch, when=None):
    when = when or timezone.now()
    pitch.sent_at = when
    pitch.followups = []
    for d in FOLLOW_DAYS:
        s, b = followup_text(pitch, d, pitch.lang)
        pitch.followups.append({"day": d, "due": (timezone.localdate(when) + dt.timedelta(days=d)).isoformat(), "subject": s, "body": b, "sent_at": None})
    pitch.save()
    m = pitch.match
    if m.status in ("new", "saved"):
        m.status = "sent"
        m.save(update_fields=["status", "updated_at"])


def compose_urls(to, subject, body):
    q = f"to={quote(to)}&su={quote(subject)}&body={quote(body)}"
    return {"gmail": f"https://mail.google.com/mail/?view=cm&fs=1&{q}",
            "mailto": f"mailto:{quote(to)}?subject={quote(subject)}&body={quote(body)}"}


# ---------------------------------------------------------------- cards
def job_card(job, score=None, reasons=None):
    cat = categorize(job)
    en, bn = LABELS.get(cat, ("Other roles", "অন্যান্য"))
    c = job.company
    return {"id": job.id, "title": job.title, "company": {"name": c.name, "slug": c.slug, "color": c.color, "website": c.website},
            "location": job.location, "remote": job.remote, "job_type": job.job_type, "salary_min": job.salary_min, "salary_max": job.salary_max,
            "posted_at": job.posted_at, "deadline": job.deadline, "category": {"id": cat, "en": en, "bn": bn},
            "fresher": job.experience_max_years <= 1 and job.experience_stated, "apply_url": job.apply_url,
            **({"score": score, "reasons": reasons} if score is not None else {})}


# ---------------------------------------------------------------- job of the day
def pick_of_day(day):
    from .models import JobOfDay
    hit = JobOfDay.objects.filter(date=day).select_related("job__company").first()
    if hit:
        return hit.job
    start = timezone.make_aware(dt.datetime.combine(day - dt.timedelta(days=3), dt.time()))
    end = timezone.make_aware(dt.datetime.combine(day + dt.timedelta(days=1), dt.time()))
    used = JobOfDay.objects.values_list("job_id", flat=True)
    pool = list(Job.objects.filter(is_active=True, posted_at__gte=start, posted_at__lt=end, experience_max_years__lte=1)
                .exclude(id__in=used).select_related("company").order_by("-posted_at")[:600])
    pool = [j for j in pool if len(j.description or "") > 250 and not caution(j)] or pool

    def quality(j):
        q = (8 if j.salary_min else 0) + (6 if j.company.verified else 0) + (4 if j.company.logo_source or j.company.logo else 0)
        q += 4 if j.experience_stated else 0
        q += 3 if j.deadline else 0
        return q + int(hashlib.md5(f"{day}{j.id}".encode()).hexdigest(), 16) % 5
    if not pool:
        return None
    best = max(pool, key=quality)
    JobOfDay.objects.get_or_create(date=day, defaults={"job": best})
    return best
