"""Loopback-only API for making and listening to a six-ball challenge."""

import json
import time
from collections import deque
from pathlib import Path
from threading import Lock
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

import language

WEB = Path(__file__).resolve().parent / "web"
CUES = json.loads((WEB / "cues.json").read_text())
MIME = {
    "audio/webm": "webm",
    "audio/wav": "wav",
    "audio/mp4": "mp4",
    "audio/ogg": "ogg",
}
LIMIT = 3_900_000
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)
recent = deque()
lock = Lock()


class Instruction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    spoken: str = Field(min_length=1, max_length=700)
    draft: list[Literal["L", "R", "H", ""]] = Field(min_length=6, max_length=6)


@app.middleware("http")
async def restrict(request: Request, call_next):
    site = request.headers.get("sec-fetch-site", "same-origin")
    if request.method != "GET":
        if site != "same-origin" or request.headers.get("x-gullyfit") != "1":
            return Response(status_code=403)
        size = request.headers.get("content-length", "")
        cap = LIMIT if request.url.path == "/api/hear" else 8192
        if not size.isdecimal() or len(size) > 9 or int(size) > cap:
            return Response(status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Permissions-Policy"] = (
        "camera=(), geolocation=(), microphone=(self)"
    )
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; media-src 'self' blob:; object-src 'none'; "
        "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    )
    return response


def run(fn, *args):
    if language.client is None:
        raise HTTPException(503, "Set SARVAM_API_KEY on the server and restart.")
    with lock:
        now = time.monotonic()
        while recent and now - recent[0] >= 60:
            recent.popleft()
        if len(recent) >= 45:
            raise HTTPException(429, "Too many calls. Wait a minute and try again.")
        recent.append(now)
    try:
        return fn(*args)
    except language.Unclear as error:
        raise HTTPException(422, str(error)) from None
    except Exception:  # noqa: BLE001 - do not expose provider errors to the browser
        raise HTTPException(
            502, "Sarvam could not complete this call. Check access and retry."
        ) from None


@app.post("/api/interpret")
def interpret(body: Instruction):
    text = body.spoken.strip()
    if not text:
        raise HTTPException(422, "Enter an instruction.")
    return {"targets": run(language.parse_rule, text, body.draft)}


@app.post("/api/hear")
async def hear(request: Request, lang: str):
    kind = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if lang not in CUES or kind not in MIME:
        raise HTTPException(415, "Pick a supported language and audio format.")
    audio = await request.body()
    if not 100 < len(audio) <= LIMIT:
        raise HTTPException(422, "Record up to 15 seconds of audio.")
    text = await run_in_threadpool(run, language.hear, audio, MIME[kind], lang)
    return {"text": text}


@app.post("/api/cue")
def cue(lang: str, target: Literal["L", "R", "H"]):
    if lang not in CUES:
        raise HTTPException(422, "Unknown language.")
    audio = run(language.speak, CUES[lang][target], lang)
    return Response(audio, media_type="audio/wav")


@app.get("/api/config")
def config():
    return {"ready": language.client is not None, "cues": CUES}


# Only ship explicitly listed browser resources.
ASSETS = {
    name: ((WEB / name).read_bytes(), mime)
    for name, mime in (
        ("index.html", "text/html"),
        ("editor.js", "text/javascript"),
        ("style.css", "text/css"),
        ("mark.svg", "image/svg+xml"),
    )
}


@app.get("/")
@app.get("/{name}")
def asset(name: str = "index.html"):
    if name not in ASSETS:
        raise HTTPException(404)
    data, content_type = ASSETS[name]
    return Response(data, media_type=content_type)
