import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** The box shared by every text field and list of the site: 44px, square, 1px grey line. */
export const CONTROL =
  "h-11 w-full min-w-0 rounded-sm border border-input bg-background px-3 text-md text-foreground placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

/** A native list (the phone's own picker opens on touch). Name it with a <label htmlFor> or `aria-label`. */
export const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <span className={cn("relative block min-w-0", className)}>
    <select ref={ref} className={cn(CONTROL, "cursor-pointer appearance-none truncate pr-10")} {...props}>{children}</select>
    <ChevronDown aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute right-3 top-1/2 size-[18px] -translate-y-1/2 text-foreground" />
  </span>
));
NativeSelect.displayName = "NativeSelect";
