"""Save training constraints separately from prescribed routines and performed sets."""

from uuid import uuid4
import json
import unicodedata
from typing import Annotated, Literal

from fastapi import HTTPException, Request
from pydantic import Field, StrictBool, model_validator
import personal
from training import Model, MOVES

Token = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]
FOCUS = set("Full Upper Lower Push Pull Core Arms Back Chest Shoulders".split())
EQUIPMENT = set(
    "db bar flat incline rack chair wall support chin bars cable pulldown seatedRow ez pad leg hack ham chest machine adduct abduct calfm".split()
)
SKIPS = set(
    "bench rack bar db cable machines floor squats lunges pushups deadlifts".split()
)


class Setup(Model):
    id: Token
    name: str = Field(min_length=1, max_length=40)
    minutes: int = Field(ge=5, le=90, strict=True)
    rest: int = Field(ge=0, le=300, strict=True)
    focus: str
    experience: Literal["New", "Regular", "Returning"] | None = None
    training_goal: Literal["Strength", "Muscle", "Consistency"] | None = None
    kit: Literal["Gym", "Dumbbells", "Bodyweight", "Chair", "Custom"]
    equipment: list[str] = Field(max_length=len(EQUIPMENT))
    easy: StrictBool
    include: list[str] = Field(max_length=6)
    avoid: list[str] = Field(max_length=len(MOVES)+personal.LIMIT)
    skip: list[str] = Field(max_length=len(SKIPS))
    turn: int = Field(ge=0, le=100000, strict=True)

    @model_validator(mode="after")
    def consistent(self):
        if any(
            unicodedata.category(c) in {"Cc", "Cs"}
            or unicodedata.bidirectional(c)
            in {"RLO", "LRO", "RLE", "LRE", "PDF", "LRI", "RLI", "FSI", "PDI"}
            for c in self.name
        ):
            raise ValueError("Use a single line for the name.")
        if (self.experience is None) != (self.training_goal is None):
            raise ValueError("Choose both experience and training goal.")
        if self.focus not in FOCUS or (self.kit != "Custom" and self.equipment):
            raise ValueError("Check equipment and focus.")
        for rows, allowed in [
            (self.include, MOVES),
            (self.avoid, MOVES),
            (self.equipment, EQUIPMENT),
            (self.skip, SKIPS),
        ]:
            if len(set(rows)) != len(rows) or any(k not in allowed and not (allowed is MOVES and personal.personal_id(k)) for k in rows):
                raise ValueError("Unknown or repeated choice.")
        if set(self.include).intersection(self.avoid):
            raise ValueError("An exercise cannot be pinned and excluded.")
        return self


class Collection(Model):
    items: list[Setup] = Field(max_length=12)

    @model_validator(mode="after")
    def unique(self):
        names = {unicodedata.normalize("NFKC", r.name).casefold() for r in self.items}
        if len(names) != len(self.items) or len({r.id for r in self.items}) != len(
            self.items
        ):
            raise ValueError("Give each setup its own name and id.")
        return self


class Edit(Collection):
    profile: Token
    revision: Token | None


class Saved(Collection):
    revision: Token


def read(c, owner):
    record = c.execute(
        "SELECT data FROM training_setups WHERE owner=?", (owner,)
    ).fetchone()
    return json.loads(record[0]) if record else None


def save(c, owner, items):
    catalog = personal.owned(c, owner)
    if any(move not in catalog for item in items for move in item.include + item.avoid):
        raise HTTPException(422, "Setup contains an unknown exercise.")
    stored = Saved(revision=uuid4().hex, items=items)
    c.execute(
        "INSERT OR REPLACE INTO training_setups(owner,data) VALUES(?,?)",
        (owner, stored.model_dump_json(exclude_none=True)),
    )
    return stored


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS training_setups(owner TEXT PRIMARY KEY, data TEXT NOT NULL)"
        )

    @app.put("/api/training/setups")
    def change(data: Edit, request: Request):
        from offline import profile

        owner = request.state.me
        with db() as c:
            if profile(c, owner) != data.profile:
                raise HTTPException(409, "Your training profile changed. Reload first.")
            current = read(c, owner)
            if (current and current["revision"]) != data.revision:
                raise HTTPException(
                    409, "Saved setups changed in another tab. Reload before editing."
                )
            return save(c, owner, data.items).model_dump(exclude_none=True)
