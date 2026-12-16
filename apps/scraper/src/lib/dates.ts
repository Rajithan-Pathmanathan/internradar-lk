// One date reader for every source. Output: "yyyy-mm-dd" or null. Sri Lanka writes dates day/month/year.
// `today` is a yyyy-mm-dd string in Asia/Colombo (default: now) — needed for relative and year-less dates.
import { colomboDate } from "./cache.ts";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  // reject impossible dates like 31/02
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
};
const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1; // 0 = not a month

export function parseDate(text: string | null | undefined, today = colomboDate()): string | null {
  const s = (text ?? "").trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ").replace(/\s+/g, " ");
  if (!s) return null;
  let m: RegExpMatchArray | null;

  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return iso(+m[1], +m[2], +m[3]); // 2026-12-12 (also ISO timestamps)
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) return iso(+m[3], +m[2], +m[1]); // 12/12/2026 day first
  if ((m = s.match(/(\d{1,2}) ([a-z]{3,9})\.? (\d{4})/)) && month(m[2])) return iso(+m[3], month(m[2]), +m[1]); // 12 dec 2026
  if ((m = s.match(/([a-z]{3,9})\.? (\d{1,2}) (\d{4})/)) && month(m[1])) return iso(+m[3], month(m[1]), +m[2]); // dec 12 2026, tue dec 29 2026
  if ((m = s.match(/^(\d{1,2}) ([a-z]{3,9})$/)) && month(m[2])) {
    // "12th december": the next such date on or after today
    const year = +today.slice(0, 4);
    const d = iso(year, month(m[2]), +m[1]);
    return d && d < today ? iso(year + 1, month(m[2]), +m[1]) : d;
  }
  if (s === "today") return today;
  if (s === "yesterday") return addDays(today, -1);
  if (s === "tomorrow") return addDays(today, 1);
  if ((m = s.match(/^(\d+) days? ago$/))) return addDays(today, -m[1]);
  if ((m = s.match(/^(?:closing |closes |ends )?in (\d+) days?$/))) return addDays(today, +m[1]);
  return null;
}
