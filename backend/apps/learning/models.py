from django.conf import settings
from django.db import models


class UserRoadmap(models.Model):
    """A roadmap a person saved: built in the chat, forked from a curated one, or made from scratch in the builder.
    `sections` = [{title, nodes: [{id, title, hours, optional, known?, custom?, notes?}]}]."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="roadmaps")
    title = models.CharField(max_length=80)
    goal = models.CharField(max_length=200, blank=True)
    source = models.CharField(max_length=40, blank=True)  # curated slug it started from
    emoji = models.CharField(max_length=8, default="✨")
    hue = models.PositiveSmallIntegerField(default=260)
    sections = models.JSONField(default=list)
    plan = models.JSONField(default=dict, blank=True)
    progress = models.JSONField(default=dict, blank=True)  # node id → done | doing | skip
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.user} · {self.title}"


class RoadmapProgress(models.Model):
    """Progress on a curated roadmap (by slug)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="roadmap_progress")
    slug = models.CharField(max_length=40)
    progress = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("user", "slug")]
