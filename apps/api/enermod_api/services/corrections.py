"""Content corrections of December 2026, validated by the curator one by one.

Unlike `tidy.py`, these change what a record says. They come from an audit of the inventory's
internal consistency, checked against OpenAlex and Crossref, then accepted, amended or refused
row by row by the curator (table `corrections_a_valider_2026-12-16.xlsx`). Three studies are
withdrawn and the inventory is renumbered without gaps; the correspondence between old and new
numbers is kept in the `settings` table and published with the data release.

`apply_corrections` runs at start-up and does its work once:
- every correction names the value it expects to replace; if any record differs (someone edited
  it on the site since the audit), nothing at all is written and the mismatch is logged;
- withdrawn studies are recognised by the start of their title, not by number alone;
- a marker in `settings` stops a second run, so renumbering never happens twice.

Rules decided with the curator on 16 December 2026, applied to these rows:
- local ownership is coded from affiliations only: an African author at a non-African
  institution does not make a study African-led or mixed;
- an author with an African and a non-African affiliation counts on both sides;
- scale describes the level of each case, so site studies in two countries stay subnational;
- studies that also cover countries outside Africa are out of scope and withdrawn.

Two later steps (17 December 2026) run at every start-up and write only where something is
still wrong:
- `sync_corrected_dois`: the `doi` column is derived from `link_doi`; the corrections changed five
  links without refreshing it, which left two studies with a `doi` that contradicted their link;
- `apply_pool_fixes`: the name of a power pool in the reference table, checked against the value
  it replaces.
"""
from __future__ import annotations

import logging

from sqlalchemy import delete, insert, literal, select, update
from sqlalchemy.orm import Session

from enermod_api import models
from enermod_api.services.biblio import clean_doi
from enermod_api.services.data import ISO2_TO_ISO3, invalidate

log = logging.getLogger("enermod.corrections")

MARKER = "corrections_2026_12"

# Withdrawn: old number -> start of the title, which must match before anything is removed.
WITHDRAWN: dict[int, str] = {
    72: "A Spatially Explicit Planning of Pumped Hydro Energy Storage in Kenya",   # conference abstract, not an article
    235: "Comparative techno-economic analyses and optimization of standalone and grid-tied",  # India and Myanmar too
    558: "Investigation of a community-based clean energy system holistically",   # United States and Australia too
}

_620 = ("DZ, AO, BJ, BW, BF, BI, CM, CF, TD, CD, CG, CI, DJ, EG, ER, ET, GA, GM, GH, GN, KE, LR, LY, MG, MW, "
        "ML, MR, MU, MA, MZ, NA, NE, NG, RW, SN, SC, SL, SO, ZA, SD, SZ, TZ, TG, TN, UG, ZM")

# (old study number, field, value expected now, corrected value). Numbers are the pre-renumbering ones.
# The hosted database has no countries or power_pool text column (pools live in study_pools, where study 11
# already has COMELEC); that fix only concerns the bundled data/enermod.db.
STUDY_FIXES: list[tuple[int, str, str, str]] = [
    (681, "time_horizon_end", "25", ""),                    # 25 was the project lifetime, not a year
    (251, "financing_modelling", "yes", "no"),
    (44, "link_doi", "https://doi.org/10.1016/j.ref.2019.02.004*", "https://doi.org/10.1016/j.ref.2019.02.004"),
    (76, "link_doi", "International Journal on “Technical and Physical Problems of Engineering” (IJTPE), Iss. 59, Vol. 16, No. 2, Jun. 2024",
     "https://www.iotpe.com/IJTPE/Issues/2020/IJTPE-2024/IJTPE-Issue59-Vol16-No2-Jun2024/13-IJTPE-Issue59-Vol16-No2-Jun2024-pp90-98.pdf"),
    (224, "link_doi", "", "https://dergipark.org.tr/en/pub/ijrer/article/168095"),
    (391, "link_doi", "", "https://doi.org/10.5281/zenodo.19231872"),
    (533, "link_doi", "", "https://www.academia.edu/118922523/Electrical_Energy_Deficiency_Solution_Using_Grid_Connected_Solar_Photovoltaic_System_in_Ghana_A_Case_Study_at_Accra_East_Region"),
    (289, "model_name", "", "GIS + Fuzzy AHP"),
    (329, "model_name", "", "GIS based"),
    (474, "model_name", "", "PVsyst, PV*SOL, Solargis"),
    (793, "model_name", "", "PVsyst"),
    (804, "model_name", "", "GIS based"),
    (63, "authors_affiliation", "", "World Resources Institute"),
    (532, "authors_affiliation", "", "Council for Scientific and Industrial Research (ZA); University of Cape Town (ZA); "
                                     "National University of Lesotho (LS)"),
    (66, "sector", "", "other"),
    (551, "aisesa_theme", "", "cross_cutting"),
    (328, "local_ownership", "no", "yes"),
    (943, "local_ownership", "no", "yes"),
    (177, "local_ownership", "partial", "yes"),
    (524, "local_ownership", "no", "partial"),
    (634, "local_ownership", "no", "partial"),
    (403, "author_origin", "MZ", "MZ, SE"),
    (553, "author_origin", "KE", "KE, US"),
    (505, "author_origin", "SE", "SE, ET"),
    *[(n, "local_ownership", "partial", "no") for n in (60, 412, 495, 664, 832, 845, 851, 948, 993)],
    (676, "scale", "national", "subnational"),
]

# Link table: study 620 covers the 46 countries of the dataset it uses (Zimbabwe is not one).
COUNTRY_LINKS: dict[int, list[str]] = {620: [c.strip() for c in _620.split(",")]}
# How many countries each of those studies links to before the correction.
COUNTRY_LINKS_BEFORE: dict[int, int] = {620: 28}

# (iso code, field, value expected now, corrected value) in the countries table.
COUNTRY_FIXES: list[tuple[str, str, object, object]] = [
    ("NA", "electrification_year", None, 2024),     # the 53 other countries are dated 2024
]


# (pool code, field, value expected now, corrected value) in the power_pools table.
POOL_FIXES: list[tuple[str, str, str, str]] = [
    # the pool names itself the Eastern Africa Power Pool (eappool.org); validated by the curator, 17 December 2026
    ("EAPP", "pool_name", "East African Power Pool", "Eastern Africa Power Pool"),
]


def new_number(old: int, withdrawn=WITHDRAWN) -> int | None:
    """The number a study gets after the withdrawals: None if withdrawn, otherwise its old number
    minus the withdrawn studies that came before it."""
    if old in withdrawn:
        return None
    return old - sum(1 for w in withdrawn if w < old)


def _blank(v) -> str:
    return "" if v is None else str(v).strip()


def check(db: Session) -> list[str]:
    """Every difference between what the corrections expect and what the database holds."""
    problems = []
    for n, prefix in WITHDRAWN.items():
        st = db.get(models.Study, n)
        if st is None or not (st.full_title or "").startswith(prefix):
            problems.append(f"study {n}: expected a title starting {prefix!r}, found {getattr(st, 'full_title', None)!r}")
    for n, field, expected, _ in STUDY_FIXES:
        st = db.get(models.Study, n)
        if st is None:
            problems.append(f"study {n}: missing")
        elif _blank(getattr(st, field)).replace(" ", "") != _blank(expected).replace(" ", ""):
            problems.append(f"study {n}.{field}: expected {expected!r}, found {getattr(st, field)!r}")
    for n, expected_n in COUNTRY_LINKS_BEFORE.items():
        found = len(db.scalars(select(models.StudyCountry.iso_code).where(models.StudyCountry.study_id == n)).all())
        if found != expected_n:
            problems.append(f"study {n}: expected {expected_n} linked countries, found {found}")
    for iso, field, expected, _ in COUNTRY_FIXES:
        c = db.get(models.Country, iso)
        if c is None or _blank(getattr(c, field)) != _blank(expected):
            problems.append(f"country {iso}.{field}: expected {expected!r}, found {getattr(c, field, None)!r}")
    return problems


def already_corrected(db: Session) -> bool:
    """True when the database was seeded from files that already carry these corrections (the
    bundled data/enermod.db after December 2026): no withdrawn title left, and every corrected
    value in place under the study's new number."""
    titles = list(db.scalars(select(models.Study.full_title)))
    if any((t or "").startswith(prefix) for t in titles for prefix in WITHDRAWN.values()):
        return False
    for n, field, _, value in STUDY_FIXES:
        st = db.get(models.Study, new_number(n))
        if st is None or _blank(getattr(st, field)).replace(" ", "") != _blank(value).replace(" ", ""):
            return False
    return True


def _renumber(db: Session, mapping: dict[int, int]) -> None:
    """Moves each study to its new number, lowest first so the target number is always free.
    The row is copied under the new number, its links follow, then the old row goes."""
    table = models.Study.__table__
    cols = [c.name for c in table.columns if c.name != "study_id"]
    for old in sorted(mapping):
        new = mapping[old]
        db.execute(insert(table).from_select(["study_id", *cols],
                                             select(literal(new), *[table.c[c] for c in cols]).where(table.c.study_id == old)))
        for link in (models.StudyTool, models.StudyCountry, models.StudyPool):
            db.execute(update(link).where(link.study_id == old).values(study_id=new))
        db.execute(delete(table).where(table.c.study_id == old))


def _remap_references(db: Session, mapping: dict[int, int]) -> None:
    """Contributions and discovery candidates point at studies by number."""
    refs = [(models.Contribution, models.Contribution.target_study_id), (models.Contribution, models.Contribution.match_study_id),
            (models.Contribution, models.Contribution.created_study_id), (models.Candidate, models.Candidate.match_study_id)]
    for model, col in refs:
        for row_id, value in db.execute(select(model.id, col).where(col.is_not(None))).all():
            if value in WITHDRAWN:
                target = None
            else:
                target = mapping.get(value, value)
            if target != value:
                db.execute(update(model).where(model.id == row_id).values({col.key: target}))


def apply_corrections(db: Session) -> dict:
    """Applies the corrections once. Returns what was done, or why nothing was."""
    if db.get(models.Setting, MARKER) is not None:
        return {"status": "already_applied"}
    problems = check(db)
    if problems and already_corrected(db):
        db.add(models.Setting(key=MARKER, value={"status": "seeded_corrected"}))
        db.commit()
        return {"status": "seeded_corrected"}
    if problems:
        for p in problems:
            log.warning("corrections not applied: %s", p)
        return {"status": "mismatch", "problems": problems}

    from enermod_api.services.contributions import recompute_counters   # avoids an import cycle

    for n, field, _, value in STUDY_FIXES:
        setattr(db.get(models.Study, n), field, value)
    for n, codes in COUNTRY_LINKS.items():
        names = dict(db.execute(select(models.Country.iso_code, models.Country.country_name)).all())
        db.execute(delete(models.StudyCountry).where(models.StudyCountry.study_id == n))
        for code in codes:
            db.add(models.StudyCountry(study_id=n, iso_code=code, iso3=ISO2_TO_ISO3.get(code, ""), country=names.get(code, "")))
        db.get(models.Study, n).nb_countries_covered = str(len(codes))
    for iso, field, _, value in COUNTRY_FIXES:
        setattr(db.get(models.Country, iso), field, value)
    db.flush()

    for n in WITHDRAWN:
        for link in (models.StudyTool, models.StudyCountry, models.StudyPool):
            db.execute(delete(link).where(link.study_id == n))
        db.execute(delete(models.Study).where(models.Study.study_id == n))
    olds = [n for n in db.scalars(select(models.Study.study_id))]
    mapping = {old: new_number(old) for old in olds if new_number(old) != old}
    _renumber(db, mapping)
    _remap_references(db, mapping)
    recompute_counters(db)

    full_map = {str(old): new_number(old) for old in sorted(set(olds) | set(WITHDRAWN))}
    db.add(models.Setting(key=MARKER, value={"withdrawn": sorted(WITHDRAWN), "fixes": len(STUDY_FIXES) + len(COUNTRY_FIXES),
                                             "renumbered": full_map}))
    db.commit()
    from enermod_api.seed import sync_sequences
    sync_sequences(db)
    invalidate()
    log.info("corrections applied: %d fields, %d studies withdrawn, %d renumbered",
             len(STUDY_FIXES) + len(COUNTRY_FIXES), len(WITHDRAWN), len(mapping))
    return {"status": "applied", "renumbered": len(mapping)}


def sync_corrected_dois(db: Session) -> dict:
    """Brings `doi` back in line with `link_doi` for the studies whose link the corrections
    changed, as every other write of a link does. Nothing happens before the corrections are in
    place (the studies would not have their new numbers yet)."""
    if db.get(models.Setting, MARKER) is None:
        return {"status": "corrections_not_applied", "studies": []}
    fixed = []
    for old in (n for n, field, _, _ in STUDY_FIXES if field == "link_doi"):
        st = db.get(models.Study, new_number(old))
        if st is not None and (st.doi or "") != clean_doi(st.link_doi):
            st.doi = clean_doi(st.link_doi)
            fixed.append(st.study_id)
    if fixed:
        db.commit()
        invalidate()
        log.info("doi brought in line with the corrected link: studies %s", fixed)
    return {"status": "applied" if fixed else "nothing_to_do", "studies": fixed}


def apply_pool_fixes(db: Session) -> dict:
    """Corrects the labels of `POOL_FIXES`. A pool is touched only while it still holds the value
    the fix expects: once corrected, or if someone has edited it since, it is left as it is."""
    fixed, skipped = 0, []
    for code, field, expected, value in POOL_FIXES:
        pool = db.get(models.PowerPool, code)
        found = None if pool is None else _blank(getattr(pool, field))
        if found == expected:
            setattr(pool, field, value)
            fixed += 1
        elif found != value:
            skipped.append(f"pool {code}.{field}: expected {expected!r}, found {found!r}")
    for line in skipped:
        log.warning("pool label not corrected: %s", line)
    if fixed:
        db.commit()
        invalidate()
        log.info("pool labels corrected: %d", fixed)
    return {"status": "applied" if fixed else "nothing_to_do", "fixed": fixed, "skipped": skipped}


# ── The bundled seed file ───────────────────────────────────────────────────────
def fix_bundled_sqlite(path) -> dict:
    """The same corrections on data/enermod.db (the seed file, whose studies table keeps the
    workbook's columns, countries and power_pool included). Run once:
    `python -m enermod_api.services.corrections data/enermod.db`."""
    import sqlite3

    con = sqlite3.connect(str(path))
    cur = con.cursor()

    def one(sql, *args):
        row = cur.execute(sql, args).fetchone()
        return None if row is None else row[0]

    problems = []
    for n, prefix in WITHDRAWN.items():
        if not (one("SELECT full_title FROM studies WHERE study_id=?", n) or "").startswith(prefix):
            problems.append(f"study {n}: title")
    text_fixes = [(11, "power_pool", "WAPP,EAPP,CAPP,SAPP", "WAPP,EAPP,CAPP,SAPP,COMELEC"),
                  (620, "countries", "DZ,AO,BJ,BF,CV,TD,CG,DJ,EG,ER,ET,GM,GN,KE,LS,MW,MR,MA,NE,NG,SN,SC,SO,ZA,TZ,TN,UG,ZW",
                   ",".join(COUNTRY_LINKS[620]))]
    for n, field, expected, _ in [*text_fixes, *STUDY_FIXES]:
        if _blank(one(f"SELECT {field} FROM studies WHERE study_id=?", n)).replace(" ", "") != _blank(expected).replace(" ", ""):
            problems.append(f"study {n}.{field}")
    if problems:
        con.close()
        return {"status": "mismatch", "problems": problems}

    for n, field, _, value in [*text_fixes, *STUDY_FIXES]:
        cur.execute(f"UPDATE studies SET {field}=? WHERE study_id=?", (value, n))
    names = dict(cur.execute("SELECT iso_code, country_name FROM countries").fetchall())
    for n, codes in COUNTRY_LINKS.items():
        cur.execute("DELETE FROM study_countries WHERE study_id=?", (n,))
        cur.executemany("INSERT INTO study_countries (study_id, iso_code, iso3, country) VALUES (?,?,?,?)",
                        [(n, c, ISO2_TO_ISO3.get(c, ""), names.get(c, "")) for c in codes])
        cur.execute("UPDATE studies SET nb_countries_covered=? WHERE study_id=?", (str(len(codes)), n))
    for iso, field, _, value in COUNTRY_FIXES:
        cur.execute(f"UPDATE countries SET {field}=? WHERE iso_code=?", (value, iso))
    for t in ("studies", "study_tools", "study_countries", "study_pools"):
        cur.executemany(f"DELETE FROM {t} WHERE study_id=?", [(n,) for n in WITHDRAWN])
    olds = [r[0] for r in cur.execute("SELECT study_id FROM studies ORDER BY study_id").fetchall()]
    moved = 0
    for old in olds:                                  # lowest first: the new number is always free
        new = new_number(old)
        if new != old:
            moved += 1
            for t in ("studies", "study_tools", "study_countries", "study_pools"):
                cur.execute(f"UPDATE {t} SET study_id=? WHERE study_id=?", (new, old))
    cur.execute("UPDATE countries SET nb_models_applied = (SELECT COUNT(*) FROM study_countries s WHERE s.iso_code = countries.iso_code)")
    cur.execute("UPDATE power_pools SET nb_models_applied = (SELECT COUNT(*) FROM study_pools s WHERE s.pool_code = power_pools.pool_code)")
    cur.execute("UPDATE tools SET nb_studies_in_inventory = (SELECT COUNT(*) FROM study_tools s WHERE s.tool_name = tools.tool_name)")
    con.commit()
    con.execute("VACUUM")
    con.close()
    return {"status": "applied", "renumbered": moved}


def fix_bundled_pools(path) -> dict:
    """`POOL_FIXES` on data/enermod.db, with the same rule as `apply_pool_fixes`. Run once:
    `python -m enermod_api.services.corrections data/enermod.db pools`."""
    import sqlite3

    con = sqlite3.connect(str(path))
    fixed = 0
    for code, field, expected, value in POOL_FIXES:
        fixed += con.execute(f"UPDATE power_pools SET {field}=? WHERE pool_code=? AND {field}=?", (value, code, expected)).rowcount
    con.commit()
    con.close()
    return {"status": "applied" if fixed else "nothing_to_do", "fixed": fixed}


def correspondence_rows(last_old: int = 1053) -> list[tuple[int, int | None]]:
    """(old number, new number or None if withdrawn) for the published correspondence table."""
    return [(old, new_number(old)) for old in range(1, last_old + 1)]


if __name__ == "__main__":
    import sys

    print(fix_bundled_pools(sys.argv[1]) if sys.argv[2:] == ["pools"] else fix_bundled_sqlite(sys.argv[1]))
