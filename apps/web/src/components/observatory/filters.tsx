"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogTrigger, SheetContent, SheetHeader } from "@/components/ui/dialog";
import { CONTROL } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string; n?: number };

/** A group of filter checkboxes with their live facet counts (tabular, muted).
 *  `layout="list"`: one option per row, the count flush right (filter sidebars).
 *  `layout="inline"` (default): options side by side, wrapping (filter bars above a table).
 *  `max` shows only the first options; `limit` does the same with a "Show n more / Show fewer"
 *  toggle (selected options always stay visible). */
export function ChipGroup({ label, options, value, onChange, className, max, limit, hideLabel = false, layout = "inline" }: {
  label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; className?: string; max?: number; limit?: number; hideLabel?: boolean;
  layout?: "list" | "inline";
}) {
  const t = useTranslations("ui.filters");
  const format = useFormatter();
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  let shown = max ? options.slice(0, max) : options;
  const collapsible = limit !== undefined && shown.length > limit;
  if (collapsible && !open) shown = shown.filter((o, i) => i < limit || value.includes(o.value));
  const hidden = options.length - shown.length;
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const list = layout === "list";
  return (
    <div className={cn("min-w-0", className)} role="group" aria-labelledby={`${id}-l`}>
      <p id={`${id}-l`} className={cn("field-label mb-2", hideLabel && "sr-only")}>{label}</p>
      <ul className={cn(list ? "flex flex-col" : "flex flex-wrap gap-x-5 gap-y-1")}>
        {shown.map((o) => (
          <li key={o.value} className="min-w-0">
            <label className={cn("flex min-h-[30px] cursor-pointer items-center gap-[9px] text-md leading-[1.35] hover:text-primary", list && "w-full")}>
              <input
                type="checkbox"
                checked={value.includes(o.value)}
                onChange={() => toggle(o.value)}
                className="cbx focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              <span className={cn("min-w-0", list && "flex-1 truncate")}>{o.label}</span>
              {o.n !== undefined && <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{format.number(o.n)}</span>}
            </label>
          </li>
        ))}
      </ul>
      {collapsible && (hidden > 0 || open) && (
        <button type="button" className="link mt-1.5 inline-block py-[3px] text-sm" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          {open ? t("less") : t("more", { n: hidden })}
        </button>
      )}
    </div>
  );
}

/** A checkbox row: square box, 14px label, at least 24px tall. */
export function Toggle({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <label className={cn("inline-flex min-h-6 cursor-pointer items-center gap-[9px] text-md leading-[1.35]", className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="cbx focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
      {label}
    </label>
  );
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Publication years as two inputs: a four-digit year commits at once, anything else is
 *  restored on blur; values are clamped to [min, max] and kept in order. */
export function YearRange({ min, max, value, onChange, label, className }: { min: number; max: number; value: [number, number]; onChange: (v: [number, number]) => void; label: string; className?: string }) {
  const t = useTranslations("ui.filters");
  const id = React.useId();
  const [draft, setDraft] = React.useState<[string, string]>([String(value[0]), String(value[1])]);
  const [synced, setSynced] = React.useState(value);
  if (synced[0] !== value[0] || synced[1] !== value[1]) {
    setSynced(value);
    setDraft([String(value[0]), String(value[1])]);
  }
  const commit = (i: 0 | 1, raw: string, final: boolean) => {
    const s = raw.trim();
    if (!/^\d{4}$/.test(s)) {
      if (final) setDraft([String(value[0]), String(value[1])]);
      return;
    }
    let lo = clamp(i === 0 ? Number(s) : value[0], min, max);
    let hi = clamp(i === 1 ? Number(s) : value[1], min, max);
    if (lo > hi) { if (i === 0) hi = lo; else lo = hi; }
    if (lo !== value[0] || hi !== value[1]) onChange([lo, hi]);
    if (final) setDraft([String(lo), String(hi)]);
  };
  const field = (i: 0 | 1) => (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]{4}"
      maxLength={4}
      value={draft[i]}
      aria-label={`${label}, ${i === 0 ? t("from") : t("to")}`}
      onChange={(e) => {
        const next: [string, string] = i === 0 ? [e.target.value, draft[1]] : [draft[0], e.target.value];
        setDraft(next);
        commit(i, e.target.value, false);
      }}
      onBlur={(e) => commit(i, e.target.value, true)}
      onKeyDown={(e) => { if (e.key === "Enter") commit(i, e.currentTarget.value, true); }}
      className={cn(CONTROL, "tabular-nums")}
    />
  );
  return (
    <div className={cn("min-w-0", className)} role="group" aria-labelledby={`${id}-l`}>
      <p id={`${id}-l`} className="field-label mb-2.5">{label}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        {field(0)}
        <span aria-hidden="true" className="text-muted-foreground">–</span>
        {field(1)}
      </div>
    </div>
  );
}

/** One choice among a few, as radio buttons side by side; they wrap on a phone, where nothing is left
 *  to find by scrolling sideways. `n` is the number of studies or countries behind the choice. */
export function Choice<T extends string>({ label, options, value, onChange, className }: {
  label: string; options: { value: T; label: string; n?: number }[]; value: T; onChange: (v: T) => void; className?: string;
}) {
  const format = useFormatter();
  const name = React.useId();
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="field-label mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-x-7 max-sm:flex-col">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-base leading-[1.3]">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="size-[18px] shrink-0 accent-primary" />
            <span>{o.label}{o.n !== undefined && <span className="ml-2 text-md tabular-nums text-muted-foreground">{format.number(o.n)}</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A labelled group inside a FilterPanel (select, checkboxes, anything that is not a ChipGroup). */
export function FilterGroup({ label, children, className }: { label?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      {label && <p className="field-label mb-2.5">{label}</p>}
      {children}
    </div>
  );
}

/** Filters panel: a ruled left column (2px ink rule, "Filters" + Reset, groups separated by
 *  hairlines). Each direct child is one group (ChipGroup, YearRange, FilterGroup…). Below 1024px the
 *  column collapses into an outline "Filters (n)" button that opens a sheet with the same groups.
 *  `sticky` keeps the column in view on desktop (below the masthead and the sub-nav). */
export function FilterPanel({ children, activeCount = 0, onReset, doneLabel, title, sticky = false, className }: {
  children: React.ReactNode; activeCount?: number; onReset?: () => void; doneLabel?: string; title?: string; sticky?: boolean; className?: string;
}) {
  const t = useTranslations("ui.filters");
  const heading = title ?? t("title");
  const groups = <div className="*:border-b *:border-border *:pb-[18px] *:pt-4">{children}</div>;
  return (
    <div className={cn("min-w-0", className)}>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="lg:hidden"><SlidersHorizontal strokeWidth={1.5} aria-hidden="true" />{t("button", { n: activeCount })}</Button>
        </DialogTrigger>
        <SheetContent side="left" className="px-4 pb-0 pt-4" aria-describedby={undefined}>
          <SheetHeader title={heading} />
          <div className="flex-1">{groups}</div>
          <div className="sticky bottom-0 -mx-4 mt-4 flex items-center justify-between gap-3 border-t border-rule bg-background px-4 py-3">
            {onReset ? <button type="button" onClick={onReset} className="link py-1 text-sm">{t("reset")}</button> : <span />}
            <DialogClose asChild><Button size="sm">{doneLabel ?? t("done")}</Button></DialogClose>
          </div>
        </SheetContent>
      </Dialog>
      <aside
        aria-label={heading}
        className={cn("border-t-2 border-rule max-lg:hidden", sticky && "lg:sticky lg:top-[136px] lg:-mx-1 lg:max-h-[calc(100dvh-152px)] lg:overflow-y-auto lg:px-1")}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border py-3 text-sm">
          <span className="font-semibold">{heading}</span>
          {onReset && <button type="button" onClick={onReset} className="link py-[3px]">{t("reset")}</button>}
        </div>
        {groups}
      </aside>
    </div>
  );
}
