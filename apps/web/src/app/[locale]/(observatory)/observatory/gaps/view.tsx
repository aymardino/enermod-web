"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useAddress } from "@/lib/address";
import { api, qs, type Gaps, type Overview } from "@/lib/api";
import { useLabel } from "@/lib/labels";
import { regionName } from "@/lib/region-names";
import { cn } from "@/lib/utils";
import { NotAssessed } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Meter, Table, TBody, TD, TH, THead, TR, countryLinkClass } from "@/components/ui/table";
import { AfricaMap } from "@/components/observatory/africa-map";
import { WorldOriginMap } from "@/components/observatory/world-map";
import { CoverageBars, OriginBar, RateBars } from "@/components/observatory/charts";
import { CountryBrief } from "@/components/observatory/country-brief";
import { ChipGroup, Choice } from "@/components/observatory/filters";
import { Caption, Kpi, KpiStrip } from "@/components/observatory/kpi";
import { Block, PageHead } from "@/components/observatory/page-head";

type Level = "full" | "light" | "all";
const LEVELS: Level[] = ["full", "light", "all"];
/** Two ruled blocks side by side, one column below 1024px. */
const PAIR = "grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-12 max-lg:grid-cols-[minmax(0,1fr)]";

/** What the models leave out, in two parts, each opened by the one control that changes it: the
 *  scope of the models for what the studies cover, the region for the countries. Both choices stay in
 *  the address. */
export default function GapsView() {
  const t = useTranslations("observatory.gaps");
  const c = useTranslations("common");
  const u = useTranslations("ui.chart");
  const label = useLabel();
  const locale = useLocale();
  const format = useFormatter();
  const [params, setAddress] = useAddress();
  const level = LEVELS.find((x) => x === params.get("scope")) ?? "full";
  const regions = params.getAll("region");
  const ov = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") });
  // the previous figures stay on screen while a new scope or region loads, so the filters never unmount
  const g = useQuery<Gaps>({ queryKey: ["gaps", level, regions], queryFn: () => api.get(`/stats/gaps${qs({ level, region: regions })}`), placeholderData: (prev) => prev });
  const d = g.data;
  const o = ov.data;
  const nameOf = (iso2: string, fallback: string) => regionName(iso2, locale, fallback);
  const pct = (v: number) => format.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  const authors = (chunks: React.ReactNode) => <Link href="/observatory/authors" className="link">{chunks}</Link>;

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4">
      <PageHead section="gaps" title={t("title")} lede={t("lede")} />

      <h2 className="text-2xl font-bold leading-[1.2] tracking-[-0.015em]">{t("studiesPart")}</h2>
      <Choice
        className="mt-4"
        label={t("scope")}
        value={level}
        onChange={(v) => setAddress({ scope: v === "full" ? null : v })}
        options={[
          { value: "full", label: label("level", "full"), n: o?.n_full },
          { value: "light", label: label("level", "light"), n: o?.n_light },
          { value: "all", label: t("allStudies"), n: o?.n_studies },
        ]}
      />

      {!d ? (
        g.isError ? (
          <Block className="mt-8" title={c("error")}><Button variant="outline" onClick={() => g.refetch()}>{c("retry")}</Button></Block>
        ) : (
          <div className={cn(PAIR, "mt-8")}>
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        )
      ) : (
        <div className={cn(g.isPlaceholderData && "opacity-60")} aria-busy={g.isFetching}>
          <div className={cn(PAIR, "mt-8")}>
            <Block titleAs="h3" title={t("featuresTitle")} description={t("featuresLede", { n: d.n_studies })}>
              <figure>
                <CoverageBars
                  rows={d.features.map((f) => ({ label: label("feature", f.key), pct: f.pct, positive: f.positive, assessed: f.assessed }))}
                  median={d.feature_median}
                  ariaLabel={t("featuresTitle")}
                />
                <Caption>{t("featuresCaption")}</Caption>
              </figure>
            </Block>
            <Block titleAs="h3" title={t("whoTitle")} description={t("whoLede")}>
              <figure>
                <OriginBar origin={d.origin} labels={{ african_led: label("origin", "african_led"), mixed: label("origin", "mixed"), non_african: label("origin", "non_african") }} />
                <Caption>{t("whoCaption", { n: d.origin.assessed })}</Caption>
              </figure>
              {o && (
                <p className="mt-4 text-md leading-[1.5] text-ink-2">
                  {level === "all"
                    ? t.rich("whoSplit", { full: pct(o.african_led_full_pct), light: pct(o.african_led_light_pct), authors })
                    : t.rich("whoAll", { n: o.n_studies, all: pct(o.origin.african_led_pct), authors })}
                </p>
              )}
            </Block>
          </div>

          <Block titleAs="h3" className="mt-12" title={t("financeTitle")} description={t("financeLede")}>
            <KpiStrip inset>
              <Kpi label={t("modeRate")} value={pct(d.financing.mode_rate)} hint={t("modeRateHint", { share: d.financing.mode_share, n: d.financing.n_rates })} />
              <Kpi label={t("varied")} value={format.number(d.financing.n_varied)} hint={t("variedHint")} />
              <Kpi label={t("financingModelled")} value={pct(d.financing.financing_pct)} hint={t("financingHint", { p: d.financing.financing_positive, n: d.financing.financing_assessed })} />
              <Kpi label={t("unstated")} value={format.number(d.financing.n_not_stated)} hint={t("unstatedHint", { m: d.financing.n_mechanisms })} />
            </KpiStrip>
            {d.financing.rate_distribution.length > 1 && (
              <figure className="mt-8 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-x-12 max-lg:grid-cols-[minmax(0,1fr)]">
                <RateBars rows={d.financing.rate_distribution} axisTitle={t("rateAxis")} ariaLabel={t("rateCaption")} />
                <Caption className="max-w-[34em]">{t("rateCaption")}</Caption>
              </figure>
            )}
          </Block>

          <section className="mt-12 grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-x-12 gap-y-4 border-t-2 border-foreground pt-4 max-lg:grid-cols-[minmax(0,1fr)]">
            <div className="min-w-0">
              <h3 className="text-xl font-bold leading-[1.25]">{t("emergingTitle")}</h3>
              <p className="mt-1 max-w-[46em] text-md leading-[1.5] text-muted-foreground">{t("emergingLede")}</p>
            </div>
            <KpiStrip cols={2} inset className="lg:-mt-4 lg:border-t-0">
              <Kpi
                label={t("agenda")}
                value={`${format.number(d.emerging.agenda_2063.positive)} / ${format.number(d.emerging.agenda_2063.assessed)}`}
                hint={t("ofAssessed", { p: d.emerging.agenda_2063.pct })}
              />
              <Kpi
                label={t("grey")}
                value={`${format.number(d.emerging.grey_literature.positive)} / ${format.number(d.emerging.grey_literature.assessed)}`}
                hint={t("ofAssessed", { p: d.emerging.grey_literature.pct })}
              />
            </KpiStrip>
          </section>

          <h2 className="mt-16 text-2xl font-bold leading-[1.2] tracking-[-0.015em]">{t("countriesPart")}</h2>
          <ChipGroup
            className="mt-4"
            label={t("region")}
            value={regions}
            onChange={(v) => setAddress({ region: v })}
            options={(o?.regions ?? []).map((r) => ({ value: r, label: label("region", r) }))}
          />

          <Block titleAs="h3" className="mt-8" title={t("gapMapTitle")} description={t("gapMapLede")}>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-12 max-xl:grid-cols-[minmax(0,1fr)]">
              <AfricaMap
                
                listed
                data={d.gap_map.map((x) => ({
                  iso3: x.iso3,
                  value: x.gap_score,
                  label: nameOf(x.iso2, x.name),
                  hint: u("nStudies", { n: x.n_studies }),
                  href: `/observatory/countries/${x.iso2}`,
                }))}
                metric="gap"
                legendTitle={t("gapScore")}
                zeroLabel={t("outsideRegion")}
                formatValue={(v) => `${t("gapScore")} ${format.number(v)}`}
                ariaLabel={t("gapMapTitle")}
                caption={t("gapMapCaption")}
                className="max-xl:mx-auto max-xl:w-full max-xl:max-w-[620px]"
              />
              <div className="min-w-0">
                <Table>
                  <THead>
                    <TR>
                      <TH className="max-md:w-full">{c("country")}</TH>
                      <TH numeric className="max-md:pl-1 max-md:pr-0" sort="descending">{t("gapScore")}</TH>
                      <TH lowPriority>{t("data")}</TH>
                      <TH lowPriority>{t("governance")}</TH>
                      <TH numeric lowPriority>{c("studies")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {d.top_gap.map((x) => (
                      <TR key={x.iso2}>
                        <TD className="whitespace-normal">
                          <Link href={`/observatory/countries/${x.iso2}`} className={countryLinkClass}>{nameOf(x.iso2, x.name)}</Link>
                          <CountryBrief governance={x.energy_governance} data={x.data_availability} />
                        </TD>
                        <TD numeric className="max-md:pl-1 max-md:pr-0 max-md:pt-[13px] max-md:align-top max-md:font-semibold"><Meter value={x.gap_score} max={100} label={format.number(x.gap_score)} tone="gap" /></TD>
                        <TD lowPriority className="text-ink-2">{x.data_availability ? label("data", x.data_availability) : <NotAssessed>{label("data", "")}</NotAssessed>}</TD>
                        <TD lowPriority className="text-ink-2">{x.energy_governance ? label("governance", x.energy_governance) : <NotAssessed>{label("governance", "")}</NotAssessed>}</TD>
                        <TD numeric lowPriority>{format.number(x.n_studies)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
                <p className="mt-2.5 text-sm leading-[1.45] text-muted-foreground">
                  {t("gapTableCaption")} {t("method")} <Link href="/methodology" className="link">{t("methodLink")}</Link>
                </p>
              </div>
            </div>
          </Block>

          <Block titleAs="h3" className="mt-12" title={t("whereTitle")} description={t("whereCaption", { n: d.n_map_studies })}>
            <WorldOriginMap
              rows={d.origin_map.map((r) => ({ ...r, name: nameOf(r.iso2, r.name) }))}
              labels={{ africa: t("mapAfrica"), outside: t("mapOutside"), studies: c("studies") }}
              ariaLabel={t("whereTitle")}
              className="max-w-[1000px]"
            />
          </Block>
        </div>
      )}
    </div>
  );
}
