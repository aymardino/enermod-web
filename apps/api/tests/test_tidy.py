"""Writing conventions of a study record (services/tidy.py)."""
from enermod_api.services.tidy import tidy_study

TOOLS = ["OnSSET", "PVsyst", "EnergyPLAN"]


def test_codes_links_and_names_get_one_spelling():
    out = tidy_study({
        "mathematical_approach": "Linear_programming, mixed-integer_programming",
        "aisesa_theme": "cross_cutting, inclusive industrialisation",
        "link_doi": "http://dx.doi.org/10.1016/j.esd.2015.12.001",
        "authors": "Dioha et al",
        "model_name": "ONSSET, PVSyst; Homer Pro, MyOwnModel",
        "institutional_users": "Unknow",
        "author_origin": "EG, SA,  FR",
        "full_title": "Geographical and\nenvironmental potential",
        "authors_affiliation": "Univ A, Algeria \nUniv B, Morocco",
    }, TOOLS)
    assert out == {
        "mathematical_approach": "linear_programming, mixed-integer_programming",
        "aisesa_theme": "cross_cutting, inclusive_industrialisation",
        "link_doi": "https://doi.org/10.1016/j.esd.2015.12.001",
        "authors": "Dioha et al.",
        "model_name": "OnSSET, PVsyst; HOMER Pro, MyOwnModel",
        "institutional_users": "unknown",
        "author_origin": "EG, SA, FR",
        "full_title": "Geographical and environmental potential",
        "authors_affiliation": "Univ A, Algeria; Univ B, Morocco",
    }


def test_bare_doi_becomes_a_link_and_other_urls_are_left_alone():
    assert tidy_study({"link_doi": "10.3934/energy.2021050"}) == {"link_doi": "https://doi.org/10.3934/energy.2021050"}
    for link in ("http://ir.jkuat.ac.ke/handle/123456789/3089", "https://doi.org/10.1016/J.X.2020.1", "IJTPE, Iss. 59, Vol. 16"):
        assert tidy_study({"link_doi": link}) == {}


def test_a_tidy_record_is_left_untouched():
    record = {"authors": "A. Bee et al.", "model_name": "OnSSET", "mathematical_approach": "other", "year": 2020,
              "aisesa_theme": "powering_livelihoods", "link_doi": "https://doi.org/10.1/x", "key_result": None,
              "study_objective": "Least-cost plan; two scenarios, 2030 and 2050."}
    assert tidy_study(record, TOOLS) == {}
    messy = {"authors": "A  Bee et al", "model_name": "onsset", "aisesa_theme": "Urban Transitions"}
    once = {**messy, **tidy_study(messy, TOOLS)}
    assert tidy_study(once, TOOLS) == {}


def test_start_up_pass_corrects_the_database(client):
    from enermod_api import models
    from enermod_api.db import session_factory
    from enermod_api.seed import tidy_studies
    with session_factory()() as db:
        assert tidy_studies(db) == 0            # the start-up pass already ran on the seeded data
        st = models.Study(study_id=990001, full_title="T", authors="X et al", link_doi="10.1234/abc",
                          mathematical_approach="Linear_programming")
        db.add(st)
        db.commit()
        try:
            assert tidy_studies(db) == 3
            db.refresh(st)
            assert (st.authors, st.link_doi, st.mathematical_approach) == (
                "X et al.", "https://doi.org/10.1234/abc", "linear_programming")
            assert tidy_studies(db) == 0
        finally:
            db.delete(st)
            db.commit()
