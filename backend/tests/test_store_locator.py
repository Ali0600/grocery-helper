"""Tests for the OSM nearby-store locator. The selection logic is pure and runs
against a saved, hand-crafted Overpass fixture so we never hit the live API."""
import json
import os

from app.services import store_locator as sl
from app.services.store_locator import (
    ALL_OSM_TAGS,
    _chain_for,
    _haversine,
    _overpass_query,
    _select_nearest,
    nearby_stores,
)

FIXTURE = os.path.join(os.path.dirname(__file__), "fixtures", "overpass_stores.json")
CENTER = (52.5, 13.4)  # the fixture's coords are laid out relative to this


def _elements():
    with open(FIXTURE, encoding="utf-8") as f:
        return json.load(f)["elements"]


def _stores():
    return _select_nearest(_elements(), *CENTER)


def test_one_entry_per_known_chain():
    chains = sorted(s.chain for s in _stores())
    # The fixture's E center carries brand="EDEKA" + a hyphenated name — the two real
    # OSM patterns that used to misclassify — and must surface as its own chain row.
    # dm/Rossmann are `shop=chemist`, the drugstore vertical's tag.
    assert chains == [
        "aldi", "dm", "edeka", "edeka_center", "kaufland",
        "lidl", "netto", "penny", "rewe", "rossmann",
    ]


def test_drugstores_are_found_and_rossmann_is_active():
    by_chain = {s.chain: s for s in _stores()}
    assert by_chain["rossmann"].label == "Rossmann"
    assert by_chain["rossmann"].active is True  # we scrape its weekly flyer
    # dm became active when its Ausverkauf (clearance) feed landed. Its meinprospekt
    # *flyer* is still permanently empty — the deals come from the product-search API.
    assert by_chain["dm"].active is True


def test_overpass_query_default_is_unchanged_but_tags_are_selectable():
    """The default MUST reproduce the pre-drugstore query byte-for-byte: every existing
    caller and cached area depends on it. Only an explicit `tags` changes the shape."""
    assert _overpass_query(52.52, 13.4, 2500) == (
        "[out:json][timeout:25];"
        '(node["shop"="supermarket"](around:2500,52.52,13.4);'
        'way["shop"="supermarket"](around:2500,52.52,13.4););'
        "out center tags;"
    )
    chemist = _overpass_query(52.52, 13.4, 2500, ("shop=chemist",))
    assert '"shop"="chemist"' in chemist and "supermarket" not in chemist


def test_all_osm_tags_covers_every_vertical():
    # Without the chemist clause the live query returns ZERO drugstore elements, so the
    # directory would silently never list one no matter what CHAINS says.
    assert set(ALL_OSM_TAGS) == {"shop=supermarket", "shop=chemist"}
    both = _overpass_query(52.52, 13.4, 2500, ALL_OSM_TAGS)
    assert '"shop"="supermarket"' in both and '"shop"="chemist"' in both


def test_excludes_non_allowlisted_markets():
    names = " ".join(s.name.lower() for s in _stores())
    assert "denns" not in names and "go asia" not in names  # bio / local markets dropped


def test_picks_nearest_branch_of_a_chain():
    edeka = next(s for s in _stores() if s.chain == "edeka")
    assert edeka.distance_m < 500  # the ~130m branch, not the ~1.3km "EDEKA Far"
    assert edeka.address and "Hauptstraße 10" in edeka.address


def test_brand_alias_normalization():
    by = {s.chain: s for s in _stores()}
    assert by["aldi"].label == "Aldi"      # from OSM brand "Aldi Nord"
    assert by["netto"].chain == "netto"    # from "Netto Marken-Discount"


def test_store_without_address_is_still_listed():
    rewe = next(s for s in _stores() if s.chain == "rewe")  # "REWE City", no addr tags
    assert rewe.address is None
    assert rewe.active is True


def test_active_flags():
    by = {s.chain: s for s in _stores()}
    assert by["lidl"].active and by["rewe"].active and by["edeka"].active
    assert by["aldi"].active  # scraped since the Nord/SÜD division routing landed
    assert by["penny"].active  # scraped since the 6th-chain rollout (2026-08-11)
    assert not by["kaufland"].active  # not scraped yet — over the 2000 serve cap


def test_way_element_parsed_via_center():
    kaufland = next(s for s in _stores() if s.chain == "kaufland")
    assert kaufland.lat and kaufland.lng  # came from the way's `center`, not lat/lon


def test_result_sorted_by_distance():
    dists = [s.distance_m for s in _stores()]
    assert dists == sorted(dists)


def test_haversine_metres():
    # 0.001 degrees of latitude is ~111 m anywhere.
    assert 100 < _haversine(52.5, 13.4, 52.501, 13.4) < 125


def test_chain_for_aliases_and_misses():
    assert _chain_for("Aldi Süd", None) == "aldi"
    assert _chain_for("Netto Marken-Discount", None) == "netto"
    assert _chain_for(None, "REWE City") == "rewe"   # falls back to name when no brand
    assert _chain_for("Denns BioMarkt", None) is None
    assert _chain_for(None, "Go Asia") is None


def test_chain_for_ecenter_vs_edeka():
    # E center's specific prefixes win (it's listed before "edeka"); a plain EDEKA
    # brand doesn't start with them, so it still classifies as edeka.
    assert _chain_for("E center", None) == "edeka_center"
    assert _chain_for("EDEKA Center", None) == "edeka_center"
    assert _chain_for("EDEKA", None) == "edeka"
    assert _chain_for(None, "Edeka Wolff") == "edeka"


def test_chain_for_ecenter_real_osm_variants():
    # Hyphenated spellings are common in OSM and must not fall through to edeka/None.
    assert _chain_for("E-Center", None) == "edeka_center"
    assert _chain_for("EDEKA-Center", None) == "edeka_center"
    assert _chain_for(None, "E-center Musterstadt") == "edeka_center"
    # The critical masking case: an E center carrying the parent brand tag. The chain
    # loop runs outermost, so edeka_center's prefixes see the NAME before the generic
    # "edeka" prefix can swallow the BRAND.
    assert _chain_for("EDEKA", "E center Musterstadt") == "edeka_center"
    assert _chain_for("EDEKA", "E-Center am Park") == "edeka_center"
    # ...while a regular EDEKA with the same brand tag stays edeka.
    assert _chain_for("EDEKA", "EDEKA Wolff") == "edeka"


def test_returns_empty_when_all_mirrors_fail(monkeypatch):
    monkeypatch.setattr(sl, "_fetch_overpass", lambda query, client: None)
    # Uncached coords + an injected (unused) client so no real network happens.
    assert nearby_stores(1.234, 5.678, client=object()) == []


# --- "Change branch" picker: list every branch of a chain ---------------------


def test_all_branches_keeps_every_store_sorted_by_distance():
    branches = sl._all_branches(_elements(), *CENTER)
    edeka = [s for s in branches if s.chain == "edeka"]
    assert len(edeka) == 2  # the ~130 m branch AND "EDEKA Far" (nearest-scan keeps 1)
    dists = [s.distance_m for s in branches]
    assert dists == sorted(dists)


def test_all_branches_dedupes_one_store_mapped_as_node_and_way():
    els = _elements()
    near = min(
        (e for e in els if _chain_for((e.get("tags") or {}).get("brand"),
                                      (e.get("tags") or {}).get("name")) == "edeka"),
        key=lambda e: _haversine(*CENTER, e["lat"], e["lon"]),
    )
    # The same store re-mapped as a building way (center at the same coords/tags).
    dup = {"type": "way", "center": {"lat": near["lat"], "lon": near["lon"]}, "tags": near["tags"]}
    edeka = [s for s in sl._all_branches(els + [dup], *CENTER) if s.chain == "edeka"]
    assert len(edeka) == 2  # the dup collapses; still just the near branch + "Far"


def test_chain_branches_filters_to_one_chain_and_limits(monkeypatch):
    monkeypatch.setattr(sl, "_fetch_overpass", lambda query, client: _elements())
    sl._BRANCH_CACHE.clear()
    res = sl.chain_branches("edeka", *CENTER, client=object())
    assert res and all(s.chain == "edeka" for s in res)
    assert [s.distance_m for s in res] == sorted(s.distance_m for s in res)
    assert len(res) == 2
    one = sl.chain_branches("edeka", *CENTER, limit=1, client=object())
    assert len(one) == 1 and one[0].distance_m == res[0].distance_m  # nearest kept


def test_chain_branches_unknown_chain_is_empty():
    assert sl.chain_branches("denns", *CENTER, client=object()) == []


# --- PLZ centroid geocoding (picker centre) — no live API --------------------


class _FakeResp:
    def __init__(self, data):
        self._data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self._data


class _FakeClient:
    def __init__(self, data):
        self._data = data
        self.calls = 0

    def get(self, url, params=None):
        self.calls += 1
        return _FakeResp(self._data)

    def close(self):
        pass


def test_plz_centroid_parses_and_caches():
    sl._PLZ_CACHE.clear()
    # Synthetic coordinates: the test is about parsing and caching, not about where 10115 is.
    fc = _FakeClient([{"lat": "50.12345", "lon": "10.54321"}])
    assert sl.plz_centroid("10115", client=fc) == (50.12345, 10.54321)
    assert fc.calls == 1
    # second lookup is served from cache (no request), even with a would-be-empty client
    assert sl.plz_centroid("10115", client=_FakeClient([])) == (50.12345, 10.54321)


def test_plz_centroid_empty_or_bad_is_none():
    sl._PLZ_CACHE.clear()
    assert sl.plz_centroid("99999", client=_FakeClient([])) is None
    assert sl.plz_centroid("00000", client=_FakeClient([{"lat": "x", "lon": "y"}])) is None


# --- ALDI Nord/SÜD division detection -------------------------------------------------
# ALDI is two independent companies with disjoint territories, and BOTH meinprospekt
# publishers are national (they serve the identical brochure to Berlin and Munich), so the
# feed can't say which one applies. OSM's per-branch tags are the routing signal.

def _aldi_el(lat, lng, **tags):
    return {"type": "node", "lat": lat, "lon": lng, "tags": {"shop": "supermarket", **tags}}


def test_division_for_reads_brand_name_or_operator():
    assert sl._division_for({"brand": "Aldi Nord"}) == "nord"
    assert sl._division_for({"brand": "ALDI SÜD"}) == "sued"
    assert sl._division_for({"name": "ALDI Süd Musterstadt"}) == "sued"
    assert sl._division_for({"operator": "ALDI-Nord"}) == "nord"       # hyphenated variant
    assert sl._division_for({"brand": "Aldi Sued"}) == "sued"          # umlaut-less variant
    # Berlin tags 23 branches a bare "Aldi" with no division — not a signal, not a guess.
    assert sl._division_for({"name": "Aldi"}) is None
    assert sl._division_for({"brand": "Lidl"}) is None


def test_aldi_division_uses_the_nearest_division_tagged_branch(monkeypatch):
    """A signal-less "Aldi" nearer than a tagged one must be skipped, not give up — and the
    nearest *tagged* branch wins (the honest answer at the territory border)."""
    sl._DIVISION_CACHE.clear()
    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: [
        _aldi_el(52.5001, 13.4001, name="Aldi"),                       # nearest, no division
        _aldi_el(52.502, 13.402, brand="Aldi Nord", name="ALDI"),      # nearest tagged
        _aldi_el(52.52, 13.42, brand="Aldi Süd", name="ALDI SÜD"),     # farther
    ])
    assert sl.aldi_division(*CENTER, client=object()) == "nord"


def test_aldi_division_picks_sued_where_sued_operates(monkeypatch):
    sl._DIVISION_CACHE.clear()
    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: [
        _aldi_el(48.14, 11.58, brand="Aldi Süd", name="Aldi Süd"),
    ])
    assert sl.aldi_division(48.1372, 11.5755, client=object()) == "sued"


def test_aldi_division_is_none_when_no_aldi_nearby(monkeypatch):
    sl._DIVISION_CACHE.clear()
    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: [
        _aldi_el(52.5001, 13.4001, brand="Lidl", name="Lidl"),
    ])
    assert sl.aldi_division(*CENTER, client=object()) is None


def test_aldi_division_never_caches_a_failure(monkeypatch):
    """A transient Overpass outage must not pin "undetermined" for the whole 24h TTL —
    otherwise one blip silently drops ALDI from every scrape for a day."""
    sl._DIVISION_CACHE.clear()
    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: None)  # all mirrors down
    assert sl.aldi_division(*CENTER, client=object()) is None
    assert sl._DIVISION_CACHE == {}

    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: [
        _aldi_el(52.501, 13.401, brand="Aldi Nord"),
    ])
    assert sl.aldi_division(*CENTER, client=object()) == "nord"  # recovers on the next run


def test_aldi_division_caches_a_resolved_answer(monkeypatch):
    sl._DIVISION_CACHE.clear()
    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: [
        _aldi_el(52.501, 13.401, brand="Aldi Nord"),
    ])
    assert sl.aldi_division(*CENTER, client=object()) == "nord"
    monkeypatch.setattr(sl, "_fetch_overpass", lambda q, c: 1 / 0)  # must not be called again
    assert sl.aldi_division(*CENTER, client=object()) == "nord"


def test_aldi_is_an_active_chain():
    """We scrape ALDI now, so the Stores directory must mark it active rather than a
    "deals coming soon" placeholder."""
    assert "aldi" in sl.ACTIVE_CHAINS
    aldi = next(s for s in _stores() if s.chain == "aldi")
    assert aldi.active is True


def test_aldi_query_asks_only_for_aldi_branches():
    """The generic every-supermarket query 504s at this radius on the public instances
    (measured 3/3), which silently skipped ALDI on every prod scrape. Keep it targeted."""
    q = sl._aldi_query(52.5, 13.4, 6000)
    assert '"brand"~"aldi",i' in q and '"operator"~"aldi",i' in q
    assert "node[" in q and "way[" in q
    # Regexing `name` as well pushed the query back into a server-side timeout.
    assert '"name"~' not in q
    # ...and it must not degrade into the broad scan again.
    assert q != sl._overpass_query(52.5, 13.4, 6000)


def test_aldi_division_uses_the_targeted_query(monkeypatch):
    seen = {}
    def fake(query, client):
        seen["q"] = query
        return [_aldi_el(52.501, 13.401, brand="Aldi Nord")]
    sl._DIVISION_CACHE.clear()
    monkeypatch.setattr(sl, "_fetch_overpass", fake)
    assert sl.aldi_division(*CENTER, client=object()) == "nord"
    assert '"brand"~"aldi",i' in seen["q"]


class _FakeResp:
    def __init__(self, payload):
        self._payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self._payload


def test_fetch_overpass_treats_a_remark_as_a_mirror_failure():
    """Overpass answers a died query with 200 + [] + a remark. Returning that as data
    cached "no stores here" for 24h — a failure must fail over, not be believed."""
    calls = []

    class Client:
        def post(self, url, data):
            calls.append(url)
            if len(calls) == 1:  # first mirror's query dies server-side
                return _FakeResp({"elements": [], "remark": "runtime error: Query timed out"})
            return _FakeResp({"elements": [{"type": "node", "id": 1}]})

    out = sl._fetch_overpass("q", Client())
    assert out == [{"type": "node", "id": 1}]  # fell over to the healthy mirror
    assert len(calls) == 2


def test_fetch_overpass_still_returns_a_genuinely_empty_area():
    """No remark + no elements = the area really has no stores; that IS a valid result."""
    class Client:
        def post(self, url, data):
            return _FakeResp({"elements": []})

    assert sl._fetch_overpass("q", Client()) == []


def test_fetch_overpass_is_none_when_every_mirror_remarks():
    class Client:
        def post(self, url, data):
            return _FakeResp({"elements": [], "remark": "runtime error"})

    assert sl._fetch_overpass("q", Client()) is None  # -> caller skips + never caches
