"use client";

import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { api, type CountrySummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AfricaMap } from "@/components/observatory/africa-map";
import { AFRICA_COUNTRIES, countryInfo } from "@/data/africa-countries";

/* The live part of the home page: the map, from the API. The home shows what the inventory is;
   its results are in the observatory. */

function useCountries() {
  return useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") }).data;
}

/** The map of the hero: studies per country on the pale green ground, each country a link to its page. */
export function HomeMap({ className }: { className?: string }) {
  const t = useTranslations("home");
  const tc = useTranslations("ui.chart");
  const locale = useLocale();
  const countries = useCountries();
  if (!countries) {
    // same height as the map and its legend, so the page does not move when they arrive
    return <div className={cn("aspect-[520/590] w-full", className)} aria-busy="true" />;
  }
  return (
    <div className={cn("on-hero min-w-0", className)}>
      <AfricaMap
        metric="studies"
        ramp="count"
        data={countries.map((x) => ({
          iso3: x.iso3,
          value: x.n_studies,
          label: AFRICA_COUNTRIES[x.iso_code] ? countryInfo(x.iso_code, locale).name : x.country_name,
          href: `/observatory/countries/${x.iso_code}`,
        }))}
        legendTitle={t("mapLegend")}
        formatValue={(v) => tc("nStudies", { n: v })}
        ariaLabel={t("mapAria")}
      />
    </div>
  );
}
