# GullyFit

**India's multilingual AI strength coach, 66-day habit engine, 274-dish Indian nutrition tracker, and 100% on-device real-person pose studio, powered by Sarvam AI.**

[![Live App](https://img.shields.io/badge/Live%20Demo-gullyfit--app--production.up.railway.app-14533c?style=for-the-badge)](https://gullyfit-app-production.up.railway.app/)
[![Sarvam AI](https://img.shields.io/badge/Sarvam%20AI-22%20Indian%20Languages-563eb8?style=for-the-badge)](https://www.sarvam.ai/)
[![On-Device Vision](https://img.shields.io/badge/Pose%20Check-100%25%20On--Device%20MediaPipe-111317?style=for-the-badge)](#2-12-movement-real-person-on-device-pose-studio)
[![Tests](https://img.shields.io/badge/Verified-1400%2B%20UX%20%7C%2045%20FVT%20%7C%2018%20Live%20E2E-22c55e?style=for-the-badge)](#verification--test-coverage)

**Try it live right now (zero sign-up wall):** https://gullyfit-app-production.up.railway.app/  
Use the top-right **`Demo users`** menu to explore 4 pre-seeded isolated test accounts (**Arjun**, **Meera**, **Rohan**, and **Priya**) with real workouts, glowing Kinetic Pulse rings, Indian Fuel logs, and Wearables biometrics without affecting your own session, or click **`Guided tour`** for a 6-stop interactive walkthrough.

---

## Visual Tour (Live Production Screenshots)

| Silk Gallery Daylight (Today) | Evening Slate Dark (Today) |
|---|---|
| ![GullyFit Today Light](docs/today-light.jpg) | ![GullyFit Today Dark](docs/today-dark.jpg) |

| Plan a Session Composer | On-Device Real-Person Pose Studio |
|---|---|
| ![GullyFit Plan a Session](docs/composer-light.jpg) | ![GullyFit Pose Studio](docs/pose-studio.jpg) |

---

## Why GullyFit?

Most fitness apps fail Indian users for five concrete reasons:
1. **Language & voice friction:** Logging sets or describing constraints on a gym floor in English-only forms breaks focus.
2. **Western food databases:** Logging home-cooked dal, phulka, matta rice, idli, paneer bhurji, or chaas feels impossible.
3. **Fragile guilt-trap streaks:** One festival, travel week, or busy workday resets a 40-day streak to zero and causes users to quit.
4. **Cloud video privacy fears & toy stick figures:** Nobody wants to upload home workout videos to a server, and cartoon stick men do not teach real biomechanics.
5. **Hard sign-up walls & age/skill exclusion:** Beginners, returning lifters, and families using Simple Mode get abandoned by hardcore-only gym trackers.

GullyFit solves all five in one fast, offline-capable web application.

---

## Complete Feature Overview

### 1. Sarvam AI Voice, Live Coach & Scheduled Calls (22 Indian Languages)
- **22 Indian Languages + Native Scripts:** Hindi, Malayalam, Tamil, Telugu, Kannada, Bengali, Gujarati, Marathi, Punjabi, Odia, Assamese, Urdu, Kashmiri, Konkani, Manipuri, Nepali, Sanskrit, Santali, Sindhi, Bodo, Dogri, Maithili, and English.
- **Live Conversational AI Coach (`Talk to GullyFit`):** Powered by Sarvam `Saaras v3` (STT), `Sarvam-M` (LLM), and `Bulbul v3` (TTS), grounded directly in your real workout log, habits, biometrics, and nutrition (`Verified from your log`).
- **3 AI Trainer Personalities:** Switch between **Calm Mentor**, **Strict Spotter**, and **Energetic Coach** across both the Live AI Coach and Scheduled Check-In Calls.
- **Spoken Mid-Set Logging, Edit & Delete:** Log sets hands-free by voice and edit or remove the last logged set mid-workout (`update_set` / `remove_set`).
- **Executable Coach Actions:** Live coach replies include 1-tap action buttons that immediately switch to a 10-minute gentle chair session, trigger a Minimum Viable Floor workout, open 274-dish Indian Fuel, launch Pose Studio, or start Today's workout.
- **Scheduled Sarvam Samvaad Check-In Calls:** Weekly, twice-weekly, or bi-weekly accountability check-ins in your preferred language and trainer personality, with automatic **Pause on Life-Happens/travel/festival days**, **Skip if weekly goal is already met**, outbound Samvaad telephony support, and instant in-app voice brief fallback.
- **Voice Session Composer & Message Parser:** Describe a session by voice or upload a 15-second audio memo (`Describe in <Language>`), or paste a coach's WhatsApp routine (`From a message`) to generate a runnable workout.

### 2. 12-Movement Real-Person On-Device Pose Studio
- **12 Biomechanical Movement Families:** Squats / Sit-to-Stand, Biceps / Hammer Curls, Push-Ups / Wall Push-Ups, Overhead / Shoulder Press, Lunges / Split Squats, Standing March (Gentle), Hinge / Romanian Deadlift, Bent-Over Row, Bench / Floor Press, Lateral Raise, Calf Raise, and Lat Pulldown.
- **100% Real Filmed HD Athletes:** Zero stick figures and zero green 3D mannequins anywhere on primary screens; 42 real filmed movement demos and stills ship directly with the app.
- **100% On-Device MediaPipe WASM (`web/vision/`):** Runs locally in a Web Worker. Zero camera frames or photos ever leave your browser, and camera/microphone never auto-start without explicit action.
- **1-Photo Personal Body Calibration:** Upload a standing photo (or test with `Try sample photo` / enter height in cm) to estimate femur-to-torso and arm-to-torso proportions locally and adapt squat/push-up target joint angles to your anatomy.
- **5-Rep AI Biomechanics Scan & 0-100 Form Scorecard:** Live AR joint-angle HUD, range-of-motion depth bar, deterministic rep counting, automatic shallow half-rep detection, and a 0-100 score across Depth/ROM, Clean Reps, Tempo Control, and Peak Angle.
- **Instant Pain Stop (`I feel pain, stop`):** Single prominent safety control that halts pose tracking immediately and recommends a gentle seated or chair alternative.

### 3. 66-Day Habit Formation & Retention Science
- **Kinetic Pulse Concentric Multi-Arc Dial:** Tracks Move, Habits, Recover, and Fuel inside a 66-tick automaticity ring on Today.
- **66-Day Automaticity Horizon:** Structured 3-phase progression (Ignition Days 1-21, Momentum Days 22-45, Automaticity Days 46-66) based on habit-strength curves rather than fragile streaks.
- **Life-Happens Protection:** Travel, rest, and festival days pause decay automatically so real life never destroys consistency.
- **Minimum Viable Floor Rescue:** Drop to a 10-minute floor workout on busy days while keeping daily momentum intact.
- **Peak-End Session Stamp Recap:** Every finished workout logs Identity reflection, Joint Comfort check, and Tomorrow's calm anchor.
- **30-Day Interactive Demo & Shareable Proof Card Studio:** Preview 156 sets of realistic history without touching your real data, and export a 1080x1920 dark-mode Proof Card for sharing.

### 4. Real Gym-Floor & Home Workout Engine
- **Instant Today Filters & Full Composer (`Plan a session`):** Filter by Equipment (`Gym`, `Dumbbells`, `Bodyweight`, `Chair`, `Custom`), Duration (`5-90 min`), Focus, Finish-by deadline clock, pin/exclude moves, and 1-click `Another workout` instant shuffle.
- **Busy-Equipment Swapper (`Switch exercise`):** Mark occupied gym equipment mid-session to see immediately available swaps while preserving workout order, supersets, and rest timers.
- **Floor Utilities:** Warm-up ramp calculator, barbell plate/rack loader, drop-set & superset support, RIR tracking, editable set history, Compare All Sets, rest budget clock, high-contrast OLED **Watch HUD Mode**, and an interactive **Anatomical Muscle Map**.
- **Full Data Portability:** CSV import/export, local JSON backup, and zero-cloud 6-digit device pairing.

### 5. 274-Dish Indian Nutrition & Fuel Engine
- **274 Curated Indian Staples:** Grounded in ICMR-NIN nutrition profiles across regional Indian staples (phulka, toor dal, Kerala matta rice, idli, dosa, paneer bhurji, curd, eggs, chaas, rajma, poha, sattu, and more).
- **Natural-Language Multi-Dish Meal Parser:** Enter `"2 phulka, 1 katori toor dal, 100g paneer bhurji"` to parse dishes, portions, calories, and protein into editable rows before saving.
- **ICMR-NIN South Asian BMI & Hydration Tracker:** Optional adult BMI/protein targets calibrated for South Asian cutoffs, daily water/chaas/moru glass counter, and 10-minute post-meal walk cues.

### 6. Universal Wearables & Health Sync
- **Cross-Platform Webhook (`POST /api/integrations/webhook`):** Connect **Apple Health / Apple Watch** (via iOS Shortcuts), **Android Health Connect**, **Samsung Health**, **Garmin**, and **Fitbit** using a revocable `X-GullyFit-Sync` header token.
- **Direct Health Export Importer:** Upload and preview `.xml`, `.zip`, `.gpx`, `.tcx`, `.fit`, `.csv`, and `.json` files into steps, sleep, resting heart rate, HRV, and body weight history.

### 7. Privacy-First Accounts, Accessibility & Dual Themes
- **Zero Day-1 Sign-Up Wall + PKCE Google Sign-In & Clean Log Out:** Start instantly in Private Guest Mode; connect Google anytime (`openid email profile` only, atomic 22-table merge) and log out cleanly with one tap (unlinks device, rotates/clears `gf` cookie, resets browser state).
- **Simple Mode & 1-Tap Family / Coach Quick-Start Links:** Larger touch targets, 4-tab simplified mobile dock, optional chair/wall preset, WhatsApp handoff links with preselected Indian language (`/?simple=1&chair=1&lang=ml-IN`), and shareable Trainer/Physio routine packs.
- **Silk Gallery Daylight & Evening Slate Dark Themes:** Calming porcelain light mode (`#fbfbfa`) and obsidian dark mode (`#0c0f14`), responsive across desktop, tablet, and mobile.

---

## System Architecture

```mermaid
flowchart LR
    U["Browser PWA (Mobile / Tablet / Desktop)"] -->|"REST + Cookie Auth"| API["FastAPI Backend (server.py)"]
    U -->|"On-Device Web Worker (Zero Video Upload)"| MP["MediaPipe PoseLandmarker WASM (web/vision/)"]
    API --> DB["SQLite Training, Habits, Fuel, Biometrics & Auth DB"]
    API -->|"STT Saaras v3 · LLM Sarvam-M · TTS Bulbul v3"| SAR["Sarvam AI APIs"]
    API -->|"Scheduled Check-In Calls"| SAM["Sarvam Samvaad Telephony"]
    API -->|"PKCE S256 OAuth (openid email profile)"| GGL["Google Identity"]
    W["Apple Health / Health Connect / Garmin / FIT / GPX"] -->|"X-GullyFit-Sync Webhook or File Upload"| API
```

---

## Sarvam AI Integration Map

| Module | Sarvam Capability | User-Facing Feature |
|---|---|---|
| `coach_live.py` + `web/live-coach.mjs` | `Saaras v3` STT + `Sarvam-M` LLM + `Bulbul v3` TTS | Live 22-language conversational coach with 3 personalities, log grounding, spoken set edits, and executable actions |
| `call_alerts.py` + `web/call-alerts.mjs` | `Sarvam Samvaad` + `Bulbul v3` TTS | Scheduled weekly / 2x-weekly / bi-weekly trainer check-in calls with Life-Happens pause and personality styles |
| `language.py` + `server.py` (`/api/hear`, `/api/say`, `/api/training/compose`) | `Saaras v3` STT + `Sarvam-M` + `Bulbul v3` | Voice-to-workout composer, voice memos, spoken set logging, and multilingual audio cues |
| `nutrition.py` + `web/fuel.mjs` | Natural-language parsing + ICMR-NIN 274-dish DB | Indian multi-dish meal parsing across regional dish names and household measures |

---

## Local Setup & Run

```bash
git clone https://github.com/sreenathmmenon/GullyFit.git
cd GullyFit
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8080
```

Open `http://127.0.0.1:8080` in Chrome or Safari.

### Optional Environment Variables

| Variable | Purpose |
|---|---|
| `SARVAM_API_KEY` | Enables live Sarvam `Saaras v3` STT, `Sarvam-M` LLM, and `Bulbul v3` TTS |
| `GF_GOOGLE_CLIENT_ID` & `GF_GOOGLE_CLIENT_SECRET` | Enables 1-tap PKCE Google Sign-In and multi-device sync |
| `GF_GOOGLE_REDIRECT_URI` | Explicit OAuth callback URI (`https://<your-domain>/auth/google/callback`) |
| `SARVAM_SAMVAAD_API_KEY` & `SARVAM_SAMVAAD_AGENT_ID` | Enables outbound PSTN phone calls via Sarvam Samvaad (falls back cleanly to in-app voice briefs when unset) |

---

## Verification & Test Coverage

All suites run against the real server and real Chromium browser with zero mocked UI screens:
- **Live Production E2E Flows 1-12:** `18/18` passed (`0` console errors, `0` HTTP 404s, `0` API errors across Homepage alignment, `Another workout`, `Plan a session`, `Switch exercise`, `Finish workout` recap, 12-move Pose Studio + `Try sample photo` + 5-rep scan, Live Coach 3 personalities -> 274-dish Fuel, Coach Calls 3 personalities, Wearables webhook, Dark Mode inner pages, Tablet `768x1024`, Mobile `390x844`, and Malayalam Simple Mode `360x800`).
- **Automated UX Audit:** `1,413/1,413` checks passed across all core views.
- **End-to-End Functional Verification (FVT):** `45/45` flows passed.
- **5-Viewport Responsive Audit:** `16/16` views passed with `0px` horizontal overflow.
- **12-Movement Pose Biomechanics Unit Suite:** `5/5` passed (`node tests/pose_validation.mjs`).
- **Google Auth & Sign-Out Security Check:** Verified PKCE S256 flow, 22-table merge, and `POST /api/auth/signout` device unlink + `gf` cookie expiration (`Max-Age=0`).

---

## License & Third-Party Notices

See [web/credits.html](web/credits.html) for bundled open-source libraries, fonts, and MediaPipe model attributions.
