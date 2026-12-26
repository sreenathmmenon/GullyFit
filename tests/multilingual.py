"""Reproducible black-box check of the local staged editor. Uses real Sarvam credits."""

from pathlib import Path
import sys, io, json, time, wave, datetime, hashlib, urllib.request, os

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))
import language

ROOT = ROOT / "evidence"
API = "http://127.0.0.1:" + str(int(os.environ.get("GULLYFIT_PORT", "8791")))
CASES = {
    "bn-IN": "শুধু চতুর্থ বলটা উপরে বদলে দাও।",
    "gu-IN": "ફક્ત ચોથો બોલ ઉપર બદલો.",
    "hi-IN": "सिर्फ चौथी गेंद को ऊपर कर दो।",
    "kn-IN": "ನಾಲ್ಕನೇ ಚೆಂಡನ್ನು ಮಾತ್ರ ಮೇಲಕ್ಕೆ ಬದಲಿಸಿ.",
    "ml-IN": "നാലാമത്തെ പന്ത് മാത്രം മുകളിലേക്ക് മാറ്റൂ.",
    "mr-IN": "फक्त चौथ्या चेंडूची दिशा वरती बदला.",
    "od-IN": "କେବଳ ଚତୁର୍ଥ ବଲକୁ ଉପରକୁ ବଦଳାନ୍ତୁ।",
    "pa-IN": "ਸਿਰਫ਼ ਚੌਥੀ ਗੇਂਦ ਨੂੰ ਉੱਪਰ ਕਰ ਦਿਓ।",
    "ta-IN": "நான்காவது பந்தை மட்டும் மேலே மாற்றவும்.",
    "te-IN": "నాలుగో బంతిని మాత్రమే పైకి మార్చండి.",
}
SEQS = [
    "LRHRLH",
    "RHLRHL",
    "HLRLRH",
    "LHRLHR",
    "RHLRLL",
    "HRLLRH",
    "RHLRHL",
    "LHRLRH",
    "RHLRHL",
    "LRHLRH",
]


def post(path, obj=b"", mime="application/json"):
    data = json.dumps(obj).encode() if isinstance(obj, dict) else obj
    req = urllib.request.Request(
        API + path, data=data, headers={"X-Gullyfit": "1", "Content-Type": mime}
    )
    with urllib.request.urlopen(req, timeout=36) as response:
        raw = response.read()
        return (
            raw
            if response.headers.get_content_type() == "audio/wav"
            else json.loads(raw)
        )


def combine(parts, seq):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        for i, k in enumerate(seq):
            with wave.open(io.BytesIO(parts[k])) as f:
                if not i:
                    out.setparams(f.getparams())
                if f.getparams()[:3] != out.getparams()[:3]:
                    raise ValueError("format")
                out.writeframes(f.readframes(f.getnframes()))
                out.writeframes(
                    bytes(f.getframerate() // 6 * f.getnchannels() * f.getsampwidth())
                )
    return buf.getvalue()


def save(row, kind, wav):
    with wave.open(io.BytesIO(wav)) as f:
        if not f.getnframes() or not any(f.readframes(f.getnframes())):
            raise ValueError("silence")
    name = f"{row['code']}-{row['attempt']}-{kind}.wav"
    (ROOT / "audio" / name).write_bytes(wav)
    row[kind] = {"file": name, "sha256": hashlib.sha256(wav).hexdigest()}


def test(row):
    code = row["code"]
    parts = {k: post("/api/cue?lang=" + code + "&target=" + k) for k in "LRH"}
    wav = combine(parts, row["expected"])
    save(row, "call", wav)

    def apply(audio, draft, name):
        transcript = post("/api/hear?lang=" + code, audio, "audio/wav")["text"]
        row[name + "Text"] = transcript
        response = post("/api/interpret", {"spoken": transcript, "draft": draft})
        if "review" in response:
            row["review"] = response["review"]
        actual = response["targets"]
        row[name + "Result"] = actual
        return actual

    initial = apply(wav, [""] * 6, "call")
    row["exact"] = initial == list(row["expected"])
    edit = language.speak(row["editPrompt"], code)
    save(row, "edit", edit)
    final = apply(edit, initial, "edit")
    row["exact"] = initial == list(row["expected"])
    row["isolated"] = final == initial[:3] + ["H"] + initial[4:] and initial[3] != "H"
    if all(final):
        save(row, "replay", combine(parts, final))


if __name__ == "__main__":
    if not language.client:
        raise SystemExit("Configure SARVAM_API_KEY first")
    os.umask(0o077)
    log = ROOT / "runs.jsonl"
    ROOT.mkdir(exist_ok=True)
    passed = 0
    with urllib.request.urlopen(API + "/api/config", timeout=4) as r:
        config = json.load(r)
    if not config["ready"]:
        raise SystemExit("Local editor needs credentials")
    (ROOT / "audio").mkdir(exist_ok=True)
    for index, code in enumerate(sys.argv[1:] or CASES):
        if code not in CASES:
            raise SystemExit("Use a supported Indian language code")
        if index:
            time.sleep(10)
        attempt = (
            1 + sum(json.loads(s)["code"] == code for s in log.read_text().splitlines())
            if log.exists()
            else 1
        )
        row = dict(
            code=code,
            attempt=attempt,
            name=config["cues"][code]["name"],
            expected=SEQS[list(CASES).index(code)],
            editPrompt=CASES[code],
            time=datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        )
        try:
            test(row)
        except Exception as exc:
            row["error"] = (
                type(exc).__name__
                + " "
                + str(getattr(exc, "code", getattr(exc, "status_code", "")))
            )
        with log.open("a") as out:
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
        print(
            code,
            row.get("callText"),
            row.get("callResult"),
            row.get("editText"),
            row.get("isolated"),
            row.get("error", ""),
            flush=True,
        )

        passed += int(
            bool(row.get("exact") and row.get("isolated") and row.get("replay"))
        )
    total = len(sys.argv[1:] or CASES)
    print(f"Exact six and isolated edit: {passed}/{total}")
    if passed != total:
        sys.exit(1)
