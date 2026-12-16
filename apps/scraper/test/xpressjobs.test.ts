// XpressJobs parser test from a saved real list page (sector 139, captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseXpressJobs, xpressWorkMode } from "../src/sources/xpressjobs.ts";

const fixture = JSON.parse(await readFile(new URL("./fixtures/xpressjobs-list.json", import.meta.url), "utf8"));
const byId = (id: number) => fixture.items.find((j: { jobId: number }) => j.jobId === id);
const parse = (id: number) => parseXpressJobs({ rawId: String(id), url: "x", payload: byId(id) });

test("parseXpressJobs maps a list item to NormalizedJob", () => {
  const job = parse(364119);
  assert.ok(job);
  assert.equal(job.title, "Linux Systems Administrator (DevOps)");
  assert.equal(job.company, "Elevex Technologies Pvt Ltd");
  assert.equal(job.location, "Colombo, Western Province");
  assert.equal(job.closingDate, "2026-12-30");
  assert.equal(job.postedDate, null);
  assert.equal(job.workMode, "OnSite"); // remote=false
  assert.equal(job.category, "SysAdmin"); // title is "Linux Systems Administrator (DevOps)": sysadmin words outweigh one "devops"
  assert.equal(job.roleType, "Excluded");
  assert.equal(job.applyUrl, "https://xpress.jobs/jobs/view/364119");
  assert.equal(job.rawId, "364119");
});

test("IT support title is SysAdmin", () => {
  assert.equal(parse(363271)?.category, "SysAdmin");
});

test("xpressWorkMode", () => {
  const wfh = "Work From Home / Hybrid, Remote Work";
  assert.equal(xpressWorkMode("Senior Test Engineer | Hybrid", wfh, true), "Hybrid"); // title wins
  assert.equal(xpressWorkMode("QA Engineer", `Colombo, Western Province; ${wfh}`, true), "Hybrid");
  assert.equal(xpressWorkMode("Virtual Paralegal", wfh, true), "Remote");
  assert.equal(xpressWorkMode("IT Officer", "Colombo, Western Province", false), "OnSite");
});

test("parseXpressJobs returns null for an empty payload", () => {
  assert.equal(parseXpressJobs({ rawId: "x", url: "x", payload: {} }), null);
});
