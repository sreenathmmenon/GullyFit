"""Preview and import local strength logs. Raw CSV and comments never enter the database."""

import csv
import hashlib
import io
import json
import re
import time
import uuid
from collections import Counter, defaultdict
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException, Request
from pydantic import Field

from training import MOVES, Model, Workout, validate_workout


class ImportFile(Model):
    text: str = Field(min_length=1, max_length=2000000)
    zone: str = Field(min_length=1, max_length=80)
    units: Literal["", "kg", "lb"] = ""
    matches: dict[str, str] = Field(default_factory=dict, max_length=200)
    double: dict[str, bool] = Field(default_factory=dict, max_length=200)
    inspect_only: bool = Field(default=False, strict=True)
    include_warmups: bool = Field(default=False, strict=True)
    receipt: str = Field(default="", max_length=64)


class Undo(Model):
    batch: str = Field(pattern=r"^[a-f0-9]{32}$")
    count: int = Field(ge=1, le=1500, strict=True)


def key(text):
    return " ".join(re.sub(r"[^\w]+", " ", text.casefold()).split())


aliases = {key(v[0]): id for id, v in MOVES.items()}
for move, names in {
    "front": ["Squat (Barbell)", "Back Squat (Barbell)", "Barbell Back Squat"],
    "bench": ["Bench Press (Barbell)", "Barbell Bench Press"],
    "dbench": ["Bench Press (Dumbbell)"],
    "inc": ["Incline Bench Press (Dumbbell)"],
    "incline": ["Incline Bench Press (Barbell)"],
    "dead": ["Deadlift (Barbell)", "Barbell Deadlift"],
    "sumo": ["Sumo Deadlift (Barbell)"],
    "rdl": ["Romanian Deadlift (Barbell)"],
    "hinge": ["Romanian Deadlift (Dumbbell)"],
    "zpress": ["Front Squat (Barbell)"],
    "row": ["Bent Over Row (Dumbbell)"],
    "bbrow": ["Bent Over Row (Barbell)", "Barbell Bent Over Row"],
    "press": ["Shoulder Press (Dumbbell)"],
    "machine": ["Seated Shoulder Press (Machine)", "Shoulder Press (Machine)"],
    "ohp": ["Overhead Press (Barbell)"],
    "curl": ["Bicep Curl (Dumbbell)", "Biceps Curl (Dumbbell)", "Dumbbell Curl"],
    "curlbar": ["Bicep Curl (Barbell)", "Biceps Curl (Barbell)"],
    "hammer": ["Hammer Curl (Dumbbell)"],
    "side": ["Lateral Raise (Dumbbell)"],
    "lat": ["Lat Pulldown (Cable)"],
    "leg": ["Leg Press (Machine)"],
    "push": ["Push Up", "Pushup", "Push Up (Bodyweight)"],
    "pull": ["Pull Up", "Pullup"],
    "squat": ["Squat (Bodyweight)"],
    "goblet": ["Goblet Squat (Dumbbell)"],
}.items():
    aliases.update({key(s): move for s in names})


def fail(message):
    raise HTTPException(422, message)


def timestamp(raw, zone):
    raw = raw.strip().replace("\u202f", " ").replace("Sept ", "Sep ")
    if re.fullmatch(
        r"\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?", raw
    ):
        d = datetime.fromisoformat(raw)
    else:
        for pattern in [
            "%d %b %Y, %H:%M",
            "%b %d, %Y, %I:%M %p",
            "%d %B %Y, %H:%M",
            "%B %d, %Y, %I:%M %p",
            "%d %b %Y, %I:%M %p",
            "%Y/%m/%d %H:%M:%S",
        ]:
            try:
                d = datetime.strptime(raw, pattern)
                break
            except ValueError:
                pass
        else:
            raise ValueError
    if d.tzinfo is None:
        d = d.replace(tzinfo=zone)
        if d.utcoffset() != d.replace(fold=1).utcoffset():
            raise ValueError
    if not 2000 <= d.year <= 2099:
        raise ValueError
    return int(d.timestamp())


def duration(raw):
    if not raw:
        return 0
    if re.fullmatch("[0-9]{1,5}", raw):
        return int(raw)
    parts = re.fullmatch(r"(?:(\d{1,2})h\s*)?(?:(\d{1,3})m\s*)?(?:(\d{1,2})s)?", raw)
    clock = re.fullmatch(r"(\d{1,2}):(\d\d):(\d\d)", raw)
    if not (parts or clock):
        raise ValueError
    h, m, s = (int(n or 0) for n in (parts or clock).groups())
    if clock and (m >= 60 or s >= 60):
        raise ValueError
    return h * 3600 + m * 60 + s


def columns(header):
    profiles = [
        (
            "Hevy",
            ["start_time", "title", "exercise_title", "set_index", "reps"],
            ["weight_kg", "weight_lbs", "weight_lb"],
        ),
        (
            "Strong",
            ["date", "workout name", "exercise name", "set order", "reps"],
            ["weight", "weight (kg)", "weight (lb)", "weight (lbs)"],
        ),
        ("GullyFit", ["date", "workout", "exercise", "set", "reps"], ["kg"]),
    ]
    for fmt, fields, options in profiles:
        if set(fields) <= set(header):
            weights = [k for k in options if k in header]
            if len(weights) != 1:
                fail("Choose a workout file with exactly one weight column.")
            col = weights[0]
            return (
                fmt,
                fields,
                col,
                ("" if col == "weight" else "lb" if "lb" in col else "kg"),
            )
    fail("Choose a Hevy, Strong or GullyFit workout CSV with English column headings.")


def parse(data, catalog=MOVES):
    from personal import clean_key
    private_names = {clean_key(m[0]): k for k,m in catalog.items() if k not in MOVES}
    if "\x00" in data.text:
        fail("Use a UTF-8 workout CSV.")
    try:
        zone = ZoneInfo(data.zone)
    except (ValueError, ZoneInfoNotFoundError):
        fail("Choose a valid time zone.")
    raw = data.text.lstrip("\ufeff")
    if not raw:
        fail("Empty CSV.")
    delim = max([",", ";", "\t"], key=raw.splitlines()[0].count)
    reader = csv.reader(io.StringIO(raw, newline=""), delimiter=delim, strict=True)
    header = [v.casefold().strip() for v in next(reader)]
    if len(set(header)) != len(header) or len(header) > 60:
        fail("Check for repeated or extra column names.")
    fmt, fields, weight, unit = columns(header)
    if unit and data.units and data.units != unit:
        fail("The chosen units conflict with the file.")
    units = unit or data.units
    groups = defaultdict(list)
    excluded = Counter()
    counts = Counter()
    now = int(time.time())
    for i, record in enumerate(reader, 2):
        if i > 20001:
            fail("Choose up to 20,000 rows at a time.")
        if not record or not any(x.strip() for x in record):
            continue
        if len(record) != len(header):
            fail(
                f"Row {i} has the wrong number of fields. Check quotes and separators."
            )
        row = dict(zip(header, [x.strip() for x in record]))
        start, title, name, index, reps = [row[x] for x in fields]
        tag = row.get("set_type", "").casefold()
        if re.search(r"\bassisted\b", name, re.IGNORECASE) and fmt != "GullyFit":
            excluded["Assisted exercises"] += 1
            continue
        warm = tag in ("warmup", "warm-up", "warm up") or index.casefold() in (
            "w",
            "warmup",
            "warm up",
            "warm-up",
        )
        label = tag or (index.casefold() if fmt == "Strong" else "")
        kind = {"d": "drop", "dropset": "drop", "drop": "drop", "drop set": "drop",
                "f": "failure", "failure": "failure", "failure set": "failure"}.get(label)
        if warm and fmt != "GullyFit" and not data.include_warmups:
            excluded["Warm-up sets"] += 1
            continue
        if not reps or re.fullmatch(r"0+(?:\.0+)?", reps):
            excluded["Timed, distance or empty sets"] += 1
            continue
        if (
            not name
            or len(name) > 120
            or not title
            or len(title) > 60
            or any(ord(c) < 32 for c in title + name)
        ):
            fail(
                f"Row {i} needs an exercise and a workout title of up to 60 characters."
            )
        if (
            not re.fullmatch(r"[0-9]{1,3}(?:\.0+)?", reps)
            or not 1 <= float(reps) <= 500
        ):
            fail(f"Check reps in row {i}. Use a whole number from 1 to 500.")
        try:
            stamp = timestamp(start, zone)
            end = (
                timestamp(row["end_time"], zone)
                if row.get("end_time")
                else stamp
                + duration(row.get("duration (sec)", row.get("duration", "")))
            )
            if not stamp <= end <= min(stamp + 86400, now):
                raise ValueError
        except (ValueError, OverflowError):
            fail(
                f"Check row {i} for an invalid, ambiguous or future workout time. Use an ISO date and time with a zone offset if needed."
            )
        rawkg = row[weight] or "0"
        if delim == ";":
            rawkg = rawkg.replace(",", ".")
        if not re.fullmatch(r"-?\d{1,5}(?:\.\d{1,10})?", rawkg):
            fail(f"Check the weight in row {i}.")
        kg = Decimal(rawkg)
        if kg < 0:
            excluded["Assisted sets with negative weight"] += 1
            continue
        if units == "lb":
            kg *= Decimal("0.45359237")
        rir = row.get("repsinreserve", "") if fmt == "GullyFit" else ""
        if rir and not re.fullmatch("[0-5]", rir):
            fail(f"Check reps in reserve in row {i}.")
        counts[name] += 1
        groups[(stamp, title)].append(
            (name, kg, int(float(reps)), int(rir) if rir else None, end, i, index,
             warm, row.get("block", "") if fmt == "GullyFit" else "", kind)
        )
    if not counts:
        fail(
            "No repetition sets found. Check the file and warm-up settings."
        )
    if len(counts) > 200 or len(groups) > 1500:
        fail("Split this file into fewer than 1,500 workouts and 200 exercise names.")
    names = []
    mapping = {}
    for name, n in counts.items():
        target = data.matches.get(name, private_names.get(clean_key(name), aliases.get(key(name), "")))
        if target not in ("", "skip") and target not in catalog:
            fail("Unknown exercise match.")
        pair = fmt != "GullyFit" and target in catalog and catalog[target][2] == "Dumbbells"
        names.append({"name": name, "count": n, "target": target, "pair": pair})
        mapping[name] = target
    ready = bool(
        units
        and all(
            m["target"] and (not m["pair"] or m["name"] in data.double) for m in names
        )
    )
    sessions = []
    if ready and not data.inspect_only:
        for (stamp, title), sets in groups.items():
            blocks = []
            if len({s[4] for s in sets}) > 1:
                fail(f"Workout times disagree near row {sets[0][5]}.")
            end = sets[0][4]
            previous = None
            seen_indices = set()
            for name, kg, reps, rir, _, i, index, warm, number, kind in sets:
                move = mapping[name]
                if re.fullmatch(r"[0-9]{1,6}", index) and fmt != "GullyFit":
                    marker = (name, warm, int(index))
                    if marker in seen_indices:
                        fail(
                            f"Repeated set index in row {i}. Check for overlapping exports before continuing."
                        )
                    seen_indices.add(marker)
                if move == "skip":
                    excluded["Exercises you skipped"] += 1
                    continue
                if (
                    fmt != "GullyFit"
                    and catalog[move][2] == "Dumbbells"
                    and data.double.get(name)
                ):
                    kg *= 2
                kg = float(kg.quantize(Decimal(".01"), rounding=ROUND_HALF_UP))
                if kg > 1500 or (
                    not kg
                    and catalog[move][2]
                    not in ("Bodyweight", "Chair", "Pull-up bar", "Parallel bars")
                ):
                    fail(
                        f"Row {i} needs a valid load for {catalog[move][0]}. Check units or change its match."
                    )
                if (name, number) != previous or len(blocks[-1]["logs"]) == 15:
                    blocks.append({"id": move, "logs": [], "warmups": [],
                                   "target": 1, "sets": 1})
                previous = (name, number)
                block = blocks[-1]
                if warm:
                    if len(block["warmups"]) == 15:
                        fail(f"More than 15 warm-ups for one exercise near row {i}.")
                    block["warmups"].append({"kg": kg, "reps": reps})
                    continue
                block["logs"].append(
                    {"kg": kg, "reps": reps, "rir": rir, "source": "import", "kind": kind or "normal"}
                )
                block.update(target=reps, sets=len(block["logs"]))
            if not blocks:
                continue
            if not any(b["logs"] for b in blocks):
                excluded["Warm-ups without a working set in this session"] += sum(
                    len(b["warmups"]) for b in blocks
                )
                continue
            if len(blocks) > 20:
                fail(f"Workout at row {sets[0][5]} exceeds 20 exercise blocks.")
            w = Workout(
                id="history_preview",
                version=0,
                plan="custom",
                title=title,
                rest=60,
                finished=True,
                seconds=end - stamp,
                exercises=blocks,
            )
            validate_workout(w, catalog)
            sessions.append((stamp, end, w))
    return {
        "format": fmt,
        "unit": unit,
        "names": names,
        "excluded": excluded,
        "ready": ready,
    }, sessions


def mount(app, db):
    with db() as c:
        c.execute(
            """CREATE TABLE IF NOT EXISTS imports(workout TEXT PRIMARY KEY REFERENCES training(id) ON DELETE CASCADE, batch TEXT NOT NULL, source TEXT NOT NULL, added INTEGER NOT NULL)"""
        )

    @app.post("/api/training/history")
    def history(data: ImportFile, request: Request):
        from personal import catalog as library, read

        def active(c, owner):
            return library([row for row in read(c, owner) if not row["archived"]])

        with db() as c:
            catalog = active(c, request.state.me)
        try:
            result, rows = parse(data, catalog)
        except (StopIteration, csv.Error, IndexError):
            fail("Check CSV encoding, quotes and row lengths.")
        me = request.state.me
        with db() as c:
            if catalog != active(c, me):
                raise HTTPException(409, "Exercise library changed. Preview again.")
            if data.inspect_only:
                if data.receipt:
                    fail("Preview the workouts before confirming.")
                return result
            saved = list(
                c.execute(
                    "SELECT created,updated,payload FROM training WHERE owner=?", (me,)
                )
            )
            existing = {
                (r["updated"], json.loads(r["payload"])["title"]) for r in saved
            }
            fresh = []
            duplicates = []
            for start, end, w in sorted(rows, key=lambda x: x[1], reverse=True):
                if (end, w.title) in existing:
                    duplicates.append({"end": end, "title": w.title})
                    continue
                existing.add((end, w.title))
                fresh.append((start, end, w))
            if len(saved) + len(fresh) > 3000:
                fail("This import would exceed the backup limit of 3,000 workouts.")
            if (
                fresh
                and (
                    sum(len(r["payload"].encode()) + 120 for r in saved)
                    + sum(len(w.model_dump_json().encode()) + 160 for _, _, w in fresh)
                )
                > 3700000
            ):
                fail(
                    "This would exceed the size of a restorable local backup. Import a smaller training period."
                )
            preview = [
                {
                    "start": a,
                    "end": b,
                    "title": w.title,
                    "exercises": [
                        {"id": e.id, "sets": [[s.kg, s.reps] for s in e.logs],
                         **({"kinds": [s.kind for s in e.logs]} if any(s.kind != "normal" for s in e.logs) else {}),
                         "warmups": [[s.kg, s.reps] for s in e.warmups]}
                        for e in w.exercises
                    ],
                }
                for a, b, w in fresh
            ]
            receipt = hashlib.sha256(
                json.dumps(
                    [me, data.model_dump(exclude={"receipt"}), preview, duplicates],
                    sort_keys=True,
                ).encode()
            ).hexdigest()
            if not data.receipt:
                return dict(
                    **result, preview=preview, duplicates=duplicates, receipt=receipt
                )
            if data.receipt != receipt or not result["ready"] or not fresh:
                raise HTTPException(
                    409,
                    "This preview changed or was already imported. Review the file again.",
                )
            batch = uuid.uuid4().hex
            added = int(time.time())
            for start, end, w in reversed(fresh):
                w.id = str(uuid.uuid4())
                c.execute(
                    "INSERT INTO training VALUES(?,?,?,?,?,?,?)",
                    (w.id, me, start, end, 1, 1, w.model_dump_json()),
                )
                c.execute(
                    "INSERT INTO imports VALUES(?,?,?,?)",
                    (w.id, batch, result["format"], added),
                )
            return {"batch": batch, "count": len(fresh)}

    @app.get("/api/training/imports")
    def batches(request: Request):
        with db() as c:
            return [
                dict(r)
                for r in c.execute(
                    """SELECT batch,source,added,count(*) as count FROM imports JOIN training ON workout=id WHERE owner=? GROUP BY batch ORDER BY added DESC""",
                    (request.state.me,),
                )
            ]

    @app.post("/api/training/undo-import")
    def undo(data: Undo, request: Request):
        with db() as c:
            count = c.execute(
                "DELETE FROM training WHERE owner=? AND finished=1 AND id IN (SELECT workout FROM imports WHERE batch=?)",
                (request.state.me, data.batch),
            ).rowcount
            if count != data.count:
                raise HTTPException(
                    409, "Import changed. Review the saved batches again."
                )
        return {"count": count}
