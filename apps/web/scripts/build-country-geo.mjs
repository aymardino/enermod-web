#!/usr/bin/env node
// EnerMod Africa: build-time geometry for the country pages (one small map per country).
//
//   pnpm geo:countries   → writes public/geo/countries/<ISO2>.json (committed), SOURCES.md and
//                          src/data/country-maps.json (number of divisions, source and licence)
//
// Each file holds, already projected to a 640 × 560 frame (Lambert azimuthal equal-area centred
// on the country): the first-level administrative divisions, the neighbouring countries with a
// place for their name, the larger lakes and up to four of the most populous cities.
//
// Sources, downloaded once into GEO_CACHE (default .cache/geo, not committed):
//   - administrative divisions: geoBoundaries gbOpen ADM1, simplified release. Every country has
//     its own source and licence; both are copied into the country's file, shown under the map
//     and listed in public/geo/countries/SOURCES.md. The generated files stay under the licence
//     of their source.
//   - neighbouring countries: Natural Earth 1:10m (world-atlas package), public domain.
//   - lakes and cities: Natural Earth 1:50m lakes and 1:10m populated places, public domain.
//
// Packages are resolved BY NAME from this app (d3-geo, topojson-client, world-atlas).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { geoAzimuthalEqualArea } from "d3-geo";

const require = createRequire(import.meta.url);
const topojson = require("topojson-client");
const world = require("world-atlas/countries-10m.json");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, "..");
const OUT = path.join(APP, "public/geo/countries");
const CACHE = path.resolve(process.env.GEO_CACHE || path.join(APP, ".cache/geo"));
const ISO = JSON.parse(fs.readFileSync(path.join(APP, "src/data/iso.json"), "utf8"));

const GB = "https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen";
const NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson";

/** ISO3 → ISO2 of the 54 countries of the inventory. */
const COUNTRIES = {
  DZA: "DZ", AGO: "AO", BEN: "BJ", BWA: "BW", BFA: "BF", BDI: "BI", CPV: "CV", CMR: "CM", CAF: "CF", TCD: "TD", COM: "KM", COD: "CD",
  COG: "CG", DJI: "DJ", EGY: "EG", GNQ: "GQ", ERI: "ER", SWZ: "SZ", ETH: "ET", GAB: "GA", GMB: "GM", GHA: "GH", GIN: "GN", GNB: "GW",
  CIV: "CI", KEN: "KE", LSO: "LS", LBR: "LR", LBY: "LY", MDG: "MG", MWI: "MW", MLI: "ML", MRT: "MR", MUS: "MU", MAR: "MA", MOZ: "MZ",
  NAM: "NA", NER: "NE", NGA: "NG", RWA: "RW", STP: "ST", SEN: "SN", SYC: "SC", SLE: "SL", SOM: "SO", ZAF: "ZA", SSD: "SS", SDN: "SD",
  TZA: "TZ", TGO: "TG", TUN: "TN", UGA: "UG", ZMB: "ZM", ZWE: "ZW",
};
/** Natural Earth features without an ISO numeric id, folded into their ISO3 (as in build-geo.mjs). */
const NAME_FIX = { Somaliland: "SOM", "N. Cyprus": "CYP", Kosovo: "XKX" };

/** Territory drawn over a country's divisions, where the source's divisions extend into it. */
const OVERLAY = { MAR: "ESH" };
/** Island states whose outer islands lie hundreds of kilometres away: the frame is fitted on the
 *  main island(s) [west, south, east, north]; the outer islands fall outside it. */
const FIT = { MUS: [57.25, -20.55, 57.85, -19.95], SYC: [55.15, -4.85, 55.95, -4.2] };
/** Places that the source attributes to the wrong country. Saint-Louis is a city of Senegal; the
 *  populated-places file codes it MRT. */
const NOT_IN = { MRT: ["Saint-Louis"] };
/** Seychelles: geoBoundaries' source field is garbled ("Digitizedhttps"); its source URL and
 *  licence note say the divisions were digitised from a Wikimedia Commons image. */
const SOURCE_FIX = { SYC: "Wikimedia Commons (digitised from a map image)" };

const W = 640, H = 560, PAD = 62;
const TOL = 0.45; // simplification tolerance of the divisions, in frame pixels
const TOL_CONTEXT = 0.7; // neighbours and lakes
const r1 = (v) => Math.round(v * 10) / 10;

async function cached(name, url) {
  const file = path.join(CACHE, name);
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(CACHE, { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/* ── planar helpers ─────────────────────────────────────────────────────────────────────────── */

/** Douglas–Peucker on a closed ring of [x, y] (first point = last point). The ring is first cut
 *  at the point farthest from its start, so each half has two distinct ends. */
function simplify(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  let mid = 0, span = -1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > span) { span = d; mid = i; }
  }
  keep[mid] = 1;
  const stack = [[0, mid], [mid, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    let far = -1, max = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len;
      if (d > max) { max = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const ringArea = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
const rings = (geometry) =>
  !geometry ? [] : geometry.type === "Polygon" ? geometry.coordinates : geometry.type === "MultiPolygon" ? geometry.coordinates.flat() : [];
const bboxOf = (pts) => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const inFrame = (b) => b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H;

/** Projected, simplified rings of a geometry that touch the frame. */
function project(geometry, proj, minArea = 1.2, tol = TOL) {
  const out = [];
  for (const ring of rings(geometry)) {
    const pts = ring.map((c) => proj(c)).filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (pts.length < 4 || !inFrame(bboxOf(pts))) continue;
    const s = simplify(pts, tol);
    if (s.length < 4 || ringArea(s) < minArea) continue;
    out.push(s);
  }
  return out;
}
const toPath = (rs) => rs.map((r) => "M" + r.slice(0, -1).map((p) => `${r1(p[0])},${r1(p[1])}`).join("L") + "Z").join("");

function inside(rs, x, y) {
  let c = false;
  for (const r of rs) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  }
  return c;
}

/** True when (x, y) lies within `d` pixels of a ring: ports sit on the simplified coastline. */
function near(rs, x, y, d) {
  for (const r of rs) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j], [bx, by] = r[i];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      if (Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= d) return true;
    }
  }
  return false;
}

/** Where to write a neighbour's name: the point of its visible part that is farthest from its
 *  border, from the frame and from the country in the middle (grid search). Null when the visible
 *  part is too small for a name. */
function labelPoint(rs, own) {
  const STEP = 8, cols = Math.floor(W / STEP), rows = Math.floor(H / STEP);
  const ok = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * STEP, y = (j + 0.5) * STEP;
      if (inside(rs, x, y) && !inside(own, x, y)) ok[j * cols + i] = 1;
    }
  }
  let best = null, bestD = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (!ok[j * cols + i]) continue;
      // clear room around the cell; names are wider than tall, so the horizontal room counts half
      let d = 1;
      for (; d < 12; d++) {
        let free = true;
        for (let dj = -d; dj <= d && free; dj++) {
          for (let di = -2 * d; di <= 2 * d && free; di++) {
            const ii = i + di, jj = j + dj;
            if (ii < 0 || jj < 0 || ii >= cols || jj >= rows || !ok[jj * cols + ii]) free = false;
          }
        }
        if (!free) break;
      }
      if (d > bestD) { bestD = d; best = [(i + 0.5) * STEP, (j + 0.5) * STEP]; }
    }
  }
  return bestD >= 3 ? [r1(best[0]), r1(best[1])] : null;
}

/* ── inputs ─────────────────────────────────────────────────────────────────────────────────── */

const worldGroups = (() => {
  const groups = new Map();
  for (const g of world.objects.countries.geometries) {
    const k = g.id !== undefined && g.id !== null ? ISO.numericToIso3[String(g.id).padStart(3, "0")] : NAME_FIX[g.properties?.name];
    if (!k || k === "ATA") continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(g);
  }
  return new Map([...groups].map(([k, gs]) => [k, topojson.merge(world, gs)]));
})();

const lakes = readJson(await cached("ne_50m_lakes.geojson", `${NE}/ne_50m_lakes.geojson`)).features;
const places = readJson(await cached("ne_10m_populated_places.geojson", `${NE}/ne_10m_populated_places.geojson`)).features;

/* ── one country ────────────────────────────────────────────────────────────────────────────── */

async function build(iso3) {
  const adm = readJson(await cached(`${iso3}.geojson`, `${GB}/${iso3}/ADM1/geoBoundaries-${iso3}-ADM1_simplified.geojson`));
  const meta = readJson(await cached(`${iso3}.meta.json`, `${GB}/${iso3}/ADM1/geoBoundaries-${iso3}-ADM1-metaData.json`));

  // projection centred on the country, fitted to the frame with room for the neighbours.
  // Morocco: the source's regions extend over Western Sahara, which the site draws apart (as on
  // the Africa map, from Natural Earth); the frame is fitted on Natural Earth's outline and
  // Western Sahara is drawn over the divisions.
  const fitOn = FIT[iso3] ? [[FIT[iso3][0], FIT[iso3][1]], [FIT[iso3][2], FIT[iso3][3]], [FIT[iso3][0], FIT[iso3][3]], [FIT[iso3][2], FIT[iso3][1]]]
    : OVERLAY[iso3] ? rings(worldGroups.get(iso3)).flat() : null;
  const all = fitOn ?? adm.features.flatMap((f) => rings(f.geometry)).flat();
  const ll = bboxOf(all);
  const base = geoAzimuthalEqualArea().rotate([-(ll[0] + ll[2]) / 2, -(ll[1] + ll[3]) / 2]).scale(1).translate([0, 0]);
  const pb = bboxOf(all.map((c) => base(c)));
  const k = Math.min((W - 2 * PAD) / (pb[2] - pb[0]), (H - 2 * PAD) / (pb[3] - pb[1]));
  const proj = base.scale(k).translate([W / 2 - (k * (pb[0] + pb[2])) / 2, H / 2 - (k * (pb[1] + pb[3])) / 2]);

  const regions = adm.features
    .map((f) => ({ n: String(f.properties.shapeName ?? "").trim(), rs: project(f.geometry, proj, 0.6) }))
    .filter((r) => r.rs.length)
    .sort((a, b) => a.n.localeCompare(b.n));
  const own = regions.flatMap((r) => r.rs);
  // the country as Natural Earth draws it: decides which cities are its own
  const ownShape = worldGroups.has(iso3) ? project(worldGroups.get(iso3), proj, 0) : own;

  const neighbours = [];
  for (const [code, geometry] of worldGroups) {
    if (code === iso3) continue;
    const rs = project(geometry, proj, 4, TOL_CONTEXT);
    if (!rs.length) continue;
    const over = OVERLAY[iso3] === code;
    // a territory drawn over the divisions is named in the caption: what shows of it is too narrow for a name
    neighbours.push({ iso3: code, d: toPath(rs), at: over ? null : labelPoint(rs, ownShape), ...(over ? { over: true } : {}) });
  }
  neighbours.sort((a, b) => a.iso3.localeCompare(b.iso3));

  const lakePaths = lakes.map((f) => toPath(project(f.geometry, proj, 12, TOL_CONTEXT))).filter(Boolean);

  // main cities: among the six most populous places that Natural Earth locates inside the
  // country, up to four whose names do not sit on one another. No city is marked as the capital:
  // the source's capital flags mix official, administrative and former capitals.
  const mine = places
    .filter((f) => f.properties.ADM0_A3 === iso3 || (iso3 === "SSD" && f.properties.ADM0_A3 === "SDS"))
    .filter((f) => !(NOT_IN[iso3] ?? []).includes(f.properties.NAME))
    .map((f) => {
      const q = f.properties, at = proj(f.geometry.coordinates);
      return { en: q.NAME_EN || q.NAME, fr: q.NAME_FR || q.NAME_EN || q.NAME, pop: q.POP_MAX || 0, x: at ? r1(at[0]) : -1, y: at ? r1(at[1]) : -1 };
    })
    .filter((c) => c.x > 8 && c.x < W - 8 && c.y > 12 && c.y < H - 8 && (inside(ownShape, c.x, c.y) || near(ownShape, c.x, c.y, 6)))
    .sort((a, b) => b.pop - a.pop)
    .filter((c, i, list) => list.findIndex((o) => o.en === c.en) === i)
    .slice(0, 6);
  const cities = [];
  for (const c of mine) {
    if (cities.length >= 4) break;
    if (cities.some((o) => Math.abs(o.y - c.y) < 15 && Math.abs(o.x - c.x) < 90)) continue;
    cities.push({ en: c.en, fr: c.fr, x: c.x, y: c.y });
  }

  const data = {
    iso3,
    w: W,
    h: H,
    source: SOURCE_FIX[iso3] ?? String(meta.boundarySource ?? "").replace(/\s+/g, " ").trim(),
    license: String(meta.boundaryLicense ?? "").trim(),
    regions: regions.map((r) => ({ n: r.n, d: toPath(r.rs) })),
    neighbours,
    lakes: lakePaths,
    cities,
  };
  fs.writeFileSync(path.join(OUT, `${COUNTRIES[iso3]}.json`), JSON.stringify(data));
  return data;
}

fs.mkdirSync(OUT, { recursive: true });
const rows = [];
for (const iso3 of Object.keys(COUNTRIES).sort()) {
  const d = await build(iso3);
  const size = fs.statSync(path.join(OUT, `${COUNTRIES[iso3]}.json`)).size;
  const over = d.neighbours.filter((n) => n.over).map((n) => n.iso3);
  rows.push({ iso3, iso2: COUNTRIES[iso3], source: d.source, license: d.license, n: d.regions.length, ...(over.length ? { over } : {}) });
  console.log(
    `${iso3} ${String(d.regions.length).padStart(3)} divisions · ${String(d.neighbours.length).padStart(2)} neighbours (${d.neighbours.filter((n) => n.at).length} named) · ` +
      `${d.lakes.length} lakes · ${d.cities.map((c) => c.en).join(", ")} · ${(size / 1024).toFixed(0)} KB`,
  );
}
fs.writeFileSync(
  path.join(OUT, "SOURCES.md"),
  [
    "# Country maps: sources and licences",
    "",
    "The files of this folder are generated by `scripts/build-country-geo.mjs`.",
    "",
    "- First-level administrative divisions: geoBoundaries (gbOpen, ADM1, simplified release),",
    "  https://www.geoboundaries.org. The table gives the source and the licence that geoBoundaries",
    "  records for each country. Each generated file stays under the licence of its source.",
    "- Neighbouring countries, lakes and cities: Natural Earth (public domain), https://www.naturalearthdata.com.",
    "",
    "Boundaries are indicative and imply no position on the status of any territory.",
    "",
    "| Country | File | Source of the divisions | Licence |",
    "| --- | --- | --- | --- |",
    ...rows.map((r) => `| ${r.iso3} | ${r.iso2}.json | ${r.source.replace(/\|/g, "/")} | ${r.license.replace(/\|/g, "/")} |`),
    "",
  ].join("\n"),
);
// what the page writes under a map before the map itself has arrived
fs.writeFileSync(
  path.join(APP, "src/data/country-maps.json"),
  `{\n${rows.map(({ iso2, n, source, license, over }) => `  "${iso2}": ${JSON.stringify({ n, source, license, over })}`).join(",\n")}\n}\n`,
);
console.log(`wrote ${rows.length} files to ${path.relative(APP, OUT)}`);
