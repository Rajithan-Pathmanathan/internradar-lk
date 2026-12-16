// Dialog Axiata — dialog.lk/careers links to a MiHCM portal (hcmcloud.dialog.lk, no robots.txt).
// The portal link carries a token (?q=…) that may change, so each run reads it from dialog.lk/careers first.
// The portal page is server-rendered: every vacancy is a .hcm-jpp-job (data-rrf-code = id) with name,
// company ("Dialog Axiata PLC" or "Interns"), office location, closing date dd/mm/yyyy and the full
// description in a hidden input. Node fetch gets 200 on both hosts (2026-12-16). 2 requests per run.
import * as cheerio from "cheerio";
import { politeFetch } from "../lib/http.ts";
import { categoryOf, htmlToText, roleTypeOf, workModeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "Dialog Axiata";

export function dialogPortalUrl(careersHtml: string): string {
  const m = careersHtml.match(/https?:\/\/hcmcloud\.dialog\.lk\/CareerPortal\/Careers\?q=[^"'<\s]+/);
  if (!m) throw new Error("Dialog: MiHCM portal link not found on dialog.lk/careers");
  return m[0].replace(/&amp;/g, "&");
}

export type DialogJob = { code: string; title: string; company: string; office: string; closing: string; description: string; url: string };

export function dialogJobs(html: string, portalUrl: string): DialogJob[] {
  const $ = cheerio.load(html);
  return $(".hcm-jpp-job[data-rrf-code]")
    .toArray()
    .map((el) => {
      const job = $(el);
      const code = job.attr("data-rrf-code") ?? "";
      return {
        code,
        title: job.find(".hcm-jpp-name").text().replace(/\s+/g, " ").trim(),
        company: job.find(".hcm-jpp-company").text().trim(),
        office: job.find(".hcm-jpp-location").text().replace(/\s+/g, " ").trim(),
        closing: job.find(".hcm-jpp-closing_date span").last().text().trim(), // dd/mm/yyyy
        description: htmlToText(job.find("#hcm-jpp-description").attr("value") ?? ""),
        url: `${portalUrl}#vacant-${code}`,
      };
    })
    .filter((j) => j.code && j.title);
}

export const dialog: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const portal = dialogPortalUrl(await politeFetch("https://www.dialog.lk/careers", { source: NAME }));
    for (const j of dialogJobs(await politeFetch(portal, { source: NAME }), portal)) {
      // the portal token is not part of the job: keep the hash stable if only the token changes
      yield { rawId: j.code, url: j.url, payload: { ...j, url: undefined } };
    }
  },

  parse: parseDialog,
};

/** "31/12/2026" → "2026-12-31" */
export const dmyToIso = (s: string) => s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)?.slice(1).reverse().join("-") ?? null;

export function parseDialog(item: RawItem): NormalizedJob | null {
  const j = item.payload as DialogJob;
  if (!j?.title) return null;
  const roleType = roleTypeOf(j.title);
  return {
    title: j.title,
    company: "Dialog Axiata",
    category: categoryOf(j.title),
    roleType: roleType === "Excluded" && j.company === "Interns" ? "Intern" : roleType,
    location: j.office ? `Colombo (${j.office})` : "Colombo", // all offices listed are Colombo head-office buildings
    workMode: workModeOf(j.description),
    postedDate: null,
    closingDate: dmyToIso(j.closing),
    skills: [],
    source: NAME,
    applyUrl: item.url,
    sourceUrl: item.url,
    rawId: j.code,
  };
}
