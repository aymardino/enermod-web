"""Search and filters of the study list, shared by the list, the counts beside its filters and its
export."""
from __future__ import annotations

import re
import unicodedata
from collections.abc import Callable, Iterable

from fastapi import Query

from enermod_api.services.data import FEATURE_FIELDS, TECH_FIELDS, Corpus, s

Test = Callable[[dict], bool]

FLAGS = {"sdg7": "sdg_7", "sdg13": "sdg_13", "ndc": "ndc_mention", "local": "local_ownership", "grey": "grey_literature"}

# The titles are in English; a visitor of the French pages looks for a country by its French name.
COUNTRY_NAMES_FR = {
    "DZ": "Algérie", "AO": "Angola", "BJ": "Bénin", "BW": "Botswana", "BF": "Burkina Faso", "BI": "Burundi",
    "CM": "Cameroun", "CV": "Cap-Vert", "CF": "République centrafricaine", "TD": "Tchad", "KM": "Comores",
    "CD": "République démocratique du Congo", "CG": "République du Congo", "DJ": "Djibouti", "EG": "Égypte",
    "GQ": "Guinée équatoriale", "ER": "Érythrée", "SZ": "Eswatini", "ET": "Éthiopie", "GA": "Gabon", "GM": "Gambie",
    "GH": "Ghana", "GN": "Guinée", "GW": "Guinée-Bissau", "CI": "Côte d'Ivoire", "KE": "Kenya", "LS": "Lesotho",
    "LR": "Liberia", "LY": "Libye", "MG": "Madagascar", "MW": "Malawi", "ML": "Mali", "MR": "Mauritanie",
    "MU": "Maurice", "MA": "Maroc", "MZ": "Mozambique", "NA": "Namibie", "NE": "Niger", "NG": "Nigeria",
    "RW": "Rwanda", "ST": "Sao Tomé-et-Principe", "SN": "Sénégal", "SC": "Seychelles", "SL": "Sierra Leone",
    "SO": "Somalie", "ZA": "Afrique du Sud", "SS": "Soudan du Sud", "SD": "Soudan", "TZ": "Tanzanie", "TG": "Togo",
    "TN": "Tunisie", "UG": "Ouganda", "ZM": "Zambie", "ZW": "Zimbabwe",
}


def fold(text: str) -> str:
    """Lower case, no accents, straight apostrophes: "Égypte" and "egypte" are the same word."""
    text = text.replace("\u2019", "'").replace("œ", "oe").replace("Œ", "oe")
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)).lower()


def search_text(d: dict) -> str:
    """What a study can be found by: title, model, authors, tools, countries in both languages, objective."""
    fr = [COUNTRY_NAMES_FR.get(i, "") for i in d["countries"]]
    return fold(" \n ".join([s(d["full_title"]), s(d["model_name"]), s(d["authors"]), *d["tools"], *d["country_names"], *fr,
                             s(d.get("study_objective"))]))


def _whole(name: str) -> re.Pattern[str]:
    return re.compile(rf"(?<![a-z0-9]){re.escape(name)}(?![a-z0-9])")


def words(q: str, names: Iterable[str]) -> list[Callable[[str], bool]]:
    """The tests a study's text must all pass. `names` (countries, tools) and quoted phrases count as
    one whole word each, so "niger" leaves Nigeria out and "south africa" is not two words; every
    other word may be part of a longer one. Words of one or two letters ("in", "du") are ignored
    beside others."""
    text = fold(q)
    tests: list[Callable[[str], bool]] = []

    def take(pattern: re.Pattern[str]) -> None:
        nonlocal text
        text = pattern.sub(" ", text)
        tests.append(lambda t, p=pattern: p.search(t) is not None)

    for phrase in re.findall(r'"([^"]+)"', text):
        if phrase.strip():
            take(_whole(" ".join(phrase.split())))
    for name in sorted({fold(n) for n in names}, key=len, reverse=True):
        pattern = _whole(name)
        if pattern.search(text):
            take(pattern)
    rest = [w for w in re.split(r'[\s,;"]+', text) if w]
    long = [w for w in rest if len(w) > 2 or not w.isalpha()]
    for word in long or ([] if tests else rest):
        tests.append(lambda t, w=word: w in t)
    return tests


class StudyFilters:
    """The filters of the study list, read from the query string."""

    def __init__(self, q: str = "", year_min: int | None = None, year_max: int | None = None,
                 scale: list[str] = Query(default=[]), approach: list[str] = Query(default=[]),
                 method: list[str] = Query(default=[]), open_source: list[str] = Query(default=[]),
                 level: list[str] = Query(default=[]), category: list[str] = Query(default=[]),
                 country: list[str] = Query(default=[]), tool: list[str] = Query(default=[]),
                 pool: list[str] = Query(default=[]), feature: list[str] = Query(default=[]),
                 tech: list[str] = Query(default=[]), sdg7: bool = False, sdg13: bool = False, ndc: bool = False,
                 local: bool = False, grey: bool | None = None, source: str = ""):
        self.q = q.strip()
        self.tests: dict[str, Test] = {}

        def one_of(group: str, field: str, wanted: list[str]) -> None:
            if wanted:
                self.tests[group] = lambda d: s(d.get(field)) in wanted

        def any_in(group: str, field: str, wanted: list[str]) -> None:
            if wanted:
                self.tests[group] = lambda d: any(w in s(d.get(field)) for w in wanted)

        if year_min is not None or year_max is not None:
            self.tests["year"] = lambda d: bool(d["year"]) and (year_min is None or d["year"] >= year_min) and (year_max is None or d["year"] <= year_max)
        one_of("scale", "scale", scale)
        one_of("approach", "approach", approach)
        any_in("method", "method", method)
        one_of("open_source", "open_source", open_source)
        one_of("level", "level", level)
        any_in("category", "study_category", category)
        if country:
            iso = {c.upper() for c in country}
            self.tests["country"] = lambda d: bool(set(d["countries"]) & iso)
        if tool:
            names = {t.lower() for t in tool}
            self.tests["tool"] = lambda d: bool({x.lower() for x in d["tools"]} & names)
        if pool:
            self.tests["pool"] = lambda d: bool(set(d["pools"]) & set(pool))
        yes = [f for f in feature if f in FEATURE_FIELDS or f == "clean_cooking"] + [t for t in tech if t in TECH_FIELDS]
        yes += [FLAGS[k] for k, on in (("sdg7", sdg7), ("sdg13", sdg13), ("ndc", ndc), ("local", local)) if on]
        for f in yes:
            self.tests[f"yes:{f}"] = lambda d, f=f: is_yes(d, f)
        if grey is not None:
            self.tests["grey"] = lambda d: is_yes(d, "grey_literature") == grey
        if source:
            self.tests["source"] = lambda d: d["source"] == source

    @property
    def active(self) -> bool:
        return bool(self.q or self.tests)

    def rows(self, corpus: Corpus, skip: str | None = None) -> list[dict]:
        """The studies that pass every filter, or every filter but the group `skip`."""
        rows = corpus.studies
        found = words(self.q, corpus.search_names) if self.q else []
        if found:
            rows = [d for d in rows if all(test(d["search_text"]) for test in found)]
        for group, test in self.tests.items():
            if group != skip:
                rows = [d for d in rows if test(d)]
        return rows


def is_yes(d: dict, field: str) -> bool:
    return s(d.get(field)).lower() == "yes"
