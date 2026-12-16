# Deploying the daily scraper on the Oracle Cloud server

Target: Ubuntu on Oracle Cloud (free-tier ARM / arm64 works, the image is multi-arch).
Everything runs in Docker: Postgres stays up all the time, and the scraper container starts once a day from cron, runs, and exits.
Postgres is only reachable from the server itself (`127.0.0.1`), **never open port 5432/5434 in the Oracle security list.**

## 1. Install Docker (once)

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER   # lets your user run docker without sudo
```
- `-y` answers "yes" to the install prompt.
- `usermod -aG docker $USER` **a**ppends your user to the `docker` **G**roup. Log out and back in for it to take effect.

Check: `docker compose version`.

## 2. Get the code (private repo → read-only deploy key)

```bash
ssh-keygen -t ed25519 -f ~/.ssh/internradar_deploy -N ""
cat ~/.ssh/internradar_deploy.pub
```
- `-t ed25519` is the key type; `-f` the file name; `-N ""` means no passphrase (cron can't type one).

On GitHub: repo → Settings → Deploy keys → Add deploy key. Paste the `.pub` line and leave **"Allow write access" unticked**.

```bash
cat >> ~/.ssh/config <<'EOF'
Host github-internradar
  HostName github.com
  IdentityFile ~/.ssh/internradar_deploy
EOF
sudo mkdir -p /opt/internradar && sudo chown $USER /opt/internradar
git clone git@github-internradar:Rajithan-Pathmanathan/internradar-lk.git /opt/internradar
cd /opt/internradar
mkdir -p cache logs backups
```
The `Host github-internradar` alias makes git use the deploy key for this repo only.
`cache/` must belong to your user (uid 1000, same as the container's `node` user), which `mkdir` as yourself gives you.

## 3. Create `.env` on the server

```bash
cp .env.example .env
nano .env
```
- `POSTGRES_PASSWORD`: a long random one (`openssl rand -hex 24`). Use letters and digits only, because it goes into a URL.
- `SCRAPER_USER_AGENT`: put your real contact email in.
- `DATABASE_URL`: used only by `pnpm …` commands run on the host. The container builds its own URL (`postgres:5432`) from the three `POSTGRES_*` values.

## 4. Start Postgres, build, prepare the database

```bash
docker compose up -d postgres
docker compose --profile scraper build
docker compose --profile scraper run --rm --entrypoint "pnpm --filter @internradar/db exec prisma migrate deploy" scraper
docker compose --profile scraper run --rm --entrypoint "pnpm exec tsx packages/db/seed.ts" scraper
```
- `up -d postgres`: start only Postgres, in the background (**d**etached). With `restart: unless-stopped` it comes back after a reboot.
- `--profile scraper`: the scraper service is hidden behind this profile, so plain `docker compose up` never starts it.
- `run --rm`: start a one-off container and **r**e**m**ove it when it exits.
- `--entrypoint "…"`: run this command instead of the normal "migrate + scrape".
  The two commands create the tables, then insert the 16 sources.

Optional: copy the data you already have on your PC instead of starting empty (use this instead of the seed step).
On the PC (PowerShell's `>` would corrupt a binary file, so the dump is written inside the container and copied out):
```powershell
docker compose exec postgres pg_dump -U internradar -Fc -f /tmp/internradar.dump internradar
docker compose cp postgres:/tmp/internradar.dump .
```
Copy `internradar.dump` to the server (e.g. `scp`), then on the server:
`docker compose exec -T postgres pg_restore -U internradar -d internradar --clean < internradar.dump`.

## 5. First run by hand

```bash
docker compose --profile scraper run --rm scraper
docker compose --profile scraper run --rm --entrypoint "pnpm exec tsx apps/scraper/src/pipeline/runs-last.ts" scraper
```
The first command takes ~10 minutes (polite delays). The second prints the latest run per source:
`Success` / `Failed`, the counts, and the first line of any error.
Extra arguments pass through to the pipeline, e.g. `… run --rm scraper --source "TopJobs"` or `--reparse`.
The exit code is 1 if any source failed; the other sources still ran.

## 6. Cron (daily run + DB backup)

`crontab -e`, then add:

```cron
# 01:30 UTC: database backup, keep 7 days
30 1 * * * cd /opt/internradar && docker compose exec -T postgres pg_dump -U internradar -Fc internradar > backups/db-$(date +\%F).dump 2>> logs/backup.log && find backups -name 'db-*.dump' -mtime +7 -delete
# 02:00 UTC = 07:30 Sri Lanka: scrape once
0 2 * * * cd /opt/internradar && flock -n /tmp/internradar.lock docker compose --profile scraper run --rm scraper >> logs/cron.log 2>&1
```
- `0 2 * * *`: minute 0, hour 2, every day / month / weekday. The server clock is UTC.
- `flock -n /tmp/internradar.lock`: take a lock file. `-n` = if yesterday's run still holds it, skip instead of waiting, so two runs never overlap.
- `>> logs/cron.log 2>&1`: append normal output and errors (`2>&1`) to the log.
- `pg_dump -Fc`: a compressed dump that `pg_restore` can read. `exec -T`: no terminal, needed in cron.
- `\%F`: in crontab a bare `%` means "new line", so it is escaped. `date +%F` gives `2026-12-17`.
- `find … -mtime +7 -delete`: delete backups older than 7 days.

Old raw cache folders (`cache/<date>`, older than 30 days) are deleted by the scraper at the start of each normal run.
The raw payloads also live in the database, so nothing is lost.

## 7. Daily checks

```bash
tail -n 30 logs/cron.log         # one JSON line per event: run, open-closed, parse-error …
docker compose --profile scraper run --rm --entrypoint "pnpm exec tsx apps/scraper/src/pipeline/runs-last.ts" scraper
ls -lh backups/
```

## Updating after a `git push`

```bash
cd /opt/internradar && git pull && docker compose --profile scraper build
```
New migrations are applied automatically at the next run.

## Not set up (on purpose)

- **GitHub Actions backup runner**: only if the server is unavailable. It would need the database reachable from GitHub,
  which means a private network such as Tailscale, never a public Postgres port. Add it only if that happens.
- **Alerts** on failures: Phase 8 (Telegram).
