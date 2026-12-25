import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/* The plain two-column list of the study and tool pages: a grey name, its value, one hairline
   under each pair. On phones the name sits above the value. */

export function Facts({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("border-t border-border", className)}>{children}</dl>;
}

export function Fact({ name, children, note }: { name: ReactNode; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-0.5 border-b border-border py-2.5 text-md sm:grid-cols-[210px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">
        {children}
        {note && <span className="block text-muted-foreground">{note}</span>}
      </dd>
    </div>
  );
}

/** One short block of the side column: a rule, a small title, a few lines. */
export function SideBlock({ title, children, first = false }: { title: ReactNode; children: ReactNode; first?: boolean }) {
  return (
    <section className={cn("pt-3.5 text-md", first ? "border-t-2 border-foreground" : "border-t border-rule")}>
      <h2 className="font-bold">{title}</h2>
      <div className="mt-1.5 space-y-1.5 [overflow-wrap:anywhere]">{children}</div>
    </section>
  );
}
