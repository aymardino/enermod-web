def test_options(client):
    o = client.get("/recommend/options").json()
    assert "prefeasibility" in o["objectives"] and o["allowed"]["prefeasibility"][0] == ["facility", "subnational"]


def test_open_source_filter_and_internal_excluded(client):
    r = client.post("/recommend", json={"objective": "national_planning", "scale": "national", "budget": "none",
                                        "capacity": "intermediate", "horizon": "long", "data": "moderate",
                                        "extras": ["open_source"]})
    body = r.json()
    assert r.status_code == 200 and body["open_only"] is True
    assert all(t["license"] == "open_source" for t in body["results"])
    assert body["results"][0]["tool_name"] == "OSeMOSYS"
    assert body["results"][0]["breakdown"]["objective"] == 40
    assert body["n_internal"] > 0


def test_prefeasibility_ranks_sizing_tools(client):
    r = client.post("/recommend", json={"objective": "prefeasibility", "scale": "facility", "budget": "any",
                                        "capacity": "limited", "horizon": "short", "data": "limited"})
    names = [t["tool_name"] for t in r.json()["results"]]
    assert "HOMER" in names[:5] and "RETScreen" in names[:5]


def test_scores_stay_on_their_scale(client):
    """No tool earns more than the maximum shown next to its score, on any criterion and for any answer."""
    from enermod_api.db import get_db
    from enermod_api.services import recommender as R
    from enermod_api.services.data import get_corpus

    session = get_db()
    tools = get_corpus(next(session)).tools
    session.close()
    cases = ([{"objective": x} for x in R.OBJECTIVES] + [{"scale": x} for x in R.SCALES] + [{"budget": x} for x in R.BUDGETS]
             + [{"capacity": x} for x in R.CAPACITIES] + [{"horizon": x} for x in R.HORIZONS] + [{"data": x} for x in R.DATA]
             + [{"extras": [x]} for x in R.EXTRAS] + [{"extras": R.EXTRAS}])
    for answers in cases:
        top = R.max_points(**answers)
        for t in tools:
            _, earned = R.score_tool(t, **answers)
            for criterion, points in earned.items():
                assert points <= top.get(criterion, 0), (answers, t["tool_name"], criterion)


def test_maximum_is_returned_with_the_ranking(client):
    body = client.post("/recommend", json={"objective": "prefeasibility", "scale": "facility", "capacity": "limited"}).json()
    assert body["max_breakdown"] == {"objective": 40, "scale": 12, "capacity": 28, "track_record": 10}
    assert body["max_score"] == 90 and body["results"][0]["score"] <= 90


def test_validation(client):
    assert client.post("/recommend", json={"objective": "nonsense"}).status_code == 400
    assert client.post("/recommend", json={}).status_code == 200
