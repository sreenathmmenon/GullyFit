"""GullyFit Local MCP Server (JSON-RPC 2.0 over stdio, protocol 2024-11-05).

Connect any local MCP-compatible AI assistant (Antigravity, Claude Desktop, Cursor)
directly to your private GullyFit SQLite training log.

Safety invariants:
- Local-only stdio transport; no network sockets or external cloud egress.
- Read tools expose exact logged sets, muscle volume, readiness check-ins, and habit rhythm.
- Write tool (`propose_workout_draft`) ONLY creates reviewable routine templates
  (`template=True, finished=False, logs=[]`). No external agent can ever alter or forge
  completed training history.
"""

import json
import os
import sqlite3
import sys
import time
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import habits
import biometrics
import nutrition
import resolutions
import milestones
import personal
import training

DB_PATH = Path(
    os.getenv(
        "GF_DB",
        Path.home() / "Library" / "Application Support" / "GullyFit" / "play.db",
    )
)

PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "gullyfit-local", "version": "1.0.0"}

TOOLS = [
    {
        "name": "list_profiles",
        "description": "List local GullyFit training profiles (anonymized IDs and workout counts) so you can choose which profile to inspect.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "get_training_summary",
        "description": "Get recent completed strength workouts, weekly sets by muscle group, readiness check-ins, and daily habits for a profile.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "profile_prefix": {
                    "type": "string",
                    "description": "Optional leading prefix of an owner profile ID from list_profiles. Defaults to the most recently active profile.",
                },
                "days": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 365,
                    "default": 28,
                    "description": "Lookback window in days (default 28).",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_exercise_history",
        "description": "Inspect set-by-set completed history and active goals for a specific exercise ID or name.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "exercise": {
                    "type": "string",
                    "description": "Built-in exercise ID (e.g. 'bench', 'squat') or name substring.",
                },
                "profile_prefix": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 50, "default": 12},
            },
            "required": ["exercise"],
            "additionalProperties": False,
        },
    },
    {
        "name": "list_exercises",
        "description": "Search GullyFit's built-in 65-movement catalog (and personal exercises) by name, muscle group, equipment, or guide type (3D vs video).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "default": ""},
                "muscle": {"type": "string", "default": ""},
                "equipment": {"type": "string", "default": ""},
                "guide_type": {"type": "string", "enum": ["all", "3d", "video"], "default": "all"},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "propose_workout_draft",
        "description": "Create a reviewable routine template in the user's Workouts library. Never modifies completed history or logs sets.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string", "minLength": 1, "maxLength": 60},
                "rest_seconds": {"type": "integer", "minimum": 0, "maximum": 300, "default": 75},
                "exercises": {
                    "type": "array",
                    "minItems": 1,
                    "maxLength": 20,
                    "items": {
                        "type": "object",
                        "properties": {
                            "id": {"type": "string"},
                            "sets": {"type": "integer", "minimum": 1, "maximum": 15},
                            "target_reps": {"type": "integer", "minimum": 1, "maximum": 500},
                            "memo": {"type": "string", "maxLength": 240, "default": ""},
                        },
                        "required": ["id", "sets", "target_reps"],
                        "additionalProperties": False,
                    },
                },
                "profile_prefix": {"type": "string"},
            },
            "required": ["title", "exercises"],
            "additionalProperties": False,
        },
    },
]


def _connect(readonly=True):
    if not DB_PATH.exists():
        raise FileNotFoundError(f"GullyFit database not found at {DB_PATH}")
    if readonly:
        con = sqlite3.connect(DB_PATH.resolve().as_uri() + "?mode=ro", uri=True, timeout=3)
    else:
        con = sqlite3.connect(DB_PATH, timeout=5)
        con.execute("PRAGMA foreign_keys = ON")
    con.row_factory = sqlite3.Row
    return con


def _resolve_owner(con, prefix=None):
    rows = con.execute(
        "SELECT owner, COUNT(*) AS n, MAX(updated) AS last_updated FROM training GROUP BY owner ORDER BY last_updated DESC"
    ).fetchall()
    if not rows:
        return None
    if not prefix:
        return rows[0]["owner"]
    matches = [r["owner"] for r in rows if r["owner"].startswith(prefix)]
    if len(matches) != 1:
        raise ValueError(f"Profile prefix '{prefix}' matched {len(matches)} profiles.")
    return matches[0]


def _table_exists(con, name):
    return bool(
        con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone()
    )


def handle_tool(name, args):
    args = args or {}
    if name == "list_exercises":
        q = (args.get("query") or "").strip().lower()
        muscle = (args.get("muscle") or "").strip().lower()
        equip = (args.get("equipment") or "").strip().lower()
        gtype = args.get("guide_type") or "all"
        out = []
        for eid, meta in sorted(training.MOVES.items(), key=lambda kv: kv[1][0]):
            has_video = len(meta) > 4 and bool(meta[4])
            if gtype == "3d" and has_video:
                continue
            if gtype == "video" and not has_video:
                continue
            if muscle and muscle not in meta[1].lower():
                continue
            if equip and equip not in meta[2].lower():
                continue
            hay = f"{eid} {meta[0]} {meta[1]} {meta[2]}".lower()
            if q and q not in hay:
                continue
            out.append(
                {
                    "id": eid,
                    "name": meta[0],
                    "muscle": meta[1],
                    "equipment": meta[2],
                    "guide": "video" if has_video else "3d",
                    "cue": meta[3],
                }
            )
        return {"count": len(out), "exercises": out}

    if name == "list_profiles":
        con = _connect(readonly=True)
        try:
            if not _table_exists(con, "training"):
                return {"profiles": []}
            rows = con.execute(
                "SELECT owner, COUNT(*) AS workouts, SUM(finished) AS finished, MAX(updated) AS last_updated FROM training GROUP BY owner ORDER BY last_updated DESC"
            ).fetchall()
            return {
                "profiles": [
                    {
                        "profile_prefix": r["owner"][:12],
                        "workouts": r["workouts"],
                        "finished": r["finished"] or 0,
                        "last_updated": datetime.fromtimestamp(
                            r["last_updated"], tz=timezone.utc
                        ).isoformat()
                        if r["last_updated"]
                        else None,
                    }
                    for r in rows
                ]
            }
        finally:
            con.close()

    if name == "get_training_summary":
        days = int(args.get("days", 28))
        cutoff = int(time.time()) - days * 86400
        con = _connect(readonly=True)
        try:
            owner = _resolve_owner(con, args.get("profile_prefix"))
            if not owner:
                return {"message": "No training records found yet."}
            catalog = personal.owned(con, owner) if _table_exists(con, "personal_lifts") else training.MOVES
            rows = con.execute(
                "SELECT updated, payload FROM training WHERE owner=? AND finished=1 AND updated>=? ORDER BY updated DESC",
                (owner, cutoff),
            ).fetchall()
            muscle_sets = Counter()
            sessions = []
            total_sets = 0
            total_reps = 0
            total_volume = 0.0
            for r in rows:
                w = json.loads(r["payload"])
                if w.get("template"):
                    continue
                s_sets = 0
                s_vol = 0.0
                lifts = []
                for e in w.get("exercises", []):
                    logs = e.get("logs", [])
                    if not logs:
                        continue
                    meta = catalog.get(e["id"], [e["id"], "Other", "Other"])
                    muscle_sets[meta[1]] += len(logs)
                    s_sets += len(logs)
                    total_sets += len(logs)
                    for s in logs:
                        total_reps += s["reps"]
                        vol = s["reps"] * s["kg"]
                        s_vol += vol
                        total_volume += vol
                    lifts.append({"id": e["id"], "name": meta[0], "sets": len(logs)})
                sessions.append(
                    {
                        "date": datetime.fromtimestamp(r["updated"], tz=timezone.utc).strftime("%Y-%m-%d"),
                        "title": w.get("title"),
                        "effort": w.get("effort", ""),
                        "sets": s_sets,
                        "volume_kg": round(s_vol, 2),
                        "exercises": lifts,
                    }
                )
            checkins = habits.read_checkins(con, owner)[:14] if _table_exists(con, "daily_checkins") else []
            recent_bio = biometrics.read(con, owner)[:14] if _table_exists(con, "biometrics") else []
            recent_nut = nutrition.read_logs(con, owner, limit=30) if _table_exists(con, "nutrition_logs") else []
            active_res = resolutions.read(con, owner) if _table_exists(con, "resolutions") else None
            return {
                "profile_prefix": owner[:12],
                "window_days": days,
                "finished_sessions": len(sessions),
                "total_working_sets": total_sets,
                "total_reps": total_reps,
                "total_volume_kg": round(total_volume, 2),
                "sets_by_muscle": dict(muscle_sets.most_common()),
                "recent_sessions": sessions[:15],
                "recent_checkins": checkins,
                "recent_biometrics": recent_bio,
                "recent_nutrition_logs": recent_nut[:10],
                "active_resolution": active_res,
            }
        finally:
            con.close()

    if name == "get_exercise_history":
        query = (args.get("exercise") or "").strip().lower()
        limit = int(args.get("limit", 12))
        con = _connect(readonly=True)
        try:
            owner = _resolve_owner(con, args.get("profile_prefix"))
            if not owner:
                return {"message": "No training records found."}
            catalog = personal.owned(con, owner) if _table_exists(con, "personal_lifts") else training.MOVES
            target_id = None
            if query in catalog:
                target_id = query
            else:
                for eid, meta in catalog.items():
                    if query in meta[0].lower():
                        target_id = eid
                        break
            if not target_id:
                raise ValueError(f"Exercise '{query}' not found in catalog.")
            rows = con.execute(
                "SELECT updated, payload FROM training WHERE owner=? AND finished=1 ORDER BY updated DESC",
                (owner,),
            ).fetchall()
            history = []
            for r in rows:
                w = json.loads(r["payload"])
                if w.get("template"):
                    continue
                for e in w.get("exercises", []):
                    if e.get("id") == target_id and e.get("logs"):
                        history.append(
                            {
                                "date": datetime.fromtimestamp(r["updated"], tz=timezone.utc).strftime("%Y-%m-%d"),
                                "workout": w.get("title"),
                                "sets": e["logs"],
                            }
                        )
                if len(history) >= limit:
                    break
            goals = (
                [g for g in milestones.read(con, owner) if g["move"] == target_id]
                if _table_exists(con, "lift_goals")
                else []
            )
            return {
                "exercise_id": target_id,
                "name": catalog[target_id][0],
                "muscle": catalog[target_id][1],
                "equipment": catalog[target_id][2],
                "sessions": history,
                "goals": goals,
            }
        finally:
            con.close()

    if name == "propose_workout_draft":
        con = _connect(readonly=False)
        try:
            with con:
                owner = _resolve_owner(con, args.get("profile_prefix"))
                if not owner:
                    raise ValueError("No existing training profile found. Open GullyFit in the browser first.")
                catalog = personal.owned(con, owner) if _table_exists(con, "personal_lifts") else training.MOVES
                wid = str(uuid.uuid4())
                exercises = [
                    training.Exercise(
                        id=e["id"],
                        sets=int(e["sets"]),
                        target=int(e["target_reps"]),
                        memo=e.get("memo", ""),
                        logs=[],
                    )
                    for e in args["exercises"]
                ]
                draft = training.Workout(
                    id=wid,
                    version=0,
                    title=args["title"].strip(),
                    plan="custom",
                    rest=int(args.get("rest_seconds", 75)),
                    exercises=exercises,
                    seconds=0,
                    finished=False,
                    template=True,
                )
                training.validate_workout(draft, catalog)
                now = int(time.time())
                con.execute(
                    "INSERT INTO training VALUES(?,?,?,?,?,?,?)",
                    (wid, owner, now, now, 1, 0, draft.model_dump_json()),
                )
                return {
                    "status": "draft_created",
                    "template_id": wid,
                    "title": draft.title,
                    "exercise_count": len(draft.exercises),
                    "note": "Saved as a reviewable routine template in Workouts -> My routines. Open GullyFit to inspect and start.",
                }
        finally:
            con.close()

    raise ValueError(f"Unknown tool: {name}")


def handle_rpc(msg):
    method = msg.get("method")
    req_id = msg.get("id")
    params = msg.get("params") or {}

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": SERVER_INFO,
            },
        }
    if method == "notifications/initialized":
        return None
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        try:
            data = handle_tool(params.get("name"), params.get("arguments"))
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(data, indent=2, ensure_ascii=False)}],
                    "isError": False,
                },
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": f"Error: {exc}"}],
                    "isError": True,
                },
            }
    if req_id is None:
        return None
    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue
        reply = handle_rpc(msg)
        if reply is not None:
            sys.stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
