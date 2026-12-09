from django.urls import path

from . import views

urlpatterns = [
    path("activity/", views.Activity.as_view()),
    path("traffic/", views.Traffic.as_view()),
    path("errors/", views.Errors.as_view()),
    path("code/", views.Code.as_view()),
    path("code/<int:pk>/", views.CodeDiff.as_view()),
    path("beacon/", views.Beacon.as_view()),
]
