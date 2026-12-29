"""Local-first wearable & tracker integrations (Apple Health XML/ZIP, iOS Shortcuts bridge,
Garmin/Strava/Polar .GPX/.TCX/.FIT activity importers) and daily recovery biometrics.

Stored privately per profile. Never transmitted to external AI providers."""

from __future__ import annotations

import hashlib
import io
import json
import math
import secrets
import struct
import time
import zipfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import uuid4
import xml.etree.ElementTree as ET

from fastapi import File, Form, HTTPException, Request, UploadFile
from pydantic import Field, model_validator

import measures
import timed
from training import Model

LIMIT = 3650
Token = Annotated[str, Field(pattern=r"^[0-9a-f]{32}$")]
Source = Literal[
    "apple_health",
    "apple_watch",
    "health_connect",
    "samsung_health",
    "galaxy_watch",
    "pixel_watch",
    "fitbit",
    "whoop",
    "oura",
    "zepp",
    "shortcuts",
    "garmin",
    "coros",
    "wahoo",
    "strava",
    "polar",
    "ble",
    "manual",
]

APPLE_WORKOUT_MAP = {
    "HKWorkoutActivityTypeRunning": "run",
    "HKWorkoutActivityTypeWalking": "walk",
    "HKWorkoutActivityTypeHiking": "walk",
    "HKWorkoutActivityTypeCycling": "cycle",
    "HKWorkoutActivityTypeSwimming": "swim",
    "HKWorkoutActivityTypeRowing": "row",
    "HKWorkoutActivityTypeHighIntensityIntervalTraining": "interval",
    "HKWorkoutActivityTypeCoreTraining": "plank",
}

FIT_SPORT_MAP = {
    1: "run",
    2: "cycle",
    5: "swim",
    11: "walk",
    15: "row",
    17: "walk",
    62: "interval",
}


class BiometricDay(Model):
    day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    steps: int | None = Field(default=None, ge=0, le=200000)
    active_minutes: int | None = Field(default=None, ge=0, le=1440)
    sleep_minutes: int | None = Field(default=None, ge=0, le=1440)
    resting_hr: int | None = Field(default=None, ge=25, le=220)
    hrv_ms: float | None = Field(default=None, ge=1.0, le=300.0)
    avg_workout_hr: int | None = Field(default=None, ge=30, le=240)
    source: Source = "manual"

    @model_validator(mode="after")
    def check_day(self):
        d = date.fromisoformat(self.day)
        if d.year < 1970 or d > datetime.now(timezone.utc).date() + timedelta(days=1):
            raise ValueError("Choose a valid date.")
        return self


class ShortcutsPayload(Model):
    day: str | None = Field(default=None, pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    steps: int | None = Field(default=None, ge=0, le=200000)
    active_minutes: int | None = Field(default=None, ge=0, le=1440)
    sleep_minutes: int | None = Field(default=None, ge=0, le=1440)
    resting_hr: int | None = Field(default=None, ge=25, le=220)
    hrv_ms: float | None = Field(default=None, ge=1.0, le=300.0)
    avg_workout_hr: int | None = Field(default=None, ge=30, le=240)
    weight_kg: float | None = Field(default=None, ge=20.0, le=400.0)
    source: Source = "shortcuts"


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


def _parse_iso_dt(raw: str) -> datetime | None:
    if not raw:
        return None
    s = raw.strip().replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        for fmt in ("%Y-%m-%d %H:%M:%S %z", "%Y-%m-%d %H:%M:%S"):
            try:
                return datetime.strptime(s, fmt)
            except ValueError:
                pass
    return None


def _import_key(start, raw, offset=0):
    # Keep a stable identifier without retaining routes or source timestamps.
    stamp = (start.astimezone(timezone.utc) if start.tzinfo else start).isoformat() if start else None
    key = stamp or f"{hashlib.sha256(raw).hexdigest()}-{offset}"
    return hashlib.sha256(key.encode()).hexdigest()


def parse_gpx(raw_bytes: bytes, filename: str = "activity.gpx") -> dict:
    """Parse a GPX file (Strava, Garmin, Polar, Apple Watch) into timed activity + optional HR."""
    root = ET.fromstring(raw_bytes)
    points = []
    hrs = []
    name = filename.rsplit(".", 1)[0][:55] or "Outdoor session"
    for el in root.iter():
        tag = el.tag.split("}")[-1]
        if tag == "name" and el.text and el.text.strip():
            name = el.text.strip()[:55]
        elif tag == "trkpt":
            try:
                lat = float(el.attrib["lat"])
                lon = float(el.attrib["lon"])
            except (KeyError, ValueError):
                continue
            dt = None
            for child in el.iter():
                ctag = child.tag.split("}")[-1].lower()
                if ctag == "time" and child.text:
                    dt = _parse_iso_dt(child.text)
                elif ctag in ("hr", "heartrate") and child.text:
                    try:
                        v = int(float(child.text.strip()))
                        if 30 <= v <= 240:
                            hrs.append(v)
                    except ValueError:
                        pass
            points.append((lat, lon, dt))
    if len(points) < 2:
        raise ValueError("GPX file has fewer than two track points.")
    dist = 0.0
    for (a1, o1, _), (a2, o2, _) in zip(points, points[1:]):
        dist += _haversine_m(a1, o1, a2, o2)
    times = [p[2] for p in points if p[2] is not None]
    seconds = max(1, int((times[-1] - times[0]).total_seconds())) if len(times) >= 2 else 60
    day = times[0].date().isoformat() if times else date.today().isoformat()
    speed_mps = dist / max(1, seconds)
    kind = "cycle" if speed_mps > 5.0 else "run" if speed_mps > 2.0 else "walk"
    avg_hr = round(sum(hrs) / len(hrs)) if hrs else None
    activity = {
        "kind": kind,
        "name": name,
        "day": day,
        "import_key": _import_key(times[0] if times else None, raw_bytes),
        "rounds": [{"seconds": min(86400, seconds), "meters": max(1, int(round(dist))) if dist >= 10 else None, "kg": None}],
        "note": f"Imported GPX ({f'avg {avg_hr} bpm' if avg_hr else 'GPS route'})",
    }
    bio = [{"day": day, "avg_workout_hr": avg_hr, "source": "strava"}] if avg_hr else []
    return {"format": "gpx", "activities": [activity], "biometrics": bio, "weights": []}


def parse_tcx(raw_bytes: bytes, filename: str = "activity.tcx") -> dict:
    """Parse a Garmin/Strava/Polar TCX XML file into timed activities + HR biometrics."""
    root = ET.fromstring(raw_bytes)
    activities = []
    bio = []
    for act in root.iter():
        if act.tag.split("}")[-1] != "Activity":
            continue
        sport = (act.attrib.get("Sport") or "Other").lower()
        kind = (
            "run" if "run" in sport
            else "cycle" if "bik" in sport or "cyc" in sport
            else "swim" if "swim" in sport
            else "walk" if "walk" in sport
            else "interval"
        )
        act_id = ""
        total_sec = 0.0
        total_m = 0.0
        hrs = []
        for el in act.iter():
            tag = el.tag.split("}")[-1]
            if tag == "Id" and el.text and not act_id:
                act_id = el.text.strip()
            elif tag == "TotalTimeSeconds" and el.text:
                try:
                    total_sec += float(el.text)
                except ValueError:
                    pass
            elif tag == "DistanceMeters" and el.text:
                try:
                    total_m += float(el.text)
                except ValueError:
                    pass
            elif tag == "AverageHeartRateBpm":
                for sub in el.iter():
                    if sub.tag.split("}")[-1] == "Value" and sub.text:
                        try:
                            hrs.append(int(float(sub.text)))
                        except ValueError:
                            pass
        dt = _parse_iso_dt(act_id)
        day = dt.date().isoformat() if dt else date.today().isoformat()
        secs = max(1, min(86400, int(round(total_sec or 60))))
        meters = int(round(total_m)) if total_m >= 10 else None
        avg_hr = round(sum(hrs) / len(hrs)) if hrs else None
        activities.append({
            "kind": kind,
            "name": f"{sport.title()} ({filename.rsplit('.', 1)[0][:36]})"[:60],
            "day": day,
            "import_key": _import_key(dt, raw_bytes, len(activities)),
            "rounds": [{"seconds": secs, "meters": meters if kind in timed.DISTANCE else None, "kg": None}],
            "note": f"Imported TCX ({f'avg {avg_hr} bpm' if avg_hr else 'tracker file'})",
        })
        if avg_hr:
            bio.append({"day": day, "avg_workout_hr": avg_hr, "source": "garmin"})
    if not activities:
        raise ValueError("No activities found in TCX file.")
    return {"format": "tcx", "activities": activities, "biometrics": bio, "weights": []}


def parse_fit(raw_bytes: bytes, filename: str = "activity.fit") -> dict:
    """Lightweight pure-Python binary FIT decoder for Session (mesg 18) summary records."""
    if len(raw_bytes) < 14:
        raise ValueError("FIT file is too short.")
    hdr_size = raw_bytes[0]
    if hdr_size < 12 or raw_bytes[8:12] != b".FIT":
        raise ValueError("Invalid FIT binary header.")
    data_size = struct.unpack_from("<I", raw_bytes, 4)[0]
    pos = hdr_size
    end = min(len(raw_bytes), hdr_size + data_size)
    fit_epoch = datetime(1989, 12, 31, tzinfo=timezone.utc)
    defs: dict[int, tuple[int, str, list[tuple[int, int, int]]]] = {}
    activities = []
    bio = []

    def decode_val(chunk: bytes, base_type: int, endian: str):
        bt = base_type & 0x1F
        try:
            if bt in (0, 2, 10, 13) and len(chunk) == 1:
                return chunk[0]
            if bt == 1 and len(chunk) == 1:
                return struct.unpack("b", chunk)[0]
            if bt == 3 and len(chunk) == 2:
                return struct.unpack(endian + "h", chunk)[0]
            if bt in (4, 11) and len(chunk) == 2:
                return struct.unpack(endian + "H", chunk)[0]
            if bt == 5 and len(chunk) == 4:
                return struct.unpack(endian + "i", chunk)[0]
            if bt in (6, 12) and len(chunk) == 4:
                return struct.unpack(endian + "I", chunk)[0]
        except struct.error:
            return None
        return None

    while pos < end:
        hdr = raw_bytes[pos]
        pos += 1
        if hdr & 0x80:
            # Compressed timestamp header
            lmt = (hdr >> 5) & 0x03
            is_def = False
        else:
            is_def = bool(hdr & 0x40)
            has_dev = bool(hdr & 0x20)
            lmt = hdr & 0x0F
        if is_def:
            if pos + 5 > end:
                break
            arch = raw_bytes[pos + 1]
            endian = ">" if arch else "<"
            gmn = struct.unpack_from(endian + "H", raw_bytes, pos + 2)[0]
            nfields = raw_bytes[pos + 4]
            pos += 5
            fields = []
            for _ in range(nfields):
                if pos + 3 > end:
                    break
                fields.append((raw_bytes[pos], raw_bytes[pos + 1], raw_bytes[pos + 2]))
                pos += 3
            if has_dev and pos < end:
                ndev = raw_bytes[pos]
                pos += 1 + ndev * 3
            defs[lmt] = (gmn, endian, fields)
        else:
            if lmt not in defs:
                break
            gmn, endian, fields = defs[lmt]
            vals = {}
            for fnum, fsize, btype in fields:
                if pos + fsize > end:
                    pos = end
                    break
                chunk = raw_bytes[pos : pos + fsize]
                pos += fsize
                vals[fnum] = decode_val(chunk, btype, endian)
            if gmn == 18:  # Session message
                ts = vals.get(2) or vals.get(253)
                dt = (fit_epoch + timedelta(seconds=ts)) if ts and ts != 0xFFFFFFFF else datetime.now(timezone.utc)
                day = dt.date().isoformat()
                sport_id = vals.get(5, 0)
                kind = FIT_SPORT_MAP.get(sport_id, "interval")
                elapsed = vals.get(7)
                secs = max(1, min(86400, int(round(elapsed / 1000.0)))) if elapsed and elapsed != 0xFFFFFFFF else 60
                dist_raw = vals.get(9)
                meters = int(round(dist_raw / 100.0)) if dist_raw and dist_raw != 0xFFFFFFFF and dist_raw >= 1000 else None
                avg_hr = vals.get(16)
                if avg_hr in (None, 0xFF) or not (30 <= avg_hr <= 240):
                    avg_hr = None
                activities.append({
                    "kind": kind,
                    "name": f"Garmin / FIT {kind}"[:60],
                    "day": day,
                    "import_key": _import_key(dt if ts and ts != 0xFFFFFFFF else None, raw_bytes, pos),
                    "rounds": [{"seconds": secs, "meters": meters if kind in timed.DISTANCE else None, "kg": None}],
                    "note": f"Imported FIT ({f'avg {avg_hr} bpm' if avg_hr else filename[:30]})",
                })
                if avg_hr:
                    bio.append({"day": day, "avg_workout_hr": avg_hr, "source": "garmin"})
    if not activities:
        raise ValueError("No session summary records found in this FIT file.")
    return {"format": "fit", "activities": activities, "biometrics": bio, "weights": []}


def parse_apple_health_xml(stream: io.BufferedIOBase, lookback_days: int = 90) -> dict:
    """Streaming Apple Health export.xml parser (safe for large exports)."""
    cutoff = (date.today() - timedelta(days=max(1, min(3650, lookback_days)))).isoformat()
    steps_by_day: dict[str, float] = defaultdict(float)
    step_events = defaultdict(list)
    unknown = defaultdict(dict)
    sleep_by_day: dict[str, float] = defaultdict(float)
    rhr_by_day: dict[str, list[float]] = defaultdict(list)
    hrv_by_day: dict[str, list[float]] = defaultdict(list)
    weights: dict[str, float] = {}
    activities = []

    for _, elem in ET.iterparse(stream, events=("end",)):
        tag = elem.tag
        if tag == "Record":
            rtype = elem.attrib.get("type", "")
            start_raw = elem.attrib.get("startDate", "")
            day = start_raw[:10]
            if len(day) == 10 and day >= cutoff:
                val_raw = elem.attrib.get("value", "")
                unit = (elem.attrib.get("unit") or "").lower()
                if rtype == "HKQuantityTypeIdentifierStepCount":
                    try:
                        count = float(val_raw)
                        if not 0 <= count <= 500000:
                            continue
                        start = _parse_iso_dt(start_raw)
                        end = _parse_iso_dt(elem.attrib.get("endDate", ""))
                        if start and end and end.timestamp() > start.timestamp():
                            a, b = start.timestamp(), end.timestamp()
                            rate = count / (b - a)
                            step_events[day].extend([(a, rate, 1), (b, rate, -1)])
                        else:
                            unknown[day][start_raw] = max(unknown[day].get(start_raw, 0), count)
                    except ValueError:
                        pass
                elif rtype == "HKQuantityTypeIdentifierRestingHeartRate":
                    try:
                        rhr_by_day[day].append(float(val_raw))
                    except ValueError:
                        pass
                elif rtype == "HKQuantityTypeIdentifierHeartRateVariabilitySDNN":
                    try:
                        hrv_by_day[day].append(float(val_raw))
                    except ValueError:
                        pass
                elif rtype == "HKQuantityTypeIdentifierBodyMass":
                    try:
                        kg = float(val_raw)
                        if "lb" in unit:
                            kg *= 0.45359237
                        if 20 <= kg <= 400:
                            weights[day] = round(kg, 2)
                    except ValueError:
                        pass
                elif rtype == "HKCategoryTypeIdentifierSleepAnalysis":
                    if "Asleep" in val_raw or val_raw == "1":
                        dt1 = _parse_iso_dt(start_raw)
                        dt2 = _parse_iso_dt(elem.attrib.get("endDate", ""))
                        if dt1 and dt2 and dt2 > dt1:
                            sleep_by_day[dt2.date().isoformat()] += (dt2 - dt1).total_seconds() / 60.0
            elem.clear()
        elif tag == "Workout":
            wtype = elem.attrib.get("workoutActivityType", "")
            kind = APPLE_WORKOUT_MAP.get(wtype)
            start_raw = elem.attrib.get("startDate", "")
            day = start_raw[:10]
            if kind and len(day) == 10 and day >= cutoff:
                try:
                    dur_min = float(elem.attrib.get("duration") or 0)
                    secs = max(1, min(86400, int(round(dur_min * 60))))
                except ValueError:
                    secs = 60
                dist_raw = elem.attrib.get("totalDistance")
                dist_unit = (elem.attrib.get("totalDistanceUnit") or "km").lower()
                meters = None
                if dist_raw:
                    try:
                        d = float(dist_raw)
                        if "mi" in dist_unit:
                            d *= 1609.34
                        elif dist_unit == "km":
                            d *= 1000.0
                        if d >= 10:
                            meters = int(round(d))
                    except ValueError:
                        pass
                label = wtype.replace("HKWorkoutActivityType", "") or kind.title()
                activities.append({
                    "kind": kind,
                    "name": f"Apple Watch {label}"[:60],
                    "day": day,
                    "import_key": _import_key(_parse_iso_dt(start_raw), start_raw.encode()),
                    "rounds": [{"seconds": secs, "meters": meters if kind in timed.DISTANCE else None, "kg": None}],
                    "note": "Imported from Apple Health",
                })
            elem.clear()

    # Integrate the highest reported step rate on each overlapping interval.
    # Adjacent samples still add. Untimed daily summaries are alternatives.
    import heapq
    from collections import Counter
    overlaps = 0
    for day, events in step_events.items():
        active, heap, prev = Counter(), [], None
        for stamp, rate, delta in sorted(events):
            if heap and prev is not None:
                steps_by_day[day] += (stamp - prev) * -heap[0]
            active[rate] += delta
            if delta > 0:
                overlaps += int(bool(heap))
                heapq.heappush(heap, -rate)
            while heap and not active[-heap[0]]:
                heapq.heappop(heap)
            prev = stamp
    for day, counts in unknown.items():
        steps_by_day[day] = max(steps_by_day[day], sum(counts.values()))
    all_days = sorted(set(steps_by_day) | set(sleep_by_day) | set(rhr_by_day) | set(hrv_by_day))
    bio = []
    for d in all_days:
        bio.append({
            "day": d,
            "steps": int(round(steps_by_day[d])) if d in steps_by_day else None,
            "sleep_minutes": min(1440, int(round(sleep_by_day[d]))) if d in sleep_by_day else None,
            "resting_hr": int(round(sum(rhr_by_day[d]) / len(rhr_by_day[d]))) if d in rhr_by_day else None,
            "hrv_ms": round(sum(hrv_by_day[d]) / len(hrv_by_day[d]), 1) if d in hrv_by_day else None,
            "source": "apple_health",
        })
    weight_rows = [{"day": d, "kg": kg} for d, kg in sorted(weights.items())]
    return {"format": "apple_health", "step_overlaps": overlaps, "activities": activities, "biometrics": bio, "weights": weight_rows}


def parse_wearable_csv(raw_bytes: bytes, filename: str = "wearable.csv") -> dict:
    """Universal wearable CSV parser supporting Samsung Health, Google Fit/Health Connect,
    Fitbit, Garmin, Zepp/Amazfit, Oura, and WHOOP daily summary exports."""
    import csv

    text = raw_bytes.decode("utf-8-sig", errors="replace").strip()
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if len(lines) < 2:
        raise ValueError("CSV file has no data rows.")
    # Samsung Health exports often start with a metadata title line before the actual header
    if len(lines) > 2 and "," not in lines[0] or lines[0].lower().startswith("com.samsung."):
        lines = lines[1:]
    reader = csv.DictReader(lines)
    if not reader.fieldnames:
        raise ValueError("CSV file is missing column headings.")

    lower_name = filename.lower()
    source: Source = (
        "samsung_health" if "samsung" in lower_name
        else "fitbit" if "fitbit" in lower_name
        else "whoop" if "whoop" in lower_name
        else "oura" if "oura" in lower_name
        else "zepp" if ("zepp" in lower_name or "amazfit" in lower_name or "mi_" in lower_name)
        else "garmin" if "garmin" in lower_name
        else "health_connect"
    )

    def pick(row: dict, keys: tuple[str, ...]) -> str:
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        for k in keys:
            if k in norm and norm[k] != "":
                return norm[k]
        for col, val in norm.items():
            if val != "" and any(k in col for k in keys):
                return val
        return ""

    bio = []
    weights = []
    for row in reader:
        raw_day = pick(row, ("day", "date", "calendar_date", "start_time", "create_time", "timestamp"))
        if not raw_day:
            continue
        dt = _parse_iso_dt(raw_day)
        day = dt.date().isoformat() if dt else (raw_day[:10] if len(raw_day) >= 10 and raw_day[4] == "-" else "")
        if len(day) != 10:
            continue

        def num(keys: tuple[str, ...]) -> float | None:
            v = pick(row, keys).replace(",", "")
            if not v:
                return None
            try:
                return float(v)
            except ValueError:
                return None

        steps = num(("steps", "step_count", "total_steps"))
        sleep_min = num(("sleep_minutes", "minutes_asleep", "asleep_minutes", "total_sleep_minutes"))
        if sleep_min is None:
            sleep_h = num(("sleep_hours", "hours_of_sleep", "sleep_duration_hours"))
            if sleep_h is not None and 0 < sleep_h <= 24:
                sleep_min = sleep_h * 60.0
        rhr = num(("resting_hr", "resting_heart_rate", "rhr"))
        hrv = num(("hrv_ms", "hrv", "rmssd", "sdnn", "heart_rate_variability"))
        active_min = num(("active_minutes", "very_active_minutes", "move_minutes"))
        weight_kg = num(("weight_kg", "weight", "body_mass"))

        if any(x is not None for x in (steps, sleep_min, rhr, hrv, active_min)):
            bio.append({
                "day": day,
                "steps": int(round(steps)) if steps is not None and 0 <= steps <= 200000 else None,
                "active_minutes": int(round(active_min)) if active_min is not None and 0 <= active_min <= 1440 else None,
                "sleep_minutes": int(round(sleep_min)) if sleep_min is not None and 0 <= sleep_min <= 1440 else None,
                "resting_hr": int(round(rhr)) if rhr is not None and 25 <= rhr <= 220 else None,
                "hrv_ms": round(hrv, 1) if hrv is not None and 1 <= hrv <= 300 else None,
                "source": source,
            })
        if weight_kg is not None and 20 <= weight_kg <= 400:
            weights.append({"day": day, "kg": round(weight_kg, 2)})

    if not bio and not weights:
        raise ValueError("No recognizable date/steps/sleep/HR/HRV/weight columns found in this CSV.")
    return {"format": "csv", "activities": [], "biometrics": bio, "weights": weights}


def parse_wearable_json(raw_bytes: bytes, filename: str = "wearable.json") -> dict:
    """Universal wearable JSON importer (Android Health Connect, Fitbit, Oura, WHOOP, custom scripts)."""
    obj = json.loads(raw_bytes.decode("utf-8"))
    rows = obj if isinstance(obj, list) else obj.get("days") or obj.get("records") or obj.get("data") or [obj]
    if not isinstance(rows, list):
        raise ValueError("JSON must be an object or array of daily health records.")
    bio = []
    weights = []
    for item in rows:
        if not isinstance(item, dict):
            continue
        raw_day = str(item.get("day") or item.get("date") or item.get("calendarDate") or "")[:10]
        if len(raw_day) != 10 or raw_day[4] != "-":
            continue
        steps = item.get("steps") or item.get("stepCount")
        sleep_m = item.get("sleep_minutes") or item.get("sleepMinutes")
        if sleep_m is None and item.get("sleep_seconds"):
            sleep_m = round(float(item["sleep_seconds"]) / 60.0)
        rhr = item.get("resting_hr") or item.get("restingHeartRate")
        hrv = item.get("hrv_ms") or item.get("hrv") or item.get("rmssd")
        active_m = item.get("active_minutes") or item.get("activeMinutes")
        src = item.get("source") if item.get("source") in {
            "apple_health", "health_connect", "samsung_health", "fitbit", "whoop", "oura", "zepp", "garmin", "strava", "polar"
        } else "health_connect"
        if any(x is not None for x in (steps, sleep_m, rhr, hrv, active_m)):
            bio.append({
                "day": raw_day,
                "steps": int(steps) if steps is not None else None,
                "active_minutes": int(active_m) if active_m is not None else None,
                "sleep_minutes": int(sleep_m) if sleep_m is not None else None,
                "resting_hr": int(rhr) if rhr is not None else None,
                "hrv_ms": round(float(hrv), 1) if hrv is not None else None,
                "source": src,
            })
        w = item.get("weight_kg") or item.get("weightKg")
        if w is not None and 20 <= float(w) <= 400:
            weights.append({"day": raw_day, "kg": round(float(w), 2)})
    if not bio and not weights:
        raise ValueError("No daily health metrics found in this JSON file.")
    return {"format": "json", "activities": [], "biometrics": bio, "weights": weights}


def read(c, owner: str) -> list[dict]:
    return [
        json.loads(r[0])
        for r in c.execute(
            "SELECT data FROM biometrics WHERE owner=? ORDER BY day DESC LIMIT 365",
            (owner,),
        )
    ]


def merge_day(c, owner: str, incoming: BiometricDay):
    row = c.execute(
        "SELECT data FROM biometrics WHERE owner=? AND day=?", (owner, incoming.day)
    ).fetchone()
    merged = json.loads(row[0]) if row else {"day": incoming.day, "source": incoming.source}
    for field in ("steps", "active_minutes", "sleep_minutes", "resting_hr", "hrv_ms", "avg_workout_hr"):
        val = getattr(incoming, field)
        if val is not None:
            merged[field] = val
    merged["source"] = incoming.source
    merged["updated"] = int(time.time())
    c.execute(
        "INSERT OR REPLACE INTO biometrics(owner, day, data) VALUES(?, ?, ?)",
        (owner, incoming.day, json.dumps(merged)),
    )
    return merged


def restore(c, owner: str, items: list[BiometricDay]):
    for item in items:
        merge_day(c, owner, item)


def _activity_fingerprint(a: dict) -> str:
    identity = a.get("import_key") or [(r["seconds"], r.get("meters") or 0, r.get("kg") or 0) for r in a["rounds"]]
    return f"{a['day']}:{a['kind']}:{identity}"


def commit_parsed(c, owner: str, parsed: dict) -> dict:
    existing_fps = set()
    for row in timed.read(c, owner):
        act = row["activity"]
        if act["rounds"]:
            existing_fps.add(_activity_fingerprint(act))

    added_acts = 0
    skipped_acts = 0
    for act in parsed.get("activities", []):
        fp = _activity_fingerprint(act)
        if fp in existing_fps:
            skipped_acts += 1
            continue
        existing_fps.add(fp)
        validated = timed.Activity.model_validate(act)
        rec = timed.Change(
            id=uuid4().hex,
            revision=uuid4().hex,
            activity=validated,
            base=None,
            profile="0" * 32,
        )
        timed.write(c, owner, rec)
        added_acts += 1

    bio_days = 0
    for b in parsed.get("biometrics", []):
        merge_day(c, owner, BiometricDay.model_validate(b))
        bio_days += 1

    weight_days = 0
    for w in parsed.get("weights", []):
        existing_m = c.execute(
            "SELECT data FROM measurements WHERE owner=? AND day=?", (owner, w["day"])
        ).fetchone()
        if existing_m:
            doc = json.loads(existing_m[0])
            if "weight" in doc.get("values", {}):
                continue
            vals = doc["values"]
        else:
            vals = {}
        vals["weight"] = {"amount": round(float(w["kg"]), 2), "unit": "kg"}
        item = measures.Day(day=w["day"], revision=uuid4().hex, values=vals)
        measures.write(c, owner, item)
        weight_days += 1

    return {
        "format": parsed["format"],
        "activities_added": added_acts,
        "activities_skipped": skipped_acts,
        "biometric_days": bio_days,
        "weight_days": weight_days,
    }


def mount(app, db):
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS biometrics(
            owner TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, day)
        );
        CREATE TABLE IF NOT EXISTS sync_tokens(
            owner TEXT PRIMARY KEY, token_hash TEXT NOT NULL, created INTEGER NOT NULL
        );
        """)

    @app.get("/api/training/biometrics")
    def get_biometrics(request: Request):
        owner = request.state.me
        with db() as c:
            tok = c.execute(
                "SELECT created FROM sync_tokens WHERE owner=?", (owner,)
            ).fetchone()
            return {
                "days": read(c, owner),
                "shortcuts_connected": bool(tok),
                "token_created": tok["created"] if tok else None,
            }

    @app.put("/api/training/biometrics")
    def put_biometrics(item: BiometricDay, request: Request):
        with db() as c:
            return merge_day(c, request.state.me, item)

    @app.post("/api/integrations/shortcuts-token")
    def manage_shortcuts_token(request: Request, revoke: bool = False):
        owner = request.state.me
        with db() as c:
            if revoke:
                c.execute("DELETE FROM sync_tokens WHERE owner=?", (owner,))
                return {"shortcuts_connected": False}
            raw = secrets.token_hex(24)
            c.execute(
                "INSERT OR REPLACE INTO sync_tokens(owner, token_hash, created) VALUES(?, ?, ?)",
                (owner, _hash(raw), int(time.time())),
            )
            return {"shortcuts_connected": True, "token": raw}

    @app.post("/api/integrations/shortcuts")
    @app.post("/api/integrations/webhook")
    def ingest_shortcuts(payload: ShortcutsPayload, request: Request):
        token = (request.headers.get("x-gullyfit-sync") or "").strip()
        if not token or len(token) < 20:
            raise HTTPException(401, "Missing or invalid X-GullyFit-Sync token.")
        th = _hash(token)
        with db() as c:
            row = c.execute(
                "SELECT owner FROM sync_tokens WHERE token_hash=?", (th,)
            ).fetchone()
            if not row:
                raise HTTPException(401, "Sync token expired or revoked.")
            owner = row["owner"]
            day = payload.day or date.today().isoformat()
            saved = merge_day(
                c,
                owner,
                BiometricDay(
                    day=day,
                    steps=payload.steps,
                    active_minutes=payload.active_minutes,
                    sleep_minutes=payload.sleep_minutes,
                    resting_hr=payload.resting_hr,
                    hrv_ms=payload.hrv_ms,
                    avg_workout_hr=payload.avg_workout_hr,
                    source=payload.source,
                ),
            )
            weight_saved = False
            if payload.weight_kg is not None:
                existing_m = c.execute(
                    "SELECT data FROM measurements WHERE owner=? AND day=?", (owner, day)
                ).fetchone()
                vals = json.loads(existing_m[0])["values"] if existing_m else {}
                vals["weight"] = {"amount": round(float(payload.weight_kg), 2), "unit": "kg"}
                measures.write(c, owner, measures.Day(day=day, revision=uuid4().hex, values=vals))
                weight_saved = True
            return {"ok": True, "day": day, "biometrics": saved, "weight_saved": weight_saved}

    @app.post("/api/integrations/import")
    async def import_tracker_file(
        request: Request,
        file: UploadFile = File(...),
        lookback_days: int = Form(90),
        commit: bool = Form(False),
    ):
        name = (file.filename or "upload").lower()
        raw = await file.read()
        if not raw or len(raw) > 50_000_000:
            raise HTTPException(413, "Upload a tracker file under 50 MB.")
        try:
            if name.endswith(".gpx"):
                parsed = parse_gpx(raw, file.filename or "activity.gpx")
            elif name.endswith(".tcx"):
                parsed = parse_tcx(raw, file.filename or "activity.tcx")
            elif name.endswith(".fit"):
                parsed = parse_fit(raw, file.filename or "activity.fit")
            elif name.endswith(".csv"):
                parsed = parse_wearable_csv(raw, file.filename or "wearable.csv")
            elif name.endswith(".json"):
                parsed = parse_wearable_json(raw, file.filename or "wearable.json")
            elif name.endswith(".xml"):
                parsed = parse_apple_health_xml(io.BytesIO(raw), lookback_days=lookback_days)
            elif name.endswith(".zip"):
                with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                    xml_names = [n for n in zf.namelist() if n.endswith("export.xml") or n.endswith(".xml")]
                    if not xml_names:
                        raise ValueError("ZIP does not contain Apple Health export.xml.")
                    with zf.open(xml_names[0]) as stream:
                        parsed = parse_apple_health_xml(stream, lookback_days=lookback_days)
            else:
                raise ValueError("Choose Apple Health (.xml/.zip), Garmin/Strava/Polar (.fit/.tcx/.gpx), or Samsung/Google/Fitbit/Oura/WHOOP (.csv/.json).")
        except (ValueError, ET.ParseError, zipfile.BadZipFile, json.JSONDecodeError) as exc:
            raise HTTPException(422, str(exc)) from exc

        if not commit:
            with db() as c:
                seen = {_activity_fingerprint(r["activity"]) for r in timed.read(c, request.state.me)}
            duplicates = 0
            for entry in parsed["activities"]:
                identity = _activity_fingerprint(entry)
                duplicates += int(identity in seen)
                seen.add(identity)
            return {
                "duplicates": duplicates,
                "step_overlaps": parsed.get("step_overlaps", 0),
                "preview": True,
                "format": parsed["format"],
                "activities": len(parsed["activities"]),
                "biometric_days": len(parsed["biometrics"]),
                "weight_days": len(parsed["weights"]),
                "sample": parsed["activities"][:5],
            }
        with db() as c:
            return commit_parsed(c, request.state.me, parsed)
