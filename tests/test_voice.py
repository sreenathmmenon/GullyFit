"""Offline checks. No credentials, microphone or external calls."""

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import language
import server

OVER = list("LLRRHH")
HEADERS = {"X-Gullyfit": "1"}


class Rules(unittest.TestCase):
    def test_count_words_and_digits(self):
        for text in (
            "two left, two right, two high",
            "2 left then 2 right and 2 up",
            "दो बाएँ दो दाएँ दो ऊपर",
        ):
            self.assertEqual(language.explicit_counts(text), OVER)

    def test_partial_call(self):
        self.assertEqual(language.explicit_counts("one high"), ["H"] + [""] * 5)

    def test_overflow(self):
        for text in ("seven left", "4 left 3 high", "0 right", "9 high"):
            if text.startswith("seven"):
                self.assertIsNone(language.explicit_counts(text))
            else:
                with self.assertRaises(language.Unclear):
                    language.explicit_counts(text)

    def test_single_edit_is_immutable(self):
        before = OVER.copy()
        after = language.apply(before, {"op": "edit", "slot": 4, "target": "H"})
        self.assertEqual(before, OVER)
        self.assertEqual(after, list("LLRHHH"))

    def test_invalid_edits(self):
        for i in (True, 0, 7, -1, 4.0, "4"):
            with self.assertRaises(language.Unclear):
                language.apply(OVER, {"op": "edit", "slot": i, "target": "R"})
        with self.assertRaises(language.Unclear):
            language.apply([""] * 6, {"op": "edit", "slot": 1, "target": "H"})

    def test_reject_bad_model_result(self):
        for result in (
            None,
            {},
            {"op": "unclear"},
            {"op": "new", "targets": ["X"]},
            {"op": "new", "targets": ["L"] * 7},
        ):
            with self.assertRaises(language.Unclear):
                language.apply(OVER, result)


class API(unittest.TestCase):
    def setUp(self):
        key = patch.object(language, "client", None)
        key.start()
        self.addCleanup(key.stop)
        self.client = TestClient(server.app, headers=HEADERS)

    def test_config(self):
        data = self.client.get("/api/config").json()
        self.assertEqual(set(data), {"ready", "cues"})
        self.assertFalse(data["ready"])
        self.assertEqual(len(data["cues"]), 11)
        for values in data["cues"].values():
            self.assertEqual(set(values), {"name", "L", "R", "H"})
            self.assertTrue(all(values.values()))

    def test_assets_only(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        for path in (
            "/.env",
            "/.git/config",
            "/server.py",
            "/language.py",
            "/docs",
            "/settings",
        ):
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_host_and_request_boundary(self):
        self.assertEqual(
            self.client.get("/", headers={"host": "invalid.example"}).status_code, 400
        )
        self.assertEqual(TestClient(server.app).post("/api/hear").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/interpret", headers={"sec-fetch-site": "cross-site"}
            ).status_code,
            403,
        )

    def test_invalid_call(self):
        for body in (
            {"spoken": "test", "draft": ["H"]},
            {"spoken": "  ", "draft": OVER},
            {"spoken": "test", "draft": OVER, "extra": 1},
        ):
            self.assertEqual(
                self.client.post("/api/interpret", json=body).status_code, 422
            )

    def test_invalid_audio(self):
        self.assertEqual(
            self.client.post("/api/hear?lang=zz", content=b"a" * 120).status_code, 415
        )
        self.assertEqual(
            self.client.post(
                "/api/hear?lang=en-IN",
                content=b"a",
                headers={"Content-Type": "audio/wav"},
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post("/api/cue?lang=en-IN&target=X").status_code, 422
        )
        self.assertEqual(
            self.client.post("/api/interpret", content=b"x" * 8193).status_code, 413
        )

    def test_no_invented_results_when_unconfigured(self):
        result = self.client.post(
            "/api/interpret", json={"spoken": "left", "draft": OVER}
        )
        self.assertEqual(result.status_code, 503)
        self.assertEqual(
            self.client.post("/api/cue?lang=hi-IN&target=L").status_code, 503
        )


if __name__ == "__main__":
    unittest.main()
