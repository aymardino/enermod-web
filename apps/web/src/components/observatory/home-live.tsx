"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { api, type CountrySummary, type Overview } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AfricaMap } from "@/components/observatory/africa-map";
import { LeadBars } from "@/components/observatory/lead-bars";
import { AFRICA_COUNTRIES, countryInfo } from "@/data/africa-countries";

/* The live parts of the home page: every figure comes from the API and updates with the
   inventory. The page itself (server) sets the static copy around them. */

function useOverview() {
  return useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") }).data;
}
function useCountries() {
  return useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") }).data;
}

/** The introduction, with the size of the inventory in the sentence. */
export function HomeLede({ className }: { className?: string }) {
  const t = useTranslations("home");
  const d = useOverview();
  return (
    <p className={className}>
      {d ? t("ledeFigures", { studies: d.n_studies, countries: d.countries_covered, tools: d.n_tools }) : t("lede")}
    </p>
  );
}

/** The answer to the title's question: one sentence, then who leads the studies as two bars, for
 *  every study and for those that model the whole energy system. The two shares differ a lot, so
 *  they are always shown together. */
export function HomeAnswer({ className }: { className?: string }) {
  const t = useTranslations("home.answer");
  const f = useFormatter();
  const d = useOverview();
  const pct = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  return (
    <div className={cn("max-w-[660px] border-t-2 border-foreground pt-4", className)}>
      {/* the height is kept while the figures load, so nothing below moves */}
      <p className="min-h-[2.5em] text-pretty text-xl font-bold leading-[1.25] tracking-[-0.01em] max-sm:min-h-[3.75em]">
        {d ? t(d.origin_full ? "sentence" : "sentenceAll", { all: pct(d.origin.african_led_pct), full: pct(d.african_led_full_pct) }) : <span className="sr-only">{t("loading")}</span>}
      </p>
      <LeadBars
        className="mt-4"
        rows={[{ label: t("all"), origin: d?.origin }, ...(!d || d.origin_full ? [{ label: t("full"), origin: d?.origin_full }] : [])]}
      />
    </div>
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
        africaOnly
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
