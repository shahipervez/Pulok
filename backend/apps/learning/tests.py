from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from . import chat
from .library import NODES
from .roadmaps import ROADMAPS


class LibraryTests(TestCase):
    def test_every_roadmap_step_has_full_docs(self):
        for r in ROADMAPS:
            for _, refs in r["sections"]:
                for ref in refs:
                    d = NODES[ref.rstrip("?")]["doc"]
                    self.assertTrue(d["what"] and d["why"] and d["project"] and d["resources"])
                    self.assertGreaterEqual(len(d["learn"]), 3)


class ChatTests(TestCase):
    def test_goal_to_roadmap(self):
        r = chat.reply("I want to become a Product Manager")
        self.assertEqual(r["roadmap"]["title"], "Product Manager")
        self.assertEqual(chat.reply("ami data analyst hote chai")["roadmap"]["title"], "Data Analyst")
        self.assertIsNone(chat.reply("I want to become a blockchain developer")["roadmap"])

    def test_tailoring(self):
        rm = chat.reply("I want to become a Machine Learning Engineer")["roadmap"]
        before = rm["hours"]
        rm2 = chat.reply("I already know Python and Git", {"roadmap": rm})["roadmap"]
        self.assertLess(rm2["hours"], before)
        plan = chat.reply("I have 10 hours a week", {"roadmap": rm2})["roadmap"]["plan"]
        self.assertEqual(plan["hours_per_week"], 10)
        self.assertNotIn("python", [s["id"] for s in plan["steps"]])
        self.assertIn("Docker", chat.reply("what is docker?")["reply"])
        added = chat.reply("add kubernetes", {"roadmap": rm})["roadmap"]
        self.assertIn("k8s", [n["id"] for s in added["sections"] for n in s["nodes"]])


class ApiTests(TestCase):
    def setUp(self):
        self.u = get_user_model().objects.create_user(email="learn@example.test", password="x-test-pass-1")
        self.c = APIClient()

    def test_public_reads(self):
        self.assertEqual(len(self.c.get("/api/learning/roadmaps/").data), len(ROADMAPS))
        d = self.c.get("/api/learning/roadmaps/product-manager/").data
        self.assertTrue(d["sections"])
        self.assertIn("learn", self.c.get("/api/learning/nodes/sql/").data["doc"])
        self.assertTrue(self.c.get("/api/learning/nodes/?q=docker").data)
        self.assertEqual(self.c.post("/api/learning/chat/", {"message": "I want to become a UX designer"}, format="json").data["roadmap"]["title"], "UI/UX Designer")

    def test_save_progress_and_edit(self):
        self.c.force_authenticate(self.u)
        self.assertEqual(self.c.post("/api/learning/progress/", {"slug": "data-analyst", "node": "sql", "status": "done"}, format="json").data["progress"], {"sql": "done"})
        rm = chat.reply("I want to become a Data Analyst")["roadmap"]
        rm["sections"][0]["nodes"].append({"id": "x", "title": "Bangla typing", "hours": 3, "notes": "Avro"})
        m = self.c.post("/api/learning/mine/", {**rm, "title": "My analyst path"}, format="json").data
        custom = [n for s in m["sections"] for n in s["nodes"] if n.get("custom")]
        self.assertEqual(custom[0]["title"], "Bangla typing")
        self.assertTrue(custom[0]["id"].startswith("c-"))
        self.c.post("/api/learning/progress/", {"roadmap_id": m["id"], "node": "excel", "status": "doing"}, format="json")
        r = self.c.put(f"/api/learning/mine/{m['id']}/", {"title": "Renamed", "sections": m["sections"][:1]}, format="json")
        self.assertEqual(r.data["title"], "Renamed")
        fork = self.c.post("/api/learning/mine/", {"title": "Fork", "source": "data-analyst", "sections": rm["sections"]}, format="json").data
        self.assertEqual(fork["progress"], {"sql": "done"})
        self.c.delete(f"/api/learning/mine/{fork['id']}/")
        mine = self.c.get("/api/learning/mine/").data
        self.assertEqual(len(mine["mine"]), 1)
        self.assertEqual(mine["started"][0]["slug"], "data-analyst")
        other = APIClient()
        other.force_authenticate(get_user_model().objects.create_user(email="o@example.test", password="x-test-pass-2"))
        self.assertEqual(other.get(f"/api/learning/mine/{m['id']}/").status_code, 404)
