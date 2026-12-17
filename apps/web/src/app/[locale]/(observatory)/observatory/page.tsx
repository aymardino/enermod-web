"use client";

import { useMemo, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Download } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type CountrySummary, type Overview } from "@/lib/api";
import { useLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/misc";
import { AfricaMap } from "@/components/observatory/africa-map";
import { BREAKS, METRIC_RAMP, RAMPS, classCounts, classLabels, type Breaks } from "@/components/observatory/map-classes";
import { LegendKey, StepLegend } from "@/components/observatory/map-legend";
import { RowBars, YearBars } from "@/components/observatory/charts";
import { Block } from "@/components/observatory/page-head";
import { RankList, rankRows, SideField, SIDE_INPUT } from "@/components/observatory/rank-list";
import { AFRICA_COUNTRIES, countryInfo } from "@/components/observatory/study-card";

type Indicator = "studies" | "readiness" | "electrification";
const INDICATORS: Indicator[] = ["studies", "readiness", "electrification"];
const WRAP = "mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4";

const valueOf = (x: CountrySummary, ind: Indicator): number | null =>
  ind === "studies" ? x.n_studies : ind === "readiness" ? x.readiness_score : x.electrification_rate;

/** The observatory opens on the map: one indicator at a time, the ranking next to it, and the
 *  figures of the country that is picked. */
export default function ObservatoryPage() {
  const t = useTranslations("observatory.atlas");
  const c = useTranslations("common");
  const tc = useTranslations("ui.chart");
  const tm = useTranslations("ui.map");
  const label = useLabel();
  const locale = useLocale();
  const f = useFormatter();
  const ov = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") });
  const countries = useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") });
  const [ind, setInd] = useState<Indicator>("studies");
  const [pool, setPool] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const d = ov.data;
  const all = useMemo(() => countries.data ?? [], [countries.data]);

  const nameOf = (x: CountrySummary) => (AFRICA_COUNTRIES[x.iso_code] ? countryInfo(x.iso_code, locale).name : x.country_name);
  const fmt = (v: number) =>
    ind === "studies"
      ? tc("nStudies", { n: v })
      : ind === "readiness"
        ? t("outOf10", { value: f.number(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })
        : f.number(v / 100, { style: "percent", maximumFractionDigits: 1 });
  const short = (v: number) =>
    ind === "studies" ? f.number(v) : ind === "readiness" ? f.number(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : f.number(v / 100, { style: "percent", maximumFractionDigits: 1 });

  // the selection: the countries of the chosen power pool, ranked on the indicator
  const members = useMemo(() => all.filter((x) => !pool || x.power_pool === pool), [all, pool]);
  const ranked = useMemo(
    () => rankRows(members.map((x) => ({ key: x.iso3, name: AFRICA_COUNTRIES[x.iso_code] ? countryInfo(x.iso_code, locale).name : x.country_name, value: valueOf(x, ind) })), locale),
    [members, ind, locale],
  );
  const muted = useMemo(() => new Set(pool ? all.filter((x) => x.power_pool !== pool).map((x) => x.iso3) : []), [all, pool]);
  const picked = sel ? all.find((x) => x.iso3 === sel) : undefined;
  const pickedRank = sel ? ranked.find((r) => r.key === sel) : undefined;
  const choosePool = (code: string) => {
    setPool(code);
    // a country outside the new selection is no longer shown as picked
    if (sel && code && all.find((x) => x.iso3 === sel)?.power_pool !== code) setSel(null);
  };

  const breaks = BREAKS[ind] as Breaks;
  const ramp = RAMPS[METRIC_RAMP[ind]];
  const values = members.map((x) => valueOf(x, ind));
  const numbers = values.filter((v): v is number => v !== null);
  const hasNull = values.some((v) => v === null);

  return (
    <div className={WRAP}>
      <div className="grid grid-cols-[330px_minmax(0,1fr)] gap-x-12 gap-y-8 pt-9 max-lg:grid-cols-1 max-md:pt-6">
        <aside className="min-w-0">
          <h1 className="text-balance text-[36px] font-bold leading-[1.12] tracking-[-0.02em]">{t("title")}</h1>
          <p className="mt-2.5 text-[18px] leading-[1.45] text-ink-2">
            {d ? t("summary", { studies: d.n_studies, countries: d.countries_covered, tools: d.n_tools }) : " "}
          </p>

          <fieldset className="mt-7 border-t-2 border-foreground pt-3.5">
            <legend className="float-left mb-2 w-full text-[16px] font-bold">{t("indicator")}</legend>
            <div className="clear-both space-y-1">
              {INDICATORS.map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1 text-[17.5px]">
                  <input type="radio" name="indicator" value={k} checked={ind === k} onChange={() => setInd(k)} className="size-[18px] accent-primary" />
                  {t(`ind.${k}`)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-6">
            {countries.data ? (
              <>
                <StepLegend
                  title={t(`legend.${ind}`)}
                  colors={ramp}
                  labels={classLabels(breaks, { locale, metric: ind, min: numbers.length ? Math.min(...numbers) : undefined })}
                  counts={classCounts(values, breaks)}
                />
                <div className="mt-3 flex flex-col gap-2">
                  {hasNull && <LegendKey kind="nodata" label={t("notRanked")} />}
                  {pool && <LegendKey kind="zero" label={tm("outsideSelection")} />}
                </div>
                <p className="mt-3 text-[15.5px] leading-[1.45] text-muted-foreground">{t(`note.${ind}`)}</p>
              </>
            ) : (
              <Skeleton className="h-[120px] w-full" />
            )}
          </div>

          <SideField label={t("pool")} htmlFor="atlas-pool" className="mt-7">
            <select id="atlas-pool" value={pool} onChange={(e) => choosePool(e.target.value)} className={SIDE_INPUT}>
              <option value="">{t("allPools")}</option>
              {(d?.pools ?? []).map((p) => (
                <option key={p.code} value={p.code}>{p.code} · {p.name}</option>
              ))}
            </select>
          </SideField>

          <SideField label={t("ranking")} htmlFor="atlas-search" className="mt-7">
            <input id="atlas-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} className={SIDE_INPUT} />
          </SideField>
          {countries.data ? (
            <RankList rows={ranked} query={q} selected={sel} onSelect={setSel} format={short} empty={t("noMatch")} none="–" className="mt-2 max-h-[420px]" />
          ) : (
            <Skeleton className="mt-2 h-[420px] w-full" />
          )}
          <p className="mt-2.5 text-[15.5px] leading-[1.45] text-muted-foreground">{t("rankNote")}</p>
        </aside>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_300px] items-start gap-x-10 gap-y-8 max-xl:grid-cols-1">
          <div className="min-w-0">
            {countries.data ? (
              <AfricaMap
                className="max-w-[780px]"
                metric={ind}
                data={all.map((x) => ({ iso3: x.iso3, value: valueOf(x, ind), label: nameOf(x) }))}
                emptyLabel={t("notRanked")}
                formatValue={fmt}
                legend={false}
                muted={muted}
                selected={sel}
                onSelect={(iso3) => setSel((cur) => (cur === iso3 ? null : iso3))}
                ariaLabel={t("mapAria", { indicator: t(`ind.${ind}`) })}
              />
            ) : (
              <Skeleton className="aspect-[520/590] w-full max-w-[780px]" />
            )}
          </div>

          <section aria-live="polite" className="min-w-0 border-t-2 border-foreground pt-4 xl:sticky xl:top-[96px]">
            {picked ? (
              <>
                <p className="text-[15.5px] text-muted-foreground">{[label("region", picked.region), picked.power_pool].filter(Boolean).join(" · ")}</p>
                <h2 className="mt-1 text-[30px] font-bold leading-[1.15] tracking-[-0.015em]">{nameOf(picked)}</h2>
                {pickedRank?.rank != null && (
                  <p className="mt-1.5 text-[17px] text-ink-2">
                    {t(`ind.${ind}`)} : {t("rankOf", { rank: pickedRank.rank, n: ranked.filter((r) => r.rank !== null).length })}
                  </p>
                )}
                <dl className="mt-4 border-t border-border">
                  {(
                    [
                      [t("fig.studies"), f.number(picked.n_studies)],
                      [t("fig.tools"), f.number(picked.n_tools)],
                      [
                        t("fig.readiness"),
                        picked.readiness_score === null
                          ? t("notRanked")
                          : t("outOf10", { value: f.number(picked.readiness_score, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }),
                      ],
                      [
                        t("fig.electrification"),
                        `${f.number(picked.electrification_rate / 100, { style: "percent", maximumFractionDigits: 1 })}${picked.electrification_year ? ` (${t("wdi", { year: String(picked.electrification_year) })})` : ""}`,
                      ],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-4 border-b border-border py-2.5">
                      <dt className="text-[17px] text-ink-2">{k}</dt>
                      <dd className="text-right text-[18px] font-semibold tabular-nums">{v}</dd>
                    </div>
                  ))}
                </dl>
                <Link
                  href={`/observatory/countries/${picked.iso_code}`}
                  className="mt-5 inline-flex h-[46px] items-center gap-2 bg-primary px-5 text-[17.5px] font-semibold text-primary-foreground no-underline hover:bg-brand-800"
                >
                  {t("open")}
                  <ArrowRight aria-hidden="true" className="size-[18px]" />
                </Link>
              </>
            ) : (
              <p className="text-[17.5px] leading-[1.5] text-ink-2">{t("pick")}</p>
            )}
          </section>
        </div>
      </div>

      <div className="mt-16 grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-12 max-lg:grid-cols-1">
        <Block title={t("byYear")} description={t("byYearDesc")}>
          {d ? (
            <YearBars rows={d.by_year} stacked height={340} years={[d.year_min, d.year_max]} labels={{ studies: c("studies"), full: c("full"), light: c("light") }} ariaLabel={t("byYear")} />
          ) : (
            <Skeleton className="h-[340px] w-full" />
          )}
        </Block>
        <Block
          title={t("topTools")}
          description={t("topToolsDesc")}
          actions={
            <Link href="/observatory/tools" className="text-[16.5px] text-foreground underline decoration-link decoration-1 underline-offset-4 hover:text-link">
              {t("allTools")}
            </Link>
          }
        >
          {d ? (
            <RowBars ariaLabel={t("topTools")} rows={d.top_tools.map((x) => ({ label: x.tool, value: x.studies, href: `/observatory/tools/${encodeURIComponent(x.tool)}` }))} />
          ) : (
            <Skeleton className="h-[380px] w-full" />
          )}
        </Block>
      </div>

      <p className={cn("mt-10 border-t border-border pt-4 text-[16.5px]")}>
        <a href={api.url("/export/countries.csv")} className="inline-flex items-center gap-2 text-foreground underline decoration-link decoration-1 underline-offset-4 hover:text-link">
          <Download aria-hidden="true" className="size-4" strokeWidth={1.6} />
          {t("csv")}
        </a>
      </p>
    </div>
  );
}
