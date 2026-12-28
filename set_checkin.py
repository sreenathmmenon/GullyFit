"""Spoken set check-in using Sarvam Voice Agents over a web socket. No telephony."""
import argparse
import asyncio
import base64
import io
import logging
import os
from pathlib import Path
import uuid
import wave

LANGUAGES = dict(zip(
    "en-IN hi-IN ta-IN te-IN kn-IN ml-IN mr-IN bn-IN gu-IN pa-IN od-IN".split(),
    "English Hindi Tamil Telugu Kannada Malayalam Marathi Bengali Gujarati Punjabi Odia".split(),
))
RATE = 16000
MAX_BYTES = 330000


def config():
    keys = ("ORG_ID", "WORKSPACE_ID", "APP_ID", "API_KEY")
    cfg = {k: os.environ.get("GF_SAMVAAD_" + k) for k in keys}
    return cfg if all(cfg.values()) else None


def pcm(data):
    if len(data) > MAX_BYTES:
        raise ValueError("Clip too large")
    with wave.open(io.BytesIO(data), "rb") as f:
        if (f.getnchannels(), f.getsampwidth(), f.getframerate()) != (1, 2, RATE):
            raise ValueError("Expected mono PCM16 at 16 kHz")
        n = f.getnframes()
        frames = f.readframes(n)
        if not RATE // 2 <= n <= RATE * 10 or len(frames) != n * 2:
            raise ValueError("Invalid duration")
        return frames


def wav(frames):
    out = io.BytesIO()
    with wave.open(out, "wb") as f:
        f.setparams((1, 2, RATE, 0, "NONE", "NONE"))
        f.writeframes(frames)
    return out.getvalue()


async def exchange(frames, language, settings):
    from pydantic import SecretStr
    from sarvam_conv_ai_sdk import AsyncSamvaadAgent, InteractionConfig, InteractionType
    from sarvam_conv_ai_sdk.messages.types import UserIdentifierType
    from sarvam_conv_ai_sdk.tool import SarvamToolLanguageName
    logging.getLogger("sarvam_conv_ai_sdk.conversation").disabled = True
    conf = InteractionConfig(user_identifier_type=UserIdentifierType.CUSTOM,
        user_identifier=uuid.uuid4().hex, org_id=settings["ORG_ID"],
        workspace_id=settings["WORKSPACE_ID"], app_id=settings["APP_ID"],
        version=1, interaction_type=InteractionType.CALL, sample_rate=RATE,
        initial_language_name=SarvamToolLanguageName(LANGUAGES[language]))
    greeting = asyncio.Event()
    answered = asyncio.Event()
    chunks = bytearray()
    result = {}

    async def audio(message):
        if not greeting.is_set():
            if message.status == "completed":
                greeting.set()
            return
        if message.status == "failed":
            chunks.clear()
            return
        if len(chunks) < RATE * 2 * 24:
            chunks.extend(base64.b64decode(message.audio_base64, validate=True))
        if message.status == "completed":
            if result.get("reply") and len(chunks) >= RATE and len(chunks) % 2 == 0:
                result["audio"] = base64.b64encode(wav(bytes(chunks))).decode("ascii")
                answered.set()
            chunks.clear()

    async def transcript(message):
        if not greeting.is_set():
            return
        if message.role == "user":
            result.clear()
            result["heard"] = message.content.strip()[:500]
            answered.clear()
        elif message.role == "bot" and result.get("heard"):
            result["reply"] = message.content.strip()[:1000]

    agent = AsyncSamvaadAgent(api_key=SecretStr(settings["API_KEY"]), config=conf,
                              audio_callback=audio, transcript_callback=transcript)
    try:
        async with asyncio.timeout(39):
            await agent.start()
            if not await agent.wait_for_connect(timeout=6):
                raise TimeoutError
            # The audio stream needs input while the opening prompt is playing.
            for _ in range(180):
                if greeting.is_set():
                    break
                await agent.send_audio(bytes(1600))
                await asyncio.sleep(.05)
            if not greeting.is_set():
                raise TimeoutError
            data = bytes(12800) + frames + bytes(48000)
            for offset in range(0, len(data), 1600):
                await agent.send_audio(data[offset:offset + 1600])
                await asyncio.sleep(.05)
            try:
                await asyncio.wait_for(answered.wait(), timeout=16)
            except TimeoutError:
                if not result.get("reply"):
                    raise
            if not result.get("heard") or not result.get("reply"):
                raise ValueError("Incomplete response")
            return dict(result)
    finally:
        await asyncio.wait_for(agent.stop(), timeout=3)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("clip", type=Path)
    p.add_argument("--language", choices=LANGUAGES, default="en-IN")
    p.add_argument("--send", action="store_true", help="Send this clip to Sarvam Voice Agents")
    p.add_argument("--output", type=Path, help="Optional new WAV file for the reply")
    args = p.parse_args()
    try:
        with args.clip.open("rb") as source:
            frames = pcm(source.read(MAX_BYTES + 1))
    except (OSError, EOFError, ValueError, wave.Error):
        p.error("Choose a mono 16 kHz PCM16 WAV from 0.5 to 10 seconds.")
    if not args.send:
        print(f"Ready to review {len(frames)/(2*RATE):.1f} seconds. Add --send to share this clip.")
    else:
        settings = config()
        if not settings:
            p.error("Configure the Samvaad server environment first.")
        if args.output and args.output.exists():
            p.error("Choose a new output filename.")
        try:
            result = asyncio.run(exchange(frames, args.language, settings))
        except Exception:
            p.error("Check the SDK, agent version, workspace and connection.")
        print("Heard:", result["heard"])
        print("Coach:", result["reply"])
        if args.output and result.get("audio"):
            with args.output.open("xb") as f:
                f.write(base64.b64decode(result["audio"]))
