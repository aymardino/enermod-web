import { qs } from "@/lib/api";

/* The study list is described by its address: search, filters, order, page. The server and the
   browser turn that address into the same API calls. */

export const STUDY_SORTS = ["year_desc", "year_asc", "title", "recent", "id"] as const;
export const PAGE_SIZES = [25, 50, 100];
/** The groups of the filter column that take several values, under the names of the API. */
export const STUDY_LISTS = ["country", "tool", "level", "scale", "category", "open_source", "approach", "method", "feature", "tech"] as const;
export const STUDY_FLAGS = ["local", "sdg7", "sdg13", "ndc", "grey"] as const;
export type StudyList = (typeof STUDY_LISTS)[number];

const year = (v: string | null) => (v && /^\d{4}$/.test(v) ? v : undefined);

/** Order, page and page size of an address; anything unknown falls back to the default. */
export function studyListState(p: URLSearchParams) {
  const sort = STUDY_SORTS.find((x) => x === p.get("sort")) ?? "year_desc";
  const size = Number(p.get("page_size"));
  return { sort, pageSize: PAGE_SIZES.includes(size) ? size : 25, page: Math.max(1, Math.floor(Number(p.get("page"))) || 1) };
}

/** Search and filters as the query string of `/studies/facets` and `/export/studies.csv`. */
export function studyFilters(p: URLSearchParams): string {
  return qs({
    q: p.get("q")?.trim(),
    year_min: year(p.get("year_min")),
    year_max: year(p.get("year_max")),
    ...Object.fromEntries(STUDY_LISTS.map((k) => [k, p.getAll(k)])),
    ...Object.fromEntries(STUDY_FLAGS.map((k) => [k, p.get(k) === "true"])),
  });
}

/** The query string of `/studies`: filters, then order and page. */
export function studyListQuery(p: URLSearchParams): string {
  const { sort, pageSize, page } = studyListState(p);
  const filters = studyFilters(p);
  return `${filters}${filters ? "&" : "?"}${qs({ sort, page, page_size: pageSize }).slice(1)}`;
}
