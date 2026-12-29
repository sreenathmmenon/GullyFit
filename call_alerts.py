"""Opt-in Coach Check-In Calls powered by Sarvam Samvaad (Instant Outbound Voice Agents API)
with an immediate zero-telephony In-App Coach Voice Call fallback.

Privacy & anti-spam invariants:
- Strictly opt-in (enabled=False by default; explicit consent required for PSTN phone calls).
- Daytime quiet-hours window enforced (08:00 to 21:00 local).
- Hard rate caps: max 2 scheduled calls / 7 days, max 1 manual test call / 24 hours.
- Automatic suppression when Life Happens (Recovering / Travelling / Festival / Resting) is active
  or when weekly goal is already met (configurable).
- Outbound payloads NEVER include body measurements, weight, waist, calories, or private notes.
- All call preferences and logs are wiped completely by DELETE /api/personal.
"""

from __future__ import annotations

from zoneinfo import ZoneInfo
import hmac
import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import uuid4

from fastapi import HTTPException, Request, Response
from pydantic import Field, StrictBool, model_validator

import habits
import resolutions
from training import Model

Cadence = Literal["off", "weekly", "twice_weekly", "biweekly"]
CallMode = Literal["in_app_voice", "samvaad_phone"]
CoachStyle = Literal["calm", "strict", "energetic"]
Weekday = Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
E164_RE = re.compile(r"^\+[1-9][0-9]{7,14}$")
DAY_TO_ICAL = {
    "Mon": "MO",
    "Tue": "TU",
    "Wed": "WE",
    "Thu": "TH",
    "Fri": "FR",
    "Sat": "SA",
    "Sun": "SU",
}
DAY_TO_PY = {"Mon": 0, "Tue": 1, "Wed": 2, "Thu": 3, "Fri": 4, "Sat": 5, "Sun": 6}


class CallPrefs(Model):
    timezone_name: str = Field(default="Asia/Kolkata", max_length=64)
    enabled: StrictBool = False
    mode: CallMode = "in_app_voice"
    cadence: Cadence = "weekly"
    days: list[Weekday] = Field(default_factory=lambda: ["Sun"], min_length=1, max_length=2)
    preferred_hour: int = Field(default=19, ge=8, le=21, strict=True)
    first_name: str = Field(default="", max_length=40)
    phone_e164: str = Field(default="", max_length=20)
    language: str = Field(default="en-IN", max_length=12)
    coach_style: CoachStyle = "calm"
    skip_if_goal_met: StrictBool = True
    pause_on_life_happens: StrictBool = True
    consent_given: StrictBool = False

    @model_validator(mode="after")
    def validate_phone_and_cadence(self):
        tz_aliases = {"Asia/Calcutta": "Asia/Kolkata"}
        self.timezone_name = tz_aliases.get(self.timezone_name, self.timezone_name)
        try:
            ZoneInfo(self.timezone_name)
        except (ValueError, KeyError):
            self.timezone_name = "Asia/Kolkata"
        if self.language not in PROMPTS:
            raise ValueError("Select a supported coaching language.")
        cleaned = re.sub(r"[\s\-()]+", "", self.phone_e164 or "")
        self.phone_e164 = cleaned
        if cleaned and not E164_RE.match(cleaned):
            raise ValueError("Enter phone number in international format, e.g. +919876543210.")
        if self.enabled and self.mode == "samvaad_phone":
            if not cleaned:
                raise ValueError("Phone number in E.164 format (+91...) is required for phone calls.")
            if not self.consent_given:
                raise ValueError("Explicit opt-in consent is required before enabling phone check-in calls.")
        if self.cadence == "twice_weekly" and len(set(self.days)) < 2:
            self.days = ["Wed", "Sun"]
        elif self.cadence in ("weekly", "biweekly") and len(self.days) > 1:
            self.days = [self.days[0]]
        return self


class InAppCheckinComplete(Model):
    outcome: Literal["fresh", "light_day", "floor_rescue", "rest_day", "steady"] = "steady"
    note: str = Field(default="", max_length=160)


class SamvaadWebhook(Model):
    call_id: str = Field(default="", max_length=80)
    reference_id: str = Field(min_length=4, max_length=80)
    status: str = Field(default="completed", max_length=40)
    duration_seconds: int = Field(default=0, ge=0, le=1800)
    readiness: Literal["", "fresh", "steady", "tired", "sore"] = ""
    summary: str = Field(default="", max_length=240)


def samvaad_config() -> dict | None:
    keys = (
        "GF_SAMVAAD_API_KEY",
        "GF_SAMVAAD_ORG_ID",
        "GF_SAMVAAD_WORKSPACE_ID",
        "GF_SAMVAAD_APP_ID",
        "GF_SAMVAAD_CONNECTION_ID",
        "GF_SAMVAAD_FROM_NUMBER",
    )
    vals = {k: (os.getenv(k) or "").strip() for k in keys}
    if all(vals.values()):
        return {
            "api_key": vals["GF_SAMVAAD_API_KEY"],
            "org_id": vals["GF_SAMVAAD_ORG_ID"],
            "workspace_id": vals["GF_SAMVAAD_WORKSPACE_ID"],
            "app_id": vals["GF_SAMVAAD_APP_ID"],
            "app_version": int(os.getenv("GF_SAMVAAD_APP_VERSION") or "1"),
            "connection_id": vals["GF_SAMVAAD_CONNECTION_ID"],
            "from_number": vals["GF_SAMVAAD_FROM_NUMBER"],
            "webhook_url": (os.getenv("GF_SAMVAAD_WEBHOOK_URL") or "").strip(),
        }
    return None


PROMPTS = {
    "en-IN": "How do you feel today?",
    "hi-IN": "नमस्ते। इस सप्ताह आपका लक्ष्य {target} दिन है। आपने {days} दिन अभ्यास किया। आज कैसा लग रहा है? अभ्यास करें या आराम करें?",
    "ta-IN": "வணக்கம். இந்த வார இலக்கு {target} நாட்கள். நீங்கள் {days} நாட்கள் பயிற்சி செய்தீர்கள். இன்று எப்படி உணர்கிறீர்கள்? பயிற்சியா ஓய்வா?",
    "te-IN": "నమస్కారం. ఈ వారం లక్ష్యం {target} రోజులు. మీరు {days} రోజులు వ్యాయామం చేశారు. ఈ రోజు ఎలా ఉన్నారు? వ్యాయామమా, విశ్రాంతా?",
    "ml-IN": "നമസ്കാരം. ഈ ആഴ്ചയിലെ ലക്ഷ്യം {target} ദിവസം. നിങ്ങൾ {days} ദിവസം പരിശീലിച്ചു. ഇന്ന് എങ്ങനെയുണ്ട്? പരിശീലിക്കണോ വിശ്രമിക്കണോ?",
    "kn-IN": "ನಮಸ್ಕಾರ. ಈ ವಾರದ ಗುರಿ {target} ದಿನ. ನೀವು {days} ದಿನ ವ್ಯಾಯಾಮ ಮಾಡಿದ್ದೀರಿ. ಇಂದು ಹೇಗಿದ್ದೀರಿ? ವ್ಯಾಯಾಮ ಅಥವಾ ವಿಶ್ರಾಂತಿ?",
    "mr-IN": "नमस्कार. या आठवड्याचे ध्येय {target} दिवस आहे. तुम्ही {days} दिवस व्यायाम केला. आज कसे वाटते? व्यायाम की विश्रांती?",
    "bn-IN": "নমস্কার। এই সপ্তাহের লক্ষ্য {target} দিন। আপনি {days} দিন ব্যায়াম করেছেন। আজ কেমন লাগছে? ব্যায়াম নাকি বিশ্রাম?",
    "gu-IN": "નમસ્તે. આ અઠવાડિયાનું લક્ષ્ય {target} દિવસ છે. તમે {days} દિવસ કસરત કરી. આજે કેવું લાગે છે? કસરત કે આરામ?",
    "pa-IN": "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ। ਇਸ ਹਫ਼ਤੇ ਦਾ ਟੀਚਾ {target} ਦਿਨ ਹੈ। ਤੁਸੀਂ {days} ਦਿਨ ਕਸਰਤ ਕੀਤੀ। ਅੱਜ ਕਿਵੇਂ ਮਹਿਸੂਸ ਕਰ ਰਹੇ ਹੋ? ਕਸਰਤ ਜਾਂ ਆਰਾਮ?",
    "od-IN": "ନମସ୍କାର। ଏହି ସପ୍ତାହର ଲକ୍ଷ୍ୟ {target} ଦିନ। ଆପଣ {days} ଦିନ ବ୍ୟାୟାମ କରିଛନ୍ତି। ଆଜି କେମିତି ଲାଗୁଛି? ବ୍ୟାୟାମ ନା ବିଶ୍ରାମ?",
}


def local_now(prefs, instant=None):
    return (instant or datetime.now(timezone.utc)).astimezone(ZoneInfo(prefs.get("timezone_name", "Asia/Kolkata")))


def default_prefs() -> dict:
    return CallPrefs().model_dump()


def read_prefs(c, owner: str) -> dict:
    row = c.execute("SELECT data FROM call_prefs WHERE owner=?", (owner,)).fetchone()
    if not row:
        return default_prefs()
    merged = {**default_prefs(), **json.loads(row[0])}
    return merged


def write_prefs(c, owner: str, prefs: CallPrefs) -> dict:
    doc = {**prefs.model_dump(), "updated": int(time.time())}
    if prefs.consent_given and not doc.get("consent_at"):
        doc["consent_at"] = int(time.time())
    c.execute(
        "INSERT OR REPLACE INTO call_prefs(owner, data) VALUES(?, ?)",
        (owner, json.dumps(doc)),
    )
    return doc


def read_logs(c, owner: str, limit: int = 12) -> list[dict]:
    rows = c.execute(
        "SELECT id, created, kind, status, summary, meta FROM call_logs WHERE owner=? ORDER BY created DESC LIMIT ?",
        (owner, limit),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "created": r["created"],
            "kind": r["kind"],
            "status": r["status"],
            "summary": r["summary"],
            "meta": json.loads(r["meta"] or "{}"),
        }
        for r in rows
    ]


def log_call(c, owner: str, kind: str, status: str, summary: str, meta: dict | None = None) -> dict:
    cid = str(uuid4())
    ts = int(time.time())
    payload = meta or {}
    c.execute(
        "INSERT INTO call_logs(id, owner, created, kind, status, summary, meta) VALUES(?,?,?,?,?,?,?)",
        (cid, owner, ts, kind, status, summary[:240], json.dumps(payload)),
    )
    return {"id": cid, "created": ts, "kind": kind, "status": status, "summary": summary, "meta": payload}


def build_safe_call_brief(c, owner: str, prefs: dict, today_iso: str | None = None) -> dict:
    """Strictly bounded privacy-safe brief for outbound voice check-ins.
    Never exposes body measurements, weight, waist, calories, or raw personal notes."""
    brief = resolutions.build_weekly_brief(c, owner, today_iso=today_iso or local_now(prefs).date().isoformat())
    res = resolutions.read(c, owner)
    first = (prefs.get("first_name") or "").strip() or "Friend"
    greeting = f"Hi {first}." if prefs.get("language", "en-IN").startswith("en") else f"Namaste {first}."
    sessions = brief["training_days"]
    target = brief["target_days"]
    floor_m = res.get("floor_minutes", 10) if res and res.get("active") else 10
    style = prefs.get("coach_style") or "calm"
    if style == "strict":
        if sessions >= target:
            spoken = (
                f"{greeting} {sessions} of {target} days locked in with {brief['total_sets']} confirmed sets. "
                f"Solid discipline. Next week we add weight or reps cleanly. Ready to push?"
            )
        elif sessions > 0:
            spoken = (
                f"{greeting} {sessions} of {target} days done so far. No excuses: lock in one focused "
                f"{floor_m}-minute session tomorrow and finish the week strong."
            )
        else:
            spoken = (
                f"{greeting} Zero sessions logged this week so far. Stop waiting for a perfect hour: "
                f"commit to a {floor_m}-minute session today and get on the board."
            )
    elif style == "energetic":
        if sessions >= target:
            spoken = (
                f"{greeting} Boom! {sessions} of {target} days crushed with {brief['total_sets']} sets on the board. "
                f"Momentum is flying! How are you feeling for next week?"
            )
        elif sessions > 0:
            spoken = (
                f"{greeting} Great energy with {sessions} of {target} days logged! "
                f"Let's grab a quick {floor_m}-minute session tomorrow and close out the week!"
            )
        else:
            spoken = (
                f"{greeting} Fresh start today! Jump into a quick {floor_m}-minute session right now "
                f"and spark your 66-day momentum!"
            )
    elif sessions >= target:
        spoken = (
            f"{greeting} You completed {sessions} of {target} target days this week "
            f"with {brief['total_sets']} confirmed sets. Great steady rhythm. How is your body feeling for next week?"
        )
    elif sessions > 0:
        spoken = (
            f"{greeting} You logged {sessions} of {target} days this week. "
            f"Consistent effort matters more than perfection. Want to lock in a calm {floor_m}-minute Floor Rescue tomorrow?"
        )
    else:
        spoken = (
            f"{greeting} Busy week so far, and that is completely okay. "
            f"Even a 2-minute micro-win or a {floor_m}-minute chair or bodyweight session restarts your rhythm cleanly. How are you feeling today?"
        )
    language = prefs.get("language", "en-IN")
    if language != "en-IN" and language in PROMPTS:
        spoken = PROMPTS[language].format(target=target, days=sessions)
    return {
        "first_name": first,
        "language": prefs.get("language", "en-IN"),
        "coach_style": style,
        "sessions_7d": brief["sessions"],
        "training_days": sessions,
        "target_days": target,
        "total_sets_7d": brief["total_sets"],
        "floor_minutes": floor_m,
        "resolution_title": res["title"] if res and res.get("active") else "",
        "spoken_prompt": spoken,
        "privacy_excluded": ["measurements", "weight", "waist", "nutrition", "notes"],
    }


def next_scheduled_label(prefs: dict) -> str:
    if not prefs.get("enabled") or prefs.get("cadence") == "off":
        return "Paused"
    days = prefs.get("days") or ["Sun"]
    hr = int(prefs.get("preferred_hour") or 19)
    ampm = f"{hr - 12}:00 PM" if hr > 12 else ("12:00 PM" if hr == 12 else f"{hr}:00 AM")
    cadence_map = {
        "weekly": f"Every {days[0]} at {ampm}",
        "twice_weekly": f"Every {' & '.join(days[:2])} at {ampm}",
        "biweekly": f"Every 2nd {days[0]} at {ampm}",
    }
    return cadence_map.get(prefs["cadence"], f"Every {days[0]} at {ampm}")


def suppression_reason(
    c,
    owner: str,
    prefs: dict,
    *,
    manual_test: bool = False,
    now_dt: datetime | None = None,
) -> str | None:
    now_dt = local_now(prefs, now_dt)
    now_ts = int(now_dt.timestamp())
    today = now_dt.date().isoformat()
    logs = c.execute(
        "SELECT kind, status, created FROM call_logs WHERE owner=? AND created>? AND kind IN ('samvaad_test','samvaad_scheduled') ORDER BY created DESC",
        (owner, now_ts - 14 * 86400),
    ).fetchall()

    if manual_test:
        recent_tests = [
            x
            for x in logs
            if x["kind"] == "samvaad_test"
            and x["status"] in ("queued", "completed")
            and (now_ts - x["created"]) < 86400
        ]
        if recent_tests:
            return "Daily test call limit reached (max 1 phone test call per 24 hours)."
        return None

    if not prefs.get("enabled") or prefs.get("cadence") == "off":
        return "Check-in calls are currently turned off."

    if not (8 <= now_dt.hour <= 21):
        return "Quiet hours active (calls only run between 08:00 and 21:00)."

    if now_dt.weekday() not in [DAY_TO_PY[d] for d in prefs["days"]] or now_dt.hour != prefs["preferred_hour"]:
        return "Outside your selected weekday and hour."

    if prefs.get("pause_on_life_happens", True):
        ch = next((x for x in habits.read_checkins(c, owner) if x["day"] == today), None)
        if ch and (ch.get("rest_day") or ch.get("life_status")):
            status_lbl = ch.get("life_status") or "resting"
            return f"Auto-paused because Life Happens ({status_lbl}) is active today."

    if prefs.get("skip_if_goal_met", True):
        brief = resolutions.build_weekly_brief(c, owner, today_iso=today)
        if brief["training_days"] >= brief["target_days"]:
            return "Weekly training goal already met. Skipping nudge call."

    sched_7d = [
        x
        for x in logs
        if x["kind"] == "samvaad_scheduled"
        and x["status"] in ("queued", "completed")
        and (now_ts - x["created"]) < 7 * 86400
    ]
    if len(sched_7d) >= 2:
        return "Weekly anti-spam cap reached (max 2 scheduled calls per 7 days)."

    min_gap_days = {"weekly": 6, "twice_weekly": 2, "biweekly": 13}.get(prefs["cadence"], 6)
    recent = next((x for x in logs if x["kind"] == "samvaad_scheduled" and x["status"] in ("queued", "completed")), None)
    if recent and now_ts - recent["created"] < min_gap_days * 86400:
        return f"Cadence interval active (next {prefs['cadence'].replace('_', ' ')} window not reached yet)."

    return None


def trigger_samvaad_call(
    c,
    owner: str,
    *,
    manual_test: bool = False,
    http_post=None,
    prepare_only=False,
    now_dt: datetime | None = None,
) -> dict:
    prefs = read_prefs(c, owner)
    reason = suppression_reason(c, owner, prefs, manual_test=manual_test, now_dt=now_dt)
    if reason:
        return {"ok": False, "suppressed": True, "reason": reason}

    brief = build_safe_call_brief(c, owner, prefs, local_now(prefs, now_dt).date().isoformat())
    cfg = samvaad_config()
    if prefs.get("mode") != "samvaad_phone" or not cfg:
        entry = log_call(
            c,
            owner,
            "in_app_checkin",
            "ready",
            brief["spoken_prompt"],
            {"mode": "in_app_voice", "sessions_7d": brief["sessions_7d"]},
        )
        return {
            "ok": True,
            "mode": "in_app_voice",
            "samvaad_ready": bool(cfg),
            "brief": brief,
            "log": entry,
        }

    if not prefs.get("phone_e164") or not prefs.get("consent_given"):
        raise HTTPException(422, "Save a valid E.164 phone number and opt-in consent first.")

    ref_id = str(uuid4())
    url = (
        f"https://apps.sarvam.ai/api/outbounds/v1/orgs/{cfg['org_id']}"
        f"/workspaces/{cfg['workspace_id']}/outbounds"
    )
    body: dict = {
        "app_config": {
            "app_id": cfg["app_id"],
            "app_version": cfg["app_version"],
            "connection_config": {
                "connection_id": cfg["connection_id"],
                "agent_phone_number": cfg["from_number"],
            },
        },
        "user_config": {
            "user_phone_number": prefs["phone_e164"],
            "initial_variables": {
                "first_name": brief["first_name"],
                "language": brief["language"],
                "sessions_7d": brief["sessions_7d"],
                "target_days": brief["target_days"],
                "floor_minutes": brief["floor_minutes"],
                "spoken_prompt": brief["spoken_prompt"],
            },
        },
    }
    if cfg.get("webhook_url"):
        body["webhook_config"] = {
            "url": cfg["webhook_url"],
            "meta": {"reference_id": ref_id, "owner_ref": owner[:16]},
        }

    kind = "samvaad_test" if manual_test else "samvaad_scheduled"
    if prepare_only:
        return url, body, cfg["api_key"], ref_id, brief["language"]
    try:
        resp_data = _post(url, body, cfg["api_key"], http_post)
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        log_call(c, owner, kind, "failed", f"Samvaad outbound request failed: {exc}", {"reference_id": ref_id})
        raise HTTPException(502, "Could not reach Sarvam Samvaad right now. In-app check-in remains available.") from None

    entry = log_call(
        c,
        owner,
        kind,
        "queued",
        f"Sarvam Samvaad check-in call queued ({brief['language']}).",
        {"reference_id": ref_id, "provider_response": resp_data},
    )
    return {"ok": True, "mode": "samvaad_phone", "samvaad_ready": True, "brief": brief, "log": entry}


def _post(url, body, key, http_post=None):
    if http_post is not None:
        resp_data = http_post(url, body, key)
    else:
        req = urllib.request.Request(
            url,
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "X-API-Key": key,
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            resp_data = json.loads(resp.read().decode("utf-8") or "{}")
    return resp_data


def dispatch_due(db, *, now_dt=None, http_post=None):
    """One cron pass. Commit a unique claim before making any network request.
    Ambiguous failures are never retried in the same window.
    """
    if os.getenv("GF_ENABLE_CALL_SCHEDULER") != "1" or not samvaad_config():
        return 0
    with db() as c:
        owners = [r[0] for r in c.execute("SELECT owner FROM call_prefs")]
        c.execute("INSERT OR REPLACE INTO call_worker VALUES(1,?)", (int(time.time()),))
        c.execute("DELETE FROM call_slots WHERE created<?", (int(time.time()) - 35 * 86400,))
    queued = 0
    for owner in owners:
        with db() as c:
            prefs = read_prefs(c, owner)
            if not (prefs.get("enabled") and prefs.get("consent_given") and prefs.get("phone_e164")
                    and prefs["mode"] == "samvaad_phone"):
                continue
            now = local_now(prefs, now_dt)
            prepared = trigger_samvaad_call(c, owner, now_dt=now, prepare_only=True)
            if not isinstance(prepared, tuple):
                continue
            slot = now.date().isoformat()
            if not c.execute("INSERT OR IGNORE INTO call_slots VALUES(?,?,?)",
                             (owner, slot, int(time.time()))).rowcount:
                continue
        url, payload, key, ref, language = prepared
        try:
            _post(url, payload, key, http_post)
            status = "queued"
            queued += 1
        except (OSError, ValueError):
            status = "failed"
        with db() as c:
            if c.execute("SELECT 1 FROM call_slots WHERE owner=? AND slot=?", (owner, slot)).fetchone():
                log_call(c, owner, "samvaad_scheduled", status,
                         f"Scheduled check-in {status} ({language}).", {"reference_id": ref})
    return queued


def worker_ready(c):
    row = c.execute("SELECT beat FROM call_worker WHERE id=1").fetchone()
    return bool(row and 0 <= time.time() - row[0] < 600 and samvaad_config())


def build_calls_ics(prefs: dict) -> str:
    days = [DAY_TO_ICAL[d] for d in (prefs.get("days") or ["Sun"]) if d in DAY_TO_ICAL] or ["SU"]
    interval = 2 if prefs.get("cadence") == "biweekly" else 1
    hr = int(prefs.get("preferred_hour") or 19)
    now = local_now(prefs)
    start = now.replace(hour=hr, minute=0, second=0, microsecond=0)
    while start < now or list(DAY_TO_ICAL.values())[start.weekday()] not in days:
        start += timedelta(days=1)
    start_day = start.strftime("%Y%m%d")
    zone = prefs.get("timezone_name", "Asia/Kolkata")
    return "\r\n".join(
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//GullyFit//Coach Check-In Call//EN",
            "BEGIN:VEVENT",
            f"UID:gullyfit-call-{start_day}@local",
            f"DTSTART;TZID={zone}:{start_day}T{hr:02d}0000",
            f"DTEND;TZID={zone}:{start_day}T{hr:02d}0500",
            f"RRULE:FREQ=WEEKLY;INTERVAL={interval};BYDAY={','.join(days)}",
            "SUMMARY:GullyFit Coach Progress Check-In Call",
            "DESCRIPTION:2-minute calm check-in on your weekly rhythm, joint comfort, and next week's plan.",
            "END:VEVENT",
            "END:VCALENDAR",
        ]
    )


def mount(app, db):
    with db() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS call_worker(id INTEGER PRIMARY KEY, beat INTEGER);
            CREATE TABLE IF NOT EXISTS call_slots(owner TEXT, slot TEXT, created INTEGER, PRIMARY KEY(owner,slot));
            CREATE TABLE IF NOT EXISTS call_prefs(owner TEXT PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS call_logs(
                id TEXT PRIMARY KEY,
                owner TEXT NOT NULL,
                created INTEGER NOT NULL,
                kind TEXT NOT NULL,
                status TEXT NOT NULL,
                summary TEXT NOT NULL,
                meta TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS call_logs_owner ON call_logs(owner, created);
            """
        )

    @app.get("/api/calls/state")
    def get_calls_state(request: Request, language: str = "en-IN"):
        with db() as c:
            prefs = read_prefs(c, request.state.me)
            if "updated" not in prefs and language in PROMPTS:
                prefs["language"] = language
            brief = build_safe_call_brief(c, request.state.me, prefs)
            return {
                "prefs": prefs,
                "scheduler_ready": worker_ready(c),
                "samvaad_ready": bool(samvaad_config()),
                "next_scheduled": next_scheduled_label(prefs),
                "suppression_reason": suppression_reason(c, request.state.me, prefs),
                "safe_brief": brief,
                "logs": read_logs(c, request.state.me, limit=12),
            }

    @app.put("/api/calls/prefs")
    def save_calls_prefs(p: CallPrefs, request: Request):
        with db() as c:
            saved = write_prefs(c, request.state.me, p)
            return {
                "prefs": saved,
                "scheduler_ready": worker_ready(c),
                "samvaad_ready": bool(samvaad_config()),
                "next_scheduled": next_scheduled_label(saved),
                "suppression_reason": suppression_reason(c, request.state.me, saved),
            }

    @app.post("/api/calls/test")
    def trigger_test_call(request: Request):
        with db() as c:
            return trigger_samvaad_call(c, request.state.me, manual_test=True)

    @app.post("/api/calls/in-app-complete")
    def complete_in_app(body: InAppCheckinComplete, request: Request):
        me = request.state.me
        labels = {
            "fresh": "Ready to train (Fresh)",
            "steady": "Steady rhythm confirmed",
            "light_day": "Switched to light recovery day",
            "floor_rescue": "Accepted Minimum Viable Floor Rescue",
            "rest_day": "Protected rest day selected",
        }
        with db() as c:
            today = local_now(read_prefs(c, me)).date().isoformat()
            entry = log_call(
                c,
                me,
                "in_app_checkin",
                "completed",
                labels[body.outcome] + (f" · {body.note}" if body.note else ""),
                {"outcome": body.outcome},
            )
            # Optionally record today's readiness/rest status cleanly without inventing workouts
            existing = next((x for x in habits.read_checkins(c, me) if x["day"] == today), None)
            rest_day = body.outcome == "rest_day"
            readiness = {"fresh": "fresh", "light_day": "tired", "rest_day": ""}.get(body.outcome, "steady")
            life_status = "resting" if rest_day else ""
            habits.write_checkin(
                c,
                me,
                habits.CheckIn(
                    day=today,
                    revision=uuid4().hex,
                    readiness=readiness,
                    rest_day=rest_day,
                    life_status=life_status,
                    habits=existing.get("habits", []) if existing else [],
                    note=existing.get("note", "") if existing else "",
                ),
            )
        return {"ok": True, "log": entry}

    @app.get("/api/calls/ics")
    def download_calls_ics(request: Request):
        with db() as c:
            prefs = read_prefs(c, request.state.me)
        return Response(
            build_calls_ics(prefs),
            media_type="text/calendar",
            headers={"Content-Disposition": 'attachment; filename="gullyfit-checkin-calls.ics"'},
        )

    @app.post("/api/calls/webhook")
    def samvaad_webhook(payload: SamvaadWebhook, request: Request):
        expected = (os.getenv("GF_SAMVAAD_WEBHOOK_SECRET") or "").strip()
        got = (request.headers.get("X-GullyFit-Call-Secret") or "").strip()
        if not expected or not got or not hmac.compare_digest(expected, got):
            raise HTTPException(401, "Invalid webhook signature.")
        with db() as c:
            row = c.execute(
                "SELECT owner FROM call_logs WHERE json_extract(meta, '$.reference_id')=? "
                "AND kind IN ('samvaad_scheduled', 'samvaad_test') ORDER BY created DESC LIMIT 1",
                (payload.reference_id,),
            ).fetchone()
            if not row:
                raise HTTPException(404, "Call reference not found.")
            owner = row["owner"]
            entry = log_call(
                c,
                owner,
                "samvaad_webhook",
                payload.status,
                payload.summary or f"Call {payload.status} ({payload.duration_seconds}s)",
                {
                    "reference_id": payload.reference_id,
                    "call_id": payload.call_id,
                    "duration_seconds": payload.duration_seconds,
                    "readiness": payload.readiness,
                },
            )
        return {"ok": True, "log": entry}


if __name__ == "__main__":
    from server import db
    dispatch_due(db)
