"""Private lift targets. Evidence is always derived from the current training log."""

import json
from datetime import date
from uuid import uuid4

from fastapi import HTTPException, Request
from pydantic import Field, model_validator
import personal
from training import Model, MOVES


class Goal(Model):
    move: str
    sets: int = Field(strict=True, ge=1, le=15)
    reps: int = Field(strict=True, ge=1, le=500)
    kg: float = Field(strict=True, ge=0, le=1500, multiple_of=0.01)
    since: date
    until: date | None = None

    @model_validator(mode="after")
    def valid_goal(self):
        if not personal.personal_id(self.move) and (self.move not in MOVES or (
            self.kg == 0
            and MOVES[self.move][2]
            not in {"Bodyweight", "Chair", "Pull-up bar", "Parallel bars"}
        )):
            raise ValueError("Choose a known lift and a valid load")
        if not 1970 <= self.since.year <= 2099 or (
            self.until and (self.until < self.since or self.until.year > 2099)
        ):
            raise ValueError("Invalid goal dates")
        return self


class Record(Goal):
    revision: str = Field(pattern=r"^[0-9a-f]{32}$")


class Change(Model):
    move: str
    revision: str | None = Field(default=None, pattern=r"^[0-9a-f]{32}$")
    goal: Goal | None


def read(c, owner):
    return [
        json.loads(row[0])
        for row in c.execute(
            "SELECT data FROM lift_goals WHERE owner=? ORDER BY rowid DESC", (owner,)
        )
    ]


def put(c, owner, goal):
    saved = Record(**goal.model_dump(exclude={"revision"}), revision=uuid4().hex)
    c.execute(
        "INSERT OR REPLACE INTO lift_goals VALUES(?,?,?)",
        (owner, goal.move, saved.model_dump_json()),
    )


def validate_move(catalog, move, goal):
    if move not in catalog or (goal and not goal.kg and catalog[move][2] not in {"Bodyweight", "Chair", "Pull-up bar", "Parallel bars"}):
        raise HTTPException(422, "Choose a known lift and a valid load.")


def restore(c, owner, goals):
    if len(set(g.move for g in goals)) != len(goals):
        raise HTTPException(422, "Duplicate exercise goals.")
    catalog = personal.owned(c, owner)
    for goal in reversed(goals):
        validate_move(catalog, goal.move, goal)
        put(c, owner, goal)


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS lift_goals(owner TEXT, move TEXT, data TEXT, PRIMARY KEY(owner,move))"
        )

    @app.put("/api/training/goals")
    def change(p: Change, request: Request):
        owner = request.state.me
        if (
            p.goal
            and p.goal.move != p.move
            or (not p.goal and not p.revision)
        ):
            raise HTTPException(422, "Check the selected exercise.")
        with db() as c:
            validate_move(personal.owned(c, owner), p.move, p.goal)
            saved = next((g for g in read(c, owner) if g["move"] == p.move), None)
            if (saved and saved["revision"]) != p.revision:
                raise HTTPException(
                    409, "This goal has changed. Reload to see the latest goal."
                )
            if p.goal:
                put(c, owner, p.goal)
            else:
                c.execute(
                    "DELETE FROM lift_goals WHERE owner=? AND move=?", (owner, p.move)
                )
            return read(c, owner)
