"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Download, Search as SearchIcon } from "lucide-react";
import { useAddress } from "@/lib/address";
import { api, type Facets, type StudyPage } from "@/lib/api";
import { lowerFirst, useLabel } from "@/lib/labels";
import { STUDY_FLAGS, STUDY_LISTS, STUDY_SORTS, PAGE_SIZES, studyFilters, studyListQuery, studyListState, type StudyList } from "@/lib/studies-query";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { NativeSelect } from "@/components/ui/select";
import { ActiveFilters, CheckList, FilterColumn, FilterGroup, FilterSheet, YearRange } from "@/components/observatory/filters";
import { Block, PageHead } from "@/components/observatory/page-head";
import { ScopeHelp } from "@/components/observatory/scope-help";
import { StudyTable } from "@/components/observatory/study-table";
import { AFRICA_COUNTRIES, countryInfo } from "@/data/africa-countries";

/** Two short groups, always open, then those closed until asked for, with the field of the API that counts them. */
const GROUPS = [
  { key: "level", facet: "level", folded: false }, { key: "scale", facet: "scale", folded: false },
  { key: "category", facet: "study_category" }, { key: "open_source", facet: "open_source" }, { key: "approach", facet: "approach" }, { key: "method", facet: "method" },
] as const;
/** The words of the label file for each group of values. */
const LABELS: Partial<Record<StudyList, string>> = { level: "level", category: "category", scale: "scale", open_source: "open_source", approach: "approach", method: "method", feature: "feature", tech: "tech" };

/** The inventory as a list: search, filters, order and page all live in the address, so that Back
 *  from a study finds the list as it was, and a link shares it. */
export default function StudiesView() {
  const t = useTranslations("observatory.studies");
  const c = useTranslations("common");
  const label = useLabel();
  const locale = useLocale();
  const asked = useSearchParams().toString();
  const [params, setAddress] = useAddress(asked ? `?${asked}` : "");
  /** Any change to what is listed starts again from the first page. */
  const pick = (patch: Record<string, string | string[] | null>) => setAddress({ page: null, ...patch });

  const query = studyListQuery(params);
  const filters = studyFilters(params);
  const { sort, page, pageSize } = studyListState(params);
  const list = useQuery<StudyPage>({ queryKey: ["studies", query], queryFn: () => api.get(`/studies${query}`), placeholderData: (prev) => prev });
  const facets = useQuery<Facets>({ queryKey: ["facets", filters], queryFn: () => api.get(`/studies/facets${filters}`), placeholderData: (prev) => prev, staleTime: 600_000 });
  const d = list.data;
  const f = facets.data;

  // The search waits for a pause in the typing; the field keeps what is being typed meanwhile.
  const q = params.get("q") ?? "";
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (typed === null) return;
    const wait = setTimeout(() => {
      setAddress({ q: typed.trim() ? typed : null, page: null });
      setTyped(null);
      if (typed.trim()) track("search", typed.trim().slice(0, 80));
    }, 300);
    return () => clearTimeout(wait);
  }, [typed, setAddress]);

  // A page number past the end (an old link, fewer studies since) moves to the last page.
  useEffect(() => {
    if (d && !list.isPlaceholderData && d.pages > 0 && page > d.pages) setAddress({ page: d.pages > 1 ? String(d.pages) : null });
  }, [d, list.isPlaceholderData, page, setAddress]);

  // A new page starts at the top of the results, whichever pager was used.
  const top = useRef<HTMLDivElement>(null);
  const toTop = () => {
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
  };

  const countryName = (iso: string, fallback = iso) => (AFRICA_COUNTRIES[iso] ? countryInfo(iso, locale).name : fallback);
  const colon = locale === "fr" ? " : " : ": ";
  const nameOf = (key: StudyList, v: string) => {
    if (key === "country") return countryName(v);
    if (key === "tool") return v;
    const word = label(LABELS[key] ?? key, v);
    // "Mixed" or "National" say nothing alone
    return ["scale", "open_source", "approach", "method"].includes(key) ? `${t(`group.${key}`)}${colon}${lowerFirst(word)}` : word;
  };
  const lo = params.get("year_min"), hi = params.get("year_max");
  const inForce = [
    ...STUDY_LISTS.flatMap((k) => params.getAll(k).map((v) => ({ key: `${k}:${v}`, label: nameOf(k, v), remove: () => pick({ [k]: params.getAll(k).filter((x) => x !== v) }) }))),
    ...(lo || hi ? [{ key: "years", label: lo && hi ? `${lo}–${hi}` : lo ? t("since", { y: lo }) : t("until", { y: hi ?? "" }), remove: () => pick({ year_min: null, year_max: null }) }] : []),
    ...STUDY_FLAGS.filter((k) => params.get(k) === "true").map((k) => ({ key: k, label: t(`flag.${k}`), remove: () => pick({ [k]: null }) })),
  ];
  const clear = () => pick({ ...Object.fromEntries([...STUDY_LISTS, ...STUDY_FLAGS].map((k) => [k, null])), year_min: null, year_max: null });
  const clearAll = () => {
    setTyped(null);
    clear();
    setAddress({ q: null });
  };

  /** The most frequent first beside the other filters in force, so that the first lines are the useful ones. */
  const byCount = <T extends { n: number }>(rows: T[] = []) => [...rows].sort((a, b) => b.n - a.n);
  const many = (k: StudyList) => ({ value: params.getAll(k), onChange: (v: string[]) => pick({ [k]: v }) });
  const marks = (k: "feature" | "tech", values: string[]) => values.map((v) => ({ value: v, label: label(k, v), n: f?.yes?.[v] }));
  const groups = f && (
    <>
      <FilterGroup label={t("group.country")}>
        <CheckList label={t("group.country")} search={t("findCountry")} limit={4} {...many("country")} options={byCount(f.countries).map((o) => ({ value: o.value, label: countryName(o.value, o.name), n: o.n }))} />
      </FilterGroup>
      <FilterGroup label={t("group.tool")}>
        <CheckList label={t("group.tool")} search={t("findTool")} limit={4} {...many("tool")} options={byCount(f.tools).map((o) => ({ value: o.value, label: o.value, n: o.n }))} />
      </FilterGroup>
      <FilterGroup label={t("group.year")}>
        <YearRange
          min={f.year_min}
          max={f.year_max}
          value={[Number(lo) || f.year_min, Number(hi) || f.year_max]}
          onChange={([a, b]) => pick({ year_min: a > f.year_min ? String(a) : null, year_max: b < f.year_max ? String(b) : null })}
          label={t("group.year")}
        />
      </FilterGroup>
      {GROUPS.map(({ key, facet, ...g }) => (
        <FilterGroup key={key} folded={!("folded" in g)} label={t(`group.${key}`)} active={params.getAll(key).length}>
          <CheckList label={t(`group.${key}`)} {...many(key)} options={f[facet].map((o) => ({ value: o.value, label: label(LABELS[key] ?? key, o.value), n: o.n }))} />
          {key === "level" && <ScopeHelp className="mt-1.5" />}
        </FilterGroup>
      ))}
      <FilterGroup folded label={t("group.feature")} active={params.getAll("feature").length}>
        <CheckList label={t("group.feature")} {...many("feature")} options={marks("feature", [...f.features, "clean_cooking"])} />
      </FilterGroup>
      <FilterGroup folded label={t("group.tech")} active={params.getAll("tech").length}>
        <CheckList label={t("group.tech")} {...many("tech")} options={marks("tech", f.tech)} />
      </FilterGroup>
      <FilterGroup folded label={t("group.policy")} active={STUDY_FLAGS.filter((k) => params.get(k) === "true").length}>
        <CheckList
          label={t("group.policy")}
          value={STUDY_FLAGS.filter((k) => params.get(k) === "true")}
          onChange={(v) => pick(Object.fromEntries(STUDY_FLAGS.map((k) => [k, v.includes(k) ? "true" : null])))}
          options={STUDY_FLAGS.map((k) => ({ value: k, label: t(`flag.${k}`), n: f.yes?.[k] }))}
        />
      </FilterGroup>
    </>
  );
  const narrowed = inForce.length > 0 || q !== "";

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4">
      <PageHead section="studies" title={t("title")} lede={t("lede")} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <FilterColumn title={t("filters")} skipTo="results">{groups ?? <Skeleton className="mt-4 h-[560px]" />}</FilterColumn>
        <div ref={top} id="results" tabIndex={-1} className="min-w-0 scroll-mt-20 focus-visible:outline-none">
          <div className="grid grid-cols-[minmax(0,1fr)_230px] gap-x-4 gap-y-4 max-lg:grid-cols-[auto_minmax(0,1fr)]">
            <div className="min-w-0 max-lg:col-span-2">
              <Label htmlFor="studies-q">{t("searchLabel")}</Label>
              <div className="relative">
                <SearchIcon aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
                <Input id="studies-q" type="search" value={typed ?? q} onChange={(e) => setTyped(e.target.value)} placeholder={t("searchPlaceholder")} className="pl-10" />
              </div>
            </div>
            {groups && (
              <FilterSheet title={t("filters")} active={inForce.length} onReset={inForce.length ? clear : undefined} done={t("see", { n: f.total ?? d?.total ?? 0 })} className="self-end">
                {groups}
              </FilterSheet>
            )}
            <div className="min-w-0 max-lg:col-start-2">
              <Label htmlFor="studies-sort">{t("sortLabel")}</Label>
              <NativeSelect id="studies-sort" value={sort} onChange={(e) => pick({ sort: e.target.value === "year_desc" ? null : e.target.value })}>
                {STUDY_SORTS.map((x) => <option key={x} value={x}>{t(`sort.${x}`)}</option>)}
              </NativeSelect>
            </div>
          </div>

          <div className="mt-4 empty:hidden"><ActiveFilters items={inForce} onClear={clear} /></div>

          {!d ? (
            list.isError ? (
              <Block className="mt-6" title={c("error")}><Button variant="outline" onClick={() => list.refetch()}>{c("retry")}</Button></Block>
            ) : (
              <Skeleton className="mt-6 h-[900px]" />
            )
          ) : (
            <>
              <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-1">
                <p className="text-md" aria-live="polite">
                  <b className="font-semibold">{t("count", { n: d.total })}</b>
                  {narrowed && f && <span className="text-muted-foreground"> {t("outOf", { n: f.inventory ?? 0 })}</span>}
                </p>
                <div className="flex flex-wrap items-center gap-x-6">
                  {d.total > 0 && (
                    <a href={api.url(`/export/studies.csv${filters}`)} onClick={() => track("download", "studies.csv")} className="link inline-flex min-h-11 items-center gap-2 text-md">
                      <Download aria-hidden="true" strokeWidth={1.75} className="size-[18px]" />{t("download")}
                    </a>
                  )}
                  {d.pages > 1 && <Pagination compact className="max-md:hidden" page={page} pages={d.pages} onChange={(p) => { setAddress({ page: p > 1 ? String(p) : null }); toTop(); }} />}
                </div>
              </div>
              {d.total === 0 ? (
                <div className="mt-2 border-t-2 border-rule py-6">
                  {q && <p className="max-w-[46em] text-lg leading-[1.45]">{t("emptySearch", { q })}</p>}
                  {inForce.length > 0 && <p className={cn("max-w-[46em] text-lg leading-[1.45]", q && "mt-2")}>{t("emptyHint")}</p>}
                  <Button variant="outline" className="mt-5" onClick={clearAll}>{t("showAll")}</Button>
                </div>
              ) : (
                <div className={cn("mt-1", list.isPlaceholderData && "opacity-60")} aria-busy={list.isPlaceholderData}>
                  <StudyTable rows={d.items} />
                </div>
              )}
              {d.total > 0 && (d.pages > 1 || pageSize !== 25) && (
                <Pagination
                  className="mt-6"
                  page={page}
                  pages={d.pages}
                  onChange={(p) => { setAddress({ page: p > 1 ? String(p) : null }); toTop(); }}
                  pageSize={pageSize}
                  pageSizes={PAGE_SIZES}
                  onPageSize={(n) => { pick({ page_size: n === 25 ? null : String(n) }); toTop(); }}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
