# GullyFit · Call an over

Turn a spoken instruction into six cricket practice cues. Change one ball without repeating the other five, then listen in the language you prefer.

A friend calls **“Twice to the left, twice to the right, then two high.”** You decide the fourth ball should go high. Say **“Change only ball four to high.”** Check the highlighted edit and press **Play over**. The player can follow the spoken directions without looking down between calls.

| Ball | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Original | ← | ← | → | → | ↑ | ↑ |
| Edited | ← | ← | → | **↑** | ↑ | ↑ |

Built for the **Sarvam Year-End Hackathon · Hit the Gym**. This release covers creating, editing and playing a practice over on one device. No sign-in or camera required.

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

### What runs where

| Integration | Input and result | Source |
|---|---|---|
| Saaras v4 | Short audio recording → editable transcript | [hear](language.py) |
| Sarvam 105B Conversations | Instruction and current six slots → proposed sequence or single edit | [parse_rule and apply](language.py) |
| Bulbul v3 | A fixed direction in the selected language → spoken cue | [speak](language.py) and [cue text](web/cues.json) |

[Server](server.py) validates inputs and limits requests. [Browser](web/editor.js) records audio, shows the changed positions, keeps the undo history and schedules playback. Simple counted phrases in English and Hindi also have an explicit local count check. An invalid or unsupported interpretation can be corrected manually.

**Cue languages** · Bengali, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu and English. The interface is in English. Input and playback languages are independent.

## Reproduce the checks

Offline tests run without a server or API credentials:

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

**December 26 test run.** All 33 spoken directions returned nonempty WAV audio. The final order matched the test sequence in all 11 languages after retrying Punjabi and Odia following a local rate limit. Some transcripts differed from the exact cue words, including “hype” for “high” in English. These were short, synthesized recordings of one sequence. Human speech, noisy rooms and physical mobile microphones need separate testing.

## Privacy and limits

Run on loopback only. This editor has no user authentication or persistent session storage. The server reads the key from its environment. Audio, text and draft directions for the requested operations go to Sarvam. The server caches generic spoken directions in memory. It does not write recordings or transcripts to disk. A reload clears the editor. Do not expose this development server or put credentials in the repository.

If the microphone is unavailable, check site permissions or type the call. If audio fails, check the server key, service access and network, then retry. The local server allows up to 45 provider operations per rolling minute.
