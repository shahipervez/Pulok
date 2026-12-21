import gzip
import sqlite3
import tempfile
from io import StringIO
from pathlib import Path
from unittest import mock

from django.core.management import call_command
from django.test import SimpleTestCase, override_settings


class BackupTests(SimpleTestCase):
    def test_copies_the_data_and_keeps_only_the_newest(self):
        with tempfile.TemporaryDirectory() as d:
            db = Path(d) / "live.sqlite3"
            c = sqlite3.connect(db)
            c.execute("create table t (x)")
            c.execute("insert into t values (42)")
            c.commit()
            c.close()
            out = Path(d) / "b"
            out.mkdir()
            for day in ("01", "02", "03"):
                (out / f"db-2020-01-{day}-000000.sqlite3.gz").write_bytes(b"old")
            with override_settings(), mock.patch.dict("django.conf.settings.DATABASES", {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": db}}):
                call_command("backup_db", keep=2, dir=str(out), stdout=StringIO())
            files = sorted(p.name for p in out.iterdir())
            self.assertEqual(len(files), 2)
            self.assertEqual(files[0], "db-2020-01-03-000000.sqlite3.gz")
            (Path(d) / "restored").write_bytes(gzip.decompress((out / files[1]).read_bytes()))
            self.assertEqual(sqlite3.connect(Path(d) / "restored").execute("select x from t").fetchone(), (42,))
