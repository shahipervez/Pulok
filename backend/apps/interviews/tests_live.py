from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from . import live, live_bank


class LiveEngineTests(TestCase):
    def test_role_track_from_title(self):
        self.assertEqual(live.pick_track("Machine Learning Engineer"), "ml")
        self.assertEqual(live.pick_track("Junior Data Scientist"), "ds")
        self.assertEqual(live.pick_track("Associate Product Manager"), "pm")
        self.assertEqual(live.pick_track("Backend Developer (Django)"), "backend")
        self.assertEqual(live.pick_track("Management Trainee Officer", major="BBA"), "cs")
        self.assertEqual(live.pick_track("Something unusual", major="EEE"), "electrical")

    def test_plan_shape(self):
        key, name, plan = live.build_plan("Machine Learning Engineer", "We need Python, TensorFlow and Docker.", seed=1)
        self.assertEqual((key, name), ("ml", "Machine Learning"))
        kinds = [q["kind"] for q in plan]
        self.assertEqual(kinds[0], "intro")
        self.assertEqual(kinds[-1], "closing")
        self.assertIn("behavioural", kinds)
        self.assertGreaterEqual(kinds.count("role"), 4)
        self.assertEqual(len({q["id"] for q in plan}), len(plan))

    def test_scoring_is_about_content(self):
        q = next(x for x in live_bank.TRACKS["ml"]["questions"] if x["q"].startswith("What is overfitting"))
        strong = ("Overfitting is when the model memorises the training data — training accuracy is high but validation "
                  "accuracy on unseen data is low. In my project I trained a random forest and saw a 20% gap, so I used "
                  "k-fold cross-validation, added L2 regularization and early stopping, and collected more data.")
        weak = "Um, I think maybe it is like when the model is, you know, not good. I'm not sure."
        s, w = live.score_answer(q, strong, 40), live.score_answer(q, weak, 15)
        self.assertGreater(s["score"], 75)
        self.assertLess(w["score"], 40)
        self.assertGreater(w["fillers"], 2)
        self.assertEqual(live.score_answer(q, "", 3)["score"], 0)
        self.assertIsNotNone(live.follow_up({**q, "id": "q1", "kind": "role"}, w))
        self.assertIsNone(live.follow_up({**q, "id": "q1", "kind": "role"}, s))


class LiveApiTests(TestCase):
    def setUp(self):
        self.u = get_user_model().objects.create_user(email="live@example.test", password="x-test-pass-1")
        self.c = APIClient()
        self.c.force_authenticate(self.u)

    def test_full_interview_ends_with_spoken_score(self):
        r = self.c.post("/api/interviews/live/", {"role": "Data Scientist"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertIn("Mitu", r.data["say"])
        self.assertEqual(r.data["track"], "ds")
        st, followups, guard = r.data, 0, 0
        while st["status"] == "active" and guard < 20:
            guard += 1
            r = self.c.post(f"/api/interviews/live/{st['id']}/answer/",
                            {"question_id": st["question"]["id"], "text": "I'm not sure, maybe data.", "seconds": 6}, format="json")
            self.assertEqual(r.status_code, 200)
            followups += r.data["question"] is not None and r.data["question"]["kind"] == "followup"
            st = r.data
        self.assertEqual(st["status"], "done")
        self.assertLessEqual(followups, live.MAX_FOLLOWUPS)
        self.assertIn(f"{st['score']} out of 100", st["say"])
        self.assertEqual(len(st["report"]["dims"]), 4)
        # a stale question id is refused
        r = self.c.post(f"/api/interviews/live/{st['id']}/answer/", {"question_id": "q0", "text": "x"}, format="json")
        self.assertEqual(r.status_code, 409)

    def test_end_early(self):
        st = self.c.post("/api/interviews/live/", {"role": "Product Manager"}, format="json").data
        self.c.post(f"/api/interviews/live/{st['id']}/answer/", {"question_id": st["question"]["id"],
                    "text": "I studied CSE at university, built a project app for students, and I want this role because I love users.",
                    "seconds": 20}, format="json")
        r = self.c.post(f"/api/interviews/live/{st['id']}/end/")
        self.assertEqual(r.data["status"], "done")
        self.assertEqual(len(r.data["report"]["questions"]), 1)
        self.assertIn("out of 100", r.data["say"])

    def test_needs_a_role(self):
        self.assertEqual(self.c.post("/api/interviews/live/", {}, format="json").status_code, 400)
