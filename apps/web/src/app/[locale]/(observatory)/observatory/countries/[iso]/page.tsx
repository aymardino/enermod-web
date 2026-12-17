"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { api, ApiError, type CountryDetail, type CountrySummary, type StudyCard } from "@/lib/api";
import { useLabel } from "@/lib/labels";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { Key, type KeyKind } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { TabCount, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CoverageBars, OriginBar, RowBars, YearBars } from "@/components/observatory/charts";
import { CountryMap } from "@/components/observatory/country-map";
import { Block } from "@/components/observatory/page-head";
import { SIDE_INPUT } from "@/components/observatory/rank-list";
import { AFRICA_COUNTRIES, countryInfo } from "@/components/observatory/study-card";
import { WorldOriginMap, type OriginRow } from "@/components/observatory/world-map";

const WRAP = "mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4";
const NOTE = "text-[14.5px] leading-[1.45] text-muted-foreground";
const TEXT_LINK = "text-foreground underline decoration-link decoration-1 underline-offset-4 hover:text-link";
/** Studies shown at first in the Studies tab, and added by each "show more". */
const STEP = 12;
/** Order of the scales in the filter: from the smallest territory to the largest. */
const SCALE_ORDER = ["subnational", "national", "regional", "continental", "global"];
const LEAD: Record<string, { kind: KeyKind; label: "african_led" | "mixed" | "non_african" }> = {
  yes: { kind: "africa", label: "african_led" },
  partial: { kind: "mixed", label: "mixed" },
  no: { kind: "outside", label: "non_african" },
};

/** The studies of the country as a CSV file, built in the browser from the list on the page. */
function downloadCsv(studies: StudyCard[], filename: string) {
  const cols = ["study_id", "title", "authors", "year", "tools", "scale", "level", "african_led", "link"];
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    cols.join(","),
    ...studies.map((s) => [s.study_id, s.title, s.authors, s.year ?? "", s.tools.join("; "), s.scale, s.level, s.local_ownership, s.link].map(cell).join(",")),
  ];
  const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** A country: its map, then five tabs (overview, studies, tools, who models it, context). */
export default function CountryPage() {
  const { iso } = useParams<{ iso: string }>();
  const t = useTranslations("observatory.country");
  const ta = useTranslations("observatory.authors");
  const c = useTranslations("common");
  const label = useLabel();
  const locale = useLocale();
  const f = useFormatter();
  const router = useRouter();
  const { data: d, error, isLoading } = useQuery<CountryDetail>({ queryKey: ["country", iso], queryFn: () => api.get(`/countries/${iso}`), retry: false });
  const countries = useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") });
  const [tab, setTab] = useState("overview");
  // the filters of the lists belong to one country: they start again when the country changes
  const [list, setList] = useState({ iso, scale: "", shown: STEP, once: false });
  const view = list.iso === iso ? list : { iso, scale: "", shown: STEP, once: false };
  useEffect(() => {
    if (d) track("country_view", d.iso_code);
  }, [d]);

  const others = useMemo(
    () =>
      (countries.data ?? [])
        .map((x) => ({ iso: x.iso_code, name: AFRICA_COUNTRIES[x.iso_code] ? countryInfo(x.iso_code, locale).name : x.country_name }))
        .sort((a, b) => a.name.localeCompare(b.name, locale)),
    [countries.data, locale],
  );
  // countries of the authors' institutions, in the visitor's language
  const authors: OriginRow[] = useMemo(() => {
    let regions: Intl.DisplayNames | null = null;
    try {
      regions = new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      regions = null;
    }
    return (d?.origin_map ?? []).map((r) => {
      let name = r.name;
      if (AFRICA_COUNTRIES[r.iso2]) name = countryInfo(r.iso2, locale).name;
      else {
        try {
          name = regions?.of(r.iso2) ?? r.name;
        } catch {
          name = r.name;
        }
      }
      return { iso3: r.iso3, n: r.n, group: r.group, name };
    });
  }, [d, locale]);

  if (isLoading) {
    return (
      <div className={cn(WRAP, "pt-9")} aria-busy="true">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="mt-4 h-11 w-1/2" />
        <Skeleton className="mt-8 h-10" />
        <div className="mt-8 grid grid-cols-2 gap-12 max-lg:grid-cols-1">
          <Skeleton className="aspect-[640/560]" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }
  if (error || !d) {
    return (
      <div className={cn(WRAP, "pt-9")}>
        <EmptyState
          title={error instanceof ApiError && error.status === 404 ? t("notFound") : c("error")}
          action={
            <Button asChild>
              <Link href="/observatory">{t("back")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const name = AFRICA_COUNTRIES[d.iso_code] ? countryInfo(d.iso_code, locale).name : d.country_name;
  const pct = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 1 });
  const one = (v: number) => f.number(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const originLabels = { african_led: label("origin", "african_led"), mixed: label("origin", "mixed"), non_african: label("origin", "non_african") };
  const studiesHref = `/observatory/studies?country=${d.iso_code}`;
  const poolName = d.pool ? `${d.pool.pool_name} (${d.pool.pool_code})` : d.power_pool;

  // studies tab
  const scales = Object.keys(d.scales ?? {})
    .filter(Boolean)
    .sort((a, b) => (SCALE_ORDER.indexOf(a) + 1 || 99) - (SCALE_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  const listed = d.studies.filter((s) => !view.scale || s.scale === view.scale);
  const visible = listed.slice(0, view.shown);
  const next = Math.min(STEP, listed.length - visible.length);

  // tools tab: tools used in at least two studies first; the others on request
  const several = d.tools.filter((x) => x.studies >= 2);
  const single = d.tools.filter((x) => x.studies < 2);
  const allTools = !several.length || view.once;
  const toolMax = d.tools.reduce((m, x) => Math.max(m, x.studies), 0);
  const toolsMissing = d.n_tools - d.tools.length;

  // who models: the ten most frequent countries of authors, ties at the tenth place included
  const byCount = [...authors].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, locale));
  const topAuthors = byCount.length > 10 ? byCount.filter((r) => r.n >= byCount[9].n) : byCount;

  const readiness = d.readiness_score === null ? t("notRanked") : t("outOf10v", { value: one(d.readiness_score) });
  const wdi = d.electrification_year ? t("wdi", { year: String(d.electrification_year) }) : "WDI";
  const figures: [string, string, string?][] = [
    [t("fig.studies"), f.number(d.n_studies), t("scopeHint", { full: d.n_full, light: d.n_light })],
    [t("fig.tools"), f.number(d.n_tools)],
    [t("fig.readiness"), readiness],
    [t("fig.elec"), pct(d.electrification_rate), wdi],
  ];
  const na = <span className="font-normal text-muted-foreground">{t("ctx.na")}</span>;
  const context: [string, React.ReactNode, string][] = [
    [t("ctx.region"), label("region", d.region), t("ctx.inventory")],
    [t("ctx.pool"), poolName || na, t("ctx.inventory")],
    [t("governance"), d.energy_governance ? label("governance", d.energy_governance) : na, "RISE"],
    [t("ctx.riseScore"), d.rise_governance_score !== null ? f.number(d.rise_governance_score) : na, "RISE"],
    [t("data"), d.data_availability ? label("data", d.data_availability) : na, "Ember"],
    [t("ctx.emberScore"), d.data_transparency_score !== null ? t("outOf5", { value: f.number(d.data_transparency_score) }) : na, "Ember"],
    [t("ctx.elec"), pct(d.electrification_rate), wdi],
    [t("ctx.ndcFull"), label("yesno", d.has_ndc), t("unfccc")],
    [t("ctx.ltsFull"), label("yesno", d.has_lts), t("unfccc")],
    [t("ctx.readiness"), readiness, t("ctx.computed")],
    [t("ctx.gap"), t("outOf100", { value: f.number(d.gap_score) }), t("ctx.computed")],
  ];
  const leadership = d.origin.assessed ? (
    <>
      <OriginBar origin={d.origin} labels={originLabels} />
      <p className={cn(NOTE, "mt-2.5")}>
        {t("assessed", { n: d.origin.assessed })} {t("roundNote")}
      </p>
    </>
  ) : (
    <p className="text-[16px] text-muted-foreground">{t("noStudies")}</p>
  );

  return (
    <div className={WRAP}>
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-8 max-md:pt-6">
        <div className="min-w-0">
          <Link href="/observatory" className={cn("inline-flex items-center gap-1.5 text-[15.5px]", TEXT_LINK)}>
            <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.8} />
            {t("backMap")}
          </Link>
          <h1 className="mt-3 text-balance text-[40px] font-bold leading-[1.1] tracking-[-0.02em] max-md:text-[32px]">{name}</h1>
          <p className="mt-2 text-[17px] text-ink-2">{[label("region", d.region), poolName].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <label className="block">
            <span className="mb-1 block text-[14.5px] font-semibold">{t("other")}</span>
            <select value={d.iso_code} onChange={(e) => router.push(`/observatory/countries/${e.target.value}`)} className={cn(SIDE_INPUT, "w-[250px] max-w-full")}>
              {others.length ? others.map((x) => <option key={x.iso} value={x.iso}>{x.name}</option>) : <option value={d.iso_code}>{name}</option>}
            </select>
          </label>
          {d.studies.length > 0 && (
            <button type="button" onClick={() => downloadCsv(d.studies, `enermod_${d.iso3}_studies.csv`)} className={cn("inline-flex h-[44px] items-center gap-2 text-[15.5px]", TEXT_LINK)}>
              <Download aria-hidden="true" className="size-4" strokeWidth={1.6} />
              {t("csv")}
            </button>
          )}
        </div>
      </header>

      <Tabs value={tab} onValueChange={setTab} className="mt-7">
        <TabsList className="gap-8 max-md:gap-6">
          {(
            [
              ["overview", t("tabs.overview"), null],
              ["studies", t("tabs.studies"), d.n_studies],
              ["tools", t("tabs.tools"), d.n_tools],
              ["who", t("tabs.who"), null],
              ["context", t("tabs.context"), null],
            ] as const
          ).map(([key, text, n]) => (
            <TabsTrigger key={key} value={key} className="py-3 text-[17px] font-semibold">
              {text}
              {n !== null && <TabCount>{f.number(n)}</TabCount>}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── overview ── */}
        <TabsContent value="overview" className="mt-8">
          <div className="grid grid-cols-[minmax(0,640px)_minmax(0,1fr)] items-start gap-x-14 gap-y-10 max-lg:grid-cols-1">
            <CountryMap iso2={d.iso_code} name={name} countries={countries.data} />
            <div className="min-w-0 space-y-10">
              <Block title={t("keyFigures")}>
                <dl className="grid grid-cols-2 gap-x-10 border-t border-border">
                  {figures.map(([k, v, hint]) => (
                    <div key={k} className="border-b border-border py-3.5">
                      <dt className="text-[15.5px] text-ink-2">{k}</dt>
                      <dd className="mt-1 text-[30px] font-bold leading-[1.1] tracking-[-0.015em] tabular-nums">{v}</dd>
                      {hint && <dd className={cn(NOTE, "mt-1")}>{hint}</dd>}
                    </div>
                  ))}
                </dl>
              </Block>
              <Block title={t("leadership")} description={t("whoLede")}>
                {leadership}
              </Block>
            </div>
          </div>
          <Block className="mt-12" title={t("byYear")} description={t("byYearLede")}>
            {d.by_year.length ? (
              <YearBars rows={d.by_year} stacked height={320} labels={{ studies: c("studies"), full: c("full"), light: c("light") }} ariaLabel={t("byYear")} />
            ) : (
              <p className="text-[16px] text-muted-foreground">{t("noStudies")}</p>
            )}
          </Block>
        </TabsContent>

        {/* ── studies ── */}
        <TabsContent value="studies" className="mt-8">
          <Block title={t("studiesTitle", { n: d.n_studies })} description={t("studiesLede")}>
            {d.studies.length ? (
              <>
                {scales.length > 1 && (
                  <label className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15.5px]">
                    <span className="font-semibold">{t("scaleFilter")}</span>
                    <select value={view.scale} onChange={(e) => setList({ ...view, scale: e.target.value, shown: STEP })} className={cn(SIDE_INPUT, "w-[250px] max-w-full")}>
                      <option value="">{t("allScales")}</option>
                      {scales.map((s) => (
                        <option key={s} value={s}>
                          {label("scale", s)} ({f.number(d.scales[s])})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <Table className="text-[16px]">
                  <THead>
                    <TR>
                      <TH>{t("col.study")}</TH>
                      <TH numeric>{t("col.year")}</TH>
                      <TH lowPriority>{t("col.tools")}</TH>
                      <TH lowPriority>{t("col.scale")}</TH>
                      <TH>{t("col.lead")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {visible.map((s) => {
                      const lead = LEAD[s.local_ownership ?? ""];
                      return (
                        <TR key={s.study_id}>
                          <TD className="min-w-[300px] max-w-[620px] whitespace-normal py-3">
                            <Link href={`/observatory/studies/${s.study_id}`} className="font-semibold text-foreground no-underline hover:text-link hover:underline">
                              {s.title}
                            </Link>
                            {s.authors && <span className="mt-0.5 block text-[14.5px] text-muted-foreground">{s.authors}</span>}
                          </TD>
                          <TD numeric>{s.year ?? "–"}</TD>
                          <TD lowPriority className="max-w-[260px] whitespace-normal">
                            {s.tools.length
                              ? s.tools.map((x, i) => (
                                  <span key={x}>
                                    {i > 0 && ", "}
                                    <Link href={`/observatory/tools/${encodeURIComponent(x)}`} className="link">
                                      {x}
                                    </Link>
                                  </span>
                                ))
                              : "–"}
                          </TD>
                          <TD lowPriority>{s.scale ? label("scale", s.scale) : "–"}</TD>
                          <TD>
                            {lead ? (
                              <span className="inline-flex items-center gap-2">
                                <Key kind={lead.kind} />
                                {originLabels[lead.label]}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">{label("origin", "")}</span>
                            )}
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </Table>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                  {next > 0 && (
                    <button
                      type="button"
                      onClick={() => setList({ ...view, shown: view.shown + STEP })}
                      className="inline-flex h-[44px] items-center border border-foreground px-4 text-[16px] font-semibold hover:bg-foreground hover:text-background"
                    >
                      {t("more", { n: next })}
                    </button>
                  )}
                  <p className={NOTE} aria-live="polite">
                    {t("shown", { shown: visible.length, total: listed.length })}
                  </p>
                  <Link href={studiesHref} className={cn("text-[15.5px]", TEXT_LINK)}>
                    {t("withFilters")}
                  </Link>
                </div>
                {d.studies.length < d.n_studies && <p className={cn(NOTE, "mt-3")}>{t("listCut", { shown: d.studies.length, total: d.n_studies })}</p>}
              </>
            ) : (
              <p className="text-[16px] text-muted-foreground">{t("noStudies")}</p>
            )}
          </Block>
        </TabsContent>

        {/* ── tools ── */}
        <TabsContent value="tools" className="mt-8">
          <Block className="max-w-[980px]" title={t("toolsUsed")} description={allTools ? t("toolsAll") : t("toolsShown")}>
            {d.tools.length ? (
              <>
                <RowBars
                  ariaLabel={t("toolsUsed")}
                  max={toolMax}
                  rows={(allTools ? d.tools : several).map((x) => ({ label: x.tool, value: x.studies, href: `/observatory/tools/${encodeURIComponent(x.tool)}` }))}
                />
                {several.length > 0 && single.length > 0 && (
                  <p className="mt-4 text-[16px] text-ink-2">
                    {t("toolsOnce", { n: single.length })}{" "}
                    <button type="button" onClick={() => setList({ ...view, once: !view.once })} aria-expanded={view.once} className={TEXT_LINK}>
                      {view.once ? t("toolsOnceHide") : t("toolsOnceShow")}
                    </button>
                  </p>
                )}
                {toolsMissing > 0 && <p className={cn(NOTE, "mt-3")}>{t("toolsCut", { n: toolsMissing })}</p>}
              </>
            ) : (
              <p className="text-[16px] text-muted-foreground">{d.n_studies ? t("noTools") : t("noStudies")}</p>
            )}
          </Block>
        </TabsContent>

        {/* ── who models ── */}
        <TabsContent value="who" className="mt-8">
          <div className="grid grid-cols-2 items-start gap-x-14 gap-y-10 max-lg:grid-cols-1">
            <Block title={t("leadership")} description={t("whoLede")}>
              {leadership}
            </Block>
            {topAuthors.length > 0 && (
              <Block title={t("authorCountries")} description={t("authorCountriesDesc")}>
                <RowBars ariaLabel={t("authorCountries")} rows={topAuthors.map((r) => ({ label: r.name, value: r.n }))} />
              </Block>
            )}
          </div>
          {authors.length > 0 && (
            <Block className="mt-12" title={t("authorMap")}>
              <WorldOriginMap
                rows={authors}
                zoom
                labels={{ africa: ta("groups.africa"), outside: ta("groups.outside"), studies: c("studies"), legendAfrica: ta("legendAfrica"), legendOutside: ta("legendOutside") }}
                ariaLabel={t("authorMap")}
              />
            </Block>
          )}
        </TabsContent>

        {/* ── context ── */}
        <TabsContent value="context" className="mt-8">
          <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start gap-x-14 gap-y-10 max-lg:grid-cols-1">
            <Block title={t("ctxTitle")}>
              <Table className="text-[16px]">
                <THead>
                  <TR>
                    <TH>{t("col.indicator")}</TH>
                    <TH>{t("col.value")}</TH>
                    <TH>{t("col.source")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {context.map(([k, v, source]) => (
                    <TR key={k}>
                      <TD className="whitespace-normal">{k}</TD>
                      <TD className="whitespace-normal font-semibold tabular-nums">{v}</TD>
                      <TD className="text-muted-foreground">{source}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <p className={cn(NOTE, "mt-3 max-w-[46em]")}>
                {t("caveat")}{" "}
                <Link href="/methodology" className="link">
                  {t("methodLink")}
                </Link>
              </p>
            </Block>
            <Block title={t("features2")} description={t("featuresHint")}>
              {d.n_studies ? (
                <CoverageBars rows={d.features.map((x) => ({ label: label("feature", x.key), pct: x.pct, positive: x.positive, assessed: x.assessed }))} ariaLabel={t("features2")} />
              ) : (
                <p className="text-[16px] text-muted-foreground">{t("noStudies")}</p>
              )}
            </Block>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
