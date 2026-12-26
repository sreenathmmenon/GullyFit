"""Opt-in audio evaluation. Uses the real local server and your Sarvam credits."""

import io
import json
import sys
import time
import wave
from urllib.request import urlopen

from live import BASE, call, interpret, verify_audio


def sequence(code):
    parts = {k: verify_audio(code, k) for k in "LRH"}
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        for i, key in enumerate("LLRRHH"):
            with wave.open(io.BytesIO(parts[key])) as src:
                if i == 0:
                    out.setparams(src.getparams())
                assert src.getframerate() == out.getframerate()
                assert src.getnchannels() == out.getnchannels()
                assert src.getsampwidth() == out.getsampwidth()
                out.writeframes(src.readframes(src.getnframes()))
                silence = (
                    out.getframerate() // 8 * out.getsampwidth() * out.getnchannels()
                )
                out.writeframes(bytes(silence))
    return buf.getvalue()


if __name__ == "__main__":
    with urlopen(BASE + "/api/config", timeout=4) as response:
        config = json.load(response)
    if not config["ready"]:
        raise SystemExit("Set SARVAM_API_KEY on the server first.")
    passed = 0
    codes = sys.argv[1:] or list(config["cues"])
    if sys.flags.optimize or not set(codes).issubset(config["cues"]):
        raise SystemExit("Use supported language codes and run without -O.")
    for index, code in enumerate(codes):
        # Each language generates five local API requests (45 per rolling minute).
        if index:
            time.sleep(7)
        try:
            wav = sequence(code)
            response = call("/api/hear?lang=" + code, wav, "audio/wav")
            text = json.loads(response)["text"]
            result = interpret(text, [""] * 6)
            ok = result == list("LLRRHH")
            passed += int(ok)
            print(code, "PASS" if ok else "REVIEW", text, result, flush=True)
        except (
            OSError,
            ValueError,
            AssertionError,
            wave.Error,
            KeyError,
            EOFError,
        ) as exc:
            print(
                code, "REVIEW", type(exc).__name__, getattr(exc, "code", ""), flush=True
            )
    print(f"Exact sequences: {passed} / {len(codes)}")
    if passed != len(codes):
        raise SystemExit(1)
