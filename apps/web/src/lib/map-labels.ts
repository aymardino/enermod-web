/* Names on a country map (public/geo/countries). The paths are read once into a coarse grid that says
   whose land each cell is. Every name is then set at the size it will be read at, inside its own
   territory, inside the frame and clear of the others; a name that has no room is left out. */

export type LabelGeo = {
  w: number;
  h: number;
  regions: { d: string }[];
  /** `at`: where the build script would write the name; `over`: drawn above the country */
  neighbours: { d: string; at: [number, number] | null; over?: boolean }[];
  cities: { x: number; y: number }[];
};
/** A text to write: `index` points at the neighbour or the city, `x`/`y` at its (first) baseline. */
export type MapLabel = { index: number; x: number; y: number; anchor: "start" | "middle" | "end" };

type Box = { x0: number; y0: number; x1: number; y1: number };

const CELL = 4;
/** Share of a neighbour's name that must stand on its own land. */
const ON_LAND = 0.66;
/** Vertical extent of a line of text around its baseline, in em. */
const ASCENT = 0.76, DESCENT = 0.24;
export const LINE = 1.25;

/** Width of a text in em, from the letter widths of the site's font (semi-bold). */
export function textWidth(text: string): number {
  let w = 0;
  for (const c of text) w += /[ .,'’]/.test(c) ? 0.24 : /[ijlîïIÎ]/.test(c) ? 0.3 : /[-frtJ]/.test(c) ? 0.42 : /[mMW]/.test(c) ? 0.95 : /[w]/.test(c) ? 0.82 : /[A-ZÀ-Ý]/.test(c) ? 0.73 : /\d/.test(c) ? 0.67 : 0.6;
  return w;
}

/** Whose land each cell is: 0 nobody's, 1 the country, 2 + i its neighbour i. */
function readGrid(geo: LabelGeo) {
  const cols = Math.ceil(geo.w / CELL), rows = Math.ceil(geo.h / CELL);
  const owner = new Uint8Array(cols * rows);
  const paint = (d: string, id: number) => {
    const cuts: number[][] = Array.from({ length: rows }, () => []);
    for (const ring of d.split("M").slice(1)) {
      const points = ring.replace("Z", "").split("L").map((p) => p.split(",").map(Number));
      points.forEach(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length];
        const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
        for (let r = Math.max(0, Math.ceil(lo / CELL - 0.5)); r < rows && (r + 0.5) * CELL < hi; r++) {
          cuts[r].push(x0 + (((r + 0.5) * CELL - y0) / (y1 - y0)) * (x1 - x0));
        }
      });
    }
    cuts.forEach((xs, r) => {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let c = Math.max(0, Math.ceil(xs[i] / CELL - 0.5)); c < cols && (c + 0.5) * CELL < xs[i + 1]; c++) owner[r * cols + c] = id;
      }
    });
  };
  geo.neighbours.forEach((n, i) => { if (!n.over) paint(n.d, i + 2); });
  geo.regions.forEach((r) => paint(r.d, 1));
  geo.neighbours.forEach((n, i) => { if (n.over) paint(n.d, i + 2); });
  return { cols, rows, owner };
}

/** Sums over any rectangle of the grid in four reads. */
function counter(grid: ReturnType<typeof readGrid>, is: (id: number) => boolean) {
  const { cols, rows, owner } = grid;
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      sum[(r + 1) * (cols + 1) + c + 1] = (is(owner[r * cols + c]) ? 1 : 0) + sum[r * (cols + 1) + c + 1] + sum[(r + 1) * (cols + 1) + c] - sum[r * (cols + 1) + c];
    }
  }
  return (b: Box) => {
    const c0 = Math.max(0, Math.round(b.x0 / CELL)), c1 = Math.min(cols, Math.round(b.x1 / CELL));
    const r0 = Math.max(0, Math.round(b.y0 / CELL)), r1 = Math.min(rows, Math.round(b.y1 / CELL));
    const n = Math.max(1, (c1 - c0) * (r1 - r0));
    return (sum[r1 * (cols + 1) + c1] - sum[r0 * (cols + 1) + c1] - sum[r1 * (cols + 1) + c0] + sum[r0 * (cols + 1) + c0]) / n;
  };
}

const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** `em`: size of the text in the units of the frame. `cities` and `neighbours`: the texts to write
 *  (several lines as an array), in the order of `geo`; the first `maxCities` that have room are kept. */
export function placeLabels(geo: LabelGeo, { em, cities, neighbours, maxCities }: { em: number; cities: string[]; neighbours: string[][]; maxCities: number }): { cities: MapLabel[]; neighbours: MapLabel[] } {
  const grid = readGrid(geo);
  const margin = 0.45 * em;
  const inFrame = (b: Box) => b.x0 >= margin && b.y0 >= margin && b.x1 <= geo.w - margin && b.y1 <= geo.h - margin;
  const taken: Box[] = [];
  const free = (b: Box) => inFrame(b) && !taken.some((t) => meet(t, b));

  // cities, largest first: beside the dot, else above or under it
  const placedCities: MapLabel[] = [];
  geo.cities.forEach(({ x, y }, index) => {
    if (placedCities.length >= maxCities) return;
    const w = textWidth(cities[index]) * em, gap = 0.5 * em, up = ASCENT * em, down = DESCENT * em;
    const dot: Box = { x0: x - 0.3 * em, y0: y - 0.3 * em, x1: x + 0.3 * em, y1: y + 0.3 * em };
    if (!free(dot)) return;
    for (const [tx, ty, anchor] of [[x + gap, y + 0.34 * em, "start"], [x - gap, y + 0.34 * em, "end"], [x, y - 0.55 * em, "middle"], [x, y + 1.15 * em, "middle"]] as const) {
      const x0 = anchor === "start" ? tx : anchor === "end" ? tx - w : tx - w / 2;
      const box = { x0, y0: ty - up, x1: x0 + w, y1: ty + down };
      if (!free(box)) continue;
      taken.push(dot, box);
      placedCities.push({ index, x: tx, y: ty, anchor });
      return;
    }
  });

  // neighbours, the most visible first: the place nearest to the one the build script chose
  const land = counter(grid, (id) => id > 1), country = counter(grid, (id) => id === 1);
  const size = geo.neighbours.map(() => ({ n: 0, x: 0, y: 0 }));
  grid.owner.forEach((id, i) => {
    if (id < 2) return;
    const s = size[id - 2];
    s.n += 1;
    s.x += (i % grid.cols) * CELL;
    s.y += Math.floor(i / grid.cols) * CELL;
  });
  const placedNeighbours: MapLabel[] = [];
  geo.neighbours.map((_, i) => i).sort((a, b) => size[b].n - size[a].n).forEach((index) => {
    const lines = neighbours[index], s = size[index];
    if (!lines?.length || !s.n) return;
    const w = Math.max(...lines.map(textWidth)) * em, h = (ASCENT + DESCENT + (lines.length - 1) * LINE) * em, pad = 0.3 * em;
    const at = geo.neighbours[index].at;
    const cx = at ? at[0] : s.x / s.n, cy = at ? at[1] - ASCENT * em + h / 2 : s.y / s.n;
    const own = counter(grid, (id) => id === index + 2);
    let best: { x: number; y: number; score: number } | null = null;
    for (let y = h / 2 + margin; y <= geo.h - h / 2 - margin; y += CELL) {
      for (let x = w / 2 + margin; x <= geo.w - w / 2 - margin; x += CELL) {
        const box = { x0: x - w / 2 - pad, y0: y - h / 2 - pad, x1: x + w / 2 + pad, y1: y + h / 2 + pad };
        if (country(box) > 0) continue;
        const share = own(box);
        if (share < ON_LAND) continue;
        const score = share - 0.8 * (land(box) - share) - Math.hypot(x - cx, y - cy) / 1200;
        if ((best && score <= best.score) || taken.some((t) => meet(t, box))) continue;
        best = { x, y, score };
      }
    }
    if (!best) return;
    taken.push({ x0: best.x - w / 2, y0: best.y - h / 2, x1: best.x + w / 2, y1: best.y + h / 2 });
    placedNeighbours.push({ index, x: best.x, y: best.y - h / 2 + ASCENT * em, anchor: "middle" });
  });
  return { cities: placedCities, neighbours: placedNeighbours };
}
