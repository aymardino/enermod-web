"use client";

import { useMemo, useRef, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useAddress } from "@/lib/address";
import { api, type Origin, type Overview } from "@/lib/api";
import { regionName } from "@/lib/region-names";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { LeadBars } from "@/components/observatory/lead-bars";
import { BREAKS, RAMPS, classCounts, classLabels } from "@/components/observatory/map-classes";
import { LegendKey, StepLegend } from "@/components/observatory/map-legend";
import { Block } from "@/components/observatory/page-head";
import { RankList, rankRows, revealPicked, SideField } from "@/components/observatory/rank-list";
import { ScopeHelp } from "@/components/observatory/scope-help";
import { WorldOriginMap, type OriginGroup } from "@/components/observatory/world-map";

const GROUPS: OriginGroup[] = ["all", "africa", "outside"];

/** The studies that do not model the whole energy system: every study less the full ones. */
function focused(all: Origin, full: Origin): Origin {
  const [assessed, african_led, mixed, non_african] = (["assessed", "african_led", "mixed", "non_african"] as const).map((k) => all[k] - full[k]);
  const pct = (v: number) => (assessed ? Math.round((v / assessed) * 100) : 0);
  return { assessed, african_led, mixed, non_african, african_led_pct: pct(african_led), mixed_pct: pct(mixed), non_african_pct: pct(non_african) };
}

/** Where the authors of the studies work: the world map of their institutions' countries, the
 *  country that is picked, the ranking, and who leads the studies. Same order and same address
 *  parameters as the map of Africa; the two legends stay under the map, which is low and wide. */
export default function AuthorsView() {
  const t = useTranslations("observatory.authors");
  const ta = useTranslations("observatory.atlas");
  const tm = useTranslations("ui.map");
  const th = useTranslations("home.answer");
  const c = useTranslations("common");
  const locale = useLocale();
  const f = useFormatter();
  const { data: d } = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") });
  const [address, setAddress] = useAddress();
  const [q, setQ] = useState("");
  const cardRef = useRef<HTMLElement>(null);
  const group = GROUPS.find((g) => g === address.get("group")) ?? "all";

  const rows = useMemo(() => (d?.origin_map ?? []).map((r) => ({ iso2: r.iso2, iso3: r.iso3, n: r.n, group: r.group, name: regionName(r.iso2, locale, r.name) })), [d, locale]);
  const members = useMemo(() => rows.filter((r) => group === "all" || r.group === group), [rows, group]);
  const ranked = useMemo(() => rankRows(members.map((r) => ({ key: r.iso3, name: r.name, value: r.n })), locale), [members, locale]);
  const picked = rows.find((r) => r.iso2 === address.get("country"));
  const rank = picked ? ranked.find((r) => r.key === picked.iso3)?.rank : undefined;
  const pick = (iso3: string | null) => setAddress({ country: iso3 === picked?.iso3 ? null : rows.find((r) => r.iso3 === iso3)?.iso2 });
  // a country outside the new selection is no longer shown as picked
  const chooseGroup = (g: OriginGroup) => setAddress({ group: g === "all" ? null : g, ...(g !== "all" && picked && picked.group !== g ? { country: null } : {}) });

  const legend = (g: "africa" | "outside") => {
    const v = rows.filter((r) => r.group === g).map((r) => r.n);
    if (!v.length || (group !== "all" && group !== g)) return null;
    return (
      <StepLegend
        title={t(g === "africa" ? "legendAfrica" : "legendOutside")}
        colors={RAMPS[g]}
        labels={classLabels(BREAKS.authorship, { locale, metric: "authorship", min: Math.min(...v) })}
        counts={classCounts(v, BREAKS.authorship)}
        perClass={g === "africa" || group === "outside"}
      />
    );
  };
  const pct = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  const light = d?.origin_full && focused(d.origin, d.origin_full);

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-9 pt-9 max-md:pt-6 lg:grid-cols-[330px_minmax(0,1fr)] lg:grid-rows-[auto_1fr_auto] lg:gap-x-12">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <h1 className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.02em]">{t("title")}</h1>
          <p className="mt-2.5 text-base leading-[1.45] text-ink-2">{t("lede")}</p>
          <div className="mt-5 flex items-center gap-4 lg:hidden">
            <label htmlFor="authors-group" className="text-md font-semibold">{t("show")}</label>
            <NativeSelect id="authors-group" value={group} onChange={(e) => chooseGroup(e.target.value as OriginGroup)} className="flex-1 sm:max-w-[320px]">
              {GROUPS.map((g) => <option key={g} value={g}>{t(`groups.${g}`)}</option>)}
            </NativeSelect>
          </div>
          <fieldset className="mt-7 border-t-2 border-foreground pt-3.5 max-lg:hidden">
            <legend className="float-left mb-2 w-full text-sm font-bold">{t("show")}</legend>
            <div className="clear-both space-y-1">
              {GROUPS.map((g) => (
                <label key={g} className="flex cursor-pointer items-center gap-2.5 py-1 text-base">
                  <input type="radio" name="group" value={g} checked={group === g} onChange={() => chooseGroup(g)} className="size-[18px] accent-primary" />
                  {t(`groups.${g}`)}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="min-w-0 max-lg:-mt-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {d ? (
            <WorldOriginMap
              rows={rows}
              group={group}
              selected={picked?.iso3 ?? null}
              onSelect={pick}
              zoom
              legend={false}
              labels={{ africa: t("groups.africa"), outside: t("groups.outside"), studies: c("studies") }}
              ariaLabel={t("mapAria")}
            />
          ) : (
            <Skeleton className="aspect-[640/282] w-full" />
          )}
          {d ? (
            <div className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
              {legend("africa")}
              {legend("outside")}
              <div className="flex flex-col justify-end gap-2 max-md:w-full">
                <LegendKey kind="zero" label={group === "all" ? t("none") : tm("outsideSelection")} />
                <LegendKey kind="island" label={tm("smallStates")} color="var(--seq-africa-2)" />
              </div>
            </div>
          ) : (
            <Skeleton className="mt-4 h-[74px] w-full" />
          )}

          <section ref={cardRef} aria-live="polite" className="mt-7 min-w-0 border-t-2 border-foreground pt-3.5">
            {picked ? (
              <div className="grid grid-cols-[minmax(0,260px)_minmax(0,1fr)_auto] items-baseline gap-x-8 gap-y-1.5 max-lg:grid-cols-1">
                <h2 className="text-xl font-bold leading-[1.2] tracking-[-0.01em]">{picked.name}</h2>
                <p className="max-w-[40em] text-md text-ink-2">
                  {t.rich("selected", { n: picked.n, b: (x) => <b className="font-semibold text-foreground">{x}</b> })}
                  {rank != null && ` ${t("rank", { rank, n: ranked.length, group })}`}
                </p>
                {picked.group === "africa" && (
                  <p className="max-lg:mt-1"><Link href={`/observatory/countries/${picked.iso2}`} className="link inline-flex items-center gap-1.5 text-md">{ta("open")}<ArrowRight aria-hidden="true" className="size-4" /></Link></p>
                )}
              </div>
            ) : (
              <p className="text-md text-ink-2">{t("pick")}</p>
            )}
          </section>
        </div>

        <SideField label={ta("ranking")} htmlFor="authors-search" className="flex min-w-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-2">
          <Input id="authors-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ta("search")} />
          {d ? (
            <RankList
              rows={ranked}
              query={q}
              selected={picked?.iso3 ?? null}
              onSelect={(iso3) => { pick(iso3); revealPicked(cardRef); }}
              format={(v) => f.number(v)}
              label={ta("ranking")}
              empty={ta("noMatch")}
              none="–"
              className="mt-2 max-lg:max-h-[420px] lg:min-h-[420px] lg:shrink lg:grow lg:basis-0"
            />
          ) : (
            <Skeleton className="mt-2 h-[420px] w-full" />
          )}
          <p className="mt-2.5 text-sm text-muted-foreground">{ta("rankNote")}</p>
        </SideField>

        <Block title={t("leads")} description={t("leadsDesc")} className="lg:col-start-2 lg:row-start-3">
          <LeadBars
            className="max-w-[820px]"
            rows={[
              { label: th("all"), origin: d?.origin },
              ...(!d || light ? [{ label: th("full"), origin: d?.origin_full }, { label: t("focused"), origin: light }] : []),
            ]}
          />
          {d && light && (
            <p className="mt-4 max-w-[46em] text-md text-ink-2">
              {t.rich("gap", {
                all: pct(d.origin.african_led_pct),
                full: pct(d.african_led_full_pct),
                light: pct(light.african_led_pct),
                gaps: (x) => <Link href="/observatory/gaps" className="link">{x}</Link>,
              })}
            </p>
          )}
          <ScopeHelp className="mt-3 max-w-[46em]" />
          {d && <p className="mt-3 text-sm text-muted-foreground">{t("assessed", { n: d.origin.assessed })} {t("roundNote")}</p>}
        </Block>
      </div>
    </div>
  );
}
