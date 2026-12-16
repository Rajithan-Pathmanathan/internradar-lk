// Shared text helpers + TEMPORARY classification rules.
// ponytail: deliberately crude (title keywords only). Phase 4 replaces these with
// pipeline/classify.ts (scored keywords, location scope, tests). Keep the function names.
import type { Category, RoleType, WorkMode } from "@internradar/db";

/** HTML → plain text (good enough for keyword matching; not for display). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export function roleTypeOf(title: string): RoleType {
  if (/\bintern(ship)?s?\b/i.test(title)) return "Intern";
  if (/\btrainees?\b/i.test(title)) return "Trainee";
  return "Excluded";
}

const CATEGORY_WORDS: [Category, RegExp][] = [
  ["CybersecuritySOC", /\b(security|soc|siem|cyber|penetration|vapt|grc|iam)\b/i],
  ["SRE", /\b(sre|site reliability)\b/i],
  ["CloudDevOps", /\b(devops|cloud|aws|azure|gcp|kubernetes|platform engineer|devsecops)\b/i],
  ["SysAdmin", /\b(system administrator|sysadmin|systems? engineer|infrastructure|network|it support)\b/i],
];

export function categoryOf(title: string): Category {
  return CATEGORY_WORDS.find(([, re]) => re.test(title))?.[0] ?? "Other";
}

export function workModeOf(text: string): WorkMode {
  if (/\bhybrid\b/i.test(text)) return "Hybrid";
  if (/\b(fully remote|remote[- ]first|100% remote|work from home)\b/i.test(text)) return "Remote";
  if (/\b(on-?site|work from (the )?office)\b/i.test(text)) return "OnSite";
  return "Unknown";
}
