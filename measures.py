"""Optional body measurements. Stored separately from coaching inputs and training loads."""

import json
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import HTTPException, Request
from pydantic import Field, model_validator

from training import Model

LIMIT = 3650
TAPE = {
    "waist",
    "hips",
    "chest",
    "shoulders",
    "neck",
    "leftArm",
    "rightArm",
    "leftThigh",
    "rightThigh",
    "leftCalf",
    "rightCalf",
    "leftForearm",
    "rightForearm",
}
Token = Annotated[str, Field(pattern="^[0-9a-f]{32}$")]


class Reading(Model):
    amount: float = Field(strict=True, ge=0.01, le=999.99, multiple_of=0.01)
    unit: Literal["kg", "lb", "cm", "in"]


class Day(Model):
    day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    revision: Token
    values: dict[str, Reading] = Field(max_length=len(TAPE) + 1)

    @model_validator(mode="after")
    def check(self):
        d = date.fromisoformat(self.day)
        if d.year < 1970 or d > datetime.now(timezone.utc).date() + timedelta(days=1):
            raise ValueError("Choose a valid log date.")
        for key, reading in self.values.items():
            if key not in TAPE and key != "weight":
                raise ValueError("Unknown measurement.")
            if (key == "weight") != (reading.unit in {"kg", "lb"}):
                raise ValueError("Incorrect unit.")
        return self


class Edit(Day):
    profile: Token
    base: Token | None


def read(c, owner):
    return [
        json.loads(row[0])
        for row in c.execute(
            "SELECT data FROM measurements WHERE owner=? ORDER BY day DESC", (owner,)
        )
    ]


def write(c, owner, item):
    c.execute(
        "INSERT OR REPLACE INTO measurements(owner,day,data) VALUES(?,?,?)",
        (owner, item.day, item.model_dump_json(include={"day", "revision", "values"})),
    )


def restore(c, owner, items):
    if len({m.day for m in items}) != len(items) or any(not m.values for m in items):
        raise HTTPException(422, "Each measurement date needs one nonempty record.")
    for item in items:
        write(c, owner, item.model_copy(update={"revision": uuid4().hex}))


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS measurements(owner TEXT NOT NULL,day TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(owner,day))"
        )

    @app.put("/api/training/measurements")
    def change(p: Edit, request: Request):
        from offline import profile

        owner = request.state.me
        reply = {"day": p.day, "revision": p.revision}
        with db() as c:
            if profile(c, owner) != p.profile:
                raise HTTPException(409, "Profile changed. Reload before saving.")
            found = c.execute(
                "SELECT data FROM measurements WHERE owner=? AND day=?", (owner, p.day)
            ).fetchone()
            prior = json.loads(found[0]) if found else None
            # A lost acknowledgement can be replayed, including after deletion.
            if prior == p.model_dump(include={"day", "revision", "values"}) or (
                not prior and not p.values and p.base
            ):
                return reply
            if p.revision == p.base or (prior and prior["revision"]) != p.base:
                raise HTTPException(
                    409,
                    "Measurements for this date changed. Reload to review the saved values.",
                )
            if not p.values:
                if not p.base:
                    raise HTTPException(422, "Enter at least one measurement.")
                c.execute(
                    "DELETE FROM measurements WHERE owner=? AND day=?", (owner, p.day)
                )
            else:
                if (
                    not prior
                    and c.execute(
                        "SELECT count(*) FROM measurements WHERE owner=?", (owner,)
                    ).fetchone()[0]
                    >= LIMIT
                ):
                    raise HTTPException(422, "Keep up to 3,650 dates in this profile.")
                write(c, owner, p)
        return reply
