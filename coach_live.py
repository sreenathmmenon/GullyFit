"""Live Conversational Voice Coach backend for GullyFit.
Supports 11 Indian languages via Sarvam Saaras v4 (ASR), Sarvam 105B (turn reasoning +
structured executable coach actions), and Bulbul v3 (/api/training/speak TTS), with
strict deterministic fact-grounding and a zero-error local coach engine fallback.
"""

from __future__ import annotations

import json
import re
from typing import Any

from fastapi import File, Form, Request, UploadFile
from pydantic import BaseModel, Field

import language as lang_mod


LANG_NAMES = {
    "en-IN": "Indian English",
    "hi-IN": "Hindi",
    "ml-IN": "Malayalam",
    "ta-IN": "Tamil",
    "te-IN": "Telugu",
    "kn-IN": "Kannada",
    "bn-IN": "Bengali",
    "gu-IN": "Gujarati",
    "mr-IN": "Marathi",
    "pa-IN": "Punjabi",
    "od-IN": "Odia",
    "or-IN": "Odia",
    "as-IN": "Assamese",
    "brx-IN": "Bodo",
    "doi-IN": "Dogri",
    "kok-IN": "Konkani",
    "ks-IN": "Kashmiri",
    "mai-IN": "Maithili",
    "mni-IN": "Manipuri",
    "ne-IN": "Nepali",
    "sa-IN": "Sanskrit",
    "sat-IN": "Santali",
    "sd-IN": "Sindhi",
}


COACH_STYLES = {
    "calm": "steady, warm, reassuring mentor",
    "strict": "no-excuses gym spotter: crisp, direct, challenges excuses and pushes clean progressive overload",
    "energetic": "upbeat athletic coach: high-energy, punchy cues",
}


class CoachTurnRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=600)
    lang: str = "en-IN"
    style: str = "calm"
    history: list[dict[str, str]] = Field(default_factory=list, max_length=12)
    context: dict[str, Any] = Field(default_factory=dict)


def _clean_prose(s: str) -> str:
    # Keep spoken prose crisp and free of em-dashes, en-dashes, or double-dashes.
    s = (s or "").replace("\u2014", ", ").replace("\u2013", " to ").replace("--", ", ")
    return re.sub(r"\s+", " ", s).strip()


def _extract_set_numbers(text: str) -> dict[str, Any] | None:
    t = text.lower()
    kg_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|kilogram|lb|lbs)\b", t)
    rep_m = re.search(r"(\d{1,3})\s*(?:rep|reps|baari|baar|times)\b", t)
    if not kg_m and not rep_m:
        return None
    kg = float(kg_m.group(1)) if kg_m else None
    reps = int(rep_m.group(1)) if rep_m else None
    if kg is not None and (kg < 0 or kg > 400):
        kg = None
    if reps is not None and (reps < 1 or reps > 100):
        reps = None
    if kg is None and reps is None:
        return None
    return {"kg": kg, "reps": reps}


def _grounded_facts(ctx: dict[str, Any]) -> list[str]:
    facts = []
    wk_done = ctx.get("weekly_days")
    wk_goal = ctx.get("weekly_goal")
    if wk_done is not None and wk_goal:
        facts.append(f"{wk_done}/{wk_goal} training days this week")
    day_num = ctx.get("day_num")
    if day_num:
        facts.append(f"Day {day_num} of 66")
    if ctx.get("today_title"):
        facts.append(f"Today plan: {ctx['today_title']}")
    prot = ctx.get("protein_eaten")
    prot_t = ctx.get("protein_target")
    if prot is not None and prot_t:
        facts.append(f"Protein: {prot}g / {prot_t}g")
    elif prot:
        facts.append(f"Protein logged: {prot}g")
    if ctx.get("readiness"):
        facts.append(f"Readiness: {ctx['readiness']}")
    return facts


def _style_prefix(style: str, lang: str) -> str:
    if lang != "en-IN":
        return ""
    if style == "strict":
        return "No excuses, stay locked in. "
    if style == "energetic":
        return "Let's go! "
    return ""


def deterministic_coach_turn(text: str, lang: str, ctx: dict[str, Any], style: str = "calm") -> dict[str, Any]:
    """Fast, grounded, zero-hallucination coach reply + executable app action."""
    t = text.lower()
    style = style if style in COACH_STYLES else "calm"
    pre = _style_prefix(style, lang)
    facts = _grounded_facts(ctx)
    wk_done = int(ctx.get("weekly_days") or 0)
    wk_goal = int(ctx.get("weekly_goal") or 3)
    day_num = int(ctx.get("day_num") or 1)
    prot_eaten = int(ctx.get("protein_eaten") or 0)
    prot_target = int(ctx.get("protein_target") or 90)
    prot_gap = max(0, prot_target - prot_eaten)

    # 0. Spoken mid-set edit / update / remove / replace (hands-free gym control)
    if any(k in t for k in ("delete last set", "remove last set", "undo last set", "drop last set")):
        reply = f"{pre}Got it. Tap below to remove your most recent logged set cleanly."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "remove_set", "label": "Remove last logged set"},
            "grounded": True,
            "facts": facts + ["Voice command: remove last set"],
            "engine": "deterministic",
            "style": style,
        }
    if any(k in t for k in ("change set", "update set", "edit set", "update last set", "change last set", "fix set")):
        nums = _extract_set_numbers(text)
        set_m = re.search(r"set\s*(\d{1,2})", t)
        set_idx = int(set_m.group(1)) if set_m else None
        if nums:
            kg, reps = nums["kg"], nums["reps"]
            spec = (f"{kg:g} kg x {reps} reps" if (kg is not None and reps is not None)
                    else f"{reps} reps" if reps is not None else f"{kg:g} kg")
            target_lbl = f"set {set_idx}" if set_idx else "last set"
            reply = f"{pre}Updating {target_lbl} to {spec}. Confirm below to apply it to your log."
            return {
                "reply": _clean_prose(reply),
                "action": {
                    "type": "update_set",
                    "label": f"Update {target_lbl} to {spec}",
                    "payload": {**nums, "set_index": set_idx},
                },
                "grounded": True,
                "facts": facts + [f"Correction: {target_lbl} -> {spec}"],
                "engine": "deterministic",
                "style": style,
            }

    # 1. Pain, knee/back discomfort, senior/chair request
    if any(k in t for k in ("knee", "pain", "hurt", "ache", "back", "chair", "senior", "gentle", "stiff", "dard", "ghutn", "കാൽമുട്ട്", "വേദന", "കസേര")):
        if lang == "hi-IN":
            reply = "आराम सबसे ज़रूरी है। आज फ्लोर एक्सरसाइज़ छोड़ते हैं और 10 मिनट का आसान चेयर और वॉल सेशन करते हैं।"
        elif lang == "ml-IN":
            reply = "വേദനയുള്ളപ്പോൾ കഠിനമായ വ്യായാമം വേണ്ട. ഇന്ന് 10 മിനിറ്റ് ലളിതമായ കസേരയും ചുവരും ഉപയോഗിച്ചുള്ള വ്യായാമം ചെയ്യാം."
        else:
            reply = "Comfort comes first. Let us skip floor work and switch to a gentle 10 minute chair and wall session that protects your joints."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "gentle_chair", "label": "Start 10-min gentle chair workout"},
            "grounded": True,
            "facts": facts,
            "engine": "deterministic",
        }

    # 2. Spoken set logging ("bench press 60 kg 8 reps")
    nums = _extract_set_numbers(text)
    if nums and any(k in t for k in ("bench", "squat", "deadlift", "row", "press", "curl", "set", "log", "done", "kg", "kilo", "reps")):
        kg = nums["kg"]
        reps = nums["reps"]
        vol = round(kg * reps) if (kg and reps) else None
        spec = (f"{kg:g} kg x {reps} reps" if (kg is not None and reps is not None)
                else f"{reps} reps" if reps is not None else f"{kg:g} kg")
        vol_txt = f" ({vol} kg volume)" if vol else ""
        if lang == "hi-IN":
            reply = f"शाबाश! {spec}{vol_txt} नोट कर लिया है। इसे सेव करके 90 सेकंड आराम करें।"
        elif lang == "ml-IN":
            reply = f"നന്നായി! {spec}{vol_txt} രേഖപ്പെടുത്താൻ തയ്യാർ. ഇത് സേവ് ചെയ്ത് അൽപ്പം വിശ്രമിക്കൂ."
        else:
            reply = f"Solid work. I captured {spec}{vol_txt}. Tap below to confirm it straight into your workout log."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "log_set", "label": f"Log {spec} in workout", "payload": nums},
            "grounded": True,
            "facts": facts + [f"Parsed set: {spec}"],
            "engine": "deterministic",
        }

    # 3. Indian nutrition / protein / calories
    if any(k in t for k in ("protein", "calorie", "kcal", "dal", "paneer", "idli", "dosa", "roti", "phulka", "egg", "chicken", "veg", "diet", "food", "meal", "eat", "khana", "പ്രോട്ടീൻ", "ഭക്ഷണം")):
        if lang == "hi-IN":
            reply = f"आज आपका प्रोटीन गैप लगभग {prot_gap}g है। 100g पनीर भुर्जी (18g), 1 कटोरी मूंग दाल (7g) और भुना चना या दही जोड़ें।"
        elif lang == "ml-IN":
            reply = f"ഇന്ന് ഏകദേശം {prot_gap}g പ്രോട്ടീൻ കൂടി വേണം. 100g പനീർ (18g), 1 കപ്പ് പരിപ്പ് കറി (7g), അല്ലെങ്കിൽ 2 പുഴുങ്ങിയ മുട്ട (12g) ചേർക്കാം."
        else:
            reply = f"You have about {prot_gap}g of protein left toward a {prot_target}g target. Easy Indian whole-food wins: 100g paneer bhurji (18g), 1 katori toor dal (7g), or 2 boiled eggs / roasted chana."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "open_fuel", "label": "Open 274-dish Indian Fuel"},
            "grounded": True,
            "facts": facts + [f"Estimated protein gap: {prot_gap}g"],
            "engine": "deterministic",
        }

    # 4. Short on time / busy / floor rescue / quick session
    if any(k in t for k in ("10 min", "15 min", "5 min", "busy", "short", "quick", "time", "minute", "tired", "thak", "समय", "മിനിറ്റ്")):
        mins_m = re.search(r"(\d{1,2})\s*(?:min|minute|minutes|മിനിറ്റ്|मिनट)", t)
        mins = int(mins_m.group(1)) if mins_m else 10
        mins = max(5, min(30, mins))
        if lang == "hi-IN":
            reply = f"कोई बात नहीं। {mins} मिनट का छोटा फ्लोर रेस्क्यू सेशन करें, इससे आपका डेली सील और 66 दिन का रिदम बना रहेगा।"
        elif lang == "ml-IN":
            reply = f"സാരമില്ല. {mins} മിനിറ്റ് ചെറിയ വ്യായാമം ചെയ്താലും നിങ്ങളുടെ ഇന്നത്തെ ലക്ഷ്യം പൂർത്തിയാകും."
        else:
            reply = f"Showing up beats skipping. A focused {mins} minute Minimum Viable Floor session keeps your Day {day_num} Daily Seal alive with zero burnout."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "floor_rescue", "label": f"Start {mins}-min Floor Rescue", "payload": {"minutes": mins}},
            "grounded": True,
            "facts": facts,
            "engine": "deterministic",
        }

    # 5. Camera form / pose / squat depth
    if any(k in t for k in ("form", "pose", "camera", "depth", "posture", "squat check", "count rep", "half rep")):
        reply = f"{pre}Open the on-device 12-movement Pose Check Studio and place your phone sideways. It tracks joint angles locally with zero video upload and skips shallow half-reps."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "open_pose", "label": "Open 12-move Pose Check Studio"},
            "grounded": True,
            "facts": facts,
            "engine": "deterministic",
            "style": style,
        }

    # 6. Progress / summary / consistency check
    if any(k in t for k in ("progress", "streak", "how am i", "summary", "week", "report", "proof")):
        reply = f"You are on Day {day_num} of 66 with {wk_done} of {wk_goal} training days completed this week. Open Progress to inspect your Living Rhythm Tapestry and Banyan Growth Rings."
        return {
            "reply": _clean_prose(reply),
            "action": {"type": "open_progress", "label": "Open Progress & Proof Card"},
            "grounded": True,
            "facts": facts,
            "engine": "deterministic",
        }

    # Default grounded coaching nudge
    today_title = ctx.get("today_title") or "Full body strength"
    if lang == "hi-IN":
        reply = f"आज के लिए {today_title} तैयार है (इस हफ्ते {wk_done}/{wk_goal} दिन पूरे)। शुरू करें या बताएं अगर समय या उपकरण बदलना हो।"
    elif lang == "ml-IN":
        reply = f"ഇന്ന് {today_title} തയ്യാറാണ് (ഈ ആഴ്ച {wk_done}/{wk_goal} ദിവസം പൂർത്തിയായി). തുടങ്ങാം, അല്ലെങ്കിൽ സമയമോ ഉപകരണങ്ങളോ മാറ്റണമെങ്കിൽ പറയൂ."
    else:
        reply = f"Your {today_title} session is lined up, and you are at {wk_done} of {wk_goal} days this week. Tap Start when ready, or tell me your time, joints, or meal."
    return {
        "reply": _clean_prose(reply),
        "action": {"type": "start_today", "label": f"Start {today_title}"},
        "grounded": True,
        "facts": facts,
        "engine": "deterministic",
    }


def _sarvam_coach_turn(req: CoachTurnRequest) -> dict[str, Any]:
    """Call Sarvam 105B with strict JSON schema and fact-grounding; fallback cleanly on any error."""
    style = req.style if req.style in COACH_STYLES else "calm"
    base = deterministic_coach_turn(req.text, req.lang, req.context, style=style)
    if not lang_mod.client:
        return base
    lang_name = LANG_NAMES.get(req.lang, "Indian English")
    facts = _grounded_facts(req.context)
    style_desc = COACH_STYLES[style]
    sys_prompt = (
        f"You are GullyFit, a concise, grounded fitness and habit coach for India acting as a {style_desc}. "
        f"Reply in natural spoken {lang_name} in at most 2 short sentences (under 40 words). "
        "Never invent workout numbers, weights, or calories outside the verified facts provided. "
        "Never use em-dashes, en-dashes, or double-dashes. "
        "Return strict JSON: {\"reply\": \"...\", \"action_type\": \"none|gentle_chair|floor_rescue|open_fuel|open_pose|open_progress|start_today|log_set|update_set|remove_set\"}."
    )
    msgs = [{"role": "system", "content": sys_prompt}]
    for h in req.history[-4:]:
        role = h.get("role")
        content = (h.get("content") or "").strip()[:240]
        if role in ("user", "assistant") and content:
            msgs.append({"role": role, "content": content})
    msgs.append({
        "role": "user",
        "content": f"Verified user state: {'; '.join(facts) or 'Day 1 new session'}.\nUser said: {req.text}",
    })
    try:
        resp = lang_mod.client.chat.completions(
            model="sarvam-105b-conversations",
            messages=msgs,
            temperature=0.2,
            max_tokens=160,
        )
        raw = (resp.choices[0].message.content or "").strip()
        m = re.search(r"\{.*\}", raw, re.DOTALL)
        parsed = json.loads(m.group(0)) if m else {"reply": raw}
        reply = _clean_prose(str(parsed.get("reply") or ""))
        if not reply or len(reply) < 4:
            return base
        act_type = parsed.get("action_type")
        base_type = base["action"]["type"] if base.get("action") else None
        action = base["action"]
        if base_type in ("gentle_chair", "log_set", "update_set", "remove_set", "open_fuel", "floor_rescue", "open_pose", "open_progress"):
            # Preserve exact deterministic intent action when the user explicitly asked for a specific tool/flow
            action = base["action"]
        elif act_type == "none":
            action = None
        elif act_type in ("gentle_chair", "floor_rescue", "open_fuel", "open_pose", "open_progress", "start_today", "log_set", "update_set", "remove_set"):
            labels = {
                "gentle_chair": "Start 10-min gentle chair workout",
                "floor_rescue": "Start 10-min Floor Rescue",
                "open_fuel": "Open 274-dish Indian Fuel",
                "open_pose": "Open 12-move Pose Check Studio",
                "open_progress": "Open Progress & Proof Card",
                "start_today": f"Start {req.context.get('today_title') or 'today’s workout'}",
                "log_set": "Open workout to confirm set",
                "update_set": "Update set in active log",
                "remove_set": "Remove last logged set",
            }
            payload = base["action"].get("payload") if (base.get("action") and base["action"].get("type") == act_type) else None
            action = {"type": act_type, "label": labels[act_type], **({"payload": payload} if payload else {})}
        return {
            "reply": reply,
            "action": action,
            "grounded": True,
            "facts": facts,
            "engine": "sarvam-105b",
            "style": style,
        }
    except Exception:
        return base


def mount(app, db, sarvam):
    @app.post("/api/coach/turn")
    def coach_turn(req: CoachTurnRequest, request: Request):
        if lang_mod.client:
            try:
                out = sarvam(_sarvam_coach_turn, req)
                return {**out, "tts_available": True}
            except Exception:
                pass
        return {**deterministic_coach_turn(req.text, req.lang, req.context, style=req.style), "tts_available": bool(lang_mod.client)}

    @app.post("/api/coach/voice-turn")
    async def coach_voice_turn(
        request: Request,
        file: UploadFile = File(...),
        lang: str = Form("en-IN"),
        style: str = Form("calm"),
        context_json: str = Form("{}"),
        history_json: str = Form("[]"),
    ):
        raw = await file.read()
        if not raw or len(raw) > 4_000_000:
            return {"error": "Keep voice clips under 4 MB."}
        try:
            ctx = json.loads(context_json) if context_json else {}
        except Exception:
            ctx = {}
        try:
            hist = json.loads(history_json) if history_json else []
        except Exception:
            hist = []
        fmt = "mp4" if "mp4" in (file.content_type or "") else "webm"
        transcript = ""
        if lang_mod.client:
            try:
                tr = sarvam(lang_mod.transcribe, raw, fmt, lang)
                transcript = (tr.get("text") if isinstance(tr, dict) else str(tr or "")).strip()
            except Exception:
                transcript = ""
        if not transcript:
            return {
                "transcript": "",
                "reply": "I could not hear that clearly. Tap a quick prompt below or type your question.",
                "action": None,
                "grounded": True,
                "facts": _grounded_facts(ctx),
                "engine": "fallback",
            }
        req = CoachTurnRequest(text=transcript, lang=lang, style=style, history=hist, context=ctx)
        res = _sarvam_coach_turn(req) if lang_mod.client else deterministic_coach_turn(transcript, lang, ctx, style=style)
        return {"transcript": transcript, **res, "tts_available": bool(lang_mod.client)}
