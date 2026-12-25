"use client";

import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { StudyCard } from "@/lib/api";
import { useLabel } from "@/lib/labels";
import { Key, type KeyKind } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { countryInfo } from "@/data/africa-countries";

const LEAD: Record<string, { kind: KeyKind; label: "african_led" | "mixed" | "non_african" }> = {
  yes: { kind: "africa", label: "african_led" },
  partial: { kind: "mixed", label: "mixed" },
  no: { kind: "outside", label: "non_african" },
};

/** Studies as rows, the same on every page that lists them: title and authors, year, countries,
 *  tools, who leads. `hide` drops the column that would repeat the page's own subject. On phones
 *  the title takes the whole width and the rest stands under it; a study of more than three
 *  countries shows their number. */
export function StudyTable({ rows, hide }: { rows: StudyCard[]; hide?: "tools" | "countries" }) {
  const t = useTranslations("observatory.studies");
  const col = useTranslations("observatory.country.col");
  const label = useLabel();
  const locale = useLocale();
  return (
    <Table className="max-md:border-t-2 max-md:border-rule">
      <THead className="max-md:sr-only">
        <TR>
          <TH>{col("study")}</TH>
          <TH numeric lowPriority>{col("year")}</TH>
          {hide !== "countries" && <TH lowPriority>{t("countries")}</TH>}
          {hide !== "tools" && <TH lowPriority>{t("tools")}</TH>}
          <TH lowPriority>{col("lead")}</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((s) => {
          const lead = LEAD[s.local_ownership ?? ""];
          const countries = (s.countries ?? []).map((x) => countryInfo(x, locale));
          const where = countries.length > 3 ? t("nCountries", { n: countries.length }) : countries.map((x) => x.name).join(", ");
          const by = [s.authors, s.year].filter(Boolean).join(", ");
          const under = [hide !== "countries" && where, hide !== "tools" && s.tools.join(", ")].filter(Boolean).join(" · ");
          return (
            <TR key={s.study_id}>
              <TD className="max-w-[600px] whitespace-normal py-3 align-top md:min-w-[280px]">
                <Link lang="en" href={`/observatory/studies/${s.study_id}`} className="font-semibold leading-[1.35] text-foreground no-underline hover:text-link hover:underline">
                  {s.title}
                </Link>
                {s.authors && <span className="mt-0.5 block text-sm text-muted-foreground max-md:hidden">{s.authors}</span>}
                {by && <span className="mt-0.5 block text-sm text-muted-foreground md:hidden">{by}</span>}
                {under && <span className="mt-0.5 block text-sm text-ink-2 md:hidden">{under}</span>}
              </TD>
              <TD numeric lowPriority className="py-3 align-top">{s.year ?? "–"}</TD>
              {hide !== "countries" && (
                <TD lowPriority className="max-w-[220px] whitespace-normal py-3 align-top text-sm">
                  {countries.length === 0
                    ? "–"
                    : countries.length > 3
                      ? <span title={countries.map((x) => x.name).join(", ")}>{where}</span>
                      : countries.map((x, i) => (
                          <Fragment key={x.iso2}>{i > 0 && ", "}<Link href={`/observatory/countries/${x.iso2}`} className="link">{x.name}</Link></Fragment>
                        ))}
                </TD>
              )}
              {hide !== "tools" && (
                <TD lowPriority className="max-w-[240px] whitespace-normal py-3 align-top text-sm">
                  {s.tools.length
                    ? s.tools.map((x, i) => (
                        <Fragment key={x}>{i > 0 && ", "}<Link href={`/observatory/tools/${encodeURIComponent(x)}`} className="link">{x}</Link></Fragment>
                      ))
                    : "–"}
                </TD>
              )}
              <TD lowPriority className="py-3 align-top text-sm">
                {lead ? (
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <Key kind={lead.kind} />
                    {label("origin", lead.label)}
                  </span>
                ) : (
                  <span className="text-muted-foreground">–</span>
                )}
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
