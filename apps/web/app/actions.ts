"use server";
// Status tracking: one UserTracking row per job. Empty status = stop tracking.
import { prisma, type TrackStatus } from "@internradar/db";
import { refresh } from "next/cache";
import { STATUS } from "@/lib/labels";

export async function saveTracking(jobId: number, form: FormData) {
  const raw = String(form.get("status") ?? "");
  const notes = String(form.get("notes") ?? "").trim() || null;
  if (!raw) {
    await prisma.userTracking.deleteMany({ where: { jobId } });
    return refresh();
  }
  if (!(raw in STATUS)) throw new Error(`Unknown status: ${raw}`); // form input is untrusted
  const status = raw as TrackStatus;
  const before = await prisma.userTracking.findUnique({ where: { jobId } });
  const appliedAt = status === "Applied" && !before?.appliedAt ? new Date() : before?.appliedAt ?? null;
  await prisma.userTracking.upsert({
    where: { jobId },
    create: { jobId, status, notes, appliedAt },
    update: { status, notes, appliedAt },
  });
  refresh();
}
