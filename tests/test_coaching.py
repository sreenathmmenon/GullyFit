"""Offline regression tests. No provider credentials, personal data or real user database required."""

import unittest
from unittest.mock import patch
from types import SimpleNamespace
from fastapi.testclient import TestClient

import coaching as c
import server
from language import Unclear


class CoachTests(unittest.TestCase):
    def setUp(self):
        self.http = TestClient(server.app, headers={"x-gullyfit": "1"})
        self.entries = [
            {"number": i, "direction": v}
            for i, v in enumerate(["Left", "High", "Right", "Right", "High", "Left"], 1)
        ]

    def test_card_order(self):
        self.assertEqual(
            c.card_result({"calls": self.entries})["targets"], list("LHRRHL")
        )

    def test_card_incomplete_duplicate_extra_or_unknown(self):
        for rows in [
            self.entries[:5],
            self.entries + [self.entries[-1]],
            self.entries[::-1],
            self.entries[:5] + [self.entries[0]],
            self.entries[:5] + [{"number": 6, "direction": "Down"}],
            self.entries[:5] + [{"number": 6, "direction": None}],
        ]:
            with self.assertRaises(Unclear):
                c.card_result({"calls": rows})

    def test_directions(self):
        for cues in server.CUES.values():
            for pattern in ["LRHHRL", "RHLRHL", "HLRLRH", "LLRRHH", "HRLRHR"]:
                text = "، ".join(cues[k] for k in pattern)
                self.assertEqual(c.literal_sequence(text, server.CUES), list(pattern))
                self.assertIsNone(c.literal_sequence(text + " extra", server.CUES))

    def test_unknown_is_not_a_direction(self):
        self.assertIsNone(
            c.literal_sequence("ಎಡಕ್ಕೆ ಮೇಲೆ, ಮಲಕ್ಕೆ ಎಡಕ್ಕೆ ಮೇಲೆ, ಮಲಕ್ಕೆ.", server.CUES)
        )
        self.assertIsNone(
            c.literal_sequence("Left right high left right high left", server.CUES)
        )

    def test_fail_closed(self):
        before = list("LRHRLH")
        for label, score, target in [
            ("edit", 0.79, "LRHHLH"),
            ("edit", 0.99, "RRHHLH"),
            ("clarify", 0.98, "LRHHLH"),
            ("replace", 0.98, "LRHHL "),
        ]:
            result = SimpleNamespace(
                answers={"action": SimpleNamespace(choice=label, confidence=score)}
            )
            with patch.object(c.lang, "client") as client:
                client.decisions.create.return_value = result
                self.assertFalse(
                    c.review("edit", before, [s.strip() for s in target])["accepted"]
                )

    def test_edit_conflict_keeps_original(self):
        with (
            patch.object(c.lang, "client"),
            patch.object(c.lang, "parse_rule", return_value=list("HLRRHH")),
            patch.object(c, "review", return_value={"accepted": False}),
        ):
            r = self.http.post(
                "/api/interpret",
                json={
                    "spoken": "Only the fourth one goes high",
                    "draft": list("LLRRHH"),
                },
            )
            self.assertEqual(r.status_code, 422)
            self.assertNotIn("targets", r.json())

    def test_pair_required(self):
        for target in ("en-IN", "unknown"):
            self.assertEqual(
                self.http.post(
                    "/api/translate",
                    json={"text": "Test", "source": "en-IN", "target": target},
                ).status_code,
                422,
            )

    def test_invalid_inputs(self):
        self.assertEqual(
            self.http.post(
                "/api/card", headers={"Content-Type": "image/jpeg"}, content=b"x" * 805
            ).status_code,
            415,
        )
        self.assertEqual(
            self.http.post(
                "/api/dictate?lang=en-IN",
                headers={"Content-Type": "text/plain"},
                content=b"x" * 120,
            ).status_code,
            415,
        )
        self.assertEqual(
            self.http.post("/api/drills", json={"text": "x" * 181}).status_code, 422
        )
        self.assertEqual(
            self.http.post("/api/drills", json={"text": "  "}).status_code, 422
        )
        self.assertEqual(
            self.http.post(
                "/api/drills",
                headers={"sec-fetch-site": "cross-site"},
                json={"text": "left"},
            ).status_code,
            403,
        )

    def test_embedding_integrity(self):
        for v in [[0] * 768, [1] * 767, [float("nan")] * 768]:
            with self.assertRaises(ValueError):
                c.unit(v)

    def test_provider_failure_is_private(self):
        with (
            patch.object(c.lang, "client"),
            patch.object(c, "search", side_effect=ValueError("sensitive detail")),
        ):
            res = self.http.post("/api/drills", json={"text": "turns"})
            self.assertEqual(res.status_code, 502)
            self.assertNotIn("sensitive detail", res.text)


if __name__ == "__main__":
    unittest.main()
