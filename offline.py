"""Installable training assets and idempotent, owner-scoped offline snapshots."""

import hashlib
import json
import secrets
import time

from fastapi import HTTPException, Request, Response
from pydantic import Field

import blocks
from training import Model, Workout, validate_workout, starts_booking


class Pending(Model):
    profile: str = Field(pattern=r"^[0-9a-f]{32}$")
    base: int = Field(ge=0, le=2**53 - 1, strict=True)
    created: int = Field(ge=946684800, le=4102444800, strict=True)
    updated: int = Field(ge=946684800, le=4102444800, strict=True)
    workout: Workout


def profile(c, owner):
    row = c.execute("SELECT marker FROM device_log WHERE owner=?", (owner,)).fetchone()
    if row:
        return row[0]
    marker = secrets.token_hex(16)
    c.execute("INSERT INTO device_log VALUES(?,?)", (owner, marker))
    return marker


def push(c, me, item):
    if profile(c, me) != item.profile:
        raise HTTPException(
            409,
            "The active profile has changed. No changes were sent to the new profile.",
        )
    w = item.workout
    from personal import owned
    validate_workout(w, owned(c, me))
    if not item.base < w.version <= min(item.base + 100000, 2**53 - 1):
        raise HTTPException(422, "Invalid revision.")
    if not item.created <= item.updated <= time.time() + 300:
        raise HTTPException(422, "Check this device’s time before syncing.")
    row = c.execute("SELECT * FROM training WHERE id=?", (w.id,)).fetchone()
    payload = w.model_dump_json()
    if row:
        if row["owner"] != me:
            raise HTTPException(409, "This record cannot be updated.")
        if (
            row["version"] == w.version
            and Workout.model_validate_json(row["payload"]) == w
            and row["updated"] == item.updated
            and row["created"] == item.created
        ):
            return
        starting = starts_booking(
            json.loads(row["payload"]), w, batched=w.version > item.base + 1
        )
        if (
            row["version"] != item.base
            or row["finished"]
            or (not starting and row["created"] != item.created)
            or (starting and item.created < row["updated"])
        ):
            raise HTTPException(
                409, "Another session changed this workout. The device copy is safe."
            )
    elif item.base:
        raise HTTPException(409, "This workout was removed elsewhere.")
    blocks.check_slot(c, me, w, row)
    if row:
        c.execute(
            "UPDATE training SET created=?,updated=?,version=?,finished=?,payload=? WHERE id=? AND owner=?",
            (item.created, item.updated, w.version, int(w.finished), payload, w.id, me),
        )
    else:
        c.execute(
            "INSERT INTO training VALUES(?,?,?,?,?,?,?)",
            (w.id, me, item.created, item.updated, w.version, int(w.finished), payload),
        )


def mount(app, db, web, assets):
    with db() as c:
        c.execute(
            "CREATE TABLE IF NOT EXISTS device_log (owner TEXT PRIMARY KEY, marker TEXT NOT NULL)"
        )

    @app.put("/api/training/sync")
    def sync(item: Pending, request: Request):
        with db() as c:
            push(c, request.state.me, item)
        return {"id": item.workout.id, "version": item.workout.version}

    # Only selected public training files are eligible for offline use.
    names = sorted(
        k
        for k in assets
        if k.startswith(("assets/fitness-", "demos/", "audio/", "vision/", "kinetics/"))
        or k
        in {
            "mark.svg",
            "app-180.png",
            "app-192.png",
            "app-512.png",
            "mask-512.png",
            "manifest.webmanifest",
            "device.mjs",
            "assets/sport.woff2",
            "assets/body.woff2",
            "assets/display.woff2",
            "assets/mono.woff2",
            "assets/pose.task",
            "worker.js",
            "fitness.js",
            "app.css",
            "training.json",
            "fitness.css",
            "lifting.css",
            "schedule.mjs",
            "schedule-view.mjs",
            "schedule.css",
            "club.css",
            "club.mjs",
            "program.mjs",
            "rotation.mjs",
            "follow.mjs",
            "records.mjs",
            "compose.mjs",
            "set-sheet.mjs",
            "live-sets.mjs",
            "live-sets.css",
            "notebook.mjs",
            "notebook.css",
            "set-types.mjs",
            "set-types.css",
            "weekly.mjs",
            "set-guide.mjs",
            "set-check.mjs",
            "setups.mjs",
            "message-plan.mjs",
            "message.mjs",
            "message-audio.mjs",
            "media-access.mjs",
            "message.css",
            "timed.mjs",
            "intervals.mjs",
            "timed-data.mjs",
            "timed.css",
            "measurements.mjs",
            "measurements.css",
            "personal.mjs",
            "personal.css",
            "setups.css",
            "load-units.mjs",
            "load-units.css",
            "workout-bar.mjs",
            "workout-bar.css",
            "companions.mjs",
            "companions.css",
            "tailor.mjs",
            "tailor.css",
            "remaining.mjs",
            "remaining.css",
            "appointments.mjs",
            "appointments.css",
            "startup.js",
            "set-pad.mjs",
            "set-pad.css",
            "rep-match.mjs",
            "motion-review.mjs",
            "motion-review.css",
            "reps.mjs",
            "review.mjs",
            "lifting.mjs",
            "rest-clock.mjs",
            "plate-route.mjs",
            "rest-clock.css",
            "workout-result.mjs",
            "workout-result.css",
            "form-preview.mjs",
            "form-preview.css",
            "lift-switch.mjs",
            "lift-switch.css",
            "session-log.mjs",
            "session-log.css",
            "log-index.mjs",
            "training-year.mjs",
            "training-year.css",
            "lift-names.json",
            "plan-sheet.mjs",
            "plan-sheet.css",
            "lift-languages.mjs",
            "recap-grammar.mjs",
            "recap-tools.mjs",
            "recap-tools.css",
            "report-data.mjs",
            "report-file.mjs",
            "report-paper.mjs",
            "training-report.mjs",
            "training-report.css",
            "workout-drafts.mjs",
            "draft-dialog.mjs",
            "workout-drafts.css",
            "training-review.mjs",
            "training-review.css",
            "warmup.mjs",
            "today.mjs",
            "live-rack.mjs",
            "finish-review.mjs",
            "live-rack.css",
            "finish-review.css",
            "rack-fit.mjs",
            "rack-fit.css",
            "quick-plan.mjs",
            "quick-plan.css",
            "time-plan.mjs",
            "gear.mjs",
            "journal.mjs",
            "spoken.mjs",
            "dumbbells.mjs",
            "sync.mjs",
            "sync-review.mjs",
            "history.mjs",
            "voice-log.mjs",
            "voice-ux.mjs",
            "tokens.css",
            "kinetic-paper.css",
            "atmosphere.mjs",
            "tactile.mjs",
            "ble-hr.mjs",
            "watch-hud.mjs",
            "watch-hud.css",
            "vitality-rings.mjs",
            "vitality-rings.css",
            "integrations.mjs",
            "integrations.css",
            "foods-india.json",
            "energy-engine.mjs",
            "fuel.mjs",
            "fuel.css",
            "resolution.mjs",
            "resolution.css",
            "coach-hub.mjs",
            "coach-hub.css",
            "comfort.mjs",
            "comfort.css",
            "i18n.mjs",
            "call-alerts.mjs",
            "call-alerts.css",
            "progression-engine.mjs",
            "muscle-map.mjs",
            "muscle-map.css",
            "slip-recovery.mjs",
            "slip-recovery.css",
            "habit-engine.mjs",
            "habits.css",
            "voice-review.css",
            "voice-review.mjs",
            "next-session.mjs",
            "recovery.mjs",
            "calendar.mjs",
            "corrections.mjs",
            "pace.mjs",
            "goals.mjs",
            "trends.mjs",
            "offline.css",
            "credits.html",
            "index.html",
        }
    )
    bundle_cache = {}

    def ensure_bundle():
        if "worker" in bundle_cache:
            return bundle_cache
        videos = sorted(
            p for p in (web / "demos").glob("*.mp4") if p.is_file() and not p.is_symlink()
        )
        size = sum(len(assets[k][0]) for k in names) + sum(p.stat().st_size for p in videos)
        worker_src = (web / "offline-worker.js").read_bytes()
        fingerprint = hashlib.sha256(worker_src)
        integrity = {}
        for name in names:
            integrity["/" + name] = hashlib.sha256(assets[name][0]).hexdigest()
            fingerprint.update(name.encode())
            fingerprint.update(assets[name][0])
        for p in videos:
            fingerprint.update(p.name.encode())
            body = p.read_bytes()
            fingerprint.update(body)
            integrity["/demos/" + p.name] = hashlib.sha256(body).hexdigest()
        meta = {
            "integrity": integrity,
            "files": ["/" + n for n in names] + ["/demos/" + p.name for p in videos],
            "size": size,
            "revision": fingerprint.hexdigest()[:18],
        }
        bundle_cache["meta"] = meta
        bundle_cache["size"] = size
        bundle_cache["worker"] = ("const bundle=" + json.dumps(meta) + ";\n").encode() + worker_src
        return bundle_cache

    @app.get("/gym-offline.js")
    def offline_worker():
        b = ensure_bundle()
        return Response(
            b["worker"], media_type="text/javascript", headers={"Cache-Control": "no-cache"}
        )

    @app.get("/offline-manifest")
    def manifest():
        b = ensure_bundle()
        return {"size": b["size"], "count": len(b["meta"]["files"]), "revision": b["meta"]["revision"]}
