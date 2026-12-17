"use client";

import { useId, useMemo, type CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import type { CountrySummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/misc";
import { InkTip, useMapTip, useTextScale } from "@/components/observatory/map-tip";
import { AFRICA_COUNTRIES } from "@/components/observatory/study-card";

/** One file of public/geo/countries (scripts/build-country-geo.mjs): paths already projected to
 *  the frame, with the source and the licence of the country's divisions. */
type CountryGeo = {
  iso3: string;
  w: number;
  h: number;
  source: string;
  license: string;
  regions: { n: string; d: string }[];
  neighbours: { iso3: string; d: string; at: [number, number] | null; over?: boolean }[];
  lakes: string[];
  cities: { en: string; fr: string; x: number; y: number }[];
};

/** ISO3 → ISO2 of the 54 countries of the inventory. */
const ISO2: Record<string, string> = Object.fromEntries(Object.entries(AFRICA_COUNTRIES).map(([iso2, c]) => [c.iso3, iso2]));
/** ISO3 → ISO2 of the other countries that can border the frame (for their localised names). */
const OUTSIDE: Record<string, string> = {
  ESP: "ES", PRT: "PT", ITA: "IT", MLT: "MT", GRC: "GR", TUR: "TR", CYP: "CY", ISR: "IL", PSE: "PS", JOR: "JO", SAU: "SA", YEM: "YE",
  OMN: "OM", SYR: "SY", LBN: "LB", IRQ: "IQ", FRA: "FR", ESH: "EH",
};
/** Names that are too long for a map label. */
const SHORT: Record<string, { en: string; fr: string }> = {
  COD: { en: "DR Congo", fr: "RD Congo" },
  COG: { en: "Congo", fr: "Congo" },
  CAF: { en: "Central African Rep.", fr: "Centrafrique" },
  GNQ: { en: "Eq. Guinea", fr: "Guinée équat." },
  STP: { en: "Sao Tome", fr: "Sao Tomé" },
};

const HALO: CSSProperties = { paintOrder: "stroke", strokeLinejoin: "round", strokeWidth: "calc(3px * var(--k))" };
const T_NEIGHBOUR: CSSProperties = { ...HALO, stroke: "var(--land)", fontFamily: "var(--font-sans)", fontSize: "calc(14px * var(--k))", fontWeight: 600, fill: "var(--ink-2)" };
const T_COUNT: CSSProperties = { ...HALO, stroke: "var(--land)", fontFamily: "var(--font-sans)", fontSize: "calc(13px * var(--k))", fill: "var(--muted-foreground)" };
const T_CITY: CSSProperties = { ...HALO, stroke: "var(--brand-100)", fontFamily: "var(--font-sans)", fontSize: "calc(13.5px * var(--k))", fontWeight: 500, fill: "var(--foreground)" };

/** The map of one country: its first-level divisions in one flat green, the neighbours in grey
 *  with their name and their number of studies (a link to their page), lakes and a few cities.
 *  Hovering a division names it. The divisions carry no figure: the inventory has no data below
 *  the country. */
export function CountryMap({ iso2, name, countries, className }: {
  iso2: string;
  /** localised name of the country */
  name: string;
  /** the 54 country summaries, for the neighbours' numbers of studies */
  countries?: CountrySummary[];
  className?: string;
}) {
  const t = useTranslations("observatory.country");
  const tc = useTranslations("ui.chart");
  const locale = useLocale();
  const code = iso2.toUpperCase();
  const geo = useQuery<CountryGeo>({
    queryKey: ["country-geo", code],
    queryFn: async () => {
      const res = await fetch(`/geo/countries/${code}.json`);
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    staleTime: Infinity,
    retry: false,
  });
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const svgRef = useTextScale(640);
  const { wrapRef, tipRef, active, handlers } = useMapTip(undefined, 640);

  const regionNames = useMemo(() => {
    const dn = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames([locale], { type: "region" }) : null;
    return (iso3: string): string => {
      const short = SHORT[iso3];
      if (short) return locale === "fr" ? short.fr : short.en;
      const own = ISO2[iso3];
      if (own) return locale === "fr" ? AFRICA_COUNTRIES[own].fr : AFRICA_COUNTRIES[own].en;
      const other = OUTSIDE[iso3];
      try {
        return (other && dn?.of(other)) || iso3;
      } catch {
        return iso3;
      }
    };
  }, [locale]);
  const studiesOf = useMemo(() => new Map((countries ?? []).map((c) => [c.iso3, c.n_studies])), [countries]);

  if (geo.isLoading) return <Skeleton className={cn("aspect-[640/560] w-full", className)} />;
  const g = geo.data;
  if (!g) return <p className={cn("border-t border-border pt-3 text-[16.5px] text-muted-foreground", className)}>{t("mapMissing")}</p>;

  const under = g.neighbours.filter((n) => !n.over);
  const over = g.neighbours.filter((n) => n.over);
  const outline = g.regions.map((r) => r.d).join("");

  return (
    <figure className={cn("min-w-0", className)}>
      <div ref={wrapRef} className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${g.w} ${g.h}`}
          role="img"
          aria-label={t("mapAria", { name })}
          className="block h-auto w-full"
          style={{ ["--k" as string]: 1 }}
        >
          <rect width={g.w} height={g.h} fill="var(--sea)" />
          <g fill="var(--land)" stroke="var(--background)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round">
            {under.map((n) => (
              <path key={n.iso3} d={n.d} vectorEffect="non-scaling-stroke" />
            ))}
          </g>

          {/* A territory that the source's divisions run into is drawn apart: the country's outline
              stops where it starts (mask), and follows their shared border instead (clip). */}
          {over.length > 0 && (
            <defs>
              <mask id={`${uid}-out`} maskUnits="userSpaceOnUse" x={0} y={0} width={g.w} height={g.h}>
                <rect width={g.w} height={g.h} fill="#fff" />
                {over.map((n) => (
                  <path key={n.iso3} d={n.d} fill="#000" stroke="#000" strokeWidth={5} strokeLinejoin="round" />
                ))}
              </mask>
              <clipPath id={`${uid}-in`}>
                <path d={outline} />
              </clipPath>
            </defs>
          )}

          {/* the country: a dark line under the divisions draws its outline */}
          <path
            d={outline}
            fill="none"
            stroke="var(--coast)"
            strokeWidth={3}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            mask={over.length ? `url(#${uid}-out)` : undefined}
          />
          <g stroke="var(--background)" strokeWidth={0.9} strokeLinejoin="round">
            {g.regions.map((r, i) => (
              <path
                key={`${r.n}-${i}`}
                d={r.d}
                data-key={String(i)}
                vectorEffect="non-scaling-stroke"
                className="fill-brand-200 hover:fill-brand-300"
                onMouseEnter={handlers.onMouseEnter}
                onMouseMove={handlers.onMouseMove}
                onMouseLeave={handlers.onMouseLeave}
              />
            ))}
          </g>

          {over.length > 0 && (
            <>
              <g clipPath={`url(#${uid}-in)`} fill="none" stroke="var(--coast)" strokeWidth={3} strokeLinejoin="round">
                {over.map((n) => (
                  <path key={n.iso3} d={n.d} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              <g fill="var(--land)" stroke="var(--background)" strokeWidth={1} strokeLinejoin="round">
                {over.map((n) => (
                  <path key={n.iso3} d={n.d} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            </>
          )}

          <g fill="var(--sea)" stroke="var(--coast)" strokeWidth={0.6} strokeOpacity={0.55} pointerEvents="none">
            {g.lakes.map((d, i) => (
              <path key={i} d={d} vectorEffect="non-scaling-stroke" />
            ))}
          </g>

          {g.neighbours.map((n) => {
            if (!n.at) return null;
            const own = ISO2[n.iso3];
            const count = studiesOf.get(n.iso3);
            const text = (
              <>
                <text x={n.at[0]} y={n.at[1]} textAnchor="middle" style={T_NEIGHBOUR}>
                  {regionNames(n.iso3)}
                </text>
                {own && count !== undefined && (
                  <text x={n.at[0]} y={n.at[1]} dy="1.25em" textAnchor="middle" style={T_COUNT}>
                    {tc("nStudies", { n: count })}
                  </text>
                )}
              </>
            );
            return own ? (
              <Link key={n.iso3} href={`/observatory/countries/${own}`} className="[&:hover_text]:fill-link [&:hover_text:first-child]:underline">
                {text}
              </Link>
            ) : (
              <g key={n.iso3}>{text}</g>
            );
          })}

          <g pointerEvents="none">
            {g.cities.map((c) => {
              const left = c.x > g.w - 120;
              return (
                <g key={c.en}>
                  <circle cx={c.x} cy={c.y} r={3.2} fill="var(--foreground)" stroke="var(--background)" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
                  <text x={c.x + (left ? -7 : 7)} y={c.y} dy="0.34em" textAnchor={left ? "end" : "start"} style={T_CITY}>
                    {locale === "fr" ? c.fr : c.en}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
        {active && g.regions[Number(active.key)] && <InkTip tipRef={tipRef} code={g.iso3} name={g.regions[Number(active.key)].n} lines={[]} />}
      </div>
      <figcaption className="cap mt-3">
        {t("mapCaption", { name, n: g.regions.length })} {over.map((n) => t("mapOver", { name: regionNames(n.iso3) })).join(" ")}{over.length ? " " : ""}
        {t("mapSource", { source: g.source, license: g.license })}
      </figcaption>
      <details className="mt-2 text-[16px] leading-[1.5] text-ink-2">
        <summary className="cursor-pointer text-foreground underline decoration-link decoration-1 underline-offset-4 hover:text-link">
          {t("mapDivisions", { n: g.regions.length })}
        </summary>
        <p className="mt-2">{g.regions.map((r) => r.n).join(" · ")}</p>
      </details>
    </figure>
  );
}
