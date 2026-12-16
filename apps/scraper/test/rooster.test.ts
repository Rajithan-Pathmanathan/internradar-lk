// Rooster parser test from a saved real search (Sri Lanka internships, captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseRooster, roosterWorkMode } from "../src/sources/rooster.ts";

const fixture = JSON.parse(await readFile(new URL("./fixtures/rooster-search.json", import.meta.url), "utf8"));
const parse = (id: number) => parseRooster({ rawId: String(id), url: "x", payload: fixture.data.find((j: { id: number }) => j.id === id) });

test("parseRooster maps a security internship", () => {
  const job = parse(515464);
  assert.ok(job);
  assert.equal(job.title, "Intern - Offensive Security");
  assert.equal(job.company, "NodeRisk");
  assert.equal(job.roleType, "Intern");
  assert.equal(job.category, "CybersecuritySOC");
  assert.equal(job.location, "Colombo, Sri Lanka");
  assert.equal(job.postedDate, "2026-02-14");
  assert.equal(job.closingDate, null);
  assert.equal(job.applyUrl, "https://rooster.jobs/jobs/515464");
  assert.equal(job.skills.length, 1);
});

test("subsidiary company name wins; trainee title kept", () => {
  assert.equal(parse(520147)?.company, "Kahawatte Plantations PLC");
  assert.equal(parse(520055)?.roleType, "Trainee");
});

test("job_type internship makes an Intern even if the title does not say so", () => {
  const payload = { ...fixture.data.find((j: { id: number }) => j.id === 511251), title: "Quality Assurance Associate" };
  assert.equal(parseRooster({ rawId: "x", url: "x", payload })?.roleType, "Intern");
});

test("roosterWorkMode", () => {
  assert.equal(roosterWorkMode(false, "Work from office in Colombo"), "OnSite");
  assert.equal(roosterWorkMode(true, "This is a hybrid role"), "Hybrid");
  assert.equal(roosterWorkMode(true, "nothing"), "Remote");
  assert.equal(roosterWorkMode(false, "nothing"), "OnSite");
});

test("parseRooster returns null for an empty payload", () => {
  assert.equal(parseRooster({ rawId: "x", url: "x", payload: {} }), null);
});
