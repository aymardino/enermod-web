"""December 2026 content corrections: numbering rule, and a database seeded from the corrected
bundled file is recognised as already corrected (no second renumbering)."""
from enermod_api import models
from enermod_api.db import session_factory
from enermod_api.services.corrections import MARKER, WITHDRAWN, apply_corrections, new_number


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
