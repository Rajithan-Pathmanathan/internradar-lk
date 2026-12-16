import type { SourceAdapter } from "./types.ts";
import { dialog } from "./dialog.ts";
import { ifs } from "./ifs.ts";
import { ikman } from "./ikman.ts";
import { itpro } from "./itpro.ts";
import { internlk } from "./internlk.ts";
import { mitesp } from "./mitesp.ts";
import { nable } from "./nable.ts";
import { ncinga } from "./ncinga.ts";
import { pearson } from "./pearson.ts";
import { rooster } from "./rooster.ts";
import { topjobs } from "./topjobs.ts";
import { workday } from "./workday.ts";
import { wso2 } from "./wso2.ts";
import { xpressjobs } from "./xpressjobs.ts";

// One entry per scraped source. `name` must match the `sources` table (pnpm db:seed).
export const adapters: SourceAdapter[] = [
  workday({
    name: "Sysco LABS",
    company: "Sysco LABS",
    host: "wd5.myworkdaysite.com",
    tenant: "sysco",
    sites: ["syscocareers"],
    appliedFacets: { locations: ["b014cc62fe6601b8d666502cd5287f36"] }, // "Sysco LABS - Sri Lanka"
  }),
  workday({
    name: "LSEG",
    company: "LSEG",
    host: "lseg.wd3.myworkdayjobs.com",
    tenant: "lseg",
    sites: ["Careers", "Graduate_Careers"], // interns may be posted on the graduate site
    appliedFacets: { locationCountry: ["db69e062446c11de98360015c5e6daf6"] }, // Country = Sri Lanka
  }),
  xpressjobs,
  internlk,
  pearson,
  rooster,
  ikman,
  wso2,
  mitesp,
  nable,
  ncinga,
  ifs,
  itpro,
  dialog,
  topjobs,
];
