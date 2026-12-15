// Phase 0 check: can the shared client write and read? Run: pnpm db:smoke
import assert from "node:assert/strict";
import { prisma } from "./src/index.ts";

const s = await prisma.source.create({
  data: { name: `smoke-${Date.now()}`, kind: "PORTAL", baseUrl: "https://example.com" },
});
const found = await prisma.source.findUnique({ where: { id: s.id } });
assert.equal(found?.name, s.name);
await prisma.source.delete({ where: { id: s.id } });
console.log("db smoke OK, tables:", (await prisma.$queryRaw<{ n: bigint }[]>`select count(*) n from information_schema.tables where table_schema='public'`)[0].n);
await prisma.$disconnect();
