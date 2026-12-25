"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { api, type CountrySummary, type Origin, type Overview } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Key } from "@/components/ui/badge";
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

const PARTS = [
  { key: "african_led", kind: "africa", tone: "bg-africa text-white" },
  { key: "mixed", kind: "mixed", tone: "bg-mixed text-foreground" },
  { key: "non_african", kind: "outside", tone: "bg-outside text-white" },
] as const;

/** One bar of who leads the studies, its three shares written in it. */
function LeadBar({ origin, label }: { origin: Origin | undefined; label: string }) {
  const t = useTranslations("home.answer");
  const f = useFormatter();
  const pct = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  return (
    <div className="grid grid-cols-[158px_minmax(0,1fr)] items-center gap-x-[18px] gap-y-1 max-sm:grid-cols-1">
      <p className="text-[17px] font-semibold leading-[1.25]">
        {label}
        <span className="block font-normal text-muted-foreground max-sm:ml-2 max-sm:inline">{origin ? t("nStudies", { n: origin.assessed }) : "\u00a0"}</span>
      </p>
      {origin ? (
        <p className="flex h-10 gap-[2px]">
          {PARTS.map((p) => {
            const v = origin[`${p.key}_pct`];
            return v > 0 ? (
              <span key={p.key} className={cn("flex min-w-0 items-center overflow-hidden pl-2.5 text-[17px] font-semibold tabular-nums", p.tone)} style={{ flex: `${v} 1 0%` }}>
                <span className="sr-only">{t(p.key)}: </span>
                {v >= 6 && pct(v)}
              </span>
            ) : null;
          })}
        </p>
      ) : (
        <Skeleton className="h-10 bg-land" />
      )}
    </div>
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
      <p className="min-h-[2.5em] text-pretty text-[23px] font-bold leading-[1.25] tracking-[-0.01em] max-sm:min-h-[3.75em] md:text-[25px]">
        {d ? t(d.origin_full ? "sentence" : "sentenceAll", { all: pct(d.origin.african_led_pct), full: pct(d.african_led_full_pct) }) : <span className="sr-only">{t("loading")}</span>}
      </p>
      <div className="mt-4 space-y-2.5">
        <LeadBar origin={d?.origin} label={t("all")} />
        {(!d || d.origin_full) && <LeadBar origin={d?.origin_full} label={t("full")} />}
      </div>
      <ul className="mt-3.5 flex flex-wrap gap-x-6 gap-y-1.5 text-[16px] text-ink-2">
        {PARTS.map((p) => (
          <li key={p.key} className="inline-flex items-center gap-2"><Key kind={p.kind} size="lg" />{t(p.key)}</li>
        ))}
      </ul>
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
