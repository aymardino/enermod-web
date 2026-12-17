"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Download, Search as SearchIcon } from "lucide-react";
import { api, qs, type Facets, type StudyCard as StudyRow, type StudyPage } from "@/lib/api";
import { Link } from "@/i18n/navigation";
import { useLabel } from "@/lib/labels";
import { track } from "@/lib/track";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Key, type KeyKind } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { ChipGroup, FilterPanel, Toggle, YearRange } from "@/components/observatory/filters";
import { AFRICA_COUNTRIES, countryInfo } from "@/components/observatory/study-card";
import { SIDE_INPUT } from "@/components/observatory/rank-list";
import { cn } from "@/lib/utils";
import { PageHead } from "@/components/observatory/page-head";

const SORTS = ["year_desc", "year_asc", "title", "recent", "id"];
const PAGE_SIZES = [25, 50, 100];

export default function StudiesPage() {
  return <Suspense fallback={<div className="mx-auto max-w-[1800px] px-4 py-8 lg:px-12"><Skeleton className="h-96" /></div>}><Studies /></Suspense>;
}

function Studies() {
  const t = useTranslations("observatory.studies");
  const c = useTranslations("common");
  const label = useLabel();
  const locale = useLocale();
  const sp = useSearchParams();
  const facets = useQuery<Facets>({ queryKey: ["facets"], queryFn: () => api.get("/studies/facets"), staleTime: 600_000 });
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [debounced, setDebounced] = useState(q);
  // The year range defaults to the facets' bounds until the visitor moves a slider.
  // The whole state of the list (search, filters, sort, page, page size) lives in the address too, so that
  // coming back from a study, or sharing the link, finds the list as it was left.
  const [yearsPicked, setYears] = useState<[number, number] | null>(() => {
    const lo = Number(sp.get("year_min")), hi = Number(sp.get("year_max"));
    return sp.get("year_min") && sp.get("year_max") && Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null;
  });
  const yearMin = facets.data?.year_min ?? 2000;
  const yearMax = facets.data?.year_max ?? 2026;
  const years = useMemo<[number, number]>(() => yearsPicked ?? [yearMin, yearMax], [yearsPicked, yearMin, yearMax]);
  const [levels, setLevels] = useState<string[]>(sp.getAll("level"));
  const [scales, setScales] = useState<string[]>(sp.getAll("scale"));
  const [approaches, setApproaches] = useState<string[]>(sp.getAll("approach"));
  const [methods, setMethods] = useState<string[]>(sp.getAll("method"));
  const [lics, setLics] = useState<string[]>(sp.getAll("open_source"));
  const [cats, setCats] = useState<string[]>(sp.getAll("category"));
  const [countries, setCountries] = useState<string[]>(sp.getAll("country"));
  const [tools, setTools] = useState<string[]>(sp.getAll("tool"));
  const [features, setFeatures] = useState<string[]>(sp.getAll("feature"));
  const [techs, setTechs] = useState<string[]>(sp.getAll("tech"));
  const [flags, setFlags] = useState(() => ({
    sdg7: sp.get("sdg7") === "true", sdg13: sp.get("sdg13") === "true", ndc: sp.get("ndc") === "true",
    local: sp.get("local") === "true", grey: sp.get("grey") === "true",
  }));
  const [sort, setSort] = useState(() => { const v = sp.get("sort") ?? ""; return SORTS.includes(v) ? v : "year_desc"; });
  const [pageSize, setPageSize] = useState(() => { const n = Number(sp.get("page_size")); return PAGE_SIZES.includes(n) ? n : 25; });
  // Pagination is scoped to the current filter set: changing any filter (or the page size) brings the list back to page 1.
  // The years count only once picked, so the facets' bounds arriving after the first render do not reset the page.
  const filterKey = JSON.stringify([debounced, yearsPicked, levels, scales, approaches, methods, lics, cats, countries, tools, features, techs, flags, sort, pageSize]);
  const [pageState, setPageState] = useState(() => ({ key: filterKey, page: Math.max(1, Math.floor(Number(sp.get("page"))) || 1) }));
  const page = pageState.key === filterKey ? pageState.page : 1;
  // A new page starts at the top of the results, whichever pager was used.
  const resultsTop = useRef<HTMLDivElement>(null);
  const toResultsTop = () => {
    const el = resultsTop.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  };
  const setPage = (p: number) => {
    setPageState({ key: filterKey, page: p });
    toResultsTop();
  };
  const changePageSize = (n: number) => {
    setPageSize(n);
    toResultsTop();
  };
  useEffect(() => { const h = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(h); }, [q]);
  useEffect(() => { if (debounced) track("search", debounced.slice(0, 80)); }, [debounced]);
  const query = useMemo(() => qs({
    q: debounced, year_min: years[0], year_max: years[1], level: levels, scale: scales, approach: approaches, method: methods, open_source: lics,
    category: cats, country: countries, tool: tools, feature: features, tech: techs, sdg7: flags.sdg7, sdg13: flags.sdg13, ndc: flags.ndc, local: flags.local,
    grey: flags.grey ? "true" : undefined, sort, page, page_size: pageSize,
  }), [debounced, years, levels, scales, approaches, methods, lics, cats, countries, tools, features, techs, flags, sort, page, pageSize]);
  const data = useQuery<StudyPage>({ queryKey: ["studies", query], queryFn: () => api.get(`/studies${query}`), placeholderData: (prev) => prev });
  // A page number past the end (an old link, fewer results since) moves to the last page instead of an empty list.
  const lastPage = data.data && !data.isPlaceholderData && data.data.total > 0 ? data.data.pages : null;
  if (lastPage !== null && page > lastPage) setPageState({ key: filterKey, page: lastPage });
  // Mirror the state in the address without a new history entry: Back from a study returns here as it was,
  // and Back from here leaves the page rather than stepping through every filter change.
  const address = useMemo(() => qs({
    q: debounced, year_min: yearsPicked?.[0], year_max: yearsPicked?.[1], level: levels, scale: scales, approach: approaches, method: methods,
    open_source: lics, category: cats, country: countries, tool: tools, feature: features, tech: techs, ...flags,
    sort: sort === "year_desc" ? undefined : sort, page: page > 1 ? page : undefined, page_size: pageSize === 25 ? undefined : pageSize,
  }), [debounced, yearsPicked, levels, scales, approaches, methods, lics, cats, countries, tools, features, techs, flags, sort, page, pageSize]);
  useEffect(() => {
    if (address !== window.location.search) window.history.replaceState(null, "", `${window.location.pathname}${address}`);
  }, [address]);
  const f = facets.data;
  const active = [levels, scales, approaches, methods, lics, cats, countries, tools, features, techs].reduce((n, x) => n + x.length, 0)
    + Object.values(flags).filter(Boolean).length + (yearsPicked ? 1 : 0);
  const reset = () => { setQ(""); setLevels([]); setScales([]); setApproaches([]); setMethods([]); setLics([]); setCats([]); setCountries([]); setTools([]); setFeatures([]); setTechs([]); setFlags({ sdg7: false, sdg13: false, ndc: false, local: false, grey: false }); setYears(null); };
  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 lg:px-12 pb-[72px] max-md:px-4">
      <PageHead section="studies" title={t("title")} lede={t("lede")}>
        <a href={api.url("/export/studies.csv")} onClick={() => track("download", "studies.csv")} className="link mt-6 inline-flex items-center gap-2 text-[17px]"><Download aria-hidden="true" className="size-4" />{t("download")}</a>
      </PageHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <FilterPanel title={t("filters")} onReset={reset} activeCount={active} sticky className="lg:self-start">
          {f && <YearRange min={f.year_min} max={f.year_max} value={years} onChange={setYears} label={t("year")} />}
          <ChipGroup layout="list" label={t("scope")} value={levels} onChange={setLevels} options={(f?.level ?? []).map((o) => ({ value: o.value, label: label("level", o.value), n: o.n }))} />
          <ChipGroup layout="list" label={t("scale")} value={scales} onChange={setScales} options={(f?.scale ?? []).map((o) => ({ value: o.value, label: label("scale", o.value), n: o.n }))} />
          <ChipGroup layout="list" limit={6} label={t("category")} value={cats} onChange={setCats} options={(f?.study_category ?? []).map((o) => ({ value: o.value, label: label("category", o.value), n: o.n }))} />
          <ChipGroup layout="list" label={t("licence")} value={lics} onChange={setLics} options={(f?.open_source ?? []).map((o) => ({ value: o.value, label: label("open_source", o.value), n: o.n }))} />
          <ChipGroup layout="list" label={t("approach")} value={approaches} onChange={setApproaches} options={(f?.approach ?? []).map((o) => ({ value: o.value, label: label("approach", o.value), n: o.n }))} />
          <ChipGroup layout="list" label={t("method")} value={methods} onChange={setMethods} options={(f?.method ?? []).map((o) => ({ value: o.value, label: label("method", o.value), n: o.n }))} />
          <ChipGroup layout="list" label={t("tools")} value={tools} onChange={setTools} options={(f?.tools ?? []).map((o) => ({ value: o.value, label: o.value, n: o.n }))} limit={8} />
          <ChipGroup layout="list" label={t("countries")} value={countries} onChange={setCountries} options={(f?.countries ?? []).slice().sort((a, b) => b.n - a.n).map((o) => ({ value: o.value, label: AFRICA_COUNTRIES[o.value] ? countryInfo(o.value, locale).name : o.name, n: o.n }))} limit={8} />
          <ChipGroup layout="list" limit={6} label={t("features")} value={features} onChange={setFeatures} options={[...(f?.features ?? []), "clean_cooking"].map((x) => ({ value: x, label: label("feature", x) }))} />
          <ChipGroup layout="list" limit={6} label={t("tech")} value={techs} onChange={setTechs} options={(f?.tech ?? []).map((x) => ({ value: x, label: label("tech", x) }))} />
          <div>
            <p className="field-label mb-2">{t("policy")}</p>
            <div className="flex flex-col">
              <Toggle className="min-h-[30px] text-[16.5px]" label={t("sdg7")} checked={flags.sdg7} onChange={(v) => setFlags({ ...flags, sdg7: v })} />
              <Toggle className="min-h-[30px] text-[16.5px]" label={t("sdg13")} checked={flags.sdg13} onChange={(v) => setFlags({ ...flags, sdg13: v })} />
              <Toggle className="min-h-[30px] text-[16.5px]" label={t("ndc")} checked={flags.ndc} onChange={(v) => setFlags({ ...flags, ndc: v })} />
              <Toggle className="min-h-[30px] text-[16.5px]" label={t("local")} checked={flags.local} onChange={(v) => setFlags({ ...flags, local: v })} />
              <Toggle className="min-h-[30px] text-[16.5px]" label={t("grey")} checked={flags.grey} onChange={(v) => setFlags({ ...flags, grey: v })} />
            </div>
          </div>
        </FilterPanel>
        <div ref={resultsTop} className="scroll-mt-24">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1"><SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} className="h-[44px] pl-9" /></div>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t("sortLabel")} className={cn(SIDE_INPUT, "h-[44px] w-[230px] max-sm:w-full")}>
              <option value="year_desc">{t("sort.yearDesc")}</option><option value="year_asc">{t("sort.yearAsc")}</option><option value="title">{t("sort.title")}</option><option value="recent">{t("sort.recent")}</option><option value="id">{t("sort.id")}</option>
            </select>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="text-[16.5px] text-muted-foreground" aria-live="polite">{data.data ? t("showing", { n: data.data.total }) : c("loading")}</p>
            {data.data && data.data.pages > 1 && <Pagination compact page={page} pages={data.data.pages} onChange={setPage} />}
          </div>
          <div className="mt-4">
            {data.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="mb-3 h-16" />)}
            {data.data && data.data.items.length === 0 && <EmptyState title={t("empty")} description={t("emptyHint")} action={<Button variant="outline" onClick={reset}>{c("reset")}</Button>} />}
            {data.data && data.data.items.length > 0 && <StudyTable rows={data.data.items} />}
          </div>
          {data.data && data.data.total > 0 && (data.data.pages > 1 || pageSize !== 25) && (
            <Pagination className="mt-6" page={page} pages={data.data.pages} onChange={setPage} pageSize={pageSize} pageSizes={[25, 50, 100]} onPageSize={changePageSize} />
          )}
        </div>
      </div>
    </div>
  );
}

const LEAD: Record<string, { kind: KeyKind; label: "african_led" | "mixed" | "non_african" }> = {
  yes: { kind: "africa", label: "african_led" },
  partial: { kind: "mixed", label: "mixed" },
  no: { kind: "outside", label: "non_african" },
};

/** One row per study, as on the country pages: title and authors, year, countries, tools, who leads.
 *  Below 768px only the study and its year remain; a study of more than three countries shows their number. */
function StudyTable({ rows }: { rows: StudyRow[] }) {
  const t = useTranslations("observatory.studies");
  const col = useTranslations("observatory.country.col");
  const label = useLabel();
  const locale = useLocale();
  return (
    <Table className="text-[17px]">
      <THead>
        <TR>
          <TH>{col("study")}</TH>
          <TH numeric>{col("year")}</TH>
          <TH lowPriority>{t("countries")}</TH>
          <TH lowPriority>{t("tools")}</TH>
          <TH lowPriority>{col("lead")}</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((s) => {
          const lead = LEAD[s.local_ownership ?? ""];
          const countries = (s.countries ?? []).map((x) => countryInfo(x, locale));
          return (
            <TR key={s.study_id}>
              <TD className="min-w-[280px] max-w-[600px] whitespace-normal py-3 align-top">
                <Link href={`/observatory/studies/${s.study_id}`} className="font-semibold leading-[1.35] text-foreground no-underline hover:text-link hover:underline">
                  {s.title}
                </Link>
                {s.authors && <span className="mt-0.5 block text-[15.5px] text-muted-foreground">{s.authors}</span>}
              </TD>
              <TD numeric className="py-3 align-top">{s.year ?? "–"}</TD>
              <TD lowPriority className="max-w-[220px] whitespace-normal py-3 align-top text-[16px]">
                {countries.length === 0
                  ? "–"
                  : countries.length > 3
                    ? <span title={countries.map((x) => x.name).join(", ")}>{t("nCountries", { n: countries.length })}</span>
                    : countries.map((x, i) => (
                        <span key={x.iso2}>
                          {i > 0 && ", "}
                          <Link href={`/observatory/countries/${x.iso2}`} className="link">{x.name}</Link>
                        </span>
                      ))}
              </TD>
              <TD lowPriority className="max-w-[240px] whitespace-normal py-3 align-top text-[16px]">
                {s.tools.length
                  ? s.tools.map((x, i) => (
                      <span key={x}>
                        {i > 0 && ", "}
                        <Link href={`/observatory/tools/${encodeURIComponent(x)}`} className="link">{x}</Link>
                      </span>
                    ))
                  : "–"}
              </TD>
              <TD lowPriority className="py-3 align-top text-[16px]">
                {lead ? (
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <Key kind={lead.kind} />
                    {label("origin", lead.label)}
                  </span>
                ) : (
                  <span className="text-muted-foreground">–</span>
                )}
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
