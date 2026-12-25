"use client";

import { useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { geoEqualEarth, geoGraticule, geoPath } from "d3-geo";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { worldFeatures } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { Caption } from "@/components/observatory/kpi";
import { BREAKS, RAMPS, classCounts, classLabels, classOf, type Breaks } from "@/components/observatory/map-classes";
import { LegendKey, MapLegend, StepLegend } from "@/components/observatory/map-legend";
import { InkTip, useMapTip, useTextScale } from "@/components/observatory/map-tip";

export type OriginRow = { iso3: string; n: number; name: string; group: "africa" | "outside" };
export type OriginGroup = "all" | "africa" | "outside";

const WW = 640;
const MAX_ZOOM = 6;
const DOT_R = 3.2;

/** Small states that Natural Earth 1:110m does not draw: shown as a dot at their position
 *  [longitude, latitude] when they have authors. */
const SMALL_STATES: Record<string, [number, number]> = {
  CPV: [-23.6, 15.1], STP: [6.6, 0.3], COM: [43.3, -11.7], MUS: [57.55, -20.25], SYC: [55.45, -4.68],
  SGP: [103.82, 1.35], MLT: [14.45, 35.9], BHR: [50.55, 26.07], HKG: [114.17, 22.32], MDV: [73.5, 4.2], BRB: [-59.55, 13.19],
};

/** World map of the authors' countries on Equal Earth: one ramp for institutions in Africa,
 *  another for institutions outside, fixed authorship breaks. `group` keeps one of the two and
 *  draws the other as plain land; `onSelect` makes the countries with authors clickable; `zoom`
 *  adds the zoom buttons (drag to move once zoomed). */
export function WorldOriginMap({
  rows,
  className,
  labels,
  breaks = BREAKS.authorship,
  legend = true,
  group = "all",
  selected,
  onSelect,
  zoom = false,
  fig,
  caption,
  ariaLabel,
}: {
  rows: OriginRow[];
  className?: string;
  /** africa / outside name the two groups (legend titles and tooltip); studies is the value unit.
   *  legendAfrica / legendOutside override the legend titles. */
  labels: { africa: string; outside: string; studies: string; legendAfrica?: string; legendOutside?: string; none?: string };
  breaks?: Breaks;
  legend?: boolean;
  group?: OriginGroup;
  selected?: string | null;
  onSelect?: (iso3: string) => void;
  zoom?: boolean;
  fig?: number | string;
  caption?: ReactNode;
  ariaLabel?: string;
}) {
  const t = useTranslations("ui.map");
  const locale = useLocale();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `em-wclip-${uid}`;
  const features = useMemo(() => worldFeatures(), []);
  const { path, height, outline, graticule, project } = useMemo(() => {
    // crop the empty Antarctic latitudes: fit the outline of 58°S…84°N
    const grat = geoGraticule().extent([[-180, -58], [180, 84]]).step([30, 30]);
    const outlineGeo = grat.outline();
    const projection = geoEqualEarth().fitWidth(WW, outlineGeo);
    const p = geoPath(projection);
    const [[, y0], [, y1]] = p.bounds(outlineGeo);
    projection.translate([projection.translate()[0], projection.translate()[1] - y0 + 1]);
    return { path: p, height: Math.ceil(y1 - y0 + 2), outline: p(outlineGeo) ?? "", graticule: p(grat()) ?? "", project: projection };
  }, []);
  const byIso = useMemo(() => new Map(rows.map((r) => [r.iso3, r])), [rows]);
  const drawn = useMemo(() => new Set(features.map((f) => f.properties.iso3).filter(Boolean)), [features]);
  const dots = useMemo(
    () =>
      rows.flatMap((r) => {
        const at = !drawn.has(r.iso3) && SMALL_STATES[r.iso3] ? project(SMALL_STATES[r.iso3]) : null;
        // rounded: the last digits differ between the server and the browser
        return at ? [{ row: r, x: Math.round(at[0] * 100) / 100, y: Math.round(at[1] * 100) / 100 }] : [];
      }),
    [rows, drawn, project],
  );
  const nf = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const shown = (r: OriginRow | undefined): r is OriginRow => Boolean(r) && (group === "all" || r!.group === group);
  const fillOf = (r: OriginRow | undefined) => (shown(r) ? RAMPS[r.group][Math.max(0, classOf(r.n, breaks))] : "var(--land)");
  const countsA = classCounts(rows.filter((r) => r.group === "africa").map((r) => r.n), breaks);
  const countsO = classCounts(rows.filter((r) => r.group === "outside").map((r) => r.n), breaks);
  const minOf = (g: "africa" | "outside") => {
    const v = rows.filter((r) => r.group === g).map((r) => r.n);
    return v.length ? Math.min(...v) : undefined;
  };
  const { wrapRef, tipRef, active: activeTip, handlers: h } = useMapTip();
  const svgRef = useTextScale(WW);

  /* zoom and pan: the view is a scale and the viewBox point kept at the centre */
  const [view, setView] = useState({ k: 1, x: WW / 2, y: height / 2 });
  const clamp = (v: { k: number; x: number; y: number }) => {
    const k = Math.min(MAX_ZOOM, Math.max(1, v.k));
    const hw = WW / (2 * k), hh = height / (2 * k);
    return { k, x: Math.min(Math.max(v.x, hw), WW - hw), y: Math.min(Math.max(v.y, hh), height - hh) };
  };
  const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (view.k <= 1) return;
    drag.current = { px: e.clientX, py: e.clientY, x: view.x, y: view.y, moved: false };
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current, el = svgRef.current;
    if (!d || !el) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    const s = WW / el.getBoundingClientRect().width / view.k;
    setView((v) => clamp({ k: v.k, x: d.x - dx * s, y: d.y - dy * s }));
  };
  const endDrag = () => {
    // let the click that ends a drag pass first, so it is not taken for a selection
    setTimeout(() => { drag.current = null; }, 0);
  };
  const pick = (iso3: string) => {
    if (drag.current?.moved) return;
    onSelect?.(iso3);
  };

  const tipRow = activeTip ? byIso.get(activeTip.key) : undefined;
  const hovered = activeTip && shown(tipRow) ? features.find((f) => f.properties.iso3 === activeTip.key) : undefined;
  const picked = selected ? features.find((f) => f.properties.iso3 === selected) : undefined;
  const pickedDot = selected ? dots.find((d) => d.row.iso3 === selected) : undefined;
  const btn = "flex size-9 max-md:size-11 items-center justify-center border border-input bg-background text-foreground hover:bg-muted disabled:opacity-40 [&_svg]:size-[18px]";

  const Root = caption !== undefined || fig !== undefined ? "figure" : "div";
  return (
    <Root className={cn("min-w-0", className)}>
      <div ref={wrapRef} className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WW} ${height}`}
          className={cn("block h-auto w-full select-none", view.k > 1 && "cursor-grab touch-none active:cursor-grabbing")}
          role="img"
          aria-label={ariaLabel ?? t("world")}
          onPointerDown={zoom ? onPointerDown : undefined}
          onPointerMove={zoom ? onPointerMove : undefined}
          onPointerUp={zoom ? endDrag : undefined}
          onPointerLeave={zoom ? endDrag : undefined}
        >
          <defs>
            <clipPath id={clipId}>
              <path d={outline} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <path d={outline} fill="var(--sea)" />
            <g transform={`translate(${WW / 2 - view.x * view.k} ${height / 2 - view.y * view.k}) scale(${view.k})`}>
              <path d={graticule} fill="none" stroke="var(--border)" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
              {features.map((f) => {
                const key = f.properties.iso3 || f.properties.name;
                const r = byIso.get(f.properties.iso3);
                const live = shown(r);
                return (
                  <path
                    key={key}
                    d={path(f) ?? ""}
                    fill={fillOf(r)}
                    stroke="var(--background)"
                    strokeWidth={0.5}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    data-key={key}
                    className={live && onSelect ? "cursor-pointer" : undefined}
                    onClick={live && onSelect ? () => pick(f.properties.iso3) : undefined}
                    onMouseEnter={live ? h.onMouseEnter : undefined}
                    onMouseMove={live ? h.onMouseMove : undefined}
                    onMouseLeave={live ? h.onMouseLeave : undefined}
                  />
                );
              })}
              {dots.filter((d) => shown(d.row)).map((d) => (
                <g
                  key={d.row.iso3}
                  data-key={d.row.iso3}
                  className={onSelect ? "cursor-pointer" : undefined}
                  onClick={onSelect ? () => pick(d.row.iso3) : undefined}
                  onMouseEnter={h.onMouseEnter}
                  onMouseMove={h.onMouseMove}
                  onMouseLeave={h.onMouseLeave}
                >
                  <circle cx={d.x} cy={d.y} r={8 / view.k} fill="transparent" />
                  <circle cx={d.x} cy={d.y} r={DOT_R / view.k} fill={fillOf(d.row)} stroke="var(--coast)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
                </g>
              ))}
              <g fill="none" stroke="var(--foreground)" strokeLinejoin="round" pointerEvents="none">
                {hovered && <path d={path(hovered) ?? ""} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
                {picked && <path d={path(picked) ?? ""} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
                {pickedDot && <circle cx={pickedDot.x} cy={pickedDot.y} r={(DOT_R + 2) / view.k} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
              </g>
            </g>
          </g>
          <path d={outline} fill="none" stroke="var(--input)" strokeWidth={0.8} pointerEvents="none" />
        </svg>
        {zoom && (
          <div className="absolute right-2 top-2 flex flex-col gap-px max-md:static max-md:mt-2 max-md:flex-row max-md:justify-end">
            <button type="button" className={btn} aria-label={t("zoomIn")} title={t("zoomIn")} disabled={view.k >= MAX_ZOOM} onClick={() => setView((v) => clamp({ ...v, k: v.k * 1.6 }))}>
              <Plus aria-hidden="true" />
            </button>
            <button type="button" className={btn} aria-label={t("zoomOut")} title={t("zoomOut")} disabled={view.k <= 1} onClick={() => setView((v) => clamp({ ...v, k: v.k / 1.6 }))}>
              <Minus aria-hidden="true" />
            </button>
            <button type="button" className={btn} aria-label={t("zoomReset")} title={t("zoomReset")} disabled={view.k <= 1} onClick={() => setView({ k: 1, x: WW / 2, y: height / 2 })}>
              <RotateCcw aria-hidden="true" />
            </button>
          </div>
        )}
        {activeTip && shown(tipRow) && (
          <InkTip
            tipRef={tipRef}
            code={tipRow.iso3}
            name={tipRow.name}
            lines={[`${nf.format(tipRow.n)} ${labels.studies.toLowerCase()}`, tipRow.group === "africa" ? labels.africa : labels.outside]}
          />
        )}
      </div>
      {legend && (
        <MapLegend>
          {/* one legend per ramp; a group without any country (no data yet) is left out */}
          {minOf("africa") !== undefined && (
            <StepLegend
              title={labels.legendAfrica ?? labels.africa}
              colors={RAMPS.africa}
              labels={classLabels(breaks, { locale, metric: "authorship", min: minOf("africa") })}
              counts={countsA}
            />
          )}
          {minOf("outside") !== undefined && (
            <StepLegend
              title={labels.legendOutside ?? labels.outside}
              colors={RAMPS.outside}
              labels={classLabels(breaks, { locale, metric: "authorship", min: minOf("outside") })}
              counts={countsO}
            />
          )}
          <LegendKey kind="zero" label={labels.none ?? t("worldNone")} />
        </MapLegend>
      )}
      {(caption !== undefined || fig !== undefined) && <Caption fig={fig}>{caption}</Caption>}
    </Root>
  );
}
