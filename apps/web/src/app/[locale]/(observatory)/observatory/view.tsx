"use client";

import { useMemo, useRef, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, Download } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useAddress } from "@/lib/address";
import { api, type CountrySummary, type Facets, type Overview } from "@/lib/api";
import { useLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { AfricaMap } from "@/components/observatory/africa-map";
import { BREAKS, METRIC_RAMP, RAMPS, classCounts, classLabels, type Breaks } from "@/components/observatory/map-classes";
import { LegendKey, StepLegend } from "@/components/observatory/map-legend";
import { RowBars, YearBars } from "@/components/observatory/charts";
import { Block } from "@/components/observatory/page-head";
import { RankList, rankRows, revealPicked, SideField } from "@/components/observatory/rank-list";
import { ScopeHelp } from "@/components/observatory/scope-help";
import { AFRICA_COUNTRIES, countryInfo } from "@/data/africa-countries";

type Indicator = "studies" | "readiness" | "electrification";
const INDICATORS: Indicator[] = ["studies", "readiness", "electrification"];
/** The filters on the studies counted, with the order of their values. */
const FILTERS = { level: ["full", "light"], scale: ["subnational", "national", "regional", "continental"] } as const;

/** The value of a country: `kept` holds its number of studies when filters are in force. */
const valueOf = (x: CountrySummary, ind: Indicator, kept?: Map<string, number>): number | null =>
  ind === "studies" ? (kept ? (kept.get(x.iso_code) ?? 0) : x.n_studies) : ind === "readiness" ? x.readiness_score : x.electrification_rate;

/** The most used of the tools counted beside the filters: ten, and those that equal the tenth. */
function topOf(tools: Facets["tools"]) {
  const used = tools.filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
  return used.filter((x) => x.n >= (used[9] ?? used[used.length - 1]).n).map((x) => ({ tool: x.value, studies: x.n }));
}

/** The observatory opens on the map: one indicator at a time, the figures of the country that is
 *  picked, and the ranking. The number of studies can be narrowed to a model scope and a scale: the
 *  map, the ranking and the charts then count those studies only. Every choice is kept in the address.
 *
 *  One column up to 1024px, in reading order: title, indicator, map, legend, country, pool, ranking,
 *  charts. From 1024px the controls and the ranking stand on the left and the map takes the rest;
 *  from 1280px the country's figures sit in the empty ocean of the map; from 1536px the ranking has
 *  its own column on the right. */
export default function MapView() {
  const t = useTranslations("observatory.atlas");
  const c = useTranslations("common");
  const tc = useTranslations("ui.chart");
  const tm = useTranslations("ui.map");
  const label = useLabel();
  const locale = useLocale();
  const f = useFormatter();
  const ov = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") });
  const countries = useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") });
  const [address, setAddress] = useAddress();
  const [q, setQ] = useState("");
  const cardRef = useRef<HTMLElement>(null);
  const d = ov.data;
  const all = useMemo(() => countries.data ?? [], [countries.data]);
  const ind = INDICATORS.find((k) => k === address.get("indicator")) ?? "studies";
  const pool = address.get("pool") ?? "";
  const level = ind === "studies" ? FILTERS.level.find((k) => k === address.get("level")) : undefined;
  const scale = ind === "studies" ? FILTERS.scale.find((k) => k === address.get("scale")) : undefined;
  const filtered = Boolean(level || scale);
  const query = filtered ? `?${new URLSearchParams({ ...(level && { level }), ...(scale && { scale }) })}` : "";
  const facets = useQuery<Facets>({ queryKey: ["facets", query], queryFn: () => api.get(`/studies/facets${query}`), enabled: ind === "studies", placeholderData: keepPreviousData }).data;
  const kept = useMemo(() => (filtered && facets ? new Map(facets.countries.map((x) => [x.value, x.n])) : undefined), [filtered, facets]);
  const ready = Boolean(countries.data) && (!filtered || kept !== undefined);
  // each count is read with the fixed classes made for its order of size
  const metric = ind !== "studies" || !filtered ? ind : scale ? "toolStudies" : level!;
  const picked = all.find((x) => x.iso_code === address.get("country"));

  const nameOf = (x: CountrySummary) => (AFRICA_COUNTRIES[x.iso_code] ? countryInfo(x.iso_code, locale).name : x.country_name);
  const one = (v: number) => f.number(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const share = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 1 });
  const short = (v: number) => (ind === "studies" ? f.number(v) : ind === "readiness" ? one(v) : share(v));
  const long = (v: number) => (ind === "studies" ? tc("nStudies", { n: v }) : ind === "readiness" ? t("outOf10", { value: one(v) }) : share(v));

  // the selection: the countries of the chosen power pool, ranked on the indicator
  const members = useMemo(() => all.filter((x) => !pool || x.power_pool === pool), [all, pool]);
  const ranked = useMemo(
    () => rankRows(members.map((x) => ({ key: x.iso3, name: AFRICA_COUNTRIES[x.iso_code] ? countryInfo(x.iso_code, locale).name : x.country_name, value: valueOf(x, ind, kept) })), locale),
    [members, ind, kept, locale],
  );
  const muted = useMemo(
    () => new Set(all.filter((x) => (pool && x.power_pool !== pool) || (kept && valueOf(x, "studies", kept) === 0)).map((x) => x.iso3)),
    [all, pool, kept],
  );
  const rank = picked ? ranked.find((r) => r.key === picked.iso3)?.rank : undefined;
  const pick = (iso3: string | null) => setAddress({ country: iso3 === picked?.iso3 ? null : all.find((x) => x.iso3 === iso3)?.iso_code });
  // a country outside the new selection is no longer shown as picked
  const choosePool = (code: string) => setAddress({ pool: code, ...(code && picked && picked.power_pool !== code ? { country: null } : {}) });

  const breaks = BREAKS[metric] as Breaks;
  // a country with no study left by the filters is plain land, outside the classes
  const values = members.map((x) => valueOf(x, ind, kept)).filter((v) => !kept || v !== 0);
  const zero = [pool && tm("outsideSelection"), values.length < members.length && t("noStudy")].filter(Boolean).join(" · ");
  const numbers = values.filter((v): v is number => v !== null);
  const legend = (
    <>
      <StepLegend
        title={t(`legend.${ind}`)}
        colors={RAMPS[METRIC_RAMP[ind]]}
        labels={classLabels(breaks, { locale, metric, min: numbers.length ? Math.min(...numbers) : undefined })}
        counts={classCounts(values, breaks)}
      />
      {(values.includes(null) || zero) && (
        <div className="mt-3 flex flex-col gap-2">
          {values.includes(null) && <LegendKey kind="nodata" label={t("notRanked")} />}
          {zero && <LegendKey kind="zero" label={zero} />}
        </div>
      )}
      {/* the plate is too narrow on a phone to name the islands */}
      <div className="mt-3 sm:hidden"><LegendKey kind="island" label={tm("islands")} color={RAMPS[METRIC_RAMP[ind]][1]} /></div>
      <p className="mt-3 text-sm text-muted-foreground">{t(`note.${ind}`)}</p>
    </>
  );

  const figures = picked && [
    kept
      ? { key: "studies", term: t("fig.studiesKept"), value: t("fig.keptOf", { n: valueOf(picked, "studies", kept) ?? 0, all: picked.n_studies }) }
      : { key: "studies", term: t("fig.studies"), value: f.number(picked.n_studies) },
    { key: "tools", term: t("fig.tools"), value: f.number(picked.n_tools) },
    { key: "readiness", term: t("fig.readiness"), value: picked.readiness_score === null ? t("notRanked") : t("outOf10", { value: one(picked.readiness_score) }) },
    { key: "electrification", term: picked.electrification_year ? t("fig.electrificationIn", { year: String(picked.electrification_year) }) : t("fig.electrification"), value: share(picked.electrification_rate) },
  ];

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-9 pt-9 max-md:pt-6 lg:grid-cols-[330px_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-12 2xl:grid-cols-[300px_minmax(0,1fr)_280px] 2xl:grid-rows-[auto_1fr] 2xl:gap-x-10">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <h1 className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.02em]">{t("title")}</h1>
          <p className="mt-2.5 text-base leading-[1.45] text-ink-2">
            {d ? t("summary", { studies: d.n_studies, countries: d.countries_covered, tools: d.n_tools }) : " "}
          </p>
          <div className="mt-5 flex items-center gap-4 lg:hidden">
            <label htmlFor="atlas-indicator" className="text-md font-semibold">{t("indicator")}</label>
            <NativeSelect id="atlas-indicator" value={ind} onChange={(e) => setAddress({ indicator: e.target.value === "studies" ? null : e.target.value })} className="flex-1 sm:max-w-[320px]">
              {INDICATORS.map((k) => <option key={k} value={k}>{t(`ind.${k}`)}</option>)}
            </NativeSelect>
          </div>
          <fieldset className="mt-7 border-t-2 border-foreground pt-3.5 max-lg:hidden">
            <legend className="float-left mb-2 w-full text-sm font-bold">{t("indicator")}</legend>
            <div className="clear-both space-y-1">
              {INDICATORS.map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1 text-base">
                  <input type="radio" name="indicator" value={k} checked={ind === k} onChange={() => setAddress({ indicator: k === "studies" ? null : k })} className="size-[18px] accent-primary" />
                  {t(`ind.${k}`)}
                </label>
              ))}
            </div>
          </fieldset>
          {ind === "studies" && (
            <div className="mt-5 lg:mt-6 lg:border-t-2 lg:border-foreground lg:pt-3.5" role="group" aria-label={t("filter.title")}>
              <p className="mb-2 text-sm font-bold max-lg:hidden">{t("filter.title")}</p>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
                {(["level", "scale"] as const).map((k) => (
                  <div key={k} className="contents">
                    <label htmlFor={`atlas-${k}`} className="text-md font-semibold">{t(`filter.${k}`)}</label>
                    <NativeSelect id={`atlas-${k}`} value={(k === "level" ? level : scale) ?? ""} onChange={(e) => setAddress({ [k]: e.target.value })}>
                      <option value="">{t(`filter.all.${k}`)}</option>
                      {FILTERS[k].map((v) => {
                        // the choice made shows no count: the line below gives it
                        const n = facets?.[k].find((x) => x.value === v)?.n;
                        return <option key={v} value={v}>{k === "level" ? t(`filter.is.${v}`) : label(k, v)}{n === undefined || v === level || v === scale ? "" : ` (${f.number(n)})`}</option>;
                      })}
                    </NativeSelect>
                  </div>
                ))}
              </div>
              <ScopeHelp className="mt-3" />
              {kept && facets && (
                <p className="mt-3 text-md text-ink-2" aria-live="polite">
                  {t("filter.count", { n: facets.total ?? 0, all: facets.inventory ?? 0 })}{" "}
                  <Link href={`/observatory/studies${query}`} className="link whitespace-nowrap">{t("filter.see")}</Link>
                  {" · "}
                  <button type="button" onClick={() => setAddress({ level: null, scale: null })} className="link whitespace-nowrap">{t("filter.clear")}</button>
                </p>
              )}
            </div>
          )}
          <div className="mt-6 max-lg:hidden">{ready ? legend : <Skeleton className="h-[120px] w-full" />}</div>
        </div>

        {/* the map is as tall as the window allows, and never so small that the figures no longer fit in its ocean */}
        <div className="relative min-w-0 max-lg:-mt-3 lg:col-start-2 lg:self-start lg:row-span-3 lg:row-start-1 lg:max-w-[max(806px,calc((100svh-176px)*1.16))] 2xl:row-span-2">
          {ready ? (
            <AfricaMap
              listed
              metric={metric}
              data={all.map((x) => ({ iso3: x.iso3, value: valueOf(x, ind, kept), label: nameOf(x) }))}
              emptyLabel={t("notRanked")}
              formatValue={long}
              legend={false}
              muted={muted}
              selected={picked?.iso3 ?? null}
              onSelect={pick}
              ariaLabel={t("mapAria", { indicator: t(`ind.${ind}`) })}
            />
          ) : (
            <Skeleton className="aspect-[520/448] w-full" />
          )}
          <div className="mt-4 lg:hidden">{ready ? legend : <Skeleton className="h-[120px] w-full" />}</div>

          <section ref={cardRef} aria-live="polite" className="mt-7 min-w-0 border-t-2 border-foreground bg-background pt-3 xl:absolute xl:bottom-0 xl:left-0 xl:mt-0 xl:w-[316px]">
            {picked && figures ? (
              <div className="grid gap-x-10 sm:max-xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">{[label("region", picked.region), picked.power_pool].filter(Boolean).join(" · ")}</p>
                  <h2 className="mt-0.5 text-xl font-bold leading-[1.2] tracking-[-0.01em]">{nameOf(picked)}</h2>
                </div>
                <dl className="mt-2.5 border-t border-border sm:max-xl:row-span-2 sm:max-xl:mt-0">
                  {figures.map((x) => (
                    <div key={x.key} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border py-1.5 max-xl:py-2">
                      <dt className="text-md text-ink-2">{x.term}</dt>
                      <dd className="ml-auto text-right text-md tabular-nums">
                        <b className="font-semibold">{x.value}</b>
                        {x.key === ind && rank != null && <span className="text-muted-foreground"> ({t("rankShort", { rank, n: ranked.filter((r) => r.rank !== null).length })})</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3.5">
                  <Button asChild size="sm" className="max-xl:h-11 max-xl:text-md">
                    <Link href={`/observatory/countries/${picked.iso_code}`}>{t("open")}<ArrowRight aria-hidden="true" /></Link>
                  </Button>
                </p>
              </div>
            ) : (
              <p className="text-md text-ink-2">{t("pick")}</p>
            )}
          </section>
        </div>

        <SideField label={t("pool")} htmlFor="atlas-pool" className="lg:col-start-1 lg:row-start-2">
          <NativeSelect id="atlas-pool" value={pool} onChange={(e) => choosePool(e.target.value)}>
            <option value="">{t("allPools")}</option>
            {(d?.pools ?? []).map((p) => <option key={p.code} value={p.code}>{p.code} · {p.name}</option>)}
          </NativeSelect>
        </SideField>

        <SideField label={t("ranking")} htmlFor="atlas-search" className="flex min-w-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-3 2xl:col-start-3 2xl:row-span-2 2xl:row-start-1">
          <Input id="atlas-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} />
          {ready ? (
            <RankList
              rows={ranked}
              query={q}
              selected={picked?.iso3 ?? null}
              onSelect={(iso3) => { pick(iso3); revealPicked(cardRef); }}
              format={short}
              label={t("ranking")}
              empty={t("noMatch")}
              none="–"
              className="mt-2 max-lg:max-h-[420px] lg:min-h-[420px] lg:shrink lg:grow lg:basis-0"
            />
          ) : (
            <Skeleton className="mt-2 h-[420px] w-full" />
          )}
          <p className="mt-2.5 text-sm text-muted-foreground">{t("rankNote")}</p>
        </SideField>

        <div className="contents 2xl:col-span-3 2xl:row-start-3 2xl:mt-5 2xl:grid 2xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] 2xl:gap-12">
          <Block title={t("byYear")} description={filtered ? t("filter.charts") : t("byYearDesc")} className="lg:col-start-2 lg:row-start-4 2xl:col-auto 2xl:row-auto">
            {d && (!filtered || facets?.by_year) ? (
              <YearBars rows={(filtered && facets?.by_year) || d.by_year} stacked height={340} years={[d.year_min, d.year_max]} labels={{ studies: c("studies"), full: c("full"), light: c("light") }} ariaLabel={t("byYear")} />
            ) : (
              <Skeleton className="h-[340px] w-full" />
            )}
          </Block>
          <Block
            title={t("topTools")}
            description={t(filtered ? "filter.charts" : "topToolsDesc")}
            actions={<Link href="/observatory/tools" className="link text-md">{t("allTools")}</Link>}
            className="lg:col-span-2 lg:row-start-5 lg:mt-5 2xl:col-auto 2xl:row-auto 2xl:mt-0"
          >
            {d && ready ? (
              <RowBars ariaLabel={t("topTools")} rows={(filtered && facets ? topOf(facets.tools) : d.top_tools).map((x) => ({ label: x.tool, value: x.studies, href: `/observatory/tools/${encodeURIComponent(x.tool)}` }))} />
            ) : (
              <Skeleton className="h-[380px] w-full" />
            )}
          </Block>
        </div>
      </div>

      <p className={cn("mt-10 border-t border-border pt-4 text-md")}>
        <a href={api.url("/export/countries.csv")} className="link inline-flex items-center gap-2">
          <Download aria-hidden="true" className="size-4" strokeWidth={1.6} />
          {t("csv")}
        </a>
      </p>
    </div>
  );
}
