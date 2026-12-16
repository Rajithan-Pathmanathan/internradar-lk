// pnpm runs:last — the latest scrape run of every source: when, status, counts, first error line.
import { prisma } from "@internradar/db";

const sources = await prisma.source.findMany({
  orderBy: { id: "asc" },
  include: { runs: { orderBy: { startedAt: "desc" }, take: 1 } },
});
console.table(
  sources.map(({ name, enabled, runs: [run] }) => ({
    source: name,
    enabled,
    started: run?.startedAt.toLocaleString("en-GB", { timeZone: "Asia/Colombo" }) ?? "never",
    status: run?.status ?? "-",
    found: run?.itemsFound ?? 0,
    new: run?.itemsNew ?? 0,
    changed: run?.itemsChanged ?? 0,
    error: run?.error?.split("\n")[0].slice(0, 60) ?? "",
  })),
);
await prisma.$disconnect();
