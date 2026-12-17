"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/* The ranking that sits next to a map (Africa, authors' countries): a search box and a scrolling
   list of rows "rank · name · value". Rows are buttons: picking one selects the country on the map. */

export type RankRow = { key: string; name: string; value: number | null; rank: number | null };

/** Field class of the sidebar controls (native select and search box): square, 44px, 1px ink-grey. */
export const SIDE_INPUT =
  "h-11 w-full rounded-sm border border-input bg-background px-3 text-[17.5px] text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

/** A sidebar control under its 2px ink rule and bold label. */
export function SideField({ label, htmlFor, children, className }: { label: ReactNode; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("border-t-2 border-foreground pt-3.5", className)}>
      <label htmlFor={htmlFor} className="mb-2 block text-[16px] font-bold">{label}</label>
      {children}
    </div>
  );
}

/** Ranks rows on their value, highest first: tied rows share a rank and the next rank skips
 *  (1, 2, 2, 4). Rows without a value come last, unranked. Names order the ties. */
export function rankRows(rows: { key: string; name: string; value: number | null }[], locale: string): RankRow[] {
  const collator = new Intl.Collator(locale);
  const sorted = [...rows].sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || collator.compare(a.name, b.name));
  const valued = sorted.filter((r) => r.value !== null);
  return sorted.map((r) => ({ ...r, rank: r.value === null ? null : 1 + valued.filter((o) => (o.value as number) > (r.value as number)).length }));
}

/** Search without accents or case: "cote" finds "Côte d'Ivoire". */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function RankList({ rows, query, selected, onSelect, format, empty, none, className }: {
  rows: RankRow[];
  /** text typed in the search box: filters the rows shown, never their rank */
  query: string;
  selected: string | null;
  onSelect: (key: string | null) => void;
  format: (v: number) => string;
  /** shown when the search matches nothing */
  empty: string;
  /** value text of an unranked row */
  none: string;
  className?: string;
}) {
  const needle = fold(query.trim());
  const shown = needle ? rows.filter((r) => fold(r.name).includes(needle)) : rows;
  if (!shown.length) return <p className="mt-3 text-[17px] text-muted-foreground">{empty}</p>;
  return (
    <ol className={cn("overflow-y-auto border-y border-border", className)}>
      {shown.map((r) => {
        const on = r.key === selected;
        return (
          <li key={r.key} className="border-b border-border last:border-b-0">
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(on ? null : r.key)}
              className={cn(
                "grid w-full grid-cols-[2.4em_minmax(0,1fr)_auto] items-baseline gap-2 px-1.5 py-[7px] text-left text-[17px] hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                on && "bg-accent font-semibold",
              )}
            >
              <span className="tabular-nums text-muted-foreground">{r.rank ?? ""}</span>
              <span className="truncate">{r.name}</span>
              <span className="tabular-nums text-ink-2">{r.value === null ? none : format(r.value)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
