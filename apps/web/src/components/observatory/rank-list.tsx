"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";

/* The ranking that sits next to a map (Africa, authors' countries): a search box and a scrolling
   list of rows "rank · name · value". Picking a row selects the country on the map. For the keyboard
   and screen readers the list stands for the map, whose countries are then not Tab stops. */

export type RankRow = { key: string; name: string; value: number | null; rank: number | null };

/** A sidebar control under its 2px ink rule and bold label. */
export function SideField({ label, htmlFor, children, className }: { label: ReactNode; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("border-t-2 border-foreground pt-3.5", className)}>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-bold">{label}</label>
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

/** Brings the figures of the country just picked in the ranking on screen when they are off it: on a
 *  phone they stand under the map, above the list. */
export function revealPicked(card: RefObject<HTMLElement | null>) {
  requestAnimationFrame(() => {
    const el = card.current, box = el?.getBoundingClientRect();
    if (el && box && (box.top < 70 || box.bottom > window.innerHeight)) el.scrollIntoView({ block: "center" });
  });
}

/** Search without accents or case: "cote" finds "Côte d'Ivoire". */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const STEP: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10, Home: -Infinity, End: Infinity };

/** One Tab stop for the whole list: the arrows, Page Up and Down, Home and End move in it, Enter or
 *  Space picks. A country picked on the map is scrolled into view here. */
export function RankList({ rows, query, selected, onSelect, format, label, empty, none, className }: {
  rows: RankRow[];
  /** text typed in the search box: filters the rows shown, never their rank */
  query: string;
  selected: string | null;
  onSelect: (key: string | null) => void;
  format: (v: number) => string;
  /** name of the list for screen readers */
  label: string;
  /** shown when the search matches nothing */
  empty: string;
  /** value text of an unranked row */
  none: string;
  className?: string;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [reached, setReached] = useState<string | null>(null);
  const needle = fold(query.trim());
  const shown = needle ? rows.filter((r) => fold(r.name).includes(needle)) : rows;
  const stop = [reached, selected].find((k) => k && shown.some((r) => r.key === k)) ?? shown[0]?.key;

  useEffect(() => {
    const ul = list.current, li = ul?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!ul || !li) return;
    if (li.offsetTop < ul.scrollTop || li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop - ul.clientHeight / 2;
  }, [selected]);

  if (!shown.length) return <p className="mt-3 text-md text-muted-foreground">{empty}</p>;
  const toggle = (key: string) => onSelect(key === selected ? null : key);
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'));
    const i = items.indexOf(e.target as HTMLElement);
    if (i < 0) return;
    if (e.key === "Enter" || e.key === " ") toggle(shown[i].key);
    else if (e.key in STEP) items[Math.min(items.length - 1, Math.max(0, i + STEP[e.key]))].focus();
    else return;
    e.preventDefault();
  };
  return (
    <ul ref={list} role="listbox" aria-label={label} onKeyDown={onKeyDown} className={cn("relative overflow-y-auto border-y border-border", className)}>
      {shown.map((r) => {
        const on = r.key === selected;
        return (
          <li
            key={r.key}
            role="option"
            aria-selected={on}
            tabIndex={r.key === stop ? 0 : -1}
            onFocus={() => setReached(r.key)}
            onClick={() => toggle(r.key)}
            className={cn(
              "grid cursor-pointer grid-cols-[2.4em_minmax(0,1fr)_auto] items-baseline gap-2 border-b border-border px-1.5 py-[7px] text-md last:border-b-0 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              on && "bg-accent font-semibold",
            )}
          >
            <span className="tabular-nums text-muted-foreground">{r.rank ?? ""}</span>
            <span>{r.name}</span>
            <span className="tabular-nums text-ink-2">{r.value === null ? none : format(r.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}
