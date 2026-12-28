import os
import unittest
from unittest.mock import patch

import set_checkin as voice


class SetAudio(unittest.TestCase):
    def test_pcm_limits(self):
        for n in (8000, 160000):
            audio = bytes(2 * n)
            self.assertEqual(voice.pcm(voice.wav(audio)), audio)
        for n in (7000, 160001):
            with self.assertRaises(ValueError):
                voice.pcm(voice.wav(bytes(2 * n)))

    def test_truncated_audio(self):
        with self.assertRaises(ValueError):
            voice.pcm(voice.wav(bytes(32000))[:-10])

    def test_credentials_required(self):
        with patch.dict(os.environ, clear=True):
            self.assertIsNone(voice.config())
