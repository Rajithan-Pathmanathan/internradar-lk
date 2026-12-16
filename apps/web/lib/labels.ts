// Display names for database enum values (one place for the whole UI).
import type { Category, RoleType, TrackStatus, WorkMode } from "@internradar/db";

export const CATEGORY: Record<Category, string> = {
  SysAdmin: "SysAdmin",
  CloudDevOps: "Cloud/DevOps",
  SRE: "SRE",
  CybersecuritySOC: "Cybersecurity/SOC",
  Other: "Other",
};
export const WORK_MODE: Record<WorkMode, string> = { OnSite: "On-site", Hybrid: "Hybrid", Remote: "Remote", Unknown: "Unknown" };
export const ROLE: Record<RoleType, string> = { Intern: "Intern", Trainee: "Trainee", Excluded: "Excluded" };
/** Order = the application pipeline. */
export const STATUS: Record<TrackStatus, string> = {
  Saved: "Saved",
  Applied: "Applied",
  Interviewing: "Interviewing",
  Rejected: "Rejected",
  Offer: "Offer",
};
