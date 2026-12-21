#!/bin/bash
# Makes dist-cpanel/sonarhorin-cpanel.zip (upload to cPanel) and dist-cpanel/sonarhorin-source.zip (all source code).
# Only files tracked by git go in, so .env files, databases and uploaded CVs can never be included.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="$PWD/dist-cpanel"; WORK="$(mktemp -d)"; APP="$WORK/sonarhorin"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT" "$APP/pages"

(cd frontend && VITE_API_URL= npx vite build --outDir "$APP/web" --emptyOutDir --logLevel warn)
for f in index.html robots.txt sitemap.xml; do mv "$APP/web/$f" "$APP/pages/$f"; done

git ls-files -z backend | tar --null -T - -cf - | tar -xf - -C "$WORK"
cp -R "$WORK/backend/." "$APP/"
rm -f "$APP"/{Dockerfile,Procfile,fly.toml,render.yaml,runtime.txt,.dockerignore,.env.example}
cp tools/cpanel/sonarhorin_wsgi.py tools/cpanel/settings.env tools/cpanel/public_html.htaccess "$APP/"
cp tools/cpanel/CPANEL_GUIDE.md "$APP/README-CPANEL.md"
cp tools/cpanel/cpanel.py tools/cpanel/cpanel_urls.py "$APP/config/"
sed -i.bak 's/"config.settings"/"config.cpanel"/' "$APP/manage.py" && rm "$APP/manage.py.bak"
grep -v '^gunicorn' "$APP/requirements.txt" > "$WORK/r" && mv "$WORK/r" "$APP/requirements.txt"

# admin panel styles, collected now so the server needs no extra step
(cd "$APP" && SITE_URL=https://build.example.com USE_SQLITE=1 DJANGO_SECRET_KEY="$(printf 'x%.0s' {1..60})" \
  "$OLDPWD/backend/.venv/bin/python" manage.py collectstatic --noinput -v0)
find "$APP" -name __pycache__ -type d -prune -exec rm -rf {} +

rm -f "$OUT/sonarhorin-cpanel.zip" "$OUT/sonarhorin-source.zip"
(cd "$WORK" && zip -qr "$OUT/sonarhorin-cpanel.zip" sonarhorin)
git archive --format=zip --prefix=sonarhorin-source/ -o "$OUT/sonarhorin-source.zip" HEAD
ls -lh "$OUT"/*.zip | awk '{print $5, $NF}'
