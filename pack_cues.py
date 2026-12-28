"""Pack the generated tracks into a portable timer and a browser module."""
import base64
import json
from pathlib import Path
import re
import subprocess

SOURCE = Path("cue-output")
TRACKS = {"en-IN": "English", "hi-IN": "हिन्दी", "ta-IN": "தமிழ்"}


def seconds(value):
    h, m, s = value.replace(",", ".").split(":")
    return int(h)*3600 + int(m)*60 + float(s)


def captions(code):
    if code == "en-IN":
        return [[0, 5.0, "Before the next set, check your last one. If you aimed for ten reps but finished eight, save eight."],
                [5.0, 11, "You can change the target before the next round. Take your time. Start again when you're ready."]]
    text = (SOURCE / (code + ".srt")).read_text(encoding="utf-8-sig").strip()
    result = []
    for block in re.split(r"\n\s*\n", text):
        _, times, *lines = block.splitlines()
        start, end = map(seconds, times.split(" --> "))
        if not lines or not 0 <= start < end <= 60:
            raise ValueError("Bad caption")
        result.append([start, end, " ".join(lines)])
    return result


def pack():
    tracks = {}
    for code, name in TRACKS.items():
        path = SOURCE / (code + (".wav" if code == "en-IN" else ".audio"))
        audio = subprocess.check_output(["ffmpeg", "-nostdin", "-loglevel", "error", "-i", str(path),
            "-map_metadata", "-1", "-ac", "1", "-ar", "22050", "-b:a", "48k", "-f", "mp3", "-"])
        tracks[code] = dict(name=name, lines=captions(code), mp3=base64.b64encode(audio).decode())
    data = json.dumps(tracks, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    js = Path("guide.js").read_text().replace("__TRACKS__", data)
    page = Path("docs/index.html")
    html = page.read_text()
    before, after = "<!-- start set guide -->", "<!-- end set guide -->"
    if html.count(before) != 1 or html.count(after) != 1:
        raise ValueError("Missing guide markers")
    html = html.split(before)[0] + before + "\n    <gf-set-guide inline></gf-set-guide>\n    <script>\n" + js + "    </script>\n    " + after + html.split(after)[1]
    page.write_text(html)
    return js


if __name__ == "__main__":
    pack()
