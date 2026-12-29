"""Owner-scoped training schedules and resumable local backups."""

from datetime import date
from typing import Literal
import json, uuid
from pydantic import Field, model_validator
from fastapi import Request, HTTPException
import measures
import timed
import habits
import biometrics as bio_mod
import nutrition
import resolutions
import personal
from personal import Movement, LIMIT
import milestones
import weekly as weekly_targets
import setups as saved_setups
from training import Model, MOVES, Workout, Exercise, validate_workout


Place = Literal["Gym", "Home", "Travel"]
Minutes = Literal[15, 25, 35, 45, 60]
Item = Literal[
    "db", "bar", "flat", "incline", "rack", "chair", "wall", "support",
    "chin", "bars", "cable", "pulldown", "seatedRow", "ez", "pad", "leg",
    "hack", "ham", "chest", "machine", "adduct", "abduct", "calfm",
]


class TrainingDay(Model):
    day: int = Field(ge=0, le=6, strict=True)
    place: Place
    minutes: Minutes


class Routine(Model):
    """A copy of the prescription only. It survives renaming or removing the source."""

    title: str = Field(min_length=1, max_length=60)
    rest: int = Field(ge=0, le=300, strict=True)
    exercises: list[Exercise] = Field(min_length=1, max_length=20)

    def check(self, excluded, catalog=MOVES):
        if any(e.id in excluded for e in self.exercises):
            raise HTTPException(422, "A chosen routine contains an excluded exercise.")
        validate_workout(
            Workout(
                id="program-routine",
                version=0,
                title=self.title,
                plan="custom",
                rest=self.rest,
                exercises=self.exercises,
                seconds=0,
                template=True,
            ),
            catalog,
        )


class Booking(Model):
    slot: int = Field(ge=0, le=59, strict=True)
    day: date


class Cycle(Model):
    weeks: int = Field(default=4, ge=2, le=12, strict=True)
    rotation: list[Routine | None] = Field(default_factory=list, max_length=5)
    id: str = Field(pattern=r"^[a-f0-9-]{36}$")
    version: int = Field(ge=0, strict=True)
    start: date
    days: list[int] = Field(min_length=2, max_length=5)
    level: Literal["New", "Regular"]
    goal: Literal["Consistency", "Strength", "Muscle"]
    minutes: Minutes
    equipment: Literal["Gym", "Dumbbells", "Bodyweight"]
    routine: list[TrainingDay] = Field(default_factory=list, max_length=5)
    kits: dict[Place, list[Item]] = Field(default_factory=dict, max_length=3)
    excluded: list[str] = Field(default_factory=list, max_length=80)
    days_off: list[date] = Field(default_factory=list, max_length=366)
    bookings: list[Booking] = Field(default_factory=list, max_length=60)
    move: date | None = None
    pointer: int = Field(default=0, ge=0, le=60, strict=True)

    def check(self, catalog=MOVES):
        unavailable = set(self.days_off)
        if len(unavailable) != len(self.days_off) or any(
            day < self.start or day.year > 2099 for day in unavailable
        ):
            raise HTTPException(422, "Check the dates marked away.")
        if self.move in unavailable or (self.move and self.bookings):
            raise HTTPException(422, "Choose an available date for the next workout.")
        previous_slot, previous_date = -1, None
        for item in self.bookings:
            if (
                not self.pointer <= item.slot < self.weeks * len(self.days)
                or item.slot <= previous_slot
                or item.day < self.start
                or item.day.year > 2099
                or item.day in unavailable
                or (previous_date and item.day <= previous_date)
            ):
                raise HTTPException(422, "Check the order and dates of moved sessions.")
            previous_slot, previous_date = item.slot, item.day
        if self.pointer > self.weeks * len(self.days):
            raise HTTPException(422, "Check your program length.")
        if self.rotation and len(self.rotation) != len(self.days):
            raise HTTPException(422, "Choose one routine per session or use automatic planning.")
        for snapshot in self.rotation:
            if snapshot is not None:
                snapshot.check(self.excluded, catalog)
        if (
            (self.routine and sorted(x.day for x in self.routine) != sorted(self.days))
            or set(self.kits) != {x.place for x in self.routine}
            or any(len(items) != len(set(items)) for items in self.kits.values())
        ):
            raise HTTPException(422, "Check training locations, days and equipment lists.")
        if (
            not 2000 <= self.start.year <= 2099
            or len(set(self.days)) != len(self.days)
            or any(d not in range(7) for d in self.days)
            or any(k not in catalog for k in self.excluded)
        ):
            raise HTTPException(422, "Check dates, training days and exclusions.")
        if self.move and (self.move < self.start or self.move.year > 2099):
            raise HTTPException(422, "Choose a date on or after the start.")
        return self


class Copy(Workout):
    updated: int = Field(ge=0, le=4102444800)
    created: int = Field(ge=0, le=4102444800)


class Backup(Model):
    @model_validator(mode="before")
    @classmethod
    def from_export(cls, raw):
        # Only discard known derived fields from earlier exports. Reject unknown data.
        if not isinstance(raw, dict):
            return raw
        data = dict(raw)
        data.pop("weekly_brief", None)
        counts = data.pop("export_counts", None)
        if counts is not None:
            if not isinstance(counts, dict):
                raise ValueError("Invalid backup inventory.")
            for name, expected in counts.items():
                value = data.get(name)
                actual = len(value) if isinstance(value, list) else int(value is not None)
                if name not in data or type(expected) is not int or actual != expected:
                    raise ValueError("Incomplete backup. Check your original export.")
        if isinstance(data.get("resolution"), dict):
            data["resolution"] = {k:v for k,v in data["resolution"].items() if k != "updated"}
        computed = {"saved_at", "kcal", "protein_g", "carbs_g", "fat_g"}
        if isinstance(data.get("nutrition_logs"), list):
            data["nutrition_logs"] = [
                {k:v for k,v in m.items() if k not in computed} if isinstance(m,dict) else m
                for m in data["nutrition_logs"]
            ]
        for name in ("nutrition_logs", "nutrition_presets"):
            rows = data.get(name)
            if isinstance(rows, list):
                ids = [r["id"] for r in rows if isinstance(r, dict) and isinstance(r.get("id"), str)]
                if len(ids) != len(set(ids)):
                    raise ValueError("Duplicate meal or preset ID. Check the original file.")
        return data

    scope: Literal["training", "device"] = "training"
    timed_sessions: list[timed.Record] = Field(default_factory=list, max_length=timed.LIMIT)
    measurements: list[measures.Day] = Field(default_factory=list, max_length=measures.LIMIT)
    checkins: list[habits.CheckIn] = Field(default_factory=list, max_length=habits.LIMIT)
    habit_defs: habits.HabitDefs | None = None
    biometrics: list[bio_mod.BiometricDay] = Field(default_factory=list, max_length=bio_mod.LIMIT)
    nutrition_profile: nutrition.NutritionProfile | None = None
    nutrition_logs: list[nutrition.MealEntry] = Field(default_factory=list, max_length=nutrition.LIMIT)
    nutrition_presets: list[nutrition.MealPreset] = Field(default_factory=list, max_length=nutrition.LIMIT)
    resolution: resolutions.Resolution | None = None
    personal: list[Movement] = Field(default_factory=list, max_length=LIMIT)
    weekly: weekly_targets.Schedule | None = None
    setups: saved_setups.Saved | None = None
    format: Literal["GullyFit-1"]
    goals: list[milestones.Record] = Field(default_factory=list, max_length=len(MOVES)+LIMIT)
    workouts: list[Copy] = Field(max_length=3000)
    program: Cycle | None = None


def read_program(c, owner):
    row = c.execute("SELECT data FROM programs WHERE owner=?", (owner,)).fetchone()
    return json.loads(row[0]) if row else None


def progress(c, owner, pid):
    # A session keeps its place in the queue even after the schedule changes.
    return {
        r["slot"]: r
        for r in c.execute(
            "SELECT id,finished,json_extract(payload,'$.slot') as slot FROM training WHERE owner=? AND json_extract(payload,'$.program')=?",
            (owner, pid),
        )
    }


def check_follow_up(c, owner, w, row):
    old = json.loads(row["payload"]) if row else {}
    link = w.follow_up
    if row:
        # Moving an unstarted plan into the routine library detaches it.
        detached = old.get("template") and w.template and not w.planned_for and not link
        if not detached and old.get("follow_up") != (link.model_dump() if link else None):
            raise HTTPException(409, "This workout belongs to a different session.")
        return
    if not link:
        return
    source = c.execute(
        "SELECT version, payload FROM training WHERE owner=? AND id=? AND finished=1",
        (owner, link.id),
    ).fetchone()
    if not source or source["version"] != link.version:
        raise HTTPException(409, "The original workout changed. Review its remaining sets again.")
    parent = Workout.model_validate_json(source["payload"])
    if parent.plan in ("recorded", "freestyle") or not any(len(x.logs) < x.sets for x in parent.exercises):
        raise HTTPException(409, "No planned sets remain in that workout.")
    if c.execute(
        "SELECT 1 FROM training WHERE owner=? AND json_extract(payload,'$.follow_up.id')=? LIMIT 1",
        (owner, link.id),
    ).fetchone():
        raise HTTPException(409, "A follow-up already exists. Reload to open it.")


def remap_links(workouts):
    # Validate the entire chain before creating any rows. Backups can be in any order.
    rows = {w.id: w for w in workouts}
    links = [w.follow_up.id for w in workouts if w.follow_up]
    if not links:
        return {}
    if len(rows) != len(workouts) or len(set(links)) != len(links):
        raise HTTPException(422, "Duplicate follow-up or workout identifier.")
    seen = set()
    for w in workouts:
        path = set()
        current = w
        while current.follow_up and current.id not in seen:
            if current.id in path:
                raise HTTPException(422, "Circular workout links.")
            path.add(current.id)
            current = rows.get(current.follow_up.id)
            if not current or not current.finished or current.template:
                raise HTTPException(422, "A follow-up is missing its completed workout.")
        seen.update(path)
    fresh = {key: str(uuid.uuid4()) for key in rows}
    for w in workouts:
        if w.follow_up:
            link = w.follow_up
            link.version = 1 if rows[link.id].version == link.version and link.version else 0
            link.id = fresh[link.id]
    return fresh


def check_slot(c, owner, w, row):
    check_follow_up(c, owner, w, row)
    if row:
        orig = json.loads(row["payload"])
        if (orig.get("program"), orig.get("slot")) != (w.program, w.slot):
            raise HTTPException(409, "This session belongs to a different plan.")
        return
    if not w.program:
        return
    p = read_program(c, owner)
    if not p or p["id"] != w.program or w.slot >= len(p["days"]) * p.get("weeks", 4):
        raise HTTPException(409, "Your plan changed. Reload to see the current one.")
    taken = progress(c, owner, w.program)
    if (
        w.slot in taken
        or w.slot != len(taken)
        or any(not r["finished"] for r in taken.values())
    ):
        raise HTTPException(
            409,
            "A session is already open or this workout is out of order. Reload to continue.",
        )


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS programs(owner TEXT PRIMARY KEY, data TEXT NOT NULL)"
        )

    @app.put("/api/program")
    def put(p: Cycle, request: Request):
        owner = request.state.me
        with db() as c:
            p.check(personal.owned(c, owner))
            old = read_program(c, owner)
            if p.version != (old["version"] if old else 0):
                raise HTTPException(409, "Your plan changed. Reload before editing.")
            if old:
                same = p.id == old["id"]
                taken = progress(c, owner, old["id"])
                if any(not x["finished"] for x in taken.values()):
                    raise HTTPException(
                        409, "Finish or discard your active plan workout first."
                    )
                if same and (
                    p.weeks * len(p.days) < len(taken)
                    or p.pointer != len(taken)
                    or len(p.days) != len(old["days"])
                    or str(p.start) != old["start"]
                ):
                    raise HTTPException(
                        409, "Open the latest plan before moving a session."
                    )
                if not same and progress(c, owner, p.id):
                    raise HTTPException(409, "This plan already has training history.")
            p.version += 1
            c.execute(
                "INSERT OR REPLACE INTO programs VALUES(?,?)",
                (owner, p.model_dump_json()),
            )
            return p

    @app.post("/api/training/restore")
    def restore(data: Backup, request: Request):
        owner = request.state.me
        catalog = personal.catalog([r.model_dump() for r in data.personal])
        if data.program:
            data.program.check(catalog)
        if not any((
            data.resolution, data.biometrics, data.nutrition_logs, data.nutrition_profile,
            data.nutrition_presets, data.timed_sessions, data.measurements, data.checkins,
            data.habit_defs, data.personal, data.workouts, data.program, data.goals,
            data.weekly, data.setups and data.setups.items,
        )):
            raise HTTPException(422, "This file is empty.")
        slots = {}
        for item in data.workouts:
            validate_workout(item, catalog)
            if item.created > item.updated:
                raise HTTPException(422, "Invalid workout date.")
            if item.program:
                runs = slots.setdefault(item.program, {})
                if item.slot in runs:
                    raise HTTPException(422, "Duplicate program session.")
                runs[item.slot] = item.finished
        fresh_ids = remap_links(data.workouts)
        for runs in slots.values():
            if set(runs) != set(range(len(runs))) or not all(
                runs[i] for i in range(len(runs) - 1)
            ):
                raise HTTPException(422, "Incomplete sequence of workouts.")
        with db() as c:
            if (
                read_program(c, owner)
                or measures.read(c, owner)
                or timed.read(c,owner)
                or habits.read_checkins(c, owner)
                or habits.read_defs(c, owner)
                or bio_mod.read(c, owner)
                or nutrition.read_profile(c, owner)
                or nutrition.read_logs(c, owner, limit=1)
                or nutrition.read_presets(c, owner)
                or resolutions.read(c, owner)
                or personal.read(c, owner)
                or milestones.read(c, owner)
                or weekly_targets.read(c, owner)
                or (saved_setups.read(c, owner) or {}).get("items")
                or c.execute(
                    "SELECT 1 FROM training WHERE owner=?", (owner,)
                ).fetchone()
            ):
                raise HTTPException(
                    409,
                    "Restore needs a fresh browser profile. Existing records were kept.",
                )
            if data.program:
                if len(slots.get(data.program.id, {})) > data.program.weeks * len(data.program.days):
                    raise HTTPException(422, "Program length mismatch.")
                data.program.version = 1
                c.execute(
                    "INSERT INTO programs VALUES(?,?)",
                    (owner, data.program.model_dump_json()),
                )
            measures.restore(c, owner, data.measurements)
            timed.restore(c, owner, data.timed_sessions)
            habits.restore(c, owner, data.checkins, data.habit_defs)
            bio_mod.restore(c, owner, data.biometrics)
            nutrition.restore(c, owner, data.nutrition_profile, data.nutrition_logs, data.nutrition_presets)
            resolutions.restore(c, owner, data.resolution)
            personal.restore(c, owner, data.personal)
            milestones.restore(c, owner, data.goals)
            if data.setups and data.setups.items:
                saved_setups.save(c, owner, data.setups.items)
            if data.weekly:
                weekly_targets.save(c, owner, data.weekly.weeks)
            for item in data.workouts:
                w = Workout(**item.model_dump(exclude={"created", "updated"}))
                w.id = fresh_ids.get(item.id) or str(uuid.uuid4())
                w.version = 0
                c.execute(
                    "INSERT INTO training VALUES(?,?,?,?,?,?,?)",
                    (
                        w.id,
                        owner,
                        item.created,
                        item.updated,
                        1,
                        int(w.finished),
                        w.model_dump_json(),
                    ),
                )
            return {"count": len(data.workouts)}
