"""Local-first Indian nutrition & body-target engine grounded in IFCT 2017 & INDB.
Supports 11-language voice/text meal parsing with explicit cooking-oil/ghee & katori review,
1-tap saved tiffin presets, and optional Sarvam Document AI packaged food label scanning.
"""

from __future__ import annotations

import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import File, Form, HTTPException, Request, UploadFile
from pydantic import Field, model_validator

import language as lang_mod
from training import Model

LIMIT = 15000
FOODS_PATH = Path(__file__).resolve().parent / "web" / "foods-india.json"

OilLevel = Literal["light", "normal", "rich"]
MealSlot = Literal["breakfast", "lunch", "dinner", "snack"]
DietPref = Literal["veg", "egg", "nonveg", "vegan", "jain"]
GoalMode = Literal["lose", "maintain", "gain"]
ProteinMode = Literal["icmr", "active", "strength"]

OIL_ADDONS = {
    "light": (0, 0.0),
    "normal": (45, 5.0),
    "rich": (120, 13.3),
}

WORD_NUMS = {
    "half": 0.5, "aadha": 0.5, "ara": 0.5, "arai": 0.5, "आधा": 0.5, "അര": 0.5,
    "one": 1.0, "a": 1.0, "ek": 1.0, "onnu": 1.0, "onru": 1.0, "एक": 1.0, "ഒന്ന്": 1.0, "ஒன்று": 1.0,
    "two": 2.0, "do": 2.0, "randu": 2.0, "rendu": 2.0, "दो": 2.0, "രണ്ട്": 2.0, "இரண்டு": 2.0,
    "three": 3.0, "teen": 3.0, "moonu": 3.0, "moonru": 3.0, "तीन": 3.0, "മൂന്ന്": 3.0, "மூன்று": 3.0,
    "four": 4.0, "char": 4.0, "naalu": 4.0, "चार": 4.0, "നാല്": 4.0, "நான்கு": 4.0,
    "five": 5.0, "paanch": 5.0, "anchu": 5.0, "पांच": 5.0, "അഞ്ച്": 5.0,
    "six": 6.0, "chhe": 6.0, "aaru": 6.0, "छह": 6.0, "ആറ്": 6.0,
}

INDIC_DIGITS = str.maketrans(
    "".join(
        chr(base + d)
        for base in (0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66)
        for d in range(10)
    ),
    "0123456789" * 9,
)


def load_catalog() -> list[dict]:
    return json.loads(FOODS_PATH.read_text(encoding="utf-8"))


class NutritionProfile(Model):
    targets_enabled: bool = False
    height_cm: float | None = Field(default=None, ge=90.0, le=250.0)
    birth_year: int | None = Field(default=None, ge=1920, le=2020)
    sex: Literal["male", "female", "unspecified"] = "unspecified"
    goal: GoalMode = "maintain"
    protein_mode: ProteinMode = "strength"
    diet: DietPref = "veg"
    target_kcal: int | None = Field(default=None, ge=1000, le=6000)
    target_protein_g: int | None = Field(default=None, ge=30, le=350)
    bmi_standard: Literal["icmr", "who"] = "icmr"


class MealItem(Model):
    food_id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=80)
    qty: float = Field(gt=0, le=30)
    unit: str = Field(min_length=1, max_length=40)
    oil_level: OilLevel = "light"
    kcal: float = Field(ge=0, le=5000)
    protein_g: float = Field(ge=0, le=300)
    carbs_g: float = Field(ge=0, le=600)
    fat_g: float = Field(ge=0, le=300)


class MealEntry(Model):
    id: str = Field(default_factory=lambda: uuid4().hex, pattern=r"^[a-f0-9-]{8,40}$")
    day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    meal: MealSlot = "lunch"
    items: list[MealItem] = Field(min_length=1, max_length=25)
    source: Literal["manual", "voice", "preset", "label"] = "manual"
    note: str = Field(default="", max_length=160)

    @model_validator(mode="after")
    def check_day(self):
        d = date.fromisoformat(self.day)
        if d.year < 1970 or d > datetime.now(timezone.utc).date() + timedelta(days=1):
            raise ValueError("Choose a valid meal date.")
        return self


class MealPreset(Model):
    id: str = Field(default_factory=lambda: uuid4().hex, pattern=r"^[a-f0-9-]{8,40}$")
    title: str = Field(min_length=1, max_length=60)
    meal: MealSlot = "breakfast"
    items: list[MealItem] = Field(min_length=1, max_length=25)


class ParseRequest(Model):
    text: str = Field(min_length=1, max_length=500)
    lang: str = Field(default="en", max_length=8)


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.translate(INDIC_DIGITS).casefold()).strip()


def parse_meal_text(text: str, catalog: list[dict] | None = None, *, unmatched=None) -> list[dict]:
    """Deterministic Indian household-measure meal parser (zero LLM required for common meals).
    Handles counts ('2 phulka', '3 idli'), katoris ('1 katori toor dal'), gram overrides
    ('100g paneer bhurji'), and ghee/oil mentions ('with 1 tsp ghee').
    """
    foods = catalog if catalog is not None else load_catalog()
    clean = _normalize(text)
    if not clean:
        return []
    def fraction(m):
        a, b = map(int, m.groups())
        return str(round(a / b, 4)) if b else m.group()
    clean = re.sub(r"(?<!\S)(\d{1,3})\s*/\s*(\d{1,3})(?!\d)", fraction, clean)
    clean = re.sub(r"(?<=[^\s,;+&])\s+(?=\d)", ", ", clean)
    # Split clauses cleanly on commas, 'and', 'with', '+', Hindi/Malayalam/Tamil conjunctions
    clauses = [
        c.strip()
        for c in re.split(r"[,;+&]|\band\b|\bwith\b|\bplus\b|\bऔर\b|\bകൂടി\b|\bமற்றும்\b", clean)
        if c.strip()
    ]
    # Build longest-first alias lookup
    terms: list[tuple[str, dict]] = []
    for f in foods:
        names = [f["name"].casefold()] + [a.casefold() for a in f.get("aliases", [])]
        for n in names:
            if len(n) >= 2:
                terms.append((n, f))
    terms.sort(key=lambda pair: len(pair[0]), reverse=True)

    results = []
    for clause in clauses:
        matched = None
        for term, food in terms:
            if re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", clause):
                matched = food
                break
        if not matched or "/" in clause:
            if unmatched is not None:
                unmatched.append(clause)
            continue
        # Check gram/ml override first (e.g., "100g paneer", "150 ml milk")
        g_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams|ml)\b", clause)
        tbsp_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:tbsp|tablespoon|tablespoons)\b", clause)
        tsp_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:tsp|teaspoon|teaspoons)\b", clause)
        num_match = re.search(r"\b(\d+(?:\.\d+)?)\b", clause)

        qty = 1.0
        if g_match and matched.get("grams"):
            qty = round(float(g_match.group(1)) / float(matched["grams"]), 2)
        elif tbsp_match and matched["id"] in ("ghee", "cooking_oil"):
            qty = round(float(tbsp_match.group(1)) * 3.0, 2)  # 1 tbsp = 3 tsp
        elif tsp_match and matched["id"] in ("ghee", "cooking_oil"):
            qty = round(float(tsp_match.group(1)), 2)
        elif num_match:
            qty = float(num_match.group(1))
        else:
            for w, val in WORD_NUMS.items():
                if re.search(r"(?<!\w)" + re.escape(w) + r"(?!\w)", clause):
                    qty = val
                    break
        qty = round(qty, 2)
        if not 0 < qty <= 30:
            if unmatched is not None:
                unmatched.append(clause)
            continue

        oil_level: OilLevel = "light"
        if matched.get("oil_sensitive"):
            if any(k in clause for k in ("restaurant", "rich", "butter", "extra ghee", "heavy", "hotel")):
                oil_level = "rich"
            elif any(k in clause for k in ("tadka", "normal", "fried", "masala")):
                oil_level = "normal"

        add_kcal, add_fat = OIL_ADDONS[oil_level] if matched.get("oil_sensitive") else (0, 0.0)
        results.append({
            "food_id": matched["id"],
            "name": matched["name"],
            "qty": qty,
            "unit": matched["unit"],
            "oil_level": oil_level,
            "oil_sensitive": bool(matched.get("oil_sensitive")),
            "base_kcal": matched["kcal"],
            "base_protein_g": matched["protein_g"],
            "base_carbs_g": matched["carbs_g"],
            "base_fat_g": matched["fat_g"],
            "kcal": round(matched["kcal"] * qty + add_kcal, 1),
            "protein_g": round(matched["protein_g"] * qty, 1),
            "carbs_g": round(matched["carbs_g"] * qty, 1),
            "fat_g": round(matched["fat_g"] * qty + add_fat, 1),
        })
    return results


def parse_label_text(raw_text: str) -> dict:
    """Extract standard Indian FSSAI packaged nutrition label numbers per serving / per 100g."""
    t = raw_text.translate(INDIC_DIGITS)
    def grab(pattern: str) -> float | None:
        m = re.search(pattern, t, re.IGNORECASE)
        if not m:
            return None
        try:
            return round(float(m.group(1)), 1)
        except ValueError:
            return None

    return {
        "kcal": grab(r"(?:energy|calories)[^0-9]{0,20}(\d+(?:\.\d+)?)\s*(?:kcal|cal)?"),
        "protein_g": grab(r"protein[^0-9]{0,16}(\d+(?:\.\d+)?)\s*g?"),
        "carbs_g": grab(r"(?:carbohydrate|carbs|total carb)[^0-9]{0,16}(\d+(?:\.\d+)?)\s*g?"),
        "fat_g": grab(r"(?:total\s+fat|fat)[^0-9]{0,16}(\d+(?:\.\d+)?)\s*g?"),
    }


def read_profile(c, owner: str) -> dict | None:
    row = c.execute("SELECT data FROM nutrition_profile WHERE owner=?", (owner,)).fetchone()
    return json.loads(row[0]) if row else None


def read_logs(c, owner: str, limit: int | None = None) -> list[dict]:
    # Fetch every page inside the same transaction. A short UI view may
    # request a limit. A backup must include legacy rows above the write cap.
    sql = "SELECT data FROM nutrition_logs WHERE owner=? ORDER BY day DESC, rowid DESC"
    cursor = (c.execute(sql, (owner,)) if limit is None
              else c.execute(sql + " LIMIT ?", (owner, limit)))
    rows = []
    while page := cursor.fetchmany(500):
        rows.extend(json.loads(row[0]) for row in page)
    return rows


def read_presets(c, owner: str) -> list[dict]:
    return [
        json.loads(r[0])
        for r in c.execute(
            "SELECT data FROM nutrition_presets WHERE owner=? ORDER BY rowid DESC",
            (owner,),
        )
    ]


def write_profile(c, owner: str, p: NutritionProfile):
    c.execute(
        "INSERT OR REPLACE INTO nutrition_profile(owner, data) VALUES(?, ?)",
        (owner, p.model_dump_json()),
    )


def write_log(c, owner: str, entry: MealEntry) -> dict:
    totals = {
        "kcal": round(sum(i.kcal for i in entry.items), 1),
        "protein_g": round(sum(i.protein_g for i in entry.items), 1),
        "carbs_g": round(sum(i.carbs_g for i in entry.items), 1),
        "fat_g": round(sum(i.fat_g for i in entry.items), 1),
    }
    doc = {**entry.model_dump(), **totals, "saved_at": int(time.time())}
    c.execute(
        "INSERT OR REPLACE INTO nutrition_logs(owner, id, day, data) VALUES(?, ?, ?, ?)",
        (owner, entry.id, entry.day, json.dumps(doc)),
    )
    return doc


def write_preset(c, owner: str, preset: MealPreset, *, restoring=False) -> dict:
    if not restoring and c.execute("SELECT COUNT(*) FROM nutrition_presets WHERE owner=? AND id<>?", (owner, preset.id)).fetchone()[0] >= 80:
        raise HTTPException(409, "Remove a preset before adding another.")
    doc = preset.model_dump()
    c.execute(
        "INSERT OR REPLACE INTO nutrition_presets(owner, id, data) VALUES(?, ?, ?)",
        (owner, preset.id, json.dumps(doc)),
    )
    return doc


def restore(c, owner: str, profile: NutritionProfile | None, logs: list[MealEntry], presets: list[MealPreset]):
    if profile:
        write_profile(c, owner, profile)
    for m in logs:
        write_log(c, owner, m)
    for pr in presets:
        write_preset(c, owner, pr, restoring=True)


def mount(app, db):
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS nutrition_profile(
            owner TEXT PRIMARY KEY, data TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS nutrition_logs(
            owner TEXT NOT NULL, id TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, id)
        );
        CREATE INDEX IF NOT EXISTS nutrition_logs_day ON nutrition_logs(owner, day);
        CREATE TABLE IF NOT EXISTS nutrition_presets(
            owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, id)
        );
        """)

    @app.get("/api/nutrition/state")
    def get_state(request: Request):
        owner = request.state.me
        with db() as c:
            return {
                "profile": read_profile(c, owner),
                "logs": read_logs(c, owner),
                "presets": read_presets(c, owner),
            }

    @app.put("/api/nutrition/profile")
    def save_profile(p: NutritionProfile, request: Request):
        with db() as c:
            write_profile(c, request.state.me, p)
        return p.model_dump()

    @app.post("/api/nutrition/meals")
    def add_meal(entry: MealEntry, request: Request):
        owner = request.state.me
        with db() as c:
            if (
                c.execute("SELECT count(*) FROM nutrition_logs WHERE owner=?", (owner,)).fetchone()[0]
                >= LIMIT
            ):
                raise HTTPException(422, "Keep up to 15,000 meal entries per profile.")
            return write_log(c, owner, entry)

    @app.delete("/api/nutrition/meals/{meal_id}")
    def delete_meal(meal_id: str, request: Request):
        with db() as c:
            n = c.execute(
                "DELETE FROM nutrition_logs WHERE owner=? AND id=?", (request.state.me, meal_id)
            ).rowcount
        return {"deleted": n}

    @app.post("/api/nutrition/presets")
    def add_preset(preset: MealPreset, request: Request):
        with db() as c:
            return write_preset(c, request.state.me, preset)

    @app.delete("/api/nutrition/presets/{preset_id}")
    def delete_preset(preset_id: str, request: Request):
        with db() as c:
            n = c.execute(
                "DELETE FROM nutrition_presets WHERE owner=? AND id=?", (request.state.me, preset_id)
            ).rowcount
        return {"deleted": n}

    @app.post("/api/nutrition/parse")
    def parse_meal(req: ParseRequest):
        unmatched = []
        items = parse_meal_text(req.text, unmatched=unmatched)
        return {"unmatched": unmatched, "text": req.text, "items": items, "matched": len(items)}

    @app.post("/api/nutrition/voice")
    async def voice_meal(file: UploadFile = File(...), lang: str = Form("en")):
        raw = await file.read()
        if not raw or len(raw) > 4_000_000:
            raise HTTPException(413, "Keep voice clips under 4 MB.")
        if not lang_mod.client:
            raise HTTPException(503, "Voice transcription needs Sarvam API configuration. You can type your meal offline.")
        text = lang_mod.transcribe(raw, file.filename or "meal.webm", lang)
        unmatched = []
        items = parse_meal_text(text, unmatched=unmatched)
        return {"unmatched": unmatched, "transcript": text, "items": items, "matched": len(items)}

    @app.post("/api/nutrition/scan-label")
    async def scan_label(text: str = Form("")):
        if not text.strip():
            raise HTTPException(422, "Paste or extract nutrition label text to parse.")
        return parse_label_text(text)
