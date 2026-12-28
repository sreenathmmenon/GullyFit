# GullyFit

**Plan a workout in your own words. Hear each cue in your language. Pick up next time from the sets you actually finished.**

GullyFit is a voice-first training app for home and the gym. Tell it how much time you have, what equipment is available and what you want to work on. It builds a session you can change, shows you each movement and keeps a training log you can use to plan the next one.

**11 coaching languages** · **65 exercises** · **23 interactive 3D guides** · **42 filmed demonstrations** · **20 built-in workouts**

[Try the spoken set timer](https://gullyfit-production.up.railway.app/) · [Run the voice editor](#run-locally) · [Explore the Sarvam integrations](#where-gullyfit-uses-sarvam)

> **What you can run here**
>
> Start with a set, [ask about the reps you finished](#ask-about-a-set), then review your week. The [strength timer](#try-a-set-in-under-a-minute) runs directly in your browser. Export your log and use the [weekly review](#review-your-week) to compare the same days of two weeks. The [coach’s voice editor](#voice-editor) runs locally with your own Sarvam key. The full training app is maintained separately.

## Ten minutes, a chair and a wall

> “I have ten minutes at home. Just a chair and a wall. Keep it easy, no floor exercises.”

In the full app, open **Today → Plan a session → Describe**. Speak or type the request. **Preview changes** shows what GullyFit understood before it changes the plan.

| Time available | Equipment | Effort | Leave out |
| --- | --- | --- | --- |
| 10 minutes | Chair + wall | Light day | Floor work |

In one test, **Apply to preview** showed three exercises with an estimated duration of seven minutes. Tap **Sit to stand** to watch the chair movement in 3D. Choose **Side** to see the motion in profile, slow it down, or tap **Hear cue** to listen in your chosen language. You can inspect the whole session before starting the clock.

**On a busy gym floor**, you can set **Finish by**, pin the lifts you care about and see how much time each set, rest and equipment change takes. If a bench is occupied, mark it busy and switch exercises. When it frees up, return to the unfinished sets. If you have to leave early, **Fit my time** shortens the remaining plan and preserves the work you’ve logged.

## Inside the training app

### Start with what you have

- **A goal and a schedule.** Choose a starting point, from a first session to a return after a break. Build a 2–12 week program with two to five training days per week. Set different equipment and time budgets for each day, save setups for the places you train, or start an unplanned session with **Train freely**.
- **A routine from a coach.** Open **Workouts → From a message** to paste a routine or use a voice note. **Import sheet** reads a photographed plan into editable rows. Check the exercise names, sets, reps and loads before using them. Paired exercises can alternate as supersets.
- **A movement you can describe but can’t name.** Search by description, compare the suggested exercises and inspect the equipment. Add your own variations with personal names, setup notes and cues.
- **A clock instead of a rep target.** Time a run, hold or loaded carry. Use a stopwatch or alternate work and recovery intervals without touching the screen between rounds. Distance and duration have their own history.

**When your week changes**, move a session on the calendar, check for overlaps or open a missed workout when you have time. If you arrive late, rebuild the plan against its original finish time. Compare the revised set counts before accepting them.

### Keep your place between sets

| During a session | What GullyFit does |
| --- | --- |
| You put the phone down | **Follow workout** carries the pace, spoken counts and rests across sets. **Guided set** lets you practise one set at a time. Confirm what you completed before logging. |
| You want to check a number | **Voice log** can capture up to six sets together. When word timings are available, tap a number to replay that part of the recording. Correct one row without redoing the rest. |
| You use two dumbbells | Enter the weight of each dumbbell and check the combined load. Two 12.5 kg dumbbells count as 25 kg. Switch between kg and lb, use a one-handed keypad or copy the previous set. |
| The suggested weight isn’t on the rack | Enter the plates, dumbbells or machine settings you have. Check which loads you can make and see how to load the bar. |
| You change the plan halfway through | Track warm-ups separately, add drop sets, record reps in reserve and mark a set taken to failure. Review skipped or unfinished work before finishing. |

**What a spoken log preserves.** Say “Forty kilos, ten reps, then eight” and review the two entries. You can also type `40 kg × 10,8@2` in **Multiple sets**. The optional `@2` means you had two reps in reserve on the second set. The total is **720 kg** across 18 reps. If you correct the second set to seven, the total becomes **680 kg**. Your target stays separate from the result.

While the rest clock runs, pull up your last session, read a setup note or check the next lift. The workout bar brings you back to the active set. If you close the browser with recovery enabled, you can review the draft when you return.

### Review movement on your device

Open **Today → Review a set** with a demonstration or a local video. Mark one rep, find similar movements, and compare two reps side by side at the same point in the motion. Step through the recording in tenths of a second or replay at half speed.

Camera counters estimate reps for squats and simultaneous dumbbell curls. Video review runs on the device. You decide which count to save. A demonstration never writes to the log. Camera angle, occlusion and incomplete movements can change the estimate. These tools help you inspect timing and movement. They cannot assess technique or determine whether an exercise is suitable for you.

### See what changed and plan the next session

**What weight could I repeat for three sets of eight?** Say you lifted 50, 47.5 and 45 kg for eight reps each. Your best single set that day was 50 kg. The load you sustained across all three sets was **45 kg**. **Strength records** answers both questions and shows the sets behind the result.

- Compare two sessions lift by lift. Search notes and exercise names, review effort, correct a completed session and check the proposed targets for next time against your available equipment.
- Set weekly targets by muscle group. If your target is six sets, you’ve completed three and your program includes two more, you can see the one set still unplanned. Switch from the week to a month or your whole training year.
- Track strength goals, body measurements and relative strength. Compare equal periods or inspect the sessions behind a trend.
- Bring over a **Hevy, Strong or GullyFit CSV**. Review imported history, repeat a workout or undo an import. Create a **PDF training report** or save a page as **PNG**. Choose the dates, sessions, weights and set details to include before sharing it yourself.

## Voice and offline training

**When the browser blocks the microphone**, the session planner keeps your draft and shows permission guidance and **Retry microphone**. Open **Other ways to enter a request** to use keyboard dictation or choose a voice memo up to 15 seconds long. A selected file is sent only when you choose **Send audio to Sarvam**. Live recording sends when you stop or after 15 seconds. Review the transcript before applying changes.

In a mobile layout check, the same spoken request in M4A and WebM produced the same four choices shown above. The check used a synthesized recording in both formats. Microphone access still depends on the phone and browser.

**Before going offline**, open **Offline training → Download for offline use** on a personal device. Save the exercise cues for your routine and coaching language separately.

| Available after download | Needs a connection |
| --- | --- |
| View saved workouts, demonstrations and 3D guides. Hear bundled counts, rest alerts and saved exercise cues. Log sets, timed activities and measurements. | Transcribe new speech, generate new coaching audio, scan a sheet, search by meaning, change the schedule or sync across devices. |

Reconnect and check **Sync now**. If two copies disagree, you can inspect the differences and back up the device log before resolving them. **Recover after closing** is a separate opt-in for unfinished sessions. Linked browsers can be disconnected individually.

The full app associates a training profile with a browser cookie. Back up your log before clearing site data. Offline copies and exported reports can contain readable personal information. Keep them on devices you trust. Online voice, language and document features send the relevant audio, text, image or catalog material to Sarvam. Crop personal details from workout sheets.

## Where GullyFit uses Sarvam

A spoken request can become a plan, an exercise cue or a training record. The action you choose determines which service runs. You can inspect the transcript and the proposed changes before using them.

| Sarvam product | Role in GullyFit | Where to try it |
| --- | --- | --- |
| [Saaras v4](language.py#L19-L42) | Transcribes a request, a set or a recap. Word timings support replay of individual numbers. | Record “Change only ball four to high.” Check the editable transcript. |
| [Sarvam 105B](language.py#L44-L91) · `sarvam-105b-conversations` | Extracts preferences and set details, or matches the description of a movement to the exercise library. | **Apply call** proposes an edit to the fourth direction. |
| [Sarvam Prism](coaching.py#L116-L149) | Checks proposed changes against what the person said. | The [review step](server.py#L157-L172) holds uncertain changes for clarification. |
| [Token Factory](coaching.py#L44-L80) · `embeddinggemma-2` | Ranks workouts by meaning so people can search in everyday language. | Search for “catches above my head” in **Find a drill**. Check the [ranked matches](tests/token_factory.py). |
| [Document AI](coaching.py#L151-L222) | Reads photographed workout sheets into rows for review. | **Read card** extracts six ordered directions from the [sample card](practice-card.png). |
| [Dictate](coaching.py#L96-L114) | Turns a recorded training note into punctuated text. | Review the note before choosing **Add to notes**. |
| [Mayura / Sarvam Translate](coaching.py#L83-L94) · `sarvam-translate:v1` | Translates exercise instructions and rest cues. | Translate an English note into Hindi while keeping the directions intact. |
| [Bulbul v3](language.py#L94-L102) | Speaks exercise cues, countdowns and rest alerts. | Choose Tamil and press **Play over**. The [standalone timer](docs/index.html) uses bundled recordings. |
| [Content Studio · Dubbing](build_cues.py) | Creates Hindi and Tamil versions of an English coaching cue, with timed captions. | Open **How to log a shorter set** below the timer. Switch language and play. All three recordings work offline. |
| [Voice Agents · Samvaad](set_checkin.py) | Listens to a short set recap over a live audio session and returns what it heard, a reply and spoken playback when available. | [Ask about a set](#ask-about-a-set) with a short voice note. No phone number or dialler is involved. |
| [Sarvam Cowork](cowork_review.py) | A private weekly review agent compares completed sets over matching days. Planned sets stay separate. | [Review a timer export](#review-your-week). Check exactly what leaves your computer before asking for a review. |

<details>
<summary>Trace one search and one correction in the public code</summary>

**Find a drill.** The [search control](web/coach.mjs#L79-L90) sends a phrase to the [editor server](server.py#L107-L110). Token Factory converts the query and six drill descriptions into 768-dimensional vectors. The [ranking step](coaching.py#L44-L80) compares them and shows three suggestions. In the example above, **High catches** ranked first. The six slots stay unchanged until you select a drill.

**Change a single direction.** The sample card reads **← ↑ → → ↑ ←**. Asking for a high fourth ball changes it to **← ↑ → ↑ ↑ ←**. The editor holds the edit if Prism requests clarification or returns a confidence below 0.8. **Undo** restores the previous sequence.

</details>

## Eleven spoken languages

Choose **Coach language** to change the voice used for coaching. The full app also recognises built-in exercise names in ten Indian scripts alongside English. Try **गोब्लेट स्क्वाट** in the exercise library. Menus stay in English. The standalone timer includes five recorded numbers in each language.

| Language | Voice code | Language | Voice code |
|---|---|---|---|
| Bengali · বাংলা | `bn-IN` | Gujarati · ગુજરાતી | `gu-IN` |
| Hindi · हिन्दी | `hi-IN` | Kannada · ಕನ್ನಡ | `kn-IN` |
| Malayalam · മലയാളം | `ml-IN` | Marathi · मराठी | `mr-IN` |
| Odia · ଓଡ଼ିଆ | `od-IN` | Punjabi · ਪੰਜਾਬੀ | `pa-IN` |
| Tamil · தமிழ் | `ta-IN` | Telugu · తెలుగు | `te-IN` |
| English (India) | `en-IN` | | |

[Check the audio](tests/test_spoken_sets.py) with `python3.11 -m unittest discover -s tests -p 'test_spoken_sets.py' -v`. It checks all 55 clips against the browser picker, including timing, sound data and the boundaries of each recording.

## Try a set in under a minute

The standalone timer counts down while you lift. You log the reps you actually finish. **No account, microphone or API key required.**

<p><img src="guide/pace.png" width="245" alt="Tamil countdown for a two-rep target"> <img src="guide/review.png" width="245" alt="Reviewing one completed rep at 40 kg against a target of two"></p>

1. [Open the timer](https://gullyfit-production.up.railway.app/). Choose **Tamil**, **2 reps** and **1.5 seconds** per rep. Tap **Hear a sample** to check the volume.
2. Tap **Start set**. After three counts, listen for **இரண்டு** and **ஒன்று**. For longer sets, a tone marks the early reps and a voice counts down the last five.
3. Select **Bench press**, enter **1** under **Actual reps** and **40** under **Added kg**. Tap **Save set**. You should see one rep against a target of two and **40 kg lifted**.
4. Refresh and change the saved entry to two reps. The same row now contributes **80 kg**. Export as CSV or delete the entry.

**Finishing early?** Choose **Pause → Finish early & review**. Enter what you completed. The timer controls pace and doesn't measure movement. Switching tabs pauses the countdown. For bodyweight exercises, enter zero added kg. Enter the combined weight for a pair of dumbbells.

[The standalone page](docs/index.html) fits in a single 1.96 MB file, including the audio. Save it locally to use it offline. Entries stay in browser storage for that site or file. Export before clearing storage or changing devices. Private windows and local files may have temporary storage.

## Ask about a set

“I finished eight out of ten reps.” The spoken check-in should keep ten as the target and eight as the completed count. In the full app, open **Review working sets → Ask about your last set**, record or select a short clip, preview it and choose **Send voice note**. Compare the transcript to what you said. Only you can change the log.

The standalone [voice check-in](set_checkin.py) accepts the same kind of clip. Use Python 3.11 and install the optional SDK with `python -m pip install sarvam-conv-ai-sdk==1.1.1`. In [Sarvam Voice Agents](https://docs.sarvam.ai/voice-agents/build/agent/versioning), create an agent with a greeting asking how many reps the person finished. Commit version 1 with these instructions.

> Ask one question at a time. Keep the planned target separate from completed reps. Confirm the latest correction. If a number is unclear, ask for it. Give a short reply in the user’s language. Never claim to save a set or change a workout. Avoid medical advice.

Set `GF_SAMVAAD_ORG_ID`, `GF_SAMVAAD_WORKSPACE_ID`, `GF_SAMVAAD_APP_ID` and `GF_SAMVAAD_API_KEY` in the environment of the machine running the script. This uses a separate Voice Agents credential. Keep it out of browser code. Record a short phrase and convert it to a mono 16 kHz WAV with FFmpeg.

```sh
ffmpeg -i note.m4a -ac 1 -ar 16000 -t 10 note.wav
python set_checkin.py note.wav
python set_checkin.py note.wav --send --output reply.wav
```

Only the last command sends audio to Sarvam and can use credits. It opens a WebSocket using a random session identifier, streams the clip after the greeting and closes the session. The SDK calls this audio mode `CALL`. It uses no telephony connection. Compare **Heard** and **Coach** before logging the set. If spoken audio is available, open the new reply file. Use `--language hi-IN` for Hindi, or any supported voice code configured on your agent.

## Review your week

A ten-rep target and eight completed reps tell different stories. Save eight in the timer. When you export the log, the review counts this as one completed set. It compares Monday through today with those same weekdays last week using your computer’s local time. A missing previous week stays unknown.

After the [Python setup](#run-locally), export your log as CSV and run this command with its path.

```sh
python weekly_csv.py GullyFit-sets.csv
```

The preview works offline. It shows the exact message derived from the file. Exercise names, weights, dates and individual rows stay on the device. Use `--language hi-IN` to request Hindi, or another code from the voice table.

For an online review, create one private, owner-only agent called **GullyFit Weekly Review** in Sarvam Cowork. Disable tools and connections. Give it these instructions.

> Review only the supplied totals in the requested language. Compare matching days only when both counts are available. Distinguish planned from completed sets. Give one short observation and one practical logging suggestion. Avoid medical advice, exercise prescriptions and assumptions about goals.

With `SARVAM_API_KEY` set for that account, add `--send` to the command. This starts a new Cowork conversation and can use credits. The response is a suggestion. The CSV stays unchanged. The [adapter](cowork_review.py) uses the Cowork conversation service, which may change independently of the Python SDK.

### Rebuild the spoken guide

The timer already includes the recordings. To create a new set with your own Sarvam account, install FFmpeg, set `SARVAM_API_KEY` and run these commands from the repository root.

```sh
python build_cues.py
python pack_cues.py
```

Bulbul produces the English source. Content Studio dubs it into Hindi and Tamil using a preset voice and exports the audio and subtitle timings. The [packer](pack_cues.py) bundles the three recordings and captions in the timer. Generation uses credits. Rerunning the first command resumes the saved job in `cue-output/`. Keep that directory local.

## Voice editor

In the [local editor](#run-locally), start with the [printed practice card](practice-card.png) or speak a sequence from scratch. This editor uses **L** for left, **R** for right and **H** for high.

| Say | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| “Twice to the left, twice to the right, then two high.” | ← | ← | → | → | ↑ | ↑ |
| “Change only ball four to high.” | ← | ← | → | **↑** | ↑ | ↑ |

Choose **Record**, speak and press **Stop & send**. Recording sends automatically at 15 seconds. **Discard** cancels before upload. You can also type the instruction. Review the transcript, press **Apply call** and check the highlighted positions. Choose a slot to correct it by hand. All six directions are required for playback.

A literal list of six known cues uses the [local vocabulary](coaching.py#L225). Natural language instructions use the model. Counted phrases in English and Hindi have an additional local check. Editing the text during a request prevents an older reply from overwriting the new instruction.

Use **Undo** to reverse the last edit. Choose the playback language independently of the recording language. **Play over** highlights each position as you hear it. **Stop** ends playback. Switching tabs stops recording and playback.

## Run locally

These commands start the voice editor. For the timer, open [docs/index.html](docs/index.html) directly in a browser.

Use Python 3.11 and a current browser. Start in the repository root on macOS or Linux.

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

In Bash or Zsh, run the first line by itself. Paste your Sarvam key at the hidden prompt and press Enter. Then run the last two lines.

```sh
read -rs SARVAM_API_KEY
export SARVAM_API_KEY
python -m uvicorn server:app --host 127.0.0.1 --port 8791
```

Open [the editor](http://127.0.0.1:8791/). Stop the server with Ctrl+C and run `unset SARVAM_API_KEY` when finished. To try only the direction buttons and Undo, run the server without a key. Voice, text interpretation and audio playback need a valid key and use Sarvam credits.

## Reproduce the checks

The local tests cover the server, language rules, card validation and bundled audio. They need no credentials or running server.

```sh
python -m unittest discover -s tests -v
```

With the configured editor running, use a second terminal in the same environment. These commands spend API credits. Run one at a time and allow a minute between suites.

```sh
python tests/token_factory.py          # three ranked matches, High catches first
python tests/live.py                   # create, edit, speak and transcribe
python tests/live.py --languages       # request three WAV directions per language
python tests/roundtrip.py hi-IN ta-IN  # compare six spoken cues with their transcript
python tests/roundtrip.py              # repeat for all eleven languages
```

For the card, dictation and translation checks, use **Prepare a drill** and follow the [examples above](#where-gullyfit-uses-sarvam). Use a cropped PNG or JPEG with six numbered English directions. Missing rows or unknown directions require correction. Check the note and its translation before use.

## Privacy and limits for the standalone tools

Run on loopback only. This editor has no user authentication or persistent session storage. The server reads the key from its environment. Audio, text and draft directions for the requested operations go to Sarvam. The server caches generic spoken directions in memory. It does not write recordings or transcripts to disk. A reload clears the editor. Do not expose this development server or put credentials in the repository.

If the microphone is unavailable, check site permissions or type the call. If audio fails, check the server key, service access and network, then retry. The local server allows up to 45 provider operations per rolling minute.

Search sends the query and generic descriptions to Sarvam. **Read card** sends the prepared image. Dictation sends the selected recording and translation sends the note. Keep personal information out of the examples. The strength timer keeps its log in the browser and makes no requests to these APIs.

## Spoken edit evaluation

<details>
<summary>See the ten-language correction test, results and limitations</summary>

In a run of [the multilingual test](tests/multilingual.py), the editor recovered the initial six calls and changed only ball four in **10 of 10 trials**. Each language used synthesized speech. The same edit was requested in every language. Human voices, accents and noisy practice grounds need separate checks.

Each row shows the initial order and the result after requesting a high catch on ball four. **L**, **R** and **H** stand for left, right and high.

| Language | Six calls | After correction |
| --- | --- | --- |
| Bengali | LRHRLH | LRHHLH |
| Gujarati | RHLRHL | RHLHHL |
| Hindi | HLRLRH | HLRHRH |
| Kannada | LHRLHR | LHRHHR |
| Malayalam | RHLRLL | RHLHLL |
| Marathi | HRLLRH | HRLHRH |
| Odia | RHLRHL | RHLHHL |
| Punjabi | LHRLRH | LHRHRH |
| Tamil | RHLRHL | RHLHHL |
| Telugu | LRHLRH | LRHHRH |

Run `python tests/multilingual.py` with the configured server running, after a minute without other tests. Set the key in the test process environment too. This opt-in evaluation makes billable calls. It stores synthesized audio and observed transcripts in a local directory excluded from git. Run one language with `python tests/multilingual.py ta-IN`.

The trial starts from a six-direction audio sequence, transcribes it with Saaras, applies a spoken fourth-ball edit using 105B and Prism and reconstructs playback from the actual Bulbul cues. Literal direction lists are checked against the cue vocabulary. The edited order must match all six expected targets. A held edit is recorded as a failed attempt. Results can vary by run and phrasing.

The round-trip evaluation uses short, synthesized cues. For example, “high” was once transcribed as “hype” in English. A recovered order can still contain transcription errors. These checks do not measure accuracy with people speaking in a noisy room.

</details>
