"""Create the optional between-set guide with Bulbul + Content Studio Dubbing."""
import base64
import os
from pathlib import Path
import time
from urllib.parse import urlparse
from urllib.request import urlopen
from sarvamai import SarvamAI
from pydantic import ValidationError

CUE = ("Before the next set, check your last one. If you aimed for ten reps but finished eight, "
       "save eight. You can change the target before the next round. Take your time. "
       "Start again when you're ready.")
TARGETS = ["hi-IN", "ta-IN"]
FORMATS = ["audio", "srt"]


def prepare(client, path):
    if not path.exists():
        response = client.text_to_speech.convert(text=CUE, language_code="en-IN", model="bulbul:v3",
            speaker="shubh", output_audio_codec="wav", request_options={"max_retries": 0})
        path.write_bytes(base64.b64decode(response.audios[0], validate=True))
    record = path.parent / ".dub-job"
    if record.exists():
        return record.read_text().strip()
    job = client.dubbing.create(source_language_code="en-IN", target_language_codes=TARGETS,
        export_options=FORMATS, voice_cloning=False, voice_id="ishita", num_speakers=1,
        editor_flow=False, job_name="Between sets", request_options={"max_retries": 0}).data
    client.dubbing.upload(job.upload_url, path)
    record.write_text(job.job_id)
    try:
        client.dubbing.start(job_id=job.job_id, request_options={"max_retries": 0})
    except ValidationError:
        # Some SDK versions reject a successful start response. Poll the same job.
        if not client.dubbing.get_live_status(job_id=job.job_id).data.status:
            raise
    return job.job_id


def collect(client, directory, job_id):
    wanted = {(lang, kind) for lang in TARGETS for kind in FORMATS}
    for _ in range(80):
        status = client.dubbing.get_live_status(job_id=job_id).data.status
        print("Content Studio", status, flush=True)
        if status in {"failed", "deleted"}:
            raise RuntimeError("Dubbing stopped")
        if status in {"completed", "partial_failure"}:
            exports = client.dubbing.get_export_status(job_id=job_id, limit=100).data.exports or []
            for item in exports:
                key = item.target_language, item.export_type
                if key not in wanted or item.status != "completed" or item.is_stale:
                    continue
                if not item.download_url or urlparse(item.download_url).scheme != "https":
                    continue
                with urlopen(item.download_url, timeout=40) as response:
                    content = response.read(12_000_001)
                if not 0 < len(content) <= 12_000_000:
                    raise ValueError("Invalid export size")
                (directory / ".".join(key)).write_bytes(content)
                wanted.remove(key)
            if not wanted:
                return
        time.sleep(15)
    raise TimeoutError("Rerun to resume this job without creating a second one.")


if __name__ == "__main__":
    output = Path("cue-output")
    output.mkdir(exist_ok=True)
    provider = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"], timeout=45)
    try:
        collect(provider, output, prepare(provider, output / "en-IN.wav"))
    except Exception as e:
        print(type(e).__name__, getattr(e, "status_code", "Check the job in Content Studio."))
        raise SystemExit(1) from None
