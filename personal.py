"""Personal lifts belong to one training profile. Never extend the shared catalog."""

import json
import re
import unicodedata
from typing import Annotated
from uuid import uuid4

from fastapi import HTTPException, Request
from pydantic import Field, StrictBool, model_validator
from training import MOVES, Model

LIMIT = 120
GROUPS = {row[1] for row in MOVES.values()}
TOOLS = {
    "none": "Bodyweight",
    "db": "Dumbbells",
    "bar": "Barbell",
    "chair": "Chair",
    "chin": "Pull-up bar",
    "bars": "Parallel bars",
    "cable": "Cable",
    "ez": "Barbell",
    **dict.fromkeys(
        "pulldown seatedRow leg hack ham chest machine adduct abduct calfm".split(),
        "Machine",
    ),
    "other": "Other load",
}
EXTRAS = {"wall", "support", "rack", "flat", "incline", "chair", "pad"}
Token = Annotated[str, Field(pattern="^[0-9a-f]{32}$")]


def personal_id(value):
    return bool(re.fullmatch("mine[0-9a-f]{32}", value))


def clean_key(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


class Fields(Model):
    name: str = Field(min_length=2, max_length=48)
    group: str
    tool: str
    extras: list[str] = Field(default_factory=list, max_length=len(EXTRAS))
    each: StrictBool = False
    cue: str = Field(default="", max_length=220)
    archived: StrictBool = False

    @model_validator(mode="after")
    def check(self):
        self.name = unicodedata.normalize("NFC", " ".join(self.name.split()))
        if (
            not 2 <= len(self.name) <= 48
            or self.name.startswith(("+", "-"))
            or not any(c.isalpha() for c in self.name)
            or any(
                c not in " -._()/+’" and unicodedata.category(c)[0] not in "LMN"
                for c in self.name
            )
        ):
            raise ValueError("Use a descriptive exercise name.")
        if self.group not in GROUPS or self.tool not in TOOLS:
            raise ValueError("Choose a muscle group and equipment.")
        if (
            len(set(self.extras)) != len(self.extras)
            or set(self.extras) - EXTRAS
            or self.tool in self.extras
        ):
            raise ValueError("Choose each piece of equipment once.")
        if any(
            unicodedata.category(c) in {"Cc", "Cs"} and c not in "\n\r\t"
            for c in self.cue
        ):
            raise ValueError("Invalid cue.")
        return self


class Movement(Fields):
    id: str = Field(pattern="^mine[0-9a-f]{32}$")
    revision: Token


class Edit(Fields):
    profile: Token
    id: str | None = Field(default=None, pattern="^mine[0-9a-f]{32}$")
    revision: Token | None = None


def read(c, owner):
    return [
        json.loads(row[0])
        for row in c.execute(
            "SELECT data FROM personal_lifts WHERE owner=? ORDER BY rowid DESC",
            (owner,),
        )
    ]


def catalog(rows):
    if not rows:
        return MOVES
    return {
        **MOVES,
        **{r["id"]: [r["name"], r["group"], TOOLS[r["tool"]], r["cue"]] for r in rows},
    }


def owned(c, owner):
    return catalog(read(c, owner))


def speech_catalog(c, owner, move):
    if move in MOVES:
        return MOVES
    item = owned(c, owner).get(move)
    if not item:
        raise HTTPException(422, "Select an exercise from this profile.")
    return {move: ["Selected personal exercise", "", item[2], ""]}


def unique(rows):
    from transfer import aliases, key

    names = {clean_key(row[0]) for row in MOVES.values()}
    ids = set()
    for row in rows:
        name = clean_key(row["name"])
        if name in names or key(name) in aliases or row["id"] in ids:
            raise HTTPException(
                409,
                "This exercise already exists. Use a distinct name for a variation.",
            )
        names.add(name)
        ids.add(row["id"])


def write(c, owner, row):
    c.execute(
        "INSERT OR REPLACE INTO personal_lifts(owner,move,data) VALUES(?,?,?)",
        (owner, row.id, row.model_dump_json()),
    )


def restore(c, owner, rows):
    unique([row.model_dump() for row in rows])
    for row in reversed(rows):
        write(c, owner, row.model_copy(update={"revision": uuid4().hex}))


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS personal_lifts(owner TEXT,move TEXT,data TEXT NOT NULL,PRIMARY KEY(owner,move))"
        )

    @app.put("/api/training/movements")
    def change(p: Edit, request: Request):
        from offline import profile

        owner = request.state.me
        with db() as c:
            if profile(c, owner) != p.profile:
                raise HTTPException(409, "Your profile changed. Reload first.")
            rows = read(c, owner)
            old = next((row for row in rows if row["id"] == p.id), None)
            if (old and old["revision"]) != p.revision or bool(old) != bool(p.id):
                raise HTTPException(
                    409, "This exercise changed. Reload before editing."
                )
            if old:
                if (
                    old["group"] != p.group
                    or old["tool"] != p.tool
                    or old["each"] != p.each
                    or set(old["extras"]) != set(p.extras)
                ):
                    raise HTTPException(
                        409,
                        "Create a separate variation to change how this lift is tracked.",
                    )
            elif len(rows) >= LIMIT or p.archived:
                raise HTTPException(
                    422, "Keep up to 120 personal exercises per profile."
                )
            edited = Movement(
                **p.model_dump(exclude={"profile", "revision", "id"}),
                id=p.id or "mine" + uuid4().hex,
                revision=uuid4().hex,
            )
            unique([edited.model_dump(), *(r for r in rows if r["id"] != p.id)])
            write(c, owner, edited)
            return read(c, owner)
