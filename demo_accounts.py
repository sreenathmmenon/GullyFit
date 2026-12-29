"""Pre-seeded, isolated demo test accounts for live product showcase and judging.
Uses an isolated `gf_demo` cookie pointing to `demo:<profile_id>` owners so
switching test accounts NEVER touches or pollutes the visitor's real `gf` cookie
or Google account data."""

from __future__ import annotations

import json
import time
from datetime import date, datetime, timedelta, timezone
from fastapi import HTTPException, Request, Response
from pydantic import BaseModel

PROFILES: dict[str, dict] = {
    "arjun": {
        "id": "arjun",
        "name": "Arjun",
        "title": "Arjun · 42-Day Gym Regular",
        "tag": "42d · 3/4 rings",
        "summary": "22 gym workouts, progressive overload benchmarks, 112g Indian protein, Health Connect sync, Strict Spotter calls.",
        "accent": "#14533c",
        "lang": "en-IN",
    },
    "meera": {
        "id": "meera",
        "name": "Meera",
        "title": "Meera · 28-Day Habit & Home",
        "tag": "100% today",
        "summary": "Today's workout sealed (100% dial), 2 Life-Happens protected days, 5/5 habits, veg Indian fuel, Apple Health sync.",
        "accent": "#563eb8",
        "lang": "en-IN",
    },
    "rohan": {
        "id": "rohan",
        "name": "Rohan",
        "title": "Rohan · 10-Day Gentle Return",
        "tag": "10d · Gentle",
        "summary": "5 chair & bodyweight comeback sessions, 10-min Floor Rescue rhythm, Hindi Calm Mentor calls, gentle pacing.",
        "accent": "#c05621",
        "lang": "hi-IN",
    },
    "priya": {
        "id": "priya",
        "name": "Priya",
        "title": "Priya · Fresh Day-1 Slate",
        "tag": "Day 1 · Clean",
        "summary": "Clean blank starter account to demo first workout, Plan a session, Another workout, and Pose Check.",
        "accent": "#0f766e",
        "lang": "en-IN",
    },
}


def owner_for(profile_id: str) -> str:
    return f"demo:{profile_id}"


def _rev(seed: str) -> str:
    import hashlib
    return hashlib.md5(seed.encode()).hexdigest()


def _day_str(days_ago: int) -> str:
    return (date.today() - timedelta(days=days_ago)).isoformat()


def _ts_days_ago(days_ago: int, hour: int = 8) -> int:
    d = date.today() - timedelta(days=days_ago)
    dt = datetime(d.year, d.month, d.day, hour, 15, tzinfo=timezone.utc)
    return int(dt.timestamp())


def _workout_doc(wid: str, title: str, plan: str, exercises: list[dict], seconds: int = 2100, effort: str = "Steady", note: str = "") -> str:
    return json.dumps({
        "id": wid,
        "version": 1,
        "title": title,
        "plan": plan,
        "rest": 60,
        "exercises": exercises,
        "seconds": seconds,
        "note": note,
        "effort": effort,
        "finished": True,
        "template": False,
        "rest_until": 0,
    })


def _ex(move_id: str, sets: int, target: int, kg: float, reps_list: list[int], rir: int = 2, source: str = "manual") -> dict:
    return {
        "id": move_id,
        "sets": sets,
        "target": target,
        "paired": False,
        "memo": "",
        "logs": [
            {"reps": r, "kg": float(kg), "rir": rir, "source": source}
            for r in reps_list
        ],
    }


def _insert_meal(c, owner: str, mid: str, day_str: str, slot: str, items: list[dict], note: str, now: int) -> None:
    kcal = round(sum(float(i.get("kcal", 0)) for i in items), 1)
    prot = round(sum(float(i.get("protein_g", 0)) for i in items), 1)
    carbs = round(sum(float(i.get("carbs_g", 0)) for i in items), 1)
    fat = round(sum(float(i.get("fat_g", 0)) for i in items), 1)
    doc = {
        "id": mid,
        "day": day_str,
        "meal": slot,
        "items": items,
        "source": "manual",
        "note": note,
        "kcal": kcal,
        "protein_g": prot,
        "carbs_g": carbs,
        "fat_g": fat,
        "created": now,
    }
    c.execute("INSERT OR REPLACE INTO nutrition_logs VALUES(?,?,?,?)", (owner, mid, day_str, json.dumps(doc)))


def _wipe_owner(c, owner: str) -> None:
    tables = [
        "training", "daily_checkins", "habit_defs", "nutrition_profile",
        "nutrition_logs", "nutrition_presets", "biometrics", "resolutions",
        "call_prefs", "call_logs", "measurements", "lift_goals", "programs",
        "weekly_targets", "training_setups", "timed", "user_profiles",
    ]
    for tbl in tables:
        try:
            c.execute(f"DELETE FROM {tbl} WHERE owner=?", (owner,))
        except Exception:
            pass
    try:
        c.execute("DELETE FROM user_profiles WHERE device_hash=?", (owner,))
    except Exception:
        pass


def _ensure_seeded(c, profile_id: str, force: bool = False) -> None:
    owner = owner_for(profile_id)
    today = date.today().isoformat()
    c.execute(
        "CREATE TABLE IF NOT EXISTS demo_seed_meta(profile_id TEXT PRIMARY KEY, seeded_day TEXT NOT NULL, updated INTEGER NOT NULL)"
    )
    row = c.execute(
        "SELECT seeded_day FROM demo_seed_meta WHERE profile_id=?", (profile_id,)
    ).fetchone()
    seed_key = f"{today}:v3"
    if not force and row and row[0] == seed_key:
        return

    _wipe_owner(c, owner)
    now = int(time.time())
    meta = PROFILES[profile_id]

    # Display name for topbar pill & greeting
    c.execute(
        "INSERT OR REPLACE INTO user_profiles(owner, display_name, updated) VALUES(?, ?, ?)",
        (owner, meta["name"], now),
    )

    if profile_id == "priya":
        c.execute(
            "INSERT OR REPLACE INTO demo_seed_meta(profile_id, seeded_day, updated) VALUES(?, ?, ?)",
            (profile_id, seed_key, now),
        )
        return

    if profile_id == "arjun":
        # 22 workouts across the last 42 days (not today yet so user can finish Today live!)
        workout_days = [41, 39, 37, 35, 34, 32, 30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10, 8, 6, 4, 2, 1]
        for idx, d_ago in enumerate(workout_days):
            prog = round(idx * 0.75, 1)
            wid = f"demo_arjun_w_{idx:02d}_x9"
            ts = _ts_days_ago(d_ago, 7 if idx % 2 == 0 else 18)
            if idx % 3 == 0:
                exs = [
                    _ex("squat", 3, 8, round(60 + prog, 1), [8, 8, 8], 2),
                    _ex("bench", 3, 8, round(52.5 + prog, 1), [8, 8, 8], 2, "voice" if idx > 15 else "manual"),
                    _ex("row", 3, 10, round(20 + prog * 0.4, 1), [10, 10, 10], 2),
                    _ex("ohp", 2, 8, round(32.5 + prog * 0.5, 1), [8, 8], 2),
                ]
                title, plan = "Full body strength", "w0"
            elif idx % 3 == 1:
                exs = [
                    _ex("dead", 3, 5, round(85 + prog * 1.2, 1), [5, 5, 5], 2),
                    _ex("lat", 3, 10, round(45 + prog * 0.8, 1), [10, 10, 10], 2),
                    _ex("curl", 3, 10, round(12.5 + prog * 0.2, 1), [10, 10, 10], 1, "camera" if idx > 16 else "manual"),
                    _ex("calf", 2, 12, 40.0, [12, 12], 2),
                ]
                title, plan = "Back & biceps", "w4"
            else:
                exs = [
                    _ex("dbench", 3, 8, round(22.5 + prog * 0.4, 1), [8, 8, 8], 2),
                    _ex("lunge", 3, 10, round(15 + prog * 0.3, 1), [10, 10, 10], 2),
                    _ex("side", 3, 12, 10.0, [12, 12, 12], 2),
                    _ex("pushdown", 2, 12, 25.0, [12, 12], 2),
                ]
                title, plan = "Upper body power", "w1"
            payload = _workout_doc(wid, title, plan, exs, 2250, "Steady" if idx % 4 else "Hard", "Strong bar speed and clean reps.")
            c.execute(
                "INSERT INTO training VALUES(?,?,?,?,?,?,?)",
                (wid, owner, ts, ts, 1, 1, payload),
            )

        # Daily check-ins (steady 42-day rhythm + today 4/5 habits + fresh readiness)
        for d_ago in range(1, 35):
            if d_ago % 5 == 0:
                continue
            ds = _day_str(d_ago)
            doc = {
                "day": ds,
                "revision": _rev(f"arjun-ci-{ds}"),
                "readiness": "fresh" if d_ago % 3 != 0 else "steady",
                "rest_day": d_ago in (15, 29),
                "life_status": "resting" if d_ago in (15, 29) else "",
                "habits": ["walk", "mobility", "hydrate", "sleep", "protein"] if d_ago % 2 == 0 else ["walk", "hydrate", "protein"],
                "note": "",
            }
            c.execute("INSERT OR REPLACE INTO daily_checkins VALUES(?,?,?)", (owner, ds, json.dumps(doc)))
        today_ci = {
            "day": today,
            "revision": _rev(f"arjun-ci-{today}"),
            "readiness": "fresh",
            "rest_day": False,
            "life_status": "",
            "habits": ["walk", "mobility", "hydrate", "protein"],
            "note": "Energy feels great for tonight's strength session.",
        }
        c.execute("INSERT OR REPLACE INTO daily_checkins VALUES(?,?,?)", (owner, today, json.dumps(today_ci)))

        # Resolution (Day 42 / 66)
        res_doc = {
            "title": "Build steady strength for 66 days",
            "start_day": _day_str(41),
            "target_days_per_week": 4,
            "cue_anchor": "Right after evening chai at 6:30 PM",
            "obstacle": "work_late",
            "floor_minutes": 10,
            "temptation_bundle": "Favourite cricket podcast during warm-up",
            "active": True,
            "reminder_time": "18:30",
            "timezone_name": "Asia/Kolkata",
            "updated": now,
        }
        c.execute("INSERT OR REPLACE INTO resolutions VALUES(?,?)", (owner, json.dumps(res_doc)))

        # Nutrition Profile + 3 Indian Meals Today (112g protein)
        nut_prof = {
            "targets_enabled": True,
            "height_cm": 176.0,
            "birth_year": 1994,
            "sex": "male",
            "goal": "gain",
            "protein_mode": "strength",
            "diet": "egg",
            "target_kcal": 2450,
            "target_protein_g": 135,
            "bmi_standard": "icmr",
        }
        c.execute("INSERT OR REPLACE INTO nutrition_profile VALUES(?,?)", (owner, json.dumps(nut_prof)))
        arjun_meals = [
            ("a1b2c3d40001", "breakfast", [
                {"food_id": "moong_chilla", "name": "Moong Dal Chilla (2 pcs)", "qty": 2, "unit": "chilla", "oil_level": "light", "kcal": 280, "protein_g": 18, "carbs_g": 36, "fat_g": 6},
                {"food_id": "boiled_egg", "name": "Boiled Whole Eggs", "qty": 3, "unit": "egg", "oil_level": "light", "kcal": 234, "protein_g": 19, "carbs_g": 1.5, "fat_g": 15},
                {"food_id": "curd", "name": "Homemade Dahi / Curd", "qty": 1, "unit": "katori", "oil_level": "light", "kcal": 98, "protein_g": 6, "carbs_g": 7, "fat_g": 5},
            ], "Post-morning walk breakfast"),
            ("a1b2c3d40002", "lunch", [
                {"food_id": "phulka", "name": "Whole Wheat Phulka", "qty": 3, "unit": "piece", "oil_level": "light", "kcal": 255, "protein_g": 9, "carbs_g": 51, "fat_g": 1.5},
                {"food_id": "paneer_bhurji", "name": "Paneer Bhurji (120g)", "qty": 1, "unit": "bowl", "oil_level": "normal", "kcal": 365, "protein_g": 24, "carbs_g": 8, "fat_g": 26},
                {"food_id": "toor_dal", "name": "Toor Dal Tadka", "qty": 1, "unit": "katori", "oil_level": "light", "kcal": 175, "protein_g": 10, "carbs_g": 26, "fat_g": 3},
            ], "Home tiffin lunch"),
            ("a1b2c3d40003", "snack", [
                {"food_id": "whey_scoop", "name": "Whey Protein + Banana", "qty": 1, "unit": "shake", "oil_level": "light", "kcal": 235, "protein_g": 26, "carbs_g": 28, "fat_g": 2},
            ], "Pre-workout shake"),
        ]
        for mid, slot, items, note in arjun_meals:
            _insert_meal(c, owner, mid, today, slot, items, note, now)

        # Wearables biometrics (last 10 days + today)
        for d_ago in range(0, 10):
            ds = _day_str(d_ago)
            bio_doc = {
                "day": ds,
                "source": "health_connect",
                "steps": 8940 - (d_ago * 180 % 1400),
                "sleep_minutes": 445 if d_ago % 3 else 418,
                "resting_hr": 56 + (d_ago % 3),
                "hrv_ms": 64.0 - (d_ago % 4),
                "updated": now - d_ago * 86400,
            }
            c.execute("INSERT OR REPLACE INTO biometrics VALUES(?,?,?)", (owner, ds, json.dumps(bio_doc)))
        # Weight trend measurements (exact measures.Day schema)
        for d_ago, wt in [(35, 75.4), (21, 74.9), (10, 74.5), (1, 74.2)]:
            ds = _day_str(d_ago)
            m_doc = {
                "day": ds,
                "revision": _rev(f"arjun-m-{ds}"),
                "values": {
                    "weight": {"amount": wt, "unit": "kg"},
                    "waist": {"amount": 81.5, "unit": "cm"},
                },
            }
            c.execute("INSERT OR REPLACE INTO measurements VALUES(?,?,?)", (owner, ds, json.dumps(m_doc)))

        # Coach Call Schedule (Strict Spotter)
        call_doc = {
            "enabled": True,
            "cadence": "twice_weekly",
            "days": [1, 4],
            "hour": 9,
            "timezone_name": "Asia/Kolkata",
            "lang": "en-IN",
            "style": "strict",
            "mode": "in_app_voice",
            "first_name": "Arjun",
            "phone_e164": "",
            "pause_on_life_happens": True,
            "skip_if_goal_met": True,
            "consent_given": True,
        }
        c.execute("INSERT OR REPLACE INTO call_prefs VALUES(?,?)", (owner, json.dumps(call_doc)))

    elif profile_id == "meera":
        # 13 home workouts across 28 days INCLUDING 1 finished TODAY -> 100% Sealed Kinetic Pulse!
        workout_days = [27, 25, 22, 20, 18, 15, 13, 10, 8, 6, 3, 2, 0]
        for idx, d_ago in enumerate(workout_days):
            wid = f"demo_meera_w_{idx:02d}_m7"
            ts = _ts_days_ago(d_ago, 7) if d_ago > 0 else now - 1800
            exs = [
                _ex("goblet", 3, 10, round(10 + idx * 0.5, 1), [10, 10, 10], 2),
                _ex("push", 3, 10, 0.0, [10, 10, 10], 2, "camera" if idx > 9 else "manual"),
                _ex("row", 3, 10, round(8 + idx * 0.5, 1), [10, 10, 10], 2),
                _ex("bridge", 2, 12, 0.0, [12, 12], 2),
            ]
            title = "Upper body power" if d_ago == 0 else ("Full body strength" if idx % 2 == 0 else "No equipment")
            payload = _workout_doc(wid, title, "w1", exs, 1680, "Steady", "Crisp morning home session.")
            c.execute("INSERT INTO training VALUES(?,?,?,?,?,?,?)", (wid, owner, ts, ts, 1, 1, payload))

        # Check-ins with 2 Life-Happens protected days (festival + travelling) + Today 5/5 habits!
        for d_ago in range(0, 26):
            ds = _day_str(d_ago)
            if d_ago == 11:
                doc = {"day": ds, "revision": _rev(f"meera-{ds}"), "readiness": "steady", "rest_day": True, "life_status": "festival", "habits": ["walk", "hydrate"], "note": "Family festival day protected."}
            elif d_ago == 5:
                doc = {"day": ds, "revision": _rev(f"meera-{ds}"), "readiness": "tired", "rest_day": True, "life_status": "travelling", "habits": ["walk", "hydrate"], "note": "Work travel to Bengaluru protected."}
            elif d_ago == 0:
                doc = {"day": ds, "revision": _rev(f"meera-{ds}"), "readiness": "fresh", "rest_day": False, "life_status": "", "habits": ["walk", "mobility", "hydrate", "sleep", "protein"], "note": "All 5 habits + morning workout complete!"}
            else:
                doc = {"day": ds, "revision": _rev(f"meera-{ds}"), "readiness": "steady", "rest_day": False, "life_status": "", "habits": ["walk", "hydrate", "sleep", "protein"], "note": ""}
            c.execute("INSERT OR REPLACE INTO daily_checkins VALUES(?,?,?)", (owner, ds, json.dumps(doc)))

        res_doc = {
            "title": "Stay strong and energized at home",
            "start_day": _day_str(27),
            "target_days_per_week": 3,
            "cue_anchor": "Right after morning filter coffee at 7:00 AM",
            "obstacle": "travel",
            "floor_minutes": 10,
            "temptation_bundle": "Acoustic playlist on living-room speaker",
            "active": True,
            "reminder_time": "07:00",
            "timezone_name": "Asia/Kolkata",
            "updated": now,
        }
        c.execute("INSERT OR REPLACE INTO resolutions VALUES(?,?)", (owner, json.dumps(res_doc)))

        nut_prof = {
            "targets_enabled": True,
            "height_cm": 164.0,
            "birth_year": 1996,
            "sex": "female",
            "goal": "maintain",
            "protein_mode": "active",
            "diet": "veg",
            "target_kcal": 1850,
            "target_protein_g": 90,
            "bmi_standard": "icmr",
        }
        c.execute("INSERT OR REPLACE INTO nutrition_profile VALUES(?,?)", (owner, json.dumps(nut_prof)))
        meera_meals = [
            ("b1b2c3d40001", "breakfast", [
                {"food_id": "idli", "name": "Steamed Idli (3 pcs) + Sambar", "qty": 3, "unit": "idli", "oil_level": "light", "kcal": 310, "protein_g": 14, "carbs_g": 58, "fat_g": 3},
                {"food_id": "greek_curd", "name": "Thick Curd + Roasted Chana", "qty": 1, "unit": "bowl", "oil_level": "light", "kcal": 210, "protein_g": 18, "carbs_g": 22, "fat_g": 5},
            ], "South Indian breakfast"),
            ("b1b2c3d40002", "lunch", [
                {"food_id": "matta_rice", "name": "Kerala Matta Rice (Cooked)", "qty": 1, "unit": "katori", "oil_level": "light", "kcal": 215, "protein_g": 5, "carbs_g": 45, "fat_g": 1.5},
                {"food_id": "rajma", "name": "Rajma Masala + Grilled Paneer", "qty": 1, "unit": "bowl", "oil_level": "normal", "kcal": 445, "protein_g": 32, "carbs_g": 38, "fat_g": 18},
                {"food_id": "chaas", "name": "Spiced Chaas / Buttermilk", "qty": 1, "unit": "glass", "oil_level": "light", "kcal": 65, "protein_g": 4, "carbs_g": 6, "fat_g": 2},
            ], "High-protein veg lunch"),
            ("b1b2c3d40003", "snack", [
                {"food_id": "sattu", "name": "Sattu Protein Drink", "qty": 1, "unit": "glass", "oil_level": "light", "kcal": 175, "protein_g": 13, "carbs_g": 26, "fat_g": 2},
            ], "Evening snack"),
        ]
        for mid, slot, items, note in meera_meals:
            _insert_meal(c, owner, mid, today, slot, items, note, now)

        for d_ago in range(0, 7):
            ds = _day_str(d_ago)
            c.execute("INSERT OR REPLACE INTO biometrics VALUES(?,?,?)", (owner, ds, json.dumps({
                "day": ds, "source": "apple_health", "steps": 10240 - d_ago * 210, "sleep_minutes": 468, "resting_hr": 58, "hrv_ms": 68.0, "updated": now - d_ago * 86400
            })))

        call_doc = {
            "enabled": True, "cadence": "twice_weekly", "days": [2, 5], "hour": 8,
            "timezone_name": "Asia/Kolkata", "lang": "ml-IN", "style": "calm",
            "mode": "in_app_voice", "first_name": "Meera", "phone_e164": "",
            "pause_on_life_happens": True, "skip_if_goal_met": True, "consent_given": True,
        }
        c.execute("INSERT OR REPLACE INTO call_prefs VALUES(?,?)", (owner, json.dumps(call_doc)))

    elif profile_id == "rohan":
        # 5 gentle 10-min chair/bodyweight comeback sessions over 10 days
        for idx, d_ago in enumerate([9, 7, 5, 3, 1]):
            wid = f"demo_rohan_w_{idx:02d}_r4"
            ts = _ts_days_ago(d_ago, 8)
            exs = [
                _ex("chair", 2, 8, 0.0, [8, 8], 3),
                _ex("wall", 2, 8, 0.0, [8, 8], 3),
                _ex("march", 2, 10, 0.0, [10, 10], 3),
            ]
            payload = _workout_doc(wid, "Quick reset · 10-min floor", "w5", exs, 620, "Light", "Joints felt comfortable; easy pace.")
            c.execute("INSERT INTO training VALUES(?,?,?,?,?,?,?)", (wid, owner, ts, ts, 1, 1, payload))

        for d_ago in range(0, 8):
            ds = _day_str(d_ago)
            doc = {
                "day": ds,
                "revision": _rev(f"rohan-{ds}"),
                "readiness": "steady" if d_ago > 0 else "tired",
                "rest_day": False,
                "life_status": "",
                "habits": ["walk", "hydrate"] if d_ago == 0 else ["walk", "mobility", "hydrate"],
                "note": "Keeping momentum light and pain-free." if d_ago == 0 else "",
            }
            c.execute("INSERT OR REPLACE INTO daily_checkins VALUES(?,?,?)", (owner, ds, json.dumps(doc)))

        res_doc = {
            "title": "10-min gentle movement anchor",
            "start_day": _day_str(9),
            "target_days_per_week": 3,
            "cue_anchor": "Right after morning tea at 8:00 AM",
            "obstacle": "tired",
            "floor_minutes": 10,
            "temptation_bundle": "Morning news radio",
            "active": True,
            "reminder_time": "08:00",
            "timezone_name": "Asia/Kolkata",
            "updated": now,
        }
        c.execute("INSERT OR REPLACE INTO resolutions VALUES(?,?)", (owner, json.dumps(res_doc)))

        mid = "c1b2c3d40001"
        _insert_meal(c, owner, mid, today, "breakfast", [
            {"food_id": "poha", "name": "Kanda Poha + Peanuts", "qty": 1, "unit": "bowl", "oil_level": "light", "kcal": 270, "protein_g": 7, "carbs_g": 46, "fat_g": 7},
            {"food_id": "boiled_egg", "name": "Boiled Eggs", "qty": 2, "unit": "egg", "oil_level": "light", "kcal": 156, "protein_g": 13, "carbs_g": 1, "fat_g": 10},
            {"food_id": "chaas", "name": "Chaas", "qty": 1, "unit": "glass", "oil_level": "light", "kcal": 60, "protein_g": 4, "carbs_g": 5, "fat_g": 2},
        ], "Light morning breakfast", now)

        c.execute("INSERT OR REPLACE INTO biometrics VALUES(?,?,?)", (owner, today, json.dumps({
            "day": today, "source": "health_connect", "steps": 6120, "sleep_minutes": 405, "resting_hr": 64, "hrv_ms": 51.0, "updated": now
        })))

        call_doc = {
            "enabled": True, "cadence": "twice_weekly", "days": [0, 3], "hour": 8,
            "timezone_name": "Asia/Kolkata", "lang": "hi-IN", "style": "calm",
            "mode": "in_app_voice", "first_name": "Rohan", "phone_e164": "",
            "pause_on_life_happens": True, "skip_if_goal_met": True, "consent_given": True,
        }
        c.execute("INSERT OR REPLACE INTO call_prefs VALUES(?,?)", (owner, json.dumps(call_doc)))

    c.execute(
        "INSERT OR REPLACE INTO demo_seed_meta(profile_id, seeded_day, updated) VALUES(?, ?, ?)",
        (profile_id, seed_key, now),
    )


class DemoSwitchReq(BaseModel):
    profile: str


class DemoResetReq(BaseModel):
    profile: str | None = None


def mount(app, db):
    @app.get("/api/demo-users")
    def list_demo_accounts(request: Request):
        active = request.cookies.get("gf_demo")
        if active not in PROFILES:
            active = None
        return {
            "active": active,
            "accounts": list(PROFILES.values()),
        }

    @app.post("/api/demo-users/switch")
    def switch_demo(req: DemoSwitchReq, request: Request, response: Response):
        pid = (req.profile or "").strip().lower()
        if pid not in PROFILES:
            raise HTTPException(404, "Unknown demo profile.")
        with db() as c:
            _ensure_seeded(c, pid, force=False)
        secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
        response.set_cookie(
            "gf_demo",
            pid,
            max_age=86400 * 7,
            httponly=True,
            samesite="lax",
            path="/",
            secure=secure,
        )
        return {"ok": True, "active": pid, "account": PROFILES[pid]}

    @app.post("/api/demo-users/reset")
    def reset_demo(req: DemoResetReq, request: Request):
        pid = (req.profile or request.cookies.get("gf_demo") or "").strip().lower()
        if pid not in PROFILES:
            raise HTTPException(400, "Choose a demo account to reset.")
        with db() as c:
            _ensure_seeded(c, pid, force=True)
        return {"ok": True, "reset": pid, "account": PROFILES[pid]}

    @app.post("/api/demo-users/exit")
    def exit_demo(response: Response):
        response.delete_cookie("gf_demo", path="/", samesite="lax")
        return {"ok": True, "active": None}
