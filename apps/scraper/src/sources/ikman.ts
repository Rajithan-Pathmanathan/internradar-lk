// ikman.lk — "IT and Network Industry" job category. robots.txt (User-agent: *) only disallows
// URLs with ?query=, sort=, filters= … ; plain category pages and ?page=N are allowed.
// Each page's HTML embeds `window.initialData = {...}` → serp.ads.data.ads[25] + paginationData.total.
import { politeFetch } from "../lib/http.ts";
import { categoryOf, roleTypeOf } from "../pipeline/normalize.ts";
import type { NormalizedJob, RawItem, SourceAdapter } from "./types.ts";

const NAME = "ikman.lk";
const BASE = "https://ikman.lk/en/ads/sri-lanka/it-and-network-industry-jobs";
const MAX_PAGES = 8; // ponytail: 91 ads = 4 pages on 2026-12-16; raise if the category grows

type IkmanAd = {
  id: string;
  slug: string;
  title: string;
  details?: string; // company name for job ads
  shopName?: string;
  location?: string;
  category?: { name: string };
  isJobAd?: { deadline?: string }; // also apply_via.phone_numbers → never stored
};
type InitialData = { serp: { ads: { data: { ads: IkmanAd[]; paginationData: { total: number; pageSize: number } } } } };

/** Whitelist: no phone numbers, no relative timestamps ("6 minutes") or bump-up flags. */
export const stableFields = (a: IkmanAd) => ({
  id: a.id,
  slug: a.slug,
  title: a.title,
  company: (a.details || a.shopName || "").trim(),
  location: a.location ?? "",
  category: a.category?.name ?? "",
  deadline: a.isJobAd?.deadline ?? null,
});

const adUrl = (slug: string) => `https://ikman.lk/en/ad/${slug}`;

/** Pulls the embedded JSON out of an ikman page. */
export function ikmanAds(html: string): { ads: IkmanAd[]; total: number; pageSize: number } {
  const m = html.match(/window\.initialData\s*=\s*(\{[\s\S]*?\})\s*<\/script>/);
  if (!m) throw new Error("ikman: window.initialData not found (page layout changed?)");
  const d = (JSON.parse(m[1]) as InitialData).serp.ads.data;
  return { ads: d.ads, total: d.paginationData.total, pageSize: d.paginationData.pageSize };
}

export const ikman: SourceAdapter = {
  name: NAME,

  async *fetch() {
    const seen = new Set<string>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { ads, total, pageSize } = ikmanAds(await politeFetch(page === 1 ? BASE : `${BASE}?page=${page}`, { source: NAME }));
      for (const ad of ads) {
        if (seen.has(ad.id)) continue; // bumped-up ads repeat across pages
        seen.add(ad.id);
        yield { rawId: ad.id, url: adUrl(ad.slug), payload: stableFields(ad) };
      }
      if (ads.length === 0 || page * pageSize >= total) break;
    }
  },

  parse: parseIkman,
};

export function parseIkman(item: RawItem): NormalizedJob | null {
  const a = item.payload as ReturnType<typeof stableFields>;
  if (!a?.title) return null;
  return {
    title: a.title.replace(/\s+/g, " ").trim(),
    company: a.company,
    category: categoryOf(a.title),
    roleType: roleTypeOf(a.title),
    location: a.location,
    workMode: "Unknown", // only on the ad page; not worth 90 extra requests
    postedDate: null, // list shows only "2 days" etc.
    closingDate: a.deadline,
    skills: [],
    source: NAME,
    applyUrl: adUrl(a.slug),
    sourceUrl: adUrl(a.slug),
    rawId: a.id,
  };
}
