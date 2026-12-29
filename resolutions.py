"""66-Day Resolution Contract (WOOP + Implementation Intentions), Minimum Viable Floor rescue,
and Hybrid Deterministic Weekly Coach Brief. Stored locally per profile."""

from __future__ import annotations

from zoneinfo import ZoneInfo
import json
import time
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import Request
from pydantic import Field, field_validator

import biometrics
import habits
import nutrition
from training import MOVES, Model

Obstacle = Literal["work_late", "tired", "crowded_gym", "travel"]


class Resolution(Model):
    title: str = Field(min_length=2, max_length=80)
    start_day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    target_days_per_week: int = Field(ge=2, le=6, strict=True)
    cue_anchor: str = Field(min_length=2, max_length=80)
    obstacle: Obstacle = "work_late"
    floor_minutes: Literal[7, 10, 15] = 10
    temptation_bundle: str = Field(default="", max_length=100)
    active: bool = True
    reminder_time: str = Field(default="07:30", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    timezone_name: str = Field(default="Asia/Kolkata", max_length=64)


    @field_validator("start_day")
    @classmethod
    def valid_date(cls, value):
        date.fromisoformat(value)
        return value

    @field_validator("timezone_name")
    @classmethod
    def valid_timezone(cls, value):
        try:
            ZoneInfo(value)
        except (KeyError, ValueError):
            raise ValueError("Unknown time zone.") from None
        return value


def read(c, owner: str) -> dict | None:
    row = c.execute("SELECT data FROM resolutions WHERE owner=?", (owner,)).fetchone()
    return json.loads(row[0]) if row else None


def write(c, owner: str, r: Resolution) -> dict:
    doc = {**r.model_dump(), "updated": int(time.time())}
    c.execute(
        "INSERT OR REPLACE INTO resolutions(owner, data) VALUES(?, ?)",
        (owner, json.dumps(doc)),
    )
    return doc


def restore(c, owner: str, r: Resolution | None):
    if r:
        write(c, owner, r)


def build_weekly_brief(c, owner: str, today_iso: str | None = None) -> dict:
    """Deterministic Hybrid AI Coach Weekly Brief across Strength, Recovery, and Indian Fuel.
    Never hallucinates numbers or silently alters training history."""
    import timed
    try:
        zone = ZoneInfo((read(c, owner) or {}).get("timezone_name", "Asia/Kolkata"))
    except (KeyError, ValueError):
        zone = ZoneInfo("Asia/Kolkata")
    today = date.fromisoformat(today_iso) if today_iso else datetime.now(zone).date()
    cutoff_ts = int(datetime.combine(today - timedelta(days=6), datetime.min.time(), tzinfo=zone).timestamp())
    cutoff_day = (today - timedelta(days=6)).isoformat()

    rows = c.execute(
        "SELECT updated, payload FROM training WHERE owner=? AND finished=1 AND updated>=? ORDER BY updated DESC",
        (owner, cutoff_ts),
    ).fetchall()

    active = {row["activity"]["day"] for row in timed.read(c, owner)
              if cutoff_day <= row["activity"]["day"] <= today.isoformat()}
    sessions = 0
    total_sets = 0
    muscle_sets: Counter[str] = Counter()
    for r in rows:
        w = json.loads(r["payload"])
        trained = datetime.fromtimestamp(r["updated"], zone).date().isoformat()
        if trained > today.isoformat() or w.get("template"):
            continue
        logged_here = 0
        for e in w.get("exercises", []):
            n = len(e.get("logs", []))
            if n:
                logged_here += n
                m = MOVES.get(e["id"])
                muscle = m[1] if m else "Other"
                muscle_sets[muscle] += n
        if logged_here:
            active.add(trained)
            sessions += 1
            total_sets += logged_here

    training_days = len(active)
    checkins = [
        ch for ch in habits.read_checkins(c, owner) if cutoff_day <= ch["day"] <= today.isoformat()
    ]
    tired_days = sum(1 for ch in checkins if ch.get("readiness") in ("tired", "sore"))
    protected = sum(1 for ch in checkins if ch.get("rest_day") or ch.get("life_status"))

    bio = [b for b in biometrics.read(c, owner) if cutoff_day <= b["day"] <= today.isoformat()]
    sleep_vals = [b["sleep_minutes"] for b in bio if b.get("sleep_minutes")]
    avg_sleep_h = round((sum(sleep_vals) / len(sleep_vals)) / 60.0, 1) if sleep_vals else None

    nut_logs = [m for m in nutrition.read_logs(c, owner) if cutoff_day <= m["day"] <= today.isoformat()]
    by_day_prot: dict[str, float] = {}
    for m in nut_logs:
        by_day_prot[m["day"]] = by_day_prot.get(m["day"], 0.0) + float(m.get("protein_g") or 0)
    avg_protein = round(sum(by_day_prot.values()) / len(by_day_prot), 1) if by_day_prot else None

    core_groups = ["Legs", "Back", "Chest", "Shoulders", "Core"]
    missing_muscles = [g for g in core_groups if muscle_sets[g] == 0]

    res = read(c, owner)
    target_days = res["target_days_per_week"] if res and res.get("active") else 3

    insights = []
    if training_days >= target_days:
        insights.append(f"Met your weekly rhythm: {training_days} days and {total_sets} confirmed working sets.")
    elif training_days > 0:
        insights.append(f"Completed {training_days} of {target_days} target days ({total_sets} sets). Steady work counts.")
    else:
        insights.append("Quiet strength week so far. One 10-minute Floor Rescue session restarts your momentum cleanly.")

    if missing_muscles and sessions > 0:
        insights.append(f"Lighter volume this week on: {', '.join(missing_muscles[:3])}.")
    if tired_days >= 2 or (avg_sleep_h is not None and avg_sleep_h < 6.5):
        insights.append("Recovery signals look taxed. Consider a lighter technique day or protected rest day.")
    if avg_protein is not None:
        insights.append(f"Average logged protein: {avg_protein} g/day across {len(by_day_prot)} logged days.")

    recommendation = (
        "Add one focused lower-body or back session next week."
        if ("Legs" in missing_muscles or "Back" in missing_muscles) and sessions > 0
        else "Keep your current target steady and protect one recovery day."
        if training_days >= target_days
        else f"Consider adjusting your target from {target_days} to {max(2, training_days + 1)} days/week so your plan fits real life."
    )

    return {
        "window": f"{cutoff_day} to {today.isoformat()}",
        "sessions": sessions,
        "training_days": training_days,
        "target_days": target_days,
        "total_sets": total_sets,
        "muscle_sets": dict(muscle_sets),
        "missing_muscles": missing_muscles,
        "tired_days": tired_days,
        "protected_days": protected,
        "avg_sleep_h": avg_sleep_h,
        "avg_protein_g": avg_protein,
        "insights": insights,
        "recommendation": recommendation,
        "spoken_summary": " ".join(insights[:2] + [recommendation]),
    }


def mount(app, db):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS resolutions(owner TEXT PRIMARY KEY, data TEXT NOT NULL)"
        )

    @app.get("/api/resolutions")
    def get_resolution(request: Request):
        with db() as c:
            return {
                "resolution": read(c, request.state.me),
                "weekly_brief": build_weekly_brief(c, request.state.me),
            }

    @app.put("/api/resolutions")
    def save_resolution(r: Resolution, request: Request):
        with db() as c:
            return write(c, request.state.me, r)

    @app.delete("/api/resolutions")
    def clear_resolution(request: Request):
        with db() as c:
            c.execute("DELETE FROM resolutions WHERE owner=?", (request.state.me,))
        return {"ok": True}
