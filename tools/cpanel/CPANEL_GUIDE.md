# Sonarhorin on cPanel

## Before you start: does your hosting support it?
In cPanel, look for **Setup Python App**. You need it, with Python **3.10 or newer** (3.12 is best).
No such button means this plan only runs PHP: ask your host to turn it on, or keep the site on Vercel.

## 1. Upload
1. **File Manager**: open your home folder (the one that *contains* `public_html`, not `public_html` itself).
2. Upload `sonarhorin-cpanel.zip` there and choose **Extract**. You get a folder called `sonarhorin`.

Keep it outside `public_html`. Inside it, visitors could download your settings file.

## 2. Settings
Open `sonarhorin/settings.env` with **Edit**:
- `SITE_URL`: your address, for example `https://example.com`
- `DATABASE_URL`: the Neon address (Neon dashboard > project > **Connect**). It keeps all your users and jobs.
  For a new, empty site instead, leave it empty and set `USE_SQLITE=1`.

MySQL is not supported. The secret key is made for you on the first start (`secret_key.txt`).

## 3. Create the app
**Setup Python App > Create Application**
- Python version: 3.12 (or the newest from 3.10 up)
- Application root: `sonarhorin`
- Application URL: your domain
- Application startup file: `passenger_wsgi.py`
- Application Entry point: `application`

Press **Create**. Then check that `sonarhorin/passenger_wsgi.py` still mentions `config.cpanel`. If cPanel replaced
it with its own sample, extract the zip again.

## 4. Install and start
1. On the app's page, under **Configuration files**, add `requirements.txt` and press **Run Pip Install**.
2. Copy the "Enter to the virtual environment" command shown at the top of that page, open cPanel **Terminal** and paste it.
3. Run `python manage.py migrate`. It creates the tables in a new database; with an up-to-date Neon it changes nothing.
4. For a new, empty database only: `python manage.py createsuperuser`
5. Press **Restart** on the app's page and open your domain.

If `public_html` has an old `index.html` or `index.php`, rename it, or it may show instead of the site.
Turn on HTTPS first (**SSL/TLS Status > Run AutoSSL**): signing in needs it.

## 5. New jobs
- **Same Neon database:** nothing to do. The GitHub import fills it. Don't add a cron job too, or it runs twice.
- **Your own database:** cPanel **Cron Jobs**, every 3 hours (`17 */3 * * *`), with your own username and Python version:
  `cd ~/sonarhorin && ~/virtualenv/sonarhorin/3.12/bin/python manage.py import_cycle --minutes 22 >/dev/null 2>&1`

## If something goes wrong
- **Error page:** read `sonarhorin/stderr.log` (last lines). A wrong `settings.env` is named there.
- **Database times out:** many shared hosts block outgoing port 5432. Ask the host to open it for your Neon address.
- **Too many redirects:** remove the `#` before `SECURE_SSL_REDIRECT=False` in `settings.env`, then Restart.
- **Changed a setting and nothing happened:** press **Restart** on the app's page.
