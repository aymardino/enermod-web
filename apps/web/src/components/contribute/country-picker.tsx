"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AFRICA_COUNTRIES } from "@/data/africa-countries";
import { FieldHint, Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Several countries at once: a search box over a list of checkboxes, and the choice written out
 *  below. Nothing to hold down, on a phone or on a keyboard. The list is cut through a row, so
 *  that it shows it goes on. */
export function CountryPicker({ id, label, value, onChange, error }: { id: string; label: React.ReactNode; value: string[]; onChange: (v: string[]) => void; error?: string }) {
  const t = useTranslations("contribute.countries");
  const locale = useLocale();
  const [q, setQ] = useState("");
  const all = useMemo(() => {
    const names = Object.entries(AFRICA_COUNTRIES).map(([iso, c]) => ({ iso, name: locale === "fr" ? c.fr : c.en }));
    return names.sort((a, b) => new Intl.Collator(locale).compare(a.name, b.name));
  }, [locale]);
  const needle = fold(q.trim());
  const shown = needle ? all.filter((x) => fold(x.name).includes(needle)) : all;
  const chosen = all.filter((x) => value.includes(x.iso));
  return (
    <fieldset className="min-w-0" aria-describedby={`${id}-chosen${error ? ` ${id}-error` : ""}`}>
      <legend className="field-label mb-[7px]">{label}</legend>
      <Input
        id={id}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          // Enter picks the only country left instead of sending the form
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (shown.length === 1 && !value.includes(shown[0].iso)) { onChange([...value, shown[0].iso]); setQ(""); }
        }}
        placeholder={t("search")}
        aria-label={t("search")}
        aria-invalid={!!error || undefined}
      />
      <ul className={cn("mt-2 grid h-[212px] content-start gap-x-6 overflow-y-auto border border-border px-3 py-1.5 sm:grid-cols-2", error && "border-destructive")}>
        {shown.map((x) => (
          <li key={x.iso}>
            <label className="flex min-h-9 cursor-pointer items-center gap-[9px] text-md hover:text-primary">
              <input
                type="checkbox"
                checked={value.includes(x.iso)}
                onChange={(e) => onChange(e.target.checked ? [...value, x.iso] : value.filter((v) => v !== x.iso))}
                className="cbx focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              {x.name}
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="py-2 text-md text-muted-foreground">{t("none")}</li>}
      </ul>
      <FieldHint id={`${id}-chosen`} aria-live="polite">
        {chosen.length ? t("chosen", { list: chosen.map((x) => x.name).join(", ") }) : t("empty")}{" "}
        {chosen.length > 0 && <button type="button" className="link" onClick={() => onChange([])}>{t("clear")}</button>}
      </FieldHint>
      {error && <FieldHint error id={`${id}-error`}>{error}</FieldHint>}
    </fieldset>
  );
}
