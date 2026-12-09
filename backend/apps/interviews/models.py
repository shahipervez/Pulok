from django.conf import settings
from django.db import models


class InterviewSession(models.Model):
    STATUS = [("active", "Active"), ("completed", "Completed"), ("expired", "Time up")]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="interviews")
    major = models.CharField(max_length=20)
    role = models.CharField(max_length=120, blank=True)
    language = models.CharField(max_length=5, default="en")
    status = models.CharField(max_length=12, choices=STATUS, default="active")
    plan = models.JSONField(default=list)
    started_at = models.DateTimeField(auto_now_add=True)
    ends_at = models.DateTimeField()
    finished_at = models.DateTimeField(null=True, blank=True)
    report = models.JSONField(default=dict, blank=True)
    overall = models.PositiveSmallIntegerField(default=0)
    certificate = models.ForeignKey("certifications.Certificate", null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["-started_at"]


class InterviewTurn(models.Model):
    session = models.ForeignKey(InterviewSession, on_delete=models.CASCADE, related_name="turns")
    order = models.PositiveSmallIntegerField()
    kind = models.CharField(max_length=20)
    question = models.TextField()
    answer = models.TextField(blank=True)
    evaluation = models.JSONField(default=dict, blank=True)
    asked_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["order"]


class LiveInterview(models.Model):
    """A live voice interview for one job or role (apps/interviews/live.py): the plan of questions, each turn's
    answer and score, follow-ups the interviewer added, and the final report that is read out loud."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="live_interviews")
    job = models.ForeignKey("jobs.Job", on_delete=models.SET_NULL, null=True, blank=True)
    job_title = models.CharField(max_length=160)
    company = models.CharField(max_length=140, blank=True)
    track = models.CharField(max_length=20)
    track_name = models.CharField(max_length=60)
    plan = models.JSONField(default=list)
    turns = models.JSONField(default=list, blank=True)
    pos = models.PositiveSmallIntegerField(default=0)
    followups = models.PositiveSmallIntegerField(default=0)
    status = models.CharField(max_length=10, default="active")  # active · done
    report = models.JSONField(default=dict, blank=True)
    score = models.PositiveSmallIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user} · {self.job_title} · {self.score}"
