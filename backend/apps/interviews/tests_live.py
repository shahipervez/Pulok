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


class ConversationTests(TestCase):
    def test_intents(self):
        for text, want in [("Can you repeat the question please?", "repeat"), ("Sorry, I didn't catch that", "repeat"),
                           ("What do you mean by that?", "clarify"), ("Can you give me a hint?", "hint"),
                           ("Let me think", "wait"), ("one minute please", "wait"), ("I don't know", "dontknow"),
                           ("Skip this one", "skip"), ("Hello Mitu, can you hear me?", "hello"),
                           ("Overfitting is when a model memorises the training data", None), ("", None),
                           ("In my project I had to repeat the experiment many times because the results were noisy and we "
                            "did not know why, so I changed the validation split", None)]:
            self.assertEqual(live.intent(text), want, text)

    def test_every_line_has_a_recording_name(self):
        """Whatever she can say must be in the list the voice pack records."""
        import random

        from apps.core import voice
        known = {voice.key(x) for x in live.all_lines()}
        for seed in range(25):
            rnd = random.Random(seed)
            _, _, plan = live.build_plan("Data Analyst", "We need Tableau and Python.", seed=seed)
            lines = live.greeting("Rahim", "Data Analyst", "ACI")
            for q in plan:
                lines.append(live.ask(q))
                for text in ("", "um maybe I guess it is like that thing", "In my project I used 3 things for example " + " ".join(sum(q["c"].values(), []))):
                    ev = live.score_answer(q, text)
                    lines += live.reaction(ev, rnd, text)
                    fu = live.follow_up(q, ev)
                    if fu:
                        lines.append(live.ask(fu))
                for k in live.SIDE:
                    lines += live.side_reply(k, q, rnd)
            for s in voice.segments(lines):
                self.assertIn(s["key"], known, s["text"])


class VoiceApiTests(TestCase):
    def setUp(self):
        self.c = APIClient()
        self.c.force_authenticate(get_user_model().objects.create_user(email="voice@example.test", password="x-test-pass-1"))

    def test_asking_to_repeat_keeps_the_question(self):
        r = self.c.post("/api/interviews/live/", {"role": "Data Scientist"}, format="json").data
        a = self.c.post(f"/api/interviews/live/{r['id']}/answer/", {"question_id": r["question"]["id"], "text": "Can you repeat that please?"}, format="json").data
        self.assertEqual((a["again"], a["question"]["id"], a["index"]), ("repeat", r["question"]["id"], 1))
        self.assertIn(r["question"]["text"], a["say"])
        self.assertEqual(a["say"], " ".join(s["text"] for s in a["segments"]))

    def test_only_signed_lines_and_no_key_means_no_audio(self):
        from apps.core import voice
        self.assertEqual(self.c.post("/api/voice/", {"token": "anything"}, format="json").status_code, 400)
        self.assertEqual(APIClient().post("/api/voice/", {"token": "x"}, format="json").status_code, 401)
        with self.settings(GEMINI_API_KEY=""):
            self.assertEqual(self.c.post("/api/voice/", {"token": voice.segment("Hello")["token"]}, format="json").status_code, 204)

    def test_gemini_audio(self):
        import base64
        from unittest import mock

        from apps.core import voice
        ans = mock.Mock()
        ans.json.return_value = {"steps": [{"type": "model_output", "content": [
            {"type": "audio", "mime_type": "audio/wav", "data": base64.b64encode(b"RIFFtest").decode()}]}]}
        with self.settings(GEMINI_API_KEY="test"), mock.patch("apps.core.voice.requests.post", return_value=ans) as post, \
                mock.patch("apps.core.voice._cache_dir", side_effect=OSError):
            r = self.c.post("/api/voice/", {"token": voice.segment("Hello there")["token"]}, format="json")
        self.assertEqual((r.status_code, r["Content-Type"], r.content), (200, "audio/wav", b"RIFFtest"))
        self.assertEqual(post.call_args.kwargs["json"]["input"][0]["content"][0]["text"], "Hello there")


class ProbeTests(TestCase):
    def test_follow_ups_sound_like_a_person(self):
        self.assertEqual(live.probe("skills"), "Which skills did you use the most there?")
        self.assertEqual(live.probe("check the data first"), "How would you check the data first?")
        self.assertEqual(live.probe("bias = underfitting"), "What does bias mean, in your own words?")  # doesn't give the answer away
        self.assertEqual(live.probe("WHERE filters rows"), "What can you tell me about WHERE?")
        self.assertEqual(live.probe("cross-validation"), "What about cross-validation?")
        self.assertEqual(live.praise("skills"), "You covered that part well.")
