"""User-chosen working-set targets, with local Monday boundaries and versioned changes."""

import json
from datetime import date
from typing import Annotated
from uuid import uuid4
from fastapi import HTTPException, Request
from pydantic import Field, model_validator
from training import Model, MOVES

GROUPS = {m[1] for m in MOVES.values()}
Revision = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]
Count = Annotated[int, Field(ge=1, le=300, strict=True)]


class Week(Model):
    since: date
    sets: dict[str, Count]

    @model_validator(mode="after")
    def validate_week(self):
        if (
            self.since.weekday() != 0
            or not 1970 <= self.since.year <= 2099
            or self.sets.keys() - GROUPS
        ):
            raise ValueError("Choose a Monday and known muscle groups.")
        return self


class Edit(Week):
    profile: Revision
    revision: Revision | None = None


class Schedule(Model):
    revision: Revision
    weeks: list[Week] = Field(min_length=1, max_length=6800)

    @model_validator(mode="after")
    def check_order(self):
        if any(a.since >= b.since for a, b in zip(self.weeks, self.weeks[1:])):
            raise ValueError("Target changes must have unique, increasing dates.")
        return self


def read(c, owner):
    row = c.execute(
        "SELECT data FROM weekly_targets WHERE owner=?", (owner,)
    ).fetchone()
    return json.loads(row[0]) if row else None


def save(c, owner, weeks):
    record = Schedule(revision=uuid4().hex, weeks=weeks)
    c.execute(
        "INSERT OR REPLACE INTO weekly_targets(owner,data) VALUES(?,?)",
        (owner, record.model_dump_json()),
    )
    return record


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS weekly_targets(owner TEXT PRIMARY KEY, data TEXT NOT NULL)"
        )

    @app.put("/api/training/weekly")
    def edit(p: Edit, request: Request):
        from offline import profile

        owner = request.state.me
        with db() as c:
            if profile(c, owner) != p.profile:
                raise HTTPException(409, "Your training profile changed. Reload first.")
            current = read(c, owner)
            if (current and current["revision"]) != p.revision:
                raise HTTPException(
                    409, "Weekly targets changed. Reload before editing."
                )
            weeks = Schedule.model_validate(current).weeks if current else []
            if weeks and p.since < weeks[-1].since:
                raise HTTPException(
                    409, "An earlier week cannot replace newer targets."
                )
            item = Week(since=p.since, sets=p.sets)
            if weeks and weeks[-1].since == p.since:
                weeks.pop()
            if not weeks or weeks[-1].sets != item.sets:
                weeks.append(item)
            return save(c, owner, weeks)
