"""Preview a weekly comparison from a GullyFit timer export, optionally send counts."""
import argparse
import csv
from datetime import datetime, timedelta
import os
from pathlib import Path

from cowork_review import Week, LANGUAGES, review


def summarize(path, now, language="en-IN"):
    today = now.date()
    monday = today - timedelta(days=today.weekday())
    days = set()
    total = previous = 0
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if rows.fieldnames != "time_utc,exercise,reps,added_kg,target_reps,voice".split(","):
            raise ValueError("Expected a timer export")
        for row in rows:
            stamp = datetime.fromisoformat(row["time_utc"])
            if stamp.tzinfo is None or stamp > now or int(row["reps"]) < 1:
                raise ValueError("Invalid log")
            day = stamp.astimezone().date()
            if monday <= day <= today:
                total += 1
                days.add(day)
            elif monday - timedelta(days=7) <= day <= today - timedelta(days=7):
                previous += 1
    return Week(sets=total, days=len(days), previous=previous or None, language=language)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--language", choices=LANGUAGES, default="en-IN")
    parser.add_argument("--send", action="store_true")
    args = parser.parse_args()
    try:
        week = summarize(args.path, datetime.now().astimezone(), args.language)
    except (csv.Error, ValueError, OSError, TypeError, OverflowError):
        parser.error("Choose a valid timer CSV with completed sets this week.")
    print(week.prompt())
    if args.send:
        try:
            print(review(week, os.environ["SARVAM_API_KEY"]))
        except Exception:
            parser.error("Check your connection, private Cowork agent and Sarvam key.")
    else:
        print("Preview only. Add --send to request a review.")
