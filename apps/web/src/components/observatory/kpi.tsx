import * as React from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Splits a trailing "/54", "/10", " / 15" or "%" (incl. the French " %") off a string value so it
 *  can be set as the smaller muted suffix. Non-string values are returned as they are. */
function splitSuffix(value: React.ReactNode): [React.ReactNode, string | null] {
  if (typeof value !== "string") return [value, null];
  const m = /^(.*\d)(\s?\/\s?[\d.,   ]+|[\s  ]?%)$/.exec(value);
  return m ? [m[1], m[2]] : [value, null];
}

/** KPI strip: one ruled strip, 2px ink rule on top, 1px under, hairlines between cells,
 *  values aligned through subgrid when labels wrap. Columns follow the number of cells (max 6),
 *  3 at tablet width (2 when there are 4), 2 on phones (an odd last cell spans the row).
 *  `size="sm"` sets 20px values for secondary facts (governance, data, NDC…); `inset` opens the strip
 *  with a hairline, for figures inside a block that already has its 2px rule. */
export function KpiStrip({ children, className, size = "default", cols, inset = false }: { children: React.ReactNode; className?: string; size?: "default" | "sm"; cols?: number; inset?: boolean }) {
  const n = cols ?? Math.max(1, React.Children.toArray(children).length);
  const lg = Math.min(n, 6);
  const md = n === 4 ? 2 : Math.min(n, 3);
  const sm = Math.min(n, 2);
  return (
    <div
      className={cn("kpis", className)}
      data-size={size === "sm" ? "sm" : undefined}
      data-inset={inset || undefined}
      style={{ "--kpi-cols": lg, "--kpi-cols-md": md, "--kpi-cols-sm": sm } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/** One KPI cell: small-caps label, 38px figure (suffix such as "/54" or "%" set smaller and muted),
 *  hint. Outside a KpiStrip it stands alone under its own 2px rule, so the legacy
 *  `grid … <Kpi>` wrappers still read as ruled figures. `href` turns the cell into a link. */
export function Kpi({ label, value, hint, className, alert = false, suffix, href }: {
  label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; className?: string; alert?: boolean; suffix?: React.ReactNode; href?: string;
}) {
  const [main, auto] = suffix === undefined ? splitSuffix(value) : [value, null];
  const tail = suffix ?? auto;
  const body = (
    <>
      <p className="kpi-l">{label}</p>
      <p className={cn("kpi-v", alert && "text-destructive")}>
        {main}
        {tail !== null && tail !== undefined && <small>{tail}</small>}
      </p>
      {hint ? <p className="kpi-h">{hint}</p> : <span aria-hidden="true" />}
    </>
  );
  if (href) return <Link href={href} className={cn("kpi no-underline", className)}>{body}</Link>;
  return <div className={cn("kpi", className)}>{body}</div>;
}

/** A note set apart from the text around it: no box, no side stripe. */
export function Callout({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("text-md leading-[1.5] text-ink-2 [&_a]:text-link [&_a]:underline [&_a]:decoration-1 [&_a]:underline-offset-3", className)}>
      {children}
    </div>
  );
}

/** The note under a figure. */
export function Caption({ children, className, as: Comp = "figcaption" }: { children: React.ReactNode; className?: string; as?: "figcaption" | "p" }) {
  return <Comp className={cn("cap mt-3", className)}>{children}</Comp>;
}
