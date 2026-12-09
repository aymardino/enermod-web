"""Writing conventions of a study record. Nothing here changes what a record says: it removes
the variants (case, spaces, link prefixes) that make one value count as two.

`tidy_study` is pure, so the same rules serve the start-up pass over the database, the
approval of a contribution and the maintenance of the bundled files."""
from __future__ import annotations

import re

# Columns holding a comma-separated list of codes: lower case, words joined by `_`.
CODE_LISTS = ("mathematical_approach", "aisesa_theme")

# Tools the catalogue does not hold, in the spelling their publisher uses.
TOOL_SPELLINGS = ("HOMER Pro", "STELLA", "LUT Energy System Transition Model", "GIS based")

_DOI_BARE = re.compile(r"^10\.\d{4,9}/\S+$")
_DOI_URL = re.compile(r"^https?://(?:dx\.)?doi\.org/", re.I)


def _spaces(value: str, line_break: str = " ") -> str:
    value = value.replace(" ", " ")
    value = re.sub(r"[ \t]*[\r\n]+[ \t]*", line_break, value)
    return re.sub(r"[ \t]{2,}", " ", value).strip()


def tidy_study(record: dict, tool_names=()) -> dict:
    """The fields of `record` whose writing departs from the conventions, with their corrected
    value. `tool_names` are the catalogue's tool names, used to spell `model_name` the same way."""
    out: dict = {}

    def current(key: str):
        return out.get(key, record.get(key))

    for key, value in record.items():
        if not isinstance(value, str) or not value:
            continue
        if key == "authors_affiliation":            # one affiliation per line, or runs of spaces
            fixed = _spaces(re.sub(r"\S[ \t]{3,}(?=\S)", lambda m: m.group(0)[0] + "\n", value), "; ")
            fixed = re.sub(r"\s*;(?:\s*;)+\s*", "; ", fixed)
        else:
            fixed = _spaces(value)
        if fixed != value:
            out[key] = fixed

    for key in CODE_LISTS:
        value = current(key)
        if isinstance(value, str) and value:
            fixed = ", ".join(re.sub(r"\s+", "_", t.strip().lower()) for t in value.split(",") if t.strip())
            if fixed != value:
                out[key] = fixed

    value = current("link_doi")
    if isinstance(value, str) and value:
        fixed = value
        if _DOI_BARE.match(value):
            fixed = "https://doi.org/" + value
        elif _DOI_URL.match(value):
            fixed = _DOI_URL.sub("https://doi.org/", value)
        if fixed != value:
            out["link_doi"] = fixed

    value = current("authors")
    if isinstance(value, str) and value:
        fixed = re.sub(r"\bet al\b(?!\.)", "et al.", value)
        if fixed != value:
            out["authors"] = fixed

    value = current("model_name")
    if isinstance(value, str) and value:
        spelling = {n.lower(): n for n in TOOL_SPELLINGS}
        spelling.update({n.lower(): n for n in tool_names if n})
        fixed = re.sub(r"[^,;]+", lambda m: _respell(m.group(0), spelling), value)
        if fixed != value:
            out["model_name"] = fixed

    value = current("institutional_users")
    if isinstance(value, str) and value:
        fixed = re.sub(r"\bunknow\b", "unknown", value, flags=re.I)
        if fixed != value:
            out["institutional_users"] = fixed
    return out


def _respell(token: str, spelling: dict) -> str:
    core = token.strip()
    name = spelling.get(core.lower())
    return token.replace(core, name) if name and core else token
