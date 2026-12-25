"use client";

import { useMemo, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useAddress } from "@/lib/address";
import { api, type CountrySummary, type Readiness } from "@/lib/api";
import { capitalize, useLabel } from "@/lib/labels";
import { regionName } from "@/lib/region-names";
import { cn } from "@/lib/utils";
import { NotAssessed } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { Meter, Table, TBody, TD, TH, THead, TR, countryLinkClass } from "@/components/ui/table";
import { AfricaMap } from "@/components/observatory/africa-map";
import { ReadinessScatter } from "@/components/observatory/charts";
import { CountryBrief } from "@/components/observatory/country-brief";
import { ChipGroup } from "@/components/observatory/filters";
import { Kpi, KpiStrip } from "@/components/observatory/kpi";
import { Block, PageHead } from "@/components/observatory/page-head";

const REGIONS = ["north", "west", "central", "east", "southern"];
/** What the table can be ordered by: the word of the address and the field. */
const ORDER = { readiness: "readiness_score", gap: "gap_score", studies: "n_studies", elec: "electrification_rate" } as const;
type Order = keyof typeof ORDER;
/** The three filters: the word of the address, the field, its values. */
const FILTERS = [
  { key: "region", field: "region", group: "region", values: REGIONS },
  { key: "gov", field: "energy_governance", group: "governance", values: ["strong", "moderate", "weak"] },
  { key: "data", field: "data_availability", group: "data", values: ["good", "limited", "none"] },
] as const;

/** Rows drawn before the visitor asks for the others; countries level with the last one are kept. */
const FIRST = 25;

/** Lower case without accents, so "ethiopie" finds "Éthiopie". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The readiness score of the 54 countries: map, one chart per region, table. The filters and the
 *  order of the table stay in the address. */
export default function ReadinessView() {
  const t = useTranslations("observatory.readiness");
  const c = useTranslations("common");
  const u = useTranslations("ui.filters");
  const label = useLabel();
  const locale = useLocale();
  const format = useFormatter();
  const [params, setAddress] = useAddress();
  const [open, setOpen] = useState(false);
  const { data: d, isError, refetch } = useQuery<Readiness>({ queryKey: ["readiness"], queryFn: () => api.get("/stats/readiness") });
  const nameOf = (x: CountrySummary) => regionName(x.iso_code, locale, x.country_name);
  const colon = locale === "fr" ? " : " : ": ";

  const q = params.get("q") ?? "";
  const order: Order = (Object.keys(ORDER) as Order[]).find((k) => k === params.get("sort")) ?? "readiness";
  const active = FILTERS.reduce((n, f) => n + params.getAll(f.key).length, 0);

  /** Whether a country passes the search and every filter except `skip`: the figures beside the boxes. */
  const passes = useMemo(() => {
    const needle = fold(q.trim());
    return (x: CountrySummary, skip?: string) =>
      (!needle || fold(regionName(x.iso_code, locale)).includes(needle) || fold(x.country_name).includes(needle) || fold(x.iso3) === needle) &&
      FILTERS.every((f) => {
        const on = params.getAll(f.key);
        return f.key === skip || !on.length || on.includes(x[f.field]);
      });
  }, [q, params, locale]);
  const rows = useMemo(() => {
    const names = new Intl.Collator(locale);
    const value = (x: CountrySummary) => x[ORDER[order]] ?? -1;
    return (d?.countries ?? []).filter((x) => passes(x)).sort((a, b) => value(b) - value(a) || names.compare(regionName(a.iso_code, locale), regionName(b.iso_code, locale)));
  }, [d, passes, order, locale]);

  let cut = Math.min(FIRST, rows.length);
  while (cut < rows.length && rows[cut][ORDER[order]] === rows[cut - 1][ORDER[order]]) cut++;
  const shown = params.get("all") || rows.length - cut < 5 ? rows : rows.slice(0, cut);

  const sorted = (key: Order) => (order === key ? ("descending" as const) : undefined);
  /** A phone shows the column of the chosen order beside the country's name. */
  const beside = (key: Order) => order !== key;
  const pct = (v: number) => format.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  const one = (v: number) => format.number(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const climate = (x: CountrySummary) => t(`climateValue.${x.has_lts === "yes" ? "both" : x.has_ndc === "yes" ? "ndc" : "none"}`);
  const figure = "max-md:pl-1 max-md:pr-0 max-md:pt-[13px] max-md:align-top max-md:font-semibold";

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4">
      <PageHead section="readiness" title={t("title")} lede={t("lede")} />
      {!d ? (
        isError ? (
          <Block title={c("error")}><Button variant="outline" onClick={() => refetch()}>{c("retry")}</Button></Block>
        ) : (
          <>
            <Skeleton className="h-32" />
            <Skeleton className="mt-11 h-[560px]" />
          </>
        )
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-x-14 gap-y-11 max-lg:grid-cols-[minmax(0,1fr)]">
            <Block title={t("mapTitle")} description={t("mapLede")}>
              <AfricaMap
                africaOnly
                listed
                data={d.countries.map((x) => ({
                  iso3: x.iso3,
                  value: x.readiness_score,
                  label: nameOf(x),
                  hint: `${t("governance")}${colon}${label("governance", x.energy_governance).toLowerCase()} · ${t("data")}${colon}${label("data", x.data_availability).toLowerCase()}`,
                  href: `/observatory/countries/${x.iso_code}`,
                }))}
                metric="readiness"
                legendTitle={t("readiness")}
                emptyLabel={capitalize(t("notRanked"))}
                formatValue={(v) => `${t("readiness")} ${one(v)}/10`}
                ariaLabel={t("mapTitle")}
                caption={t("mapCaption", { n: d.n_countries - d.n_ranked })}
                className="max-lg:mx-auto max-lg:w-full max-lg:max-w-[620px]"
              />
            </Block>
            <div className="min-w-0">
              <KpiStrip cols={2}>
                <Kpi label={t("average")} value={`${one(d.average)}/10`} hint={t("averageHint", { n: d.n_ranked })} />
                <Kpi label={t("goodData")} value={`${format.number(d.n_good_data)}/${format.number(d.n_countries)}`} />
                <Kpi label={t("strongGov")} value={`${format.number(d.n_strong_gov)}/${format.number(d.n_countries)}`} />
                <Kpi label={t("lts")} value={`${format.number(d.n_lts)}/${format.number(d.n_countries)}`} />
              </KpiStrip>
              <p className="mt-6 max-w-[46em] text-lg leading-[1.45] text-ink-2">{t("headline", { n: d.n_below_4 })}</p>
              <a href="#comparison" className="link mt-3 inline-block py-1 text-md">{t("toTable", { n: d.n_countries })}</a>
            </div>
          </div>

          <Block className="mt-12" title={t("scatterTitle")} description={`${t("scatterLede")} ${t("scatterNote")}`}>
            <ReadinessScatter
              rows={d.countries
                .filter((x) => x.readiness_score !== null)
                .map((x) => ({ name: nameOf(x), iso3: x.iso3, region: x.region, readiness: x.readiness_score as number, gap: x.gap_score, studies: x.n_studies }))}
              regionLabel={(x) => label("region", x)}
              xLabel={t("readiness")}
              yLabel={t("gap")}
              ariaLabel={t("scatterTitle")}
            />
          </Block>

          <Block id="comparison" className="mt-12" title={t("tableTitle")}>
            <div className="grid gap-x-6 gap-y-4 sm:max-w-[560px] sm:grid-cols-2">
              <div className="min-w-0">
                <Label htmlFor="readiness-q">{t("searchLabel")}</Label>
                <Input id="readiness-q" type="search" value={q} onChange={(e) => setAddress({ q: e.target.value })} />
              </div>
              <div className="min-w-0">
                <Label htmlFor="readiness-sort">{t("sortLabel")}</Label>
                <NativeSelect id="readiness-sort" value={order} onChange={(e) => setAddress({ sort: e.target.value === "readiness" ? null : e.target.value })}>
                  {(Object.keys(ORDER) as Order[]).map((k) => <option key={k} value={k}>{t(`sort.${k}`)}</option>)}
                </NativeSelect>
              </div>
            </div>
            <Button variant="outline" className="mt-4 sm:hidden" aria-expanded={open} aria-controls="readiness-filters" onClick={() => setOpen((x) => !x)}>
              <SlidersHorizontal strokeWidth={1.5} aria-hidden="true" />{u("button", { n: active })}
            </Button>
            <div id="readiness-filters" className={cn("mt-5 flex flex-wrap items-start gap-x-10 gap-y-4", !open && "max-sm:hidden")}>
              {FILTERS.map((f) => (
                <ChipGroup
                  key={f.key}
                  label={t(f.group)}
                  value={params.getAll(f.key)}
                  onChange={(v) => setAddress({ [f.key]: v })}
                  options={f.values.map((v) => ({ value: v, label: label(f.group, v), n: d.countries.filter((x) => x[f.field] === v && passes(x, f.key)).length }))}
                />
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-baseline gap-x-4 text-md text-muted-foreground">
              <p aria-live="polite">{t("showing", { n: rows.length, total: d.n_countries })}</p>
              {(active > 0 || q) && <button type="button" onClick={() => setAddress({ q: null, region: null, gov: null, data: null })} className="link py-1">{t("clear")}</button>}
            </div>

            {rows.length === 0 ? (
              <p className="mt-3 border-t-2 border-rule py-6 text-md">{t("none")}</p>
            ) : (
              <Table stickyHead wrapperClassName="mt-3">
                <THead>
                  <TR>
                    <TH className="max-md:w-full">{c("country")}</TH>
                    <TH numeric className="max-md:pl-1 max-md:pr-0" lowPriority={beside("readiness")} sort={sorted("readiness")}>{t("readiness")}</TH>
                    <TH lowPriority className="whitespace-normal">{t("governance")}</TH>
                    <TH lowPriority className="whitespace-normal">{t("data")}</TH>
                    <TH numeric className="max-md:pl-1 max-md:pr-0" lowPriority={beside("elec")} sort={sorted("elec")}>{t("elec")}</TH>
                    <TH className="w-[124px] whitespace-normal max-xl:hidden">{t("climate")}</TH>
                    <TH numeric className="max-md:pl-1 max-md:pr-0" lowPriority={beside("gap")} sort={sorted("gap")}>{t("gap")}</TH>
                    <TH numeric className="max-md:pl-1 max-md:pr-0" lowPriority={beside("studies")} sort={sorted("studies")}>{c("studies")}</TH>
                    <TH className="max-xl:hidden">{t("region")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {shown.map((x) => (
                    <TR key={x.iso_code}>
                      <TD className="whitespace-normal max-md:align-top">
                        <Link href={`/observatory/countries/${x.iso_code}`} className={countryLinkClass}>{nameOf(x)}</Link>
                        <CountryBrief governance={x.energy_governance} data={x.data_availability} />
                      </TD>
                      <TD numeric lowPriority={beside("readiness")} className={figure}>
                        <Meter value={x.readiness_score} max={10} label={x.readiness_score === null ? undefined : one(x.readiness_score)} empty={t("notRanked")} />
                      </TD>
                      <TD lowPriority className="text-ink-2">{x.energy_governance ? label("governance", x.energy_governance) : <NotAssessed>{label("governance", "")}</NotAssessed>}</TD>
                      <TD lowPriority className="text-ink-2">{x.data_availability ? label("data", x.data_availability) : <NotAssessed>{label("data", "")}</NotAssessed>}</TD>
                      <TD numeric lowPriority={beside("elec")} className={figure}>{pct(x.electrification_rate)}</TD>
                      <TD className="text-ink-2 max-xl:hidden">{climate(x)}</TD>
                      <TD numeric lowPriority={beside("gap")} className={figure}><Meter value={x.gap_score} max={100} label={format.number(x.gap_score)} tone="gap" /></TD>
                      <TD numeric lowPriority={beside("studies")} className={figure}>{format.number(x.n_studies)}</TD>
                      <TD className="text-ink-2 max-xl:hidden">{label("region", x.region)} <span className="text-sm text-muted-foreground">{x.power_pool}</span></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
            {rows.length > shown.length && (
              <Button variant="outline" className="mt-5" onClick={() => setAddress({ all: "1" })}>{t("showRest", { n: rows.length - shown.length })}</Button>
            )}
            <p className="mt-5 max-w-[60em] text-sm leading-[1.5] text-muted-foreground">
              {t("tableNote")} {t("caveat")} <Link href="/methodology" className="link">{t("methodLink")}</Link>
            </p>
          </Block>
        </>
      )}
    </div>
  );
}
