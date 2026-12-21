"""A safe copy of the SQLite database while the site is running (used by the daily cron job on cPanel)."""
import gzip
import os
import shutil
import sqlite3
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone


class Command(BaseCommand):
    help = "Copy the SQLite database to backups/ and keep the newest copies."

    def add_arguments(self, parser):
        parser.add_argument("--keep", type=int, default=14)
        parser.add_argument("--dir", default="")

    def handle(self, *args, keep=14, dir="", **opts):  # noqa: A002
        db = settings.DATABASES["default"]
        if not db["ENGINE"].endswith("sqlite3"):
            raise CommandError("This backs up SQLite only; Neon keeps its own history.")
        folder = Path(dir or Path(settings.BASE_DIR) / "backups")
        folder.mkdir(mode=0o700, exist_ok=True, parents=True)
        out = folder / f"db-{timezone.localtime():%Y-%m-%d-%H%M%S}.sqlite3.gz"
        tmp = folder / "backup.tmp"
        try:
            src, dst = sqlite3.connect(str(db["NAME"]), timeout=60), sqlite3.connect(tmp)
            with dst:
                src.backup(dst)
            ok = dst.execute("PRAGMA integrity_check").fetchone()[0]
            src.close()
            dst.close()
            if ok != "ok":
                raise CommandError(f"The copy is damaged: {ok}")
            with open(tmp, "rb") as a, open(os.open(out, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb") as b:
                shutil.copyfileobj(a, b)
        finally:
            tmp.unlink(missing_ok=True)
        for old in sorted(folder.glob("db-*.sqlite3.gz"))[:-max(1, keep)]:
            old.unlink()
        self.stdout.write(f"saved {out.name} ({out.stat().st_size // 1024} KB)")
