from django.urls import path

from . import views

urlpatterns = [
    path("roadmaps/", views.Roadmaps.as_view()),
    path("roadmaps/<slug:slug>/", views.RoadmapDetail.as_view()),
    path("nodes/", views.NodeSearch.as_view()),
    path("nodes/<slug:node_id>/", views.NodeDoc.as_view()),
    path("progress/", views.Progress.as_view()),
    path("mine/", views.MineList.as_view()),
    path("mine/<int:pk>/", views.MineDetail.as_view()),
    path("chat/", views.Chat.as_view()),
]
