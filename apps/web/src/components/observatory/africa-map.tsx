"use client";

import { useId, useMemo, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import geoJson from "@/data/geo-africa.json";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Caption } from "@/components/observatory/kpi";
import { AFRICA_COUNTRIES } from "@/data/africa-countries";
import { BREAKS, METRIC_RAMP, RAMPS, classCounts, classLabels, classOf, type MapMetric, type RampKey } from "@/components/observatory/map-classes";
import { LegendKey, LegendKeys, MapLegend, StepLegend } from "@/components/observatory/map-legend";
import { InkTip, useMapTip, useTextScale } from "@/components/observatory/map-tip";

/* ── precomputed plate (scripts/build-geo.mjs → src/data/geo-africa.json) ─────────────────── */
type GeoAfrica = {
  countries: { iso3: string; d: string; c: [number, number] }[];
  islands: { iso3: string; x: number; y: number; pos: "n" | "s" | "e" | "w" }[];
  coast: string;
};
const G = geoJson as unknown as GeoAfrica;
/** x, y, width, height of the plate: the 54 countries, without the land around them */
const VIEW = [41, 92, 520, 448];
const [X, Y, W] = VIEW;
const ISLAND_R = 4.2;
/** Every shape of the inventory; Western Sahara is drawn too, always hatched. */
const SHOWN = [...G.countries, ...G.islands].map((c) => c.iso3).filter((c) => c !== "ESH");

/** ISO3 → power pool and names, from the shared country list. */
const BY_ISO3 = Object.fromEntries(Object.values(AFRICA_COUNTRIES).map((c) => [c.iso3, c]));

/** Where a country or island sits on the plate: its centroid or its dot. */
function anchorOf(iso3: string): [number, number] | undefined {
  const c = G.countries.find((x) => x.iso3 === iso3);
  if (c) return c.c;
  const i = G.islands.find((x) => x.iso3 === iso3);
  return i ? [i.x, i.y] : undefined;
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The country an arrow key leads to: the closest one on that side, a country off to one side
 *  counting as twice as far. */
function nearest(from: string, [dx, dy]: [number, number], among: string[]): string | undefined {
  const at = anchorOf(from);
  let best: string | undefined, least = Infinity;
  for (const c of at ? among : []) {
    const [x, y] = anchorOf(c)!, ahead = (x - at![0]) * dx + (y - at![1]) * dy;
    const far = ahead + 2 * Math.abs((x - at![0]) * dy + (y - at![1]) * dx);
    if (c !== from && ahead > 1 && far < least) [best, least] = [c, far];
  }
  return best;
}

/** Island names at a fixed size on screen: font-size = 14px × --k, with a halo of the sea's colour. */
const ISLAND_NAME: CSSProperties = {
  paintOrder: "stroke",
  stroke: "var(--sea)",
  strokeWidth: "calc(3px * var(--k))",
  strokeLinejoin: "round",
  fontFamily: "var(--font-sans)",
  fontSize: "calc(14px * var(--k))",
  fontWeight: 500,
  fill: "var(--ink-2)",
};

/* ── AfricaMap ────────────────────────────────────────────────────────────────────────────── */

export type MapDatum = {
  iso3: string;
  /** null = no value (not ranked, not assessed): hatched */
  value: number | null;
  /** country name, as shown in the tooltip */
  label: string;
  /** second line of the tooltip ("45 tools") */
  hint?: string;
  /** country page; makes the country a link */
  href?: string;
};

export type AfricaMapProps = {
  data: MapDatum[];
  /** Which fixed five-class scheme (breaks and colours) the values are read with. */
  metric: MapMetric;
  /** Another colour ramp than the metric's own. */
  ramp?: RampKey;
  className?: string;
  /** Stepped legend under the plate, unless the page draws it elsewhere. */
  legend?: boolean;
  /** Legend title, e.g. "Studies per country"; the per-class note is appended. */
  legendTitle?: ReactNode;
  /** Label for null values (tooltip and hatch key), e.g. "Not ranked". */
  emptyLabel?: string;
  /** Label for countries absent from `data`, drawn as empty land. */
  zeroLabel?: string;
  /** Called on click instead of following `href`. */
  onSelect?: (iso3: string) => void;
  /** The same countries can be picked in a list next to the map: the plate is then a picture for the
   *  keyboard and for screen readers. */
  listed?: boolean;
  /** Country kept outlined in ink (the one whose figures are shown next to the map). */
  selected?: string | null;
  /** Countries drawn as plain land, without a class colour (outside the chosen power pool). */
  muted?: ReadonlySet<string>;
  formatValue?: (v: number) => string;
  caption?: ReactNode;
  ariaLabel?: string;
};

/** Equal-area plate of the 54 countries (Lambert azimuthal): coastline, hatched countries without
 *  a value, island states as dots, five fixed classes and a stepped legend. The geometry is
 *  precomputed; only the fills and the text factor --k are worked out here.
 *
 *  The Tab key stops once on the map; the arrows then go from country to country. */
export function AfricaMap({
  data, metric, ramp: rampKey, className, legend = true, legendTitle, emptyLabel, zeroLabel, onSelect, listed = false, selected, muted, formatValue, caption, ariaLabel,
}: AfricaMapProps) {
  const t = useTranslations("ui.map");
  const locale = useLocale();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hatchId = `em-hatch-${uid}`;

  const byIso = useMemo(() => new Map(data.map((d) => [d.iso3, d])), [data]);
  const breaks = BREAKS[metric];
  const ramp = RAMPS[rampKey ?? METRIC_RAMP[metric]];
  const nf = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const emptyText = emptyLabel || t("noData");
  const zeroText = zeroLabel || t("none");

  const nameOf = (iso3: string) => {
    if (iso3 === "ESH") return t("westernSahara");
    const c = BY_ISO3[iso3];
    return c ? (locale === "fr" ? c.fr : c.en) : byIso.get(iso3)?.label || iso3;
  };
  const codeOf = (iso3: string) => {
    const pool = BY_ISO3[iso3]?.pool;
    return pool ? `${iso3} · ${pool}` : iso3;
  };
  const fillOf = (iso3: string) => {
    if (iso3 === "ESH") return `url(#${hatchId})`;
    const d = byIso.get(iso3);
    if (!d || muted?.has(iso3)) return "var(--land)";
    const c = classOf(d.value, breaks);
    return c < 0 ? `url(#${hatchId})` : ramp[c];
  };
  const linesOf = (iso3: string) => {
    if (iso3 === "ESH") return [t("noData")];
    const d = byIso.get(iso3);
    if (!d) return [zeroText];
    return [d.value === null ? emptyText : (formatValue ?? nf.format)(d.value), ...(d.hint ? [d.hint] : [])];
  };

  /* legend content */
  const known = data.filter((d) => SHOWN.includes(d.iso3));
  const values = known.map((d) => d.value).filter((v): v is number => v !== null && Number.isFinite(v));
  const labels = classLabels(breaks, { locale, metric, min: values.length ? Math.min(...values) : undefined });
  const hasNull = known.some((d) => d.value === null);
  const hasZero = SHOWN.some((c) => !byIso.has(c));

  const svgRef = useTextScale(W);
  const { wrapRef, tipRef, active, handlers: h } = useMapTip((key) => {
    const at = anchorOf(key);
    return at ? [at[0] - X, at[1] - Y] : undefined;
  }, W);

  const linked = data.some((d) => d.href);
  const interactive = !listed && (Boolean(onSelect) || linked);
  const [visited, setVisited] = useState<string | null>(null);
  const stops = useMemo(() => (interactive ? data.filter((d) => anchorOf(d.iso3)).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).map((d) => d.iso3) : []), [data, interactive]);
  const stop = visited && stops.includes(visited) ? visited : stops[0];
  const roam = {
    ...h,
    onFocus: (e: FocusEvent<Element>) => {
      setVisited(e.currentTarget.getAttribute("data-key"));
      h.onFocus(e);
    },
    onKeyDown: (e: KeyboardEvent) => {
      const here = e.currentTarget.getAttribute("data-key") ?? "";
      const there = ARROWS[e.key] && nearest(here, ARROWS[e.key], stops);
      if (there) {
        e.preventDefault();
        svgRef.current?.querySelector<SVGElement>(`[data-key="${there}"]`)?.focus();
      } else if (onSelect && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        onSelect(here);
      }
    },
  };

  /** A country as a link, as a button or, next to a list, as a shape the mouse can point at. */
  const wrap = (iso3: string, shape: ReactNode) => {
    const d = byIso.get(iso3);
    const name = listed ? undefined : `${nameOf(iso3)} · ${codeOf(iso3)}: ${linesOf(iso3).join(", ")}`;
    if (d?.href) {
      return (
        <Link
          key={iso3}
          data-key={iso3}
          href={d.href}
          prefetch={false}
          aria-label={name}
          aria-hidden={listed || undefined}
          tabIndex={!listed && iso3 === stop ? 0 : -1}
          className="cursor-pointer outline-none"
          onClick={onSelect ? (e: MouseEvent) => { e.preventDefault(); onSelect(iso3); } : undefined}
          {...(listed ? h : roam)}
        >
          {shape}
        </Link>
      );
    }
    if (onSelect && d && !listed) {
      return (
        <g key={iso3} data-key={iso3} role="button" tabIndex={iso3 === stop ? 0 : -1} aria-pressed={selected === iso3} aria-label={name} className="cursor-pointer outline-none" onClick={() => onSelect(iso3)} {...roam}>
          {shape}
        </g>
      );
    }
    return (
      <g
        key={iso3}
        data-key={iso3}
        aria-hidden
        className={onSelect && d ? "cursor-pointer" : undefined}
        onClick={onSelect && d ? () => onSelect(iso3) : undefined}
        onMouseEnter={h.onMouseEnter}
        onMouseMove={h.onMouseMove}
        onMouseLeave={h.onMouseLeave}
      >
        {shape}
      </g>
    );
  };

  /** The outline of one country or island, drawn over the others. */
  const outlineOf = (iso3: string, grow = 1) => {
    const c = G.countries.find((x) => x.iso3 === iso3), i = G.islands.find((x) => x.iso3 === iso3);
    if (c) return <path d={c.d} vectorEffect="non-scaling-stroke" />;
    return i ? <circle cx={i.x} cy={i.y} r={ISLAND_R + grow} vectorEffect="non-scaling-stroke" /> : null;
  };

  const Root = caption !== undefined ? "figure" : "div";
  return (
    <Root className={cn("min-w-0", className)}>
      <div ref={wrapRef} className="relative">
        <svg
          ref={svgRef}
          viewBox={VIEW.join(" ")}
          className="block h-auto w-full select-none"
          style={{ ["--k" as string]: 1 }}
          role={interactive || linked ? "group" : "img"}
          aria-label={ariaLabel ?? (typeof legendTitle === "string" ? legendTitle : t("aria"))}
        >
          <defs>
            <pattern id={hatchId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill="var(--background)" />
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--nodata)" strokeWidth="1.2" />
            </pattern>
          </defs>
          <g>
            {G.countries.map((c) => wrap(c.iso3, <path d={c.d} fill={fillOf(c.iso3)} stroke="var(--background)" strokeWidth={0.7} strokeLinejoin="round" />))}
          </g>
          <path d={G.coast} fill="none" stroke="var(--coast)" strokeWidth={0.8} strokeLinejoin="round" pointerEvents="none" aria-hidden />
          <g>
            {G.islands.map((i) =>
              wrap(
                i.iso3,
                <>
                  <circle cx={i.x} cy={i.y} r={11} fill="transparent" />
                  <circle cx={i.x} cy={i.y} r={ISLAND_R} fill={fillOf(i.iso3)} stroke="var(--coast)" strokeWidth={0.9} />
                </>,
              ),
            )}
          </g>
          {/* a phone's plate is too narrow for the names: the legend says what the dots are */}
          <g aria-hidden pointerEvents="none" className="max-sm:hidden">
            {G.islands.map((i) => {
              // names near the east or west edge are set flush to that side so they stay on the plate
              const above = i.pos === "n" || i.pos === "s";
              const east = above && i.x > X + W - 71;
              const west = above && i.x < X + 71;
              return (
                <text
                  key={i.iso3}
                  x={east ? i.x + 9 : west ? X + 3 : i.pos === "e" ? i.x + 7 : i.pos === "w" ? i.x - 7 : i.x}
                  y={i.pos === "n" ? i.y - 6.5 : i.pos === "s" ? i.y + 6.5 : i.y}
                  dy={i.pos === "s" ? "0.8em" : i.pos === "n" ? undefined : "0.35em"}
                  textAnchor={east ? "end" : west ? "start" : i.pos === "e" ? "start" : i.pos === "w" ? "end" : "middle"}
                  style={ISLAND_NAME}
                >
                  {nameOf(i.iso3)}
                </text>
              );
            })}
          </g>
          {selected && (
            <g pointerEvents="none" fill="none" stroke="var(--foreground)" strokeWidth={2.5} strokeLinejoin="round">{outlineOf(selected, 1.5)}</g>
          )}
          {/* pointed at: a 2px ink outline; reached with the keyboard: a 2px ring over a white halo, so it reads on dark fills */}
          {active && (
            <g pointerEvents="none" fill="none" strokeLinejoin="round">
              {active.focus && <g stroke="var(--background)" strokeWidth={5}>{outlineOf(active.key)}</g>}
              <g stroke={active.focus ? "var(--ring)" : "var(--foreground)"} strokeWidth={2}>{outlineOf(active.key)}</g>
            </g>
          )}
        </svg>
        {active && <InkTip tipRef={tipRef} code={codeOf(active.key)} name={nameOf(active.key)} lines={linesOf(active.key)} />}
      </div>
      {legend && (
        <MapLegend>
          <StepLegend title={legendTitle} colors={ramp} labels={labels} counts={classCounts(values, breaks)} />
          {/* Western Sahara is always hatched, so the key always shows */}
          <LegendKeys>
            <LegendKey kind="nodata" label={hasNull ? emptyText : t("noData")} />
            {hasZero && <LegendKey kind="zero" label={zeroText} />}
            <LegendKey kind="island" label={t("islands")} color={ramp[0]} />
          </LegendKeys>
        </MapLegend>
      )}
      {caption !== undefined && <Caption>{caption}</Caption>}
    </Root>
  );
}
