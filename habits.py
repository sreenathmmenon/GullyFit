"""Daily readiness check-ins, planned rest days, and optional movement/recovery habits.
Stored privately per browser profile. Never sent to external AI providers."""

import json
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import HTTPException, Request
from pydantic import Field, StrictBool, model_validator

from training import Model

LIMIT = 3650
Token = Annotated[str, Field(pattern=r"^[0-9a-f]{32}$")]
Slug = Annotated[str, Field(pattern=r"^[a-z0-9_-]{2,28}$")]

DEFAULT_HABITS = [
    {"id": "walk", "label": "10-min walk"},
    {"id": "mobility", "label": "Mobility / stretch"},
    {"id": "hydrate", "label": "Hydration"},
    {"id": "sleep", "label": "7+ hrs sleep"},
    {"id": "protein", "label": "Protein goal"},
]


class HabitItem(Model):
    id: Slug
    label: str = Field(min_length=2, max_length=32)


class HabitDefs(Model):
    revision: Token
    items: list[HabitItem] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def unique_ids(self):
        if len({x.id for x in self.items}) != len(self.items):
            raise ValueError("Habit identifiers must be unique.")
        return self


class EditDefs(Model):
    profile: Token
    base: Token | None = None
    revision: Token
    items: list[HabitItem] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def unique_ids(self):
        if len({x.id for x in self.items}) != len(self.items):
            raise ValueError("Habit identifiers must be unique.")
        return self


class CheckIn(Model):
    day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    revision: Token
    readiness: Literal["", "fresh", "steady", "tired", "sore"] = ""
    rest_day: StrictBool = False
    life_status: Literal["", "resting", "travelling", "recovering", "festival"] = ""
    habits: list[Slug] = Field(default_factory=list, max_length=12)
    note: str = Field(default="", max_length=160)

    @model_validator(mode="after")
    def validate_day(self):
        d = date.fromisoformat(self.day)
        if d.year < 1970 or d > datetime.now(timezone.utc).date() + timedelta(days=1):
            raise ValueError("Choose a valid check-in date.")
        if len(set(self.habits)) != len(self.habits):
            raise ValueError("Each habit can be marked once per day.")
        return self


class EditCheckIn(CheckIn):
    profile: Token
    base: Token | None = None


def read_checkins(c, owner):
    return [
        json.loads(row[0])
        for row in c.execute(
            "SELECT data FROM daily_checkins WHERE owner=? ORDER BY day DESC", (owner,)
        )
    ]


def read_defs(c, owner):
    row = c.execute("SELECT data FROM habit_defs WHERE owner=?", (owner,)).fetchone()
    return json.loads(row[0]) if row else None


def write_checkin(c, owner, item):
    payload = item.model_dump_json(
        include={"day", "revision", "readiness", "rest_day", "life_status", "habits", "note"}
    )
    c.execute(
        "INSERT OR REPLACE INTO daily_checkins(owner,day,data) VALUES(?,?,?)",
        (owner, item.day, payload),
    )


def write_defs(c, owner, items, revision=None):
    saved = HabitDefs(revision=revision or uuid4().hex, items=items)
    c.execute(
        "INSERT OR REPLACE INTO habit_defs(owner,data) VALUES(?,?)",
        (owner, saved.model_dump_json()),
    )
    return saved


def restore(c, owner, checkins, defs):
    if len({x.day for x in checkins}) != len(checkins):
        raise HTTPException(422, "Each check-in date must appear once.")
    for item in checkins:
        write_checkin(c, owner, item.model_copy(update={"revision": uuid4().hex}))
    if defs:
        write_defs(c, owner, defs.items)


def mount(app, db):
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS daily_checkins(
            owner TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, day)
        );
        CREATE TABLE IF NOT EXISTS habit_defs(
            owner TEXT PRIMARY KEY, data TEXT NOT NULL
        );
        """)

    @app.put("/api/training/checkin")
    def save_checkin(p: EditCheckIn, request: Request):
        from offline import profile

        owner = request.state.me
        reply = {"day": p.day, "revision": p.revision}
        empty = not (p.readiness or p.rest_day or p.life_status or p.habits or p.note.strip())
        with db() as c:
            if profile(c, owner) != p.profile:
                raise HTTPException(409, "Profile changed. Reload before saving.")
            found = c.execute(
                "SELECT data FROM daily_checkins WHERE owner=? AND day=?", (owner, p.day)
            ).fetchone()
            prior = json.loads(found[0]) if found else None
            if prior == p.model_dump(
                include={"day", "revision", "readiness", "rest_day", "life_status", "habits", "note"}
            ) or (not prior and empty and p.base):
                return reply
            if p.revision == p.base or (prior and prior["revision"]) != p.base:
                raise HTTPException(
                    409, "Today's check-in changed in another tab. Reload to review."
                )
            if empty:
                if not p.base:
                    raise HTTPException(422, "Select a readiness status or habit first.")
                c.execute(
                    "DELETE FROM daily_checkins WHERE owner=? AND day=?", (owner, p.day)
                )
            else:
                if (
                    not prior
                    and c.execute(
                        "SELECT count(*) FROM daily_checkins WHERE owner=?", (owner,)
                    ).fetchone()[0]
                    >= LIMIT
                ):
                    raise HTTPException(422, "Keep up to 3,650 check-in dates per profile.")
                write_checkin(c, owner, p)
        return reply

    @app.put("/api/training/habits")
    def save_defs(p: EditDefs, request: Request):
        from offline import profile

        owner = request.state.me
        with db() as c:
            if profile(c, owner) != p.profile:
                raise HTTPException(409, "Profile changed. Reload before saving.")
            prior = read_defs(c, owner)
            if prior and prior["revision"] == p.revision and prior["items"] == [
                i.model_dump() for i in p.items
            ]:
                return prior
            if (prior and prior["revision"]) != p.base or p.revision == p.base:
                raise HTTPException(409, "Habits changed in another tab. Reload first.")
            return write_defs(c, owner, p.items, revision=p.revision).model_dump()
