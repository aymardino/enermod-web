import * as React from "react";
import { cn } from "@/lib/utils";

/** Skeleton: flat muted blocks, no shimmer (reduced-motion safe). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("rounded-sm bg-muted", className)} {...props} />;
}

/** Empty state: a square dashed frame, a 24px muted icon, a serif title and an italic note. */
export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center border border-dashed border-input px-6 py-8 text-center", className)}>
      {icon && <div aria-hidden="true" className="mb-3 text-muted-foreground [&_svg]:size-6 [&_svg]:stroke-[1.5]">{icon}</div>}
      <p className="text-lg font-semibold leading-[1.25]">{title}</p>
      {description && <p className="mt-1.5 max-w-md text-md leading-[1.45] text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Generic page header (admin, account pages): optional rubric kicker, h1, sublede,
 *  actions on the right. Observatory pages use `PageHead` from observatory/page-head.tsx. */
export function PageHeader({ title, description, actions, kicker, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; kicker?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-4", className)}>
      <div className="min-w-0 max-w-full">
        {kicker && <p className="mb-2 text-md font-medium text-muted-foreground">{kicker}</p>}
        <h1 className="text-balance text-3xl font-bold tracking-[-0.018em]">{title}</h1>
        {description && <p className="mt-3 max-w-[44em] text-lg leading-[1.5] text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
