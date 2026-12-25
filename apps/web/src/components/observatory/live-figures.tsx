"use client";

import { useId } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Overview } from "@/lib/api";

/** Today's headline figures, beside the reading pages: a ruled list and a link to the observatory. */
export function LiveFigures() {
  const t = useTranslations("home");
  const td = useTranslations("observatory.dashboard");
  const f = useFormatter();
  const id = useId();
  const { data } = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => api.get("/stats/overview") });
  if (!data) return null;
  const pct = (v: number) => f.number(v / 100, { style: "percent", maximumFractionDigits: 0 });
  const rows: [string, string][] = [
    [t("kpis.studies"), f.number(data.n_studies)],
    [td("scope.full"), f.number(data.n_full)],
    [td("scope.light"), f.number(data.n_light)],
    [t("kpis.countries"), `${f.number(data.countries_covered)}/${f.number(data.n_countries)}`],
    [t("kpis.tools"), f.number(data.n_tools)],
    [t("kpis.africanLed"), pct(data.origin.african_led_pct)],
    [t("kpis.open"), pct(data.open_pct)],
  ];
  return (
    <section aria-labelledby={id} className="border-t border-border pt-4">
      <h2 id={id} className="text-xl font-bold leading-[1.25] xl:text-md">{t("kpiTitle")}</h2>
      <dl className="mt-2">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b border-border py-2 text-md">
            <dt className="text-ink-2">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm leading-[1.5] text-muted-foreground">{t("kpiNote")}</p>
      <p className="mt-2 text-md">
        <Link href="/observatory" className="link inline-flex min-h-8 items-center gap-1.5 font-medium">
          {t("ctaPrimary")}
          <ArrowRight aria-hidden="true" strokeWidth={1.5} className="size-4" />
        </Link>
      </p>
    </section>
  );
}
