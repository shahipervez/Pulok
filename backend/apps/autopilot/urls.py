from django.urls import path

from . import views

urlpatterns = [
    path("options/", views.Options.as_view()),
    path("pilot/", views.PilotView.as_view()),
    path("preview/", views.Preview.as_view()),
    path("drop/", views.Drop.as_view()),
    path("plan/", views.Plan.as_view()),
    path("prepare/", views.Prepare.as_view()),
    path("matches/", views.Matches.as_view()),
    path("matches/<int:pk>/", views.MatchDetail.as_view()),
    path("matches/<int:pk>/pitch/", views.PitchView.as_view()),
    path("matches/<int:pk>/sent/", views.Sent.as_view()),
    path("matches/<int:pk>/followups/<int:day>/sent/", views.FollowupSent.as_view()),
    path("followups/", views.Followups.as_view()),
    path("stats/", views.Stats.as_view()),
    path("opens/", views.Opens.as_view()),
    path("page/<slug:slug>/", views.PublicPage.as_view()),
    path("jotd/", views.JotD.as_view()),
    path("tools/cold-email/", views.ColdEmail.as_view()),
]
