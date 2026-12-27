# GullyFit · Strength training by ear

**[Start a spoken set](https://gullyfit-production.up.railway.app/)** · [Download for offline use](https://github.com/sreenathmmenon/GullyFit/raw/refs/heads/main/docs/index.html) · [Explore the voice editor](#voice-editor)

When both hands are on the bar, the last place you want to look is your phone. Choose a pace, listen to the last five reps in your language and record what you actually lifted. If you stop at seven out of eight, GullyFit keeps both numbers. Your training total uses seven.

## Try a set in under a minute

1. Choose **Tamil**, **2 reps** and **1.5 seconds** per rep. Tap **Hear a sample** to check the volume.
2. Tap **Start set**. Three spoken counts give you time to get ready. Listen for **இரண்டு** and **ஒன்று**. For longer sets a tone marks each early rep.
3. Select **Bench press**. Change **Actual reps** to **1**, enter **40** in **Added kg** and tap **Save set**. The log should show one rep, a target of two and **40 kg lifted**.
4. Refresh. Edit that set to two reps. The same row now contributes **80 kg**. Export the log as CSV or delete the practice entry.

<p><img src="guide/pace.png" width="245" alt="Tamil countdown on rep one of two"> <img src="guide/review.png" width="245" alt="Reviewing one completed rep against a target of two at 40 kg"></p>

The timer sets a pace. You decide how many reps you completed. Use **Pause → Finish early & review** to enter the actual count, or **Log a set** to skip the timer. Switching tabs pauses the timer. For bodyweight exercises enter zero added kg. For a pair of dumbbells enter their combined weight.

The [standalone page](docs/index.html) includes the audio, timer, 12 exercises, editable history and export. Open the downloaded HTML file in a modern browser for offline use. No sign-in, microphone or API key is required. Sets stay in browser storage for that site or file. Storage can be temporary in private browsing or when opening a file directly. Export before clearing storage or switching devices.

## Eleven spoken languages

The countdown supports **ten Indian languages and English**. Each includes five spoken numbers generated with Sarvam Bulbul. Select any voice and tap **Hear a sample**. Controls are in English.

| Language | Voice code | Language | Voice code |
|---|---|---|---|
| Bengali · বাংলা | `bn-IN` | Gujarati · ગુજરાતી | `gu-IN` |
| Hindi · हिन्दी | `hi-IN` | Kannada · ಕನ್ನಡ | `kn-IN` |
| Malayalam · മലയാളം | `ml-IN` | Marathi · मराठी | `mr-IN` |
| Odia · ଓଡ଼ିଆ | `od-IN` | Punjabi · ਪੰਜਾਬੀ | `pa-IN` |
| Tamil · தமிழ் | `ta-IN` | Telugu · తెలుగు | `te-IN` |
| English (India) | `en-IN` | | |

[Check the audio](tests/test_spoken_sets.py) with `python3.11 -m unittest discover -s tests -p 'test_spoken_sets.py' -v`. It checks all 55 clips against the browser picker, including timing, sound data and the boundaries of each recording.

## Where GullyFit uses Sarvam

The strength page plays bundled Bulbul voices with the browser’s audio clock. The [local voice editor](#voice-editor) runs the live integrations below. Its input and playback languages can differ, so a coach can give an instruction in Hindi and a player can hear it in Tamil.

| Product | What it does | Implementation |
|---|---|---|
| Bulbul v3 | Speaks the countdown in the strength page and generates direction cues in the editor. | [Playback](docs/index.html#L621) · [Synthesis](language.py#L94-L102) |
| Saaras v4 | Turns a short spoken instruction into a transcript you can edit. | [Transcribe](language.py#L19-L42) |
| Sarvam 105B Conversations | Interprets the transcript against the current sequence and proposes changes. | [Interpret and validate](language.py#L44-L91) |
| Sarvam Prism | Checks the proposed edit. Disagreement or low confidence holds the change for review. | [Review](coaching.py#L116-L149) |
| **Token Factory** · `embeddinggemma-2` | Finds a drill by meaning. The server embeds the descriptions and query separately, normalizes the vectors and ranks by similarity. Only the player’s selection changes the sequence. | [Embedding request and ranking](coaching.py#L44-L81) · [Run the check](tests/token_factory.py) |
| Document AI | Reads the six numbered directions from a printed card for confirmation. | [Extract and check](coaching.py#L151-L223) |
| Dictate | Converts a recorded coaching note into editable text. | [Dictate](coaching.py#L96-L114) |
| Mayura / Sarvam Translate | Translates the reviewed note into the player’s language without changing the sequence. | [Translate](coaching.py#L83-L94) |

**Verify Token Factory.** With the [local server](#run-locally) running and configured, run `python tests/token_factory.py`. It sends “catches above my head” to the editor. The server calls [EmbeddingGemma 2](https://docs.sarvam.ai/api/token-factory/models/embeddinggemma-2) at `/v2/embeddings`. The check prints three ranked matches and checks for **High catches** first. It uses API credits. The same search is available under **Prepare a drill**.

## Voice editor

A coach can call a sequence once, correct a single direction by voice and play the corrected sequence at the athlete’s pace. Try the spoken example below, a [printed practice card](practice-card.png) or [a search by description](#bring-a-drill-to-the-field).


A friend calls **“Twice to the left, twice to the right, then two high.”** You decide the fourth ball should go high. Say **“Change only ball four to high.”** Check the highlighted edit and press **Play over**. The player can follow the spoken directions without looking down between calls.

| Ball | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Original | ← | ← | → | → | ↑ | ↑ |
| Edited | ← | ← | → | **↑** | ↑ | ↑ |

Practice runs on one device. Players need no account or camera. The person running the editor needs a Sarvam API key for the assisted features.

## Run locally

Use Python 3.11 and a current browser. From the repository root on macOS or Linux:

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Provide your own Sarvam key in the server environment. This example reads it without echoing it or putting it in shell history:

```sh
read -rs SARVAM_API_KEY
export SARVAM_API_KEY
python -m uvicorn server:app --host 127.0.0.1 --port 8791
```

Open [the editor](http://127.0.0.1:8791/). Stop the server with Ctrl+C and run `unset SARVAM_API_KEY` when finished. To try only the direction buttons and Undo, run the server without a key. Voice, text interpretation and audio playback need a valid key and use Sarvam credits.

## Try it

1. Set the input language. Record a short instruction or type the example above. Recording sends the audio when you press **Stop & send** or after 15 seconds. **Discard** cancels it before upload.
2. Check the transcript, then press **Apply call**. For incomplete calls, add the missing balls manually. Six are required to play. If you change your text while a request is pending, the older reply is ignored.
3. Apply the second instruction. Only ball four should change. Press **Undo** to restore the previous sequence, or choose a ball and direction to adjust it.
4. Pick a playback language and pace. Press **Play over**. Each ball lights up as you hear the cue. **Stop** ends playback. Recording and playback stop when you switch away from the tab.

## What runs where

| Integration | Input and result | Source |
|---|---|---|
| Saaras v4 | Short audio recording → editable transcript | [hear](language.py) |
| Sarvam 105B Conversations | Instruction and current six slots → proposed sequence or single edit | [parse_rule and apply](language.py) |
| Bulbul v3 | A fixed direction in the selected language → spoken cue | [speak](language.py) and [cue text](web/cues.json) |

[Server](server.py) validates inputs and limits requests. [Browser](web/editor.js) records audio, shows the changed positions, keeps the undo history and schedules playback. Simple counted phrases in English and Hindi also have an explicit local count check. An invalid or unsupported interpretation can be corrected manually.

**Cue languages** · Bengali, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu and English. The interface is in English. Input and playback languages are independent.

[See the ten language trials](#spoken-edit-evaluation) and the exact order recovered for each one.

## Reproduce the checks

The 24 local tests need no running server or API credentials.

```sh
python -m unittest discover -s tests -v
```

For live checks, start the configured server first. Run one command at a time in a second terminal. These spend API credits. Allow a minute between suites to clear the local rate limit.

```sh
python tests/live.py                    # create, edit, speak and transcribe
python tests/live.py --languages        # verify three WAV responses per language
python tests/roundtrip.py hi-IN ta-IN   # evaluate selected languages
python tests/roundtrip.py               # evaluate all eleven
```

The round-trip check assembles six Bulbul cues, sends the resulting audio to Saaras, and compares the final interpreted order with the original. The test prints transcripts so recognition errors remain visible.

On the earlier editor, all 33 spoken directions returned nonempty WAV audio. The final order matched the test sequence in all 11 languages after retrying Punjabi and Odia following a local rate limit. Some transcripts differed from the exact cue words, including “hype” for “high” in English. These were short, synthesized recordings of one sequence. Human speech, noisy rooms and physical mobile microphones need separate testing.

## Privacy and limits

Run on loopback only. This editor has no user authentication or persistent session storage. The server reads the key from its environment. Audio, text and draft directions for the requested operations go to Sarvam. The server caches generic spoken directions in memory. It does not write recordings or transcripts to disk. A reload clears the editor. Do not expose this development server or put credentials in the repository.

If the microphone is unavailable, check site permissions or type the call. If audio fails, check the server key, service access and network, then retry. The local server allows up to 45 provider operations per rolling minute.

## Bring a drill to the field

Open **Prepare a drill** with a configured server. For each feature, the server uses Sarvam only on request. Keep personal information out of all notes, audio and cards.

| Feature | How to try it | What to check |
|---|---|---|
| Token Factory · EmbeddingGemma 2 | Search for “catches above my head”. The app compares the query against six original drill descriptions. | Choose a suggestion before the over changes. |
| Document AI | Choose [this printable card](practice-card.png), inspect the preview and press Read card. | Expect left, high, right, right, high, left. Inspect the rows and press Use these six. Only numbered English cards are supported. |
| Sarvam Prism | Say “Change only ball four to high” on a complete over. | Prism checks the 105B proposal. Low confidence or a disagreement pauses the edit. Confirm the five other calls remain in place. |
| Dictate | Record or select a short player note. Check the preview, send the audio and review the finished text. | Add it to the note only after checking the words and numbers. |
| Sarvam Translate | Translate the note from its original language into the player's language. | Compare the texts side by side. The sequence and pace never change. |

[Provider adapter](coaching.py) · [Local API](server.py) · [Review controls](web/coach.mjs)

The local editor sends the chosen recording, cropped card, translation text or search query to the corresponding provider API. Imported calls require review. The template vectors are cached in memory. Only the explicitly listed web assets are served.

## Spoken edit evaluation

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
