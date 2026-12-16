// N-able parser test from the saved real careers page (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { nableJobs, parseNable } from "../src/sources/nable.ts";

const jobs = nableJobs(await readFile(new URL("./fixtures/nable-careers.html", import.meta.url), "utf8"));
const job = (slug: string) => parseNable({ rawId: slug, url: "x", payload: jobs.find((j) => j.slug === slug) });

test("all 11 openings are read, with full descriptions", () => {
  assert.equal(jobs.length, 11);
  assert.ok(jobs.every((j) => j.description.length > 500));
});

test("Head of SOC maps to Cybersecurity, Excluded, apply anchor", () => {
  const j = job("head-of-soc");
  assert.ok(j);
  assert.equal(j.title, "Head of SOC");
  assert.equal(j.company, "N-able");
  assert.equal(j.category, "CybersecuritySOC");
  assert.equal(j.roleType, "Excluded");
  assert.equal(j.location, "Colombo, Sri Lanka");
  assert.equal(j.applyUrl, "https://www.n-able.biz/careers/#job-head-of-soc");
});

test("meta line is used as location; hybrid read from the description", () => {
  assert.equal(job("associate-director-business-development-bfsi")?.location, "Colombo Sri-Lanka");
  assert.equal(job("senior-pre-sales-engineer-application-modernization-integration")?.workMode, "Hybrid");
});

test("parseNable returns null for an empty payload", () => {
  assert.equal(parseNable({ rawId: "x", url: "x", payload: {} }), null);
});
