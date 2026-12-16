// Pearson parser test from a saved real search (location=Sri Lanka, captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parsePearson, pearsonWorkMode } from "../src/sources/pearson.ts";

const fixture = JSON.parse(await readFile(new URL("./fixtures/pearson-search.json", import.meta.url), "utf8"));
const parse = (guid: string) =>
  parsePearson({ rawId: guid, url: "x", payload: fixture.jobs.find((j: { guid: string }) => j.guid === guid) });

test("parsePearson maps a Colombo job", () => {
  const job = parse("25D46D85D2914F7082F4EDB64D0C5D81");
  assert.ok(job);
  assert.equal(job.title, "Software Engineer II");
  assert.equal(job.company, "Pearson");
  assert.equal(job.location, "Colombo, LKA, Sri Lanka");
  assert.equal(job.workMode, "Hybrid"); // WorkPlaceTypeCode
  assert.equal(job.postedDate, "2026-11-18");
  assert.equal(job.closingDate, null);
  assert.equal(job.applyUrl, "https://pearson.jobs/colombo-lka/software-engineer-ii/25D46D85D2914F7082F4EDB64D0C5D81/job/");
});

test("Virtual jobs get the virtual-lka URL", () => {
  assert.equal(
    parse("52C67DB56BFA48FB94DE46E89208CA26")?.applyUrl,
    "https://pearson.jobs/virtual-lka/advanced-associate-technology-support/52C67DB56BFA48FB94DE46E89208CA26/job/",
  );
});

test("pearsonWorkMode", () => {
  assert.equal(pearsonWorkMode('{"WorkPlaceTypeCode":"Remote"}', ""), "Remote");
  assert.equal(pearsonWorkMode("not json", "This is a hybrid role"), "Hybrid");
  assert.equal(pearsonWorkMode(undefined, "nothing"), "Unknown");
});

test("parsePearson returns null for an empty payload", () => {
  assert.equal(parsePearson({ rawId: "x", url: "x", payload: {} }), null);
});
