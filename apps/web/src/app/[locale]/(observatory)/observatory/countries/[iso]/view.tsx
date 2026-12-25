"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { useAddress } from "@/lib/address";
import { api, type CountryDetail, type CountrySummary } from "@/lib/api";
import { useLabel } from "@/lib/labels";
import { regionName } from "@/lib/region-names";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { TabCount, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CoverageBars, OriginBar, RowBars, YearBars } from "@/components/observatory/charts";
import { CountryMap } from "@/components/observatory/country-map";
import { Kpi, KpiStrip } from "@/components/observatory/kpi";
import { Block, PageHead } from "@/components/observatory/page-head";
import { rankRows } from "@/components/observatory/rank-list";
import { StudyTable } from "@/components/observatory/study-table";
import { WorldOriginMap, type OriginRow } from "@/components/observatory/world-map";
import { AFRICA_COUNTRIES } from "@/data/africa-countries";

const WRAP = "mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4";
const NOTE = "text-sm leading-[1.45] text-muted-foreground";
const TABS = ["overview", "studies", "tools", "authors", "context"] as const;
/** Studies listed in the Studies tab; the full list is one link away. */
const LATEST = 10;

/** A country: its map and key figures, then its studies, its tools, its authors and the indicators
 *  of its context, one tab each. The open tab is in the address. */
export default function CountryView({ iso }: { iso: string }) {
  const t = useTranslations("observatory.country");
  const ta = useTranslations("observatory.authors");
  const nav = useTranslations("nav");
  const c = useTranslations("common");
  const label = useLabel();
  const locale = useLocale();
  const f = useFormatter();
  const router = useRouter();
  const asked = useSearchParams().toString();
  const [params, setAddress] = useAddress(asked ? `?${asked}` : "");
  const tab = TABS.find((x) => x === params.get("tab")) ?? "overview";
  const [everyTool, setEveryTool] = useState(false);
  const { data: d, isError, refetch } = useQuery<CountryDetail>({ queryKey: ["country", iso], queryFn: () => api.get(`/countries/${iso}`), retry: false });
  const countries = useQuery<CountrySummary[]>({ queryKey: ["countries"], queryFn: () => api.get("/countries") });
  useEffect(() => { if (d) track("country_view", d.iso_code); }, [d]);

  const name = regionName(iso, locale, d?.country_name ?? iso);
  const others = useMemo(
    () => Object.keys(AFRICA_COUNTRIES).filter((x) => x !== iso).map((x) => ({ iso: x, name: regionName(x, locale) })).sort((a, b) => a.name.localeCompare(b.name, locale)),
    [iso, locale],
  );
  const rank = useMemo(() => {
    const rows = rankRows((countries.data ?? []).map((x) => ({ key: x.iso_code, name: x.iso_code, value: x.readiness_score })), locale);
    const mine = rows.find((x) => x.key === iso)?.rank;
    return mine ? { rank: mine, tied: rows.filter((x) => x.rank === mine).length > 1 ? "yes" : "no", n: rows.filter((x) => x.rank !== null).length } : null;
  }, [countries.data, iso, locale]);
  // countries of the authors' institutions, in the visitor's language
  const authors: OriginRow[] = useMemo(() => (d?.origin_map ?? []).map((r) => ({ iso3: r.iso3, n: r.n, group: r.group, name: regionName(r.iso2, locale, r.name) })), [d, locale]);

  const poolName = d?.pool ? `${d.pool.pool_name} (${d.pool.pool_code})` : d?.power_pool;
  const head = (
    <PageHead
      crumbs={[{ label: nav("observatory"), href: "/observatory" }, { label: name }]}
      title={name}
      lede={d && [label("region", d.region), poolName].filter(Boolean).join(" · ")}
      side={
        <NativeSelect aria-label={t("goTo")} value="" onChange={(e) => router.push(`/observatory/countries/${e.target.value}`)} className="w-[250px] max-sm:w-full">
          <option value="" disabled>{t("goTo")}</option>
          {others.map((x) => <option key={x.iso} value={x.iso}>{x.name}</option>)}
        </NativeSelect>
      }
    />
  );
  if (!d) {
    return (
      <div className={WRAP}>
        {head}
        {isError ? <Block title={c("error")}><Button variant="outline" onClick={() => refetch()}>{c("retry")}</Button></Block> : <Skeleton className="h-[640px]" />}
      </div>
    );
  }

  const outOf = (v: number, max: number) => `${f.number(v, { maximumFractionDigits: 1 })}/${max}`;
  const pct = f.number(d.electrification_rate / 100, { style: "percent", maximumFractionDigits: 1 });
  const bank = d.electrification_year ? t("worldBankYear", { year: String(d.electrification_year) }) : t("worldBank");
  const none = <p className="text-md text-muted-foreground">{t("noStudies")}</p>;
  const na = <span className="font-normal text-muted-foreground">{t("ctx.na")}</span>;
  const context: [string, React.ReactNode, string][] = [
    [t("ctx.region"), label("region", d.region), t("ctx.inventory")],
    [t("ctx.pool"), poolName || na, t("ctx.inventory")],
    [t("governance"), d.energy_governance ? label("governance", d.energy_governance) : na, "RISE 2023"],
    [t("ctx.riseScore"), d.rise_governance_score !== null ? outOf(d.rise_governance_score, 100) : na, "RISE 2023"],
    [t("data"), d.data_availability ? label("data", d.data_availability) : na, "Ember 2022"],
    [t("ctx.emberScore"), d.data_transparency_score !== null ? outOf(d.data_transparency_score, 5) : na, "Ember 2022"],
    [t("ctx.elec"), pct, bank],
    [t("ctx.ndcFull"), label("yesno", d.has_ndc), t("unfccc")],
    [t("ctx.ltsFull"), label("yesno", d.has_lts), t("unfccc")],
    [t("ctx.readiness"), d.readiness_score === null ? t("notRanked") : outOf(d.readiness_score, 10), t("ctx.computed")],
    [t("ctx.gap"), outOf(d.gap_score, 100), t("ctx.computed")],
  ];

  // tools used in at least two studies first; the others on request
  const single = d.tools.filter((x) => x.studies < 2);
  const several = d.tools.filter((x) => x.studies >= 2);
  const allTools = !several.length || everyTool;
  // the ten most frequent countries of authors, ties at the tenth place included
  const byCount = [...authors].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, locale));
  const topAuthors = byCount.length > 10 ? byCount.filter((r) => r.n >= byCount[9].n) : byCount;
  const latest = d.studies.slice(0, LATEST);

  const leadership = (
    <Block title={t("leadership")} description={t("whoLede")}>
      {d.origin.assessed ? (
        <>
          <OriginBar origin={d.origin} labels={{ african_led: label("origin", "african_led"), mixed: label("origin", "mixed"), non_african: label("origin", "non_african") }} />
          <p className={cn(NOTE, "mt-2.5")}>{t("assessed", { n: d.origin.assessed })} {t("roundNote")}</p>
        </>
      ) : none}
    </Block>
  );
  const count = { studies: d.n_studies, tools: d.n_tools };

  return (
    <div className={WRAP}>
      {head}
      <Tabs value={tab} onValueChange={(v) => setAddress({ tab: v === "overview" ? null : v })}>
        <TabsList className="gap-8 max-sm:justify-between max-sm:gap-2" aria-label={name}>
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key} className="py-3 text-base font-semibold max-sm:text-sm max-[359px]:text-xs">
              {t(`tabs.${key}`)}
              {(key === "studies" || key === "tools") && <TabCount className="max-sm:hidden">{f.number(count[key])}</TabCount>}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-8 max-md:mt-6">
          <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] 2xl:grid-cols-[760px_minmax(0,1fr)]">
            <CountryMap iso2={iso} name={name} countries={countries.data} />
            <div className="min-w-0 space-y-10">
              <Block title={t("keyFigures")}>
                <KpiStrip cols={2} inset>
                  <Kpi label={t("fig.studies")} value={f.number(d.n_studies)} hint={d.n_studies > 0 ? t("scopeHint", { full: d.n_full, light: d.n_light }) : undefined} />
                  <Kpi label={t("fig.tools")} value={f.number(d.n_tools)} />
                  <Kpi label={t("fig.readiness")} value={d.readiness_score === null ? "–" : outOf(d.readiness_score, 10)} hint={rank ? t("rank", rank) : d.readiness_score === null ? t("notRanked") : undefined} />
                  <Kpi label={t("fig.elec")} value={pct} hint={bank} />
                </KpiStrip>
              </Block>
              {leadership}
            </div>
          </div>
          <Block className="mt-12" title={t("byYear")} description={t("byYearLede")}>
            {d.by_year.length ? <YearBars rows={d.by_year} stacked height={320} labels={{ studies: c("studies"), full: c("full"), light: c("light") }} ariaLabel={t("byYear")} /> : none}
          </Block>
        </TabsContent>

        <TabsContent value="studies" className="mt-8 max-md:mt-6">
          <Block
            title={d.n_studies > latest.length ? t("studiesLatest", { shown: latest.length, n: d.n_studies }) : t("studiesTitle", { n: d.n_studies })}
            actions={d.n_studies > 0 && (
              <a href={api.url(`/export/studies.csv?country=${iso}`)} onClick={() => track("download", "studies.csv")} className="link inline-flex min-h-11 items-center gap-2 text-md">
                <Download aria-hidden="true" strokeWidth={1.75} className="size-[18px]" />{t("download", { n: d.n_studies })}
              </a>
            )}
          >
            {latest.length ? <StudyTable rows={latest} hide="countries" /> : none}
            {d.n_studies > latest.length && <p className="mt-5"><Button variant="outline" asChild><Link href={`/observatory/studies?country=${iso}`}>{t("allStudies", { n: d.n_studies })}</Link></Button></p>}
          </Block>
        </TabsContent>

        <TabsContent value="tools" className="mt-8 max-md:mt-6">
          <Block className="max-w-[980px]" title={t("toolsUsed")} description={d.tools.length ? (allTools ? t("toolsAll") : t("toolsShown")) : undefined}>
            {d.tools.length ? (
              <>
                <RowBars ariaLabel={t("toolsUsed")} max={d.tools[0].studies} rows={(allTools ? d.tools : several).map((x) => ({ label: x.tool, value: x.studies, href: `/observatory/tools/${encodeURIComponent(x.tool)}` }))} />
                {several.length > 0 && single.length > 0 && (
                  <p className="mt-4 text-md text-ink-2">
                    {t("toolsOnce", { n: single.length })}{" "}
                    <button type="button" onClick={() => setEveryTool(!everyTool)} aria-expanded={everyTool} className="link py-1">{everyTool ? t("toolsOnceHide") : t("toolsOnceShow")}</button>
                  </p>
                )}
              </>
            ) : d.n_studies ? <p className="text-md text-muted-foreground">{t("noTools")}</p> : none}
          </Block>
        </TabsContent>

        <TabsContent value="authors" className="mt-8 max-md:mt-6">
          <div className="grid grid-cols-2 items-start gap-x-14 gap-y-10 max-lg:grid-cols-1">
            {leadership}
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

        <TabsContent value="context" className="mt-8 max-md:mt-6">
          <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start gap-x-14 gap-y-10 max-lg:grid-cols-1">
            <Block title={t("ctxTitle")}>
              <Table>
                <THead>
                  <TR>
                    <TH>{t("col.indicator")}</TH>
                    <TH>{t("col.value")}</TH>
                    <TH lowPriority>{t("col.source")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {context.map(([k, v, source]) => (
                    <TR key={k}>
                      <TD className="whitespace-normal">{k}<span className="block text-sm text-muted-foreground md:hidden">{source}</span></TD>
                      <TD className="whitespace-normal font-semibold tabular-nums">{v}</TD>
                      <TD lowPriority className="text-muted-foreground">{source}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <p className={cn(NOTE, "mt-3 max-w-[46em]")}>{t.rich("caveat", { link: (x) => <Link href="/methodology" className="link">{x}</Link> })}</p>
            </Block>
            <Block title={t("features2")} description={t("featuresHint")}>
              {d.n_studies ? <CoverageBars rows={d.features.map((x) => ({ label: label("feature", x.key), pct: x.pct, positive: x.positive, assessed: x.assessed }))} ariaLabel={t("features2")} /> : none}
            </Block>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
