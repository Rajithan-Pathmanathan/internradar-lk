// MillenniumIT ESP parser test from a saved real Manatal page (page 1, captured 2026-12-16). No network, no DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { mitespPage, parseMitesp } from "../src/sources/mitesp.ts";

const page = mitespPage(await readFile(new URL("./fixtures/mitesp-page1.html", import.meta.url), "utf8"));
const card = (code: string) => page.cards.find((c) => c.code === code)!;

test("page 1: 25 cards and a link to page 2 only", () => {
  assert.equal(page.cards.length, 25);
  assert.equal(page.hasNext(1), true);
  assert.equal(page.hasNext(2), false);
});

test("SOC internship card is parsed", () => {
  assert.deepEqual(card("W396489W"), {
    code: "W396489W",
    title: "Intern - Cyber Security (SOC)",
    location: "Colombo, Sri Lanka",
    department: "Cyber Security",
    url: "https://www.careers-page.com/mitesp/job/W396489W",
  });
  const job = parseMitesp({ rawId: "W396489W", url: "x", payload: card("W396489W") });
  assert.equal(job?.roleType, "Intern");
  assert.equal(job?.category, "CybersecuritySOC");
  assert.equal(job?.company, "MillenniumIT ESP");
});

test("missing location falls back to Sri Lanka", () => {
  assert.equal(card("8XR6W55R").location, "");
  assert.equal(parseMitesp({ rawId: "8XR6W55R", url: "x", payload: card("8XR6W55R") })?.location, "Sri Lanka");
});

test("parseMitesp returns null for an empty payload", () => {
  assert.equal(parseMitesp({ rawId: "x", url: "x", payload: {} }), null);
});
