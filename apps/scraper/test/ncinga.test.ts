// NCINGA parser test from saved real pages (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ncingaJob, ncingaLinks, parseNcinga } from "../src/sources/ncinga.ts";

const read = (f: string) => readFile(new URL(`./fixtures/${f}`, import.meta.url), "utf8");
const URL_SOC = "https://www.ncinga.net/careers-people/intern-cybersecurity/";
const job = ncingaJob(await read("ncinga-intern-cybersecurity.html"), URL_SOC);

test("list page gives the 4 job page links", async () => {
  const links = ncingaLinks(await read("ncinga-list.html"));
  assert.equal(links.length, 4);
  assert.ok(links.includes(URL_SOC));
});

test("job page: title, job type, location, description", () => {
  assert.equal(job.slug, "intern-cybersecurity");
  assert.equal(job.title, "Intern - Cyber Security");
  assert.equal(job.jobType, "Full Time - Internship");
  assert.equal(job.location, "Colombo");
  assert.match(job.description, /Nmap and Wireshark/);
});

test("parseNcinga maps the cyber security internship", () => {
  const j = parseNcinga({ rawId: job.slug, url: URL_SOC, payload: job });
  assert.ok(j);
  assert.equal(j.company, "NCINGA");
  assert.equal(j.roleType, "Intern");
  assert.equal(j.category, "CybersecuritySOC");
  assert.equal(j.location, "Colombo, Sri Lanka");
  assert.equal(j.applyUrl, URL_SOC);
});

test("job type 'Internship' makes an Intern even if the title does not say so", () => {
  assert.equal(parseNcinga({ rawId: "x", url: "x", payload: { ...job, title: "Cyber Security Trainee Programme" } })?.roleType, "Trainee");
  assert.equal(parseNcinga({ rawId: "x", url: "x", payload: { ...job, title: "Cyber Security Programme" } })?.roleType, "Intern");
});

test("location gets Sri Lanka added only once", () => {
  assert.equal(parseNcinga({ rawId: "x", url: "x", payload: { ...job, location: "Colombo, Sri Lanka" } })?.location, "Colombo, Sri Lanka");
  assert.equal(parseNcinga({ rawId: "x", url: "x", payload: { ...job, location: "" } })?.location, "Sri Lanka");
});

test("parseNcinga returns null for an empty payload", () => {
  assert.equal(parseNcinga({ rawId: "x", url: "x", payload: {} }), null);
});
