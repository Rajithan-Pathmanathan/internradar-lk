import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { pruneCache } from "../src/lib/cache.ts";

test("pruneCache removes only date folders older than 30 days", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ir-cache-")); // never the real cache/
  const root = pathToFileURL(`${dir}/`);
  for (const d of ["2026-10-01", "2026-12-01", "notes"]) await mkdir(join(dir, d, "x"), { recursive: true });
  assert.deepEqual(await pruneCache(30, "2026-12-16", root), ["2026-10-01"]);
  assert.deepEqual((await readdir(dir)).sort(), ["2026-12-01", "notes"]);
  await rm(dir, { recursive: true });
});
