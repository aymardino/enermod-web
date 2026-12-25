"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogTrigger, SheetContent, SheetHeader } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CONTROL } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string; n?: number };

const CHECK = "cbx focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** One checkbox line of a filter column: the count flush right, 44px tall under a finger. */
const ROW = "flex w-full min-h-[34px] cursor-pointer items-center gap-[9px] text-md leading-[1.35] hover:text-primary max-lg:min-h-11";

function Count({ n }: { n?: number }) {
  const format = useFormatter();
  return n === undefined ? null : <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{format.number(n)}</span>;
}

/** A labelled group of checkboxes side by side, for the filter bars above a table. `n` is the number
 *  of rows behind each choice. */
export function ChipGroup({ label, options, value, onChange, className }: {
  label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; className?: string;
}) {
  const id = React.useId();
  return (
    <div className={cn("min-w-0", className)} role="group" aria-labelledby={`${id}-l`}>
      <p id={`${id}-l`} className="field-label mb-2">{label}</p>
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        {options.map((o) => (
          <li key={o.value} className="min-w-0">
            <label className="flex min-h-[30px] cursor-pointer items-center gap-[9px] text-md leading-[1.35] hover:text-primary max-sm:min-h-10">
              <input type="checkbox" checked={value.includes(o.value)} onChange={() => onChange(toggled(value, o.value))} className={CHECK} />
              <span className="min-w-0">{o.label}</span>
              <Count n={o.n} />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

const toggled = (all: string[], v: string) => (all.includes(v) ? all.filter((x) => x !== v) : [...all, v]);
/** Lower case without accents, so "egypte" finds "Égypte". */
const fold = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The checkboxes of a filter column, one per line. A long list shows its first `limit` lines and has
 *  a search field (`search` is its name); what is ticked always stays visible. A choice that would
 *  leave nothing is greyed. */
export function CheckList({ label, options, value, onChange, limit, search }: {
  label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; limit?: number; search?: string;
}) {
  const t = useTranslations("ui.filters");
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const needle = fold(q.trim());
  const found = needle ? options.filter((o) => fold(o.label).includes(needle)) : options;
  const shown = limit === undefined || open || needle ? found : found.filter((o, i) => i < limit || value.includes(o.value));
  const hidden = found.length - shown.length;
  return (
    <div role="group" aria-label={label}>
      {search && <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={search} aria-label={search} className="mb-2" />}
      <ul className="flex flex-col">
        {shown.map((o) => {
          const on = value.includes(o.value);
          return (
            <li key={o.value}>
              <label className={cn(ROW, o.n === 0 && !on && "text-muted-foreground")}>
                <input type="checkbox" checked={on} onChange={() => onChange(toggled(value, o.value))} className={CHECK} />
                <span className="min-w-0 flex-1">{o.label}</span>
                <Count n={o.n} />
              </label>
            </li>
          );
        })}
      </ul>
      {needle && found.length === 0 && <p className="py-1 text-sm text-muted-foreground">{t("noMatch")}</p>}
      {!needle && limit !== undefined && (hidden > 0 || open) && (
        <button type="button" className="link mt-1 inline-block py-1 text-sm" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          {open ? t("less") : t("more", { n: hidden })}
        </button>
      )}
    </div>
  );
}

/** One checkbox with its label. */
export function Toggle({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <label className={cn("inline-flex min-h-6 cursor-pointer items-center gap-[9px] text-md leading-[1.35]", className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className={CHECK} />
      {label}
    </label>
  );
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Publication years as two inputs (the group they stand in names them): a four-digit year commits at
 *  once, anything else is restored on blur; values are clamped to [min, max] and kept in order. */
export function YearRange({ min, max, value, onChange, label, className }: { min: number; max: number; value: [number, number]; onChange: (v: [number, number]) => void; label: string; className?: string }) {
  const t = useTranslations("ui.filters");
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
    <div className={cn("grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2", className)} role="group" aria-label={label}>
      {field(0)}
      <span aria-hidden="true" className="text-muted-foreground">–</span>
      {field(1)}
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

/** One group of a filter column, under its name. The most used groups stay open; the others are closed
 *  until asked for (`folded`), and open by themselves when one of their choices is in force. */
export function FilterGroup({ label, active = 0, folded = false, children }: { label: string; active?: number; folded?: boolean; children: React.ReactNode }) {
  const id = React.useId();
  const [asked, setAsked] = React.useState<boolean | null>(null);
  if (!folded) {
    return (
      <section className="border-b border-border pb-3.5 pt-4">
        <h3 className="field-label mb-2">{label}</h3>
        {children}
      </section>
    );
  }
  const open = asked ?? active > 0;
  return (
    <section className="border-b border-border">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setAsked(!open)}
          className="flex min-h-[46px] w-full items-center justify-between gap-3 text-left text-md font-semibold leading-[1.3] hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span>{label}{active > 0 && <span className="font-normal text-muted-foreground"> ({active})</span>}</span>
          <ChevronDown aria-hidden="true" strokeWidth={1.75} className={cn("size-[18px] shrink-0 text-muted-foreground", open && "rotate-180")} />
        </button>
      </h3>
      <div id={id} hidden={!open} className="pb-3.5">{open && children}</div>
    </section>
  );
}

/** The filter column beside a list, from 1024px: it follows the page under the tabs and scrolls by
 *  itself when it is taller than the window. `skipTo`: id of the list, for the keyboard. */
export function FilterColumn({ title, children, skipTo }: { title: string; children: React.ReactNode; skipTo: string }) {
  const t = useTranslations("ui.filters");
  return (
    <aside aria-label={title} className="max-lg:hidden lg:sticky lg:top-[65px] lg:-mx-1 lg:max-h-[calc(100dvh-81px)] lg:self-start lg:overflow-y-auto lg:px-1">
      <a href={`#${skipTo}`} className="link sr-only text-sm focus:not-sr-only focus:block focus:py-2">{t("skip")}</a>
      <div className="border-t-2 border-foreground">
        <h2 className="border-b border-border pb-3 pt-3.5 text-lg font-bold leading-[1.25]">{title}</h2>
        {children}
      </div>
    </aside>
  );
}

/** The same groups below 1024px: a "Filters (n)" button that opens them in a sheet, closed by a button
 *  that says how many results they leave. */
export function FilterSheet({ title, children, onReset, active, done, className }: {
  title: string; children: React.ReactNode; onReset?: () => void; active: number; done: string; className?: string;
}) {
  const t = useTranslations("ui.filters");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className={cn("lg:hidden", className)}><SlidersHorizontal strokeWidth={1.5} aria-hidden="true" />{t("button", { n: active })}</Button>
      </DialogTrigger>
      <SheetContent side="left" className="px-4 pb-0 pt-4" aria-describedby={undefined}>
        <SheetHeader title={title} />
        <div className="flex-1">{children}</div>
        <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-rule bg-background px-4 py-3">
          {onReset ? <button type="button" onClick={onReset} className="link min-h-11 text-md">{t("reset")}</button> : <span />}
          <DialogClose asChild><Button>{done}</Button></DialogClose>
        </div>
      </SheetContent>
    </Dialog>
  );
}

/** What is in force, above the list it shortens: each filter goes away with one press. */
export function ActiveFilters({ items, onClear }: { items: { key: string; label: string; remove: () => void }[]; onClear: () => void }) {
  const t = useTranslations("ui.filters");
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-5">
      <ul aria-label={t("inForce")} className="contents">
        {items.map((x) => (
          <li key={x.key}>
            <button type="button" onClick={x.remove} className="inline-flex min-h-10 items-center gap-1.5 text-md font-medium hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <span className="sr-only">{t("remove")}</span>
              {x.label}
              <X aria-hidden="true" strokeWidth={1.75} className="size-[17px]" />
            </button>
          </li>
        ))}
      </ul>
      {items.length > 1 && <button type="button" onClick={onClear} className="link min-h-10 text-md">{t("clearAll")}</button>}
    </div>
  );
}
