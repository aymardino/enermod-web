"use client";

import { Fragment, useId, useMemo, useState, type CSSProperties } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import type { CountrySummary } from "@/lib/api";
import { LINE, placeLabels, type LabelGeo } from "@/lib/map-labels";
import { regionName } from "@/lib/region-names";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/misc";
import { InkTip, useMapTip, useTextScale } from "@/components/observatory/map-tip";
import { AFRICA_COUNTRIES } from "@/data/africa-countries";
import MAPS from "@/data/country-maps.json";
import { LAND_BORDERS } from "@/data/land-borders";

/** One file of public/geo/countries (scripts/build-country-geo.mjs): paths already projected to
 *  the frame, with the names of the divisions, the neighbours, the lakes and a few cities. */
interface CountryGeo extends LabelGeo {
  regions: { n: string; d: string }[];
  neighbours: { iso3: string; d: string; at: [number, number] | null; over?: boolean }[];
  lakes: string[];
  cities: { en: string; fr: string; x: number; y: number }[];
}
type MapSource = { n: number; source: string; license: string; over?: string[] };

const SOURCES = MAPS as Record<string, MapSource>;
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
function mapName(iso3: string, locale: string): string {
  return SHORT[iso3]?.[locale === "fr" ? "fr" : "en"] ?? regionName(ISO2[iso3] ?? OUTSIDE[iso3] ?? iso3, locale, iso3);
}

/** Size of the names on screen, whatever the width of the map. */
const TEXT = 14;
/** Above this factor (a map under 460px wide, on a phone) names lose their number of studies, which
 *  the sentence under the map then gives. */
const COMPACT = 1.4;
const T: CSSProperties = { fontFamily: "var(--font-sans)", fontSize: `calc(${TEXT}px * var(--k))`, paintOrder: "stroke", strokeLinejoin: "round", strokeWidth: "calc(3px * var(--k))" };

/** The map of one country: its first-level divisions in one flat green, the neighbours in grey
 *  with their name and their number of studies (a link to their page), lakes and a few cities.
 *  Pointing at a division, or tapping it, names it. The divisions carry no figure: the inventory has
 *  no data below the country. What is written under the map does not wait for it. */
export function CountryMap({ iso2, name, countries, className }: {
  iso2: string;
  /** localised name of the country */
  name: string;
  /** the 54 country summaries, for the neighbours' numbers of studies */
  countries?: CountrySummary[];
  className?: string;
}) {
  const t = useTranslations("observatory.country");
  const locale = useLocale();
  const f = useFormatter();
  const code = iso2.toUpperCase();
  const { data: geo, isError } = useQuery<CountryGeo>({
    queryKey: ["country-geo", code],
    queryFn: async () => {
      const res = await fetch(`/geo/countries/${code}.json`);
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    staleTime: Infinity,
    retry: false,
  });
  const source = SOURCES[code];
  const studies = useMemo(() => new Map((countries ?? []).map((c) => [c.iso_code, c.n_studies])), [countries]);
  const borders = (LAND_BORDERS[code] ?? [])
    .map((x) => ({ iso2: x, name: regionName(x, locale), n: studies.get(x) }))
    .sort((a, b) => (b.n ?? 0) - (a.n ?? 0) || a.name.localeCompare(b.name, locale));

  return (
    <figure className={cn("min-w-0", className)}>
      {geo ? <Plate key={code} geo={geo} name={name} studies={studies} /> : isError ? <p className="border-t border-border pt-3 text-md text-muted-foreground">{t("mapMissing")}</p> : <Skeleton className="aspect-[640/560] w-full" />}
      {source && !isError && (
        <>
          <figcaption className="mt-3 text-sm leading-[1.5] text-ink-2">
            {t("mapCaption", { n: source.n })}
            {borders.length > 0 && <span className="max-[489px]:hidden"> {t("mapCounts")}</span>}
            {source.over?.map((x) => ` ${t("mapOver", { name: mapName(x, locale) })}`)}
            <span className="mt-1.5 block text-xs text-muted-foreground">{t("mapSource", { source: source.source, license: source.license })}</span>
          </figcaption>
          {borders.length > 0 && (
            <p className="mt-3 text-md leading-[1.7] min-[490px]:hidden">
              {t("mapBorders", { n: borders.length })}{" "}
              {borders.map((x, i) => (
                <Fragment key={x.iso2}>
                  {i > 0 && ", "}
                  <Link href={`/observatory/countries/${x.iso2}`} className="link">{x.name}</Link>
                  {x.n !== undefined && ` ${f.number(x.n)}`}
                </Fragment>
              ))}
            </p>
          )}
          <details className="mt-3 text-sm leading-[1.5] text-ink-2">
            <summary className="cursor-pointer py-0.5 text-foreground underline decoration-link decoration-1 underline-offset-4 hover:text-link">{t("mapDivisions", { n: source.n })}</summary>
            <p className="mt-2">{geo?.regions.map((r) => r.n).join(" · ")}</p>
          </details>
        </>
      )}
    </figure>
  );
}

function Plate({ geo: g, name, studies }: { geo: CountryGeo; name: string; studies: Map<string, number> }) {
  const t = useTranslations("observatory.country");
  const tc = useTranslations("ui.chart");
  const locale = useLocale();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // factor from the text's size on screen to the frame's units; 0 until the map is measured
  const [k, setK] = useState(0);
  const svgRef = useTextScale(g.w, setK);
  const { wrapRef, tipRef, active, handlers } = useMapTip(undefined, g.w);
  const compact = k > COMPACT;

  const labels = useMemo(() => {
    if (!k) return null;
    const names = g.neighbours.map((n) => {
      const count = studies.get(ISO2[n.iso3]);
      return [mapName(n.iso3, locale), ...(compact || count === undefined ? [] : [tc("nStudies", { n: count })])];
    });
    const cities = g.cities.map((c) => (locale === "fr" ? c.fr : c.en));
    return { names, cities, placed: placeLabels(g, { em: TEXT * k, cities, neighbours: names, maxCities: compact ? 3 : cities.length }) };
  }, [g, k, compact, studies, locale, tc]);

  const under = g.neighbours.filter((n) => !n.over);
  const over = g.neighbours.filter((n) => n.over);
  const outline = g.regions.map((r) => r.d).join("");

  return (
    <div ref={wrapRef} className="relative">
      {/* on a phone the map is a picture (the links are in the sentence under it); elsewhere the
          neighbours' names are links, which a picture may not hold */}
      <svg ref={svgRef} viewBox={`0 0 ${g.w} ${g.h}`} role={compact ? "img" : "group"} aria-label={t("mapAria", { name })} className="block h-auto w-full" style={{ ["--k" as string]: 1 }}>
        <g aria-hidden="true">
          <rect width={g.w} height={g.h} fill="var(--sea)" onClick={handlers.onTap} />
          <g fill="var(--land)" stroke="var(--background)" strokeWidth={1} strokeLinejoin="round" onClick={handlers.onTap}>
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
          <path d={outline} fill="none" stroke="var(--coast)" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" mask={over.length ? `url(#${uid}-out)` : undefined} />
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
                onClick={handlers.onTap}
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
        </g>

        {labels?.placed.neighbours.map(({ index, x, y }) => {
          const n = g.neighbours[index], own = ISO2[n.iso3];
          const [first, count] = labels.names[index];
          const text = (
            <>
              <text x={x} y={y} textAnchor="middle" style={{ ...T, stroke: "var(--land)", fontWeight: 600 }} className="fill-ink-2">{first}</text>
              {count && <text x={x} y={y} dy={`${LINE}em`} textAnchor="middle" style={{ ...T, stroke: "var(--land)" }} className="fill-muted-foreground">{count}</text>}
            </>
          );
          return own && !compact ? (
            <Link key={n.iso3} href={`/observatory/countries/${own}`} className="hover:[&_text]:fill-link hover:[&_text:first-child]:underline focus-visible:[&_text]:fill-link focus-visible:[&_text:first-child]:underline">
              {text}
            </Link>
          ) : (
            <g key={n.iso3} pointerEvents="none">{text}</g>
          );
        })}

        <g pointerEvents="none">
          {labels?.placed.cities.map(({ index, x, y, anchor }) => (
            <g key={index}>
              <circle cx={g.cities[index].x} cy={g.cities[index].y} r={3.2 * k} fill="var(--foreground)" stroke="var(--background)" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              <text x={x} y={y} textAnchor={anchor} style={{ ...T, stroke: "var(--brand-100)", fontWeight: 500 }} className="fill-foreground">{labels.cities[index]}</text>
            </g>
          ))}
        </g>
      </svg>
      {active && g.regions[Number(active.key)] && <InkTip tipRef={tipRef} code={name} name={g.regions[Number(active.key)].n} lines={[]} />}
    </div>
  );
}
