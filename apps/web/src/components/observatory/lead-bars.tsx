"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { Origin } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Key } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";

const PARTS = [
  { key: "african_led", kind: "africa", tone: "bg-africa text-white" },
  { key: "mixed", kind: "mixed", tone: "bg-mixed text-foreground" },
  { key: "non_african", kind: "outside", tone: "bg-outside text-white" },
] as const;

/** Who leads the studies: one bar per set of studies, its three shares written in it, the colour
 *  keys under the bars. The share changes a lot with the scope of the model, so it is always shown
 *  for every study and for the whole energy-system ones together. */
export function LeadBars({ rows, className }: { rows: { label: string; origin: Origin | undefined }[]; className?: string }) {
  const t = useTranslations("ui.lead");
  const f = useFormatter();
  const pct = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  return (
    <div className={cn("min-w-0", className)}>
      <div className="space-y-2.5">
        {rows.map(({ label, origin }) => (
          <div key={label} className="grid grid-cols-[158px_minmax(0,1fr)] items-center gap-x-[18px] gap-y-1 max-sm:grid-cols-1">
            <p className="text-md font-semibold leading-[1.25]">
              {label}
              <span className="block font-normal text-muted-foreground max-sm:ml-2 max-sm:inline">{origin ? t("nStudies", { n: origin.assessed }) : " "}</span>
            </p>
            {origin ? (
              <p className="flex h-10 gap-[2px]">
                {PARTS.map((p) => {
                  const v = origin[`${p.key}_pct`];
                  return v > 0 ? (
                    <span key={p.key} className={cn("flex min-w-0 items-center overflow-hidden pl-2.5 text-md font-semibold tabular-nums", p.tone)} style={{ flex: `${v} 1 0%` }}>
                      <span className="sr-only">{t(p.key)} </span>
                      {v >= 6 ? pct(v) : <span className="sr-only">{pct(v)}</span>}
                    </span>
                  ) : null;
                })}
              </p>
            ) : (
              <Skeleton className="h-10 bg-land" />
            )}
          </div>
        ))}
      </div>
      <ul className="mt-3.5 flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-ink-2">
        {PARTS.map((p) => (
          <li key={p.key} className="inline-flex items-center gap-2"><Key kind={p.kind} size="lg" />{t(p.key)}</li>
        ))}
      </ul>
    </div>
  );
}
