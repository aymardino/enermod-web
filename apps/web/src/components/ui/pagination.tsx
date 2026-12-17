"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** The page numbers to show: the first and the last page, the current page and its neighbours, and "gap" where
 *  two or more pages are left out (a single left-out page is shown instead of a gap). Near either end the row
 *  shows the first or last five pages, so it keeps about the same length. */
export function pageItems(page: number, pages: number): (number | "gap")[] {
  if (pages <= 1) return [1];
  const keep = new Set<number>([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4, 5].forEach((p) => keep.add(p));
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3, pages - 4].forEach((p) => keep.add(p));
  const sorted = [...keep].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && p - prev > 2) out.push("gap");
    out.push(p);
  });
  return out;
}

const NUM = "inline-flex h-9 min-w-9 items-center justify-center rounded-sm px-2 text-[16px] tabular-nums no-underline";

/** Page navigation under a list: Previous, the page numbers (current page filled), Next; then a field to go
 *  straight to a page and, when `pageSizes` is given, how many rows a page shows. Below 640px the numbers give
 *  way to "Page n of N". `compact`: only Previous / Next arrows and "Page n of N", for the top of a list. */
export function Pagination({ page, pages, onChange, pageSize, pageSizes, onPageSize, compact = false, className }: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
  pageSize?: number;
  pageSizes?: number[];
  onPageSize?: (size: number) => void;
  compact?: boolean;
  className?: string;
}) {
  const c = useTranslations("common");
  const id = React.useId();
  // what the visitor is typing in the "go to page" field; null when the field shows the current page
  const [draft, setDraft] = React.useState<string | null>(null);
  const go = (p: number) => {
    const q = Math.min(Math.max(1, Math.round(p)), pages);
    if (q !== page) onChange(q);
  };
  const commit = () => {
    if (draft !== null && draft.trim() !== "" && !Number.isNaN(Number(draft))) go(Number(draft));
    setDraft(null);
  };
  const arrow = "inline-flex h-9 items-center gap-1.5 rounded-sm border border-input px-3 text-[16px] font-medium text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const position = (
    <span className="text-[16px] text-muted-foreground">
      {c("page")} <span className="tabular-nums text-foreground">{page}</span> {c("of")} <span className="tabular-nums">{pages}</span>
    </span>
  );

  if (compact) {
    return (
      <nav aria-label={c("pagination")} className={cn("flex items-center gap-2", className)}>
        <button type="button" className={cn(arrow, "px-2")} disabled={page <= 1} onClick={() => go(page - 1)} aria-label={c("previous")}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        {position}
        <button type="button" className={cn(arrow, "px-2")} disabled={page >= pages} onClick={() => go(page + 1)} aria-label={c("next")}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </nav>
    );
  }

  return (
    <nav aria-label={c("pagination")} className={cn("flex flex-wrap items-center justify-between gap-x-8 gap-y-4", className)}>
      <div className="flex items-center gap-1.5">
        <button type="button" className={arrow} disabled={page <= 1} onClick={() => go(page - 1)}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          <span className="max-[480px]:sr-only">{c("previous")}</span>
        </button>
        <ol className="flex items-center gap-1 max-sm:hidden">
          {pageItems(page, pages).map((p, i) =>
            p === "gap" ? (
              <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted-foreground">…</li>
            ) : (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => go(p)}
                  aria-current={p === page ? "page" : undefined}
                  aria-label={`${c("page")} ${p}`}
                  className={cn(NUM, p === page ? "bg-primary font-semibold text-primary-foreground" : "text-foreground hover:bg-muted", "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
                >
                  {p}
                </button>
              </li>
            ),
          )}
        </ol>
        <span className="px-2 sm:hidden">{position}</span>
        <button type="button" className={arrow} disabled={page >= pages} onClick={() => go(page + 1)}>
          <span className="max-[480px]:sr-only">{c("next")}</span>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[16px] text-muted-foreground">
        {pages > 1 && (
          <form
            noValidate
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              commit();
            }}
          >
            <label htmlFor={`${id}-go`}>{c("goToPage")}</label>
            <input
              id={`${id}-go`}
              type="number"
              inputMode="numeric"
              min={1}
              max={pages}
              value={draft ?? String(page)}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              className="h-9 w-[4.5em] rounded-sm border border-input bg-card px-2 text-center text-[16px] tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            <span>
              {c("of")} <span className="tabular-nums">{pages}</span>
            </span>
          </form>
        )}
        {pageSizes && onPageSize && pageSize !== undefined && (
          <label className="flex items-center gap-2">
            {c("perPage")}
            <select
              value={pageSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
              className="h-9 rounded-sm border border-input bg-card px-2 text-[16px] tabular-nums text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {pageSizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </nav>
  );
}
