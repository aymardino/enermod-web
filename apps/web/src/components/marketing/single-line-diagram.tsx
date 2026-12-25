import * as React from "react";
import { cn } from "@/lib/utils";

/** Vertical process steps (recommender questions, contribution steps): a 3px ink feeder down the
 *  left, an open circle per stage and a filled square for the last. Children are `SldStep`s. */
export function SldSteps({ children, className, ariaLabel }: { children: React.ReactNode; className?: string; ariaLabel?: string }) {
  return <ol aria-label={ariaLabel} className={cn("sld-steps", className)}>{children}</ol>;
}

/** One stage: a small `label` ("Question 2"), `title`, then any content. */
export function SldStep({ label, title, children, className, headingLevel = "h3" }: { label?: React.ReactNode; title?: React.ReactNode; children?: React.ReactNode; className?: string; headingLevel?: "h3" | "h4" }) {
  const H = headingLevel;
  return (
    <li className={cn(className)}>
      {label && <span className="mb-1 block text-md font-semibold text-muted-foreground">{label}</span>}
      {title && <H className="text-lg font-semibold leading-[1.25]">{title}</H>}
      {children !== undefined && <div className={cn(title || label ? "mt-3" : undefined)}>{children}</div>}
    </li>
  );
}
