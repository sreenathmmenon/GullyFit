"""Reviewed corrections to completed workouts. Each workout has one local undo slot."""

import hashlib
from typing import Literal
from fastapi import HTTPException, Request
from pydantic import Field, model_serializer
import personal
from training import MOVES, Model, Workout, Set, Warmup, validate_workout


class Entry(Model):
    original: int | None = Field(ge=0, le=14, strict=True)
    reps: int = Field(ge=1, le=500, strict=True)
    kg: float = Field(ge=0, le=1500, strict=True)
    rir: int | None = Field(ge=0, le=5, strict=True)
    kind: Literal["normal", "drop", "failure"] | None = None

    @model_serializer(mode="wrap")
    def compact(self, handler):
        data = handler(self)
        if self.kind is None:
            data.pop("kind", None)
        return data


class Block(Model):
    index: int = Field(ge=0, le=19, strict=True)
    sets: list[Entry] = Field(max_length=15)
    warmups: list[Warmup] | None = Field(max_length=15, default=None)
    memo: str | None = Field(max_length=240, default=None)


class Edit(Model):
    blocks: list[Block] = Field(max_length=20)
    note: str = Field(max_length=600)
    effort: Literal["", "Light", "Steady", "Hard"]


class Correction(Model):
    id: str = Field(pattern=r"^[a-zA-Z0-9_-]{12,64}$")
    version: int = Field(ge=1, le=2**53 - 2, strict=True)
    # A null edit requests the previous version, never an arbitrary replacement.
    edit: Edit | None


def invalid(reason):
    raise HTTPException(422, reason)


def rewrite(current, edit, catalog=MOVES):
    result = current.model_copy(deep=True)
    result.note, result.effort = edit.note, edit.effort
    seen = set()
    for block in edit.blocks:
        if block.index >= len(current.exercises) or block.index in seen:
            invalid("Choose each exercise once.")
        seen.add(block.index)
        row = result.exercises[block.index]
        if block.memo is not None:
            row.memo = block.memo
        if block.warmups is not None:
            row.warmups = block.warmups
        imported = any(s.source == "import" for s in row.logs)
        history = imported or current.plan == "recorded"
        if not history and len(block.sets) > row.sets:
            invalid("A correction cannot add sets beyond your original plan.")
        logs = []
        last = -1
        for entry in block.sets:
            old = None
            if entry.original is not None:
                if not last < entry.original < len(row.logs):
                    invalid("Each original set must appear once and in order.")
                last = entry.original
                old = row.logs[last]
            if (not old or entry.kg != old.kg) and round(entry.kg, 2) != entry.kg:
                invalid("Use at most two decimal places for kg.")
            kind = entry.kind or (old.kind if old else "normal")
            if old and (entry.kg, entry.reps, entry.rir) == (old.kg, old.reps, old.rir):
                logs.append(old.model_copy(update={"kind": kind}))
            else:
                logs.append(
                    Set(
                        kg=entry.kg,
                        reps=entry.reps,
                        rir=entry.rir,
                        kind=kind,
                        source="import" if imported else "manual",
                    )
                )
        if len(logs) == len(row.logs) and all(
            (a.kg, a.reps, a.rir) == (b.kg, b.reps, b.rir)
            for a, b in zip(logs, row.logs)
        ):
            for saved, proposed in zip(row.logs, logs):
                saved.kind = proposed.kind
            continue
        row.logs = logs
        if history:
            if not logs:
                invalid("Keep at least one set for each historical exercise.")
            row.sets = len(logs)
            row.target = logs[0].reps
    validate_workout(result, catalog)
    if result == current:
        invalid("Change a set, the session effort or the note first.")
    return result


def lookup(c, owner, wid):
    row = c.execute(
        """SELECT t.*,r.previous,r.receipt FROM training t
        LEFT JOIN workout_revision r ON r.workout=t.id
        WHERE t.owner=? AND t.id=? AND t.finished=1""",
        (owner, wid),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Completed workout unavailable.")
    return row


def snapshot(row, field):
    if not row[field]:
        return None
    w = Workout.model_validate_json(row[field])
    return dict(
        w.model_dump(),
        version=row["version"] - (field == "previous"),
        created=row["created"],
        updated=row["updated"],
    )


def mount(app, db):
    with db() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS workout_revision(
            workout TEXT PRIMARY KEY REFERENCES training(id) ON DELETE CASCADE,
            previous TEXT,receipt TEXT NOT NULL)""")

    @app.get("/api/training/revision/{wid}")
    def inspect(wid: str, request: Request):
        with db() as c:
            row = lookup(c, request.state.me, wid)
            return dict(
                current=snapshot(row, "payload"), previous=snapshot(row, "previous")
            )

    @app.post("/api/training/correction")
    def commit(data: Correction, request: Request):
        # Preserve exact replay of edits queued before exercise notes were editable.
        legacy = data.edit is not None and all(b.memo is None for b in data.edit.blocks)
        omit = {"edit": {"blocks": {"__all__": {"memo"}}}} if legacy else None
        receipt = hashlib.sha256(data.model_dump_json(exclude=omit).encode()).hexdigest()
        with db() as c:
            row = lookup(c, request.state.me, data.id)
            if row["version"] != data.version:
                if row["version"] == data.version + 1 and row["receipt"] == receipt:
                    return snapshot(row, "payload")
                raise HTTPException(
                    409,
                    "Another tab changed this workout. Reload and review its latest sets.",
                )
            if data.edit is None:
                if row["previous"] is None:
                    raise HTTPException(409, "There is no previous edit to undo.")
                result = Workout.model_validate_json(row["previous"])
                validate_workout(result, personal.owned(c, request.state.me))
                previous = None
            else:
                result = rewrite(Workout.model_validate_json(row["payload"]), data.edit, personal.owned(c, request.state.me))
                previous = row["payload"]
            result.version = data.version + 1
            c.execute(
                """INSERT INTO workout_revision(workout,previous,receipt) VALUES(?,?,?)
                ON CONFLICT(workout) DO UPDATE SET previous=excluded.previous,receipt=excluded.receipt""",
                (data.id, previous, receipt),
            )
            c.execute(
                "UPDATE training SET version=?,payload=? WHERE id=? AND owner=?",
                (result.version, result.model_dump_json(), data.id, request.state.me),
            )
            return snapshot(lookup(c, request.state.me, data.id), "payload")
