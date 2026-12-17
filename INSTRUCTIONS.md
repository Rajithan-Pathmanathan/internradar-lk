# InternRadar LK — Build Instructions (phase by phase)

> **Quick status, pending work, blockers and full history: [docs/PROJECT-STATUS.md](docs/PROJECT-STATUS.md).**

This file is the **hand-off manual**. Any developer or AI agent (Claude Code, Antigravity,
Cursor, …) should be able to open this repo, read this file + `CLAUDE.md`, and continue
exactly where the last one stopped.

- `CLAUDE.md` = the product brief and rules (what and why).
- `INSTRUCTIONS.md` (this file) = the build plan (how, in which order, and how to check it).
- If the two disagree, `CLAUDE.md` wins for rules; this file wins for technical details
  that were discovered while building (ports, versions, gotchas).

---

## 0. How to resume work (read this first)

1. Read `CLAUDE.md` fully, then this file fully.
2. Look at **§3 Progress tracker** below → find the first phase not marked ✅.
3. Read **§2 Environment facts** — they contain decisions that are easy to break.
4. Start Postgres and check the DB is alive:
   ```powershell
   pnpm install
   pnpm db:up
   pnpm db:migrate
   pnpm db:smoke
   ```
   `db:smoke` must print `db smoke OK`.
5. Work on ONE phase. Follow its "Steps", then its "Done when" checklist.
6. When the phase is finished:
   - tick it in §3, add a line to **§5 Progress log** (date, what was done, anything surprising),
   - commit with small clear messages,
   - stop and show the owner how to test it. Wait for the owner's OK before the next phase.

### Working rules for any agent (from CLAUDE.md, do not skip)
- The owner (Jith) is learning. Before writing code for a step, explain in simple English
  **what** you build, **why**, and **which files/functions**.
- Explain every flag of every command you run or suggest.
- One phase at a time. Small commits. **Never push** unless the owner asks.
- Never commit `.env`. Keep `.env.example` updated when you add a setting.
- Personal use only: never publish scraped listings anywhere public. The GitHub repo is private.
- Scraping ethics (robots.txt, 1 run/day, 3–5 s jitter, 1 request per host at a time,
  honest User-Agent, no login, no CAPTCHA bypass, cache raw responses) are **hard rules**.
- Keep it simple: no abstraction until a second real use exists. Prefer Node stdlib, then
  already-installed packages, then a new package only if it saves real work.

---

## 1. Architecture in one picture

```
            (daily cron)
                 │
   apps/scraper  ▼
 ┌───────────────────────────────────────────────────────────────┐
 │ sources/*.ts  ──fetch──►  RawListing (raw payload + hash)      │
 │                               │ (only new / changed)           │
 │                               ▼                                │
 │ pipeline/normalize.ts  → NormalizedJob                         │
 │ pipeline/classify.ts   → roleType, category, workMode, scope   │
 │ pipeline/dedupe.ts     → fingerprint, merge into Job           │
 │ pipeline/run.ts        → ScrapeRun log, isActive / closed      │
 └───────────────────────────────────────────────────────────────┘
                 │  Prisma (packages/db)
                 ▼
          PostgreSQL 16 (Docker)
                 ▲
   apps/web      │  Next.js server components read via Prisma
 ┌───────────────────────────────────────────────────────────────┐
 │ Interns tab · Trainees tab · Tracked · filters · export        │
 │ status changes → UserTracking                                  │
 └───────────────────────────────────────────────────────────────┘
```

Tables (see `packages/db/prisma/schema.prisma`, each field is commented):

| Table | Purpose |
|---|---|
| `sources` | One row per site we scrape (TopJobs, WSO2, …). `enabled` switches it off. |
| `raw_listings` | Exactly what the site returned for one posting. `(sourceId, rawId)` unique. `contentHash` = sha256 of payload → change detection. |
| `jobs` | Clean, de-duplicated job. `fingerprint` unique. `isActive` false when closed/gone. |
| `job_sources` | "This job was seen on this source at this URL." One job can have many. |
| `user_tracking` | My status for a job: Saved / Applied / Interviewing / Rejected / Offer. |
| `scrape_runs` | One row per source per run: counts, status, error text. |

"New" and "Closing Soon" are **not stored**; they are computed when reading:
- New = job has no `user_tracking` row.
- Closing Soon = `closingDate` within the next 7 days.

---

## 2. Environment facts (discovered in Phase 0 — do not "fix" these)

| Fact | Why |
|---|---|
| Repo root is this folder (`internship-scraping`), not a subfolder `internradar-lk/`. | Simpler. |
| Node 22, pnpm 11.20, Docker 29, Windows 11 dev machine (PowerShell). | Owner's machine. |
| Postgres runs on **host port 5434**, bound to **127.0.0.1** only. | 5432 (local Postgres) and 5433 (another project's container) are taken. 127.0.0.1 = not reachable from the LAN. |
| `DATABASE_URL` uses `127.0.0.1`, **not** `localhost`. | On this Windows machine `localhost` resolves to IPv6 `::1` first and Docker does not answer there → `P1001 Can't reach database`. |
| **Prisma 7.10.1**, pinned exactly (`prisma`, `@prisma/client`, `@prisma/adapter-pg`). | `pnpm add prisma` installs `8.0.0-rc.*` (npm "latest" tag points at an RC). Never mix versions. |
| Prisma 7 style: `packages/db/prisma.config.ts` holds the DB URL; `schema.prisma` datasource has no `url`; generator is `prisma-client` with output `src/generated/prisma` (git-ignored); client is created with the `PrismaPg` driver adapter. | Prisma 7 requirements. Run `pnpm db:generate` after cloning. |
| `prisma.config.ts` loads the **root** `.env` with `process.loadEnvFile`. | One `.env` for the whole repo. |
| Apps must load `.env` themselves: e.g. `tsx --env-file=.env …` or `node --env-file=.env …`. | `packages/db/src/index.ts` throws if `DATABASE_URL` is missing. |
| pnpm 11 blocks install scripts unless listed under `allowBuilds:` in `pnpm-workspace.yaml`. | Add new entries there (e.g. Playwright, sharp) when an install prints `ERR_PNPM_IGNORED_BUILDS`. |
| TypeScript 7 (`tsc`), `tsx` runs TS directly (no build step in dev). Imports use explicit `.ts` extensions (`allowImportingTsExtensions`). | Fast, simple. |
| Shared TS settings: `tsconfig.base.json`; each package `extends` it. | |
| **Next.js 16.5** in `apps/web` (App Router, Turbopack, Tailwind 4, `cacheComponents` on). Its own docs are in `apps/web/node_modules/next/dist/docs/` — read them, APIs differ from older Next. | Scaffolded by `create-next-app`. |
| Web loads the root `.env` in `apps/web/next.config.ts` (`process.loadEnvFile`, if the file exists). | Same single `.env` as everything else. |
| Web pages read the DB inside `<Suspense>` and call `await connection()` first; reading `new Date()` or the DB while prerendering is a build error with cacheComponents. Server actions call `refresh()` after writing. | Next 16 Cache Components rules. |

### Root scripts (`package.json`)
| Script | What it does |
|---|---|
| `pnpm db:up` | `docker compose up -d` — start Postgres in background. |
| `pnpm db:down` | Stop Postgres (data stays in the `pgdata` volume). |
| `pnpm db:migrate` | `prisma migrate dev` — create + apply a migration after editing the schema (add `--name something`). |
| `pnpm db:generate` | Regenerate the Prisma client (after clone or schema change). |
| `pnpm db:studio` | Open Prisma Studio (browser UI for tables), usually http://localhost:5555. |
| `pnpm db:seed` | Upsert the 15 sources from Phase 1 recon (safe to re-run). |
| `pnpm db:smoke` | Write/read/delete one row → proves DB + client work. |
| `pnpm typecheck` | Type-check `packages/db`, `apps/scraper` and `apps/web` (web runs `next typegen` first). |
| `pnpm web` | Dashboard dev server on http://127.0.0.1:3000 (bound to 127.0.0.1 only). |
| `pnpm runs:last` | Latest scrape run per source. |
| `pnpm audit:dropped` | Intern/trainee postings the classifier drops, with the reason. |
| `pnpm dedupe:rebuild` | Rebuild all untracked jobs from stored raw listings (no network). |
| `pnpm scrape` | Run all enabled sources that have an adapter. `pnpm scrape --source "Sysco LABS"` runs one. |
| `pnpm test` | Parser/rule tests from fixtures (no network, no DB). |

### Phase 2 discoveries
- Postgres columns are camelCase (`"roleType"`, `"itemsFound"`); only table names are snake_case.
  In psql, quote them. PowerShell 5.1 strips `"` when calling native tools, so run SQL through
  bash (`docker compose exec -T postgres psql -U internradar -d internradar <<'SQL' … SQL`) or Prisma Studio.
- Hash only stable fields. Workday's `postedOn` ("Posted Today") and `similarJobs` change daily and
  are dropped before hashing, otherwise every run marks every job "changed".
- Workday list pages report `total` only at `offset=0` (later pages say 0); page size max 20.
- `SCRAPER_USER_AGENT` in `.env` must hold the owner's real contact. Agents must not invent one;
  if it is still the placeholder, override for a test run with
  `$env:SCRAPER_USER_AGENT='InternRadarLK/0.1 (personal project)'` (`--env-file` never overrides an already-set variable).

---

## 3. Progress tracker

| Phase | Name | Status |
|---|---|---|
| 0 | Scaffold: monorepo, Postgres, Prisma schema, .env.example | ✅ done |
| 1 | Source recon → `docs/sources.md` + seed `sources` table | ✅ done |
| 2 | First scraper end to end (Sysco LABS via Workday JSON) | ✅ done |
| 3 | Remaining scrapers, one at a time — see per-source table below | ✅ done 2026-12-16 (13 sources live; LSEG retry pending) — awaiting user OK for Phase 4 |
| 4 | Classifier (role type, category, location, work mode, dates, skills) | ✅ done 2026-12-16 (Gampaha kept per owner) — next: Phase 5 |
| 5 | Deduplication + change detection | ✅ done 2026-12-16 |
| 6 | Scheduler on Oracle server + run logs | 🟡 built + tested locally 2026-12-16 — server setup by owner (docs/deploy.md) |
| 7 | Dashboard (Next.js) | ✅ built 2026-12-16 — awaiting owner review |
| 8 | Extras: Telegram, Google Tasks, LLM fallback | ⬜ |

Legend: ⬜ not started · 🟨 in progress · ✅ done (owner approved)

### Phase 3 per-source status (update after each source)

| Source | Adapter file | Status |
|---|---|---|
| Sysco LABS | `sources/workday.ts` | ✅ live-verified (Phase 2) |
| LSEG | `sources/workday.ts` (config in `sources/index.ts`) | 🟨 built + unit-tested; live run blocked by HTTP 429 on 2026-12-16 (twice, morning + afternoon) → run once on a later day and check `itemsNew` then `0` |
| XpressJobs | `sources/xpressjobs.ts` | ✅ live-verified 2026-12-16 (230 jobs) |
| intern.lk | `sources/internlk.ts` | ✅ live-verified 2026-12-16 (196 jobs, 22 IT internships) |
| Pearson | `sources/pearson.ts` | ✅ live-verified 2026-12-16 (7 jobs, 1 request) |
| Rooster.jobs | `sources/rooster.ts` | ✅ live-verified 2026-12-16 (191 jobs, 16 requests) |
| WSO2 / Choreo Labs | `sources/wso2.ts` | ⛔ disabled 2026-12-16 — Cloudflare challenge to our client (no bypass); covered via intern.lk |
| MillenniumIT ESP | `sources/mitesp.ts` | ✅ live-verified 2026-12-16 (42 jobs, 3 internships, 2 requests) |
| N-able | `sources/nable.ts` | ✅ live-verified 2026-12-16 (11 jobs, 1 request) |
| NCINGA (`ncinga.net`) | `sources/ncinga.ts` | ✅ live-verified 2026-12-16 (4 jobs, 2 internships, 5 requests) |
| IFS | `sources/ifs.ts` | ✅ live-verified 2026-12-16 (24 Colombo jobs, 1 request) |
| ITPro.lk | `sources/itpro.ts` | ✅ live-verified 2026-12-16 (145 jobs, 4 requests, 10 s gaps) |
| Dialog Axiata | `sources/dialog.ts` | ✅ live-verified 2026-12-16 (31 vacancies, 7 internships, 2 requests) |
| TopJobs | `sources/topjobs.ts` | ✅ live-verified 2026-12-16 (209 ads, HNS + SDQ, 2 requests) |
| ikman.lk (IT and Network Industry) | `sources/ikman.ts` | ✅ live-verified 2026-12-16 (91 ads, 4 requests) |
| Virtusa, LinkedIn | — | ⛔ skipped (bot protection / robots.txt `Disallow: /`) |

---

## 4. Phases in detail

Each phase has: **Goal · Why · Responsible for · Not responsible for · Files · Steps ·
Done when · Commits · Gotchas.**

---

### Phase 0 — Scaffold ✅

**Goal:** an empty monorepo with a working database and typed DB client.

**Responsible for:** pnpm workspace, `docker-compose.yml` (Postgres 16), Prisma schema for
all six tables + first migration, `.env.example`, shared `@internradar/db` package, smoke test.

**Files created:** `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`,
`.env.example`, `docker-compose.yml`, `packages/db/{package.json,tsconfig.json,prisma.config.ts,smoke.ts}`,
`packages/db/prisma/schema.prisma`, `packages/db/prisma/migrations/*_init/`, `packages/db/src/index.ts`.

**Done when (all verified):** `pnpm db:up` healthy · `pnpm db:migrate` says "in sync" ·
`pnpm db:smoke` prints `db smoke OK, tables: 7n` · `pnpm typecheck` exit 0 · Prisma Studio shows 6 tables.

---

### Phase 1 — Source recon → `docs/sources.md`

**Goal:** for each of the 15 sources, know (a) whether we are allowed to scrape it,
(b) the cheapest way to get its listings, (c) what fields it gives us. **No scraper code yet.**

**Why:** choosing JSON vs HTML vs Playwright per source decides how much code Phase 2–3 need.
Checking robots.txt first is a hard rule.

**Responsible for**
- robots.txt check for every source (+ note `Crawl-delay` and `Sitemap:` lines).
- Finding a public JSON endpoint where one exists (browser DevTools → Network → Fetch/XHR).
- Detecting the ATS behind each company careers page.
- One recon record per source in `docs/sources.md`.
- A seed script that inserts the 15 rows into `sources`.

**Not responsible for:** writing scrapers, parsing, storing listings.

**Sources**
- Portals: TopJobs, XpressJobs, ITPro.lk, Rooster.jobs, intern.lk
- Companies: WSO2 / Choreo Labs, IFS, MillenniumIT ESP, NCINGA, Virtusa, Sysco LABS, N-able,
  LSEG, Pearson, Dialog Axiata

**Files**
- `docs/sources.md` — recon table + one section per source.
- `packages/db/seed.ts` — upsert the 15 sources (by `name`). Add root script
  `"db:seed": "tsx --env-file=.env packages/db/seed.ts"`.

**Steps**
1. For each source, fetch robots.txt with an honest User-Agent:
   ```powershell
   curl.exe -s -A "InternRadarLK/0.1 (personal project)" https://www.topjobs.lk/robots.txt
   ```
   `-s` = silent (no progress bar), `-A` = User-Agent string. Read which paths are `Disallow`ed
   for `User-agent: *`. If the listings path is disallowed → mark source **SKIPPED** and say why.
2. Open the listings page in a normal browser, DevTools → Network → filter **Fetch/XHR** →
   reload → look for responses that contain job titles as JSON. Note URL, method (GET/POST),
   query/body params, pagination (page/offset/limit/cursor), and whether it needs cookies/tokens
   (if it needs login → skip).
3. ATS fingerprints to look for (verify each; do not assume):
   - Workday: host `*.myworkdayjobs.com`, POST `/wday/cxs/{tenant}/{site}/jobs` with JSON body
     `{"limit":20,"offset":0,"searchText":"intern"}`.
   - Lever: `https://api.lever.co/v0/postings/{company}?mode=json`.
   - Greenhouse: `https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`.
   - SmartRecruiters: `https://api.smartrecruiters.com/v1/companies/{id}/postings`.
   - Manatal: `careers-page.com/{company}` (check its XHR calls).
   - Others: HiBob, BambooHR, Zoho Recruit, Teamtailor, Recruitee, Personio — each has a JSON feed.
4. If no JSON: view page source (Ctrl+U). If the job titles are in the raw HTML → **Cheerio**.
   If not (rendered by JS) → **Playwright**.
5. Write the record (template below) in `docs/sources.md`.
6. Write `packages/db/seed.ts` with the 15 sources (`kind`: PORTAL or COMPANY, `enabled: false`
   for skipped ones, `robotsNote` = one-line summary). Run `pnpm db:seed`; check in Prisma Studio.

**Record template (`docs/sources.md`)**
```md
## TopJobs
- Listing URL:
- robots.txt: allowed / disallowed paths (date checked: yyyy-mm-dd)
- Method: JSON | Cheerio | Playwright | SKIPPED (reason)
- Endpoint / selector:
- Pagination:
- Fields available: title, company, location, posted, closing, description, apply url, id
- Stable id (rawId) comes from:
- Filters we can push to the source (e.g. category=IT, keyword=intern):
- Notes / gotchas:
```
Plus one summary table at the top: Source | Method | Difficulty (1–5) | Status.

**Done when:** 15 records exist, each has a robots verdict + method; summary table ranks sources
by ease; `sources` table has 15 rows; owner approved which source is "easiest JSON" for Phase 2.

**Commits:** `docs: add source recon for portals`, `docs: add source recon for company pages`,
`feat(db): seed sources table`.

**Gotchas:** robots.txt can differ between `www.` and bare domain — check the host you will fetch.
Recon is manual browsing; do not write automated crawlers in this phase.

---

### Phase 2 — First scraper end to end

**Goal:** one source — **Sysco LABS (Workday CXS JSON)**, picked in Phase 1: clean public JSON,
no login, a Sri Lanka location facet, and it already lists interns. The same adapter then also
covers LSEG (see `docs/sources.md`). It flows all the way: fetch → `raw_listings` →
`jobs` + `job_sources`, with a `scrape_runs` row. Proves the whole pipeline before scaling.

**Why:** the shared pieces (polite HTTP client, cache, run logging, upserts) are written once
here and reused by every later source.

**Responsible for**
- Creating the `apps/scraper` package.
- `lib/http.ts` — the ONLY way scrapers make requests (politeness lives here).
- `lib/robots.ts` — refuse URLs disallowed by robots.txt.
- `lib/cache.ts` — save every raw response to disk.
- The source adapter contract and the first adapter.
- `pipeline/run.ts` — orchestrates one run; very simple temporary classification/fingerprint
  (Phase 4 and 5 replace them).

**Not responsible for:** good classification (Phase 4), fuzzy dedupe / closing jobs (Phase 5),
scheduling (Phase 6).

**Files**
```
apps/scraper/
  package.json          # name @internradar/scraper, depends on "@internradar/db": "workspace:*"
  tsconfig.json         # extends ../../tsconfig.base.json
  src/
    lib/http.ts         # politeFetch(url, opts) → body text. Includes the robots.txt check
                        #   (robots-parser; RFC 9309: 4xx = allow all, 5xx = deny all) and Crawl-delay.
    lib/cache.ts        # saveRaw(source, key, body) → cache/yyyy-mm-dd/<source>/; sha256(); colomboDate()
    sources/types.ts    # SourceAdapter + RawItem + NormalizedJob types
    sources/workday.ts  # workday(config) adapter + pure parseWorkday() — reused for LSEG
    sources/index.ts    # list of adapters (one config entry per source)
    pipeline/normalize.ts # htmlToText + TEMPORARY roleTypeOf/categoryOf/workModeOf (Phase 4 replaces)
    pipeline/run.ts     # entry point
  test/fixtures/sysco-workday-detail.json
  test/workday.test.ts  # node:test, parses fixture, asserts fields
```
(As built: robots lives inside `http.ts` and sha256 inside `cache.ts` — fewer files, no circular import.)
Root scripts: `"scrape": "tsx --env-file=.env apps/scraper/src/pipeline/run.ts"`,
`"test": "node --import tsx --test \"apps/scraper/test/*.test.ts\""`.

**Contracts**
```ts
// sources/types.ts
export type NormalizedJob = { /* exactly as in CLAUDE.md */ };
export type RawItem = { rawId: string; url: string; payload: unknown };
export type SourceAdapter = {
  name: string;                       // must equal sources.name in DB
  fetch(): AsyncIterable<RawItem>;    // uses politeFetch only; handles pagination
  parse(item: RawItem): NormalizedJob | null; // pure function, no network → testable
};
```

**`lib/http.ts` rules (hard requirements)**
- Header `User-Agent` = `process.env.SCRAPER_USER_AGENT` (fail fast if missing).
- Per-host queue: at most 1 request in flight per host; wait a random 3000–5000 ms between
  requests to the same host (`await setTimeout(ms)` from `node:timers/promises`).
- Calls `isAllowed(url)` first; throws `RobotsDisallowed` if not allowed.
- Retries: on 429/503 respect `Retry-After`, else back off (5 s, 15 s), max 2 retries. Never
  retry 4xx (except 429).
- Timeout 30 s (`AbortSignal.timeout(30_000)`).
- Every successful body is passed to `saveRaw`.

**`pipeline/run.ts` flow (per enabled source with an adapter)**
1. Create `ScrapeRun` (status Running).
2. `for await (item of adapter.fetch())`:
   - `hash = sha256(JSON.stringify(item.payload))`
   - upsert `RawListing` by `(sourceId, rawId)`:
     new → insert (itemsNew++); same hash → update `lastSeenAt` only; different hash →
     update payload/hash/`lastSeenAt`, set `parsedAt=null` (itemsChanged++).
3. For raw listings with `parsedAt = null`: `parse()` → NormalizedJob → temporary fingerprint
   `lower(company)|lower(title)|closingDate` → upsert `Job` by fingerprint, upsert `JobSource`
   by `rawListingId`, set `parsedAt = now()`.
4. Finish `ScrapeRun` (Success + counts) or (Failed + error message). One source failing must
   NOT stop the others (try/catch per source).
5. CLI flag: `pnpm scrape --source "<name>"` runs one source; no flag = all enabled.
   Use `node:util` `parseArgs`.

**Done when**
- `pnpm scrape --source "<first>"` inserts rows into `raw_listings`, `jobs`, `job_sources`,
  and a Success row in `scrape_runs` (check Prisma Studio).
- Running it a second time → `itemsNew = 0`, no duplicate jobs.
- `cache/yyyy-mm-dd/<source>/` contains raw responses.
- `pnpm test` passes (parser test from fixture).
- Request log shows ≥3 s between requests to the same host.

**Commits:** `feat(scraper): polite http client with robots + cache`,
`feat(scraper): run pipeline with raw listing upsert and run log`,
`feat(scraper): <first> source adapter + parser test`.

**Gotchas:** keep `parse()` pure (no DB, no fetch) so tests use fixtures and re-parsing from
cache needs no network. Dates: store as `new Date("yyyy-mm-dd")` into `@db.Date` columns.

---

### Phase 3 — Remaining scrapers, one at a time

**Goal:** every allowed source from `docs/sources.md` has an adapter.

**Responsible for:** one adapter + fixture + parser test per source; Playwright setup for
JS-only sites; updating `docs/sources.md` with what was learned.

**Not responsible for:** classification quality (Phase 4) — parsers just extract raw fields.

**Steps (repeat per source, easiest first)**
1. Re-read its recon record. Re-check robots.txt (it may have changed).
2. Save one real response as `test/fixtures/<source>.(json|html)`.
3. Write `sources/<source>.ts`: `fetch()` (pagination, push filters to the source when
   possible e.g. IT category / keyword "intern" to reduce requests) and pure `parse()`.
   - JSON → `politeFetch` + `res.json()`.
   - HTML → `politeFetch` + `cheerio.load(html)`; add `cheerio` dependency once.
   - JS-rendered → Playwright (see below).
4. Add the adapter to `sources/index.ts`. Write the parser test. Run
   `pnpm scrape --source "<name>"` and check data in Studio.
5. Commit: `feat(scraper): add <source> adapter`.

**Playwright (only when needed)**
- `pnpm add playwright --filter @internradar/scraper`, then
  `pnpm --filter @internradar/scraper exec playwright install chromium`
  (`install chromium` = download only the Chromium browser, not Firefox/WebKit).
- Add `playwright` to `allowBuilds` if pnpm asks.
- One shared browser per run, one page at a time, same 3–5 s delay rule, block images/fonts
  (`page.route`) to save bandwidth. Prefer intercepting the page's own JSON XHR
  (`page.waitForResponse`) over reading the DOM — more stable.
- Respect robots.txt the same way (call `isAllowed` before `page.goto`).

**Done when:** every non-skipped source has an adapter, a passing parser test, and at least
one successful `scrape_runs` row. `pnpm scrape` (all sources) completes with no crashes even
if one source fails.

**Gotchas:** sites change HTML; tests from fixtures catch parser breaks. Record the date a
fixture was captured in the test file. Portals repost the same job many times — that is
Phase 5's problem, don't dedupe in parsers.

---

### Phase 4 — Classifier

**Goal:** decide for every job: `roleType`, `category`, `workMode`, in-scope location, clean
dates, `skills` — using plain rules, with unit tests.

**Why:** this is the "filter" from CLAUDE.md. Rules first; LLM only later for leftovers.

**Responsible for**
- `pipeline/classify.ts` — pure functions:
  - `roleTypeOf(title, description?)` → Intern | Trainee | Excluded
    - Intern: `\bintern(ship)?\b` (also "industrial training", "internship programme").
    - Trainee: `\btrainee\b`.
    - Excluded wins when title contains: graduate, associate, junior (full-time), senior, lead,
      manager, principal, architect, "software engineer" without intern…
    - Order: Excluded keywords checked AFTER intern? Decide with tests: "Intern - Associate
      Engineer" should be Intern; "Senior Associate" Excluded. Write those as test cases.
  - `categoryOf(title, description)` → keyword scoring; highest score wins, title words count
    double; below threshold → Other.
    - SysAdmin: system administrator, sysadmin, linux, windows server, active directory, it support, infrastructure, network
    - CloudDevOps: devops, cloud, aws, azure, gcp, kubernetes, docker, ci/cd, terraform, platform engineer
    - SRE: sre, site reliability, observability, monitoring, on-call
    - CybersecuritySOC: security, soc, siem, cyber, penetration, vapt, grc, iam, threat, incident response
  - `workModeOf(text)` → OnSite | Hybrid | Remote | Unknown ("remote" alone → Remote; "hybrid" → Hybrid; "on-site/onsite/office" → OnSite).
  - `inScopeLocation(location)` → boolean using the suburb list in CLAUDE.md (Colombo 01–15,
    Dehiwala, Mount Lavinia, Rajagiriya, Battaramulla, Nugegoda, Malabe, Kotte, Ja-Ela,
    Negombo, Moratuwa, Kelaniya, Wattala). Unknown/empty location → keep (true) and let me decide.
  - `skillsOf(text)` → matches from a fixed keyword list (linux, aws, azure, docker, k8s, python, bash, terraform, ansible, siem, wireshark, networking, …).
- `lib/dates.ts` — `parseDate(text, today)` → `yyyy-mm-dd | null`. Handle: `2026-12-12`,
  `12/12/2026` (Sri Lanka = day/month/year), `12 Dec 2026`, `Dec 12, 2026`, `12th December`,
  "Closing in 5 days", "today", "yesterday", "2 days ago". Timezone Asia/Colombo.
- Wire into `pipeline/run.ts`: after `parse()`, run classify.
- **Scope decision (where filtered jobs go):**
  - Out-of-scope location, `workMode = Remote`, or `category = Other` → **no Job row**; the
    RawListing is kept (with `parsedAt` set) so nothing is lost and it can be re-classified.
  - `roleType = Excluded` → Job row is stored but hidden by default in the dashboard
    ("show excluded" toggle). Useful to audit the rules.
- Re-classify command: `pnpm scrape --reparse` sets `parsedAt=null` for all raw listings and
  re-runs step 3 of the pipeline **from DB/cache, no network**.

**Not responsible for:** merging duplicates (Phase 5), LLM (Phase 8).

**Files:** `apps/scraper/src/pipeline/classify.ts`, `apps/scraper/src/lib/dates.ts`,
`apps/scraper/test/classify.test.ts`, `apps/scraper/test/dates.test.ts`.

**Done when:** ≥40 table-driven test cases (real titles from fixtures) pass; `--reparse` works;
Studio shows sensible categories; owner reviewed a sample of 30 jobs and agrees.

**Commits:** `feat(scraper): date parser with tests`, `feat(scraper): rule-based classifier`,
`feat(scraper): --reparse from stored raw listings`.

**Gotchas:** word boundaries (`\b`) matter: "internal" ≠ "intern", "associate" in company
name ≠ job level (use title only for level rules). Keep keyword lists in one place (top of
`classify.ts`) so tuning is easy.

---

### Phase 5 — Deduplication + change detection

**Goal:** one Job per real opening even when it appears on 3 portals + the company page; know
when a job is new, updated, or closed.

**Responsible for**
- `pipeline/dedupe.ts`:
  - `normalizeCompany(name)` — lowercase, strip `(pvt) ltd`, `private limited`, `plc`, `llc`,
    `inc`, punctuation; then alias map (`{"wso2 llc": "WSO2", "choreo labs": "WSO2", "sysco labs sri lanka": "Sysco LABS", …}`) → canonical name.
  - `normalizeTitle(title)` — lowercase, strip punctuation/extra spaces, `internship`→`intern`,
    remove noise words (`urgent`, `vacancy`, `- colombo`, `2026`).
  - `fingerprint(job)` = `${normCompany}|${normTitle}|${closingDate ?? "none"}`.
  - `similarity(a, b)` — Dice coefficient on character bigrams (~15 lines, no package).
  - `findMatch(job)` — exact fingerprint, else same normalized company + `similarity ≥ 0.85`
    among **active** jobs → merge.
  - Merge: add/update `JobSource`; keep the best `applyUrl` (a `COMPANY` source's link beats a
    portal's); fill empty fields (closingDate, skills union); update `lastSeenAt`.
    If closing date changed, update `fingerprint` too.
- Change detection in `pipeline/run.ts`:
  - `firstSeenAt` set on insert only; `lastSeenAt` updated every time any source shows it.
  - After all sources run: a job becomes `isActive=false` when **(a)** `closingDate < today`
    or **(b)** none of its `job_sources` were seen in the latest **successful** run of their source.
    Never close jobs because a source **failed** — otherwise one outage closes everything.
  - A closed job that reappears → `isActive=true` again.
- One-off script `pnpm dedupe:rebuild` that merges existing duplicates (for data from Phases 2–4).

**Not responsible for:** UI of duplicates (Phase 7 shows "seen on: TopJobs, WSO2" from `job_sources`).

**Files:** `apps/scraper/src/pipeline/dedupe.ts`, `apps/scraper/test/dedupe.test.ts`, changes in `run.ts`.

**Done when:** tests cover: same job on two portals → 1 job / 2 sources; "DevOps Intern" vs
"Intern - DevOps" merge; different companies never merge; closed detection with a failed
source does NOT close jobs. Real run: duplicate count in Studio drops; no job lost.

**Commits:** `feat(scraper): job normalization + fingerprint`, `feat(scraper): fuzzy merge into job_sources`,
`feat(scraper): active/closed detection`.

---

### Phase 6 — Scheduler (Oracle server) + run logs

**Goal:** the pipeline runs by itself once a day on the Oracle Cloud server and I can see if it failed.

**Responsible for**
- `apps/scraper/Dockerfile` — multi-stage, `node:22-slim` (or `mcr.microsoft.com/playwright:<version>-noble`
  if any adapter uses Playwright; version must match the installed `playwright` package).
  Runs `prisma migrate deploy` then `pnpm scrape`.
- Add `scraper` service to `docker-compose.yml` under `profiles: ["scraper"]` so `db:up` does not start it.
  Mount `./cache` as a volume.
- Server setup notes in `docs/deploy.md`: install Docker, clone repo (private, deploy key),
  create `.env` on the server, `docker compose up -d postgres`, first run by hand.
- Cron entry (server is UTC; 02:00 UTC = 07:30 Sri Lanka):
  ```cron
  0 2 * * * cd /opt/internradar && flock -n /tmp/internradar.lock docker compose --profile scraper run --rm scraper >> logs/cron.log 2>&1
  ```
  `flock -n` = skip if the previous run is still going; `run --rm` = start a one-off container
  and delete it after; `>> … 2>&1` = append stdout and stderr to a log file.
- Run logs: `scrape_runs` rows (already) + structured stdout lines (one JSON object per event).
  Add `pnpm runs:last` script that prints the latest run per source (status, counts, error).
- Cache cleanup: delete `cache/` folders older than 30 days (in the same cron or at run start).
- Backup option (only if the server is unavailable): `.github/workflows/scrape.yml` with
  `on: schedule: - cron: "0 2 * * *"` and `workflow_dispatch`; DB URL from repo secret. Only
  use if the DB is reachable safely (e.g. via Tailscale) — never open Postgres to the internet.
- DB backup: nightly `pg_dump` to a file, keep 7 days.

**Not responsible for:** alerts (Phase 8).

**Done when:** a cron-triggered run on the server writes Success rows to `scrape_runs`;
`logs/cron.log` grows daily; killing one source does not break the run; owner can run
`pnpm runs:last` and read the result.

**Commits:** `build(scraper): Dockerfile`, `build: scraper compose profile`, `docs: server deploy + cron`.

**Gotchas:** Postgres on the server must stay bound to 127.0.0.1 (same compose file). Oracle
free-tier ARM is `arm64` — use multi-arch images (node slim and Playwright both are).

---

### Phase 7 — Dashboard (Next.js App Router + Tailwind)

**Goal:** a private web page where I see the jobs, filter them, and track my applications.

**Responsible for**
- `apps/web` created with `pnpm create next-app` (App Router, TypeScript, Tailwind, ESLint, no `src/` dir optional).
  Depends on `@internradar/db` (`workspace:*`). Add `transpilePackages: ["@internradar/db"]` in `next.config.ts`
  and load root `.env` (e.g. `dotenv` in `next.config.ts` or symlink — choose the simplest that works and document it in §2).
- Pages (server components query Prisma directly, no separate API layer):
  - `/` — **Interns** tab: active jobs, `roleType = Intern`, sorted by closing date (soonest first, nulls last).
  - `/trainees` — same for Trainee.
  - `/tracked` — jobs with a `user_tracking` row, grouped by status.
  - `/jobs/[id]` — details, all sources ("seen on"), apply link, notes.
- Filters as URL search params (shareable, back-button friendly): `q` (title/company search,
  `contains` + `mode: "insensitive"`), `category`, `workMode`, `company`, `status`, `closing=7d`,
  `showExcluded=1`, `showClosed=1`.
- Badges: **New** (no tracking row), **Closing Soon** (≤7 days), category, work mode.
- Status change: server action that upserts `UserTracking` (Saved → Applied → Interviewing →
  Rejected/Offer), sets `appliedAt` when moving to Applied; notes textarea.
- Export: route handlers `app/export/csv/route.ts` and `app/export/json/route.ts` returning
  the current filtered list (same filter function as the page — write it once in `lib/filters.ts`).
- Display names for enums in one map (`CloudDevOps` → "Cloud/DevOps", `OnSite` → "On-site").
- Root scripts: `"web": "pnpm --filter @internradar/web dev"`.

**Security / privacy:** personal only. Run locally, or on the server bound to 127.0.0.1 and
reach it via SSH tunnel or Tailscale. Never deploy publicly (scraped content must not be republished).

**Not responsible for:** user accounts, mobile app, public hosting.

**Done when:** I can filter to "Cloud/DevOps, Hybrid, closing in 7 days", mark a job Applied,
see it under /tracked after reload, and download CSV with the same rows.

**Commits:** `feat(web): scaffold next app`, `feat(web): jobs list with filters`,
`feat(web): status tracking`, `feat(web): csv/json export`.

---

### Phase 8 — Extras

Each extra is independent; do them one at a time, each with its own commit and owner OK.

**8a. Telegram alerts**
- Create a bot with @BotFather → token; get my chat id. Put in `.env` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).
- After each run: send one message listing **new active Intern jobs** (title, company, closing
  date, apply link) + any **failed sources**. Use `fetch` to
  `https://api.telegram.org/bot<token>/sendMessage` (no library). Max one message per run.
- Done when: a run with a new job sends exactly one message; a run with nothing new sends nothing.

**8b. Google Tasks sync**
- When a job is set to Saved/Applied, create a Google Task with the closing date as due date.
- Needs a Google Cloud project + OAuth (desktop client), refresh token stored in `.env`. The
  owner must do the Google Console steps and consent screen themselves.
- Store the task id (needs a new nullable column `UserTracking.googleTaskId` → migration).

**8c. LLM fallback (NVIDIA build.nvidia.com, OpenAI-compatible API)**
- Only for postings the rules could not classify (category Other with some IT words, or
  roleType unclear). Never for every posting.
- Base URL `https://integrate.api.nvidia.com/v1`, key `NVIDIA_API_KEY`. Ask for strict JSON
  `{category, roleType, workMode}`; validate it; on invalid output keep the rule result.
- Cache by `contentHash` so the same posting is never sent twice. Add `Job.classifiedBy`
  (`rules` | `llm`) column via migration so the dashboard can show it.
- Done when: a test posting the rules miss gets classified, cached, and marked `llm`.

---

## 5. Progress log

Add one entry per work session (newest at the bottom).

- **2026-12-16 — Phase 0 done (Claude Code).** Scaffolded pnpm monorepo, Postgres 16 in
  Docker on 127.0.0.1:5434, Prisma 7.10.1 schema (6 tables) + `init` migration, shared
  `@internradar/db` client with `PrismaPg` adapter, smoke test passes. Surprises: npm `latest`
  for `prisma` is an 8.0 RC (pinned 7.10.1); ports 5432/5433 busy; `localhost` → IPv6 fails,
  use `127.0.0.1`; pnpm 11 needs `allowBuilds`. Private GitHub repo created. Next: Phase 1.
- **2026-12-16 — Phase 1 done, awaiting owner OK (Claude Code).** Recon of all 15 sources in
  `docs/sources.md`; `sources` table seeded via `pnpm db:seed` (13 enabled, 2 skipped: Virtusa =
  Akamai bot protection, NCINGA = domain now buyogo.com with no careers page). Findings:
  wso2.com → choreolabs.com; MillenniumIT ESP → mitesp.com + Manatal; Sysco LABS and LSEG are
  Workday JSON; IFS is SmartRecruiters (API host robots-disallows all bots, HTML career host is
  fine); the N-able we want is the Sri Lankan `n-able.biz`, not global `n-able.com`; intern.lk
  search API gives page 1 only without login; Rooster's POST body still to capture.
  Gotcha: PowerShell 5.1 `Get-Content -Raw` mangles UTF-8 (→ becomes â†’) — edit docs with an
  editor, not PowerShell string replace. Next: Phase 2 with Sysco LABS.
- **2026-12-16 — Phase 2 done, awaiting owner OK (Claude Code).** `apps/scraper` with
  `politeFetch` (robots, UA, per-host queue, 3–5 s jitter / Crawl-delay, retries, 30 s timeout,
  disk cache), Workday adapter configured for Sysco LABS, run pipeline with `scrape_runs` logging.
  Run 1: 44 found / 44 new / 44 parsed → 31 jobs (same-title requisitions merge under the
  temporary exact fingerprint; 44 `job_sources` kept). Run 2: 44 found / 0 new / 0 changed.
  Measured request gaps 3.5–6.0 s. 7 Sysco internships incl. "Intern - Site Reliability Engineering".
  Known gaps for later phases: merged jobs keep the last-parsed `postedDate`/`applyUrl` (Phase 5
  should keep earliest postedDate and the per-source links); temporary rules mark most work modes
  Unknown (Phase 4). Next: Phase 3, LSEG first.
- **2026-12-16 — Phase 3 started (Claude Code).** Workday adapter now takes `sites: string[]`
  (LSEG: Careers + Graduate_Careers, de-duplicated by jobReqId), maps `endDate` → `closingDate`
  and appends `additionalLocations` to `location`. LSEG uses facet `locationCountry` = Sri Lanka.
  LSEG's Workday rate-limits hard (429 with no Retry-After even after a 5-min rest), so
  `politeFetch` now waits 30 s / 60 s on 429 and adds +5 s (doubling, max +30 s) per host for the
  rest of the run. LSEG live run NOT yet verified. XpressJobs adapter done and verified (sectors
  27/30/139, 230 jobs, re-run 0 new). Note: a run that fails skips the parse step, so its new raw
  listings are parsed on the next successful run. Also: Docker Desktop does not auto-start after
  a reboot — start it before `pnpm db:up`. Next: intern.lk.
- **2026-12-16 — intern.lk done (Claude Code).** 13 page-1 searches (internships_only + 12
  keywords), newest first; API has no category/district filter. 196 jobs, re-run 0 new. intern.lk
  also lists NCINGA and Choreo Labs (WSO2) internships, and re-posts company jobs under longer
  names (e.g. "Sysco LABS Technologies (Pvt) Ltd") → Phase 5 needs a company alias map.
  Recon tip that worked: in the browser, wrap `window.fetch` to record request bodies, then use the
  site's own filter UI — far better than guessing body keys. Next: Pearson.
- **2026-12-16 — Pearson done (Claude Code).** `location=Sri Lanka` (7 jobs) instead of Colombo (2).
  Work mode from `other.WorkPlaceTypeCode`. Docker Desktop stopped by itself twice today — if
  `pnpm scrape` says "Can't reach database server", start Docker Desktop and `pnpm db:up`.
  Next: Rooster.jobs.
- **2026-12-16 — extra sources from the user's list.** ikman.lk (IT and Network Industry, embedded
  JSON) added; NCINGA re-enabled via `ncinga.net/careers-people/` (has an Intern – Cyber Security);
  LinkedIn skipped (robots.txt `Disallow: /`). Seed now 16 sources (15 enabled).
- **2026-12-16 — Rooster.jobs done (Claude Code).** Internship filter + 13 keyword searches (page 1).
  Shared title rule now accepts plurals ("Interns", "Trainees"). Next: ikman.lk, then the Cheerio
  group (add `cheerio` with the first one).
- **2026-12-16 — ikman.lk done (Claude Code).** 4 category pages, JSON from `window.initialData`;
  phone numbers never stored (test checks it). Few internships here — mostly technician/support.
  Next: the Cheerio group (WSO2 first, add `cheerio`).
- **2026-12-16 — WSO2 built, then disabled (Claude Code).** `cheerio` added. Adapter + test work on
  saved pages, but live runs got Cloudflare 403 `cf-mitigated: challenge` → seed `enabled: false`
  (no bypass). Lesson: before writing an HTML adapter, probe once with Node `fetch` (not curl) —
  some sites treat them differently. Next: MillenniumIT ESP.
- **2026-12-16 — MillenniumIT ESP done (Claude Code).** Manatal page, 2 pages, 42 jobs incl. 2 cyber
  security internships. Next: N-able.
- **2026-12-16 — N-able done (Claude Code).** One page, 11 jobs, descriptions kept for work-mode words.
  Next: NCINGA.
- **2026-12-16 — NCINGA done (Claude Code).** List + 4 job pages. Same SOC internship also on intern.lk
  with a closing date → Phase 5 dedupe must not depend on closingDate alone. Tip: after changing a
  parser, set `"parsedAt" = null` for that source's raw_listings and run once to re-parse.
  Next: IFS.
- **2026-12-16 — IFS done (Claude Code).** SmartRecruiters HTML `?location=Colombo`, work mode from card
  tooltip. User asked to finish the remaining sources without per-source approvals.
- **2026-12-16 — ITPro.lk done (Claude Code).** Page 1 of 4 categories; `politeFetch` got a
  `minGapMs` option (also applied to the robots.txt request) for sites that want >5 s gaps.
- **2026-12-16 — Dialog done (Claude Code).** MiHCM portal, closing dates, "Interns" company group.
- **2026-12-16 — TopJobs done (Claude Code).** FA=HNS + SDQ tables; dates parsed from "Tue Dec 29 2026".
- **2026-12-16 — Phase 3 complete (Claude Code).** 13 enabled sources working, 64 tests. DB: 1452 jobs,
  53 tagged IT + Intern/Trainee by the temporary rules. LSEG 429 again in the afternoon → try one run
  tomorrow. Inputs for Phase 4 (classifier): titles like "Threat Hunter", "IT Intern", "Intern - Managed
  Services" are missed by the title regexes; use department/category fields where sources give them
  (Rooster class/subclass, MillenniumIT department, intern.lk category, ITPro category page).
  Inputs for Phase 5 (dedupe): company aliases (Choreo Labs→WSO2, "Sysco LABS Technologies (Pvt) Ltd"→
  Sysco LABS, Dialog Axiata PLC→Dialog Axiata), and closingDate may be null on one side.
- **2026-12-16 — Phase 4 classifier (Claude Code).**
  - `pipeline/classify.ts`: all keyword lists at the top. Role: intern/industrial training/undergraduate
    → Intern; trainee/apprentice → Trainee unless "graduate"; else Excluded. Category: points — each
    distinct domain term in the title = 3 (generic "IT"/"ICT"/"information technology" = 2), description
    adds ≤2, non-domain title words (software, QA, HR, project, management …) = 2 each and win ties;
    < 2 → Other. Location: CLAUDE.md list + Colombo neighbourhood names; text naming no town ("Sri
    Lanka", "Island-wide", "") is kept; an in-scope town in the **title** also counts (XpressJobs gives only
    the district). Work mode: location "Remote" → Remote. Skills: fixed list, merged with source skills.
  - `classify(job)` runs after every `parse()`: Remote / out-of-area / Other → **no Job row** (raw listing
    kept); Excluded roles are stored. Orphaned jobs are deleted unless tracked.
  - `lib/dates.ts` `parseDate()` (day/month/year, "Tue Dec 29 2026", "12th December", relative) — TopJobs
    and Dialog use it.
  - `pnpm scrape --reparse` re-classifies everything stored, **no network**. `pnpm audit:dropped` lists
    intern/trainee postings the rules drop, with the reason — run it after changing rules.
  - Result: 1452 → 366 jobs (53 Intern, 14 Trainee, 299 Excluded). 170 tests.
  - Owner decision: district-only "Gampaha" / "Western Province" locations are **kept** (the district holds
    Wattala, Ja-Ela, Negombo, Kelaniya). Kalutara district stays out. After re-parse: 372 jobs (56 Intern,
    14 Trainee, 302 Excluded), 174 tests.
- **2026-12-16 — Phase 5 dedupe + open/closed (Claude Code).**
  - `pipeline/dedupe.ts` (pure, 12 tests): `normalizeCompany` (drops pvt/ltd/plc/technologies/… and
    "(…)", alias map: Choreo Labs→WSO2, Dialog Axiata→Dialog, HCLTech→HCL), `normalizeTitle` (drops
    "| Town" tails, "(1)" counters, noise words; intern/internship/interns → intern; **sorted words** so
    "DevOps Intern" = "Intern - DevOps"), `fingerprint`, `similarity` (Dice bigrams), `findMatch`
    (same company — word-prefix allowed, never "Confidential" — and title similarity ≥ 0.85; two known
    closing dates more than 7 days apart = a new hiring round, no merge), `mergeJob`, `isOpen`.
  - `run.ts saveJob`: exact fingerprint → else fuzzy match among active jobs → else new job. Merge: a
    COMPANY source wins title/company/applyUrl; empty fields fill; earliest postedDate; skills union;
    best roleType. A job fed by a single listing just takes that listing's new values on re-parse.
    Job/JobSource firstSeenAt/lastSeenAt come from the raw listing, so rebuilds keep history.
  - After every run (and `--reparse`): `isActive` = closing date not passed AND some source showed it
    in that source's latest **successful** run (failed runs never close; a source with no successful run
    yet counts as seen). Closed jobs reopen if seen again. Job lastSeenAt = newest source sighting.
  - `pnpm dedupe:rebuild` = delete every untracked job, then re-parse all sources (no network).
  - Result: 372 → **333 jobs** (391 source links, none lost), 313 open / 20 closed (17 Rooster listings
    no longer fetched since keyword searches became page-1-only; 3 ikman past closing). 186 tests.
  - Known: "Intern - Dialog Enterprise" is "Other" on Dialog's own page but CloudDevOps via intern.lk's
    category, so only the intern.lk copy is kept — a classifier question, not dedupe.
- **2026-12-16 — Phase 6 built locally (Claude Code).**
  - `apps/scraper/Dockerfile` (node:22-slim, multi-arch, runs as `node`; single stage because tsx runs TS
    directly) + `docker-entrypoint.sh` (`prisma migrate deploy`, then the pipeline; extra args pass through).
  - `docker-compose.yml` `scraper` service under `profiles: ["scraper"]`; DATABASE_URL points at
    `postgres:5432` inside the compose network; `./cache` mounted. `prisma.config.ts` now treats `.env` as optional.
  - `pnpm runs:last`: latest run per source (Colombo time, status, counts, first error line).
  - Run start deletes `cache/<date>` folders older than 30 days (`pruneCache`, tested on a temp folder).
  - Pipeline exits 1 if any source failed (others still run).
  - Verified locally: image builds; container `--reparse` against Postgres OK (333 jobs, exit 0); seed and
    runs:last work inside the container; pg_dump works.
  - Server steps, cron (02:00 UTC scrape with `flock`, 01:30 UTC pg_dump kept 7 days) and update steps:
    **docs/deploy.md**. GitHub Actions backup deliberately not added (needs a private network to the DB).
  - Owner still to do: run docs/deploy.md on the Oracle server; Phase 6 is done when cron writes Success rows there.
- **2026-12-16 — Phase 7 dashboard (Claude Code).**
  - `apps/web` (`@internradar/web`, Next 16.5): `/` Interns, `/trainees`, `/tracked` (grouped by status),
    `/jobs/[id]` (details, "seen on" sources, apply link, status + notes form). Server components query Prisma
    directly; no API layer.
  - Filters are URL params from a plain GET form: `q`, `category`, `workMode`, `company`, `status` (`New` =
    untracked), `closing=7d`, `showExcluded=1`, `showClosed=1`. One filter function in `lib/filters.ts`
    is used by the pages and by `/export/csv` + `/export/json` (export links carry the current params).
    Enum display names in `lib/labels.ts`. Sorted by closing date, soonest first, no date last.
  - Status: server action `app/actions.ts` upserts `user_tracking` (enum value checked), sets `appliedAt` the
    first time a job becomes Applied; "Not tracked" deletes the row. CSV has a UTF-8 BOM (Excel) and
    neutralises cells starting with = + - @ (formula injection).
  - Dev and start bind to 127.0.0.1; pages send `noindex`. Never deploy publicly.
  - Verified in the browser: filters (Cloud/DevOps + closing 7d = 2 jobs; + Hybrid = 0 today), marked
    "DevOps Intern" Applied → shown in /tracked after reload → CSV/JSON export = the same 2 rows → reset
    to untracked. `pnpm lint` and `pnpm build` pass.
