"use client";

import { useTranslations } from "next-intl";

const GOVERNANCE = ["strong", "moderate", "weak"] as const;
const DATA = ["good", "limited", "none"] as const;

/** The two things that weigh most in a country's scores, in one short line: "Strong governance,
 *  limited data". Stands under the country's name where a phone has no room for the columns, and
 *  runs on under the figure of the next column so that it holds on one line. */
export function CountryBrief({ governance, data }: { governance: string; data: string }) {
  const t = useTranslations("ui.country");
  const g = GOVERNANCE.find((x) => x === governance);
  const d = DATA.find((x) => x === data);
  return <span className="-mr-[88px] block pb-1 text-sm leading-[1.4] text-muted-foreground md:hidden">{t(`governance.${g ?? "unknown"}`)}, {t(`data.${d ?? "unknown"}`)}</span>;
}
