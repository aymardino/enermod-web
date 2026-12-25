import * as React from "react";
import { CONTROL } from "@/components/ui/select";
import { cn } from "@/lib/utils";


const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn(
      CONTROL,
      "flex text-ellipsis py-0 placeholder:text-ellipsis file:mr-3 file:h-full file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
      className,
    )}
    ref={ref}
    {...props}
  />
));
Input.displayName = "Input";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea className={cn(CONTROL, "block h-auto min-h-28 py-2.5 leading-relaxed", className)} ref={ref} {...props} />
));
Textarea.displayName = "Textarea";

/** Help and error text under a control (12.5px; errors in the destructive colour). */
function FieldHint({ className, error = false, ...props }: React.HTMLAttributes<HTMLParagraphElement> & { error?: boolean }) {
  return <p className={cn("mt-1.5 text-sm leading-[1.45]", error ? "text-destructive" : "text-muted-foreground", className)} {...props} />;
}

export { Input, Textarea, FieldHint };
