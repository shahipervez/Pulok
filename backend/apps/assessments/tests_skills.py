from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from . import skills
from .models import SkillAttempt
from .skill_bank import TRACKS


def right_answers(a):
    return {qid: a.option_orders[qid].index(0) for qid in a.question_ids}


class SkillTests(TestCase):
    def setUp(self):
        U = get_user_model()
        self.u = U.objects.create_user(email="sk@example.test", password="x-test-pass-1", full_name="Rahim Uddin")
        self.c = APIClient()
        self.c.force_authenticate(self.u)

    def test_every_track_builds_a_full_test(self):
        import random
        for k in TRACKS:
            qs = skills.pick_questions(k, random.Random(1))
            self.assertEqual(len(qs), 12, k)
            self.assertEqual(len({q["id"] for q in qs}), 12)

    def test_take_score_and_share(self):
        r = self.c.post("/api/assessments/skills/ml/start/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data["questions"]), 12)
        self.assertNotIn("answer", r.data["questions"][0])
        a = SkillAttempt.objects.get(pk=r.data["id"])
        res = self.c.post(f"/api/assessments/skills/attempts/{a.id}/submit/", {"answers": right_answers(a)}, format="json").data
        self.assertEqual(res["score"], 100)
        self.assertEqual(res["level"], "Expert")
        self.assertEqual(res["percentile"]["basis"], "estimated")
        self.assertTrue(res["certificate"])
        # resubmitting does not change the result
        again = self.c.post(f"/api/assessments/skills/attempts/{a.id}/submit/", {"answers": {}}, format="json").data
        self.assertEqual(again["score"], 100)
        # public page, image and the LinkedIn share page work signed out
        anon = APIClient()
        pub = anon.get(f"/api/assessments/skills/r/{res['code']}/").data
        self.assertEqual(pub["score"], 100)
        self.assertNotIn("review", pub)
        img = anon.get(f"/api/assessments/skills/r/{res['code']}/image.png")
        self.assertEqual(img["Content-Type"], "image/png")
        self.assertTrue(img.content.startswith(b"\x89PNG"))
        html = anon.get(f"/api/assessments/skills/share/{res['code']}/").content.decode()
        self.assertIn('property="og:image"', html)
        self.assertIn("Rahim Uddin scored 100/100", html)
        # hiding it makes it private
        self.c.patch(f"/api/assessments/skills/attempts/{a.id}/", {"public": False}, format="json")
        self.assertEqual(anon.get(f"/api/assessments/skills/r/{res['code']}/").status_code, 404)
        # cooldown
        self.assertEqual(self.c.post("/api/assessments/skills/ml/start/").status_code, 400)

    def test_wrong_and_late_answers(self):
        a, _ = skills.start(self.u, "backend")
        wrong = {qid: (a.option_orders[qid].index(0) + 1) % 4 for qid in a.question_ids}
        self.c.post(f"/api/assessments/skills/attempts/{a.id}/submit/", {"answers": wrong}, format="json")
        a.refresh_from_db()
        self.assertEqual(a.score, 0)
        b, _ = skills.start(self.u, "python")
        SkillAttempt.objects.filter(pk=b.pk).update(expires_at=timezone.now() - timedelta(minutes=5))
        b.refresh_from_db()
        res = self.c.post(f"/api/assessments/skills/attempts/{b.id}/submit/", {"answers": right_answers(b)}, format="json").data
        self.assertEqual(res["score"], 0)
        self.assertTrue(res["late"])

    def test_live_percentile(self):
        U = get_user_model()
        for i in range(40):
            u = U.objects.create_user(email=f"p{i}@example.test", password="x-test-pass-1", full_name=f"P {i}")
            SkillAttempt.objects.create(user=u, track="da", expires_at=timezone.now(), submitted_at=timezone.now(),
                                        score=i * 2, total=12)  # 0..78
        mine = SkillAttempt.objects.create(user=self.u, track="da", expires_at=timezone.now(), submitted_at=timezone.now(), score=80, total=12)
        p = skills.percentile(mine)
        self.assertEqual(p["basis"], "live")
        self.assertEqual(p["value"], 99)
        mine.score = 40
        self.assertEqual(skills.percentile(mine)["value"], 51)

    def test_voice_reads_the_options_in_the_shown_order_and_gives_nothing_away(self):
        d = self.c.post("/api/assessments/skills/ml/start/").data
        for q in d["questions"]:
            said = [x["text"] for x in d["voice"]["questions"][q["id"]]]
            self.assertEqual(said[0], q["text"])
            self.assertEqual(said[1::2], ["A.", "B.", "C.", "D."])
            self.assertEqual(said[2::2], [" ".join(o.split()) for o in q["options"]])
        self.assertNotIn("correct", str(d["voice"]["lines"]).lower())
