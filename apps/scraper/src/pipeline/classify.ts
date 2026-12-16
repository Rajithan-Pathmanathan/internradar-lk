// Phase 4 rule-based classifier. Pure functions, no I/O → table-driven tests in test/classify.test.ts.
// Tune the lists at the top; everything below just applies them.
import type { Category, RoleType, WorkMode } from "@internradar/db";
import type { NormalizedJob } from "../sources/types.ts";

// ── Role type (title only: "associate" in a company name must not count) ─────────────────────────
const INTERN = /\bintern(ship)?s?\b|\bindustrial (training|placement)\b|\bundergraduate\b|\bplacement student\b/i;
const TRAINEE = /\btrainees?\b|\bapprentice(ship)?s?\b/i;
const GRADUATE = /\bgraduate\b/i; // "Graduate Trainee" is a full-time graduate role → excluded

// ── Domains: [pattern, weight]. Each distinct title term adds its weight; description terms add 1 each (max 2).
type Words = [RegExp, number][];
const STRONG = 3;
const DOMAIN_WORDS: Record<Exclude<Category, "Other">, Words> = {
  CybersecuritySOC: [
    [/\b(cyber|information|it|network|cloud|application|app|endpoint|email|offensive|data) ?security\b|\bcybersecurity\b|\bsecurity (operations|engineer|analyst|engineering|specialist|consultant|architect)\b/i, STRONG],
    [/\bsoc\b|\bsiem\b|\bpenetration\b|\bpen ?test|\bvapt\b|\bgrc\b|\bthreat\b|\bincident response\b|\bvulnerabilit|\bethical hack|\bforensic|\bmalware|\bcert\b|\bidentity and access\b|\biam\b/i, STRONG],
    [/\bsecurity\b/i, 2], // plain "security" (weaker: "security guard" is handled by OTHER_WORDS)
  ],
  SRE: [[/\bsre\b|\bsite reliability\b|\breliability engineer|\bobservability\b|\bon-call\b/i, STRONG]],
  CloudDevOps: [
    [/\bdevops\b|\bdevsecops\b|\bcloud\b|\baws\b|\bazure\b|\bgcp\b|\bkubernetes\b|\bk8s\b|\bdocker\b|\bci ?\/ ?cd\b|\bterraform\b|\bplatform engineer/i, STRONG],
  ],
  SysAdmin: [
    [/\bsys(tems?)? ?admin(istrator)?s?\b|\blinux\b|\bwindows server\b|\bactive directory\b|\bit support\b|\bhelp ?desk\b|\bservice desk\b|\bdesktop support\b|\btechnical support\b|\binfrastructure\b|\bnetwork(s|ing)?\b|\bnoc\b|\bsystems? engineer|\bsystems? support\b|\bit operations\b|\bdata cent(er|re)\b|\bvmware\b|\bmanaged services\b|\bccna\b|\bit field\b|\bit infrastructure\b/i, STRONG],
    [/\bIT\b|\bICT\b/, 2], // "IT Intern": case-sensitive, so the word "it" does not count
    [/\binformation technology\b|\bmonitoring\b/i, 2],
  ],
};
/** Title words that mean "not our domains" (software dev, QA, data, business …). They win ties. */
const OTHER_WORDS: Words = [
  [/\bsecurity (guard|officer|personnel|supervisor)s?\b|\bguards?\b|\bjso\b|\bvso\b/i, 5], // physical security
  [/\bsoftware\b|\bdevelop(er|ment)\b|\bfull ?stack\b|\bfront ?end\b|\bback ?end\b|\bmobile\b|\bqa\b|\bquality assurance\b|\btest(er|ing)?\b|\bdata (scien|analy|engineer)|\bbusiness\b|\banalyst\b|\bui\b|\bux\b|\bdesign(er)?\b|\bgraphic|\bmarketing\b|\bsales\b|\bfinance\b|\baccount(s|ant|ing)?\b|\bhr\b|\bhuman resource|\blegal\b|\bprocurement\b|\bcontent\b|\bmachine learning\b|\bml\b|\bai\b|\berp\b|\bproject\b|\bmanagement\b|\bimplementation\b/i, 2],
];
const MIN_SCORE = 2; // below this the job is "Other"

// ── Location scope (CLAUDE.md suburb list; Colombo 01–15 neighbourhood names count as Colombo) ───
const IN_SCOPE = /\bcolombo\b|\bcol ?\d{1,2}\b|\bdehiwala\b|\bmount lavinia\b|\bmt\.? lavinia\b|\brajagiriya\b|\bbattaramulla\b|\bnugegoda\b|\bmalabe\b|\bkotte\b|\bja[- ]?ela\b|\bnegombo\b|\bmoratuwa\b|\bkelaniya\b|\bwattala\b|\bkollupitiya\b|\bbambalapitiya\b|\bwellawatte\b|\bborella\b|\bmaradana\b|\bpettah\b|\bslave island\b|\bnarahenpita\b|\bkirulapone\b|\bthimbirigasyaya\b|\bmattakkuliya\b|\bkotahena\b|\bgrandpass\b|\bdematagoda\b|\bmodara\b|\bmutwal\b|\bcinnamon gardens\b/i;
/** Location text that names no (single) town: keep the job and let the owner decide. */
// Owner decision 2026-12-16: district-only "Gampaha" (and "Western Province") counts as unknown → keep;
// the district holds Wattala, Ja-Ela, Negombo and Kelaniya. Kalutara-district places stay out.
const NO_PLACE = /^(sri[ -]?lanka|lka?|island[- ]?wide|anywhere|any|multiple|various|virtual|not specified|n\/a|-|gampaha( district)?|western province)?$/i;

const REMOTE_LOCATION = /^\s*(remote|work from home|wfh)\b/i;

// ── Skills (fixed list; output uses the label on the left) ───────────────────────────────────────
const SKILLS: [string, RegExp][] = [
  ["Linux", /\blinux\b/i], ["Windows Server", /\bwindows server\b/i], ["Active Directory", /\bactive directory\b/i],
  ["Networking", /\bnetworking\b|\btcp\/ip\b/i], ["CCNA", /\bccna\b/i], ["VMware", /\bvmware\b/i],
  ["AWS", /\baws\b/i], ["Azure", /\bazure\b/i], ["GCP", /\bgcp\b|\bgoogle cloud\b/i],
  ["Docker", /\bdocker\b/i], ["Kubernetes", /\bkubernetes\b|\bk8s\b/i], ["Terraform", /\bterraform\b/i],
  ["Ansible", /\bansible\b/i], ["CI/CD", /\bci ?\/ ?cd\b/i], ["Jenkins", /\bjenkins\b/i], ["Git", /\bgit\b/i],
  ["Python", /\bpython\b/i], ["Bash", /\bbash\b|\bshell script/i], ["PowerShell", /\bpowershell\b/i],
  ["SIEM", /\bsiem\b/i], ["Splunk", /\bsplunk\b/i], ["Wireshark", /\bwireshark\b/i], ["Nmap", /\bnmap\b/i],
  ["Firewalls", /\bfirewalls?\b/i], ["Prometheus", /\bprometheus\b/i], ["Grafana", /\bgrafana\b/i],
];

// ── Functions ────────────────────────────────────────────────────────────────────────────────────
export function roleTypeOf(title: string): RoleType {
  if (INTERN.test(title)) return "Intern"; // "Intern - Associate Engineer" stays Intern
  if (TRAINEE.test(title)) return GRADUATE.test(title) ? "Excluded" : "Trainee";
  return "Excluded"; // graduate, associate, junior, senior, lead … and every plain job title
}

/** Distinct terms matched by one pattern ("systems administrator" + "linux" = 2). */
const terms = (re: RegExp, text: string) => new Set([...text.matchAll(new RegExp(re.source, re.flags + "g"))].map((m) => m[0].toLowerCase())).size;
const score = (words: Words, text: string) => words.reduce((sum, [re, w]) => sum + w * terms(re, text), 0);
const hits = (words: Words, text: string) => words.reduce((sum, [re]) => sum + terms(re, text), 0);

/** Title words weigh most; description adds at most 2; non-domain title words win ties. */
export function categoryOf(title: string, text = ""): Category {
  const other = score(OTHER_WORDS, title);
  let best: Category = "Other";
  let bestScore = 0;
  for (const [category, words] of Object.entries(DOMAIN_WORDS) as [Category, Words][]) {
    const s = score(words, title) + Math.min(2, hits(words, text));
    if (s > bestScore) [best, bestScore] = [category, s];
  }
  return bestScore >= MIN_SCORE && bestScore > other ? best : "Other";
}

export function workModeOf(text: string): WorkMode {
  if (/\bhybrid\b/i.test(text)) return "Hybrid";
  if (/\b(fully remote|remote[- ]first|100% remote|work from home|remote (role|position|job|work))\b/i.test(text)) return "Remote";
  if (/\b(on-?site|work from (the )?office)\b/i.test(text)) return "OnSite";
  return "Unknown";
}

export function inScopeLocation(location: string): boolean {
  const loc = location.trim();
  if (IN_SCOPE.test(loc)) return true;
  // "Sri Lanka", "Island-wide", "Virtual, LKA", "Sysco LABS - Sri Lanka" … name no town → keep
  return loc.split(/[,;/()]|\s[-–]\s/).map((p) => p.trim()).every((p) => NO_PLACE.test(p) || /\b(labs?|office|head office|ho)\b/i.test(p));
}

export function skillsOf(text: string): string[] {
  return SKILLS.filter(([, re]) => re.test(text)).map(([label]) => label);
}

export type Verdict = { job: NormalizedJob; dropReason: null | "remote" | "location" | "domain" };

/**
 * Final step for every parsed job: fill work mode and skills, then decide whether it is in scope.
 * Dropped jobs get no Job row (their raw listing stays, so --reparse can bring them back).
 */
export function classify(job: NormalizedJob): Verdict {
  const text = `${job.title} ${job.description ?? ""}`;
  const workMode = job.workMode === "Unknown" && REMOTE_LOCATION.test(job.location) ? "Remote" : job.workMode;
  const skills = [...new Map([...job.skills, ...skillsOf(text)].map((s) => [s.toLowerCase(), s])).values()];
  const out = { ...job, workMode, skills };
  if (workMode === "Remote") return { job: out, dropReason: "remote" };
  // XpressJobs gives only the district ("Gampaha, Western Province"); the town is often in the title ("… | Wattala")
  if (!inScopeLocation(job.location) && !IN_SCOPE.test(job.title)) return { job: out, dropReason: "location" };
  if (job.category === "Other") return { job: out, dropReason: "domain" };
  return { job: out, dropReason: null };
}
