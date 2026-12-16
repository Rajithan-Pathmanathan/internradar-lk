// Seeds the `sources` table from Phase 1 recon (docs/sources.md). Safe to re-run. Run: pnpm db:seed
import { prisma, type SourceKind } from "./src/index.ts";

type Seed = { name: string; kind: SourceKind; baseUrl: string; enabled: boolean; robotsNote: string };

const sources: Seed[] = [
  // Portals
  { name: "TopJobs", kind: "PORTAL", baseUrl: "https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=SDQ", enabled: true, robotsNote: "No robots.txt. Cheerio; ads often images." },
  { name: "XpressJobs", kind: "PORTAL", baseUrl: "https://xpress.jobs/api/jobs/searchJobs", enabled: true, robotsNote: "Allow all. JSON API, sectors 27/30." },
  { name: "ITPro.lk", kind: "PORTAL", baseUrl: "https://itpro.lk/jobs/", enabled: true, robotsNote: "Admin paths only; honour 10s delay + no '?' URLs." },
  { name: "Rooster.jobs", kind: "PORTAL", baseUrl: "https://api.rooster.jobs/jobSearch/jobs/search", enabled: true, robotsNote: "No robots.txt. JSON POST; body to capture." },
  { name: "intern.lk", kind: "PORTAL", baseUrl: "https://intern.lk/api/search/jobs", enabled: true, robotsNote: "Explicitly allows /api/search/jobs + /api/public/. Page 1 only (page 2 needs login)." },
  { name: "ikman.lk", kind: "PORTAL", baseUrl: "https://ikman.lk/en/ads/sri-lanka/it-and-network-industry-jobs", enabled: true, robotsNote: "* allowed except ?query=/sort=/filters= etc. Embedded JSON (window.initialData); ?page=N ok." },
  // Companies
  { name: "WSO2", kind: "COMPANY", baseUrl: "https://choreolabs.com/careers", enabled: false, robotsNote: "DISABLED 2026-12-16: Cloudflare challenge (403 cf-mitigated) to our client; no bypass. Internships reach us via intern.lk. Adapter sources/wso2.ts kept." },
  { name: "IFS", kind: "COMPANY", baseUrl: "https://careers.smartrecruiters.com/IFS1", enabled: true, robotsNote: "SmartRecruiters API disallowed; HTML career host allowed. ifs.com has bot checkpoint." },
  { name: "MillenniumIT ESP", kind: "COMPANY", baseUrl: "https://www.careers-page.com/mitesp", enabled: true, robotsNote: "Manatal page, no robots.txt. Cheerio." },
  { name: "NCINGA", kind: "COMPANY", baseUrl: "https://www.ncinga.net/careers-people/", enabled: true, robotsNote: "ncinga.net (WordPress); only /wp-admin/ disallowed. Cheerio." },
  { name: "Virtusa", kind: "COMPANY", baseUrl: "https://www.virtusa.com/careers/job-search", enabled: false, robotsNote: "SKIPPED: Akamai 403 to non-browser clients (no bypass)." },
  { name: "Sysco LABS", kind: "COMPANY", baseUrl: "https://wd5.myworkdaysite.com/wday/cxs/sysco/syscocareers/jobs", enabled: true, robotsNote: "Workday, no robots.txt on host. JSON." },
  { name: "N-able", kind: "COMPANY", baseUrl: "https://www.n-able.biz/careers/", enabled: true, robotsNote: "Sri Lankan N-able (not n-able.com). Allow all. Cheerio." },
  { name: "LSEG", kind: "COMPANY", baseUrl: "https://lseg.wd3.myworkdayjobs.com/wday/cxs/lseg/Careers/jobs", enabled: true, robotsNote: "Workday; only /refreshFacet/ disallowed. JSON." },
  { name: "Pearson", kind: "COMPANY", baseUrl: "https://pearson.jobs/api/v1/solr/search?location=Sri%20Lanka", enabled: true, robotsNote: "Only /*feed/ disallowed. JSON." },
  { name: "Dialog Axiata", kind: "COMPANY", baseUrl: "https://dialog.lk/careers", enabled: true, robotsNote: "MiHCM portal, no robots.txt there. Cheerio; read portal link each run." },
];

for (const { name, ...data } of sources) {
  await prisma.source.upsert({ where: { name }, create: { name, ...data }, update: data });
}
console.log(`seeded ${sources.length} sources (${sources.filter((s) => s.enabled).length} enabled)`);
await prisma.$disconnect();
