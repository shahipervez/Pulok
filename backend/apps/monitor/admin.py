from django.contrib import admin

from .models import ActivityEvent, ErrorLog


@admin.register(ActivityEvent)
class ActivityEventAdmin(admin.ModelAdmin):
    list_display = ("created", "actor_label", "action", "model", "object_repr", "source")
    list_filter = ("action", "model", "source")
    search_fields = ("object_repr", "actor_label")


@admin.register(ErrorLog)
class ErrorLogAdmin(admin.ModelAdmin):
    list_display = ("last_seen", "side", "message", "count", "resolved")
    list_filter = ("side", "resolved")
