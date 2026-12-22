"""Things that keep the site quick on a small server must not change what visitors see."""
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import OperationalError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from unittest import mock

from apps.jobs.models import Company, Job, JobApplication
from apps.monitor import activity
from apps.monitor.models import RequestLog


@override_settings(JOB_LIST_CACHE=60)
class JobListCacheTests(TestCase):
    def setUp(self):
        cache.clear()
        co = Company.objects.create(name="Speed Ltd", slug="speed-ltd")
        self.jobs = [Job.objects.create(company=co, title=f"Officer {i}", location="Dhaka") for i in range(3)]
        self.user = get_user_model().objects.create_user(email="fast@example.com", password="x-Long-pass-1")

    def tearDown(self):
        cache.clear()

    def test_second_visitor_costs_no_job_queries(self):
        c = APIClient()
        first = c.get("/api/jobs/").json()
        with mock.patch("apps.jobs.views.open_jobs") as q:
            self.assertEqual(c.get("/api/jobs/").json(), first)
            q.assert_not_called()
        self.assertEqual(c.get("/api/jobs/?q=Officer 1").json()["total"], 1)  # another search is another list

    def test_own_status_is_never_shared(self):
        JobApplication.objects.create(user=self.user, job=self.jobs[0], channel="email", status="sent")
        me, other = APIClient(), APIClient()
        me.force_authenticate(self.user)
        mine = {j["id"]: j["my_status"] for j in me.get("/api/jobs/").json()["jobs"]}
        self.assertEqual(mine[self.jobs[0].id], "sent")
        self.assertEqual({j["my_status"] for j in other.get("/api/jobs/").json()["jobs"]}, {None})


@override_settings(REQUEST_LOG_BATCH=3)
class RequestLogBatchTests(TestCase):
    def setUp(self):
        activity._pending.clear()
        activity._flushed["at"] = activity.time.monotonic()

    tearDown = setUp

    def test_written_together_and_kept_when_the_database_is_busy(self):
        c = APIClient()
        c.get("/api/config/"); c.get("/api/config/")
        self.assertEqual(RequestLog.objects.count(), 0)
        with mock.patch.object(RequestLog.objects, "bulk_create", side_effect=OperationalError("database is locked")):
            self.assertEqual(c.get("/api/config/").status_code, 200)
        self.assertEqual(len(activity._pending), 3)
        c.get("/api/config/")
        self.assertEqual(RequestLog.objects.count(), 4)
