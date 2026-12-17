# InternRadar LK: project status and full history

> One file that answers: what is this, what is done, what is left, what exactly to do next,
> what blocks it and how to get around it. Written 2026-12-17.
> Deeper detail: `INSTRUCTIONS.md` (phase plan + progress log), `docs/sources.md` (per-site recon),
> `docs/deploy.md` (server setup), `CLAUDE.md` (project rules).

---

## 1. Focus of the application

**InternRadar LK** is a **personal** tool for Jith (UOK MIT undergraduate) to find **IT internships in Sri Lanka** in
**System Administration, Cloud/DevOps, SRE and Cybersecurity/SOC**, without checking a dozen job sites by hand.

Once a day it:
1. Politely downloads job listings from Sri Lankan job portals and company career pages.
2. Cleans them into one shape: title, company, dates, location, work mode, skills and links.
3. Keeps only what matches the scope rules below.
4. Merges the same opening seen on several sites into one job, and marks jobs closed when they disappear or expire.
5. Shows them in a private web dashboard with filters, status tracking (Saved → Applied → Interviewing → Rejected/Offer) and CSV/JSON export.

### Scope rules (the filter)
| Rule | Value |
|---|---|
| Location | Colombo 01–15 and nearby: Dehiwala, Mount Lavinia, Rajagiriya, Battaramulla, Nugegoda, Malabe, Kotte, Ja-Ela, Negombo, Moratuwa, Kelaniya, Wattala. Owner decision: district-only **"Gampaha"** is kept. A location that names no town ("Sri Lanka", "Island-wide", or blank) is kept. |
| Work mode | On-site or Hybrid. Remote-only jobs are dropped. |
| Domain | SysAdmin, Cloud/DevOps, SRE, Cybersecurity/SOC. Everything else ("Other") is dropped. |
| Role | **Intern** (main tab) and **Trainee** (separate tab). Graduate, associate, junior, senior and lead roles are **Excluded**: stored, but hidden unless "Show excluded" is ticked. |

### Hard rules (never break)
- **Personal only.** Never publish or host the scraped listings publicly.
- **Respect robots.txt.** If a path is disallowed, skip it and write that in `docs/sources.md`.
- **Polite fetching:**
  - One run per day.
  - A 3–5 s random gap between requests to the same host, and at least 10 s for ITPro.lk.
  - Only one request at a time per host.
  - A clear User-Agent that includes the owner's contact.
- **No logins, and no getting around CAPTCHAs, Cloudflare or other bot protection.**
- **Never store phone numbers** (ikman.lk).
- **Secrets live only in `.env`**, which is never committed.

---

## 2. Tech stack and layout

| Part | Choice |
|---|---|
| Language | TypeScript everywhere. Node 22; `tsx` runs TS directly, with no build step. |
| Monorepo | pnpm 11.20 workspaces |
| Database | PostgreSQL 16 in Docker, **host port 5434, bound to 127.0.0.1**. Prisma **7.10.1** (pinned) with the PrismaPg adapter. |
| Scraping | `fetch` + Cheerio + robots-parser. No Playwright needed so far. |
| Dashboard | Next.js **16.5** (App Router, Cache Components, Turbopack) + Tailwind 4 |
| Scheduler | Docker container started by cron on the Oracle Cloud server (still to be set up) |
| Repo | https://github.com/Rajithan-Pathmanathan/internradar-lk (private), branch `main` |

```
apps/scraper/src/
  lib/       http.ts (politeFetch: robots, per-host queue, gaps, 429 backoff), cache.ts, dates.ts
  sources/   one adapter per site + index.ts (registry) + types.ts (NormalizedJob)
  pipeline/  run.ts (entry), classify.ts, dedupe.ts, normalize.ts, audit.ts, runs-last.ts
apps/scraper/test/   fixture + rule tests (187 passing)
apps/scraper/Dockerfile, docker-entrypoint.sh
apps/web/            Next.js dashboard (app/, components/, lib/filters.ts, lib/labels.ts)
packages/db/         Prisma schema, migrations, seed.ts, client
docs/                sources.md, deploy.md, this file
docker-compose.yml   postgres (+ scraper under profile "scraper")
```

**Data flow:**
1. A **source adapter** fetches listings.
2. Each listing is stored in **`raw_listings`** exactly as downloaded. A content hash marks it new, changed or unchanged.
3. Each listing is parsed into a `NormalizedJob`.
4. **classify** decides whether it is in scope.
5. **dedupe** either merges it into an existing job or creates a new one.
6. Every site that lists a job is linked to it in **`job_sources`**.
7. **open/closed** status is updated.
8. The dashboard reads `jobs` and `user_tracking`.

### Commands (run from the repo root)
| Command | What it does |
|---|---|
| `pnpm db:up` / `pnpm db:down` | Start / stop Postgres (Docker Desktop must be running) |
| `pnpm scrape` | Run all enabled sources. `--source "TopJobs"` runs one site. |
| `pnpm scrape --reparse` | Re-parse and re-classify the stored raw listings, **no network** |
| `pnpm dedupe:rebuild` | Delete all untracked jobs and rebuild them from raw listings (no network) |
| `pnpm audit:dropped` | List intern/trainee postings the rules drop, with the reason |
| `pnpm runs:last` | Latest run per source: status, counts, error |
| `pnpm web` | Dashboard at http://127.0.0.1:3000 |
| `pnpm test` / `pnpm typecheck` | 187 tests / type-check db, scraper and web |
| `pnpm db:studio` | Browse the tables in Prisma Studio |

---

## 3. History: what was done, phase by phase (all on 2026-12-16)

### Phase 0: Scaffold ✅
- pnpm monorepo, Postgres in Docker, Prisma schema and `.env.example`.
- Tables:
  - `sources`
  - `raw_listings`
  - `jobs`
  - `job_sources`
  - `user_tracking`
  - `scrape_runs`
- `INSTRUCTIONS.md` written as a detailed hand-off guide, so work can continue in another tool (e.g. Antigravity).
- **Environment facts found:**
  - Ports 5432 and 5433 were already taken, so Postgres uses **5434**.
  - `localhost` resolves to IPv6 on this PC, so URLs use **127.0.0.1**.
  - `pnpm add prisma` installs an 8.0 RC, so Prisma is **pinned at 7.10.1**.

### Phase 1: Source recon ✅
- Checked robots.txt and found the data endpoint for 15 sites → `docs/sources.md`. The `sources` table is seeded from it.

### Phase 2: First scraper end to end ✅
- `politeFetch`: robots check, a queue per host, 3–5 s random gaps, raw response cache and 429 backoff.
- Sysco LABS through its Workday JSON API. First run: 44 listings → 31 jobs. Second run: 0 new.
- Lesson: hash only fields that stay stable. Workday's "Posted Today" changes daily, so it was left out of the hash.

### Phase 3: All scrapers ✅ (13 sources live)
| Source | Method | Result (2026-12-16) |
|---|---|---|
| Sysco LABS | Workday JSON | 44 listings |
| LSEG | Workday JSON | ⚠ rate-limited (HTTP 429). Built; needs one retry on another day. |
| XpressJobs | JSON API | 230 |
| intern.lk | JSON search (13 searches, page 1) | 196 |
| Pearson | Solr JSON | 7 |
| Rooster.jobs | JSON POST (internship filter + keyword searches, page 1) | 191 |
| ikman.lk | JSON embedded in the HTML (no phone numbers stored) | 91 |
| MillenniumIT ESP | HTML (Manatal) | 42 |
| N-able | HTML | 11 |
| NCINGA | HTML (list + job pages) | 4 |
| IFS | HTML (SmartRecruiters page; its API is robots-disallowed) | 24 |
| ITPro.lk | HTML (page 1 of 4 categories, 10 s gap) | 145 |
| Dialog Axiata | HTML (MiHCM portal) | 31 |
| TopJobs | HTML (two functional areas) | 209 |
| WSO2 / Choreo Labs | HTML | ⛔ **disabled**: Cloudflare challenge (adapter kept) |
| Virtusa | n/a | ⛔ skipped: bot protection |
| LinkedIn | n/a | ⛔ skipped: robots.txt `Disallow: /` |

**User decision mid-phase:** build sources in sequence without asking about each one, and stop only at the end of the phase.

### Phase 4: Classifier ✅
- **`lib/dates.ts`** `parseDate()` reads every date format seen on the sites: ISO, d/m/y, "Tue Dec 29 2026", "12th December", "3 days ago" and "closes in N days". 22 tests.
- **`pipeline/classify.ts`** (keyword lists at the top of the file):
  - **Role type** comes from the title:
    - intern / industrial training / undergraduate → Intern.
    - trainee / apprentice → Trainee, unless the title also says "graduate".
    - Anything else → Excluded.
  - **Category** is decided by points:
    - Each domain keyword in the title = 3; a generic "IT", "ICT" or "information technology" = 2.
    - The description adds at most 2.
    - Non-domain title words (software, QA, HR, project, management …) count against it and win ties.
    - Below 2 points → Other.
  - **Location** uses the suburb list plus Colombo neighbourhood names; a town named in the title also counts. **Work mode**: a location of "Remote" means Remote. **Skills** come from a fixed keyword list.
- **What happens to each job:** Remote, out-of-area or Other jobs get **no job row**, but their raw data is kept. Excluded roles are stored.
- `--reparse` and `audit:dropped` added.
- **Result:** 1,452 → 372 jobs (56 Intern, 14 Trainee, 302 Excluded).
- **Owner decision:** keep district-only Gampaha.

### Phase 5: Dedupe + open/closed ✅
- **`pipeline/dedupe.ts`:**
  - **Company names** are normalised: legal words like (Pvt) Ltd and PLC are removed, and a small alias list maps Choreo Labs→WSO2, Dialog Axiata→Dialog and HCLTech→HCL.
  - **Titles** are normalised: word order is ignored, "(1)" counters and "| Town" endings are removed, and intern/internship are treated the same.
  - **When two postings count as the same job:** they share the same fingerprint (company + title + closing date), **or** the company matches and the titles are at least 85% alike.
  - **Safety rules:** different companies never merge, and two known closing dates more than 7 days apart don't merge either.
- **Merging rules:**
  - A company career page wins the title, company name and apply link.
  - Empty fields are filled from the other sites, the earliest posted date is kept, and skills are combined.
- **Open/closed:** a job is open while its closing date hasn't passed **and** some site still showed it in that site's latest *successful* run. Failed runs never close jobs.
- `pnpm dedupe:rebuild` added.
- **Result:** 372 → **333 jobs**; all 391 site links kept; 313 open and 20 closed.

### Phase 6: Scheduler + run logs 🟡 (built and tested locally; not on the server yet)
- `apps/scraper/Dockerfile`:
  - Node 22 slim image, works on ARM, runs as a non-root user.
  - On start it applies database migrations, then runs the scraper once.
- A `scraper` service in `docker-compose.yml` under the "scraper" profile; it reaches the database at `postgres:5432` inside Docker.
- `pnpm runs:last` added.
- Saved downloads older than 30 days are deleted automatically.
- The run exits with code 1 if any source failed.
- `docs/deploy.md`: full server guide, cron at 02:00 UTC with `flock`, `pg_dump` backup at 01:30 UTC kept for 7 days.
- **Tested locally:**
  - The image builds.
  - The container connects to Postgres.
  - The seed, `runs:last` and backup commands work inside the container.

### Phase 7: Dashboard ✅ (built; awaiting the owner's OK)
- **Pages:**
  - Interns (`/`) and Trainees (`/trainees`).
  - Tracked (`/tracked`), grouped by status.
  - Job details (`/jobs/[id]`), with a "seen on" list, apply link and status + notes form.
- Filters in the URL: q, category, work mode, company, status, closing in 7 days, show excluded, show closed. One filter function is shared by the pages and the CSV/JSON export.
- Listens only on 127.0.0.1, and pages tell search engines not to index them.
- CSV export: opens correctly in Excel, and cells can't run as formulas. A security review prompted the final fix (`4cfa0ec`).
- **Checked:**
  - Filters work.
  - Marking a job Applied shows it under Tracked.
  - The export matches the page.
  - Lint and the production build pass.

---

## 4. Current state (2026-12-17)
- **Code:** everything is committed and pushed; `main` = `origin/main`. Latest commit: `4cfa0ec`.
- **Tests:** 187 pass. The type check passes for db, scraper and web.
- **Database (on the owner's PC):**
  - 333 jobs, 313 of them open.
  - Kept roles: 56 Intern, 14 Trainee, 302 Excluded. These were counted before merging, so they add up to 372, not 333.
- **Last real scrape:** 2026-12-16. Nothing is scheduled yet, so data only updates when someone runs `pnpm scrape`.

---

## 5. Pending work

### A. Needs the owner (Claude cannot do these)
1. **Put your real contact email in `.env`.** `SCRAPER_USER_AGENT` still says `your-email@example.com`, and the politeness rule requires a real one. Edit it on the PC, and later in the server's `.env`.
2. **Set up the Oracle server** by following `docs/deploy.md`. This is what makes Phase 6 "done".
3. **Review and approve Phases 5 and 7.** Open the dashboard and check that the kept jobs match what you want.

### B. Claude / any agent can do
4. **Retry LSEG once on a new day:** `pnpm scrape --source "LSEG"`.
5. **Optional:** a `web` service in docker-compose so the dashboard also runs on the server (bound to 127.0.0.1, opened through an SSH tunnel or Tailscale).
6. **Phase 8a, Telegram alerts:** one message per run listing new open Intern jobs and failed sources. Needs a bot token and chat ID from the owner.
7. **Phase 8b, Google Tasks sync:** a task when a job is Saved or Applied. The owner must do the Google Cloud Console OAuth steps.
8. **Phase 8c, AI fallback:** NVIDIA build.nvidia.com, only for postings the rules can't classify. Results cached by content hash, and a `classifiedBy` column added. Needs `NVIDIA_API_KEY`.
9. **Small issues:**
   - **Dialog Enterprise:** Dialog's own page classifies "Intern - Dialog Enterprise" as Other, while intern.lk lists it under IT. Fix with a rule tweak or the AI fallback.
   - **Merged-job details:** values on merged jobs only ever fill in, so a value a site later corrects keeps its old version until `pnpm dedupe:rebuild` is run.
   - **Rooster coverage:** keyword searches read page 1 only. Raise it if too many jobs are missed.

---

## 6. Exactly what to do next, step by step

**Step 1: Contact email (5 min, owner)**
```powershell
notepad .env
```
Set `SCRAPER_USER_AGENT="InternRadarLK/0.1 (personal project; contact: <your real email>)"`.

**Step 2: Daily run on the PC until the server is ready (optional)**
```powershell
pnpm db:up
pnpm scrape
pnpm runs:last
```
- `db:up` needs Docker Desktop to be running.
- `pnpm scrape` takes about 10 minutes because of the polite delays.
- Run it at most **once a day**.

**Step 3: Oracle server (owner, about 1 hour). Follow `docs/deploy.md`, sections 1 to 6:**
1. Install Docker.
2. Add a read-only deploy key and clone the repo to `/opt/internradar`.
3. Create the server's `.env` with a strong password and your real email.
4. `docker compose up -d postgres` → build → migrate → seed, or restore your PC's data instead.
5. Do the first run by hand, then add the two cron lines.
6. Next morning, check `logs/cron.log` and `runs:last`. Phase 6 is done when cron-started runs show **Success**.

**Step 4: LSEG (2 min, any day after 2026-12-16)**
```powershell
pnpm scrape --source "LSEG"
pnpm runs:last
```

**Step 5: Phase 8, one extra at a time, each with its own commit and owner OK.** Start with Telegram (8a):
1. In Telegram, message @BotFather and send `/newbot` → copy the token.
2. Send your bot one message, then open `https://api.telegram.org/bot<token>/getUpdates` and copy `chat.id`.
3. Put both in `.env` as `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.
4. Ask the agent to build 8a. The spec is in `INSTRUCTIONS.md` → Phase 8.

---

## 7. Blockers, how to handle them, and other ways around

| Blocker | Impact | How to handle | Other ways around (allowed) |
|---|---|---|---|
| **WSO2 / Choreo Labs: Cloudflare challenge** (HTTP 403 `cf-mitigated: challenge`) | No jobs from WSO2's own page | The adapter is kept but disabled. Re-test it once a month with a plain `fetch`; if it returns 200, set `enabled: true` in the seed. | WSO2 / Choreo internships **already show up via intern.lk** (e.g. "Intern - Security Operations Center" from Choreo Labs), and the alias maps them to WSO2. A public ATS JSON feed (Lever, Greenhouse, etc.) found in the browser's Network tab would also work. **Never** bypass the challenge. |
| **Virtusa: bot protection** | No Virtusa jobs | Skipped. | Their postings may appear on TopJobs, XpressJobs or LinkedIn. Check whether their ATS has a public JSON feed. |
| **LinkedIn: robots.txt `Disallow: /`** | No LinkedIn jobs | Skipped for good. | Use LinkedIn job alerts by email, by hand. The portals already cover most Sri Lankan postings. |
| **LSEG Workday: HTTP 429 (rate limit)** | LSEG not scraped yet | Retry once on a later day. `politeFetch` already waits 30–60 s on 429 and adds a growing delay for that host. | Run LSEG alone at a quiet hour, e.g. 02:00 UTC on the server. Its listings may also appear on intern.lk or XpressJobs. |
| **Placeholder contact email** | Breaks the politeness rule | The owner edits `.env` (step 1). | For a quick test only: `$env:SCRAPER_USER_AGENT='InternRadarLK/0.1 (personal project)'`. Never invent an email. |
| **No server yet** | No automatic daily runs | Follow `docs/deploy.md`. | Run `pnpm scrape` on the PC once a day, or use Windows Task Scheduler (see below). GitHub Actions only works with a private network to the database, such as Tailscale. **Never** open Postgres to the internet. |
| **Docker Desktop stops after a reboot** | "Can't reach database server" | Start Docker Desktop, then `pnpm db:up`. | Turn on "Start Docker Desktop when you sign in" in Docker Desktop's settings. |
| **Hosting the dashboard publicly (e.g. Vercel)** | Would break the "personal only" rule | Don't. Run it locally or on the server bound to 127.0.0.1. | SSH tunnel `ssh -L 3000:127.0.0.1:3000 ubuntu@<server>`, or Tailscale for phone access. Vercel would need a login on every page and a hosted database such as Neon or Supabase. |
| **TopJobs ads are often images** | Few details (no description) | The title, company and dates still parse. | The AI fallback (8c) works on text only. The same jobs often also appear on XpressJobs or intern.lk, where text is available and dedupe merges them. |
| **Paging limits (Rooster, ITPro and intern.lk read page 1 only)** | Older listings can be missed | A daily run catches new ones, since the newest come first. | Raise the page count for one site at a time, keeping the gaps. |

**Windows Task Scheduler stop-gap** (until the server is ready):
```powershell
schtasks /Create /SC DAILY /ST 07:30 /TN InternRadar /TR "cmd /c cd /d D:\Projects\internship-scraping && pnpm scrape >> logs\scrape.log 2>&1"
```
- `/SC DAILY /ST 07:30` runs it every day at 07:30.
- `/TN` is the task's name.
- `/TR` is the command to run.
- Docker Desktop must be running at that time. Create the `logs` folder first.

---

## 8. Decisions log
| Date | Decision | By |
|---|---|---|
| 2026-12-16 | Repo root = this folder; Postgres on 5434 / 127.0.0.1; Prisma pinned at 7.10.1 | Environment |
| 2026-12-16 | Within a phase, build all pieces without asking about each one; stop at the end of the phase | Owner |
| 2026-12-16 | Add ikman.lk and NCINGA (ncinga.net); skip LinkedIn (robots.txt) | Owner list + rules |
| 2026-12-16 | WSO2 and Virtusa disabled rather than getting around bot protection | Rules |
| 2026-12-16 | Out-of-scope jobs get no job row; raw data is always kept so `--reparse` can bring them back | Phase 4 plan |
| 2026-12-16 | Keep district-only "Gampaha" locations | Owner |
| 2026-12-16 | Fuzzy merge at title similarity ≥ 0.85; known closing dates more than 7 days apart don't merge | Phase 5 |
| 2026-12-16 | Failed runs never close jobs | Phase 5 |
| 2026-12-16 | Scraper in Docker started by cron on Oracle; GitHub Actions backup not added | Phase 6 |
| 2026-12-16 | Dashboard stays private (127.0.0.1, noindex); no Vercel or public hosting | Rules |

## 9. Gotchas for whoever continues
- **psql from PowerShell:** PowerShell 5.1 removes `"` from arguments, so run SQL through bash: `docker compose exec -T postgres psql -U internradar -d internradar <<'SQL' … SQL`. Column names are camelCase and need quotes (`"roleType"`).
- **New HTML sources:** probe them with Node `fetch`, not curl; some sites treat the two differently.
- **After changing a parser or rule,** run `pnpm scrape --reparse` (no network); `pnpm audit:dropped` shows what got filtered.
- **Next.js 16.5 differs from older versions.** Read `apps/web/node_modules/next/dist/docs/`.
  - Database reads go inside `<Suspense>` after `await connection()`.
  - Server actions call `refresh()`.
- **Binary files from PowerShell:** `>` corrupts binary output such as `pg_dump`. Write dumps inside the container and copy them out with `docker compose cp`.
- **Commits:** keep them small and clear, ending with the co-author line. Never commit `.env`.
