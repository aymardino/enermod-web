"use client";

import { useMemo } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type ToolRow } from "@/lib/api";
import { useAddress } from "@/lib/address";
import { lowerFirst, useLabel, useListLabel } from "@/lib/labels";
import { track } from "@/lib/track";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Sparkline } from "@/components/observatory/charts";
import { Block, PageHead } from "@/components/observatory/page-head";

const SORTS = ["studies", "recent", "views", "stars", "name"] as const;
type Sort = (typeof SORTS)[number];
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const wide = "max-lg:hidden";
/** Rows drawn before the visitor asks for the others. */
const FIRST = 25;

/** Every tool of the inventory in one table; the search, the two lists and the order stay in the address. */
export default function ToolsView() {
  const t = useTranslations("observatory.tools");
  const c = useTranslations("common");
  const f = useFormatter();
  const locale = useLocale();
  const label = useLabel();
  const list = useListLabel();
  const [params, setAddress] = useAddress();
  const { data, isError, refetch } = useQuery<{ items: ToolRow[]; n_tools: number; n_used: number }>({ queryKey: ["tools"], queryFn: () => api.get("/tools") });
  const all = useMemo(() => data?.items ?? [], [data]);
  const q = params.get("q") ?? "";
  const licence = params.get("licence") ?? "";
  const type = params.get("type") ?? "";
  const sort = (SORTS as readonly string[]).includes(params.get("sort") ?? "") ? (params.get("sort") as Sort) : "studies";

  const rows = useMemo(() => {
    const needle = fold(q.trim());
    const by: Record<Sort, (a: ToolRow, b: ToolRow) => number> = {
      studies: (a, b) => b.n_studies - a.n_studies,
      recent: (a, b) => b.recent - a.recent,
      views: (a, b) => b.views_30d - a.views_30d,
      stars: (a, b) => (b.metrics?.stars ?? -1) - (a.metrics?.stars ?? -1),
      name: () => 0,
    };
    const names = new Intl.Collator(locale);
    return all
      .filter((x) => !needle || fold(`${x.tool_name} ${x.full_name} ${list("bestfor", x.best_for)}`).includes(needle))
      .filter((x) => (!licence || x.license === licence) && (!type || x.type === type))
      .sort((a, b) => by[sort](a, b) || names.compare(a.tool_name, b.tool_name));
  }, [all, q, licence, type, sort, locale, list]);

  const choices = (k: "license" | "type") => {
    const n = new Map<string, number>();
    for (const x of all) if (x[k]) n.set(x[k], (n.get(x[k]) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  };
  const open = all.filter((x) => x.license === "open_source").length;
  const tracked = all.filter((x) => x.metrics).length;
  const popular = [...all].filter((x) => x.views_30d > 0).sort((a, b) => b.views_30d - a.views_30d).slice(0, 5);
  const filtered = !!(q || licence || type);
  const shown = params.get("all") ? rows : rows.slice(0, FIRST);
  const span = all[0]?.span;
  const quiet = "field-label mb-2 max-sm:sr-only";

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4">
      <PageHead section="tools" title={t("title")} lede={t("lede")}>
        {data && <p className="mt-3 max-w-[46em] text-md text-ink-2">{t("summary", { n: data.n_tools, used: data.n_used, unused: data.n_tools - data.n_used, open })}{tracked > 0 && ` ${t("tracked", { n: tracked })}`}</p>}
        <p className="mt-5 flex flex-wrap gap-x-7 gap-y-2 text-md">
          <Link href="/observatory/recommender" className="link py-1">{t("choose")}</Link>
          <a href={api.url("/export/tools.csv")} onClick={() => track("download", "tools.csv")} className="link inline-flex items-center gap-2 py-1"><Download aria-hidden="true" className="size-4" />{t("download")}</a>
        </p>
      </PageHead>

      <div className="grid gap-x-6 gap-y-4 border-t-2 max-sm:gap-y-2.5 border-foreground pt-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0">
          <label htmlFor="tools-q" className="field-label mb-2">{t("search")}</label>
          <Input id="tools-q" type="search" value={q} onChange={(e) => setAddress({ q: e.target.value })} placeholder={t("searchHint")} />
        </div>
        {(["license", "type"] as const).map((k) => (
          <div key={k} className="min-w-0">
            <label htmlFor={`tools-${k}`} className={quiet}>{k === "license" ? t("licence") : t("type")}</label>
            <NativeSelect id={`tools-${k}`} value={k === "license" ? licence : type} onChange={(e) => setAddress({ [k === "license" ? "licence" : "type"]: e.target.value })}>
              <option value="">{k === "license" ? t("allLicences") : t("allTypes")}</option>
              {choices(k).map(([v, n]) => <option key={v} value={v}>{label(k, v)} ({f.number(n)})</option>)}
            </NativeSelect>
          </div>
        ))}
        <div className="min-w-0">
          <label htmlFor="tools-sort" className={quiet}>{t("sortLabel")}</label>
          <NativeSelect id="tools-sort" value={sort} onChange={(e) => setAddress({ sort: e.target.value === "studies" ? null : e.target.value })}>
            {SORTS.map((k) => <option key={k} value={k}>{t(`sort.${k}`)}</option>)}
          </NativeSelect>
        </div>
      </div>

      {data && (
        <div className="mt-5 flex flex-wrap items-baseline gap-x-4 text-md text-muted-foreground">
          <p aria-live="polite">{t("showing", { n: rows.length })}</p>
          {filtered && <button type="button" onClick={() => setAddress({ q: null, licence: null, type: null })} className="link py-1">{t("clear")}</button>}
        </div>
      )}
      <div className="mt-3">
        {!data ? (
          isError ? <Block title={c("error")}><Button variant="outline" onClick={() => refetch()}>{c("retry")}</Button></Block> : <Skeleton className="h-[640px]" />
        ) : rows.length === 0 ? (
          <p className="border-t-2 border-rule py-6 text-md">{t("none")}</p>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>{t("tool")}</TH>
                <TH lowPriority>{t("type")}</TH>
                <TH lowPriority>{t("licence")}</TH>
                <TH className={wide}>{t("programming")}</TH>
                <TH numeric>{t("africaStudies")}</TH>
                <TH className={wide}>{span ? t("trendSpan", { from: String(span[0]), to: String(span[1]) }) : t("trend")}</TH>
                <TH className={wide}>{t("repo")}</TH>
              </TR>
            </THead>
            <TBody>
              {shown.map((x) => (
                <TR key={x.tool_name}>
                  <TD className="whitespace-normal py-3 align-top [overflow-wrap:anywhere] md:min-w-[230px]">
                    <Link href={`/observatory/tools/${encodeURIComponent(x.tool_name)}`} className="font-semibold text-foreground no-underline hover:text-link hover:underline">{x.tool_name}</Link>
                    {x.full_name && x.full_name !== x.tool_name && <span className="mt-0.5 block text-sm text-muted-foreground">{x.full_name}</span>}
                    <span className="mt-0.5 block text-sm text-ink-2 md:hidden">{[x.license && label("license", x.license), x.type && lowerFirst(label("type", x.type))].filter(Boolean).join(", ")}</span>
                  </TD>
                  <TD lowPriority className="whitespace-normal py-3 align-top text-sm">{label("type", x.type)}</TD>
                  <TD lowPriority className="whitespace-normal py-3 align-top text-sm lg:min-w-[250px]">
                    {label("license", x.license)}
                    {x.free_for_developing === "yes" && x.license !== "open_source" && x.license !== "free" && <span className="block text-muted-foreground">{t("freeLic")}</span>}
                  </TD>
                  <TD className={`${wide} py-3 align-top text-sm`}>{label("programming", x.programming_required)}</TD>
                  <TD numeric className="py-3 align-top font-semibold">{f.number(x.n_studies)}</TD>
                  <TD className={`${wide} py-3 align-top`}>{x.n_studies > 0 ? <Sparkline values={x.sparkline} /> : <span className="text-sm text-muted-foreground">–</span>}</TD>
                  <TD className={`${wide} py-3 align-top text-sm`}>
                    {x.metrics?.stars != null
                      ? <a href={x.repo_url} target="_blank" rel="noreferrer" className="link">{t("stars", { n: x.metrics.stars })}</a>
                      : x.repo_url
                        ? <a href={x.repo_url} target="_blank" rel="noreferrer" className="link">{t("repoLink")}</a>
                        : <span className="text-muted-foreground">–</span>}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </div>
      {rows.length > shown.length && (
        <Button variant="outline" className="mt-5" onClick={() => setAddress({ all: "1" })}>{t("showRest", { n: rows.length - shown.length })}</Button>
      )}
      <p className="mt-5 max-w-[60em] text-sm text-muted-foreground">{t("caption")}</p>
      {popular.length > 0 && (
        <p className="mt-5 text-md text-ink-2">
          {t("popular")} {popular.map((x, i) => <span key={x.tool_name}>{i > 0 && ", "}<Link href={`/observatory/tools/${encodeURIComponent(x.tool_name)}`} className="link">{x.tool_name}</Link></span>)}
        </p>
      )}
    </div>
  );
}
