"""Export only the voice feature shared with the public GullyFit workspace."""
import json
from pathlib import Path

base = Path(__file__).resolve().parent
out = base / 'release'
for path in [out, out / 'web',out/'language.py',out/'web/cues.json',out/'web/mark.svg']:
    if path.is_symlink():
        raise RuntimeError("Refusing a symlink in the release path")
src = (base/'language.py').read_text()
shared = src[src.index('class Unclear('):]
# The released app reads its own environment and never searches the user's home.
header = '''"""GullyFit voice interpretation and playback."""
import base64
import json
import os
import re
from functools import lru_cache

from sarvamai import SarvamAI

key = os.environ.get("SARVAM_API_KEY")
client = SarvamAI(api_subscription_key=key, timeout=25) if key else None
opts = {"max_retries": 0}


'''
(out/'language.py').write_text(header+shared.replace('dict(op="new", targets=output)', '{"op": "new", "targets": output}'))
cues=json.loads((base/'web/cues.json').read_text())
directions={k:{i:vals[i] for i in ('name','L','R','H')} for k,vals in cues.items()}
(out/'web/cues.json').write_text(json.dumps(directions,indent=2,ensure_ascii=False)+'\n')
(out/'web/mark.svg').write_bytes((base/'web/mark.svg').read_bytes())
