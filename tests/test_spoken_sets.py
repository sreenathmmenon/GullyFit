"""Verify the exact voice clips served by the standalone strength page."""

import base64
import io
import re
import unittest
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "docs/index.html").read_text()
CODES = {"hi-IN", "ta-IN", "bn-IN", "te-IN", "kn-IN", "ml-IN",
         "mr-IN", "gu-IN", "od-IN", "pa-IN", "en-IN"}


class SpokenSets(unittest.TestCase):
    def test_picker_matches_audio_and_guide(self):
        options = re.findall(r'<option value="([a-z]{2}-IN)"', PAGE)
        self.assertCountEqual(options, CODES)
        self.assertCountEqual(re.findall(r"'([a-z]{2}-IN)': \{", PAGE), CODES)
        guide = (ROOT / "README.md").read_text()
        for code in CODES:
            self.assertIn(code, guide)

    def test_audio_bounds_and_distinct_recordings(self):
        recordings = set()
        for code in CODES:
            with self.subTest(code=code):
                section = PAGE.split("'" + code + "': {", 1)[1]
                words, sound = section.split("data: '", 1)
                data = base64.b64decode(sound.split("'", 1)[0], validate=True)
                self.assertNotIn(data, recordings)
                recordings.add(data)
                parts = re.findall(
                    r"word: '([^']+)', start: (\d+), frames: (\d+), rate: (\d+)",
                    words,
                )
                self.assertEqual(len(parts), 5)
                self.assertEqual(len({w for w, *_ in parts}), 5)
                with wave.open(io.BytesIO(data)) as audio:
                    end = 0
                    for word, start, frames, rate in parts:
                        start, frames, rate = map(int, (start, frames, rate))
                        self.assertEqual(rate, audio.getframerate())
                        self.assertGreaterEqual(start, end)
                        self.assertGreater(frames, 0)
                        end = start + frames
                        self.assertLessEqual(end, audio.getnframes())
                        audio.setpos(start)
                        self.assertTrue(any(audio.readframes(frames)))
