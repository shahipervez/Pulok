"""What the admin "Monitor" sees: who changed what (ActivityEvent), how the site is being used (RequestLog,
PageView), what broke (ErrorLog) and how the code changed (CodeFile snapshot + CodeChange diffs)."""
from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class ActivityEvent(models.Model):
    created = models.DateTimeField(auto_now_add=True, db_index=True)
    actor = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    actor_label = models.CharField(max_length=120, blank=True)
    action = models.CharField(max_length=20)  # created · updated · deleted · ran
    model = models.CharField(max_length=60, db_index=True)  # e.g. jobs.Job
    object_id = models.CharField(max_length=40, blank=True)
    object_repr = models.CharField(max_length=200, blank=True)
    changes = models.JSONField(default=dict, blank=True)  # field → [old, new]
    url = models.CharField(max_length=300, blank=True)  # where the change shows on the website
    source = models.CharField(max_length=20, default="site")  # site · django-admin · system

    class Meta:
        ordering = ["-created"]


class RequestLog(models.Model):
    created = models.DateTimeField(auto_now_add=True, db_index=True)
    method = models.CharField(max_length=8)
    path = models.CharField(max_length=300, db_index=True)
    route = models.CharField(max_length=200, blank=True)  # path with ids replaced, to group endpoints
    status = models.PositiveSmallIntegerField()
    ms = models.PositiveIntegerField()
    user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created"]


class PageView(models.Model):
    created = models.DateTimeField(auto_now_add=True, db_index=True)
    path = models.CharField(max_length=300, db_index=True)
    sid = models.CharField(max_length=40, blank=True)  # random per-tab id — counts visitors, identifies nobody
    user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created"]


class ErrorLog(models.Model):
    """Grouped by fingerprint: the same error repeating bumps `count` instead of adding rows."""
    side = models.CharField(max_length=10)  # backend · frontend
    fingerprint = models.CharField(max_length=64, db_index=True)
    message = models.CharField(max_length=500)
    detail = models.TextField(blank=True)  # traceback / stack
    path = models.CharField(max_length=300, blank=True)
    count = models.PositiveIntegerField(default=1)
    first_seen = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(auto_now=True, db_index=True)
    resolved = models.BooleanField(default=False)

    class Meta:
        ordering = ["-last_seen"]
        unique_together = [("side", "fingerprint")]


class CodeFile(models.Model):
    """The last scanned version of one source file."""
    path = models.CharField(max_length=300, unique=True)
    side = models.CharField(max_length=10)
    sha = models.CharField(max_length=64)
    content = models.TextField()
    updated = models.DateTimeField(auto_now=True)


class CodeChange(models.Model):
    created = models.DateTimeField(auto_now_add=True, db_index=True)
    scan = models.CharField(max_length=20, db_index=True)  # one id per scan, groups a batch of changes
    path = models.CharField(max_length=300)
    side = models.CharField(max_length=10)
    kind = models.CharField(max_length=10)  # added · modified · deleted
    plus = models.PositiveIntegerField(default=0)
    minus = models.PositiveIntegerField(default=0)
    diff = models.TextField(blank=True)

    class Meta:
        ordering = ["-created", "path"]
