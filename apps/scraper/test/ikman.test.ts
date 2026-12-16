// ikman parser test from a trimmed real page (captured 2026-12-16, phone numbers replaced). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ikman, ikmanAds, parseIkman, stableFields } from "../src/sources/ikman.ts";

const html = await readFile(new URL("./fixtures/ikman-page.html", import.meta.url), "utf8");

test("ikmanAds reads the embedded JSON", () => {
  const { ads, total, pageSize } = ikmanAds(html);
  assert.equal(ads.length, 3);
  assert.equal(total, 91);
  assert.equal(pageSize, 25);
});

test("parseIkman maps an ad and never keeps phone numbers", () => {
  const ad = ikmanAds(html).ads.find((a) => a.id === "6b1f9d5fdc82fd8118178b12")!;
  const payload = stableFields(ad);
  assert.doesNotMatch(JSON.stringify(payload), /07\d{8}/);
  const job = parseIkman({ rawId: ad.id, url: "x", payload });
  assert.ok(job);
  assert.equal(job.title, "IT Hardware Technician (Field)");
  assert.equal(job.company, "Abans PLC");
  assert.equal(job.location, "Colombo");
  assert.equal(job.closingDate, "2027-01-15");
  assert.equal(job.applyUrl, "https://ikman.lk/en/ad/it-hardware-technician-field-colombo-9");
  assert.equal(job.workMode, "Unknown");
});

test("ads without a deadline get closingDate null", () => {
  const ad = ikmanAds(html).ads.find((a) => a.slug === "it-support-specialist-colombo-colombo")!;
  const job = parseIkman({ rawId: ad.id, url: "x", payload: stableFields(ad) });
  assert.equal(job?.closingDate, null);
  assert.equal(job?.company, "Softlogic Information Technologies (Pvt) Ltd");
});

test("ikmanAds throws a clear error when the page layout changes", () => {
  assert.throws(() => ikmanAds("<html></html>"), /initialData not found/);
});

test("adapter name", () => assert.equal(ikman.name, "ikman.lk"));
