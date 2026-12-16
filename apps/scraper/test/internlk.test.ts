// intern.lk parser test from a saved real search (q=devops, captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { internLkRoleType, parseInternLk } from "../src/sources/internlk.ts";

const fixture = JSON.parse(await readFile(new URL("./fixtures/internlk-search.json", import.meta.url), "utf8"));
const parse = (id: string) =>
  parseInternLk({ rawId: id, url: "x", payload: fixture.items.find((i: { id: string }) => i.id === id) });

test("parseInternLk maps a DevOps internship", () => {
  const job = parse("01a1f630-b0f5-77ca-9a4b-68b7f7e77349");
  assert.ok(job);
  assert.equal(job.title, "DevOps Intern");
  assert.equal(job.company, "Bevolv (Pvt) Ltd");
  assert.equal(job.roleType, "Intern");
  assert.equal(job.category, "CloudDevOps");
  assert.equal(job.workMode, "OnSite");
  assert.equal(job.location, "Colombo, Overseas");
  assert.equal(job.postedDate, "2026-11-19");
  assert.equal(job.closingDate, "2026-12-17");
  assert.equal(job.applyUrl, "https://intern.lk/jobs/devops-intern-1c09d5");
  assert.deepEqual(job.skills, []); // this posting lists none
});

test("skills come straight from intern.lk", () => {
  assert.deepEqual(parse("01a2027f-e872-74c3-ad46-f348940910e7")?.skills, [
    "Agile", "Technical documentation", "DevOps", "Automation", "Networking fundamentals", "CI/CD pipelines",
  ]);
});

test("title wins over employment_type; work_mode is mapped", () => {
  assert.equal(parse("01a1f630-99a5-7676-9ee8-2b7db8a26e3c")?.roleType, "Trainee"); // "DevOps Trainee", type=internship
  const sre = parse("01a273dd-3aef-73c8-8728-ec05a0d2120c");
  assert.equal(sre?.workMode, "Hybrid");
  assert.equal(sre?.category, "SRE");
  assert.equal(sre?.roleType, "Excluded");
});

test("internLkRoleType falls back to employment_type", () => {
  assert.equal(internLkRoleType("Network Support", "industrial_training"), "Intern");
  assert.equal(internLkRoleType("IT Executive", "management_trainee"), "Trainee");
  assert.equal(internLkRoleType("Associate", "graduate_trainee"), "Excluded");
  assert.equal(internLkRoleType("DevOps Engineer", "full_time"), "Excluded");
});

test("parseInternLk returns null for an empty payload", () => {
  assert.equal(parseInternLk({ rawId: "x", url: "x", payload: {} }), null);
});
