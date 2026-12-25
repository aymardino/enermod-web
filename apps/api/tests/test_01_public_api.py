import csv
import io


def test_health(client):
    assert client.get("/health").json()["ok"] is True


def test_studies_filters_and_pagination(client):
    r = client.get("/studies", params={"q": "kenya", "tool": "OSeMOSYS", "page_size": 5})
    body = r.json()
    assert r.status_code == 200 and body["total"] == 14 and len(body["items"]) == 5
    assert all("OSeMOSYS" in i["tools"] for i in body["items"])
    r = client.get("/studies", params={"country": "ke", "level": "full", "year_min": 2020, "page_size": 200})
    assert r.status_code == 200 and all("KE" in i["countries"] and i["year"] >= 2020 for i in r.json()["items"])
    r = client.get("/studies", params={"feature": "informal_economy", "level": "full"})
    assert r.json()["total"] == 8
    r = client.get("/studies", params={"open_source": "open", "tech": "solar", "sort": "year_asc"})
    years = [i["year"] for i in r.json()["items"]]
    assert years == sorted(years)


def _total(client, **params):
    return client.get("/studies", params=params).json()["total"]


def test_search_takes_several_words_in_any_order(client):
    both = _total(client, q="kenya osemosys")
    assert both >= _total(client, q="kenya", tool="OSeMOSYS") > 0
    assert _total(client, q="OSeMOSYS, Kenya") == both
    assert _total(client, q="kenya zzzz") == 0
    # a quoted phrase stays in one piece
    assert 0 < _total(client, q='"hybrid renewable energy"') < _total(client, q="hybrid renewable energy")


def test_search_finds_a_country_by_its_french_name_and_without_accents(client):
    assert _total(client, q="Algérie") == _total(client, q="algerie") == _total(client, q="Algeria") > 0
    assert _total(client, q="Afrique du Sud") == _total(client, q="South Africa") > 0
    assert _total(client, q="Côte d’Ivoire") == _total(client, q="ivory coast") > 0


def test_search_takes_a_country_name_as_a_whole_word(client):
    niger = client.get("/studies", params={"q": "niger", "page_size": 200}).json()
    others = [i for i in niger["items"] if "NE" not in i["countries"]]
    assert niger["total"] - len(others) == _total(client, country="NE") > 0
    assert len(others) < 10  # studies of the Niger Delta, not every study of Nigeria


def test_study_detail_and_404(client):
    r = client.get("/studies/3")
    assert r.status_code == 200
    d = r.json()
    assert d["full_title"].startswith("Calliope Africa") and d["tools"] == ["Calliope"]
    assert d["link"].startswith("https://doi.org/")
    assert client.get("/studies/999999").status_code == 404


def test_country_detail(client):
    d = client.get("/countries/KE").json()
    assert d["country_name"] == "Kenya" and d["readiness_score"] == 8.5
    assert d["tools"][0]["tool"] == "OSeMOSYS"
    # the latest studies only, those the studies list opens on for this country
    first = client.get("/studies", params={"country": "KE", "page_size": 10}).json()
    assert d["n_studies"] == first["total"] and [x["study_id"] for x in d["studies"]] == [x["study_id"] for x in first["items"]]
    assert client.get("/countries/XX").status_code == 404
    assert len(client.get("/countries").json()) == 54


def test_facets_and_exports(client):
    f = client.get("/studies/facets").json()
    assert f["scale"][0] == {"value": "subnational", "n": 648}
    assert f["year_min"] == 2001 and f["total"] == 1050
    by_country = {c["iso_code"]: c["n_studies"] for c in client.get("/countries").json()}
    assert {c["value"]: c["n"] for c in f["countries"]} == by_country
    out = client.get("/export/studies.csv")
    assert out.status_code == 200 and out.text.splitlines()[0].startswith("study_id,full_title")
    assert out.text.count("\n") >= 1050
    z = client.get("/export/all.zip")
    assert z.status_code == 200 and z.headers["content-type"] == "application/zip"
    assert client.get("/export/tools.csv").status_code == 200
    assert client.get("/export/countries.csv").status_code == 200


def test_facets_count_the_studies_each_choice_would_give(client):
    """Beside other filters, a count is the size of the list the visitor would get by choosing it."""
    plain = client.get("/studies/facets").json()
    f = client.get("/studies/facets", params={"country": "KE", "tool": "LEAP"}).json()
    assert [t["value"] for t in f["tools"]] == [t["value"] for t in plain["tools"]]
    assert f["total"] == _total(client, country="KE", tool="LEAP") > 0 and f["inventory"] == plain["total"]
    for t in f["tools"][:6]:
        assert t["n"] == _total(client, country="KE", tool=t["value"])
    for c in f["countries"][:6]:
        assert c["n"] == _total(client, country=c["value"], tool="LEAP")
    for v in f["level"]:
        assert v["n"] == _total(client, country="KE", tool="LEAP", level=v["value"])
    assert f["yes"]["solar"] == _total(client, country="KE", tool="LEAP", tech="solar")
    assert f["yes"]["sdg7"] == _total(client, country="KE", tool="LEAP", sdg7=True)


def test_map_filters_agree_with_the_country_figures(client):
    """The map counts the studies per country from the facets; without a scale it must show the published counts."""
    countries = client.get("/countries").json()
    for params, field in (({}, "n_studies"), ({"level": "full"}, "n_full"), ({"level": "light"}, "n_light")):
        f = client.get("/studies/facets", params=params).json()
        assert {c["value"]: c["n"] for c in f["countries"]} == {c["iso_code"]: c[field] for c in countries}
    f = client.get("/studies/facets", params={"level": "full", "scale": "national"}).json()
    assert sum(y["studies"] for y in f["by_year"]) == f["total"] == _total(client, level="full", scale="national") > 0
    assert all(y["light"] == 0 for y in f["by_year"])


def test_export_takes_the_filters_of_the_list(client):
    r = client.get("/export/studies.csv", params={"country": "TG"})
    rows = list(csv.DictReader(io.StringIO(r.text)))
    assert len(rows) == _total(client, country="TG") > 0
    assert all("TG" in row["countries"].split(";") for row in rows)
    assert "selection" in r.headers["content-disposition"]


def test_meta(client):
    m = client.get("/meta").json()
    assert m["n_studies"] == 1050 and m["assistant"] is False


def test_origin_map_includes_institutions_outside_africa(client):
    """The authorship world map needs the non-African countries too (ISO codes from pycountry)."""
    rows = client.get("/stats/overview").json()["origin_map"]
    groups = {r["group"] for r in rows}
    assert groups == {"africa", "outside"}
    codes = {r["iso3"] for r in rows if r["group"] == "outside"}
    assert {"GBR", "USA", "DEU"} <= codes


def test_rankings_are_not_cut_through_ties(client):
    """A top-N list keeps every entry level with the N-th: no country or tool is dropped by the
    alphabet."""
    countries = client.get("/countries").json()
    gaps = sorted((c["gap_score"] for c in countries), reverse=True)
    expected = {c["iso_code"] for c in countries if c["gap_score"] >= gaps[14]}
    top_gap = client.get("/stats/gaps").json()["top_gap"]
    assert {c["iso2"] for c in top_gap} == expected and len(top_gap) >= 15

    tools = client.get("/tools").json()["items"]
    used = sorted((t["n_studies"] for t in tools), reverse=True)
    top = client.get("/stats/overview").json()["top_tools"]
    assert len(top) == sum(1 for n in used if n >= used[9]) >= 10
    assert [t["studies"] for t in top] == used[:len(top)]


def test_country_page_lists(client):
    """The country page receives every tool of the country, its ten latest studies (all of them when
    it has fewer) and the countries of their authors."""
    d = client.get("/countries/KE").json()
    assert len(d["tools"]) == d["n_tools"] and len(d["studies"]) == 10 < d["n_studies"]
    few = min((c for c in client.get("/countries").json() if c["n_studies"]), key=lambda c: c["n_studies"])
    assert few["n_studies"] <= 10 and len(client.get(f"/countries/{few['iso_code']}").json()["studies"]) == few["n_studies"]
    counts = [t["studies"] for t in d["tools"]]
    assert counts == sorted(counts, reverse=True)
    assert {r["group"] for r in d["origin_map"]} == {"africa", "outside"}
    assert all(r["n"] <= d["n_studies"] for r in d["origin_map"])


def test_tool_detail_lists_the_latest_studies_and_counts_them_all(client):
    d = client.get("/tools/HOMER").json()
    total = client.get("/studies", params={"tool": "HOMER"}).json()["total"]
    assert d["n_studies"] == total and total > 10
    assert len(d["studies"]) == 10
    years = [s["year"] for s in d["studies"]]
    assert years == sorted(years, reverse=True)


def test_tool_name_with_a_slash(client):
    r = client.get("/tools/PSS%2FE")
    assert r.status_code == 200 and r.json()["tool_name"] == "PSS/E"
    assert client.get("/tools/No such tool").status_code == 404


def test_overview_gives_the_leadership_of_whole_system_studies(client):
    o = client.get("/stats/overview").json()
    assert o["origin_full"]["african_led_pct"] == o["african_led_full_pct"]
    assert o["origin_full"]["assessed"] < o["origin"]["assessed"]
