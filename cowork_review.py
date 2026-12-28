"""Optional GullyFit weekly review via an owner-only Sarvam Cowork agent."""
import argparse
import json
import os
import time
import uuid
from urllib.request import HTTPRedirectHandler, Request, build_opener

from pydantic import BaseModel, ConfigDict, Field, model_validator

LANGUAGES = dict(zip(
    "en-IN hi-IN ta-IN te-IN kn-IN ml-IN mr-IN bn-IN gu-IN pa-IN od-IN".split(),
    "English Hindi Tamil Telugu Kannada Malayalam Marathi Bengali Gujarati Punjabi Odia".split(),
))
AGENT = "GullyFit Weekly Review"
HOST = "https://chat.sarvamclaw.sarvam.ai/"


class Week(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    sets: int = Field(ge=1, le=5000)
    days: int = Field(ge=1, le=7)
    previous: int | None = Field(default=None, ge=0, le=5000)
    planned: int = Field(default=0, ge=0, le=5000)
    language: str = "en-IN"

    @model_validator(mode="after")
    def valid_week(self):
        if self.days > self.sets or self.language not in LANGUAGES:
            raise ValueError("Check days, logged sets and language")
        return self

    def prompt(self):
        prior = "unavailable" if self.previous is None else str(self.previous)
        return (f"Training review in {LANGUAGES[self.language]}. "
                f"Completed working sets this week: {self.sets} across {self.days} training days. "
                f"Same days last week: {prior}. Scheduled but not completed: {self.planned} sets. "
                "No target. Give a short observation and one practical logging suggestion. "
                "Do not infer a trend without a comparison. Do not prescribe exercise.")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read_reply(stream, deadline):
    text = ""
    finished = False
    size = 0
    while True:
        line = stream.readline(65537)
        if not line:
            break
        size += len(line)
        if len(line) > 65536 or size > 524288 or time.monotonic() > deadline:
            raise TimeoutError
        if not line.startswith(b"data:"):
            continue
        raw = line[5:].strip()
        if raw == b"[DONE]":
            break
        event = json.loads(raw)
        kind = event.get("type")
        if kind in ("error", "abort", "tool-error"):
            raise ValueError("Review unavailable")
        if kind == "text-delta":
            text += event["delta"]
            if len(text) > 1500:
                raise ValueError("Review too long")
        if kind == "finish":
            finished = event.get("finishReason") in (None, "stop")
    if not finished or not text.strip():
        raise ValueError("Incomplete review")
    return text.strip()


def review(week: Week, key: str):
    if not key:
        raise RuntimeError("Sarvam key missing")
    http = build_opener(NoRedirect())
    deadline = time.monotonic() + 35

    def request(path, body=None):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError
        req = Request(HOST + path, data=json.dumps(body).encode() if body else None,
                      headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        return http.open(req, timeout=min(remaining, 24))

    with request("v2/agents") as resp:
        agents = [a["id"] for a in json.loads(resp.read(2_000_000))["data"]
                  if a.get("name") == AGENT and a.get("scope") == "user" and a.get("isOwnedByMe") is True]
    if len(agents) != 1:
        raise RuntimeError("Expected one private weekly review agent")
    with request("v1/conversations", {"agentId": agents[0]}) as resp:
        thread = json.loads(resp.read(65536))["id"]
    message = {"id": str(uuid.uuid4()), "role": "user",
               "parts": [{"type": "text", "text": week.prompt()}]}
    with request("v1/responses", {"id": thread, "agentId": agents[0], "message": message}) as resp:
        return read_reply(resp, deadline)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sets", type=int, required=True)
    parser.add_argument("--days", type=int, required=True)
    parser.add_argument("--previous", type=int)
    parser.add_argument("--planned", type=int, default=0)
    parser.add_argument("--language", choices=LANGUAGES, default="en-IN")
    parser.add_argument("--send", action="store_true", help="Send these counts to Cowork")
    data = vars(parser.parse_args())
    send = data.pop("send")
    try:
        week = Week(**data)
    except ValueError:
        parser.error("Check training days, completed sets and planned sets.")
    if not send:
        print(week.prompt(), "Preview only. Add --send to request a review.")
    else:
        try:
            print(review(week, os.environ["SARVAM_API_KEY"]))
        except Exception:
            parser.error("Review unavailable. Check your key, private agent and connection.")
