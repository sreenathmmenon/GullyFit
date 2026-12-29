"""End-to-end API unit tests for the full GullyFit training server."""

import json
import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

_TMP = tempfile.TemporaryDirectory()
os.environ["GULLYFIT_DATA"] = _TMP.name

import server  # noqa: E402


class FullTrainingAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(server.app)
        cls.headers = {"x-gullyfit": "1"}

    def test_homepage_and_core_assets_serve(self):
        r = self.client.get("/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("GullyFit", r.text)
        self.assertIn("bootShell", r.text)

        for path in ("/tokens.css", "/kinetic-paper.css", "/fitness.js", "/reps.mjs", "/live-coach.mjs"):
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, f"Missing asset {path}")

    def test_real_person_pose_demo_videos_exist(self):
        for clip in ("front.mp4", "curl.mp4", "dip.mp4", "ohp.mp4", "lunge.mp4", "walk.mp4"):
            p = Path(server.__file__).resolve().parent / "web" / "demos" / clip
            self.assertTrue(p.exists() and p.stat().st_size > 10_000, f"Missing demo clip {clip}")

    def test_training_bootstrap_and_weekly_brief(self):
        r = self.client.get("/api/training")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertTrue(data.get("ready"))
        self.assertIn("weekly_brief", data)

    def test_indian_nutrition_catalog_and_nl_parser(self):
        foods_path = Path(server.__file__).resolve().parent / "web" / "foods-india.json"
        foods = json.loads(foods_path.read_text(encoding="utf-8"))
        items = foods.get("items") if isinstance(foods, dict) else foods
        self.assertGreaterEqual(len(items), 250)

        r = self.client.get("/api/nutrition/state")
        self.assertEqual(r.status_code, 200)
        self.assertIn("logs", r.json())

        p = self.client.post(
            "/api/nutrition/parse",
            json={"text": "2 idli, 1 bowl sambar, and 2 boiled eggs"},
            headers=self.headers,
        )
        self.assertEqual(p.status_code, 200)
        parsed = p.json().get("items") or []
        self.assertGreaterEqual(len(parsed), 2)

    def test_live_coach_grounded_reply_and_action(self):
        r = self.client.post(
            "/api/coach/turn",
            json={"text": "How do I hit 90g Indian veg protein today?", "language": "en-IN"},
            headers=self.headers,
        )
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertTrue(data.get("reply"))
        self.assertTrue(data.get("action"))

    def test_wearables_token_and_webhook_roundtrip(self):
        t = self.client.post("/api/integrations/shortcuts-token", json={}, headers=self.headers)
        self.assertEqual(t.status_code, 200)
        token = t.json().get("token")
        self.assertTrue(token and len(token) >= 24)

        w = self.client.post(
            "/api/integrations/webhook",
            json={
                "source": "health_connect",
                "steps": 8420,
                "sleep_minutes": 445,
                "resting_hr": 57,
                "hrv_ms": 61.5,
            },
            headers={"X-GullyFit-Sync": token},
        )
        self.assertEqual(w.status_code, 200)
        self.assertTrue(w.json().get("ok"))

    def test_resolution_and_calls_state(self):
        r = self.client.put(
            "/api/resolutions",
            json={
                "title": "Train 4 days a week",
                "start_day": "2026-12-29",
                "target_days_per_week": 4,
                "cue_anchor": "After morning coffee",
            },
            headers=self.headers,
        )
        self.assertEqual(r.status_code, 200)
        g = self.client.get("/api/resolutions")
        self.assertEqual(g.status_code, 200)
        self.assertIn("Train 4 days a week", g.text)

        c = self.client.get("/api/calls/state")
        self.assertEqual(c.status_code, 200)


if __name__ == "__main__":
    unittest.main()
