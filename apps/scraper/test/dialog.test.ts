// Dialog Axiata parser test from the saved MiHCM portal page (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { dialogJobs, dialogPortalUrl, dmyToIso, parseDialog } from "../src/sources/dialog.ts";

const PORTAL = "https://hcmcloud.dialog.lk/CareerPortal/Careers?q=bEopnWmcv9llMiBG3zygOw%3D%3D";
const jobs = dialogJobs(await readFile(new URL("./fixtures/dialog-portal.html", import.meta.url), "utf8"), PORTAL);
const parse = (code: string) => {
  const j = jobs.find((x) => x.code === code)!;
  return parseDialog({ rawId: code, url: j.url, payload: { ...j, url: undefined } });
};

test("portal link is read from the careers page", () => {
  assert.equal(dialogPortalUrl(`<a href="${PORTAL}">Vacancies</a>`), PORTAL);
  assert.throws(() => dialogPortalUrl("<html></html>"), /portal link not found/);
});

test("all 31 vacancies with descriptions", () => {
  assert.equal(jobs.length, 31);
  assert.ok(jobs.every((j) => j.description.length > 50));
});

test("DevOps role: closing date, location, apply anchor", () => {
  const j = parse("5145");
  assert.ok(j);
  assert.equal(j.title, "Senior Engineer - DevOps");
  assert.equal(j.company, "Dialog Axiata");
  assert.equal(j.category, "CloudDevOps");
  assert.equal(j.roleType, "Excluded");
  assert.equal(j.closingDate, "2026-12-31");
  assert.equal(j.location, "Colombo (HO/ Switch Building - 3rd Floor)");
  assert.equal(j.applyUrl, `${PORTAL}#vacant-5145`);
});

test("intern roles, including the 'Interns' company group", () => {
  assert.equal(parse("5279")?.roleType, "Intern"); // Intern - Dialog Enterprise
  assert.equal(parse("5279")?.closingDate, "2026-12-30");
  assert.equal(parse("5266")?.roleType, "Intern"); // company "Interns"
});

test("dmyToIso", () => {
  assert.equal(dmyToIso("31/01/2027"), "2027-01-31");
  assert.equal(dmyToIso("soon"), null);
});

test("parseDialog returns null for an empty payload", () => {
  assert.equal(parseDialog({ rawId: "x", url: "x", payload: {} }), null);
});
