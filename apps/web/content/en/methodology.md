Every figure on this platform is reproducible. This page documents how studies were selected and extracted, how empty data is treated, where every country-level indicator comes from, and exactly how each composite score is computed, so that the indicators can be scrutinised and replicated.

## The initial step: a systematic review (PRISMA 2020) {#systematic-review}

The observatory started with a systematic review conducted according to the PRISMA 2020 guidelines. The review built the initial inventory of 1,053 studies. Since then, the inventory has grown through contributions and the discovery pipeline, and every new study is checked by a curator before it is added. In December 2026, an audit of the records withdrew three of them (a conference abstract and two studies that also covered countries outside Africa) and renumbered the inventory, which now starts from 1,050 studies; the correspondence between old and new study numbers is published with the data.

A study is included when it applies a technology-explicit energy modelling tool, or one of two systematically targeted methodological families (ad hoc GIS-based spatial analysis, system dynamics), to a community or territorial energy system whose modelled countries are all African. Single private facilities modelling their own supply and purely top-down macroeconomic models without technological representation are excluded. The unit of analysis is the software framework, not its national instantiations: a TIAM-ECN study counts as a TIMES application, a PyPSA-Earth study as a PyPSA application.

Searches ran on OpenAlex (breadth) and Scopus (curated coverage) on 5 May 2026, with one Boolean query in four blocks: energy vocabulary AND geography (Africa and the 54 countries) AND modelling methods AND named instruments. They returned 9,582 records; after removal of 1,823 duplicates, 7,759 unique records were screened on title and abstract, 1,452 were sought for full text, and 1,053 studies were included. Grey documents (theses, reports, proceedings) entered through OpenAlex and through the pilot inventory and citation searching.

```prisma
identified: 9582
identified.openalex: 6559
identified.scopus: 3023
duplicates: 1823
screened: 7759
screened.excluded: 6307
sought: 1452
sought.notRetrieved: 18
assessed: 1434
assessed.excluded: 409
reason.scope: 107
reason.private: 100
reason.custom: 73
reason.telecom: 55
reason.duplicate: 20
reason.etap: 16
reason.notAfrica: 14
reason.platform: 9
reason.global: 6
reason.sdNoSoftware: 5
reason.language: 2
reason.sdOneMarket: 1
reason.deprecated: 1
other: 32
other.inventory: 24
other.citations: 8
other.excluded: 4
included: 1053
included.databases: 1025
included.other: 28
```

The observatory's discovery pipeline re-runs the same four blocks on OpenAlex (see [Research](/research)); new matches never enter the inventory without a curator's verification.

## Model scope

Studies are grouped by the **scope of the model** they use. This is a property of the study, not of how it was processed.

- **Whole energy-system**: models that represent a complete energy system, or an entire sector such as electricity, and its internal trade-offs, most often for long-term planning (MESSAGE, OSeMOSYS, TIMES, LEAP, PLEXOS, Balmorel). All 51 fields are extracted.
- **Focused**: models that address a delimited question, such as sizing a site or a mini-grid, electricity access, spatial analysis or scenario accounting (HOMER, OnSSET, RETScreen, GIS analyses, calculators). About 34 core fields apply; fields specific to system-wide optimisation stay empty.

Mixing scopes in statistics can mislead: a ranking of tools across both groups dilutes MESSAGE or OSeMOSYS with HOMER. The analytical pages let you filter by scope.

## How empty cells are treated

A blank cell means **not assessed**, never **no**. Coverage percentages are computed only over the studies where a dimension was actually evaluated:

```formula
coverage (%) =
100 × studies marked "yes"
÷ studies where the field is filled in
```

The same rule applies to countries: a country not covered by a source is excluded from the corresponding ranking, never defaulted to the worst value.

## Country indicators and sources

| Indicator | Source | Computation |
| --- | --- | --- |
| Energy governance | World Bank / ESMAP, Regulatory Indicators for Sustainable Energy (RISE) 2023 | Mean of three governance indicators (electrification planning, renewable energy, energy efficiency), classified into RISE's zones: strong from 66.67, moderate from 33.33 to 66.66, weak below 33.33. 39 of 54 countries covered. |
| Data availability | Ember, African Electricity Data Transparency, January 2022 | 0 to 5 transparency score on national electricity production data: good from 3 to 5, limited from 1 to 2, none at 0. All 54 countries. |
| Electrification rate | World Bank WDI, EG.ELC.ACCS.ZS, 2024 release | Share of population with access to electricity, most recent year. |
| NDC and long-term strategy | UNFCCC NDC Registry and LT-LEDS portal | Submitted yes/no. |

**Caveat on governance.** RISE measures whether a formal regulatory framework exists, not whether it is implemented, nor a country's modelling capacity directly. No public dataset measures modelling capacity; RISE is the closest available approximation. A corpus-based measure complements it: the share of the country's studies led by African institutions, shown on each country page, under Authors.

## Gap score (0 to 100)

A country-level measure of how under-served it is by current modelling. Higher means more under-served.

| Component | Weight | Measure |
| --- | --- | --- |
| African feature coverage | 35 | Mean over four features (informal economy, biomass and charcoal, power reliability, urbanisation) of the share of the country's assessed studies covering it |
| Data availability | 30 | Good = 2, limited = 1, none = 0 |
| Energy governance | 20 | Strong = 2, moderate = 1, weak = 0; countries not covered by RISE get the neutral mid-value 1 |
| Model density | 15 | Number of distinct tools applied, capped at 10 |

```formula
gap =
35 × (1 − coverage)
+ 30 × (1 − data / 2)
+ 20 × (1 − governance / 2)
+ 15 × (1 − min(tools, 10) / 10)
```

A first version scored each dimension in binary fashion (addressed anywhere or not) and saturated quickly; the share-based version above replaced it.

## Readiness score (0 to 10)

The conditions under which modelling can translate into policy. Higher means more ready.

| Component | Points | Source |
| --- | --- | --- |
| Energy governance | Strong 3, moderate 1.5, weak 0 | RISE 2023 |
| Data availability | Good 3, limited 1.5, none 0 | Ember 2022 |
| Electrification rate | 2 × rate / 100 (at most 2) | WDI 2024 |
| NDC submitted | 1 | UNFCCC |
| Long-term strategy submitted | 1 | UNFCCC |

```formula
readiness =
governance
+ data
+ min(2 × electrification rate / 100, 2)
+ NDC
+ long-term strategy
```

RISE leaves out 15 of the 54 countries: Botswana, Cape Verde, Comoros, Djibouti, Equatorial Guinea, Eswatini, Gabon, Gambia, Guinea-Bissau, Lesotho, Libya, Mauritius, Namibia, Sao Tome and Principe, and Seychelles. They receive no readiness score at all rather than being scored as unready, which is why 39 countries are ranked.

## Recommender scoring

The recommender scores every publicly available tool against your answers. Models kept by the institution that made them (in-house licence) are listed but never ranked, since they cannot be obtained.

| Signal | Points |
| --- | --- |
| Objective match: the tool's recommended uses (+30), tool type (+10) | up to +40 |
| Scale fit | +12 (+6 when the tool's scale "varies") |
| Budget: licence, free access for African institutions, paid dependencies (GAMS, MATLAB, ArcGIS…) | −35 to +15 |
| Team capacity and support: programming required, training, helpdesk, community, documentation | −20 to +28 |
| Time horizon | +10 (+5 for long-term tools on a medium-term question) |
| Data availability against data intensity | −8 to +10 |
| African track record: ≥ 10 studies +10, ≥ 5 studies +5 | 0, +5 or +10 |
| Optional requirements (clean cooking, financing analysis, macOS/Linux, helpdesk) | −15 to +10 each |

The open-source requirement acts as a filter rather than a penalty: a user who needs the code never sees a proprietary tool ranked first. The score is a transparent heuristic to shortlist candidates, not a substitute for expert judgement; the breakdown is shown for every recommendation.

## The assistant

The assistant answers from a context assembled on the fly from the inventory (headline statistics, matching tool profiles, country records and studies) and is instructed to say when the inventory does not cover a question. Every claim it draws from a record is cited and linked, so it can be checked. It does not browse the web and it can be wrong.

A second assistant, reserved for curators, helps to add studies. It reads the article twice, fills in the record and quotes the sentence behind each value; the program then looks for that sentence in the article. A curator settles every doubt and approves the record before it is published. The page of each such study says that an AI assistant read it.

It also prepares the update of the inventory. It searches OpenAlex with the same query, gives two independent opinions on each title and abstract according to the criteria above, after a first sorting of the longest lists that sets aside only what is clearly out and is checked on studies of the inventory hidden among the records, retrieves the articles in open access and reads them. A curator confirms each exclusion, settles the disagreements and provides the articles that are not in open access. Each update has its own PRISMA diagram.

## Limitations

- The weights above encode editorial judgement; they are deliberate but not empirically calibrated and can be revised.
- Energy governance approximates institutional readiness; it is not a direct measure of modelling capacity.
- The Ember score dates from January 2022 and may understate progress since.
- Scores are only as complete as the underlying extraction; focused studies contribute fewer fields by design.
- The inventory is a living document: figures change as studies are added through contributions and discovery.
