# InternRadar LK — Project Brief for Claude Code

> Build plan, progress tracker and environment gotchas: see **INSTRUCTIONS.md**. Read it before starting work.

## What this project is
A personal web app that scrapes Sri Lankan IT internship postings once a day, cleans them,
removes duplicates, and shows them in a dashboard where I can track my applications.

- Owner: Jith (UOK MIT undergraduate, targeting DevOps / Cloud / Security internships)
- Use: personal only. Not a public site. Never republish scraped listings publicly.

## Scope rules (the filter)
- Location: Sri Lanka, Colombo and nearby suburbs (Colombo 01–15, Dehiwala, Mount Lavinia,
  Rajagiriya, Battaramulla, Nugegoda, Malabe, Kotte, Ja-Ela, Negombo, Moratuwa, Kelaniya, Wattala).
- Work mode: On-site or Hybrid only. Drop "Remote only".
- Domains: System Administration, Cloud, DevOps, SRE, Information Security, SOC.
- Role type priority:
  - "Intern" / "Internship" posted directly by the company → highest priority
  - "Trainee" → keep, but show in a separate tab
  - "Graduate", "Associate", "Junior <full-time>", "Senior", "Lead" → exclude

## Sources
Job portals: TopJobs, XpressJobs, ITPro.lk, Rooster.jobs, intern.lk
Company career pages: WSO2 / Choreo Labs, IFS, MillenniumIT ESP, NCINGA, Virtusa,
Sysco LABS, N-able, LSEG, Pearson, Dialog Axiata

For each source, prefer this order:
1. A public JSON endpoint (often from an ATS such as Workday, Lever, Greenhouse,
   SmartRecruiters or Manatal), found through the browser Network tab
2. Static HTML → Cheerio
3. JavaScript-rendered page → Playwright (last option, because it is the slowest)

## Scraping ethics and politeness (must follow)
- Check robots.txt for every source before writing its scraper. If a path is disallowed, skip it
  and record that in docs/sources.md.
- 1 run per day. 3–5 second random delay between requests to the same host. Max 1 concurrent
  request per host.
- Set a clear User-Agent such as "InternRadarLK/0.1 (personal project; contact: <my email>)".
- Do not log in, bypass CAPTCHAs, or scrape anything behind authentication.
- Cache raw responses so re-parsing does not need re-fetching.

## Tech stack
- Language: TypeScript everywhere (Node.js 20+)
- Monorepo: pnpm workspaces
- Scrapers: Playwright + Cheerio + undici/fetch
- Database: PostgreSQL 16 (Docker locally) with Prisma ORM
- Frontend: Next.js (App Router) + Tailwind CSS
- Scheduler: cron on my Oracle Cloud server (24 GB RAM) running the scraper container.
  GitHub Actions cron is the backup option.
- Optional LLM fallback (later phase only): NVIDIA build.nvidia.com API
  (OpenAI-compatible), used only for postings that the rules cannot classify.
- Secrets: .env file only, never committed. Keep .env.example up to date.

## Directory structure (target)
```
internradar-lk/
├── apps/
│   ├── web/                 # Next.js dashboard
│   └── scraper/             # scheduled pipeline
│       └── src/
│           ├── sources/     # one file per source: topjobs.ts, wso2.ts ...
│           ├── pipeline/    # normalize.ts, classify.ts, dedupe.ts, run.ts
│           └── lib/         # http client, politeness, date parsing
├── packages/
│   └── db/                  # Prisma schema + client, shared by both apps
├── docs/
│   └── sources.md           # recon results per source
├── docker-compose.yml       # postgres (+ later scraper)
├── .env.example
└── CLAUDE.md
```

## Normalized job schema (every source must output this)
```ts
type NormalizedJob = {
  title: string;
  company: string;            // canonical name, e.g. "WSO2"
  category: "SysAdmin" | "Cloud/DevOps" | "SRE" | "Cybersecurity/SOC" | "Other";
  roleType: "Intern" | "Trainee" | "Excluded";
  location: string;
  workMode: "On-site" | "Hybrid" | "Remote" | "Unknown";
  postedDate: string | null;  // ISO yyyy-mm-dd
  closingDate: string | null; // ISO yyyy-mm-dd
  skills: string[];
  source: string;             // e.g. "TopJobs", "Company Career Portal"
  applyUrl: string;
  sourceUrl: string;
  rawId: string;              // id from the source, for change detection
};
```
Status values shown in the UI: New, Closing Soon (closingDate within 7 days),
Saved, Applied, Interviewing, Rejected, Offer.

## Deduplication rule
fingerprint = normalized company + normalized title + closingDate.
If fingerprints match, or the company matches and title similarity is at least 0.85, merge into one job.
Prefer the company's direct apply link as the main applyUrl. Keep every source in job_sources.

## How to work with me (important)
- I am learning. Go ONE phase at a time. Before writing code for a step, explain in simple
  English: what we are building, why, and which files/functions are needed.
- When you run or suggest a command, explain each flag/parameter.
- After each phase, stop, summarise what was done, show how to test it, and wait for my OK.
- Keep commits small, with clear messages. Do not push unless I ask.

## Phases
0. Scaffold monorepo, docker-compose Postgres, Prisma schema, .env.example
1. Source recon: robots.txt + network inspection for each source → docs/sources.md
2. First scraper end to end (easiest JSON source) → raw_listings → jobs
3. Remaining scrapers, one at a time
4. Classifier (title scoring, domain keywords, location/work-mode filter, date parsing)
5. Deduplication + change detection (firstSeenAt, lastSeenAt, closed detection)
6. Scheduler (cron on Oracle server) + run logs
7. Dashboard (search, filters, status tracking, CSV/JSON export)
8. Extras: Telegram alerts, Google Tasks sync, LLM fallback
