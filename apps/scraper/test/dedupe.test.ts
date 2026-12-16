// Dedupe rules with real company/title pairs seen across our sources (2026-12-16).
import assert from "node:assert/strict";
import { test } from "node:test";
import { findMatch, fingerprint, isOpen, matchScore, mergeJob, normalizeCompany, normalizeTitle, sameCompany, similarity, type JobFields } from "../src/pipeline/dedupe.ts";

test("normalizeCompany strips legal words and applies aliases", () => {
  const cases: [string, string][] = [
    ["Sysco LABS Technologies (Pvt) Ltd", "sysco labs"],
    ["Sysco LABS", "sysco labs"],
    ["NCINGA (Pte) Ltd", "ncinga"],
    ["Dialog Axiata PLC", "dialog"],
    ["Dialog", "dialog"],
    ["Choreo Labs", "wso2"],
    ["WSO2 LLC", "wso2"],
    ["HCL Technologies Lanka (Private) Limited", "hcl"],
    ["HCLTech Sri Lanka", "hcl"],
    ["Fortude (Pvt) Ltd", "fortude"],
    ["X-Venture Global Solutions (Pvt) Ltd", "x venture"],
    ["Union Assurance PLC", "union assurance"],
  ];
  for (const [raw, norm] of cases) assert.equal(normalizeCompany(raw), norm, raw);
});

test("sameCompany: prefix words count, different firms and 'Confidential' never match", () => {
  assert.ok(sameCompany("Digital Health Private Limited", "Digital Health"));
  assert.ok(sameCompany("Hemas Holdings PLC", "Hemas"));
  assert.ok(!sameCompany("NCINGA", "Fortude"));
  assert.ok(sameCompany("Abans PLC", "Abans Finance PLC")); // prefix → treated as same; titles must still match
  assert.ok(!sameCompany("Confidential", "Confidential"));
});

test("normalizeTitle ignores word order, counters, town tails and intern spellings", () => {
  assert.equal(normalizeTitle("DevOps Intern"), normalizeTitle("Intern - DevOps"));
  assert.equal(normalizeTitle("IT Trainee - Cyber Security (1)"), normalizeTitle("IT Trainee - Cyber Security | Head Office"));
  assert.equal(normalizeTitle("Interns – ICT | Wattala"), normalizeTitle("Interns – ICT"));
  assert.equal(normalizeTitle("Software Engineering Internship"), normalizeTitle("Intern - Software Engineering"));
  assert.equal(normalizeTitle("Intern – Cyber Security"), normalizeTitle("Intern - Cyber Security"));
});

test("similarity (Dice on bigrams)", () => {
  assert.equal(similarity("abc", "abc"), 1);
  assert.equal(similarity("ab", "cd"), 0);
  assert.ok(similarity("intern devops engineer", "devops engineer intern") < 1);
});

test("same job on two portals → same fingerprint", () => {
  const a = { company: "Sysco LABS Technologies (Pvt) Ltd", title: "Intern - Site Reliability Engineering", closingDate: null };
  const b = { company: "Sysco LABS", title: "Intern - Site Reliability Engineering", closingDate: null };
  assert.equal(fingerprint(a), fingerprint(b));
});

test("company page without closing date matches portal copy with one (NCINGA vs intern.lk)", () => {
  const page = { company: "NCINGA", title: "Intern – Cyber Security", closingDate: null };
  const portal = { company: "NCINGA (Pte) Ltd", title: "Intern - Cyber Security", closingDate: "2027-01-02" };
  assert.notEqual(fingerprint(page), fingerprint(portal));
  assert.ok(matchScore(page, portal) >= 0.85);
});

test("findMatch picks the right job and never crosses companies", () => {
  const jobs = [
    { id: 1, company: "Fortude", title: "Intern – Cyber Security", closingDate: "2027-01-06" },
    { id: 2, company: "NCINGA", title: "Intern - Cyber Security", closingDate: null },
    { id: 3, company: "NCINGA", title: "Intern - Legal", closingDate: null },
  ];
  assert.equal(findMatch({ company: "NCINGA (Pte) Ltd", title: "Intern - Cyber Security", closingDate: "2027-01-02" }, jobs)?.id, 2);
  assert.equal(findMatch({ company: "Cyber Labs", title: "Intern - Cyber Security", closingDate: null }, jobs), null);
  // same title, same company, but closing dates a month apart → a new hiring round
  assert.equal(findMatch({ company: "Fortude", title: "Intern - Cyber Security", closingDate: "2027-02-10" }, jobs), null);
  // different role at the same company
  assert.equal(findMatch({ company: "NCINGA", title: "Intern - Software Engineering", closingDate: null }, jobs), null);
});

const base: JobFields = {
  title: "Intern - Cyber Security", company: "NCINGA (Pte) Ltd", category: "CybersecuritySOC", roleType: "Intern",
  location: "Colombo", workMode: "Unknown", postedDate: "2026-12-10", closingDate: "2027-01-02",
  skills: ["SIEM"], applyUrl: "https://intern.lk/x",
};

test("mergeJob: company page wins name/title/link, empty fields fill, skills union", () => {
  const page: JobFields = { ...base, title: "Intern – Cyber Security", company: "NCINGA", workMode: "OnSite", postedDate: null,
    closingDate: null, skills: ["siem", "Linux"], applyUrl: "https://www.ncinga.net/x" };
  const m = mergeJob(base, page, true);
  assert.equal(m.company, "NCINGA");
  assert.equal(m.applyUrl, "https://www.ncinga.net/x");
  assert.equal(m.workMode, "OnSite");
  assert.equal(m.closingDate, "2027-01-02"); // kept from the portal
  assert.equal(m.postedDate, "2026-12-10");
  assert.deepEqual(m.skills, ["siem", "Linux"]);
});

test("mergeJob: a second portal does not take over the link", () => {
  const m = mergeJob(base, { ...base, applyUrl: "https://topjobs.lk/y", postedDate: "2026-12-01" }, false);
  assert.equal(m.applyUrl, "https://intern.lk/x");
  assert.equal(m.postedDate, "2026-12-01"); // earliest
});

const D = (s: string) => new Date(s);
test("isOpen: closing date passed → closed", () => {
  assert.equal(isOpen("2026-12-15", [{ sourceId: 1, lastSeenAt: D("2026-12-16T05:00Z") }], new Map(), "2026-12-16"), false);
  assert.equal(isOpen("2026-12-16", [{ sourceId: 1, lastSeenAt: D("2026-12-16T05:00Z") }], new Map(), "2026-12-16"), true);
});

test("isOpen: gone from the latest successful run → closed; still on another source → open", () => {
  const latest = new Map([[1, D("2026-12-17T01:00Z")], [2, D("2026-12-17T01:10Z")]]);
  const gone = { sourceId: 1, lastSeenAt: D("2026-12-16T01:00Z") };
  assert.equal(isOpen(null, [gone], latest, "2026-12-17"), false);
  assert.equal(isOpen(null, [gone, { sourceId: 2, lastSeenAt: D("2026-12-17T01:12Z") }], latest, "2026-12-17"), true);
});

test("isOpen: a FAILED run never closes jobs (only successful runs count)", () => {
  // Source 1 succeeded on the 16th and failed on the 17th → latest SUCCESS is still the 16th.
  const latest = new Map([[1, D("2026-12-16T01:00Z")]]);
  assert.equal(isOpen(null, [{ sourceId: 1, lastSeenAt: D("2026-12-16T01:03Z") }], latest, "2026-12-17"), true);
  // A source that never succeeded (LSEG today) cannot close its jobs either.
  assert.equal(isOpen(null, [{ sourceId: 9, lastSeenAt: D("2026-12-10T01:00Z") }], latest, "2026-12-17"), true);
  // No sources at all (only kept because the owner tracks it) → closed.
  assert.equal(isOpen(null, [], latest, "2026-12-17"), false);
});
