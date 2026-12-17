"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { api, type CountrySummary, type Overview } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/misc";
import { AfricaMap } from "@/components/observatory/africa-map";
import { AFRICA_COUNTRIES, countryInfo } from "@/components/observatory/study-card";

/* The live parts of the home page: every figure comes from the API and updates with the
   inventory. The page itself (server) sets the static copy around them. */

function useOverview() {
  return useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") }).data;
}
function useCountries() {
  return useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") }).data;
}

/** The three figures of the hero: studies, countries covered, tools. */
export function HomeFigures({ className }: { className?: string }) {
  const t = useTranslations("home.figures");
  const f = useFormatter();
  const d = useOverview();
  const cells: [string, number | undefined][] = [
    [t("studies"), d?.n_studies],
    [t("countries"), d?.countries_covered],
    [t("tools"), d?.n_tools],
  ];
  return (
    <dl className={cn("grid max-w-[560px] grid-cols-3 border-y border-rule", className)}>
      {cells.map(([label, value], i) => (
        <div key={label} className={cn("flex flex-col-reverse py-5", i > 0 && "border-l border-rule pl-6 max-md:pl-4")}>
          <dt className="mt-1.5 text-[17px] text-muted-foreground">{label}</dt>
          <dd className="text-[44px] font-bold leading-none tracking-[-0.02em] tabular-nums max-md:text-[36px]">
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
    return <Skeleton className={cn("aspect-[520/590] w-full", className)} aria-busy="true" />;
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
