"""AUTOPILOT — the job search on autopilot, free.
Every morning it picks the new roles that fit you, finds who to write to, drafts a short email in your voice,
reminds you to follow up after 3, 5 and 7 days, and tells you the moment a company opens your page."""
import secrets

from django.conf import settings
from django.db import models
from django.utils import timezone

TONES = [("warm", "Warm"), ("formal", "Formal"), ("bold", "Bold")]
LANGS = [("en", "English"), ("bn", "Bangla")]
SIZES = [("any", "Any"), ("startup", "Startup / small"), ("local", "Local company"), ("large", "Large / multinational"), ("govt", "Government")]


def _slug():
    return secrets.token_urlsafe(6).replace("-", "a").replace("_", "b").lower()


class Pilot(models.Model):
    """One person's autopilot: what they want and how their emails should sound."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="pilot")
    active = models.BooleanField(default=True)
    roles = models.JSONField(default=list, help_text="Roles the person wants, e.g. ['Software Engineer', 'QA']")
    categories = models.JSONField(default=list, blank=True, help_text="Job category ids (apps.jobs.categories)")
    locations = models.JSONField(default=list, blank=True, help_text="Cities / divisions; 'Remote' for remote work; empty = anywhere")
    salary_floor = models.PositiveIntegerField(null=True, blank=True, help_text="BDT per month; postings that state less are skipped")
    company_size = models.CharField(max_length=10, choices=SIZES, default="any")
    job_types = models.JSONField(default=list, blank=True, help_text="full_time, internship, trainee, part_time…; empty = any")
    tone = models.CharField(max_length=8, choices=TONES, default="warm")
    lang = models.CharField(max_length=2, choices=LANGS, default="en")
    pitch = models.CharField(max_length=240, blank=True, help_text="One true line about you the emails can lead with")
    proof = models.JSONField(default=list, blank=True, help_text="[{title, url}] — things you made")
    per_day = models.PositiveSmallIntegerField(default=8)
    slug = models.SlugField(max_length=24, unique=True, default=_slug)
    page_on = models.BooleanField(default=True, help_text="Public page that the emails link to")
    email_alerts = models.BooleanField(default=True, help_text="Email me when a company opens my page / a follow-up is due")
    last_drop = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Autopilot · {self.user}"


class Match(models.Model):
    """A role the morning drop picked for someone, with why it fits."""
    STATUS = [("new", "New"), ("saved", "Saved"), ("skipped", "Skipped"), ("sent", "Emailed"), ("replied", "Replied"),
              ("interview", "Interview"), ("offer", "Offer"), ("closed", "Closed")]
    pilot = models.ForeignKey(Pilot, on_delete=models.CASCADE, related_name="matches")
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE, related_name="pilot_matches")
    score = models.PositiveSmallIntegerField(default=0)
    reasons = models.JSONField(default=list)
    gaps = models.JSONField(default=list, blank=True)
    caution = models.CharField(max_length=200, blank=True, help_text="Why this posting looks risky (asks for money…)")
    status = models.CharField(max_length=10, choices=STATUS, default="new")
    drop_date = models.DateField(default=timezone.localdate)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("pilot", "job")]
        ordering = ["-drop_date", "-score"]


class Pitch(models.Model):
    """The short email for one match, plus its follow-ups."""
    match = models.OneToOneField(Match, on_delete=models.CASCADE, related_name="pitch")
    to_email = models.EmailField(blank=True)
    to_name = models.CharField(max_length=120, blank=True)
    contact_kind = models.CharField(max_length=20, blank=True, help_text="posting / company / manual")
    subject = models.CharField(max_length=200)
    body = models.TextField()
    tone = models.CharField(max_length=8, choices=TONES, default="warm")
    lang = models.CharField(max_length=2, choices=LANGS, default="en")
    token = models.CharField(max_length=16, unique=True, null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    followups = models.JSONField(default=list, blank=True, help_text="[{day, due, subject, body, sent_at}]")
    reminders = models.BooleanField(default=True)
    opened_at = models.DateTimeField(null=True, blank=True)
    opens = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *a, **kw):
        if not self.token:
            self.token = secrets.token_urlsafe(9)[:12]
        super().save(*a, **kw)


class PageOpen(models.Model):
    """Someone opened the person's page — from one of their emails (pitch set) or directly."""
    pilot = models.ForeignKey(Pilot, on_delete=models.CASCADE, related_name="opens")
    pitch = models.ForeignKey(Pitch, null=True, blank=True, on_delete=models.SET_NULL, related_name="page_opens")
    created_at = models.DateTimeField(auto_now_add=True)
    seen = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]


class JobOfDay(models.Model):
    """One hand-picked-by-rules fresher role a day, free for everyone."""
    date = models.DateField(unique=True)
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE, related_name="+")

    class Meta:
        ordering = ["-date"]
