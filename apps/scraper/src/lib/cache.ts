// Raw response cache: every body we download is written to cache/<yyyy-mm-dd>/<source>/,
// so a parser can be re-run or debugged without fetching the site again.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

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
