# Source recon (Phase 1)

Checked on **2026-12-16** with User-Agent `InternRadarLK/0.1 (personal project)`, one request per
page, ≥3 s apart, plus normal browsing with DevTools → Network. Re-check robots.txt before
writing each scraper (Phase 3 step 1) — it can change.

## Summary

Difficulty: 1 = clean public JSON … 5 = hard / not possible.

| # | Source | Kind | Method | Endpoint host | Difficulty | Status |
|---|---|---|---|---|---|---|
| 1 | Sysco LABS | Company | JSON (Workday CXS) | wd5.myworkdaysite.com | 1 | ✅ **recommended for Phase 2** |
| 2 | LSEG | Company | JSON (Workday CXS) | lseg.wd3.myworkdayjobs.com | 2 | ✅ (same adapter; rate-limits — see below) |
| 3 | intern.lk | Portal | JSON (search API, page 1 only, 13 searches) | intern.lk | 1 | ✅ |
| 4 | XpressJobs | Portal | JSON (`/api/jobs/searchJobs`) | xpress.jobs | 1 | ✅ |
| 5 | Pearson | Company | JSON (`/api/v1/solr/search`) | pearson.jobs | 1 | ✅ |
| 6 | Rooster.jobs | Portal | JSON (POST, body to capture) | api.rooster.jobs | 2 | ✅ |
| 7 | WSO2 / Choreo Labs | Company | Cheerio (HTML list) | choreolabs.com | 5 | ⛔ **DISABLED** — Cloudflare challenge (2026-12-16) |
| 8 | MillenniumIT ESP | Company | Cheerio (Manatal career page) | www.careers-page.com | 2 | ✅ |
| 9 | N-able (Sri Lanka) | Company | Cheerio (single careers page) | www.n-able.biz | 2 | ✅ |
| 10 | IFS | Company | Cheerio (SmartRecruiters HTML) | careers.smartrecruiters.com | 2 | ✅ (API is robots-disallowed) |
| 11 | ITPro.lk | Portal | Cheerio (category pages) | itpro.lk | 2 | ✅ (10 s delay, no `?` URLs) |
| 12 | Dialog Axiata | Company | Cheerio (MiHCM portal HTML) | hcmcloud.dialog.lk | 3 | ✅ |
| 13 | TopJobs | Portal | Cheerio (JSP list) | www.topjobs.lk | 3 | ✅ (ads are often images) |
| 14 | Virtusa | Company | — | www.virtusa.com | 5 | ⛔ **SKIPPED** — bot protection |
| 15 | NCINGA | Company | Cheerio (WordPress careers page) | www.ncinga.net | 1 | ✅ (re-found 2026-12-16; was ⛔) |
| 16 | ikman.lk | Portal | Embedded JSON in HTML (`window.initialData`) | ikman.lk | 2 | ✅ built 2026-12-16 |
| 17 | LinkedIn Jobs | Portal | — | www.linkedin.com | 5 | ⛔ **SKIPPED** — robots.txt `Disallow: /` |

Skipped companies are still covered indirectly: their postings usually appear on TopJobs,
XpressJobs, intern.lk and Rooster.

**Key lesson:** an ATS host has its **own** robots.txt. SmartRecruiters' API host disallows all
bots, while its HTML career host does not — always check the exact host you will call.

---

## Job portals

### TopJobs
- Listing URL: `https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=SDQ`
  (FA=SDQ = "IT-Sware/DB/QA/Web/Graphics/GIS"; ~262 ad links on 2026-12-16). Also check the IT
  hardware/networks/systems functional area code in Phase 3.
- robots.txt: **none** (`/robots.txt` redirects to the home page) → no restrictions. Stay polite.
- Method: **Cheerio** — server-rendered JSP.
- Job link: `employer/JobAdvertismentServlet?rid=0&ac=…&jc=<jobCode>&ec=…` → `rawId` = `jc`.
- Fields in list: title, company, closing date (verify), location sometimes.
- Gotchas: many ads are **images** (title only from the list row; no text body). URLs contain
  `jsessionid` — strip it. Old Java site: expect odd HTML; parse defensively.
- **Built (Phase 3):** FA=**HNS** (IT hardware/networks/systems, from the user's list) + FA=SDQ, one page
  each, 2 requests. Rows `tr[onclick^=createAlert]` (args rid, ac, jc, ec) → rawId = jc; `h2` title,
  `h1` company, cells: opening date, closing date ("Tue Dec 29 2026"), town. 209 unique ads on
  2026-12-16, re-run 0 new. HNS is rich in IT internships/trainee roles (Deloitte, Akbar Brothers, Hemas,
  Union Assurance cyber security trainees). Phase 4: add words like "threat hunter" to the security rules.

### XpressJobs
- Listing: React SPA; data from a public JSON API.
- robots.txt: `User-agent: * / Disallow:` (empty) → everything allowed.
- Method: **JSON**
  - `GET https://xpress.jobs/api/jobs/searchJobs?page=1&pageSize=20&keyword=&locations=&sectors=30&jobTypes=&careerLevels=&sortBy=SortedCreateDate+DESC&byCVLess=false&byWalkIn=false`
  - Sectors (`GET /api/jobs/allSectors`): **27 = Internship / Undergraduate** (91 jobs),
    **30 = IT-SWare / Internet** (114), **139 = IT-HWare / Networks / Systems** (71) — all three scraped
    (built in Phase 3; 230 unique jobs on 2026-12-16, 15 requests, no detail calls needed).
  - Keyword search is loose ("intern" → 1033 records), so filter by sector, classify ourselves.
- Pagination: `page` + `pageSize`; every item carries `recordCount` (total).
- Fields: `jobId` (rawId), `jobTitle`, `organizationName`, `overview`, `expiryDateOnWebsite`
  (closing date, ISO), `jobType`, `locations` (e.g. " Colombo, Western Province"), `remote` (bool).
- Job page: `https://xpress.jobs/jobs/view/<jobId>` — confirmed: the id alone works (the site adds a
  `/<title-company-slug>` but it is optional).
- No posting date in the list API (`createdDate` is null) → `postedDate = null`.
- Work mode: title/overview words first ("| Hybrid"); else `remote=false` → On-site; `remote=true` with a
  real place → Hybrid; `remote=true` with only "Work From Home / Hybrid, Remote Work" → Remote.
- Payload = whitelist of stable fields (counters like `viewCount`, `expireDayCountDown`, `recordCount` dropped).

### ITPro.lk
- Listing: `https://itpro.lk/jobs/` and category pages such as `/jobs/devops-cloud/`,
  `/jobs/hardware-networking/` (also `/jobs/ai-and-data/`, `/jobs/fulltime/` …).
- robots.txt: `*` disallows only `/_lib/ /_tpl/ /admin/ /config/ /uploads/private/`.
  A `Crawl-delay: 10` and `Disallow: /*?` follow in the Twitterbot group — **we honour both anyway**:
  ≥10 s between requests, never request URLs with `?`.
- Method: **Cheerio** (server-rendered).
- Job link: `https://itpro.lk/job/<id>/<slug>/` → `rawId` = `<id>`.
- Pagination: `/jobs/page/2/` returns 404; real paging is `?p=N` (e.g. internship: 231 jobs, 50 per page)
  → we don't request `?` URLs, so **page 1 (newest 50) only**. Daily runs catch new posts.
- **Built (Phase 3):** categories `internship`, `devops-cloud`, `hardware-networking`,
  `information-technology` → 4 requests, ≥10 s apart (`politeFetch` option `minGapMs`). Cards
  `article.job-card[id]`: `.jc-title`, `.jc-company`, "Location • Type", `time[datetime]` (posted).
  145 unique jobs on 2026-12-16, re-run 0 new. Location "Remote" → workMode Remote.

### Rooster.jobs
- Listing: `https://rooster.jobs/` (SPA; "1097 total jobs" on 2026-12-16). Job pages
  `https://rooster.jobs/jobs/<id>`.
- robots.txt: none on `rooster.jobs` or `api.rooster.jobs` (404) → no restrictions.
  `talent.rooster.jobs` (sign-in area) allows all, but we never use sign-in areas.
- Method: **JSON** — `POST https://api.rooster.jobs/jobSearch/jobs/search`, body captured from the
  site 2026-12-16: `{"query":["devops"],"limit":20,"page":1,"filters":{"country":"Sri Lanka","jobTypes":["internship"]}}`
  → `{status, message, body:{count, facets, data[]}}` (HTTP 201). Paging works without login.
  `filters.jobTypes` must be an **array** (a string errors; `jobType`/`job_type` are ignored).
- **Built (Phase 3):** internship filter (all pages, 48 jobs = 3 pages) + 13 keyword searches page 1
  only (keyword search is fuzzy: 5 pages each gave 480 jobs, only 29 IT) → 16 requests, 191 jobs.
- Fields: `id` (rawId), `title`, `description` (markdown), `company_name`, `subsidiary_company_name`
  (used when set), `job_type`, `location`, `tags[]` (→ skills), `created_at`, `remote` (bool),
  `class`/`subclass`. Dropped before hashing: `updated_at`, logos, salary. No closing date.
- Fields seen in UI: title, company, category ("Information & Communication Technology >
  Engineering - Software"), job type, location ("Colombo, Sri Lanka"), posted date (dd/mm/yy), modality.

### intern.lk
- robots.txt for `*`: explicitly **allows** `/api/public/`, `/api/jobs/`, `/api/search/jobs`,
  `/api/companies/`, `/api/taxonomy`; disallows other `/api/`, `/admin`, `/settings`, `/out`.
- Method: **JSON**
  - `POST https://intern.lk/api/search/jobs` body `{"q":"devops"}` → `{items[20], page, total, has_more}`.
  - **Page 2+ returns `sign_in_required`** → we only take page 1 (no login, per rules).
  - Body keys the site itself sends (captured 2026-12-16): `{"internships_only":true,"sort":"newest","page":1}`
    and `q` for keywords. The API **ignores** `category`, `categories`, `field`, `category_slug`, `district`
    (tested) — no server-side IT/Colombo filter exists.
  - **Built (Phase 3):** 13 searches per run, newest first: `{internships_only:true}` + `q` =
    devops, cloud, security, cyber, soc, network, system administrator, sre, linux, infrastructure,
    it support, it intern → 196 unique jobs on 2026-12-16 (22 IT internships), re-run 0 new.
  - RSS `GET https://intern.lk/api/public/jobs.rss` (200 newest, all fields) is **not used**: its items
    have a different, poorer shape than search items, which would flip the content hash of the same job.
- Role type: title rules first; if the title says nothing, `employment_type` internship /
  industrial_training → Intern, trainee / management_trainee → Trainee, graduate_trainee → Excluded.
- Payload = whitelist of stable fields (`days_left`, `applicants` dropped).
- Fields (search API): `id` (rawId, UUID), `slug`, `title`, `company.name`, `category`,
  `employment_type`, **`work_mode`** (onsite/hybrid/remote), `location`, **`closes_on`** (ISO),
  `published_at`, **`skills[]`**, `apply_mode`. Job page `https://intern.lk/jobs/<slug>`.
- Gotchas: many listings are "sourced" from other sites (`company.sourced: true`), so expect
  duplicates with TopJobs/XpressJobs → Phase 5 dedupe. Company can be "Confidential".

---

## Company career pages

### Sysco LABS ⭐ (Phase 2 candidate)
- syscolabs.lk is a SPA; its careers page links to Workday:
  `https://wd5.myworkdaysite.com/recruiting/sysco/syscocareers/jobs?locations=b014cc62fe6601b8d666502cd5287f36`
- robots.txt: `wd5.myworkdaysite.com/robots.txt` returns a 422 JSON error (no robots file) → no
  restrictions. (`syscolabs.lk/robots.txt` also missing — SPA returns index.html.)
- Method: **JSON (Workday CXS)**
  - `POST https://wd5.myworkdaysite.com/wday/cxs/sysco/syscocareers/jobs`
  - Body: `{"appliedFacets":{"locations":["b014cc62fe6601b8d666502cd5287f36"]},"limit":20,"offset":0,"searchText":""}`
  - Response: `{total, jobPostings:[{title, externalPath, locationsText, postedOn, bulletFields:[reqId]}], facets}`
  - 44 Sri Lanka postings on 2026-12-16, incl. "Intern - Quality Engineering".
- Pagination: `offset` += `limit` until `offset >= total` (Workday max `limit` is 20).
- rawId = requisition id in `bulletFields[0]` (e.g. `R278178`).
- Detail: `GET https://wd5.myworkdaysite.com/wday/cxs/sysco/syscocareers<externalPath>` → full
  description, `startDate`, time type, remote type (confirm field names in Phase 2).
- Gotchas: `postedOn` is relative text ("Posted Today", "Posted 30+ Days Ago") → convert using run date.
  Closing date usually absent.

### LSEG
- careers page `https://www.lseg.com/en/careers` links to `https://lseg.wd3.myworkdayjobs.com/Careers`.
- robots.txt (`lseg.wd3.myworkdayjobs.com`): allows `/Careers/`, disallows only `/refreshFacet/`;
  the `/wday/cxs/` API path is not disallowed.
- Method: **JSON (Workday CXS)** — same adapter as Sysco LABS (built in Phase 3):
  `POST https://lseg.wd3.myworkdayjobs.com/wday/cxs/lseg/{site}/jobs` body
  `{"appliedFacets":{"locationCountry":["db69e062446c11de98360015c5e6daf6"]},"limit":20,"offset":0,"searchText":""}`
  - Facets are nested: `locationMainGroup` → `locationCountry` (Sri Lanka = `db69e062446c11de98360015c5e6daf6`,
    23 jobs on 2026-12-16) and `primaryLocation` (three different "Colombo, Sri Lanka" office ids).
    Read the inner `facetParameter` names; the outer group name is not accepted.
  - Sites scraped: `Careers` (23 Sri Lanka) and `Graduate_Careers` (5 Sri Lanka) — interns may be on either.
- Detail fields Sysco does not have: **`endDate` = closing date** (e.g. 2026-12-24) and
  **`additionalLocations`** (e.g. a Bangalore job also open in "Colombo, Sri Lanka") — both parsed.
- ⚠ **Rate limit:** this tenant returned HTTP 429 after ~3 detail requests at 3–5 s gaps, with no
  `Retry-After` header (other Workday tenants did not). `politeFetch` now backs off 30 s / 60 s on 429 and
  adds +5 s (doubling to +30 s) to every later request to that host for the rest of the run.
  Don't run LSEG repeatedly in a short time.
  On 2026-12-16 (after ~25 requests that day during recon/tests) even a 5-minute rest then a
  30 s retry still got 429 on the first detail request → stopped for the day. **Status: adapter
  built + unit-tested, live run not yet verified.** Next try: one run the following day.

### Pearson
- `https://pearson.jobs` (Nuxt site). robots.txt: disallows only `/*feed/` and `/*feeds/`.
- Method: **JSON** — `GET https://pearson.jobs/api/v1/solr/search?location=Sri%20Lanka&page=1&num_items=15`
  → `{ jobs[], pagination{ total, has_more_pages } }`. **Built (Phase 3):** `location=Sri Lanka` finds 7
  jobs vs 2 for `Colombo` (the rest are "Virtual, LKA", still marked Hybrid). 1 request per run, no details.
- Fields: `guid` (rawId), `title_exact`, `title_slug`, `location_exact`, `date_new` (posted),
  `description`, `other` = JSON string with `WorkPlaceTypeCode` (Hybrid/Remote/Onsite). No closing date.
  Volatile (dropped before hashing): `score`, `salted_date`, `_version_`.
- Job page: `https://pearson.jobs/<slug(location_exact)>/<title_slug>/<guid>/job/`
  (e.g. `colombo-lka/…`, `virtual-lka/…`) — taken from the site's own links; the page itself is JS-rendered.
- Apply happens on Oracle HCM (`hccz.fa.em3.oraclecloud.com`) — we only store the link.

### WSO2 / Choreo Labs
- `https://wso2.com/careers/` **redirects to `https://choreolabs.com/careers`** (rebrand).
- robots.txt (choreolabs.com): Drupal defaults; `/careers` not disallowed.
- Method: **Cheerio** — list links `/careers/<id>/<yyyy-mm>-<title-slug>-<country>`
  e.g. `/careers/300/2026-10-associate-enterprise-architect-sri-lanka` → rawId = `<id>`,
  country is in the slug (filter `sri-lanka`).
- Canonical company name: keep "WSO2" (alias "Choreo Labs" → "WSO2" in Phase 5).
- Internships are on a second page `/careers/internships/` (`.pd-card-col` cards: `data-pd-team`,
  `data-pd-location`, `<h5>` title; 3 on 2026-12-16 incl. "Intern - Security Operations Center").
  The main page holds all 20 jobs in the HTML ("Load More" only un-hides cards).
- ⛔ **Disabled 2026-12-16:** Cloudflare answers our Node client with **403 `cf-mitigated: challenge`**
  ("Just a moment…"), although plain curl got 200. Imitating curl/a browser to pass it = bypassing bot
  protection → not allowed. Adapter `sources/wso2.ts` + test are kept; seed has `enabled: false`.
  Coverage: intern.lk lists Choreo Labs internships (the SOC internship was found there).
  Re-enable only if a plain request gets 200 again.

### MillenniumIT ESP
- Site moved: `millenniumitesp.com` → `https://www.mitesp.com`. Careers page links
  "Explore Vacancies" to **Manatal**: `https://www.careers-page.com/mitesp`.
- robots.txt: `careers-page.com/robots.txt` returns an HTML page (no robots file) → no restrictions.
- Method: **Cheerio** — server-rendered list, links `/mitesp/job/<CODE>` (e.g. `93V8V46Y`) → rawId.
  No XHR/JSON seen.
- **Built (Phase 3):** Node fetch gets 200 (no bot challenge). Cards `li.media`: `h5` title, map-marker
  span = location (sometimes empty → "Sri Lanka"), building span = department. 25 per page, follow
  `?page=N` links. 42 jobs / 2 requests on 2026-12-16, re-run 0 new. Internships: Intern - Cyber Security,
  Intern - Cyber Security (SOC), Intern - Managed Services (title-only rules call the last one "Other";
  Phase 4 could use the department — Managed Services = NOC/systems).

### N-able (Sri Lanka) — `n-able.biz`
- ⚠ Not the global N-able (`n-able.com`, iCIMS/Jibe): that one has **0 Sri Lanka jobs**.
  The Sri Lankan systems integrator **N-able (Pvt) Ltd** is `https://www.n-able.biz` (security/SOC heavy).
- robots.txt: Yoast default, `Disallow:` empty → all allowed.
- Method: **Cheerio** — one page `https://www.n-able.biz/careers/` lists all openings
  (11 on 2026-12-16) as sections with anchors `#job-<slug>` → rawId = slug.
- Apply: a form on the same page (`#apply`). applyUrl = careers page + anchor.
- **Built (Phase 3):** Node fetch 200. Each opening is `div.job[data-slug]`: `h3` title, `.meta` (sometimes
  "Colombo Sri-Lanka", else empty → "Colombo, Sri Lanka"), full description in `<template class="job-body">`
  (used for hybrid/on-site words). 1 request, 11 jobs on 2026-12-16 (SOC/security heavy, all senior →
  Excluded today), re-run 0 new.

### IFS
- `www.ifs.com` shows a **Vercel Security Checkpoint** to non-browser clients (HTTP 429) and
  `jobs.ifs.com` returns 503 → do **not** scrape ifs.com.
- IFS careers use **SmartRecruiters**, company id `IFS1`.
  - ⛔ `api.smartrecruiters.com/robots.txt`: `User-agent: * Disallow: /` → **API not allowed**.
  - ✅ `https://careers.smartrecruiters.com/IFS1` — plain HTML, lists job links
    `https://jobs.smartrecruiters.com/IFS1/<id>-<slug>` and Colombo location filters;
    the host has no robots file → allowed.
- Method: **Cheerio** on the HTML career page (filter Colombo / Sri Lanka; check its pagination).
- rawId = numeric posting id.
- **Built (Phase 3):** `?location=Colombo` → all Colombo jobs server-rendered (24 on 2026-12-16; `page=1`
  is empty; main page group says 24). The `?search=&page=0&location=Colombo%2C%20LK` link from the page
  renders by JS → empty to us. Work mode from the card tooltip (`spl-tooltip content="Employees work in a
  hybrid mode"` / "…can work remotely"). 1 request. A new posting appeared between the two test runs —
  change detection picked it up.

### Dialog Axiata
- `https://dialog.lk/careers` links to **MiHCM** portal:
  `https://hcmcloud.dialog.lk/CareerPortal/Careers?q=bEopnWmcv9llMiBG3zygOw%3D%3D`
- robots.txt: dialog.lk allows (Drupal defaults); `hcmcloud.dialog.lk/robots.txt` 404 → no restrictions.
- Method: **Cheerio** — vacancies are in the HTML ("No of Vacancy : N" blocks). 167 KB page.
- Gotchas: the `q=` token may change — read the current portal link from `dialog.lk/careers`
  at the start of each run instead of hard-coding it.
- **Built (Phase 3):** 2 requests (dialog.lk/careers → portal link → portal). `.hcm-jpp-job[data-rrf-code]`:
  `.hcm-jpp-name`, `.hcm-jpp-company` ("Dialog Axiata PLC" or "Interns" → Intern), `.hcm-jpp-location`
  (head-office building/floor → "Colombo (…)"), closing date dd/mm/yyyy, full description in hidden
  `#hcm-jpp-description`. applyUrl = portal URL + `#vacant-<code>`; the token-bearing URL is left out of
  the hashed payload. 31 vacancies on 2026-12-16 (7 internships, 3 DevOps), re-run 0 new.

### Virtusa ⛔ SKIPPED
- `www.virtusa.com` (Akamai) returns **403 Access Denied** to non-browser clients, even for
  `/robots.txt`. Job search is Phenom (`/careers/job-search/global/en/...`).
- Getting past it would mean disguising the scraper as a browser = bypassing bot protection,
  which our rules forbid. Rely on portals. Revisit only if Virtusa publishes a public feed.

### NCINGA — `ncinga.net`
- Old recon looked at `ncinga.com` (→ buyogo.com, no careers page). The real site is
  **`https://www.ncinga.net/careers-people/`** (WordPress), found from the user's source list 2026-12-16.
- robots.txt: only `/wp-admin/` disallowed.
- Method: **Cheerio** — list page links `/careers-people/<slug>/` (4 on 2026-12-16, incl.
  "Intern – Cyber Security") → rawId = slug; title/description from the detail page. No dates shown.
- **Built (Phase 3):** Cloudflare in front, but Node fetch gets 200 (no challenge). List `.img-content-card`
  → job pages (1 + 4 requests). Job page: `h1.double-heading-1` title, `.double-para` with
  "Job Type: Full Time - Internship" / "Job Location: Colombo", description in `.double-heading-paragraph`,
  `.comp-heading-with-list`. Apply: email CV to the address on the page, or its form (we only link).
  Job type containing "Internship" → Intern. Re-run 0 new.
- ⚠ Phase 5: the same "Intern - Cyber Security" also comes from intern.lk **with** a closing date
  (2027-01-02); NCINGA's own page has none → fingerprints differ, so dedupe must rely on
  company + title similarity, not closingDate.

### ikman.lk (IT jobs) — added 2026-12-16
- robots.txt `User-agent: *`: disallows URLs with `?query=`, `sort=`, `filters=`, `type=`, `c=` …;
  plain category pages and `?page=N` are allowed. (`Disallow: /` only applies to CCBot, Baiduspider etc.)
- Category: **IT and Network Industry** → `https://ikman.lk/en/ads/sri-lanka/it-and-network-industry-jobs`
  (91 ads, 25 per page → 4 pages on 2026-12-16).
- Method: page HTML contains `window.initialData = {...}` → `serp.ads.data.ads[]` (id, slug, title,
  location, category, `details.deadline`) and `paginationData.total`. No Playwright needed.
- ⚠ Ads contain **phone numbers** (`details.apply_via.phone_numbers`) — whitelist fields and drop them.
- Mostly technician / IT support / web roles; few internships. `timeStamp` ("6 minutes") is volatile.
- **Built (Phase 3):** pages 1–4 (`?page=N`), dedupe by ad `id` (bumped ads repeat). Payload whitelist:
  id, slug, title, company (`details`/`shopName`), location, category, `isJobAd.deadline` → closingDate.
  No posted date or work mode in the list (left null / Unknown — ad pages would cost ~90 requests).
  91 ads on 2026-12-16 (0 internships, 4 SysAdmin-type), re-run 0 new, 0 phone numbers stored.
  Note: the raw HTML cache (`cache/`, gitignored, local only) still holds full pages.

### LinkedIn Jobs ⛔ SKIPPED
- robots.txt `User-agent: *` → `Disallow: /` and states automated access needs LinkedIn's
  written permission. Not scraped. Its MNC postings (LSEG, Pearson, Sysco LABS, IFS) are covered by
  their own career sites.

### Hints from the user's source list (2026-12-16)
- TopJobs: functional areas `FA=HNS` (Hardware/Networks/Systems) and `FA=SDQ`.
- intern.lk: static category pages `/internships/it-software` and `/internships/it-hardware-networks-systems`
  (24 job links in plain HTML) — possible extra input beyond the 20-item API limit.
- ITPro.lk: `/jobs/devops-cloud/internship/`. XpressJobs: `/jobs/internship-jobs`.
- Already covered: Choreo Labs (WSO2), MillenniumIT ESP, Sysco LABS, IFS, N-able (`n-able.biz`),
  LSEG, Pearson, Dialog. Virtusa stays skipped (bot protection).
