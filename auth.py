"""Progressive Google OAuth 2.0 / OIDC sign-in with atomic guest-to-account merge.

Design principles:
- Zero login wall on first launch (anonymous local-first guest profile works immediately).
- 1-tap optional Google Sign-In upgrades an existing browser profile into a durable multi-device
  account without losing a single workout, measurement, habit, biometric, or meal log.
- Degrades gracefully into Local Private Mode when GF_GOOGLE_CLIENT_ID is not configured.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import time
import urllib.parse
import urllib.request
from uuid import uuid4

from fastapi import HTTPException, Request, Response
from fastapi.responses import RedirectResponse

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"

# Tables keyed by `owner` that migrate atomically during guest -> Google account upgrade
MIGRATE_UNIQUE_TABLES = (
    "programs",
    "weekly_targets",
    "training_setups",
    "habit_defs",
    "nutrition_profile",
    "resolutions",
    "device_log",
    "call_prefs",
    "user_profiles",
)
MIGRATE_MULTI_TABLES = (
    "training",
    "lift_goals",
    "measurements",
    "timed",
    "personal_lifts",
    "daily_checkins",
    "biometrics",
    "sync_tokens",
    "nutrition_logs",
    "nutrition_presets",
    "call_logs",
    "call_slots",
    "training_devices",
)
# Tables keyed by non-`owner` identity columns
MIGRATE_ROLE_COLUMNS = (
    ("coach_links", "client_owner"),
    ("coach_links", "viewer_owner"),
    ("circle_cheers", "client_owner"),
    ("coach_proposals", "client_owner"),
    ("coach_proposals", "coach_owner"),
)


def is_configured() -> bool:
    return bool(os.getenv("GF_GOOGLE_CLIENT_ID") and os.getenv("GF_GOOGLE_CLIENT_SECRET"))


def resolve_owner(c, device_hash: str) -> str | None:
    row = c.execute(
        "SELECT account_id FROM account_devices WHERE device_hash=?", (device_hash,)
    ).fetchone()
    return row["account_id"] if row else None


def get_account(c, account_id: str) -> dict | None:
    row = c.execute(
        "SELECT id, provider, email, name, picture, created FROM accounts WHERE id=?", (account_id,)
    ).fetchone()
    return dict(row) if row else None


def get_display_name(c, owner: str) -> str:
    row = c.execute("SELECT display_name FROM user_profiles WHERE owner=?", (owner,)).fetchone()
    return (row["display_name"] or "").strip() if row else ""


def set_display_name(c, owner: str, display_name: str) -> str:
    clean = " ".join(str(display_name or "").strip().split())[:48]
    now_ts = int(time.time())
    c.execute(
        "INSERT INTO user_profiles(owner, display_name, updated) VALUES(?, ?, ?) "
        "ON CONFLICT(owner) DO UPDATE SET display_name=excluded.display_name, updated=excluded.updated",
        (owner, clean, now_ts),
    )
    return clean


def _table_exists(c, table: str) -> bool:
    return bool(
        c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()
    )


def merge_guest_into_account(c, guest_owner: str, account_id: str) -> dict:
    """Atomically migrate anonymous local guest records into the verified account_id.
    Existing account records win on primary-key collision so older multi-device data is never clobbered.
    """
    if not guest_owner or guest_owner == account_id:
        return {"migrated": 0}
    migrated = 0
    for table in MIGRATE_UNIQUE_TABLES:
        if not _table_exists(c, table):
            continue
        exists = c.execute(
            f"SELECT 1 FROM {table} WHERE owner=?", (account_id,)
        ).fetchone()
        if not exists:
            migrated += c.execute(
                f"UPDATE OR IGNORE {table} SET owner=? WHERE owner=?",
                (account_id, guest_owner),
            ).rowcount
    for table in MIGRATE_MULTI_TABLES:
        if not _table_exists(c, table):
            continue
        migrated += c.execute(
            f"UPDATE OR IGNORE {table} SET owner=? WHERE owner=?",
            (account_id, guest_owner),
        ).rowcount
    for table, col in MIGRATE_ROLE_COLUMNS:
        if not _table_exists(c, table):
            continue
        migrated += c.execute(
            f"UPDATE OR IGNORE {table} SET {col}=? WHERE {col}=?",
            (account_id, guest_owner),
        ).rowcount
    return {"migrated": migrated}


def upsert_google_account(
    c,
    subject: str,
    email: str,
    name: str,
    device_hash: str,
    picture: str = "",
) -> dict:
    row = c.execute(
        "SELECT id, email, name, picture FROM accounts WHERE provider='google' AND subject=?",
        (subject,),
    ).fetchone()
    now_ts = int(time.time())
    safe_pic = str(picture or "").strip()
    if safe_pic and not safe_pic.startswith("https://"):
        safe_pic = ""
    if row:
        account_id = row["id"]
        c.execute(
            "UPDATE accounts SET email=?, name=?, picture=? WHERE id=?",
            (email, name, safe_pic or row["picture"] or "", account_id),
        )
    else:
        account_id = "acct_" + uuid4().hex[:24]
        c.execute(
            "INSERT INTO accounts(id, provider, subject, email, name, picture, created) VALUES(?, 'google', ?, ?, ?, ?, ?)",
            (account_id, subject, email, name, safe_pic, now_ts),
        )
    merge_result = merge_guest_into_account(c, device_hash, account_id)
    c.execute(
        "INSERT OR REPLACE INTO account_devices(device_hash, account_id, linked_at) VALUES(?, ?, ?)",
        (device_hash, account_id, now_ts),
    )
    return {"account_id": account_id, "email": email, "name": name, "picture": safe_pic, **merge_result}


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def mount(app, db):
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS accounts(
            id TEXT PRIMARY KEY,
            provider TEXT NOT NULL,
            subject TEXT NOT NULL,
            email TEXT DEFAULT '',
            name TEXT DEFAULT '',
            picture TEXT DEFAULT '',
            created INTEGER NOT NULL,
            UNIQUE(provider, subject)
        );
        CREATE TABLE IF NOT EXISTS user_profiles(
            owner TEXT PRIMARY KEY,
            display_name TEXT DEFAULT '',
            updated INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS account_devices(
            device_hash TEXT PRIMARY KEY,
            account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
            linked_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS oauth_states(
            state TEXT PRIMARY KEY,
            verifier TEXT NOT NULL,
            device_hash TEXT NOT NULL,
            expires INTEGER NOT NULL
        );
        """)
        cols = {r["name"] for r in c.execute("PRAGMA table_info(accounts)").fetchall()}
        if "picture" not in cols:
            c.execute("ALTER TABLE accounts ADD COLUMN picture TEXT DEFAULT ''")

    @app.get("/api/auth/status")
    def auth_status(request: Request):
        device = getattr(request.state, "device_hash", request.state.me)
        with db() as c:
            acct_id = resolve_owner(c, device)
            acct = get_account(c, acct_id) if acct_id else None
            owner = acct_id or device
            custom_name = get_display_name(c, owner)
            devices_count = (
                c.execute("SELECT COUNT(*) AS n FROM account_devices WHERE account_id=?", (acct_id,)).fetchone()["n"]
                if acct_id
                else 1
            )
        redirect_uri = os.getenv(
            "GF_GOOGLE_REDIRECT_URI",
            str(request.base_url).rstrip("/") + "/auth/google/callback",
        )
        return {
            "configured": is_configured(),
            "signed_in": bool(acct),
            "demo_mode": bool(getattr(request.state, "demo_id", None)),
            "demo_id": getattr(request.state, "demo_id", None),
            "display_name": custom_name or (acct["name"] if acct else ""),
            "devices_count": devices_count,
            "redirect_uri": redirect_uri,
            "account": (
                {"email": acct["email"], "name": acct["name"], "picture": acct.get("picture") or ""}
                if acct
                else None
            ),
        }

    @app.put("/api/auth/profile")
    async def auth_profile_put(request: Request):
        body = await request.json()
        device = getattr(request.state, "device_hash", request.state.me)
        with db() as c:
            acct_id = resolve_owner(c, device)
            owner = acct_id or device
            saved = set_display_name(c, owner, body.get("display_name", ""))
        return {"ok": True, "display_name": saved}

    @app.get("/auth/google/start")
    def google_start(request: Request):
        if not is_configured():
            raise HTTPException(
                503,
                "Google Sign-In is not configured on this local server. Set GF_GOOGLE_CLIENT_ID and GF_GOOGLE_CLIENT_SECRET to enable cloud account sync.",
            )
        cookie = request.cookies.get("gf")
        if not cookie:
            raise HTTPException(400, "Open GullyFit first before signing in.")
        device_hash = hashlib.sha256(cookie.encode()).hexdigest()
        state = secrets.token_urlsafe(24)
        verifier = secrets.token_urlsafe(48)
        now_ts = int(time.time())
        with db() as c:
            c.execute("DELETE FROM oauth_states WHERE expires<=?", (now_ts,))
            c.execute(
                "INSERT INTO oauth_states(state, verifier, device_hash, expires) VALUES(?, ?, ?, ?)",
                (state, verifier, device_hash, now_ts + 600),
            )
        redirect_uri = os.getenv(
            "GF_GOOGLE_REDIRECT_URI",
            str(request.base_url).rstrip("/") + "/auth/google/callback",
        )
        params = urllib.parse.urlencode({
            "client_id": os.getenv("GF_GOOGLE_CLIENT_ID"),
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "code_challenge": _pkce_challenge(verifier),
            "code_challenge_method": "S256",
            "prompt": "select_account",
        })
        return RedirectResponse(f"{GOOGLE_AUTH_URL}?{params}", status_code=302)

    @app.get("/auth/google/callback")
    def google_callback(request: Request, code: str = "", state: str = ""):
        if not is_configured() or not code or not state:
            raise HTTPException(400, "Invalid Google Sign-In callback.")
        now_ts = int(time.time())
        with db() as c:
            row = c.execute(
                "SELECT verifier, device_hash, expires FROM oauth_states WHERE state=?",
                (state,),
            ).fetchone()
            c.execute("DELETE FROM oauth_states WHERE state=?", (state,))
        if not row or row["expires"] <= now_ts:
            raise HTTPException(400, "Sign-in session expired. Try again.")
        redirect_uri = os.getenv(
            "GF_GOOGLE_REDIRECT_URI",
            str(request.base_url).rstrip("/") + "/auth/google/callback",
        )
        body = urllib.parse.urlencode({
            "client_id": os.getenv("GF_GOOGLE_CLIENT_ID"),
            "client_secret": os.getenv("GF_GOOGLE_CLIENT_SECRET"),
            "code": code,
            "code_verifier": row["verifier"],
            "grant_type": "authorization_code",
            "redirect_uri": redirect_uri,
        }).encode("utf-8")
        try:
            req = urllib.request.Request(GOOGLE_TOKEN_URL, data=body, method="POST")
            tok = json.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8"))
            id_token = tok.get("id_token")
            if not id_token:
                raise ValueError("Missing id_token")
            info = json.loads(
                urllib.request.urlopen(
                    f"{GOOGLE_TOKENINFO_URL}?id_token={urllib.parse.quote(id_token)}",
                    timeout=15,
                )
                .read()
                .decode("utf-8")
            )
            if info.get("aud") != os.getenv("GF_GOOGLE_CLIENT_ID") or not info.get("sub"):
                raise ValueError("Token audience mismatch")
        except Exception as exc:
            raise HTTPException(401, f"Google verification failed: {exc}") from exc

        with db() as c:
            merged = upsert_google_account(
                c,
                subject=str(info["sub"]),
                email=str(info.get("email") or ""),
                name=str(info.get("name") or ""),
                device_hash=row["device_hash"],
                picture=str(info.get("picture") or ""),
            )
        migrated_n = int(merged.get("migrated") or 0)
        redir = RedirectResponse(f"/?signed_in=1&merged={migrated_n}", status_code=302)
        redir.delete_cookie("gf_demo", path="/", samesite="lax")
        return redir

    @app.post("/api/auth/signout")
    def signout(request: Request, response: Response):
        device = getattr(request.state, "device_hash", request.state.me)
        with db() as c:
            c.execute("DELETE FROM account_devices WHERE device_hash=?", (device,))
        response.delete_cookie("gf", path="/", samesite="lax")
        return {"ok": True, "signed_in": False}
