"use client";

import { Fragment, useEffect } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Study } from "@/lib/api";
import { lowerFirst, useLabel, useListLabel } from "@/lib/labels";
import { regionName } from "@/lib/region-names";
import { track } from "@/lib/track";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Fact, Facts, SideBlock } from "@/components/observatory/facts";
import { Block, PageHead } from "@/components/observatory/page-head";
import { countryInfo } from "@/components/observatory/study-card";

const TECH = ["solar", "wind", "hydro", "biomass", "nuclear", "geothermal", "fossil", "h2", "coal"];
const FEATURES = ["informal_economy", "biomass_charcoal", "clean_cooking", "power_reliability", "urbanization"];
const POLICY = ["sdg_7", "sdg_13", "ndc_mention", "agenda_2063"];
const WRAP = "mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4";
/** Countries named at once; a study of the whole continent opens its list on demand. */
const MANY = 8;

/** One study of the inventory: what it asks and finds, who did it and where, what its model covers. */
export default function StudyView({ id }: { id: string }) {
  const t = useTranslations("observatory.study");
  const nav = useTranslations("nav");
  const c = useTranslations("common");
  const label = useLabel();
  const list = useListLabel();
  const locale = useLocale();
  const f = useFormatter();
  const { data: s, isError, refetch } = useQuery<Study>({ queryKey: ["study", id], queryFn: () => api.get(`/studies/${encodeURIComponent(id)}`), retry: false });
  useEffect(() => { if (s) track("study_view", String(s.study_id)); }, [s]);

  if (!s) {
    return (
      <div className={WRAP}>
        <PageHead crumbs={[{ label: nav("observatory"), href: "/observatory" }, { label: nav("obs.studies"), href: "/observatory/studies" }, { label: t("number", { id }) }]} title={t("metaTitle", { id })} />
        {isError ? <Block title={c("error")}><Button variant="outline" onClick={() => refetch()}>{c("retry")}</Button></Block> : <Skeleton className="h-[480px]" />}
      </div>
    );
  }

  const str = (k: string) => String(s[k] ?? "").trim();
  const is = (k: string, v: string) => str(k).toLowerCase() === v;
  const english = locale === "en" ? undefined : "en";

  const start = str("time_horizon_start");
  const end = str("time_horizon_end");
  const horizon = start && end ? t("horizonSpan", { start, end }) : end ? t("horizonTo", { end }) : start ? t("horizonFrom", { start }) : "";
  const techs = TECH.filter((k) => is(k, "yes"));
  const features = (["yes", "partial", "no"] as const)
    .map((v) => ({ v, names: FEATURES.filter((k) => is(k, v)).map((k) => lowerFirst(label("feature", k))) }))
    .filter((g) => g.names.length > 0);
  const policy = POLICY.filter((k) => is(k, "yes")).map((k) => t(`goals.${k}`));
  const pct = (v: unknown) => f.number(Number(v), { style: "percent", maximumFractionDigits: 1 });
  const rate = str("cost_of_capital") === "" ? ""
    : s.coc_min == null || s.coc_max == null ? t("notStated")
    : s.coc_min === s.coc_max ? pct(s.coc_min) : t("rateSpan", { min: pct(s.coc_min), max: pct(s.coc_max) });
  const users = is("institutional_users", "unknown") ? "" : str("institutional_users");
  const financing = str("financing_modelling");

  // the fields left empty in this record, named together instead of one "not extracted" each
  const blank = [
    !horizon && t("horizon"),
    !str("approach") && t("approach"),
    !str("method") && t("method"),
    !str("mathematical_approach") && t("math"),
    TECH.every((k) => !str(k)) && t("technologies"),
    !str("strengths") && t("strengths"),
    !str("weaknesses") && t("weaknesses"),
    !str("agenda_2063") && t("goals.agenda_2063"),
    !rate && t("coc"),
    !financing && t("financing"),
    !users && t("users"),
  ].filter((x): x is string => !!x);

  const countries = s.countries.map((iso) => countryInfo(iso, locale));
  const pools = [...new Set(countries.map((x) => x.pool).filter(Boolean))];
  const origin = str("author_origin").split(/[,;]/).map((x) => x.trim()).filter(Boolean).map((x) => regionName(x, locale));
  const countryLinks = countries.map((x, i) => (
    <Fragment key={x.iso2}>{i > 0 && ", "}<Link href={`/observatory/countries/${x.iso2}`} className="link">{x.name}</Link></Fragment>
  ));

  return (
    <div className={WRAP}>
      <PageHead
        long
        crumbs={[{ label: nav("observatory"), href: "/observatory" }, { label: nav("obs.studies"), href: "/observatory/studies" }, { label: t("number", { id: s.study_id }) }]}
        title={<span lang={english}>{s.full_title || s.model_name}</span>}
        lede={[s.authors, s.year, s.model_name].filter(Boolean).join(" · ")}
      >
        <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3">
          {s.link && <Button size="lg" asChild><a href={s.link} target="_blank" rel="noreferrer">{t("openSource")}<ExternalLink aria-hidden="true" /></a></Button>}
          <Link href={`/contribute?kind=correction&study=${s.study_id}`} className="link py-1 text-md">{t("suggest")}</Link>
        </div>
      </PageHead>

      {/* phones read: what the study asks and finds, where and by whom, then its model */}
      <div className="grid gap-x-16 gap-y-9 lg:grid-cols-[minmax(0,1fr)_330px] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-9">
          <Block title={t("objective")} description={english ? t("inEnglish") : undefined}><p lang={english} className="max-w-[44em]">{s.study_objective || t("empty")}</p></Block>
          <Block title={t("keyResult")}><p lang={english} className="max-w-[44em]">{s.key_result || t("empty")}</p></Block>
          {(s.strengths || s.weaknesses) && (
            <Block title={t("judgement")}>
              <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
                {s.strengths && <div><h3 className="font-semibold">{t("strengths")}</h3><p lang={english} className="mt-1.5 text-md text-ink-2">{s.strengths}</p></div>}
                {s.weaknesses && <div><h3 className="font-semibold">{t("weaknesses")}</h3><p lang={english} className="mt-1.5 text-md text-ink-2">{s.weaknesses}</p></div>}
              </div>
            </Block>
          )}
        </div>

        <aside className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <SideBlock first title={t("brief")}>
            <p>{t("briefLevel", { level: s.level, scale: s.scale })}</p>
            <p>{t("briefSource", { grey: s.grey_literature || "no", source: s.source })}</p>
            {s.doi && <p className="text-muted-foreground">DOI {s.doi}</p>}
          </SideBlock>
          <SideBlock title={t("countriesTitle", { n: countries.length })}>
            {countries.length > MANY ? (
              <details><summary className="w-fit cursor-pointer text-link underline decoration-1 underline-offset-4">{t("countriesMany", { n: countries.length })}</summary><p className="mt-1.5">{countryLinks}</p></details>
            ) : <p>{countryLinks}</p>}
            {pools.length > 0 && <p className="text-muted-foreground">{t("poolsOf", { n: pools.length, list: pools.join(", ") })}</p>}
          </SideBlock>
          <SideBlock title={t("toolsTitle", { n: s.tool_profiles.length })}>
            {s.tool_profiles.map((x) => (
              <p key={x.tool_name}>
                <Link href={`/observatory/tools/${encodeURIComponent(x.tool_name)}`} className="link">{x.tool_name}</Link>
                <span className="block text-muted-foreground">{label("license", x.license)}, {lowerFirst(label("type", x.type))}</span>
              </p>
            ))}
            {s.tool_profiles.length === 0 && <p className="text-muted-foreground">{t("noTool")}</p>}
          </SideBlock>
          <SideBlock title={t("who")}>
            <p suppressHydrationWarning>{t("team", { kind: s.local_ownership || "other" })}{origin.length > 0 && t("teamFrom", { list: origin.join(", ") })}</p>
            {str("authors_affiliation") && <p lang={english} className="text-muted-foreground">{str("authors_affiliation").replace(/\s*[,;]\s*(?=[A-Z])/g, ", ")}</p>}
          </SideBlock>
          <p className="border-t border-rule pt-3.5 text-md text-muted-foreground">{t("provenance")} <Link href="/methodology" className="link">{t("methodLink")}</Link></p>
        </aside>

        <Block title={t("covers")} className="self-start">
          <Facts>
            <Fact name={t("category")}>{list("category", s.study_category)}</Fact>
            {horizon && <Fact name={t("horizon")}>{horizon}</Fact>}
            <Fact name={t("sector")}>{list("sector", str("sector"))}</Fact>
            {str("approach") && <Fact name={t("approach")}>{list("approach", str("approach"))}</Fact>}
            {str("method") && <Fact name={t("method")}>{list("method", str("method"))}</Fact>}
            {str("mathematical_approach") && <Fact name={t("math")}>{list("math", str("mathematical_approach"))}</Fact>}
            {techs.length > 0 && <Fact name={t("technologies")}>{techs.map((k, i) => (i ? lowerFirst(label("tech", k)) : label("tech", k))).join(", ")}</Fact>}
            <Fact name={t("features")}>{features.map((g) => <span key={g.v} className="block">{t(`featureGroup.${g.v}`, { list: g.names.join(", ") })}</span>)}</Fact>
            <Fact name={t("policy")}>{policy.length ? policy.join(", ") : t("noGoal")}</Fact>
            <Fact name={t("theme")}>{list("theme", str("aisesa_theme"))}</Fact>
            <Fact name={t("licence")}>{label("open_source", s.open_source)}</Fact>
            {rate && <Fact name={t("coc")}>{rate}</Fact>}
            {financing && <Fact name={t("financing")}>{label("yesno", financing)}{str("financing_mechanism") && <span lang={english}>{t("mechanism", { x: str("financing_mechanism") })}</span>}</Fact>}
            {users && <Fact name={t("users")}><span lang={english}>{users}</span></Fact>}
          </Facts>
          {blank.length > 0 && (
            <details className="mt-4 max-w-[44em] text-md text-muted-foreground">
              <summary className="w-fit cursor-pointer py-1 text-foreground underline decoration-link decoration-1 underline-offset-4">{t("blank", { n: blank.length })}</summary>
              <p className="mt-2">{blank.map((x, i) => (i ? lowerFirst(x) : x)).join(", ")}.</p>
              <p className="mt-2">{s.level === "light" && `${t("blankLight")} `}{t("blankMeaning")}</p>
            </details>
          )}
        </Block>
      </div>
    </div>
  );
}
