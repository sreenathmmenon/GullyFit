from pathlib import Path
from contextlib import contextmanager
import hashlib, json, os, secrets, sqlite3, time, threading, collections
from typing import Literal
from fastapi import FastAPI, Request, HTTPException, Response
import mimetypes
import shutil
from concurrent.futures import ThreadPoolExecutor
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field, ConfigDict
from starlette.concurrency import run_in_threadpool
import language
import coaching
import cowork_review
import set_checkin
import training
import companions
from fastapi.responses import JSONResponse

BASE = Path(__file__).resolve().parent
DB = Path(
    os.getenv(
        "GF_DB",
        Path.home() / "Library" / "Application Support" / "GullyFit" / "play.db",
    )
)
DB.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
os.umask(0o077)
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[
        "localhost",
        "127.0.0.1",
        "testserver",
        os.getenv("GF_HOST", "localhost"),
    ],
)


def now():
    return int(time.time())


def uid():
    return secrets.token_urlsafe(16)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def require(condition, msg="Unavailable or expired.", status=404):
    if not condition:
        raise HTTPException(status, msg)


def storage_low():
    # Advisory only. A small available balance may still be sufficient for many sets.
    try:
        return shutil.disk_usage(DB.parent).free < 256 * 1024**2
    except OSError:
        return False


@contextmanager
def db():
    con = None
    try:
        con = sqlite3.connect(DB, timeout=5)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA foreign_keys = ON")
        with con:
            con.execute("BEGIN IMMEDIATE")
            companions.guard(con)
            yield con
    except sqlite3.OperationalError as exc:
        code = (getattr(exc, "sqlite_errorcode", 0) or 0) & 255
        if code == sqlite3.SQLITE_FULL:
            raise HTTPException(
                507, "Storage full. Free space on the Mac and retry."
            ) from exc
        if code in {sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED}:
            raise HTTPException(
                503, "The training log is busy. Wait a moment and retry."
            ) from exc
        if code in {
            sqlite3.SQLITE_CANTOPEN,
            sqlite3.SQLITE_IOERR,
            sqlite3.SQLITE_READONLY,
        }:
            raise HTTPException(
                503,
                "Cannot access the training log. Check free space and write access on the Mac.",
            ) from exc
        raise
    finally:
        if con is not None:
            con.close()


with db() as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,owner TEXT,config TEXT,created INTEGER,rev INTEGER,parent TEXT,retired INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS demos(sid TEXT PRIMARY KEY,mime TEXT,video BLOB);
    CREATE TABLE IF NOT EXISTS access(sid TEXT,person TEXT,PRIMARY KEY(sid,person));
    CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,sid TEXT,player TEXT,kind TEXT,events TEXT,feedback TEXT,created INTEGER,ended INTEGER);
    CREATE TABLE IF NOT EXISTS links(token TEXT PRIMARY KEY,owner TEXT,kind TEXT,target TEXT,payload TEXT,expires INTEGER,recipient TEXT);
    CREATE TABLE IF NOT EXISTS pair_codes(
        hash TEXT PRIMARY KEY, token TEXT UNIQUE REFERENCES links(token) ON DELETE CASCADE,
        deadline INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS over_links ON links(target,kind,expires);
    CREATE INDEX IF NOT EXISTS people ON runs(player);
    """)


def training_owner(actor):
    # A short read on the local store. Authorization is checked again inside each transaction.
    con = sqlite3.connect(DB.resolve().as_uri() + "?mode=ro", uri=True, timeout=2)
    try:
        con.row_factory = sqlite3.Row
        return companions.resolve(con, actor)
    finally:
        con.close()


@app.middleware("http")
async def private(req: Request, call_next):
    if not req.url.path.startswith("/api/"):
        return await call_next(req)
    is_shortcuts = req.url.path in (
        "/api/integrations/shortcuts",
        "/api/integrations/webhook",
        "/api/calls/webhook",
    )
    if not is_shortcuts and (
        req.headers.get("sec-fetch-site", "same-origin")
        not in (
            "same-origin",
            "none",
        )
        or (req.method != "GET" and req.headers.get("x-gullyfit") != "1")
    ):
        return Response(status_code=403)
    length = req.headers.get(
        "content-length", "0" if req.method in ("GET", "DELETE") else ""
    )
    max_body = {
        "/api/coach/set-check": set_checkin.MAX_BYTES,
        "/api/coach/week-review": 512,
        "/api/integrations/import": 52_000_000,
        "/api/training/restore": 128_000_000,
    }.get(req.url.path, 4_000_000)
    if not length.isdecimal() or len(length) > 9 or int(length) > max_body:
        return Response(status_code=413)
    cookie = req.cookies.get("gf")
    token = cookie or secrets.token_urlsafe(32)
    demo_cookie = (req.cookies.get("gf_demo") or "").strip().lower()
    active_demo = (
        demo_cookie
        if demo_cookie in demo_accounts.PROFILES
        and not req.url.path.startswith("/api/demo-users")
        and req.url.path != "/api/auth/signout"
        else None
    )
    req.state.demo_id = active_demo
    if active_demo:
        req.state.device_hash = actor = demo_accounts.owner_for(active_demo)
        req.state.me = actor
    else:
        req.state.device_hash = actor = digest(token)
        req.state.me = actor
    scope = None
    owner_scoped = req.url.path in ("/api/training", "/api/program", "/api/resolutions") or req.url.path.startswith(
        ("/api/training/", "/api/nutrition/", "/api/integrations/", "/api/coach/", "/api/resolutions/", "/api/calls/")
    )
    if owner_scoped and not is_shortcuts and not active_demo:
        try:
            req.state.me = await run_in_threadpool(training_owner, actor)
        except sqlite3.Error:
            return JSONResponse({"detail":"Cannot read device access. Check Mac storage and retry."},503,headers={"Cache-Control":"no-store"})
        scope = companions.binding.set(
            (actor, req.state.me, req.method != "GET", req.headers.get("X-Training-Profile"))
        )
    try:
        result = await call_next(req)
    finally:
        if scope is not None:
            companions.binding.reset(scope)
    # Mint the canonical browser session cookie ONLY on bootstrap/training/mutating calls,
    # never on secondary parallel GETs like /api/auth/status (prevents first-visit cookie race!).
    if not cookie and not active_demo and (req.url.path == "/api/training" or req.method != "GET"):
        result.set_cookie(
            "gf",
            token,
            max_age=86400 * 90,
            httponly=True,
            samesite="strict",
            secure=(req.url.scheme == "https" or req.headers.get("x-forwarded-proto") == "https"),
        )
    if req.url.path in {"/api/training", "/api/training/sync", "/api/training/measurements", "/api/training/timed"}:
        result.headers["X-Log-Storage"] = "low" if storage_low() else "ok"
    result.headers["Cache-Control"] = "no-store"
    result.headers["Referrer-Policy"] = "no-referrer"
    return result


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Call(Strict):
    spoken: str = Field(min_length=1, max_length=700)
    draft: list[Literal["L", "R", "H", ""]] = Field(min_length=6, max_length=6)


class Plan(Strict):
    title: str = Field(min_length=1, max_length=52)
    creator: str = Field(min_length=1, max_length=30)
    mode: Literal["play", "train", "care"]
    targets: list[Literal["L", "R", "H"]] = Field(min_length=6, max_length=6)
    pace: Literal[2400, 3400, 4600] = 3400
    win: int = Field(default=4, ge=1, le=6)
    rounds: int = Field(default=1, ge=1, le=4)
    rest: int = Field(default=10, ge=0, le=90)
    instructions: str = Field(default="", max_length=360)
    approved: bool = False
    parent: str | None = None
    revise: bool = False


class Start(Strict):
    session: str
    kind: Literal["match", "practice", "guided", "walkthrough"]
    run: str = Field(pattern="^[a-zA-Z0-9_-]{12,70}$")


class Ball(Strict):
    result: Literal["caught", "missed", "skipped", "self", "observed", "tap", "unseen"]
    elapsed: int = Field(ge=0, le=120000)
    trace: list[tuple[float, float]] = Field(default_factory=list, max_length=60)
    zone: tuple[float, float] | None = None


class Feedback(Strict):
    effort: Literal["Easy", "Manageable", "Too hard", "Stopped", ""]
    note: str = Field(default="", max_length=360)


class Share(Strict):
    kind: Literal["invite", "report"]
    target: str
    note: bool = False
    recipient: str = Field(default="", max_length=45)
    hours: Literal[1, 24, 72] = 24


def one(c, query, *args):
    row = c.execute(query, args).fetchone()
    require(row is not None)
    return dict(row)


def session(c, sid, user):
    row = one(c, "SELECT * FROM sessions WHERE id=?", sid)
    owner = row["owner"] == user
    require(
        owner
        or c.execute(
            "SELECT 1 FROM access WHERE sid=? AND person=?", (sid, user)
        ).fetchone()
    )
    # A player retains their exercise card, but the video requires an active invitation.
    can_watch = (
        owner
        or c.execute(
            "SELECT 1 FROM links WHERE kind='invite' AND target=? AND recipient=? AND expires>?",
            (sid, user, now()),
        ).fetchone()
    )
    demo = can_watch and c.execute("SELECT 1 FROM demos WHERE sid=?", (sid,)).fetchone()
    return {
        **json.loads(row["config"]),
        "video": bool(demo),
        "id": sid,
        "owner": owner,
        "created": row["created"],
        "rev": row["rev"],
        "retired": bool(row["retired"]),
    }


def run(c, rid, user):
    row = one(c, "SELECT * FROM runs WHERE id=? AND player=?", rid, user)
    row.pop("player")
    row["events"] = json.loads(row["events"])
    row["feedback"] = json.loads(row["feedback"])
    return row


@app.get("/api/home")
def home(request: Request):
    me = request.state.me
    with db() as c:
        sessions = [
            session(c, i[0], me)
            for i in c.execute(
                "SELECT id FROM sessions WHERE owner=? OR id IN (SELECT sid FROM access WHERE person=?) ORDER BY created DESC,rowid DESC",
                (me, me),
            ).fetchall()
        ]
        runs = [
            run(c, i[0], me)
            for i in c.execute(
                "SELECT id FROM runs WHERE player=? ORDER BY created DESC,rowid DESC",
                (me,),
            ).fetchall()
        ]
        links = [
            dict(i)
            for i in c.execute(
                "SELECT substr(token,1,16) AS id,kind,target,expires,recipient IS NOT NULL AS opened FROM links WHERE owner=? AND expires>? ORDER BY rowid DESC",
                (me, now()),
            )
        ]
        reports = [
            {"id": r[0], **json.loads(r[1]), "expires": r[2]}
            for r in c.execute(
                "SELECT substr(token,1,16),payload,expires FROM links WHERE recipient=? AND expires>? AND kind='report'",
                (me, now()),
            )
        ]
    return dict(
        sessions=sessions,
        runs=runs,
        links=links,
        reports=reports,
        sarvam=bool(language.client),
    )


@app.post("/api/plans")
def save(p: Plan, request: Request):
    require(
        p.title.strip() and p.creator.strip(), "Choose a title and creator name.", 400
    )
    if p.mode == "play":
        p.rounds = 1
    if p.mode == "care":
        require(
            p.approved and p.instructions.strip(),
            "Review the instructions before approving.",
            400,
        )
        p.rounds = 1
    me = request.state.me
    sid = uid()
    with db() as c:
        rev = 1
        if p.parent:
            parent = session(c, p.parent, me)
            if p.revise:
                require(
                    parent["owner"]
                    and parent["mode"] == p.mode
                    and not parent["retired"],
                    "Reopen the latest version.",
                    409,
                )
                rev = parent["rev"] + 1
                c.execute("UPDATE sessions SET retired=1 WHERE id=?", (p.parent,))
                c.execute(
                    "DELETE FROM links WHERE kind='invite' AND target=?", (p.parent,)
                )
        c.execute(
            "INSERT INTO sessions VALUES(?,?,?,?,?,?,0)",
            (sid, me, p.model_dump_json(), now(), rev, p.parent),
        )
        return session(c, sid, me)


@app.post("/api/runs")
def start(p: Start, request: Request):
    me = request.state.me
    with db() as c:
        s = session(c, p.session, me)
        require(not s["retired"], "Open the latest revision.", 409)
        require(
            (p.kind == "guided" if s["mode"] == "care" else p.kind != "guided"),
            "This mode is unavailable.",
            400,
        )
        c.execute(
            "INSERT OR IGNORE INTO runs VALUES(?,?,?,?,?,?,?,NULL)",
            (p.run, p.session, me, p.kind, "[]", "{}", now()),
        )
        r = run(c, p.run, me)
        require(
            r["sid"] == p.session and r["kind"] == p.kind,
            "Attempt already exists.",
            409,
        )
        return r


@app.get("/api/runs/{rid}")
def get_run(rid: str, request: Request):
    with db() as c:
        return run(c, rid, request.state.me)


@app.put("/api/runs/{rid}/{index}")
def record(rid: str, index: int, p: Ball, request: Request):
    me = request.state.me
    with db() as c:
        r = run(c, rid, me)
        s = session(c, r["sid"], me)
        events = r["events"]
        n = 6 * s["rounds"]
        require(0 <= index < n, "Invalid target.", 400)
        allowed = {
            "guided": ("self", "skipped", "observed", "unseen"),
            "walkthrough": ("tap", "skipped"),
        }
        require(
            p.result in allowed.get(r["kind"], ("caught", "missed")),
            "Invalid outcome.",
            400,
        )
        require(
            all(0 <= x <= 1 and 0 <= y <= 1 for x, y in p.trace),
            "Invalid coordinates.",
            400,
        )
        if p.zone is not None:
            require(all(0 <= v <= 1 for v in p.zone), "Invalid target position.", 400)
        if s["mode"] == "care":
            require(
                p.result in ("self", "skipped"),
                "Care rehearsals require self-report.",
                400,
            )
            p.trace = []
            p.zone = None
        ev = p.model_dump(mode="json")
        ev["cue"] = s["targets"][index % 6]
        if index < len(events):
            require(events[index] == ev, "This target has already been saved.", 409)
            return r
        require(
            len(events) == index and not r["ended"],
            "Refresh to recover the saved round.",
            409,
        )
        events.append(ev)
        c.execute(
            "UPDATE runs SET events=?,ended=? WHERE id=?",
            (json.dumps(events), now() if len(events) == n else None, rid),
        )
        return run(c, rid, me)


@app.post("/api/feedback/{rid}")
def feedback(rid: str, p: Feedback, request: Request):
    with db() as c:
        run(c, rid, request.state.me)
        c.execute("UPDATE runs SET feedback=? WHERE id=?", (p.model_dump_json(), rid))
    return {"ok": True}


@app.post("/api/links")
def share(p: Share, request: Request):
    me = request.state.me
    payload = {}
    with db() as c:
        if p.kind == "invite":
            plan = session(c, p.target, me)
            require(
                plan["owner"] and not plan["retired"],
                "Only the creator can invite.",
                403,
            )
        else:
            r = run(c, p.target, me)
            plan = session(c, r["sid"], me)
            require(p.recipient.strip(), "Name the intended viewer.", 400)
            payload = dict(
                title=plan["title"],
                mode=plan["mode"],
                version=plan["rev"],
                kind=r["kind"],
                viewer=p.recipient,
                outcomes=[
                    {"cue": e["cue"], "result": e["result"]} for e in r["events"]
                ],
                total=plan["rounds"] * 6,
                created=r["created"],
                complete=bool(r["ended"]),
                note=r["feedback"].get("note", "") if p.note else "",
            )
        token = secrets.token_urlsafe(32)
        expires = now() + 3600 * p.hours
        c.execute(
            "INSERT INTO links VALUES(?,?,?,?,?,?,NULL)",
            (digest(token), me, p.kind, p.target, json.dumps(payload), expires),
        )
        reply = {"token": token, "expires": expires}
        if p.kind == "invite" and plan["mode"] == "play":
            code = "".join(
                secrets.choice("23456789ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(10)
            )
            deadline = now() + 600
            c.execute("DELETE FROM pair_codes WHERE deadline<=?", (now(),))
            c.execute(
                "INSERT INTO pair_codes VALUES(?,?,?)",
                (digest(code), digest(token), deadline),
            )
            reply.update(code=code, until=deadline, pitch=pitch(digest(token)))
    return reply


def pitch(token):
    # A visible label for matching two screens, unrelated to the join code.
    return token[:5].upper()


def boards_for(c, sid, me):
    rows = c.execute(
        """SELECT * FROM links WHERE target=? AND kind='invite' AND expires>?
                       AND recipient IS NOT NULL AND (owner=? OR recipient=?) ORDER BY rowid DESC""",
        (sid, now(), me, me),
    ).fetchall()
    boards = []
    for row in rows:
        scores = json.loads(row["payload"])
        role = "host" if row["owner"] == me else "guest"
        rival = "guest" if role == "host" else "host"
        mine, other = scores.get(role), scores.get(rival)
        boards.append(
            dict(
                id=row["token"][:16],
                pitch=pitch(row["token"]),
                expires=row["expires"],
                mine=mine,
                other=other and other["balls"],
            )
        )
    return boards


@app.get("/api/boards/{sid}")
def boards(sid: str, request: Request):
    me = request.state.me
    with db() as c:
        plan = session(c, sid, me)
        require(plan["mode"] == "play")
        return boards_for(c, sid, me)


class Choice(Strict):
    run: str | None = None


@app.put("/api/boards/{sid}/{bid}")
def choose_score(sid: str, bid: str, p: Choice, request: Request):
    me = request.state.me
    with db() as c:
        plan = session(c, sid, me)
        require(plan["mode"] == "play" and not plan["retired"])
        row = one(
            c,
            """SELECT * FROM links WHERE kind='invite' AND target=? AND substr(token,1,16)=?
            AND recipient IS NOT NULL AND (owner=? OR recipient=?) AND expires>?""",
            sid,
            bid,
            me,
            me,
            now(),
        )
        scores = json.loads(row["payload"])
        role = "host" if row["owner"] == me else "guest"
        if p.run is None:
            scores.pop(role, None)
        else:
            r = run(c, p.run, me)
            require(
                r["sid"] == sid
                and r["kind"] == "match"
                and r["ended"]
                and len(r["events"]) == 6,
                "Choose a finished match from this exact over.",
                409,
            )
            scores[role] = {
                "run": p.run,
                "balls": [e["result"] == "caught" for e in r["events"]],
            }
        c.execute(
            "UPDATE links SET payload=? WHERE token=?",
            (json.dumps(scores), row["token"]),
        )
        return boards_for(c, sid, me)


code_attempts = collections.deque()
code_lock = threading.Lock()


def code_token(c, code, me):
    with code_lock:
        t = time.monotonic()
        while code_attempts and t - code_attempts[0] >= 60:
            code_attempts.popleft()
        require(
            len(code_attempts) < 20, "Wait a minute before entering another code.", 429
        )
        code_attempts.append(t)
    key = digest(str(code).upper().replace("-", "").replace(" ", ""))
    return one(
        c,
        """SELECT p.token FROM pair_codes p JOIN links l ON l.token=p.token
          WHERE p.hash=? AND p.deadline>? AND l.owner<>? AND l.recipient IS NULL""",
        key,
        now(),
        me,
    )["token"]


@app.post("/api/open")
def join(request: Request, body: dict):
    key = digest(str(body.get("token", "")))
    me = request.state.me
    with db() as c:
        if "code" in body and not body.get("token"):
            key = code_token(c, body["code"], me)
        row = one(c, "SELECT * FROM links WHERE token=? AND expires>?", key, now())
        require(
            row["recipient"] in (None, me) or row["owner"] == me,
            "This link was claimed by another browser.",
            403,
        )
        # The first response must include the newly granted video access.
        if me != row["owner"]:
            c.execute("UPDATE links SET recipient=? WHERE token=?", (me, key))
        if row["kind"] == "invite":
            sid = row["target"]
            if me != row["owner"]:
                c.execute("INSERT OR IGNORE INTO access VALUES(?,?)", (sid, me))
            data = {"plan": session(c, sid, me)}
            if me != row["owner"]:
                c.execute("DELETE FROM pair_codes WHERE token=?", (key,))
        else:
            data = {"report": json.loads(row["payload"]), "expires": row["expires"]}
        return data


@app.delete("/api/links/{lid}")
def revoke(lid: str, request: Request):
    with db() as c:
        c.execute(
            "DELETE FROM links WHERE substr(token,1,16)=? AND owner=?",
            (lid, request.state.me),
        )
    return {"ok": True}


@app.delete("/api/personal")
def forget(request: Request):
    with db() as c:
        import auth
        # A paired browser must disconnect before erasing anything. Never inherit
        # destructive authority from the linked owner's training view.
        actor = request.state.device_hash
        companions.forget(c, actor)
        me = auth.resolve_owner(c, actor) or actor
        if me != actor:
            companions.forget(c, me)
        marker = request.headers.get("X-Training-Profile")
        if marker:
            companions.require(marker == offline.profile(c, me))
        c.execute("DELETE FROM oauth_states WHERE device_hash=?", (actor,))
        for owner in {actor, me}:
            _erase_history(c, owner)
    return {"ok": True}


def _erase_history(c, me):
    c.execute("DELETE FROM links WHERE owner=? OR recipient=?", (me, me))
    c.execute(
        "DELETE FROM demos WHERE sid IN (SELECT id FROM sessions WHERE owner=?)",
        (me,),
    )
    c.execute("DELETE FROM runs WHERE player=?", (me,))
    c.execute("DELETE FROM training WHERE owner=?", (me,))
    c.execute("DELETE FROM device_log WHERE owner=?", (me,))
    c.execute("DELETE FROM programs WHERE owner=?", (me,))
    c.execute("DELETE FROM lift_goals WHERE owner=?", (me,))
    c.execute("DELETE FROM weekly_targets WHERE owner=?", (me,))
    c.execute("DELETE FROM training_setups WHERE owner=?", (me,))
    c.execute("DELETE FROM timed WHERE owner=?", (me,))
    c.execute("DELETE FROM measurements WHERE owner=?", (me,))
    c.execute("DELETE FROM personal_lifts WHERE owner=?", (me,))
    c.execute("DELETE FROM daily_checkins WHERE owner=?", (me,))
    c.execute("DELETE FROM habit_defs WHERE owner=?", (me,))
    c.execute("DELETE FROM biometrics WHERE owner=?", (me,))
    c.execute("DELETE FROM sync_tokens WHERE owner=?", (me,))
    c.execute("DELETE FROM nutrition_profile WHERE owner=?", (me,))
    c.execute("DELETE FROM nutrition_logs WHERE owner=?", (me,))
    c.execute("DELETE FROM nutrition_presets WHERE owner=?", (me,))
    c.execute("DELETE FROM resolutions WHERE owner=?", (me,))
    c.execute("DELETE FROM coach_links WHERE client_owner=? OR viewer_owner=?", (me, me))
    c.execute("DELETE FROM circle_cheers WHERE client_owner=?", (me,))
    c.execute("DELETE FROM call_prefs WHERE owner=?", (me,))
    c.execute("DELETE FROM call_logs WHERE owner=?", (me,))
    c.execute("DELETE FROM call_slots WHERE owner=?", (me,))
    c.execute("DELETE FROM user_profiles WHERE owner=?", (me,))
    c.execute("DELETE FROM coach_proposals WHERE client_owner=? OR coach_owner=?", (me, me))
    c.execute("DELETE FROM access WHERE person=?", (me,))
    c.execute("UPDATE sessions SET retired=1,owner='' WHERE owner=?", (me,))
    c.execute(
        "DELETE FROM sessions WHERE owner='' AND id NOT IN (SELECT sid FROM access)"
    )


@app.put("/api/demo/{sid}")
async def add_demo(sid: str, request: Request):
    content = await request.body()
    mime = request.headers.get("content-type", "").split(";")[0]
    valid = (mime == "video/mp4" and content[4:8] == b"ftyp") or (
        mime == "video/webm" and content[:4] == bytes.fromhex("1a45dfa3")
    )
    require(
        valid and 16 < len(content) <= 3900000,
        "Select an original MP4 or WebM under 3.9 MB.",
        400,
    )
    with db() as c:
        plan = session(c, sid, request.state.me)
        require(
            plan["owner"] and not plan["retired"] and plan["mode"] == "train",
            "Creator access required.",
            403,
        )
        require(
            not plan["video"]
            and not c.execute("SELECT 1 FROM access WHERE sid=?", (sid,)).fetchone(),
            "Create a new revision to change this demo.",
            409,
        )
        c.execute("INSERT INTO demos VALUES (?,?,?)", (sid, mime, content))
    return {"ok": True}


@app.get("/api/demo/{sid}")
def get_demo(sid: str, request: Request):
    with db() as c:
        require(session(c, sid, request.state.me)["video"])
        row = one(c, "SELECT * FROM demos WHERE sid=?", sid)
    media = row["video"]
    n = len(media)
    headers = {"Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff"}
    requested = request.headers.get("range")
    if requested:
        try:
            if not requested.startswith("bytes="):
                raise ValueError
            a, b = requested[6:].split("-")
            start = int(a) if a else max(0, n - int(b))
            end = min(n - 1, int(b)) if a and b else n - 1
            if not 0 <= start <= end < n:
                raise ValueError
        except ValueError:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{n}"})
        headers["Content-Range"] = f"bytes {start}-{end}/{n}"
        return Response(
            media[start : end + 1],
            media_type=row["mime"],
            headers=headers,
            status_code=206,
        )
    return Response(media, media_type=row["mime"], headers=headers)


@app.delete("/api/demo/{sid}")
def remove_demo(sid: str, request: Request):
    with db() as c:
        require(
            session(c, sid, request.state.me)["owner"], "Creator access required.", 403
        )
        c.execute("DELETE FROM demos WHERE sid=?", (sid,))
    return {"ok": True}


limiter = collections.deque()
lock = threading.Lock()


def sarvam(fn, *args):
    require(language.client, "Sarvam key missing. Use the manual editor.", 503)
    with lock:
        while limiter and time.time() - limiter[0] > 60:
            limiter.popleft()
        require(
            len(limiter) < 45, "Speech limit reached. Try again in one minute.", 429
        )
        limiter.append(time.time())
    try:
        return fn(*args)
    except language.Unclear as err:
        raise HTTPException(422, str(err))
    except Exception as e:
        raise HTTPException(
            503, "Speech service unavailable. Try again or use the editor and captions."
        ) from None


class Query(Strict):
    text: str = Field(min_length=1, max_length=180)


class Note(Strict):
    text: str = Field(min_length=1, max_length=360)
    source: str
    target: str


@app.post("/api/drills")
def drills(p: Query):
    require(p.text.strip(), "Describe a drill.", 422)
    return {"matches": sarvam(coaching.search, p.text.strip())}


@app.post("/api/translate")
def translate(p: Note):
    require(
        p.source in cues
        and p.target in cues
        and p.source != p.target
        and p.text.strip(),
        "Choose different languages and enter a note.",
        422,
    )
    return sarvam(coaching.translate, p.text.strip(), p.source, p.target)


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
    return await run_in_threadpool(sarvam, coaching.read_card, raw, mime.split("/")[1])


@app.post("/api/dictate")
async def dictate(request: Request, lang: str):
    require(lang in cues, "Unknown language", 400)
    raw = await request.body()
    mime = request.headers.get("content-type", "").split(";")[0]
    require(
        mime in {"audio/mp4", "audio/webm", "audio/wav", "audio/ogg"}
        and 100 < len(raw) <= 3900000,
        "Use a short audio note under 3.9 MB.",
        415,
    )
    return await run_in_threadpool(
        sarvam, coaching.dictate, raw, mime.split("/")[1], lang
    )


@app.post("/api/interpret")
def interpret(p: Call):
    # Preserve the order of literal spoken cues. Never drop an unfamiliar word.
    direct = coaching.literal_sequence(p.spoken, cues)
    targets = direct if direct else sarvam(language.parse_rule, p.spoken, p.draft)
    if all(p.draft) and targets != p.draft:
        review = sarvam(coaching.review, p.spoken, p.draft, targets)
        if not review["accepted"]:
            raise HTTPException(
                422,
                "Could not verify that change. Your six calls are intact. Name the ball and direction, or tap to edit.",
            )
        return {"targets": targets, "review": review}
    return {"targets": targets}


@app.post("/api/hear")
async def hear(request: Request, lang: str, words: bool = False):
    require(lang in language.languages, "Unknown language", 400)
    raw = await request.body()
    mime = request.headers.get("content-type", "").split(";")[0]
    require(
        mime in ["audio/mp4", "audio/webm", "audio/ogg", "audio/wav"]
        and 100 < len(raw) <= 3900000,
        "Select a valid audio clip up to 24 seconds." if words else "Record up to 15 seconds of audio.",
        400,
    )
    if words:
        return await run_in_threadpool(sarvam, language.hear, raw, mime.split("/")[1], lang, True)
    return {"text": await run_in_threadpool(sarvam, language.hear, raw, mime.split("/")[1], lang)}


@app.get("/api/audio")
def audio(lang: str, key: str):
    require(lang in language.languages and key in cues[lang] and key != "name")
    return Response(
        sarvam(language.speak, cues[lang][key], lang), media_type="audio/wav"
    )


voice_slots = threading.BoundedSemaphore(2)
voice_usage = collections.deque()


def verify_voice_owner(owner, marker):
    with db() as conn:
        require(marker == companions.profile(conn, owner), "Reopen working sets.", 409)


@app.post("/api/coach/set-check")
async def spoken_set(request: Request, lang: str):
    owner = request.state.me
    require(lang in set_checkin.LANGUAGES, "Choose a supported language.", 400)
    require(request.headers.get("content-type", "").split(";")[0] == "audio/wav",
            "Select a short voice note.", 415)
    await run_in_threadpool(verify_voice_owner, owner, request.headers.get("X-Training-Profile"))
    settings = set_checkin.config()
    require(settings, "Voice check-ins are unavailable. Use the guide instead.", 503)
    try:
        clip = set_checkin.pcm(await request.body())
    except (ValueError, EOFError, set_checkin.wave.Error):
        raise HTTPException(400, "Choose a voice note between half a second and ten seconds.") from None
    require(voice_slots.acquire(blocking=False), "Voice check-ins are busy. Try again soon.", 429)
    try:
        with lock:
            stamp = time.monotonic()
            while voice_usage and stamp - voice_usage[0][0] >= 86400:
                voice_usage.popleft()
            require(len(voice_usage) < 100, "Daily check-in limit reached.", 429)
            mine = [stamp-t for t, who in voice_usage if who == owner]
            require(len(mine) < 8 and (not mine or mine[-1] >= 60),
                    "Up to eight checks a day, one minute apart.", 429)
            voice_usage.append((stamp, owner))
        try:
            return await set_checkin.exchange(clip, lang, settings)
        except Exception:
            raise HTTPException(503, "No clear reply. Try a shorter clip or use the guide.") from None
    finally:
        voice_slots.release()


review_slots = threading.BoundedSemaphore(2)
review_usage = collections.deque()


@app.post("/api/coach/week-review")
def week_review(item: cowork_review.Week, request: Request):
    owner = request.state.me
    with db() as conn:
        require(request.headers.get("X-Training-Profile") == companions.profile(conn, owner),
                "Reopen Weekly sets to refresh your profile.", 409)
    require(language.key, "Online reviews are unavailable.", 503)
    require(review_slots.acquire(blocking=False), "Reviews are busy. Try again shortly.", 429)
    try:
        with lock:
            stamp = time.monotonic()
            while review_usage and stamp - review_usage[0][0] >= 86400:
                review_usage.popleft()
            require(len(review_usage) < 200, "Daily review limit reached.", 429)
            require(not any(who == owner and stamp - when < 60 for when, who in review_usage),
                    "Wait one minute between reviews.", 429)
            review_usage.append((stamp, owner))
        try:
            return {"text": cowork_review.review(item, language.key)}
        except Exception:
            raise HTTPException(503, "Review unavailable. Try again in a minute.") from None
    finally:
        review_slots.release()


training.mount(app, db, sarvam)
cues = json.loads((BASE / "web/cues.json").read_text())
# Read the public asset tree once so macOS file offloading cannot stall live play.
web = BASE / "web"


def asset(path):
    mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    if path.suffix == ".webmanifest":
        mime = "application/manifest+json"
    for attempt in range(3):
        try:
            return str(path.relative_to(web)), (path.read_bytes(), mime)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(0.2)


class LazyAssets:
    """Index web assets at startup without blocking on 75 MB of iCloud/disk reads; cache on first access."""

    def __init__(self, root: Path, bundle_order: list[str]):
        self._root = root
        self._bundle_order = list(bundle_order)
        self._paths: dict[str, Path] = {}
        self._cache: dict[str, tuple[bytes, str]] = {}
        self._lock = threading.Lock()
        allowed = {
            ".js", ".mjs", ".css", ".svg", ".webmanifest", ".html",
            ".json", ".wasm", ".task", ".png", ".jpg", ".woff2", ".wav",
        }
        for f in root.rglob("*"):
            if f.is_file() and not f.is_symlink() and f.suffix in allowed:
                self._paths[str(f.relative_to(root))] = f

    def _read_path(self, key: str) -> tuple[bytes, str]:
        if key == "app.css":
            parts = [self[name][0] for name in self._bundle_order if name in self._paths]
            return b"\n".join(parts), "text/css"
        return asset(self._paths[key])[1]

    def __contains__(self, key: object) -> bool:
        return key == "app.css" or key in self._paths or key in self._cache

    def __iter__(self):
        yield from self._paths
        if "app.css" not in self._paths:
            yield "app.css"

    def keys(self):
        return list(iter(self))

    def __len__(self) -> int:
        return len(self._paths) + (0 if "app.css" in self._paths else 1)

    def __getitem__(self, key: str) -> tuple[bytes, str]:
        hit = self._cache.get(key)
        if hit is not None:
            return hit
        if key not in self:
            raise KeyError(key)
        val = self._read_path(key)
        with self._lock:
            self._cache[key] = val
        return val

    def get(self, key: str, default=None):
        return self[key] if key in self else default

    def __setitem__(self, key: str, value: tuple[bytes, str]) -> None:
        with self._lock:
            self._cache[key] = value


# Bundle all modular training stylesheets into one zero-waterfall /app.css asset in exact cascade order.
CSS_BUNDLE_ORDER = [
    "tokens.css",
    "fitness.css",
    "club.css",
    "schedule.css",
    "lifting.css",
    "live-sets.css",
    "notebook.css",
    "set-types.css",
    "offline.css",
    "setups.css",
    "personal.css",
    "measurements.css",
    "rest-clock.css",
    "training-review.css",
    "recap-tools.css",
    "training-report.css",
    "workout-drafts.css",
    "quick-plan.css",
    "rack-fit.css",
    "live-rack.css",
    "finish-review.css",
    "timed.css",
    "message.css",
    "motion-review.css",
    "set-pad.css",
    "appointments.css",
    "remaining.css",
    "tailor.css",
    "companions.css",
    "training-year.css",
    "session-log.css",
    "lift-switch.css",
    "plan-sheet.css",
    "load-units.css",
    "workout-bar.css",
    "form-preview.css",
    "workout-result.css",
    "voice-review.css",
    "habits.css",
    "watch-hud.css",
    "vitality-rings.css",
    "integrations.css",
    "fuel.css",
    "resolution.css",
    "coach-hub.css",
    "comfort.css",
    "call-alerts.css",
    "muscle-map.css",
    "slip-recovery.css",
    "kinetic-paper.css",
]
assets = LazyAssets(web, CSS_BUNDLE_ORDER)


import offline
import coach_live
import demo_accounts

offline.mount(app, db, web, assets)
companions.mount(app, db)
coach_live.mount(app, db, sarvam)
demo_accounts.mount(app, db)


@app.get("/demos/{name}")
async def exercise_video(name: str):
    from starlette.responses import FileResponse
    import re

    if name.endswith(".jpg"):
        return await serve("demos/" + name)
    require(re.fullmatch(r"[a-z0-9]+[.]mp4", name))
    path = web / "demos" / name
    require(path.is_file() and not path.is_symlink())
    return FileResponse(
        path,
        media_type="video/mp4",
        headers={
            "Cache-Control": "private, max-age=86400",
            "X-Content-Type-Options": "nosniff",
        },
    )


@app.get("/{path:path}")
async def serve(path: str):
    require((path or "index.html") in assets)
    content, mime = assets[path or "index.html"]
    return Response(
        content,
        media_type=mime,
        headers={
            "Cache-Control": (
                "private, max-age=3600"
                if path.startswith(("assets/", "vision/"))
                else "no-cache"
            ),
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
        },
    )
