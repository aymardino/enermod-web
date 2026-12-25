"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { api, type CountrySummary, type Overview } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AfricaMap } from "@/components/observatory/africa-map";
import { AFRICA_COUNTRIES, countryInfo } from "@/data/africa-countries";

/* The live parts of the home page, from the API: the size of the inventory and the map. The home
   shows what the inventory is; its analysis (shares, scores) is in the observatory. */

function useCountries() {
  return useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") }).data;
}

/** The three figures of the hero: studies, countries covered, tools. */
export function HomeFigures({ className }: { className?: string }) {
  const t = useTranslations("home.figures");
  const f = useFormatter();
  const d = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") }).data;
  const cells = [["studies", d?.n_studies], ["countries", d?.countries_covered], ["tools", d?.n_tools]] as const;
  return (
    <dl className={cn("grid max-w-[560px] grid-cols-3 border-y border-rule", className)}>
      {cells.map(([key, value], i) => (
        <div key={key} className={cn("flex flex-col-reverse py-5", i > 0 && "border-l border-rule pl-6 max-md:pl-4")}>
          <dt className="mt-1.5 text-md text-muted-foreground">{t(key)}</dt>
          <dd className="text-3xl font-bold leading-none tracking-[-0.02em] tabular-nums md:text-4xl">
            {value === undefined ? <span className="text-muted-foreground">–</span> : f.number(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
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
