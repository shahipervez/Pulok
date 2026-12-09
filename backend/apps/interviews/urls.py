from django.urls import path

from . import views

urlpatterns = [
    path("live/", views.LiveListStart.as_view()),
    path("live/<int:pk>/", views.LiveDetail.as_view()),
    path("live/<int:pk>/answer/", views.LiveAnswer.as_view()),
    path("live/<int:pk>/end/", views.LiveEnd.as_view()),
    path("start/", views.StartInterviewView.as_view()),
    path("history/", views.InterviewHistoryView.as_view()),
    path("<int:pk>/", views.InterviewDetailView.as_view()),
    path("<int:pk>/answer/", views.AnswerView.as_view()),
    path("<int:pk>/finish/", views.FinishInterviewView.as_view()),
]
