"""Run with python tests/live.py against your own local server. Uses real API credits."""

import io
import json
import sys
import wave
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:8791"


def call(path, body=b"", mime="application/json"):
    req = Request(
        BASE + path, data=body, headers={"X-Gullyfit": "1", "Content-Type": mime}
    )
    with urlopen(req, timeout=40) as response:
        return response.read()


def interpret(text, targets):
    payload = json.dumps({"spoken": text, "draft": targets}).encode()
    return json.loads(call("/api/interpret", payload))["targets"]


def verify_audio(code, key):
    data = call("/api/cue?lang=" + code + "&target=" + key)
    with wave.open(io.BytesIO(data)) as audio:
        assert audio.getnframes() > 0 and audio.getframerate() > 0
        frames = audio.readframes(audio.getnframes())
        assert any(frames)
    return data


if __name__ == "__main__":
    with urlopen(BASE + "/api/config", timeout=4) as response:
        config = json.load(response)
    if not config["ready"]:
        sys.exit("The server needs a Sarvam key.")
    if sys.flags.optimize:
        sys.exit("Run without -O to enable checks.")
    if "--languages" in sys.argv:
        failures = []
        import time

        for index, code in enumerate(config["cues"]):
            if index:
                time.sleep(4)
            try:
                for d in "LRH":
                    verify_audio(code, d)
                print(code, "three audio directions OK", flush=True)
            except (OSError, ValueError, AssertionError, wave.Error, EOFError) as exc:
                failures.append(code)
                print(code, d, "failed", type(exc).__name__, flush=True)
        if failures:
            sys.exit("Check failed languages: " + ", ".join(failures))
    else:
        over = interpret(
            "Twice to the left, twice to the right, then two high.", [""] * 6
        )
        assert over == list("LLRRHH"), over
        edited = interpret("Change only ball four to high.", over)
        assert edited == list("LLRHHH"), edited
        print("Six-ball request and edit OK", flush=True)
        audio = verify_audio("en-IN", "L")
        result = json.loads(call("/api/hear?lang=en-IN", audio, "audio/wav"))
        assert "left" in result["text"].lower(), "Check transcription of the spoken cue"
        print("Bulbul → Saaras English cue OK")
