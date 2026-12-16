// Parser test from a saved real response (fixture captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { categoryOf, roleTypeOf, workModeOf } from "../src/pipeline/normalize.ts";
import { parseWorkday } from "../src/sources/workday.ts";

const fixture = JSON.parse(await readFile(new URL("./fixtures/sysco-workday-detail.json", import.meta.url), "utf8"));
const cfg = { name: "Sysco LABS", company: "Sysco LABS" };

test("parseWorkday maps a Sysco LABS posting to NormalizedJob", () => {
  const job = parseWorkday({ rawId: "R278178", url: "x", payload: fixture.payload }, cfg);
  assert.ok(job);
  assert.equal(job.title, "Intern - Quality Engineering");
  assert.equal(job.company, "Sysco LABS");
  assert.equal(job.roleType, "Intern");
  assert.equal(job.rawId, "R278178");
  assert.equal(job.postedDate, "2026-12-15");
  assert.equal(job.closingDate, null);
  assert.equal(job.location, "Sysco LABS - Sri Lanka");
  assert.match(job.applyUrl, /^https:\/\/wd5\.myworkdaysite\.com\/recruiting\/sysco\/syscocareers\/job\//);
  assert.equal(job.sourceUrl, job.applyUrl);
});

test("parseWorkday reads LSEG closing date and extra Colombo location", async () => {
  const lseg = JSON.parse(await readFile(new URL("./fixtures/lseg-workday-detail.json", import.meta.url), "utf8"));
  const job = parseWorkday({ rawId: "R0126096", url: "x", payload: lseg.payload }, { name: "LSEG", company: "LSEG" });
  assert.ok(job);
  assert.equal(job.rawId, "R0126096");
  assert.equal(job.closingDate, "2026-12-24"); // Workday endDate
  assert.equal(job.postedDate, "2026-12-10");
  assert.equal(job.location, "IND-Bangalore-A, RMZ Infinity, India; Colombo, Sri Lanka");
  assert.equal(job.roleType, "Excluded"); // "Associate Manager"
});

test("parseWorkday returns null for an empty payload", () => {
  assert.equal(parseWorkday({ rawId: "x", url: "x", payload: {} }, cfg), null);
});

test("temporary rules (Phase 4 replaces them)", () => {
  assert.equal(roleTypeOf("Intern - DevOps"), "Intern");
  assert.equal(roleTypeOf("Internal Auditor"), "Excluded"); // "internal" is not "intern"
  assert.equal(roleTypeOf("Trainee Network Engineer"), "Trainee");
  assert.equal(roleTypeOf("Architect - DevOps"), "Excluded");
  assert.equal(categoryOf("Intern - Cloud Engineering"), "CloudDevOps");
  assert.equal(categoryOf("SOC Analyst Intern"), "CybersecuritySOC");
  assert.equal(categoryOf("Intern - Quality Engineering"), "Other");
  assert.equal(workModeOf("This is a hybrid role"), "Hybrid");
  assert.equal(workModeOf("no info"), "Unknown");
});
