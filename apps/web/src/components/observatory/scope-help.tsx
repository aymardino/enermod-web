"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** What "whole system" and "focused" mean, folded next to the places that use the words. The full
 *  definition is in the methodology (Model scope). */
export function ScopeHelp({ className }: { className?: string }) {
  const t = useTranslations("ui.scopeHelp");
  return (
    <details className={cn("text-sm text-ink-2", className)}>
      <summary className="cursor-pointer py-0.5 text-foreground underline decoration-link decoration-1 underline-offset-4 hover:text-link">{t("title")}</summary>
      <dl className="mt-2 space-y-2">
        {(["full", "light"] as const).map((k) => (
          <div key={k}>
            <dt className="font-semibold text-foreground">{t(`${k}.name`)}</dt>
            <dd>{t(`${k}.text`)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2"><Link href={`/methodology#${t("anchor")}`} className="link">{t("more")}</Link></p>
    </details>
  );
}
