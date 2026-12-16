// parseDate: table of real formats seen on our sources (+ the ones the plan asks for).
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDate } from "../src/lib/dates.ts";

const TODAY = "2026-12-16";
const CASES: [string | null, string | null][] = [
  ["2026-12-12", "2026-12-12"],
  ["2026-12-15T19:26:04+05:30", "2026-12-15"], // ITPro datetime
  ["31/12/2026", "2026-12-31"], // Dialog MiHCM (day/month/year)
  ["01/02/2027", "2027-02-01"], // day first, not US month first
  ["5.1.2027", "2027-01-05"],
  ["Tue Dec 29 2026", "2026-12-29"], // TopJobs
  ["Fri Dec 5 2026", "2026-12-05"],
  ["12 Dec 2026", "2026-12-12"],
  ["12th December 2026", "2026-12-12"],
  ["Dec 12, 2026", "2026-12-12"],
  ["December 12th, 2026", "2026-12-12"],
  ["20th December", "2026-12-20"], // no year → upcoming
  ["10th January", "2027-01-10"], // already past this year → next year
  ["today", TODAY],
  ["Yesterday", "2026-12-15"],
  ["2 days ago", "2026-12-14"],
  ["Closing in 5 days", "2026-12-21"],
  ["in 1 day", "2026-12-17"],
  ["31/02/2027", null], // impossible date
  ["Please refer the vacancy", null],
  ["", null],
  [null, null],
];

for (const [input, expected] of CASES) {
  test(`parseDate(${JSON.stringify(input)}) → ${expected}`, () => assert.equal(parseDate(input, TODAY), expected));
}
