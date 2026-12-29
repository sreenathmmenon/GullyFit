"""Timed work is stored separately so a second or metre never becomes a strength rep."""

from datetime import date, datetime, timedelta, timezone
from typing import Literal
from uuid import uuid4

from fastapi import HTTPException, Request
from pydantic import Field, model_serializer, model_validator

from measures import Token
from training import Model

LIMIT = 3000
DISTANCE = {"walk", "run", "cycle", "swim", "row", "carry", "interval"}
LOAD = {"plank", "wall", "hang", "hold", "carry", "interval"}


class Round(Model):
    seconds: int = Field(strict=True, ge=1, le=86400)
    meters: int | None = Field(strict=True, ge=1, le=1000000)
    kg: float | None = Field(strict=True, gt=0, le=1500, multiple_of=0.01)


class Intervals(Model):
    work: int = Field(strict=True, ge=1, le=86400)
    rest: int = Field(strict=True, ge=0, le=86400)
    prepare: int = Field(strict=True, ge=0, le=86400)
    rounds: int = Field(strict=True, ge=1, le=50)
    recovery_ms: int = Field(strict=True, ge=0, le=86400000)

    @model_validator(mode="after")
    def timing(self):
        rests = self.rest * (self.rounds - 1)
        if self.prepare + self.work * self.rounds + rests > 86400:
            raise ValueError("Keep intervals within one day.")
        if self.recovery_ms > rests * 1000:
            raise ValueError("Timed rests exceed the plan.")
        return self


class Activity(Model):
    kind: Literal[
        "walk",
        "run",
        "cycle",
        "swim",
        "row",
        "carry",
        "plank",
        "wall",
        "hang",
        "hold",
        "interval",
    ]
    name: str = Field(min_length=1, max_length=60)
    day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    rounds: list[Round] = Field(min_length=1, max_length=50)
    note: str = Field(max_length=240)
    intervals: Intervals | None = None
    import_key: str | None = Field(default=None, pattern="^[0-9a-f]{64}$")

    @model_serializer(mode="wrap")
    def compact(self, handler):
        # Preserve pre-interval records and retry payloads byte for byte.
        data = handler(self)
        if self.import_key is None:
            data.pop("import_key", None)
        if self.intervals is None:
            data.pop("intervals", None)
        return data

    @model_validator(mode="after")
    def units(self):
        d = date.fromisoformat(self.day)
        if d.year < 1970 or d > datetime.now(timezone.utc).date() + timedelta(days=1):
            raise ValueError("Check the activity date.")
        if sum(r.seconds for r in self.rounds) > 86400:
            raise ValueError("Keep active time within a day.")
        if any(
            (r.kg is not None and self.kind not in LOAD)
            or (r.meters is not None and self.kind not in DISTANCE)
            for r in self.rounds
        ):
            raise ValueError("Choose the correct units for this activity.")
        return self


class Record(Model):
    id: Token
    revision: Token
    activity: Activity


class Change(Model):
    id: Token
    revision: Token
    activity: Activity | None
    base: Token | None
    profile: Token


def read(c, owner):
    return [
        Record.model_validate_json(row[0]).model_dump()
        for row in c.execute(
            "SELECT data FROM timed WHERE owner=? AND data IS NOT NULL ORDER BY rowid DESC",
            (owner,),
        )
    ]


def write(c, owner, item):
    data = (
        Record(
            id=item.id, revision=item.revision, activity=item.activity
        ).model_dump_json()
        if item.activity
        else None
    )
    c.execute(
        "INSERT OR REPLACE INTO timed(owner,id,revision,data) VALUES(?,?,?,?)",
        (owner, item.id, item.revision, data),
    )


def restore(c, owner, items):
    if len({item.id for item in items}) != len(items):
        raise HTTPException(422, "Each timed session needs a unique identifier.")
    for item in reversed(items):
        write(
            c,
            owner,
            item.model_copy(update={"revision": uuid4().hex, "id": uuid4().hex}),
        )


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS timed(owner TEXT NOT NULL,id TEXT NOT NULL,revision TEXT NOT NULL,data TEXT, PRIMARY KEY(owner,id))"
        )

    @app.put("/api/training/timed")
    def save(item: Change, request: Request):
        from offline import profile

        owner = request.state.me
        with db() as c:
            if profile(c, owner) != item.profile:
                raise HTTPException(409, "Profile changed. Reload before saving.")
            prior = c.execute(
                "SELECT revision,data FROM timed WHERE owner=? AND id=?",
                (owner, item.id),
            ).fetchone()
            receipt = {"id": item.id, "revision": item.revision}
            if prior and prior[0] == item.revision:
                saved = (
                    Record.model_validate_json(prior[1]).activity if prior[1] else None
                )
                if saved == item.activity:
                    return receipt
                raise HTTPException(409, "This revision was already used.")
            # A deletion retains only an opaque revision, so a delayed retry cannot revive a removed activity.
            if (prior and (prior[0] != item.base or prior[1] is None)) or (
                not prior and (item.base is not None or item.activity is None)
            ):
                raise HTTPException(
                    409, "This timed session changed. Reload before editing."
                )
            if prior and item.activity is not None:
                previous = Record.model_validate_json(prior[1]).activity
                if previous.intervals != item.activity.intervals:
                    raise HTTPException(
                        409, "Interval history changed. Refresh the app before editing."
                    )
            if (
                not prior
                and c.execute(
                    "SELECT count(*) FROM timed WHERE owner=? AND data IS NOT NULL",
                    (owner,),
                ).fetchone()[0]
                >= LIMIT
            ):
                raise HTTPException(422, "You can keep 3,000 timed sessions.")
            write(c, owner, item)
            return receipt
