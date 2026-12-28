from datetime import datetime, timedelta
import io
from pathlib import Path
import tempfile
import time
import unittest

from cowork_review import Week, read_reply
from weekly_csv import summarize


class Review(unittest.TestCase):
    def test_week_comparison(self):
        now = datetime(2026, 1, 7, 17).astimezone()
        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "sets.csv"
            f.write_text("time_utc,exercise,reps,added_kg,target_reps,voice\n" + "".join(
                f"{(now-timedelta(days=d)).isoformat()},Squat,8,43,10,hi-IN\n"
                for d in [0, 1, 1, 5, 7, 8, 16]))
            data = summarize(f, now)
            self.assertEqual((data.sets, data.days, data.previous), (3, 2, 2))
            for raw in ("Squat", "43", "2026", "hi-IN"):
                self.assertNotIn(raw, data.prompt())

    def test_invalid_fields(self):
        for extra in (dict(notes="private"), dict(language="other"), dict(previous=-1)):
            with self.assertRaises(ValueError):
                Week(sets=3, days=1, **extra)

    def test_partial_response(self):
        with self.assertRaises(ValueError):
            read_reply(io.BytesIO(b'data: {"type":"text-delta","delta":"partial"}\n'), time.monotonic()+2)
