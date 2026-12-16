// TopJobs parser test from the saved HNS functional-area page (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseTopJobs, topJobsDate, topJobsRows } from "../src/sources/topjobs.ts";

const rows = topJobsRows(await readFile(new URL("./fixtures/topjobs-hns.html", import.meta.url), "utf8"), "HNS");
const parse = (jc: string) => parseTopJobs({ rawId: jc, url: "x", payload: rows.find((r) => r.jc === jc) });

test("all 80 HNS rows are read with unique job codes", () => {
  assert.equal(rows.length, 80);
  assert.equal(new Set(rows.map((r) => r.jc)).size, 80);
});

test("first row: title, company, dates, town, ad URL", () => {
  const j = parse("0001582542");
  assert.ok(j);
  assert.equal(j.title, "Threat Hunter - L1");
  assert.equal(j.company, "Sri Lanka CERT");
  assert.equal(j.postedDate, "2026-12-16");
  assert.equal(j.closingDate, "2026-12-29");
  assert.equal(j.location, "Colombo 7");
  assert.match(j.applyUrl, /JobAdvertismentServlet\?rid=0&ac=DEFZZZ&jc=0001582542&ec=DEFZZZ/);
});

test("IT internships and cyber security trainee roles", () => {
  assert.equal(parse("0001582160")?.roleType, "Intern"); // Akbar Brothers IT Intern
  const t = parse("0001581778"); // Union Assurance IT Trainee - Cyber Security
  assert.equal(t?.roleType, "Trainee");
  assert.equal(t?.category, "CybersecuritySOC");
});

test("topJobsDate", () => {
  assert.equal(topJobsDate("Fri Dec 5 2026"), "2026-12-05");
  assert.equal(topJobsDate(""), null);
});

test("parseTopJobs returns null for an empty payload", () => {
  assert.equal(parseTopJobs({ rawId: "x", url: "x", payload: {} }), null);
});
