"""Mitu's voice. Every line she says leaves the server as a "segment":

  {"text": what is shown, "key": name of the ready-made recording of it, "token": signed text}

The browser plays the best voice it can get, in this order:
  1. Google Gemini speech, when GEMINI_API_KEY is set on the server (POST /api/voice/ {token} → audio). The key never
     leaves the server, and only text the server itself signed can be spoken, so nobody can use it as a free voice tool.
  2. a recording from the voice pack (/voice/<key>.mp3), made beforehand for every line that is known in advance
  3. the browser's own voice
"""
import base64
import hashlib
import logging
import os
import re
import tempfile
from pathlib import Path

import requests
from django.conf import settings
from django.core import signing

log = logging.getLogger("apps.voice")
URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
SALT = "mitu-voice"
MAX_CHARS = 900
KEEP_FILES = 400  # recordings kept in the temporary folder, so a repeated line costs nothing


def enabled():
    return bool(settings.GEMINI_API_KEY)


def clean(text):
    return re.sub(r"\s+", " ", str(text or "")).strip()


def key(text):
    return hashlib.sha1(clean(text).lower().encode()).hexdigest()[:16]


def segment(text, spoken=None):
    """`spoken`: the wording of the ready-made recording, when the shown text has a detail (a job title) that can't be recorded."""
    text = clean(text)
    return {"text": text, "key": key(spoken or text), "token": signing.dumps(text[:MAX_CHARS], salt=SALT, compress=True)}


def segments(lines):
    """[text | (text, spoken)] → segments, empty lines dropped."""
    out = []
    for ln in lines:
        text, spoken = ln if isinstance(ln, tuple) else (ln, None)
        if clean(text):
            out.append(segment(text, spoken))
    return out


def _cache_dir():
    d = Path(tempfile.gettempdir()) / f"sonarhorin-voice-{os.getuid() if hasattr(os, 'getuid') else 0}"
    d.mkdir(mode=0o700, exist_ok=True)
    return d


def _audio_in(data):
    """The audio block of an Interactions API answer: steps → content → {type: audio, data, mime_type}."""
    for step in data.get("steps") or []:
        for block in step.get("content") or []:
            if block.get("type") == "audio" and block.get("data"):
                return base64.b64decode(block["data"]), block.get("mime_type") or "audio/wav"
    return None


def synthesize(text):
    """→ (bytes, mime type) or None when the voice service is off or fails (the browser then uses its next choice)."""
    if not enabled():
        return None
    name = hashlib.sha256(f"{settings.GEMINI_TTS_MODEL}|{settings.GEMINI_VOICE}|{text}".encode()).hexdigest()
    try:
        f = _cache_dir() / f"{name}.wav"
        if f.exists():
            return f.read_bytes(), "audio/wav"
    except OSError:
        f = None
    body = {
        "model": settings.GEMINI_TTS_MODEL,
        "input": [{"type": "user_input", "content": [{"type": "text", "text": text, "annotations": [
            {"type": "speech_metadata", "style": "warm, relaxed and natural, like a friendly interviewer in conversation"}]}]}],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": [{"voice": settings.GEMINI_VOICE}]},
    }
    try:
        r = requests.post(URL, headers={"x-goog-api-key": settings.GEMINI_API_KEY}, json=body, timeout=25)
        r.raise_for_status()
        got = _audio_in(r.json())
    except Exception as exc:  # network, key, quota: say so in the log without the request (it holds the key)
        log.warning("voice failed: %s %s", type(exc).__name__, getattr(getattr(exc, "response", None), "status_code", ""))
        return None
    if got and got[1].startswith("audio/wav") and f:
        try:
            old = sorted(f.parent.glob("*.wav"), key=lambda p: p.stat().st_mtime)
            for p in old[:max(0, len(old) - KEEP_FILES)]:
                p.unlink(missing_ok=True)
            f.write_bytes(got[0])
        except OSError:
            pass
    return got
