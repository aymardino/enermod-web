"use client";

import { useEffect } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type ToolDetail } from "@/lib/api";
import { capitalize, lowerFirst, useLabel, useListLabel } from "@/lib/labels";
import { regionName } from "@/lib/region-names";
import { track } from "@/lib/track";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { AfricaMap } from "@/components/observatory/africa-map";
import { OriginBar, RowBars, YearBars } from "@/components/observatory/charts";
import { Fact, Facts, SideBlock } from "@/components/observatory/facts";
import { Block, PageHead } from "@/components/observatory/page-head";
import { StudyTable } from "@/components/observatory/study-table";

const WRAP = "mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4";
const URL_RE = /https?:\/\/[^\s;,)\]]+/g;

function sources(text: string): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  for (const seg of (text || "").split(";")) {
    const m = seg.match(URL_RE);
    if (!m) continue;
    const url = m[0].replace(/\.$/, "");
    let label = seg.slice(0, seg.indexOf(url)).trim().replace(/^[\s:,(-]+|[\s:,)-]+$/g, "");
    if (!label) label = url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];
    out.push({ label, url });
  }
  return out;
}

/** A tool of the inventory: what it is for and what it asks of its users, then how the studies on
 *  African countries use it. */
export default function ToolView({ name }: { name: string }) {
  const t = useTranslations("observatory.tool");
  const nav = useTranslations("nav");
  const c = useTranslations("common");
  const locale = useLocale();
  const f = useFormatter();
  const label = useLabel();
  const list = useListLabel();
  const { data: d, isError, refetch } = useQuery<ToolDetail>({ queryKey: ["tool", name], queryFn: () => api.get(`/tools/${encodeURIComponent(name)}`), retry: false });
  useEffect(() => { if (d) track("tool_view", d.tool_name); }, [d]);
  const crumbs = [{ label: nav("observatory"), href: "/observatory" }, { label: nav("obs.tools"), href: "/observatory/tools" }, { label: d?.tool_name ?? name }];

  if (!d) {
    return (
      <div className={WRAP}>
        <PageHead crumbs={crumbs} title={name} />
        {isError ? <Block title={c("error")}><Button variant="outline" onClick={() => refetch()}>{c("retry")}</Button></Block> : <Skeleton className="h-[480px]" />}
      </div>
    );
  }

  const english = locale === "en" ? undefined : "en";
  const none = <span className="text-muted-foreground">{t("notRecorded")}</span>;
  const src = sources(d.info_source);
  const m = d.metrics;
  // "0", "on_request", "1575" → words and amounts
  const cost = !d.cost_usd || d.cost_usd === "not_applicable" ? "" : d.cost_usd === "0" ? t("costFree") : /^\d+$/.test(d.cost_usd) ? t("costAmount", { n: Number(d.cost_usd) }) : t.has(`costCode.${d.cost_usd}`) ? t(`costCode.${d.cost_usd}`) : d.cost_usd;
  const free = d.free_for_developing === "yes" && d.license !== "open_source" && d.license !== "free";
  const support = (["training", "helpdesk", "community"] as const).filter((k) => d[k === "training" ? "training_available" : k] === "yes").map((k) => t(k));
  const dependency = /^none$/i.test(d.proprietary_dependency) ? t("dependencyNone") : d.proprietary_dependency;
  const origins = d.origin_country.split(",").map((x) => x.trim()).filter((x) => x && x !== "not_applicable").map((x) => (x === "INT" ? t("international") : regionName(x, locale)));
  const typical = d.typical_results.split(/[;,]/).map((x) => x.replace(/_/g, " ").trim()).filter(Boolean).join(", ");
  const linked = d.often_linked.split(";").map((x) => x.replace(/\(\d+\)/, "").trim()).filter(Boolean).join(", ");
  const checked = /^\d{4}(-\d{2}){0,2}$/.test(d.info_date)
    ? f.dateTime(new Date(`${d.info_date}-01-01`.slice(0, 10)), { year: "numeric", month: d.info_date.length > 4 ? "long" : undefined, day: d.info_date.length > 7 ? "numeric" : undefined, timeZone: "UTC" })
    : d.info_date;

  return (
    <div className={WRAP}>
      <PageHead crumbs={crumbs} title={d.tool_name} lede={[d.full_name !== d.tool_name && d.full_name, d.origin_institution.replace(/,(?=\S)/g, ", ")].filter(Boolean).join(" · ")}>
        <p className="mt-3 max-w-[46em] text-md text-ink-2">
          {d.license && d.type && `${label("license", d.license)}, ${lowerFirst(label("type", d.type))}. `}{t("summary", { n: d.n_studies, c: d.countries.length })}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 text-md">
          {d.website_url && <Button size="lg" asChild><a href={d.website_url} target="_blank" rel="noreferrer">{t("website")}<ExternalLink aria-hidden="true" /></a></Button>}
          {d.repo_url && <a href={d.repo_url} target="_blank" rel="noreferrer" className="link py-1">{t("repository")}</a>}
          <Link href={`/contribute?kind=correction&tool=${encodeURIComponent(d.tool_name)}`} className="link py-1">{t("suggest")}</Link>
        </div>
      </PageHead>

      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-10">
          <Block title={t("about")}>
            <Facts>
              <Fact name={t("bestFor")}>{d.best_for ? list("bestfor", d.best_for) : none}</Fact>
              <Fact name={t("scale")}>{d.scale ? list("toolscale", d.scale) : none}</Fact>
              <Fact name={t("horizon")}>{d.time_horizon ? list("horizon", d.time_horizon) : none}</Fact>
              <Fact name={t("licence")} note={free ? t("freeLic") : undefined}>{label("license", d.license)}{cost && `, ${lowerFirst(cost)}`}</Fact>
              {dependency && <Fact name={t("dependency")}>{dependency}</Fact>}
              <Fact name={t("programming")}>{d.programming_required ? label("programming", d.programming_required) : none}</Fact>
              {d.learning_curve && d.learning_curve !== "not_applicable" && <Fact name={t("learning")}>{label("learning", d.learning_curve)}</Fact>}
              <Fact name={t("data")}>{d.data_intensity ? label("data_intensity", d.data_intensity) : none}</Fact>
              {d.os && d.os !== "not_applicable" && <Fact name={t("os")}>{list("os", d.os)}</Fact>}
              {d.training_available !== "not_applicable" && <Fact name={t("support")}>{support.length ? capitalize(support.join(", ")) : t("supportNone")}</Fact>}
              {d.doc_quality && d.doc_quality !== "not_applicable" && <Fact name={t("docs")}>{label("quality", d.doc_quality)}</Fact>}
              <Fact name={t("cooking")}>{label("yesno", d.clean_cooking_capable)}</Fact>
              <Fact name={t("financing")}>{d.financing_modelling ? label("financing", d.financing_modelling) : none}</Fact>
              {typical && <Fact name={t("typicalResults")}><span lang={english}>{capitalize(typical)}</span></Fact>}
              {origins.length > 0 && <Fact name={t("origin")}><span suppressHydrationWarning>{origins.join(", ")}</span></Fact>}
            </Facts>
          </Block>
          {(d.strengths || d.weaknesses) && (
            <Block title={t("judgement")} description={english ? t("inEnglish") : undefined}>
              <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
                {d.strengths && <div><h3 className="font-semibold">{t("strengths")}</h3><p lang={english} className="mt-1.5 text-md text-ink-2">{d.strengths}</p></div>}
                {d.weaknesses && <div><h3 className="font-semibold">{t("weaknesses")}</h3><p lang={english} className="mt-1.5 text-md text-ink-2">{d.weaknesses}</p></div>}
              </div>
            </Block>
          )}
        </div>

        <aside className="min-w-0 space-y-6">
          <SideBlock first title={t("trackerTitle")}>
            {m ? (
              <>
                <dl className="border-t border-border">
                  {([["stars", m.stars], ["forks", m.forks], ["issues", m.open_issues], ["contributors", m.contributors]] as const).filter(([, v]) => v != null).map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-4 border-b border-border py-2"><dt className="text-muted-foreground">{t(k)}</dt><dd className="font-semibold tabular-nums">{f.number(v as number)}</dd></div>
                  ))}
                  {m.last_commit_at && <div className="flex items-baseline justify-between gap-4 border-b border-border py-2"><dt className="text-muted-foreground">{t("lastCommit")}</dt><dd className="tabular-nums">{formatDate(m.last_commit_at, locale)}</dd></div>}
                </dl>
                {m.archived && <p>{t("archived")}</p>}
                <p className="text-sm text-muted-foreground">{t("fetched", { date: formatDate(m.fetched_at, locale) })}</p>
              </>
            ) : <p className="text-muted-foreground">{d.repo_url ? t("noMetricsYet") : t("noRepo")}</p>}
          </SideBlock>
          <SideBlock title={t("sources")}>
            {src.length ? src.map((s) => <p key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="link">{s.label}</a></p>) : <p className="text-muted-foreground">{t("sourcesInventory", { n: d.n_studies })}</p>}
            {checked && <p className="text-sm text-muted-foreground">{t("checked", { date: checked })}</p>}
          </SideBlock>
        </aside>

        {d.n_studies > 0 && (
          <div className="min-w-0 space-y-10 lg:col-span-2">
            <Block title={t("usageTitle")} description={t("usageLede")}>
              <div className="grid gap-x-12 gap-y-9 xl:grid-cols-2">
                <div className="min-w-0">
                  <h3 className="font-semibold">{t("byYear")}</h3>
                  <YearBars className="mt-2" rows={d.by_year} stacked height={300} labels={{ studies: c("studies"), full: c("full"), light: c("light") }} ariaLabel={t("byYear")} />
                  <h3 className="mt-8 font-semibold">{t("whoUses")}</h3>
                  <div className="mt-3"><OriginBar origin={d.origin} labels={{ african_led: label("origin", "african_led"), mixed: label("origin", "mixed"), non_african: label("origin", "non_african") }} /></div>
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold">{t("whereUsed")}</h3>
                  <AfricaMap africaOnly metric="studies" className="mt-2 max-w-[600px]" data={d.countries.map((x) => ({ iso3: x.iso3, value: x.studies, label: x.name, href: `/observatory/countries/${x.iso2}` }))} />
                </div>
              </div>
              {(d.co_used.length > 0 || linked) && (
                <div className="mt-9">
                  <h3 className="font-semibold">{t("coUsed")}</h3>
                  {d.co_used.length > 0
                    ? <RowBars className="mt-2 max-w-[760px]" rows={d.co_used.map((x) => ({ label: x.tool, value: x.studies, href: `/observatory/tools/${encodeURIComponent(x.tool)}` }))} />
                    : <p className="mt-1.5 text-md text-ink-2">{linked}</p>}
                </div>
              )}
            </Block>
            <Block title={d.n_studies > d.studies.length ? t("studiesLatest", { shown: d.studies.length, n: d.n_studies }) : t("studiesTitle", { n: d.n_studies })}>
              <StudyTable rows={d.studies} hide="tools" />
              {d.n_studies > d.studies.length && <p className="mt-4"><Link href={`/observatory/studies?tool=${encodeURIComponent(d.tool_name)}`} className="link py-1 text-md">{t("allStudies", { n: d.n_studies })}</Link></p>}
            </Block>
          </div>
        )}
      </div>
    </div>
  );
}
