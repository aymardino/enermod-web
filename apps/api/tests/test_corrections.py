"""December 2026 content corrections: numbering rule, and a database seeded from the corrected
bundled file is recognised as already corrected (no second renumbering). The name of a power
pool is corrected wherever the old one is still stored, and only there. The doi of a study whose
link was corrected follows that link."""
from enermod_api import models
from enermod_api.db import session_factory
from enermod_api.services.corrections import (MARKER, WITHDRAWN, apply_corrections, apply_pool_fixes, new_number,
                                              sync_corrected_dois)
from enermod_api.services.data import invalidate


def test_new_number_closes_the_gaps():
    assert new_number(1) == 1 and new_number(71) == 71
    assert new_number(72) is None and new_number(73) == 72
    assert new_number(235) is None and new_number(236) == 234
    assert new_number(558) is None and new_number(559) == 556
    assert new_number(1053) == 1050
    olds = [n for n in range(1, 1054) if n not in WITHDRAWN]
    assert [new_number(n) for n in olds] == list(range(1, 1051))


def test_seeded_from_corrected_file_is_not_renumbered_again(client):
    with session_factory()() as db:
        assert db.get(models.Setting, MARKER).value == {"status": "seeded_corrected"}
        assert apply_corrections(db) == {"status": "already_applied"}
        assert db.get(models.Study, 617).full_title.startswith("Financial de-risking")
        assert len(db.query(models.StudyCountry).filter_by(study_id=617).all()) == 46
        assert db.get(models.Study, 326).local_ownership == "yes"      # was 328
        assert db.get(models.Country, "NA").electrification_year == 2024


def test_pool_name_is_corrected_where_the_old_one_is_stored(client):
    old, new = "East African Power Pool", "Eastern Africa Power Pool"
    with session_factory()() as db:
        pool = db.get(models.PowerPool, "EAPP")
        assert pool.pool_name == new
        assert apply_pool_fixes(db) == {"status": "nothing_to_do", "fixed": 0, "skipped": []}
        pool.pool_name = old                      # a database that predates the correction
        db.commit()
        assert apply_pool_fixes(db) == {"status": "applied", "fixed": 1, "skipped": []}
        assert db.get(models.PowerPool, "EAPP").pool_name == new
        pool.pool_name = "EAPP, edited on the site"   # changed by hand since: left as it is, and reported
        db.commit()
        done = apply_pool_fixes(db)
        assert done["fixed"] == 0 and len(done["skipped"]) == 1
        assert db.get(models.PowerPool, "EAPP").pool_name == "EAPP, edited on the site"
        pool.pool_name = new
        db.commit()
    invalidate()
    assert client.get("/countries/KE").json()["pool"]["pool_name"] == new
    assert all(p["pool_name"] != old for p in [client.get(f"/countries/{c}").json()["pool"] for c in ("ET", "TZ", "NG")])


def test_doi_follows_the_corrected_link(client):
    with session_factory()() as db:
        a, b = db.get(models.Study, 44), db.get(models.Study, 389)       # were 44 and 391
        assert (a.doi, b.doi) == ("10.1016/j.ref.2019.02.004", "10.5281/zenodo.19231872")
        assert sync_corrected_dois(db) == {"status": "nothing_to_do", "studies": []}
        a.doi, b.doi = "10.1016/j.ref.2019.02.004*", ""                  # what the corrections had left behind
        db.commit()
        assert sync_corrected_dois(db) == {"status": "applied", "studies": [44, 389]}
        assert (db.get(models.Study, 44).doi, db.get(models.Study, 389).doi) == ("10.1016/j.ref.2019.02.004", "10.5281/zenodo.19231872")
        assert db.get(models.Study, 75).doi == ""                        # was 76: its corrected link is not a DOI
    r = client.get("/studies/389").json()
    assert r["doi"] == "10.5281/zenodo.19231872" and r["link_doi"].endswith(r["doi"])
