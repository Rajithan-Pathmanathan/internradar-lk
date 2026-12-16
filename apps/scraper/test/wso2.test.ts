// WSO2 / Choreo Labs parser test from saved real pages (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { choreoCareers, choreoInternships, parseWso2 } from "../src/sources/wso2.ts";

const careers = choreoCareers(await readFile(new URL("./fixtures/wso2-careers.html", import.meta.url), "utf8"));
const interns = choreoInternships(await readFile(new URL("./fixtures/wso2-internships.html", import.meta.url), "utf8"));

test("main careers page: all 20 cards, 5 in Sri Lanka", () => {
  assert.equal(careers.length, 20);
  assert.equal(careers.filter((c) => /sri lanka/i.test(c.location)).length, 5);
  const lead = careers.find((c) => c.rawId === "278");
  assert.deepEqual(lead, {
    rawId: "278",
    title: "Technical Lead - AI",
    team: "ENGINEERING",
    location: "SRI LANKA",
    jobType: "Full Time",
    url: "https://choreolabs.com/careers/278/2026-09-technical-lead-ai-sri-lanka",
  });
});

test("internships page: SOC internship parsed as a Cybersecurity Intern at WSO2", () => {
  assert.equal(interns.length, 3);
  const soc = interns.find((c) => c.rawId === "internship/intern-security-operations-center");
  assert.ok(soc);
  assert.equal(soc.location, "Sri Lanka");
  const job = parseWso2({ rawId: soc.rawId, url: soc.url, payload: soc });
  assert.ok(job);
  assert.equal(job.title, "Intern - Security Operations Center");
  assert.equal(job.company, "WSO2");
  assert.equal(job.roleType, "Intern");
  assert.equal(job.category, "CybersecuritySOC");
  assert.equal(job.applyUrl, "https://choreolabs.com/careers/internships/intern-security-operations-center/");
});

test("internship card counts as Intern even without the word in the title", () => {
  const job = parseWso2({ rawId: "x", url: "x", payload: { ...interns[0], title: "Engineering Programme" } });
  assert.equal(job?.roleType, "Intern");
});

test("parseWso2 returns null for an empty payload", () => {
  assert.equal(parseWso2({ rawId: "x", url: "x", payload: {} }), null);
});
