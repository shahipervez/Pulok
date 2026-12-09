from django.contrib import admin

from .models import RoadmapProgress, UserRoadmap


@admin.register(UserRoadmap)
class UserRoadmapAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "source", "updated_at")
    search_fields = ("title", "goal", "user__email")


@admin.register(RoadmapProgress)
class RoadmapProgressAdmin(admin.ModelAdmin):
    list_display = ("slug", "user", "updated_at")
