// IFS parser test from the saved SmartRecruiters Colombo page (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ifsCards, ifsWorkMode, parseIfs } from "../src/sources/ifs.ts";

const cards = ifsCards(await readFile(new URL("./fixtures/ifs-colombo.html", import.meta.url), "utf8"));
const parse = (id: string) => parseIfs({ rawId: id, url: "x", payload: cards.find((c) => c.id === id) });

test("all 24 Colombo cards are read", () => {
  assert.equal(cards.length, 24);
});

test("DevOps role maps to CloudDevOps, Excluded, IFS", () => {
  const j = parse("744000162221919");
  assert.ok(j);
  assert.equal(j.title, "DevOps Engineer - Platform");
  assert.equal(j.company, "IFS");
  assert.equal(j.category, "CloudDevOps");
  assert.equal(j.roleType, "Excluded");
  assert.equal(j.location, "Colombo, Sri Lanka");
  assert.equal(j.applyUrl, "https://jobs.smartrecruiters.com/IFS1/744000162221919-devops-engineer-platform");
});

test("work mode comes from the card tooltip", () => {
  assert.equal(parse("744000167118205")?.workMode, "Hybrid");
  assert.equal(parse("744000166119891")?.workMode, "Remote");
  assert.equal(parse("744000162221919")?.workMode, "Unknown");
  assert.equal(ifsWorkMode(""), "Unknown");
});

test("parseIfs returns null for an empty payload", () => {
  assert.equal(parseIfs({ rawId: "x", url: "x", payload: {} }), null);
});
