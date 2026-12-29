"""Lightweight Coach, Physio, Family Caregiver & Small Circle Hub.

Zero B2B CRM bloat. Follows strict client data ownership:
1. Shareable Multilingual Coach Routine Packs (GullyFit-CoachPack-1): trainer builds once,
   client imports with automatic 3D guides & spoken cues in their own Indian language.
2. Client-Controlled Care/Coach Pass & Small Circle (2 to 5 people): revocable in 1 tap,
   granular privacy toggles (workouts/habits/nutrition/measurements), read-only overview,
   reviewable draft workout proposals (never mutating completed history), and warm cheers.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import time
from typing import Literal
from uuid import uuid4

from fastapi import HTTPException, Request
from pydantic import Field, StrictBool

import habits
import nutrition
from training import MOVES, Exercise, Model, Workout, validate_workout

ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


class CoachPackExercise(Model):
    id: str = Field(min_length=1, max_length=40)
    sets: int = Field(ge=1, le=15, strict=True)
    target: int = Field(ge=1, le=500, strict=True)
    memo: str = Field(default="", max_length=240)


class CoachPack(Model):
    format: Literal["GullyFit-CoachPack-1"] = "GullyFit-CoachPack-1"
    coach_name: str = Field(min_length=1, max_length=50)
    title: str = Field(min_length=1, max_length=60)
    rest: int = Field(default=75, ge=0, le=300, strict=True)
    note: str = Field(default="", max_length=240)
    exercises: list[CoachPackExercise] = Field(min_length=1, max_length=20)


class SharePassRequest(Model):
    role: Literal["coach", "circle"] = "coach"
    label: str = Field(min_length=1, max_length=40)
    share_workouts: StrictBool = True
    share_habits: StrictBool = True
    share_nutrition: StrictBool = False
    share_measurements: StrictBool = False


class ConnectCodeRequest(Model):
    code: str = Field(min_length=6, max_length=16)


class ProposalRequest(Model):
    link_id: str = Field(min_length=8, max_length=40)
    pack: CoachPack


class CheerRequest(Model):
    link_id: str = Field(min_length=8, max_length=40)
    message: str = Field(min_length=1, max_length=80)


def _code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(8))


def _hash(s: str) -> str:
    return hashlib.sha256(s.strip().upper().encode("utf-8")).hexdigest()


def import_pack_as_template(c, owner: str, pack: CoachPack) -> dict:
    from personal import owned

    catalog = owned(c, owner)
    blocks = []
    for item in pack.exercises:
        if item.id not in catalog:
            raise HTTPException(422, f"Unknown exercise '{item.id}' in coach pack.")
        blocks.append(
            Exercise(
                id=item.id,
                sets=item.sets,
                target=item.target,
                memo=item.memo,
                logs=[],
                warmups=[],
            )
        )
    if blocks and (pack.coach_name or pack.note):
        prefix = f"From {pack.coach_name}: {pack.note}".strip(": ")
        blocks[0].memo = (prefix + (" · " + blocks[0].memo if blocks[0].memo else ""))[:240]
    wid = str(uuid4())
    now_ts = int(time.time())
    w = Workout(
        id=wid,
        version=1,
        plan="custom",
        title=pack.title,
        rest=pack.rest,
        finished=False,
        template=True,
        note="",
        exercises=blocks,
        seconds=0,
    )
    validate_workout(w, catalog)
    c.execute(
        "INSERT INTO training VALUES(?,?,?,?,?,?,?)",
        (wid, owner, now_ts, now_ts, 1, 0, w.model_dump_json()),
    )
    return {"id": wid, "title": w.title, "exercises": len(blocks)}


def _client_snapshot(c, client_owner: str, perms: dict) -> dict:
    snap: dict = {}
    if perms.get("share_workouts"):
        rows = c.execute(
            "SELECT updated, payload FROM training WHERE owner=? AND finished=1 ORDER BY updated DESC LIMIT 10",
            (client_owner,),
        ).fetchall()
        finished = [json.loads(r["payload"]) for r in rows if not json.loads(r["payload"]).get("template")]
        snap["recent_sessions"] = len(finished)
        snap["last_workout"] = (
            {"title": finished[0]["title"], "updated": rows[0]["updated"]} if finished else None
        )
    if perms.get("share_habits"):
        checkins = habits.read_checkins(c, client_owner)
        snap["latest_checkin"] = ({k: checkins[0].get(k) for k in ("day", "readiness", "rest_day", "habits")}
                                   if checkins else None)
    if perms.get("share_measurements"):
        import measures
        latest = next((d for d in measures.read(c, client_owner) if d.get("values")), None)
        if latest:
            snap["measurements"] = {"day": latest["day"], "values": latest["values"]}
    if perms.get("share_nutrition"):
        logs = nutrition.read_logs(c, client_owner)
        if logs:
            latest_day = logs[0]["day"]
            day_meals = [m for m in logs if m["day"] == latest_day]
            snap["latest_nutrition"] = {
                "day": latest_day,
                "kcal": round(sum(m.get("kcal", 0) for m in day_meals)),
                "protein_g": round(sum(m.get("protein_g", 0) for m in day_meals)),
            }
    return snap


def mount(app, db):
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS coach_links(
            id TEXT PRIMARY KEY,
            client_owner TEXT NOT NULL,
            viewer_owner TEXT DEFAULT '',
            role TEXT NOT NULL,
            label TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            perms TEXT NOT NULL,
            created INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS coach_proposals(
            id TEXT PRIMARY KEY,
            link_id TEXT NOT NULL REFERENCES coach_links(id) ON DELETE CASCADE,
            client_owner TEXT NOT NULL,
            coach_owner TEXT NOT NULL,
            pack TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            created INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS circle_cheers(
            id TEXT PRIMARY KEY,
            client_owner TEXT NOT NULL,
            sender_label TEXT NOT NULL,
            message TEXT NOT NULL,
            created INTEGER NOT NULL
        );
        """)

    @app.post("/api/coach/import-pack")
    def import_pack(pack: CoachPack, request: Request):
        with db() as c:
            return import_pack_as_template(c, request.state.me, pack)

    @app.get("/api/coach/hub")
    def hub(request: Request):
        me = request.state.me
        with db() as c:
            my_shares = [
                {
                    "id": r["id"],
                    "role": r["role"],
                    "label": r["label"],
                    "connected": bool(r["viewer_owner"]),
                    "perms": json.loads(r["perms"]),
                    "created": r["created"],
                }
                for r in c.execute(
                    "SELECT * FROM coach_links WHERE client_owner=? ORDER BY created DESC", (me,)
                )
            ]
            roster = []
            for r in c.execute(
                "SELECT * FROM coach_links WHERE viewer_owner=? ORDER BY created DESC", (me,)
            ):
                perms = json.loads(r["perms"])
                if r["role"] != "coach":
                    perms.update(share_measurements=False, share_nutrition=False)
                roster.append({
                    "id": r["id"],
                    "role": r["role"],
                    "label": r["label"],
                    "perms": perms,
                    "snapshot": _client_snapshot(c, r["client_owner"], perms),
                })
            proposals = [
                {
                    "id": r["id"],
                    "pack": json.loads(r["pack"]),
                    "created": r["created"],
                }
                for r in c.execute(
                    "SELECT * FROM coach_proposals WHERE client_owner=? AND status='pending' ORDER BY created DESC",
                    (me,),
                )
            ]
            cheers = [
                dict(r)
                for r in c.execute(
                    "SELECT id, sender_label, message, created FROM circle_cheers WHERE client_owner=? ORDER BY created DESC LIMIT 10",
                    (me,),
                )
            ]
            return {
                "my_shares": my_shares,
                "roster": roster,
                "proposals": proposals,
                "cheers": cheers,
            }

    @app.post("/api/coach/share")
    def create_share(req: SharePassRequest, request: Request):
        me = request.state.me
        with db() as c:
            if req.role == "circle":
                cnt = c.execute(
                    "SELECT count(*) FROM coach_links WHERE client_owner=? AND role='circle'",
                    (me,),
                ).fetchone()[0]
                if cnt >= 5:
                    raise HTTPException(422, "Small Circle stays intimate: up to 5 close people.")
            lid = uuid4().hex
            code = _code()
            perms = {
                "share_workouts": req.share_workouts,
                "share_habits": req.share_habits,
                "share_nutrition": req.share_nutrition if req.role == "coach" else False,
                "share_measurements": req.share_measurements if req.role == "coach" else False,
            }
            c.execute(
                "INSERT INTO coach_links(id, client_owner, viewer_owner, role, label, code_hash, perms, created) VALUES(?, ?, '', ?, ?, ?, ?, ?)",
                (lid, me, req.role, req.label, _hash(code), json.dumps(perms), int(time.time())),
            )
            return {"id": lid, "code": code, "role": req.role, "perms": perms}

    @app.delete("/api/coach/share/{link_id}")
    def revoke_share(link_id: str, request: Request):
        me = request.state.me
        with db() as c:
            n = c.execute(
                "DELETE FROM coach_links WHERE id=? AND (client_owner=? OR viewer_owner=?)",
                (link_id, me, me),
            ).rowcount
            if n:
                c.execute("DELETE FROM coach_proposals WHERE link_id=?", (link_id,))
        return {"revoked": n}

    @app.post("/api/coach/connect")
    def connect_code(req: ConnectCodeRequest, request: Request):
        me = request.state.me
        ch = _hash(req.code)
        with db() as c:
            row = c.execute(
                "SELECT * FROM coach_links WHERE code_hash=? AND viewer_owner=''", (ch,)
            ).fetchone()
            if not row:
                raise HTTPException(404, "Invite code not found or already used.")
            if row["client_owner"] == me:
                raise HTTPException(422, "Open this invite code on your coach or family member's browser.")
            c.execute(
                "UPDATE coach_links SET viewer_owner=? WHERE id=?", (me, row["id"])
            )
            return {"connected": True, "id": row["id"], "label": row["label"], "role": row["role"]}

    @app.post("/api/coach/propose")
    def send_proposal(req: ProposalRequest, request: Request):
        me = request.state.me
        with db() as c:
            link = c.execute(
                "SELECT * FROM coach_links WHERE id=? AND viewer_owner=? AND role='coach'",
                (req.link_id, me),
            ).fetchone()
            if not link:
                raise HTTPException(403, "Active coach connection required to propose routines.")
            pid = uuid4().hex
            c.execute(
                "INSERT INTO coach_proposals(id, link_id, client_owner, coach_owner, pack, status, created) VALUES(?, ?, ?, ?, ?, 'pending', ?)",
                (pid, link["id"], link["client_owner"], me, req.pack.model_dump_json(), int(time.time())),
            )
            return {"id": pid, "status": "pending"}

    @app.post("/api/coach/proposals/{proposal_id}/decline")
    def decline_proposal(proposal_id: str, request: Request):
        with db() as c:
            if not c.execute("DELETE FROM coach_proposals WHERE id=? AND client_owner=? AND status='pending'",
                             (proposal_id, request.state.me)).rowcount:
                raise HTTPException(404, "Proposal not found.")
        return {"status": "declined"}

    @app.post("/api/coach/proposals/{proposal_id}/accept")
    def accept_proposal(proposal_id: str, request: Request):
        me = request.state.me
        with db() as c:
            row = c.execute(
                "SELECT * FROM coach_proposals WHERE id=? AND client_owner=? AND status='pending'",
                (proposal_id, me),
            ).fetchone()
            if not row:
                raise HTTPException(404, "Proposal not found.")
            if not c.execute("SELECT 1 FROM coach_links WHERE id=? AND client_owner=? AND viewer_owner=? AND role='coach'",
                             (row["link_id"], me, row["coach_owner"])).fetchone():
                raise HTTPException(403, "Coach connection expired.")
            pack = CoachPack.model_validate_json(row["pack"])
            saved = import_pack_as_template(c, me, pack)
            c.execute("UPDATE coach_proposals SET status='accepted' WHERE id=?", (proposal_id,))
            return saved

    @app.post("/api/coach/cheer")
    def send_cheer(req: CheerRequest, request: Request):
        me = request.state.me
        with db() as c:
            link = c.execute(
                "SELECT * FROM coach_links WHERE id=? AND viewer_owner=?", (req.link_id, me)
            ).fetchone()
            if not link:
                raise HTTPException(403, "Connection not found.")
            c.execute(
                "INSERT INTO circle_cheers(id, client_owner, sender_label, message, created) VALUES(?, ?, ?, ?, ?)",
                (uuid4().hex, link["client_owner"], link["label"], req.message, int(time.time())),
            )
            return {"sent": True}
