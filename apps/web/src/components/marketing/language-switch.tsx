"use client";

import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const NAMES: Record<Locale, { short: string; long: string }> = {
  en: { short: "EN", long: "English" },
  fr: { short: "FR", long: "Français" },
};

/** Language switch: text links "EN / FR" (utility strip, mobile sheet) or, with `long`,
 *  "English / Français" (footer). English first, as in the routing. Keeps the current path; the
 *  current language is set in bold and carries aria-current. Each link has lang and hrefLang. */
export function LanguageSwitch({ long = false, tone = "light", className }: { long?: boolean; tone?: "light" | "dark"; className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("nav");
  return (
    <span role="group" aria-label={t("language")} className={cn("inline-flex items-center gap-0.5", className)}>
      {routing.locales.map((l, i) => {
        const current = l === locale;
        return (
          <Fragment key={l}>
            {i > 0 && <span aria-hidden="true" className={tone === "dark" ? "text-white/45" : "text-input"}>/</span>}
            <Link
              href={pathname}
              locale={l}
              lang={l}
              hrefLang={l}
              aria-current={current ? "true" : undefined}
              className={cn(
                "relative inline-flex min-h-7 min-w-7 items-center justify-center px-1 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                tone === "dark"
                  ? current ? "font-semibold text-white" : "text-white/70 hover:text-white"
                  : current ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {long ? NAMES[l].long : <>{NAMES[l].short}<span className="sr-only"> {NAMES[l].long}</span></>}
            </Link>
          </Fragment>
        );
      })}
    </span>
  );
}
