"""Opt-in access to one training log from a second browser on the same local server."""

from contextvars import ContextVar
import hashlib
import secrets
import time
from typing import Literal
from fastapi import HTTPException, Request
from pydantic import Field
from training import Model
from offline import profile

# A browser keeps its own identity. This mapping applies only to training routes.
binding = ContextVar("training_binding", default=None)
TTL = 300
LIFETIME = 30 * 86400
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
DATA = (
    "training",
    "programs",
    "lift_goals",
    "weekly_targets",
    "training_setups",
    "measurements",
    "timed",
    "personal_lifts",
    "daily_checkins",
    "habit_defs",
    "biometrics",
    "nutrition_profile",
    "nutrition_logs",
    "nutrition_presets",
    "resolutions",
)
CHANGED = "Training access changed. Reload before continuing."


class Change(Model):
    action: Literal["create", "request", "approve", "connect", "cancel", "remove"]
    profile: str = Field(pattern=r"^[a-f0-9]{32}$")
    id: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")
    code: str = Field(default="", max_length=16)
    name: str = Field(default="", max_length=36)
    check: str = Field(default="", max_length=4)


def now():
    return int(time.time())


def fingerprint(text):
    return hashlib.sha256(text.encode()).hexdigest()


def require(ok, msg=CHANGED, status=409):
    if not ok:
        raise HTTPException(status, msg)


def current(c, actor):
    return c.execute(
        "SELECT * FROM training_devices WHERE device=? AND expires>?", (actor, now())
    ).fetchone()


def resolve(c, actor):
    import auth
    account = auth.resolve_owner(c, actor)
    if account:
        return account
    row = current(c, actor)
    return row["owner"] if row else actor


def guard(c):
    # Recheck after BEGIN IMMEDIATE. A revoke, link or profile reset that won
    # the write lock first also invalidates requests already in flight.
    link = binding.get()
    if not link:
        return
    actor, owner, write, marker = link
    require(resolve(c, actor) == owner)
    if write and (current(c, actor) or marker is not None):
        require(marker == profile(c, owner))


def has_data(c, actor):
    return any(
        c.execute(f"SELECT 1 FROM {table} WHERE owner=? LIMIT 1", (actor,)).fetchone()
        for table in DATA
    )


def prune(c):
    stamp = now()
    c.execute("DELETE FROM training_invitations WHERE expires<=?", (stamp,))
    c.execute("DELETE FROM training_devices WHERE expires<=?", (stamp,))
    c.execute("DELETE FROM training_attempts WHERE stamp<=?", (stamp - 60,))


def forget(c, actor):
    require(
        not current(c, actor),
        "Disconnect this browser before deleting its own data.",
        403,
    )
    for t in ("training_devices", "training_invitations"):
        c.execute(f"DELETE FROM {t} WHERE owner=? OR device=?", (actor, actor))
    c.execute("DELETE FROM training_attempts WHERE actor=?", (actor,))


def devices(c, owner):
    return [
        dict(r)
        for r in c.execute(
            "SELECT id,name,created,expires FROM training_devices WHERE owner=? AND expires>? ORDER BY created DESC,id",
            (owner, now()),
        )
    ]


def waiting(c, actor):
    return c.execute(
        "SELECT * FROM training_invitations WHERE (owner=? OR device=?) AND expires>?",
        (actor, actor, now()),
    ).fetchone()


def status(c, actor):
    member = current(c, actor)
    if member:
        return dict(
            mode="linked",
            id=member["id"],
            name=member["name"],
            expires=member["expires"],
        )
    invitation = waiting(c, actor)
    out = dict(mode="home", devices=devices(c, actor), empty=not has_data(c, actor))
    if invitation:
        receiving = invitation["device"] == actor
        out.update(
            id=invitation["id"], expires=invitation["expires"], name=invitation["name"]
        )
        if receiving:
            out.update(
                mode="ready" if invitation["approved"] else "waiting",
                check=invitation["challenge"],
            )
        else:
            out.update(
                mode="granted"
                if invitation["approved"]
                else "review"
                if invitation["device"]
                else "offering"
            )
    return out


def throttle(c, actor):
    if (
        c.execute(
            "SELECT COUNT(*) FROM training_attempts WHERE actor=?", (actor,)
        ).fetchone()[0]
        >= 6
        or c.execute("SELECT COUNT(*) FROM training_attempts").fetchone()[0] >= 48
    ):
        raise HTTPException(429, "Too many attempts. Wait one minute and try again.")
    c.execute("INSERT INTO training_attempts VALUES(?,?)", (actor, now()))


def joinable(c, actor):
    require(not current(c, actor) and not devices(c, actor))
    require(
        not has_data(c, actor),
        "Use a fresh browser profile. Existing logs stay separate.",
    )


def mount(app, db):
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS training_devices(
          device TEXT PRIMARY KEY, owner TEXT NOT NULL, id TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
          created INTEGER NOT NULL, expires INTEGER NOT NULL, CHECK(device<>owner));
        CREATE INDEX IF NOT EXISTS training_devices_owner ON training_devices(owner);
        CREATE TABLE IF NOT EXISTS training_invitations(
          owner TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, code_hash TEXT UNIQUE, device TEXT UNIQUE,
          name TEXT, challenge TEXT, approved INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS training_attempts(actor TEXT NOT NULL,stamp INTEGER NOT NULL);
        """)
        prune(c)

    @app.get("/api/devices")
    def get_devices(request: Request):
        with db() as c:
            actor = request.state.me
            import auth
            actor = auth.resolve_owner(c, actor) or actor
            marker = request.headers.get("X-Training-Profile")
            if marker and marker != profile(c, resolve(c, actor)):
                return {"mode": "changed"}
            return dict(status(c, actor), stamp=now())

    @app.post("/api/devices")
    def manage(p: Change, request: Request):
        actor = request.state.me
        failure = None
        with db() as c:
            prune(c)
            import auth
            actor = auth.resolve_owner(c, actor) or actor
            effective = resolve(c, actor)
            require(profile(c, effective) == p.profile)
            invitation = waiting(c, actor)
            owner = effective == actor
            action = p.action
            if action == "create":
                require(
                    owner and not invitation, "Finish or cancel the current link first."
                )
                require(
                    len(devices(c, actor)) < 4, "Remove a device before adding another."
                )
                code = "".join(secrets.choice(ALPHABET) for _ in range(10))
                c.execute(
                    "INSERT INTO training_invitations(owner,id,code_hash,expires) VALUES(?,?,?,?)",
                    (actor, secrets.token_hex(16), fingerprint(code), now() + TTL),
                )
                return dict(status(c, actor), code=code, stamp=now())
            if action == "request":
                require(owner and not invitation)
                joinable(c, actor)
                name = " ".join(p.name.split())
                require(
                    1 <= len(name) <= 36 and name.isprintable(),
                    "Give this browser a short name.",
                    422,
                )
                throttle(c, actor)
                code = p.code.replace("-", "").replace(" ", "").upper()
                row = c.execute(
                    "SELECT owner FROM training_invitations WHERE code_hash=? AND expires>? AND device IS NULL",
                    (fingerprint(code), now()),
                ).fetchone()
                if not row or row["owner"] == actor:
                    failure = "That code is unavailable. Check it or create a new one."
                else:
                    c.execute(
                        "UPDATE training_invitations SET code_hash=NULL,device=?,name=?,challenge=? WHERE owner=?",
                        (actor, name, f"{secrets.randbelow(10000):04d}", row["owner"]),
                    )
            elif action == "remove":
                row = c.execute(
                    "SELECT * FROM training_devices WHERE id=? AND (owner=? OR device=?)",
                    (p.id, actor, actor),
                ).fetchone()
                require(row)
                c.execute("DELETE FROM training_devices WHERE id=?", (p.id,))
            else:
                require(
                    invitation and p.id == invitation["id"],
                    "This request ended. Start again.",
                )
                if action == "cancel":
                    c.execute("DELETE FROM training_invitations WHERE id=?", (p.id,))
                elif action == "approve":
                    require(
                        actor == invitation["owner"]
                        and invitation["device"]
                        and not invitation["approved"]
                    )
                    throttle(c, actor)
                    if not p.check.isascii() or not secrets.compare_digest(
                        p.check, invitation["challenge"]
                    ):
                        failure = (
                            "The four digits do not match. Check the other screen."
                        )
                    else:
                        c.execute(
                            "UPDATE training_invitations SET approved=1 WHERE id=?",
                            (p.id,),
                        )
                elif action == "connect":
                    require(actor == invitation["device"] and invitation["approved"])
                    joinable(c, actor)
                    host = invitation["owner"]
                    require(not current(c, host) and len(devices(c, host)) < 4)
                    c.execute(
                        "INSERT INTO training_devices VALUES(?,?,?,?,?,?)",
                        (
                            actor,
                            host,
                            p.id,
                            invitation["name"],
                            now(),
                            now() + LIFETIME,
                        ),
                    )
                    c.execute("DELETE FROM training_invitations WHERE id=?", (p.id,))
            if not failure:
                return dict(status(c, actor), stamp=now())
        # Commit failed attempts before sending an error response.
        raise HTTPException(409, failure)
