import NAMES from "@/data/region-names.json";
import { AFRICA_COUNTRIES } from "@/data/africa-countries";

const REGIONS = NAMES as unknown as Record<string, [en: string, fr: string]>;

/** Name of a country (ISO2) in the visitor's language: the inventory's own list for Africa, the
 *  names of src/data/region-names.json elsewhere (scripts/build-region-names.mjs), which are the same
 *  on the server and in every browser. */
export function regionName(iso2: string, locale: string, fallback = iso2): string {
  const code = iso2.trim().toUpperCase();
  const own = AFRICA_COUNTRIES[code];
  if (own) return locale === "fr" ? own.fr : own.en;
  return REGIONS[code]?.[locale === "fr" ? 1 : 0] ?? fallback;
}
