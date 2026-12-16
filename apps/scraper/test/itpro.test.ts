// ITPro.lk parser test from the saved internship category page (captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { itproCards, parseItpro } from "../src/sources/itpro.ts";

const cards = itproCards(await readFile(new URL("./fixtures/itpro-internship.html", import.meta.url), "utf8"));
const parse = (id: string) => parseItpro({ rawId: id, url: "x", payload: cards.find((c) => c.id === id) });

test("page 1 has 50 cards with id, company, location and posted time", () => {
  assert.equal(cards.length, 50);
  assert.deepEqual(cards[0], {
    id: "16115",
    title: "Software Development Intern (AI & Data)",
    company: "Emerald Clothing Private Limited",
    location: "Colombo",
    jobType: "Internship",
    postedAt: "2026-12-15T19:26:04+05:30",
    url: "https://itpro.lk/job/16115/software-development-intern-ai-data-at-emerald-clothing-private-limited/",
  });
});

test("IT support & networking internship in Colombo 02", () => {
  const j = parse("16099");
  assert.ok(j);
  assert.equal(j.roleType, "Intern");
  assert.equal(j.category, "SysAdmin");
  assert.equal(j.location, "Colombo 02");
  assert.equal(j.workMode, "Unknown");
});

test("Remote location gives Remote work mode; posted date is the local date", () => {
  assert.equal(parse("16110")?.workMode, "Remote");
  assert.equal(parse("16115")?.postedDate, "2026-12-15");
});

test("parseItpro returns null for an empty payload", () => {
  assert.equal(parseItpro({ rawId: "x", url: "x", payload: {} }), null);
});
