"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { api, type Overview } from "@/lib/api";
import { Skeleton } from "@/components/ui/misc";
import { BREAKS, RAMPS, classCounts, classLabels } from "@/components/observatory/map-classes";
import { LegendKey, StepLegend } from "@/components/observatory/map-legend";
import { OriginBar } from "@/components/observatory/charts";
import { Block } from "@/components/observatory/page-head";
import { RankList, rankRows, SideField, SIDE_INPUT } from "@/components/observatory/rank-list";
import { AFRICA_COUNTRIES, countryInfo } from "@/components/observatory/study-card";
import { WorldOriginMap, type OriginGroup, type OriginRow } from "@/components/observatory/world-map";

const GROUPS: OriginGroup[] = ["all", "africa", "outside"];
const WRAP = "mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4";

/** Where the authors of the studies work: the world map of their institutions' countries, the
 *  ranking next to it, and who leads the studies. */
export default function AuthorsPage() {
  const t = useTranslations("observatory.authors");
  const ta = useTranslations("observatory.atlas");
  const tc = useTranslations("ui.chart");
  const tm = useTranslations("ui.map");
  const td = useTranslations("observatory.dashboard");
  const c = useTranslations("common");
  const locale = useLocale();
  const ov = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") });
  const [group, setGroup] = useState<OriginGroup>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const d = ov.data;

  // country names in the visitor's language: the shared list for Africa, the browser's region names elsewhere
  const rows: OriginRow[] = useMemo(() => {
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
  const members = useMemo(() => rows.filter((r) => group === "all" || r.group === group), [rows, group]);
  const ranked = useMemo(() => rankRows(members.map((r) => ({ key: r.iso3, name: r.name, value: r.n })), locale), [members, locale]);
  const picked = sel ? rows.find((r) => r.iso3 === sel) : undefined;
  const pickedRank = sel ? ranked.find((r) => r.key === sel) : undefined;
  const chooseGroup = (g: OriginGroup) => {
    setGroup(g);
    if (sel && g !== "all" && rows.find((r) => r.iso3 === sel)?.group !== g) setSel(null);
  };
  const legend = (g: "africa" | "outside") => {
    const v = rows.filter((r) => r.group === g).map((r) => r.n);
    if (!v.length || (group !== "all" && group !== g)) return null;
    return (
      <StepLegend
        title={t(g === "africa" ? "legendAfrica" : "legendOutside")}
        colors={RAMPS[g]}
        labels={classLabels(BREAKS.authorship, { locale, metric: "authorship", min: Math.min(...v) })}
        counts={classCounts(v, BREAKS.authorship)}
      />
    );
  };

  return (
    <div className={WRAP}>
      <div className="grid grid-cols-[330px_minmax(0,1fr)] gap-x-12 gap-y-8 pt-9 max-lg:grid-cols-1 max-md:pt-6">
        <aside className="min-w-0">
          <h1 className="text-balance text-[34px] font-bold leading-[1.12] tracking-[-0.02em]">{t("title")}</h1>
          <p className="mt-2.5 text-[17px] leading-[1.45] text-ink-2">{t("lede")}</p>

          <fieldset className="mt-7 border-t-2 border-foreground pt-3.5">
            <legend className="float-left mb-2 w-full text-[15px] font-bold">{t("show")}</legend>
            <div className="clear-both space-y-1">
              {GROUPS.map((g) => (
                <label key={g} className="flex cursor-pointer items-center gap-2.5 py-1 text-[16.5px]">
                  <input type="radio" name="group" value={g} checked={group === g} onChange={() => chooseGroup(g)} className="size-[18px] accent-primary" />
                  {t(`groups.${g}`)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-6 space-y-5">
            {d ? (
              <>
                {legend("africa")}
                {legend("outside")}
                <div className="flex flex-col gap-2">
                  <LegendKey kind="zero" label={group === "all" ? t("none") : tm("outsideSelection")} />
                  <LegendKey kind="island" label={tm("smallStates")} color="var(--seq-africa-2)" />
                </div>
              </>
            ) : (
              <Skeleton className="h-[180px] w-full" />
            )}
          </div>

          <SideField label={ta("ranking")} htmlFor="authors-search" className="mt-7">
            <input id="authors-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ta("search")} className={SIDE_INPUT} />
          </SideField>
          {d ? (
            <RankList rows={ranked} query={q} selected={sel} onSelect={setSel} format={(v) => new Intl.NumberFormat(locale).format(v)} empty={ta("noMatch")} none="–" className="mt-2 max-h-[420px]" />
          ) : (
            <Skeleton className="mt-2 h-[420px] w-full" />
          )}
          <p className="mt-2.5 text-[14.5px] leading-[1.45] text-muted-foreground">{ta("rankNote")}</p>
        </aside>

        <div className="min-w-0">
          {d ? (
            <WorldOriginMap
              rows={rows}
              group={group}
              selected={sel}
              onSelect={(iso3) => setSel((cur) => (cur === iso3 ? null : iso3))}
              zoom
              legend={false}
              labels={{ africa: t("groups.africa"), outside: t("groups.outside"), studies: c("studies") }}
              ariaLabel={t("mapAria")}
            />
          ) : (
            <Skeleton className="aspect-[640/300] w-full" />
          )}

          <div className="mt-10 grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-x-12 gap-y-9 max-xl:grid-cols-1">
            <section aria-live="polite" className="min-w-0 border-t-2 border-foreground pt-4">
              {picked ? (
                <>
                  <p className="text-[14.5px] text-muted-foreground">{t(`groups.${picked.group}`)}</p>
                  <h2 className="mt-1 text-[28px] font-bold leading-[1.15] tracking-[-0.015em]">{picked.name}</h2>
                  <p className="mt-3 text-[40px] font-bold leading-none tracking-[-0.02em] tabular-nums">{tc("nStudies", { n: picked.n })}</p>
                  <p className="mt-3 max-w-[32em] text-[16.5px] leading-[1.5] text-ink-2">{t("selected", { n: picked.n })}</p>
                  {pickedRank?.rank != null && (
                    <p className="mt-1.5 text-[16.5px] leading-[1.5] text-ink-2">{t("rank", { rank: pickedRank.rank, n: ranked.length, group })}</p>
                  )}
                </>
              ) : (
                <p className="text-[16.5px] leading-[1.5] text-ink-2">{t("pick")}</p>
              )}
            </section>

            <Block title={t("leads")} description={t("leadsDesc")}>
              {d ? (
                <>
                  <OriginBar origin={d.origin} labels={{ african_led: td("origin.africanLed"), mixed: td("origin.mixed"), non_african: td("origin.nonAfrican") }} />
                  <p className="mt-3 text-[14.5px] leading-[1.45] text-muted-foreground">
                    {t("assessed", { n: d.origin.assessed })} {t("roundNote")}
                  </p>
                </>
              ) : (
                <Skeleton className="h-44 w-full" />
              )}
            </Block>
          </div>
        </div>
      </div>
    </div>
  );
}
