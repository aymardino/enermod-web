# Decision log

Every product or technical decision taken on this project, in order, with the reason and what
it would cost to reverse. Same format as the Krinea log: number · date · status · decision ·
why · consequences / how to undo.

---

## D-01 · 2026-10-12 · decided · A new repository, the Streamlit app kept as `legacy/`

**Decision.** The hub lives in `aymardino/enermod-web`, created by the owner. The original
Streamlit observatory (`aymardino/Enermod_Africa`) is not modified; a copy of it lives under
`legacy/streamlit/` in the new repository, unchanged except for the path of the seed database,
which moved to `data/` at the repository root.

**Why.** Owner's instruction ("duplicate or create a new repository before starting"). The
Streamlit edition is cited in the thesis (Appendix F) and in daily use; it must keep working.
The session's GitHub integration cannot create repositories (403), so the owner created it.

**Consequences.** Two front ends share one seed database (`data/enermod.db`) and one workbook
(`data/Models_Africa_v2.xlsm`). Fixes are not back-ported to `Enermod_Africa` automatically.

## D-02 · 2026-10-12 · decided · Same stack as Krinea

**Decision.** Monorepo: `apps/api` (Python 3.11+, FastAPI, SQLAlchemy 2, PostgreSQL or SQLite),
`apps/web` (Next.js 16 App Router, TypeScript, Tailwind 4, next-intl, TanStack Query), one
public origin with the web app proxying `/api/*` to the API, a database-backed job queue and a
worker process, Docker images for each service.

**Why.** Owner's instruction to build on the Krinea web app; the stack is proven there
(deployed on Render), the owner already knows it, and the two products will exchange data.

**Consequences.** Two languages in the repository; the UI primitives, the proxy route and the
i18n set-up are copied from Krinea (AGPL application code reused by the same author).

## D-03 · 2026-10-12 · decided · The data layer of the thesis carries over unchanged

**Decision.** The seven observatory tables (studies, tools, countries, power pools and the three
link tables) keep the columns of the master workbook. `seed.py` loads them from the SQLite
build or from the workbook itself (a port of `build_database.py`). The hub adds columns rather
than renaming: `doi` (normalised, for matching), `source`, `status` on studies; `repo_url`,
`website_url`, `tracker_url` on tools.

**Why.** The workbook remains the curators' editing environment ("one edit and one command",
thesis 5.5); Krinea's 51-field energy template uses the same field names, so exports map one to
one.

**Consequences.** Statistics are computed in Python over an in-memory snapshot of the corpus
(1,053 studies), exactly as the Streamlit edition did over pandas frames; the tests check the
port against the thesis figures (39 ranked countries, average readiness 5.4, South Africa 9.8,
Ghana 8.8, 35 % African-led whole energy-system studies, HOMER 512 studies).

## D-04 · 2026-10-12 · decided · Supabase as the managed PostgreSQL, not as the auth provider

**Decision.** `DATABASE_URL` points at Supabase (or any PostgreSQL); the API creates the schema
and seeds it. Accounts, sessions and roles stay in the API (argon2 passwords, magic links, roles
contributor / curator / admin; `ADMIN_EMAILS` bootstraps the first administrators).

**Why.** "Passer à Supabase" in the owner's notes meant the hosted database (the comment in
`build_database.py` says so). Keeping authentication in the API lets the whole stack run with
SQLite on a laptop, in docker compose, or on Supabase without a code change.

**Consequences.** Supabase Auth can be added later by verifying its JWTs in `deps.py`
(`docs/supabase.md`). `supabase/schema.sql` is generated from the models for people who prefer
creating tables in the SQL editor.

## D-05 · 2026-10-12 · decided · Nothing enters the inventory without a curator

**Decision.** Visitors, Krinea exports, survey responses and the discovery pipeline all produce
*contributions* (pending proposals). Approval by a curator creates the record, its links, its
power pools and recomputes counters; rejection keeps a note. Proposals are validated
(enumerations, countries resolved from names or codes, DOI normalised) and checked for
duplicates (DOI, exact or near-identical title) at submission.

**Why.** The thesis's guarantee is that every record was verified by a person; the hub must not
weaken it while opening the inventory to the community.

**Consequences.** Studies carry a `source` (review, contribution, krinea, survey, discovery)
shown on every card. Corrections are recorded and applied by curators through the edit
endpoints (`PATCH /admin/studies/{id}`, `PATCH /admin/tools/{name}`).

## D-06 · 2026-10-12 · decided · Discovery re-runs the review's own search on OpenAlex

**Decision.** `services/openalex.py` rebuilds the four Boolean blocks of Appendix C (energy
vocabulary, geography, methods, named instruments) as `title_and_abstract.search` filters, the
geography block in chunks of twelve terms, with publication-date bounds; `since` mode continues
from the last run, `full` mode sweeps from 2000 to find forgotten studies. Matches against the
corpus use DOI, normalised title and a fuzzy title (rapidfuzz ≥ 92, same year ± 1). Candidates
are screened in the hub, exported as RIS to Krinea, or turned into pending contributions.

**Why.** The thesis asks for a periodic re-run of the protocol; OpenAlex is the open arm of the
original search (Scopus requires an institutional licence). Delegating full-text screening and
extraction to Krinea avoids rebuilding what it already does.

**Consequences.** Scopus is not re-queried. OpenAlex applies stemming, so the truncated Scopus
terms are written out. Tests use a mocked OpenAlex transport; the sandbox used to build this
could not reach api.openalex.org, so the live query shapes should be checked on first run
(`Curation → Discovery → Run`, or `python -m enermod_api.manage discover --since 2026-05-05`).

## D-07 · 2026-10-12 · decided · Tool tracker: literature use plus repository activity

**Decision.** For every tool the hub shows studies per year (sparkline), countries, co-used
tools and leadership; for open tools with a `repo_url` it stores a snapshot of GitHub stars,
forks, open issues, contributors and last commit (`tool_metrics`), refreshed monthly by the
worker when `METRICS_AUTO` is on. Twenty-seven repositories are pre-filled in
`enermod_api/data/tool_repos.json`; curators edit the rest. The `tracker_url` column is kept
but is not shown on the site.

**Why.** The owner asked to follow how each tool is used in the literature and how actively its
code is maintained. The hub's distinctive contribution is the applied record in Africa;
repository metrics complete it. The site does not cite other trackers (2026-10-13).

**Consequences.** GitHub only (GitLab repositories return an error and no snapshot). Site usage
(tool views, recommender runs, assistant questions) is recorded separately as events.

## D-08 · 2026-10-12 · decided · Assistant: retrieval-grounded, provider-agnostic, cited

**Decision.** The assistant builds its context from the inventory (headline statistics, matching
tool profiles, country records, studies by keyword, tool or country), instructs the model to
answer only from it and to cite `[study 123]`, `[tool HOMER]`, `[country KE]`; the API turns
citations into links. Providers: Anthropic (default `claude-opus-5-5`, effort `low`, server-side
refusal fallback enabled), Google Gemini (`gemini-2.5-flash`, the model of the Streamlit
edition), DeepSeek. `AI_PROVIDER=auto` picks the first configured key. Questions and answers are
logged for curators; a per-visitor rate limit applies.

**Why.** The Streamlit assistant only saw the tools sheet; curators asked for country and study
questions. Citations make the answers checkable, which matters more than fluency here.

**Consequences.** Model identifiers are configurable (`AI_MODEL`); the Anthropic call uses the
beta `fallbacks="default"` parameter and falls back to the plain call on older SDKs. The chat
is not streamed (answers are short by instruction).

## D-09 · 2026-10-12 · decided · Privacy-friendly usage analytics

**Decision.** The web app posts events (`page_view`, `tool_view`, `study_view`, `country_view`,
`recommend`, `chat`, `download`, `contribute`, `search`) with a daily rotating hash of network
address and user agent, no cookie, no IP stored; Do Not Track and Global Privacy Control are
honoured. Curators see aggregates; the Tools page shows the most consulted tools (30 days).

**Why.** Knowing which tools and countries people look up is part of the observatory's own
evidence (the owner asked to follow usage); third-party analytics would contradict the privacy
page.

## D-10 · 2026-10-12 · decided · English code and documentation, bilingual site

**Decision.** Code, comments, commits and docs in English. Every interface string lives in
`messages/en.json` and `messages/fr.json` (908 keys each, compared by a script); reading pages
in `content/<locale>/*.md`; enumerated codes of the inventory are translated through a `labels`
namespace; the assistant answers in the user's language.

**Why.** Owner's instruction ("faire une version française du site aussi"); AISESA works in both
languages.

**Consequences.** Adding a language = one JSON file, five Markdown files and an entry in
`src/i18n/routing.ts`. A missing key throws in development, so both files must stay in sync.

## D-11 · 2026-10-12 · decided · Licences

**Decision.** Code GPL-3.0 (the licence of `Enermod_Africa`, kept); inventory data CC BY 4.0;
PRISMA diagram CC BY 4.0.

**Why.** Continuity with the original repository; CC BY for data is what the thesis implies for
a public observatory.

## D-12 · 2026-10-12 · decided · One code path for SQLite and PostgreSQL

**Decision.** The API must behave identically on SQLite (development, tests) and PostgreSQL
(Supabase, Render, docker compose). Portable SQL only (`func.date` rather than `substr` on a
timestamp), explicit tie-breakers in every ranking, and after a seed on PostgreSQL the id
sequences are aligned with the seeded ids (`seed.sync_sequences`). The test suite runs on
PostgreSQL when `TEST_DATABASE_URL` is set.

**Why.** The first run of the suite on PostgreSQL 16 failed on the analytics query and showed
that seeded ids left the `studies` sequence at 1. Checked afterwards: 33 tests pass on both
engines and the public endpoints return the same figures (`docs/supabase.md`, section 6).

**Consequences.** Any new query must be written with both engines in mind; running the suite
once against PostgreSQL before a release is part of the checks in `docs/deploy.md`.

## D-13 · 2026-10-13 · decided · AISESA runs the observatory

**Decision.** The site presents EnerMod Africa as an AISESA Cluster 1 activity, in the present
tense (header, footer, About, legal notice, structured data, assistant). MINES Paris-PSL (CMA,
The Transition Institute 1.5) is credited, in the past tense, for the initial review and the
first version of the platform; its logo stays next to AISESA's.

**Why.** The owner hands the observatory over to AISESA; "hosted at MINES Paris-PSL" described
the mission, not who runs the site.

## D-14 · 2026-10-20 · decided · Password recovery through the one-time link; Google sign-in

**Decision.** "Forgot your password?" mails the same one-time link as the e-mail sign-in,
with a reset wording and a `next` that lands on `/account/password`, where the signed-in
person chooses a new password (the other sessions are closed). The answer is identical
whether or not the address has an account. "Continue with Google" is a server-side OpenID
Connect flow in the API (`/auth/google/start`, `/auth/google/callback` behind the web proxy):
a signed, time-limited `state` plus a nonce cookie, only verified Google e-mails, the same
`users` row as the password account with that e-mail. A `manage.py set-password` command
covers the owner without an e-mail provider. Two rules protect the accounts: the admin role
from `ADMIN_EMAILS` is granted only at a verified sign-in (link, Google, set-password), and
the first verified sign-in drops a password and sessions set before it, so an address
registered by someone else cannot keep a way in. Changing an existing password needs the
current one unless the session is a few minutes old (the recovery link opens a fresh one).
The web proxy derives the public address from `Host` only, so a forged `X-Forwarded-Host`
cannot steer the mailed links elsewhere; rate limits key on the edge's client IP and on the
address.

**Why.** The lost-password case came up before any e-mail provider was configured. Reusing
`login_tokens` avoids a schema change on the live Supabase database; Google covers people who
never set a password and is the sign-in most AISESA members already have. Supabase Auth and
ORCID (P-02) stay proposed: they would move sessions out of the API for little gain today.

## D-15 · 2026-10-26 · decided · OpenAlex through a free API key

**Decision.** The discovery client sends `OPENALEX_API_KEY` as a bearer header on every
request (the key never appears in a URL or a log line), waits out short per-second limits,
and turns OpenAlex's refusals into one-sentence errors on the curation page. `mailto` is kept
as a courtesy.

**Why.** OpenAlex now meters its API: without a key, cursor paging is refused (401) and the
free budget is shared by every site behind the same address, which on Render is used up
before the first page (429). Every discovery run since launch failed for one of those two
reasons, with the whole query URL as the error message.

## D-16 · 2026-10-26 · decided · Screening score on discovery candidates; additive migrations

**Decision.** The discovery query stays the review's protocol (Appendix C, recall first). Each
candidate gets a screening score computed from the review's own Rayyan word lists (Appendix
C.4): a named instrument counts 4, modelling vocabulary 2, weak words 1 (capped), off-topic
vocabulary and non-African geography count against; acronyms that are plain words (TIMES,
MESSAGE, LEAP…) match in capitals only. The curation page ranks by score, hides the weak
candidates by default, shows the words behind each score, and sets the weak ones aside in one
click (reversible). On the corpus itself, 98 % of the 1,053 studies score "possible" or above
from title, objective and result alone. `create_all` now also adds columns the models declare
and the database lacks (`ensure_columns`), which is how `candidates.relevance` and `signals`
reached the live database.

**Why.** The first sweep stored 5,863 candidates, most of them off topic: the search is built
for recall and OpenAlex matches acronyms case-insensitively ("times", "message", "leap"), so
the review's manual screening step has to be reproduced somewhere. The lists are the review's,
so the aid stays within the documented protocol; it assists, it never decides.

## D-17 · 2026-10-26 · decided · A study is published only with its essentials

**Decision.** Approving a study contribution requires at least one tool, at least one
country and a scope (`full` or `light`); the review page lists what is missing, offers a
four-field form for them (tools, countries, scope, scale) next to the JSON editor, and shows
how many of the 55 fields are filled. The other fields are published empty, as "not
assessed", until an extraction (Krinea) fills them. A record sent from discovery carries that
reminder.

**Why.** A discovery candidate reaches the queue with a title, authors, a DOI and an abstract.
Approved as it was, it became an inventory record invisible on the map, the tool pages and
the scope filters, and counted in the headline figures the thesis validated.

## D-18 · 2026-12-16 · decided · The database is the reference; the workbook is frozen at v1.0.0

**Decision.** The hosted database is the reference copy of the inventory. `data/Models_Africa_v2.xlsm`
stays as it was in release 1.0.0 (Zenodo 10.5281/zenodo.23749376) and is no longer edited; each
data release carries an Excel export produced from the database instead (`/export/all.zip`).
`data/enermod.db` remains the seed file and receives the same corrections as the database.

**Why.** Studies approved on the site exist only in the database, and the workbook's formulas and
charts do not survive row deletions made by a script. Owner's choice, 16 December 2026.

**Consequences.** Do not reseed from the workbook (`--workbook`, `--reset`): it would bring back the
withdrawn studies and erase the studies born on the site. To undo, apply the December corrections
to the workbook by hand and resume editing it.

## D-19 · 2026-12-16 · decided · Content corrections, three studies withdrawn, inventory renumbered

**Decision.** 36 content corrections validated row by row by the owner (34 study fields, the 46
countries of study 620, the year of the Namibian electrification rate; plus the power_pool text
of study 11 in the seed file, the only place that column exists), three studies withdrawn
(72, a conference abstract; 235 and 558, which also cover countries outside Africa) and the
inventory renumbered without gaps, 1,053 → 1,050 studies. Correspondence old → new number:
`data/renumbering_2026-12.csv`, also stored in `settings` (`corrections_2026_12`). The hosted
database is corrected once at start-up by `services/corrections.py`, which writes nothing if any
record differs from what the audit saw.

Coding rules fixed on that occasion:
- `local_ownership` is coded from affiliations only: an African author at a non-African
  institution does not make a study African-led or mixed (diaspora researchers are therefore
  under-counted; say so in the limitations);
- an author with an African and a non-African affiliation counts on both sides: `partial` when
  that is the study's only African link, `author_origin` lists both countries;
- `scale` describes the level of each case: site studies in two countries stay `subnational`;
- only studies of African countries are in scope; a study that also covers other countries is
  withdrawn;
- a study of Sub-Saharan Africa that includes Mauritania counts it in the WAPP, not COMELEC.

**Why.** Owner's decisions on the audit table (`corrections_a_valider_2026-12-16.xlsx`, project
files). Renumbering chosen over gaps by the owner.

**Consequences.** Links to `/observatory/studies/{id}` and citations of study numbers made before
December 2026 point to other records; the correspondence table resolves them. Usage events keep
the old numbers. Counts in the tests moved (1,050 studies, 273 full / 777 light, 618 African-led,
HOMER 511); readiness scores and the African-led share of full studies did not.

## D-20 · 2026-12-17 · decided · The EAPP is named Eastern Africa Power Pool

**Decision.** In the `power_pools` reference table the EAPP is named "Eastern Africa Power Pool",
no longer "East African Power Pool". Validated by the owner on 17 December 2026.

**Why.** It is the name the pool gives itself (https://eappool.org).

**Consequences.** The name shown on the pages of the pool's countries and in the pool filter
changes. The hosted database is corrected at start-up by `apply_pool_fixes`
(`services/corrections.py`), only where the old name is still stored; `data/enermod.db` carries
the new name. The label is not part of the export files.

## D-21 · 2026-12-25 · decided · Design review applied to every page

**Decision.** Ten text sizes instead of thirty-five, maps first on phones, study search on the
server, an account page for contributors, one page per tool and per study without repeated totals,
and pages that hold their figures in the first HTML. Details in `docs/design-system.md`.

**Why.** A full review of the live site found pages too long on phones, figures arriving late and
moving the page, and promises (follow a contribution, contact) that no page kept.

**Consequences.** After signing in, contributors land on `/account`. Undo by reverting the pull
request; the database is not changed.

## D-22 · 2026-12-30 · decided · A curation assistant reads articles with Krinea's engine

**Decision.** An assistant inside the curation space fills in a study's record from its PDF. It uses
Krinea's extraction code as a library and calls the Claude API directly from the hub's own API; the
steps are fixed by the program, not chosen by the model. It cannot publish: a curator settles each
doubt and approves. First step only: reading and checking a PDF that a curator provides, compared
with the inventory when the study is already in it. Screening the discovery candidates comes next,
once this step has been tested on known studies.

**Why.** Extraction is the longest part of adding a study, and an extraction nobody can check is worth
nothing. Hence a sentence and a page behind each value, found by the program rather than vouched for
by the model, and two readings that must agree. Calling krinea.org was set aside: it offers no
permanent key for programs.

**Consequences.**
- New table `readings` (created at start-up; nothing else changes in the database) and new study
  source `assistant`, shown on the study's page.
- PDFs are kept in the database until the decision, 30 days at most, and are sent to Anthropic for
  the reading. They are never public. Whoever drops a PDF must have the right to use it this way.
- Spending is capped before each call: 3 dollars per article, 20 per month (`READER_*`).
- `krinea-core` brings PyMuPDF (AGPL-3.0, compatible with this repository's GPL-3.0) but the hub
  reads PDFs with pypdfium2 and never imports PyMuPDF outside its tests.
- An empty *grey literature* blocks the publication: the study's page would read "peer-reviewed".
- Undo by reverting the pull request; the table can then be dropped.

## D-23 · 2026-12-30 · decided · The assistant runs the whole update, every week

**Decision.** The curation assistant of D-22 now does a full round: it searches OpenAlex with the
review's query, screens titles and abstracts, downloads the open-access PDFs, reads them, and draws
the PRISMA 2020 diagram of the round. A curator launches a round, or turns on the weekly one
(off by default). It still publishes nothing.

**Why.** The owner asked for the update of the inventory to be done as a systematic review, every
week, with their agreement at the end. One program with fixed steps was preferred to several
autonomous agents: each step can be checked, stopped, resumed and paid for separately, and the
independent look that several agents would bring is obtained where it matters, by asking twice.

**How.**
- *Search.* Publication dates from two months before the last search, because OpenAlex indexes many
  articles late. Studies of the inventory and records already screened are recognised; a record that
  Discovery held without anyone looking at it is screened (corrected the same evening: the first
  round had skipped 267 of them). Datasets, software and
  other records that are not publications are set aside by their OpenAlex type. Checked on the
  inventory: of its 958 DOIs, OpenAlex holds 941, and none of them has such a type.
- *Screening.* Two opinions that do not see each other, on the inclusion and exclusion criteria of
  the methodology page. Both include: the article goes on. Both exclude: it is proposed for
  exclusion, with a reason, and a curator confirms. Anything else: the curator settles it.
- *PDFs.* Only the copies OpenAlex marks as open, on the public web, and only if the title or the
  DOI stands in the first pages. No login, no institutional access, no robot on a publisher's
  subscription pages: the articles without an open copy are listed, the curator downloads them and
  drops them together, and each is recognised. When the publisher of an open article refuses the
  download, the copy OpenAlex keeps of it is taken (`content.openalex.org`, $0.01 of the key's free
  daily dollar). The key goes in that address, as OpenAlex asks, and nowhere else: httpx no longer
  logs its requests.
- *Reading.* As in D-22, preceded by the eligibility on the full text, with the sentence that shows
  it. An article judged out of scope is proposed for exclusion, never dropped silently.
- *Diagram.* Counted from the records each time it is drawn, with Krinea's module. It completes
  itself as the curator decides.

**Consequences.**
- New table `rounds`; new columns on `candidates` and `readings`. All added at start-up.
- A round stops at its own budget (5 dollars by default, half of it at most for the screening) and
  at the monthly one, which now covers screening too. What is left waits for the next round.
- `OPENALEX_API_KEY` is required. `SCREENER_MODEL` can name a cheaper model for the screening;
  empty, it is the reader's.
- While the weekly round is on, `DISCOVERY_AUTO` does nothing: the round does the search.
- Undo by reverting the pull request; the table and the columns can then be dropped.

## D-24 · 2026-12-30 · decided · A light model sorts long lists first, and is checked on known studies

**Decision.** When a round takes in more than 200 records, a light model (`SIFTER_MODEL`, Claude
Haiku 5.5) first sets aside those that are clearly out of the criteria. What it leaves goes through
the two opinions of D-23. The box *Also take the articles waiting in Discovery* now takes them all,
instead of 200 at a time.

**Why.** The owner wants to know what the review of 5 May 2026 may have missed. The full query was
run again on 30 December 2026: 10,952 records since 2000, 949 of them studies of the inventory, and
9,527 left once the records that are not publications and the repeated titles are removed, 8,403 of
them published before the review. Before 5 May 2026 the query now returns 9,642 records; the
review had identified 6,559 on OpenAlex. Two opinions on each of them would cost about $0.02 a
record on the first real round, far more than most of them deserve. The word-list score of D-16 is free
but not enough: at 5 and above it keeps 86 % of the inventory's studies and 27 % of the records.

**How.**
- Nine records in a question, with one study of the inventory hidden among them. Each question is
  asked twice, in two wordings; a record is set aside only when both answers name it as certainly out.
- The hidden studies measure the loss under the real conditions. The page shows how many were kept
  and names the lost ones. Under 90 % kept, counted from the 60th, the sorting is undone.
- A record set aside this way is not shown for confirmation: it stays in Discovery under
  *irrelevant*, with the reason and the model's name, and the diagram counts it under "automation
  tools", as PRISMA 2020 provides.
- An answer that cannot be read sets nothing aside.

**Consequences.** One new column, `rounds.control`. The light sorting counts in the budget of the
round and of the month. The studies hidden are those Discovery recognised in OpenAlex: they passed
the review, so the figure says nothing about good records the review itself would have refused.
First real use, on 31 December 2026: 57 of 64 hidden studies kept (89 %), so the sorting was undone;
D-25 says why.

## D-25 · 2026-12-31 · proposed · A campus, a school or a hospital is not a "single private facility"

**Context.** Of the seven hidden studies the light sorting lost on its first real use, four were about a
campus or a school (121, 553, 991, 1035), one about a rice mill (428), one about a farm (828), and one
describes itself as a review of the literature (830). The published rule leaves out "single private
facilities modelling their own supply"; the wording given to the assistant had added "campus" to it.
Searching the titles and objectives of the focused studies for these words finds about 65 studies on a
campus, a school, a hospital or a clinic in the inventory.

**How.**
- The wording given to the models now says that a campus, a school, a hospital or a clinic serves a
  community, and is not a private facility. Farms, mills, mines, hotels, companies and private houses
  stay out. The published methodology does not change.
- Each opinion notes the version of the reason it used. A record that still waits for the curator and was
  judged on an older wording is read again by the next round; what the curator decided is not touched.
- The page says when the light sorting was undone, during the round too.

**Open.** The inventory holds about twenty studies on a farm, a mill, a mine or a house, which the rule
seems to leave out. They are to be reviewed one by one; nothing was withdrawn.

## Proposed (waiting for the owner)

- **P-01** Scopus re-query through an institutional API key, as a second discovery arm.
- **P-02** ORCID sign-in (and Supabase Auth, if sessions ever leave the API) once the community
  of curators is set up; Google sign-in is done (D-14).
- **P-03** Scheduled e-mail digest to curators (pending contributions, new candidates).
- **P-04** A corpus-based national modelling capacity index (share of African-led, nationally
  scoped studies) published as a score next to readiness, per the thesis perspectives.
- **P-05** Streaming assistant answers and a per-page "ask about this country/tool" entry point.
