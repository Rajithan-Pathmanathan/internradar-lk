// Raw response cache: every body we download is written to cache/<yyyy-mm-dd>/<source>/,
// so a parser can be re-run or debugged without fetching the site again.
import { createHash } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Today's date in Sri Lanka as yyyy-mm-dd. */
export const colomboDate = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });

const CACHE_ROOT = new URL("../../../../cache/", import.meta.url); // repo-root/cache (git-ignored)

export async function saveRaw(source: string, key: string, body: string) {
  const folder = source.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const dir = new URL(`${colomboDate()}/${folder}/`, CACHE_ROOT);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL(`${sha256(key).slice(0, 16)}.txt`, dir), `${key}\n\n${body}`);
}

/** Delete cache/<yyyy-mm-dd> folders older than `days`. Raw payloads stay in the DB, so nothing is lost. */
export async function pruneCache(days = 30, today = colomboDate(), root: URL = CACHE_ROOT) {
  const cutoff = new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
  const folders = await readdir(root).catch(() => [] as string[]);
  const old = folders.filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f) && f < cutoff);
  for (const f of old) await rm(new URL(`${f}/`, root), { recursive: true, force: true });
  return old;
}
