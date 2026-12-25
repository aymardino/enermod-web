# EnerMod Africa design system

A data observatory in the manner of the World Bank, IEA and ESMAP data sites: a white page, one
green, large readable type, maps first, and charts with graduated axes. Sections are separated by
thin lines and 2px ink rules; there are no cards, no pills, no shadows and no rounded panels.
Orange, yellow and amber are not used anywhere.

Tokens live in `apps/web/src/app/globals.css`; components in `apps/web/src/components`.
The site has a light theme only. Every colour is a token, so a dark theme is one more block of
tokens.

## 1. Principles

1. **Maps first.** The home page and the observatory open on a map; every country has its own
   map. A page shows one main thing and is never crowded.
2. **Lines, not boxes.** A block is a title under a 2px ink rule (`Block`). Corners are 2px
   (`--radius`). Tags and filters are plain rectangles.
3. **One green.** Buttons, links, active navigation and focus use the brand green. Data keep
   their own colours (section 4), which never decorate the interface.
4. **Large type.** Libre Franklin throughout, self-hosted through
   `@fontsource-variable/libre-franklin`; body 18px. Tabular figures in tables and axes.
5. **Charts read like charts.** Both axes are drawn, graduated from zero and titled
   (`YearBars`, `RowBars`, `Columns` in `components/observatory/charts.tsx`).
6. **No figure in the texts.** Counts come from the API. A ranking is never cut through a tie:
   countries or tools level with the last place shown are shown too.
7. **English and French**, English first in the language switch, WCAG 2.1 AA contrast, no
   horizontal scroll at 390px.

## 2. Tokens

| Token | Value | Use |
|---|---|---|
| `--background`, `--card` | `#ffffff` | page |
| `--foreground` | `#14211b` | text, 2px rules, axis lines |
| `--ink-2` | `#33423a` | ledes, secondary paragraphs |
| `--muted-foreground` | `#586459` | notes, captions (6.2:1 on white) |
| `--muted` | `#f3f5f3` | hover tint, skeletons |
| `--border` / `--rule` | `#dde2de` / `#c5cdc7` | hairlines / table rules |
| `--input` | `#7c8881` | control borders (3.7:1) |
| `--primary`, `--ring` | `#1d7040` | buttons (white text 6.1:1), focus outline |
| `--link` | `#17603a` | links (7.4:1) |
| `--hero` | `#eef5f0` | home hero and its header bar, the four entries below it; `.on-hero` sets the map's ground |
| `--footer` | `#14512c` | site footer; `.on-dark` remaps the tokens on it (white 9.4:1) |
| `--land` / `--sea` / `--coast` | `#e4e7e4` / `#f1f4f5` / `#5e6e65` | map context land, map ground, country outline |
| `--nodata` | `#a4aea7` | hatch for "not ranked" and "not in the inventory" |
| `--brand-50 … 950` | `#eef5f0 … #0b2e1b` | green scale |
| `--radius` | 2px | every corner |

`--note-*` is the neutral grey-green of notes, `--alert-*` the wine red of errors.

## 3. Typography

One typeface, Libre Franklin, loaded from the site itself (`src/lib/fonts.ts`) and preloaded; the
fallback is set to the same widths, so lines do not break again when it arrives.

Ten sizes and no other: `text-xs` 14, `sm` 16, `md` 17, `base` 18 (body), `lg` 20, `xl` 24 (block
titles), `2xl` 28, `3xl` 36, `4xl` 48, `5xl` 60px. Labels are never set in capitals.
Buttons, fields and lists are 44px high (36px for small ones).

## 4. Data colours

| Meaning | Colour |
|---|---|
| Studies, readiness, electrification (maps) | green five-class ramp `--seq-count-1…5` (`#c2dfc8` → `#14512c`), on the home hero too |
| Whole energy-system / focused studies | deep green `--full` / light green `--light` |
| African-led, institutions in Africa | green `--africa`, ramp `--seq-africa-*` |
| Non-African, institutions outside Africa | blue `--outside`, ramp `--seq-outside-*` |
| Mixed teams | neutral grey `--mixed` |
| Gap score | plum ramp `--seq-gap-*` |
| Single series (bars, meters) | green `--mark-ink` |

Maps have five fixed classes with a stepped legend (`map-classes.ts`): the classes do not move
with the data, so a map can be compared over time. Ranks are competition ranks inside the
selection; ties share a rank.

## 5. Maps

- **Africa** (`africa-map.tsx`): Natural Earth 1:110m, Lambert azimuthal equal-area, built by
  `pnpm geo` into `src/data/geo-africa.json`. Island states are dots, missing data is hatched.
  Only the 54 countries are shown. The Tab key stops once on the map, then the arrows go from
  country to country and Enter opens one. On phones the map comes before its settings and ranking.
- **World, authors' countries** (`world-map.tsx`): Equal Earth, one ramp for institutions in
  Africa and one for the others, zoom buttons, small states as dots.
- **One country** (`country-map.tsx`): first-level administrative divisions in one flat green,
  neighbours in grey with their name and number of studies, lakes, a few cities. Built by
  `pnpm geo:countries` into `public/geo/countries/<ISO2>.json`. The divisions come from
  geoBoundaries (gbOpen, ADM1); each country has its own source and licence, shown under the map
  and listed in `public/geo/countries/SOURCES.md`. Neighbours, lakes and cities come from
  Natural Earth. No city is marked as the capital. Boundaries are indicative.

## 6. Pages

- **Header**: one white bar: logo, the observatory's sections (Map, Authors, Studies, Tools,
  Readiness, Gap analysis, Recommender), EN / FR, sign in. On the home page the bar takes the
  hero's pale green. Below 1280px the sections move into the Menu sheet.
- **Home**: pale green hero with the title, what the observatory is, three live figures
  (studies, countries, tools), one button to it and the map of Africa. No percentage and no analysis:
  they are in the observatory; then four entries (Map, Authors, Studies, Tools) on the same pale green under
  a hairline, and the partners on white.
- **Observatory** (`/observatory`): a side column (indicator, filters on model scope and scale that
  the map, ranking and charts follow, legend, power pool, search,
  ranking), the map, the figures of the picked country with a link to its page; below, studies
  per year and the most used tools.
- **Authors** (`/observatory/authors`): the world map of the authors' countries with the same
  side column, and who leads the studies.
- **Country** (`/observatory/countries/<ISO2>`): name, region and power pool, then five tabs:
  Overview (map, key figures, who leads, studies per year), Studies (table, scale filter),
  Tools, Who models (leadership, authors' countries, world map), Context (indicators with their
  sources, African specificities).
- **Studies, Tools, Readiness, Gap analysis, Recommender and reading pages**: a title, a lede,
  then ruled blocks with charts, maps and booktabs tables.
- **Account** (`/account`): the contributor's proposals with their state and the curator's answer,
  password, sign out. Errors of the sign-in forms are written beside the field.
- **Figures in the first HTML**: `<WithData>` renders the page on request with the API's answers,
  kept five minutes. Do not use `revalidate` on these pages: preloads could hang while a page was
  being rebuilt.
- **Footer**: deep green, white text: link columns, how to cite, licences, partner logos on a
  white plate.

## 7. Checks before release

- `cd apps/web && pnpm lint && pnpm build`, then look at the main pages in EN and FR at 1440
  and 390px (no console errors, no horizontal scroll).
- `cd apps/api && python -m pytest`.
- New colours: contrast ≥ 4.5:1 for text, ≥ 3:1 for controls and data marks.
