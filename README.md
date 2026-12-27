# GullyFit · Train by ear

**[Start a spoken set](https://gullyfit-production.up.railway.app/)** · [Save the offline version](https://github.com/sreenathmmenon/GullyFit/raw/refs/heads/main/docs/index.html) · [Run the coach’s voice editor](#run-locally) · [Eight Sarvam integrations](#where-gullyfit-uses-sarvam)

You planned eight reps. You finished seven. At 40 kg, that’s **280 kg lifted**. GullyFit keeps the target of eight alongside the seven you logged. Set your pace, put the phone down and hear the countdown in your language.

The **strength timer** runs in a browser with 55 spoken cues in 11 languages. The **local voice editor** lets a coach turn a recording or printed drill into an ordered set of cues. Speak in English, correct one direction and play the sequence in Tamil. Both tools let you check the numbers or directions before using them.

<p><img src="guide/pace.png" width="245" alt="Tamil countdown for a two-rep target"> <img src="guide/review.png" width="245" alt="Reviewing one completed rep at 40 kg against a target of two"></p>

## Try a set in under a minute

1. [Open the timer](https://gullyfit-production.up.railway.app/). Choose **Tamil**, **2 reps** and **1.5 seconds** per rep. Tap **Hear a sample** to check the volume.
2. Tap **Start set**. After three counts, listen for **இரண்டு** and **ஒன்று**. For longer sets, a tone marks the early reps and a voice counts down the last five.
3. Select **Bench press**, enter **1** under **Actual reps** and **40** under **Added kg**. Tap **Save set**. You should see one rep against a target of two and **40 kg lifted**.
4. Refresh and change the saved entry to two reps. The same row now contributes **80 kg**. Export as CSV or delete the entry.

**Finishing early?** Choose **Pause → Finish early & review**. Enter what you completed. The timer controls pace and doesn't measure movement. Switching tabs pauses the countdown. For bodyweight exercises, enter zero added kg. Enter the combined weight for a pair of dumbbells.

[The standalone page](docs/index.html) fits in a single 1.96 MB file, including the audio. Save it locally to use it offline. No account, microphone or API key is needed. Entries stay in browser storage for that site or file. Export before clearing storage or changing devices. Private windows and local files may have temporary storage.

## Where GullyFit uses Sarvam

The live strength timer uses bundled **Bulbul** recordings. The [local editor](#run-locally) uses all eight Sarvam products with your own key. The examples show what happened in a Chrome test using the public source, a printed sample and synthesized English speech.

| Product | Action | Observed result |
| --- | --- | --- |
| [Token Factory](coaching.py#L44-L80) · `embeddinggemma-2` | Search for “catches above my head” in **Find a drill**. | **High catches** ranked first among six patterns. Three suggestions appeared. The six slots stayed empty until selection. |
| [Document AI](coaching.py#L151-L222) | Read the [practice card](practice-card.png). | The preview recovered **← ↑ → → ↑ ←** in printed order. **Use these six** applied it. |
| [Saaras v4](language.py#L19-L42) | Record “Change only ball four to high.” | The editable transcript read “Change only ball 4 to high.” The sequence stayed intact. |
| [Sarvam 105B](language.py#L44-L91) · `sarvam-105b-conversations` | Press **Apply call** with the transcript and six current slots. | The model proposed **← ↑ → ↑ ↑ ←**. Only the fourth direction changed. |
| [Sarvam Prism](coaching.py#L116-L149) | Review the proposal against the request and original sequence. | The [server](server.py#L157-L172) accepted the single edit. The server holds edits if Prism asks for clarification or its confidence is below 0.8. **Undo** restored the card. |
| [Dictate](coaching.py#L96-L114) | Send an English audio note, check the result, then choose **Add to notes**. | “Start on the left and finish on the right.” Both directions survived. |
| [Mayura / Sarvam Translate](coaching.py#L83-L94) · `sarvam-translate:v1` | Translate the reviewed English note to Hindi. | “बाईं ओर से शुरू करें और दाईं ओर समाप्त करें।” The six cues stayed in place. |
| [Bulbul v3](language.py#L94-L102) | Select Tamil and press **Play over**. | All six cues played in order. The strength timer also uses [timed segments of bundled recordings](docs/index.html#L621-L642). |

**Search by meaning**

[Token Factory’s EmbeddingGemma 2](https://docs.sarvam.ai/api/token-factory/models/embeddinggemma-2) turns each of the six descriptions and the query into a 768-dimensional vector through `POST /v2/embeddings`. The editor caches the description vectors in memory and ranks the normalized vectors by dot product. Follow the [search control](web/coach.mjs#L79-L90) → [server route](server.py#L107-L110) → [model and ranking](coaching.py#L44-L80) → [live check](tests/token_factory.py).

## Voice editor

Start with the printed six-direction drill above, or try a spoken sequence from scratch. This editor uses **L** for left, **R** for right and **H** for high.

| Say | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| “Twice to the left, twice to the right, then two high.” | ← | ← | → | → | ↑ | ↑ |
| “Change only ball four to high.” | ← | ← | → | **↑** | ↑ | ↑ |

Choose **Record**, speak and press **Stop & send**. Recording sends automatically at 15 seconds. **Discard** cancels before upload. You can also type the instruction. Review the transcript, press **Apply call** and check the highlighted positions. Choose a slot to correct it by hand. All six directions are required for playback.

A literal list of six known cues uses the [local vocabulary](coaching.py#L225). Natural language instructions use the model. Counted phrases in English and Hindi have an additional local check. Editing the text during a request prevents an older reply from overwriting the new instruction.

Choose the playback language independently of the recording language. **Play over** highlights each position as you hear it. **Stop** ends playback. Switching tabs stops recording and playback.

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

## Run locally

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

The 24 local tests cover the server, language rules, card validation and bundled audio. They need no credentials or running server.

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

## Privacy and limits

Run on loopback only. This editor has no user authentication or persistent session storage. The server reads the key from its environment. Audio, text and draft directions for the requested operations go to Sarvam. The server caches generic spoken directions in memory. It does not write recordings or transcripts to disk. A reload clears the editor. Do not expose this development server or put credentials in the repository.

If the microphone is unavailable, check site permissions or type the call. If audio fails, check the server key, service access and network, then retry. The local server allows up to 45 provider operations per rolling minute.

Search sends the query and generic descriptions to Sarvam. **Read card** sends the prepared image. Dictation sends the selected recording and translation sends the note. Keep personal information out of the examples. The strength timer keeps its log in the browser and makes no requests to these APIs.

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

The round-trip evaluation uses short, synthesized cues. For example, “high” was once transcribed as “hype” in English. A recovered order can still contain transcription errors. These checks do not measure accuracy with people speaking in a noisy room.
