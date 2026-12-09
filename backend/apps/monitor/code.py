"""Code-change log without git: scan the backend and frontend source, compare with the last scan, store diffs.

Only source files are read (.py .js .jsx .ts .tsx .css .html .md and a few configs). Secrets never enter the scan:
.env files, keys/certificates, databases, media, node_modules, virtualenvs, builds and caches are skipped.
The first scan is a quiet baseline; every later scan records added / modified / deleted files with a unified diff.
"""
import difflib
import hashlib
import re
from pathlib import Path

from django.conf import settings
from django.utils import timezone

EXTS = {".py", ".js", ".jsx", ".ts", ".tsx", ".css", ".html", ".md", ".txt", ".toml", ".cfg", ".yml", ".yaml"}
CONFIG_NAMES = {"package.json", "vite.config.js", "requirements.txt", "manage.py", "index.html", ".gitignore"}
SKIP_DIRS = {".venv", "venv", "node_modules", "__pycache__", "dist", "build", "media", "staticfiles", "static_collected", ".git",
             ".pytest_cache", ".mypy_cache", ".idea", ".vscode", "coverage"}
SECRET_NAME = re.compile(r"(^\.env)|secret|credential|\.pem$|\.key$|\.p12$|\.sqlite3?$|\.db$|id_rsa", re.I)
MAX_BYTES = 400_000
MAX_DIFF_LINES = 1500


def roots():
    be = Path(settings.BASE_DIR)
    fe = be.parent / "frontend"
    out = [("backend", be)]
    if fe.exists():
        out.append(("frontend", fe))
    return out


def walk():
    """→ {relative path: (side, text)} for every source file we track."""
    files = {}
    for side, root in roots():
        base = root.parent
        for p in root.rglob("*"):
            if not p.is_file() or any(part in SKIP_DIRS for part in p.relative_to(root).parts[:-1]):
                continue
            if SECRET_NAME.search(p.name) or (p.suffix not in EXTS and p.name not in CONFIG_NAMES):
                continue
            if p.name == "package-lock.json":
                continue
            try:
                if p.stat().st_size > MAX_BYTES:
                    continue
                text = redact(p.read_text(encoding="utf-8"))
            except (OSError, UnicodeDecodeError):
                continue
            files[str(p.relative_to(base))] = (side, text)
    return files


SECRET_VALUE = re.compile(r"""((?:secret|passw(?:or)?d|api[_-]?key|access[_-]?key|token|private[_-]?key|dsn)\w*["']?\s*[:=]\s*)(["'])([^"'\n]{6,})\2""", re.I)


def redact(text):
    """Blank out hard-coded secret values so they never reach the database or a diff."""
    return SECRET_VALUE.sub(lambda m: f"{m.group(1)}{m.group(2)}••••••{m.group(2)}", text)


def _diff(old, new, path):
    lines = list(difflib.unified_diff(old.splitlines(), new.splitlines(), f"a/{path}", f"b/{path}", lineterm="", n=3))
    plus = sum(1 for ln in lines if ln.startswith("+") and not ln.startswith("+++"))
    minus = sum(1 for ln in lines if ln.startswith("-") and not ln.startswith("---"))
    if len(lines) > MAX_DIFF_LINES:
        lines = lines[:MAX_DIFF_LINES] + [f"… {len(lines) - MAX_DIFF_LINES} more lines not shown"]
    return "\n".join(lines), plus, minus


def scan():
    """Compare the source tree with the stored snapshot. → {scan, baseline, added, modified, deleted}."""
    from .activity import log
    from .models import CodeChange, CodeFile
    now = walk()
    known = {f.path: f for f in CodeFile.objects.all()}
    sid = timezone.now().strftime("%Y%m%d%H%M%S")
    baseline = not known
    stats = {"scan": sid, "baseline": baseline, "added": 0, "modified": 0, "deleted": 0, "files": len(now)}
    changes, new_files = [], []
    for path, (side, text) in now.items():
        sha = hashlib.sha256(text.encode()).hexdigest()
        old = known.get(path)
        if old is None:
            new_files.append(CodeFile(path=path, side=side, sha=sha, content=text))
            if not baseline:
                d, plus, minus = _diff("", text, path)
                changes.append(CodeChange(scan=sid, path=path, side=side, kind="added", plus=plus, minus=minus, diff=d))
                stats["added"] += 1
        elif old.sha != sha:
            d, plus, minus = _diff(old.content, text, path)
            changes.append(CodeChange(scan=sid, path=path, side=side, kind="modified", plus=plus, minus=minus, diff=d))
            old.sha, old.content = sha, text
            old.save(update_fields=["sha", "content", "updated"])
            stats["modified"] += 1
    for path, old in known.items():
        if path not in now:
            d, plus, minus = _diff(old.content, "", path)
            changes.append(CodeChange(scan=sid, path=path, side=old.side, kind="deleted", plus=plus, minus=minus, diff=d))
            old.delete()
            stats["deleted"] += 1
    CodeFile.objects.bulk_create(new_files, batch_size=200)
    CodeChange.objects.bulk_create(changes, batch_size=200)
    if baseline:
        log("ran", "monitor.Code", f"Code baseline saved — {len(now)} files", {}, "/admin-panel?tab=code")
    elif changes:
        be = sum(1 for c in changes if c.side == "backend")
        log("ran", "monitor.Code", f"Code changed — {len(changes)} files ({be} backend, {len(changes) - be} frontend)",
            {}, "/admin-panel?tab=code")
    return stats
