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
import coaching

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
        cap = (
            LIMIT
            if request.url.path in ("/api/hear", "/api/card", "/api/dictate")
            else 8192
        )
        if not size.isdecimal() or len(size) > 9 or int(size) > cap:
            return Response(status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Permissions-Policy"] = (
        "camera=(), geolocation=(), microphone=(self)"
    )
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; "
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


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def require(valid, message, code):
    if not valid:
        raise HTTPException(code, message)


class Query(Strict):
    text: str = Field(min_length=1, max_length=180)


class Note(Strict):
    text: str = Field(min_length=1, max_length=360)
    source: str
    target: str


@app.post("/api/drills")
def drills(p: Query):
    require(p.text.strip(), "Describe a drill.", 422)
    return {"matches": run(coaching.search, p.text.strip())}


@app.post("/api/translate")
def translate(p: Note):
    require(
        p.source in CUES
        and p.target in CUES
        and p.source != p.target
        and p.text.strip(),
        "Choose different languages and enter a note.",
        422,
    )
    return run(coaching.translate, p.text.strip(), p.source, p.target)


@app.post("/api/card")
async def card(request: Request):
    mime = request.headers.get("content-type", "").split(";")[0]
    raw = await request.body()
    require(
        100 < len(raw) <= 3000000
        and (
            (mime == "image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n"))
            or (mime == "image/jpeg" and raw.startswith(b"\xff\xd8\xff"))
        ),
        "Choose a PNG or JPEG under 3 MB.",
        415,
    )
    return await run_in_threadpool(run, coaching.read_card, raw, mime.split("/")[1])


@app.post("/api/dictate")
async def dictate(request: Request, lang: str):
    require(lang in CUES, "Unknown language", 400)
    raw = await request.body()
    mime = request.headers.get("content-type", "").split(";")[0]
    require(
        mime in {"audio/mp4", "audio/webm", "audio/wav", "audio/ogg"}
        and 100 < len(raw) <= 3900000,
        "Use a short audio note under 3.9 MB.",
        415,
    )
    return await run_in_threadpool(run, coaching.dictate, raw, mime.split("/")[1], lang)


@app.post("/api/interpret")
def interpret(p: Instruction):
    if not p.spoken.strip():
        raise HTTPException(422, "Enter an instruction.")
    # Preserve the order of literal spoken CUES. Never drop an unfamiliar word.
    direct = coaching.literal_sequence(p.spoken, CUES)
    targets = direct if direct else run(language.parse_rule, p.spoken, p.draft)
    if all(p.draft) and targets != p.draft:
        review = run(coaching.review, p.spoken, p.draft, targets)
        if not review["accepted"]:
            raise HTTPException(
                422,
                "Could not verify that change. Your six calls are intact. Name the ball and direction, or tap to edit.",
            )
        return {"targets": targets, "review": review}
    return {"targets": targets}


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
        ("coach.mjs", "text/javascript"),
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
