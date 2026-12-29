# GullyFit

**Plan a workout in your own words. Hear every cue in your language. Track strength, movement form, Indian nutrition, and 66-day consistency in one place.**

GullyFit is a voice-first training, biomechanics, nutrition, and habit-building application for home and the gym. Tell it how much time you have, what equipment is available, and what you want to work on. It builds a session you can inspect and adjust, guides every set with real athlete demonstrations and on-device pose analysis, logs Indian meals in natural language, and turns completed work into a clear record for your next session.

**11 coaching languages** · **65 exercises** · **42 filmed athlete demonstrations** · **23 interactive 3D guides** · **274 Indian foods** · **100% on-device pose studio with 1-photo limb calibration** · **Offline-ready**

[Open the Live App](https://gullyfit-app-production.up.railway.app/) · [Try the Standalone Spoken Timer](https://gullyfit-production.up.railway.app/) · [Run Locally](#run-locally) · [Explore the 11 Sarvam Integrations](#where-gullyfit-uses-sarvam)

---

## Product Tour

<table>
  <tr>
    <td><img src="docs/screenshots/today-light.jpg" alt="GullyFit Silk Gallery Daylight Today Command Stage" width="100%"></td>
    <td><img src="docs/screenshots/today-dark.jpg" alt="GullyFit Evening Slate Dark Mode Today Command Stage" width="100%"></td>
  </tr>
  <tr>
    <td align="center"><b>Silk Gallery Daylight</b>: Asymmetric 2-column Command Stage, 5-card Exercise Filmstrip, Kinetic Pulse 4-arc dial, and Sarvam AI Studio.</td>
    <td align="center"><b>Evening Slate Dark</b>: High-contrast low-glare dark theme with 1-tap theme switching and full parity across every view.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/pose-studio.jpg" alt="GullyFit Real-Person HD Video Pose Studio with AR Angle HUD and Body Calibration" width="100%"></td>
    <td><img src="docs/screenshots/live-coach.jpg" alt="GullyFit Talk to GullyFit Live Sarvam Voice Coach" width="100%"></td>
  </tr>
  <tr>
    <td align="center"><b>On-Device Real-Person Pose Studio</b>: Real filmed athlete HD videos (zero stick figures), translucent AR joint-angle HUD, half-rep detection, and local 1-photo limb-proportion calibration.</td>
    <td align="center"><b>Talk to GullyFit (Live Sarvam Voice Coach)</b>: Two-way multilingual coaching across 11 Indian languages with barge-in, fact-grounding, and 1-tap executable actions.</td>
  </tr>
</table>

---

## What GullyFit Does End to End

### 1. Voice-First Session Planning & Busy-Gym Strength Engine
* **Describe your session in plain speech or text** ("10 minutes, chair and wall, keep it gentle, no floor work" or "35 min gym push day"). **Preview changes** lets you verify every extracted constraint before applying it.
* **Busy-gym floor controls:** Set **Finish by** to fit a hard clock, mark occupied equipment busy to switch lifts and return later, track warm-ups, drop sets, supersets, RIR, plate/rack math, and kg/lb dumbbell totals.
* **Spoken multi-set logging:** Say up to six sets at once ("40 kg, 10 reps, then 8") with word-level audio replay to verify or correct any number before saving.
* **2 to 12 week training programs**, calendar drag/rescheduling, Hevy/Strong/GullyFit CSV import, and PDF/PNG progress reports.

### 2. Real-Person On-Device Pose Studio & 1-Photo Body Calibration
* **Zero stick figures or synthetic mannequins:** Every movement preview uses real filmed athlete HD video (`web/demos/front.mp4`, `curl.mp4`, `dip.mp4`, `ohp.mp4`, `lunge.mp4`, `walk.mp4`, `dead.mp4`, `bbrow.mp4`, `bench.mp4`, `side.mp4`, `calfm.mp4`, `lat.mp4`) overlaid with a translucent AR joint-angle protractor HUD.
* **Strict rep validation:** Tracks full controlled range-of-motion cycles across 12 movement families (Squats / Sit-to-Stand, Biceps / Hammer Curls, Push-Ups / Wall Push-Ups, Overhead Press, Lunges / Split Squats, Standing March, Deadlift / Hip Hinge, Bent-Over / Cable Row, Bench / Chest Press, Lateral Raise, Standing Calf Raise, and Lat Pulldown / Pull-Up), counts full reps, flags shallow half-reps, and computes deterministic form scores.
* **Personal Body-Proportion Calibration (100% On-Device):** Upload a standing photo, click Try sample photo for an instant local test, or enter height in cm. MediaPipe (`pose.task`) runs locally in the browser worker (photos and camera video never leave the device) to measure femur-to-torso and arm-to-torso proportions and calibrate personal target depth angles.
* **Immediate safety boundary:** One-tap **I feel pain, stop** halts tracking immediately and recommends a comfortable variation.

### 3. Live Sarvam Voice Coach & Scheduled Check-In Calls
* **Talk to GullyFit (`coach_live.py`, `web/live-coach.mjs`):** Conversational two-way voice coach across 22 Indian languages (11 offline-ready voice packs plus 11 online Sarvam languages) with 3 selectable coach styles (Calm Mentor, Strict Spotter, Energetic Coach), barge-in interrupt, spoken mid-set edit/delete commands, fact-grounded provenance, and 1-tap executable UI actions (opening Indian Fuel, swapping a workout, starting Pose Studio, or logging sets).
* **Scheduled Accountability Calls (`call_alerts.py`, `web/call-alerts.mjs`):** Weekly, twice-weekly, or bi-weekly Sarvam Samvaad check-ins with selectable Calm Mentor, Strict Spotter, and Energetic Coach trainer personalities plus in-app Bulbul v3 voice briefs.

### 4. Indian Fuel (274 Dishes + Natural-Language Meal Parser) & Wearables HUD
* **274 Indian staples (`nutrition.py`, `web/fuel.mjs`):** Regional coverage across North, South, East, and West Indian home meals (idli, dosa, matta rice, paneer, dal, curd, eggs, poha, roti, fish curry, and more) with a natural-language multi-dish meal parser ("2 idli, 1 bowl sambar, 2 boiled eggs").
* **Cross-Platform Wearables & Watch HUD (`biometrics.py`, `web/wearables.mjs`, `web/watch-hud.mjs`):** Works on iOS (Apple Health Shortcut), Android (Health Connect webhook), and BLE heart-rate monitors alongside a live Watch-style active set HUD.

### 5. 66-Day Habit Architecture & Offline Training
* **Kinetic Pulse 4-Arc Dial (`web/vitality-rings.mjs`):** Unifies Move, Habits, Recovery, and Fuel into one daily score without guilt streaks.
* **3-Phase 66-Day Horizon (`resolutions.py`, `web/resolution.mjs`):** Replaces empty day-1 grids with clear milestones (Spark, Rhythm, Identity), daily micro-wins, and shareable Proof Cards (`1080x1920`).
* **Opt-In Offline Mode (`offline.py`, `web/offline-worker.js`):** Cache workouts, filmed demonstrations, 3D guides, and 11-language audio counts for zero-signal gym basements, then sync on reconnect.

---

## Where GullyFit Uses Sarvam (11 Integrations)

| Sarvam Product | Role in GullyFit | Source in This Repository |
| --- | --- | --- |
| **Saaras v4** | Transcribes session requests, multi-set logs, and live coach speech with word timing for number replay. | [language.py](language.py), [server.py](server.py) |
| **Sarvam 105B** | Extracts workout constraints, structured sets, natural-language meal logs, and grounded coach responses. | [adapt.py](adapt.py), [training.py](training.py), [coach_live.py](coach_live.py), [series.py](series.py), [journal.py](journal.py) |
| **Sarvam Prism** | Verifies proposed edits and logged numbers against original speech, holding uncertain values for review. | [coaching.py](coaching.py), [training.py](training.py), [series.py](series.py), [journal.py](journal.py) |
| **Token Factory** (`embeddinggemma-2`) | Ranks exercises and workout routines by meaning so users can search in everyday phrases. | [coaching.py](coaching.py), [training.py](training.py) |
| **Document AI** | Reads photographed paper workout routines into editable structured rows. | [coaching.py](coaching.py), [training.py](training.py), [web/plan-sheet.mjs](web/plan-sheet.mjs) |
| **Dictate** | Converts recorded training notes into clean punctuated journal entries. | [coaching.py](coaching.py), [server.py](server.py) |
| **Mayura / Sarvam Translate** | Translates exercise cues, instructions, and coaching feedback across Indian languages. | [coaching.py](coaching.py), [training.py](training.py) |
| **Bulbul v3** | Synthesizes natural spoken cues, rep countdowns, rest alerts, and live coach voice replies. | [language.py](language.py), [training.py](training.py), [coach_live.py](coach_live.py), [web/audio/](web/audio/) |
| **Content Studio · Dubbing** | Produces multilingual coaching audio packs with synchronized captions for offline playback. | [build_cues.py](build_cues.py), [pack_cues.py](pack_cues.py) |
| **Voice Agents · Samvaad** | Runs live private audio set check-ins and scheduled voice accountability reviews. | [set_checkin.py](set_checkin.py), [call_alerts.py](call_alerts.py) |
| **Sarvam Cowork** | Generates privacy-preserving weekly training comparisons across matching days from exported logs. | [cowork_review.py](cowork_review.py), [weekly_csv.py](weekly_csv.py) |

---

## Eleven Coaching Languages

| Language | Voice Code | Language | Voice Code |
| --- | --- | --- | --- |
| Bengali · বাংলা | `bn-IN` | Gujarati · ગુજરાતી | `gu-IN` |
| Hindi · हिन्दी | `hi-IN` | Kannada · ಕನ್ನಡ | `kn-IN` |
| Malayalam · മലയാളം | `ml-IN` | Marathi · मराठी | `mr-IN` |
| Odia · ଓଡ଼ିଆ | `od-IN` | Punjabi · ਪੰਜਾਬੀ | `pa-IN` |
| Tamil · தமிழ் | `ta-IN` | Telugu · తెలుగు | `te-IN` |
| English (India) | `en-IN` | | |

---

## Run Locally

Requires Python 3.11+ (and Node.js 20+ for JS biomechanics tests).

```sh
python3.11 -m pip install -r requirements.txt
export SARVAM_API_KEY="your-sarvam-key"   # optional for offline/manual/local pose features
uvicorn server:app --host 0.0.0.0 --port 8080
```

Open `http://127.0.0.1:8080/` in your browser. All core training, manual logging, real-person Pose Studio, Indian nutrition catalog, wearables webhook, and 66-day habit features work locally even without a Sarvam API key; set `SARVAM_API_KEY` to enable live transcription, translation, Document AI scanning, and live voice synthesis.

### Standalone Offline Spoken Timer

Open [docs/index.html](docs/index.html) directly in any browser (or visit https://gullyfit-production.up.railway.app/) for a zero-dependency 1.96 MB single-file strength timer with bundled spoken rep countdowns across all 11 languages.

### Run Automated Tests

```sh
# Backend & API unit tests (training, nutrition, live coach, wearables, resolutions, spoken sets, cowork, voice check-in)
python3.11 -m unittest discover -s tests -p 'test_*.py' -v

# Biomechanical pose validation tests (all 12 movement families, full-rep & half-rep detection, deterministic form report)
node tests/pose_validation.mjs
```
