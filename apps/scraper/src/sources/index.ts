import type { SourceAdapter } from "./types.ts";
import { workday } from "./workday.ts";

// One entry per scraped source. `name` must match the `sources` table (pnpm db:seed).
export const adapters: SourceAdapter[] = [
  workday({
    name: "Sysco LABS",
    company: "Sysco LABS",
    host: "wd5.myworkdaysite.com",
    tenant: "sysco",
    site: "syscocareers",
    appliedFacets: { locations: ["b014cc62fe6601b8d666502cd5287f36"] }, // "Sysco LABS - Sri Lanka"
  }),
];
