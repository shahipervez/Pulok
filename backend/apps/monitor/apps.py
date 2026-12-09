from django.apps import AppConfig


class MonitorConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.monitor"

    def ready(self):
        from . import activity  # noqa: F401  — connects the save/delete/error signals
