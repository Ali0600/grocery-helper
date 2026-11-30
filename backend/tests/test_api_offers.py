"""HTTP-level tests for the offers API (filters/sort/limit, payload, admin guards,
scrape throttle) via TestClient with an in-memory DB. The TestClient is used WITHOUT a
`with` block on purpose: lifespan (migrations + boot scrape) must not run in tests."""
import json
import time
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.pool import StaticPool

from app import categories
from app.api import offers as offers_api
from app.core.config import settings
from app.db import get_session
from app.dedup import _key, dedup_offers
from app.main import app
from app.models import Base, FlyerPage, Offer, Store
from app.throttle import RateLimiter
from app.validity import berlin_today
from app.verticals import DRINK_CATEGORIES, VERTICALS

TODAY = berlin_today()


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = Session(bind=engine)
    _seed(session)

    app.dependency_overrides[get_session] = lambda: session
    # Isolate the scrape throttle's module state per test.
    offers_api._last_scrape_at.clear()
    offers_api._last_any_scrape = None
    c = TestClient(app)
    # A few tests need to compute a reference set straight from the DB rather than
    # restating what `_seed` put there — a test that hardcodes the fixture's contents
    # stops covering any row added to it later.
    c.db = session
    yield c
    app.dependency_overrides.clear()
    session.close()


def _seed(session: Session) -> None:
    lidl = Store(chain="lidl", name="Lidl 10115", plz="10115")
    edeka = Store(chain="edeka", name="Edeka 10115", plz="10115")
    far = Store(chain="rewe", name="REWE 99999", plz="99999")
    # A drugstore-vertical store in the same PLZ, so the `vertical` filter has something to
    # separate. Kept out of every other test's expectations: it's `household`, `flyer`, and
    # carries no discount, so the category/source/min_discount assertions above are unmoved.
    rossmann = Store(chain="rossmann", name="Rossmann 10115", plz="10115")
    session.add_all([lidl, edeka, far, rossmann])
    session.flush()

    def o(store, ext, name, price, **kw):
        kw.setdefault("category", "fruits")
        kw.setdefault("source", "flyer")
        kw.setdefault("valid_to", TODAY + timedelta(days=3))
        return Offer(store_id=store.id, external_id=ext, name=name, price_cents=price, **kw)

    session.add_all(
        [
            o(lidl, "a", "Avocado", 149, discount_pct=40.0,
              raw_payload=json.dumps({"id": "a", "brand": {"name": "Bio"}})),
            o(lidl, "b", "Banane", 99, discount_pct=10.0),
            o(lidl, "c", "Coupon Kaffee", 499, source="coupon", category="coffee"),
            o(edeka, "d", "Dorade", 799, category="fish"),
            o(edeka, "e", "Expired Erdbeeren", 199, valid_to=TODAY - timedelta(days=1)),
            o(edeka, "f", "Forever Feta", 189, valid_to=None, category="cheese"),
            o(far, "g", "Gouda (andere PLZ)", 299, category="cheese"),
            o(rossmann, "h", "Schauma Shampoo", 159, category="household"),
            # Two drinks on GROCERY chains: the Drinks vertical is carved out of the same
            # six supermarkets by category, so these are the rows that tell a chain filter
            # apart from a category one. Both are invisible to every assertion above,
            # because omitting `vertical` now means grocery-without-drinks.
            o(lidl, "i", "Cola", 99, category="soft_drinks"),
            o(edeka, "j", "Pils", 599, category="alcoholic"),
        ]
    )

    # Flyer page scans. Lidl gets TWO brochures — a 3-page weekly and a 1-page supplement,
    # added in a deliberately jumbled order so a test that passes can only be reading the
    # ordering rule, not the insertion order. Edeka's are all expired; the far-PLZ REWE's
    # are current, so the plz filter has something to exclude.
    def page(store, brochure, number, url, valid_to=TODAY + timedelta(days=3),
             valid_from=TODAY):
        return FlyerPage(store_id=store.id, brochure_id=brochure, page_number=number,
                         image_url=url, valid_from=valid_from, valid_to=valid_to)

    session.add_all([
        page(lidl, "supplement", 0, "supp-p0.jpg"),
        page(lidl, "weekly", 2, "weekly-p2.jpg"),
        page(lidl, "weekly", 0, "weekly-p0.jpg"),
        page(lidl, "weekly", 1, "weekly-p1.jpg"),
        page(edeka, "old", 0, "last-week.jpg", valid_to=TODAY - timedelta(days=1)),
        page(far, "weekly", 0, "far-p0.jpg"),
        page(rossmann, "weekly", 0, "rossmann-p0.jpg"),
    ])
    session.commit()


# --------------------------------------------------------------------------- #
# GET /api/offers — filters, sort, limit, validity
# --------------------------------------------------------------------------- #
def test_filters_by_plz_chain_category_source(client):
    names = lambda r: [o["name"] for o in r.json()]  # noqa: E731

    all_10115 = client.get("/api/offers?plz=10115&limit=100")
    assert "Gouda (andere PLZ)" not in names(all_10115)

    only_lidl = client.get("/api/offers?chain=lidl&limit=100")
    assert set(o["chain"] for o in only_lidl.json()) == {"lidl"}

    fish = client.get("/api/offers?category=fish&limit=100")
    assert names(fish) == ["Dorade"]

    coupons = client.get("/api/offers?source=coupon&limit=100")
    assert names(coupons) == ["Coupon Kaffee"]

    discounted = client.get("/api/offers?min_discount=20&limit=100")
    assert names(discounted) == ["Avocado"]


def test_validity_filter_drops_expired_keeps_null(client):
    names = [o["name"] for o in client.get("/api/offers?limit=100").json()]
    assert "Expired Erdbeeren" not in names
    assert "Forever Feta" in names  # null valid_to = no window -> kept


def test_sort_orders(client):
    by_discount = [o["name"] for o in client.get("/api/offers?sort=discount&limit=100").json()]
    assert by_discount.index("Avocado") < by_discount.index("Banane")  # 40% before 10%

    prices = [o["price_cents"] for o in client.get("/api/offers?sort=price&limit=100").json()]
    assert prices == sorted(prices)


def test_limit_truncates(client):
    assert len(client.get("/api/offers?limit=2").json()) == 2


def test_serializer_carries_store_fields(client):
    offer = client.get("/api/offers?chain=lidl&limit=1").json()[0]
    assert offer["chain"] == "lidl" and offer["store_name"] == "Lidl 10115"


# --------------------------------------------------------------------------- #
# `vertical` — the grocery / drinks / drugstore split
# --------------------------------------------------------------------------- #
def test_vertical_scopes_offers_to_its_chains(client):
    chains = lambda r: {o["chain"] for o in r.json()}  # noqa: E731

    grocery = client.get("/api/offers?vertical=grocery&limit=100")
    assert "rossmann" not in chains(grocery)
    assert {"lidl", "edeka"} <= chains(grocery)

    drugstore = client.get("/api/offers?vertical=drugstore&limit=100")
    assert chains(drugstore) == {"rossmann"}
    assert [o["name"] for o in drugstore.json()] == ["Schauma Shampoo"]


def test_vertical_omitted_defaults_to_grocery(client):
    """Omitting the param means GROCERY, not "every chain".

    Only app builds older than the vertical release omit it, and they predate Drugstore
    entirely — no home screen, no drugstore chips, no way to reach that section. Serving
    them drugstore rows mixed into a grocery list was both wrong for them and, once dm
    landed (all chains = 2127), over the 2000 cap, which truncates silently.
    """
    chains = {o["chain"] for o in client.get("/api/offers?limit=2000").json()}
    assert {"lidl", "edeka", "rewe"} <= chains
    assert "rossmann" not in chains
    assert "dm" not in chains


def test_omitted_vertical_scopes_categories_the_same_way_as_offers(client):
    """The chips must not advertise a vertical the list won't serve. Both endpoints route
    through one `_scoped`, so this pins that they can't drift apart."""
    listed = {o["category"] for o in client.get("/api/offers?limit=2000").json()}
    chips = {c["category"] for c in client.get("/api/categories").json()}
    assert chips <= listed


def test_unknown_vertical_is_rejected_not_ignored(client):
    """A typo must 422, never fall through to "no filter" — a bad value that silently widens
    the query is a filter that reports success while evaluating nothing."""
    assert client.get("/api/offers?vertical=grocerry&limit=100").status_code == 422
    assert client.get("/api/categories?vertical=pharmacy").status_code == 422


def test_categories_take_the_same_vertical_scope(client):
    """The chips must describe the list they filter, or they promise offers that aren't there."""
    grocery = {c["category"] for c in client.get("/api/categories?vertical=grocery").json()}
    assert "household" not in grocery  # the only household offer is Rossmann's
    assert {"fruits", "fish"} <= grocery

    drugstore = client.get("/api/categories?vertical=drugstore").json()
    assert [(c["category"], c["count"]) for c in drugstore] == [("household", 1)]


@pytest.mark.parametrize("vertical", sorted(VERTICALS))
def test_bulk_prefetch_endpoints_honour_vertical(client, vertical):
    """Both promise to mirror /api/offers so their ids line up with the list; if they ignored
    `vertical` a drugstore session would also pull every grocery payload.

    Parametrized over every vertical rather than pinning one: the bulk endpoints get the
    scope from the same `_scoped` as the list, and a section added later must inherit that
    promise without anyone remembering to add a case here.
    """
    listed = {
        str(o["id"])
        for o in client.get(f"/api/offers?vertical={vertical}&limit=2000").json()
    }
    assert listed, "a vertical with no seeded offers can't prove anything"
    payloads = client.get(f"/api/offers/payloads?vertical={vertical}").json()
    traces = client.get(f"/api/offers/category-traces?vertical={vertical}").json()
    assert set(payloads) == listed
    assert set(traces) == listed


# --------------------------------------------------------------------------- #
# Drinks — a vertical scoped by CATEGORY, over the grocery chains
# --------------------------------------------------------------------------- #
def test_drinks_serves_the_drink_categories_from_the_grocery_chains(client):
    rows = client.get("/api/offers?vertical=drinks&limit=2000").json()
    assert sorted(o["name"] for o in rows) == ["Cola", "Pils"]
    # Not a chain of its own: these come from the same supermarkets as the food.
    assert {o["chain"] for o in rows} == {"lidl", "edeka"}


def test_grocery_no_longer_serves_drinks(client):
    """The user's actual request: drinks out of the food list."""
    cats = {o["category"] for o in client.get("/api/offers?vertical=grocery&limit=2000").json()}
    assert not (cats & DRINK_CATEGORIES)
    assert {"fruits", "fish", "cheese"} <= cats  # the food is all still there


def test_grocery_and_drinks_PARTITION_the_grocery_chains(client):
    """The invariant the whole design rests on: every row a grocery chain serves lands in
    exactly one of the two sections. A row that fell out of both (excluded twice) and one
    that appears in both (excluded from neither) are distinct failures, and both are
    silent in production — so they get separate assertions.

    Coverage is stated over the **dedup key**, not the id, because dedup runs per query
    and after the category filter: two rows sharing (store, name, price) collapse to one,
    so an id can legitimately vanish while the product is still served. The key is what
    the user sees. Ids still carry the disjointness half — an offer has one category.
    """
    rows = lambda v: client.get(f"/api/offers?vertical={v}&limit=2000").json()  # noqa: E731
    grocery, drinks = rows("grocery"), rows("drinks")
    assert {o["id"] for o in grocery} & {o["id"] for o in drinks} == set()

    # Built from the DB, not from `_seed`'s literals: a test that restates its fixture
    # stops covering any row added to that fixture later.
    stored = client.db.scalars(
        select(Offer)
        .options(selectinload(Offer.store))
        .join(Store)
        .where(
            Store.chain.in_(VERTICALS["grocery"].chains),
            (Offer.valid_to.is_(None)) | (Offer.valid_to >= TODAY),
        )
    ).all()
    assert stored, "no grocery-chain offers seeded"
    by_id = {o.id: o for o in stored}
    served_keys = {_key(by_id[o["id"]]) for o in grocery + drinks}
    assert served_keys == {_key(o) for o in dedup_offers(stored)}


def test_drink_chips_and_grocery_chips_are_disjoint(client):
    """Chips are derived from the same query as the list, so this can only break if
    `_scoped` stops being the single choke point."""
    chips = lambda v: {  # noqa: E731
        c["category"] for c in client.get(f"/api/categories?vertical={v}").json()
    }
    assert chips("drinks") == {"soft_drinks", "alcoholic"}
    assert not (chips("grocery") & DRINK_CATEGORIES)


# --------------------------------------------------------------------------- #
# GET /api/offers/{id}/payload
# --------------------------------------------------------------------------- #
def test_payload_roundtrip_null_and_404(client):
    rows = client.get("/api/offers?limit=100").json()
    with_payload = next(o for o in rows if o["name"] == "Avocado")
    without = next(o for o in rows if o["name"] == "Banane")

    ok = client.get(f"/api/offers/{with_payload['id']}/payload").json()
    assert ok["payload"] == {"id": "a", "brand": {"name": "Bio"}}
    assert client.get(f"/api/offers/{without['id']}/payload").json()["payload"] is None
    assert client.get("/api/offers/999999/payload").status_code == 404


def test_bulk_payloads_keyed_by_id_scoped_to_plz(client):
    rows = client.get("/api/offers?plz=10115&limit=100").json()
    by_id = client.get("/api/offers/payloads?plz=10115").json()
    # One entry per served (deduped) offer, keyed by id — so the app can look up any
    # offer it's showing; the other-PLZ offer is excluded (same scoping as the list).
    assert set(by_id.keys()) == {str(o["id"]) for o in rows}
    avocado = next(o for o in rows if o["name"] == "Avocado")
    banane = next(o for o in rows if o["name"] == "Banane")
    assert by_id[str(avocado["id"])] == {"id": "a", "brand": {"name": "Bio"}}
    assert by_id[str(banane["id"])] is None  # present, but captured as null


# --------------------------------------------------------------------------- #
# GET /api/offers/{id}/category-trace  +  /api/offers/category-traces
# --------------------------------------------------------------------------- #
def test_category_trace_reports_the_deciding_rule_and_the_stored_category(client):
    rows = client.get("/api/offers?limit=100").json()
    avocado = next(o for o in rows if o["name"] == "Avocado")

    body = client.get(f"/api/offers/{avocado['id']}/category-trace").json()
    assert body["stored_category"] == avocado["category"]
    assert body["computed_category"] == body["trace"]["category"]
    # Every layer is reported, in order — the skipped ones are the point, not noise.
    assert [s["layer"] for s in body["trace"]["layers"]] == [
        "0", "1", "2", "2b", "3", "4", "5", "6", "7"
    ]
    # "the first decided layer IS the answer" holds only while nothing overrode the walk.
    # A post-layer redirect (preserved produce -> pantry) breaks that inference, so assert the
    # precondition rather than leaving this quietly asserting a general rule it isn't.
    assert body["trace"].get("redirect") is None
    winner = next(s for s in body["trace"]["layers"] if s["status"] == "decided")
    assert winner["slug"] == body["computed_category"]
    assert client.get("/api/offers/999999/category-trace").status_code == 404


def test_category_trace_flags_a_row_whose_stored_category_is_stale(client, monkeypatch):
    """A category is persisted at scrape time, so the rules can move underneath a row.
    `stale` has to say so — otherwise the trace explains a category the app isn't showing."""
    rows = client.get("/api/offers?limit=100").json()
    avocado = next(o for o in rows if o["name"] == "Avocado")
    assert client.get(f"/api/offers/{avocado['id']}/category-trace").json()["stale"] is False

    monkeypatch.setattr(categories, "_RULES", [("household", ["avocado"])])
    body = client.get(f"/api/offers/{avocado['id']}/category-trace").json()
    assert body["stored_category"] == "fruits" and body["computed_category"] == "household"
    assert body["stale"] is True


def test_category_trace_exposes_the_path_that_offerout_hides(client):
    """`category_path` drives layers 1 and 3 but isn't in OfferOut — the trace is the only
    way to see it, so "this offer has no path" stops being a guess."""
    rows = client.get("/api/offers?limit=100").json()
    avocado = next(o for o in rows if o["name"] == "Avocado")
    assert "category_path" not in avocado  # still absent from the list payload
    inputs = client.get(f"/api/offers/{avocado['id']}/category-trace").json()["trace"]["inputs"]
    assert inputs["text"] == " avocado  "  # the REAL padded haystack, space guards visible


def test_bulk_category_traces_keyed_by_id_scoped_to_plz_and_null_free(client):
    rows = client.get("/api/offers?plz=10115&limit=100").json()
    by_id = client.get("/api/offers/category-traces?plz=10115").json()
    # Same dedup + validity scoping as /api/offers, so the ids line up with the list.
    assert set(by_id.keys()) == {str(o["id"]) for o in rows}
    avocado = next(o for o in rows if o["name"] == "Avocado")
    entry = by_id[str(avocado["id"])]
    assert entry["computed_category"] == avocado["category"]
    assert [s["layer"] for s in entry["trace"]["layers"]] == [
        "0", "1", "2", "2b", "3", "4", "5", "6", "7"
    ]
    # Nulls are stripped in the bulk form — with them it is several MB over a real PLZ.
    assert all(v is not None for s in entry["trace"]["layers"] for v in s.values())


# --------------------------------------------------------------------------- #
# Admin guard on /api/reset + /api/recategorize
# --------------------------------------------------------------------------- #
def test_reset_open_when_no_token_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_token", "")
    monkeypatch.setattr("app.scrapers.run.run_scrapers", lambda s, p: 0)
    assert client.post("/api/reset?plz=10115").status_code == 200


def test_reset_guarded_when_token_set(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_token", "s3cret")
    monkeypatch.setattr("app.scrapers.run.run_scrapers", lambda s, p: 0)

    assert client.post("/api/reset?plz=10115").status_code == 403
    assert client.post("/api/reset?plz=10115", headers={"X-Admin-Token": "wrong"}).status_code == 403

    ok = client.post("/api/reset?plz=10115", headers={"X-Admin-Token": "s3cret"})
    assert ok.status_code == 200
    assert ok.json()["deleted"] > 0

    # Deprecated query-param fallback still accepted (pre-header app builds).
    assert client.post("/api/reset?plz=10115&token=s3cret").status_code == 200


def test_recategorize_guarded_when_token_set(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_token", "s3cret")
    assert client.post("/api/recategorize").status_code == 403
    ok = client.post("/api/recategorize", headers={"X-Admin-Token": "s3cret"})
    assert ok.status_code == 200 and "recategorized" in ok.json()


# --------------------------------------------------------------------------- #
# Scrape throttle
# --------------------------------------------------------------------------- #
def _fake_scrapers(monkeypatch) -> list:
    calls: list = []
    monkeypatch.setattr("app.scrapers.run.run_scrapers", lambda s, p: calls.append(p) or 5)
    return calls


def _global_gap_elapsed() -> None:
    """Move the last accepted scrape back past the global gap (module state the fixture
    already resets), leaving every per-PLZ cooldown where it is."""
    offers_api._last_any_scrape = time.monotonic() - offers_api._SCRAPE_MIN_GAP_S - 1


def test_scrape_cooldown_applies_only_to_a_plz_with_rows(client, monkeypatch):
    calls = _fake_scrapers(monkeypatch)

    # 10115 already has offers: the first scrape runs; once the global gap has passed it is
    # still inside its own cooldown, so it is skipped.
    first = client.post("/api/scrape?plz=10115").json()
    assert first["scraped"] == 5 and calls == ["10115"]
    _global_gap_elapsed()
    second = client.post("/api/scrape?plz=10115").json()
    assert second["skipped"] is True and second["scraped"] == 0 and calls == ["10115"]

    # 10117 has no rows, so it has no cooldown: past the gap it scrapes, and again past the
    # next gap (the faked scraper writes nothing, so it still has no rows).
    _global_gap_elapsed()
    third = client.post("/api/scrape?plz=10117").json()
    assert "skipped" not in third and calls == ["10115", "10117"]
    _global_gap_elapsed()
    fourth = client.post("/api/scrape?plz=10117").json()
    assert "skipped" not in fourth and calls == ["10115", "10117", "10117"]


def test_scrape_global_gap_applies_to_a_never_seen_plz(client, monkeypatch):
    """The global gap bounds EVERY scrape, including one for a PLZ with no rows yet."""
    calls = _fake_scrapers(monkeypatch)

    assert client.post("/api/scrape?plz=10115").json()["scraped"] == 5
    cold = client.post("/api/scrape?plz=10117").json()
    assert cold["skipped"] is True and cold["scraped"] == 0 and cold["plz"] == "10117"
    assert calls == ["10115"]

    # The gap is the only thing that held it: once it passes, the same PLZ scrapes.
    _global_gap_elapsed()
    assert "skipped" not in client.post("/api/scrape?plz=10117").json()
    assert calls == ["10115", "10117"]


def test_scrape_global_gap_also_holds_a_plz_with_rows_past_its_cooldown(client, monkeypatch):
    """A PLZ with offers whose own cooldown has passed is still held by the global gap."""
    calls = _fake_scrapers(monkeypatch)

    assert client.post("/api/scrape?plz=10115").json()["scraped"] == 5
    # Its per-PLZ cooldown has passed; the last accepted scrape is still inside the gap.
    offers_api._last_scrape_at["10115"] = time.monotonic() - offers_api._SCRAPE_COOLDOWN_S - 1
    offers_api._last_any_scrape = time.monotonic()

    held = client.post("/api/scrape?plz=10115").json()
    assert held["skipped"] is True and held["scraped"] == 0
    assert calls == ["10115"]


def test_a_refused_scrape_does_not_move_the_throttle_clocks(client, monkeypatch):
    """Only an accepted scrape records a time. A refused one leaves both clocks where they
    were, so refused requests cannot keep the gap or a PLZ's cooldown from running out."""
    calls = _fake_scrapers(monkeypatch)

    assert client.post("/api/scrape?plz=10115").json()["scraped"] == 5
    last_any = offers_api._last_any_scrape
    last_plz = dict(offers_api._last_scrape_at)

    for plz in ("10115", "10117"):  # held by the cooldown + gap, and by the gap alone
        assert client.post(f"/api/scrape?plz={plz}").json()["skipped"] is True

    assert calls == ["10115"]
    assert offers_api._last_any_scrape == last_any
    assert offers_api._last_scrape_at == last_plz


@pytest.mark.parametrize("query", ["", "?plz="])
def test_scrape_cold_start_maps_an_empty_plz_to_the_default(client, monkeypatch, query):
    """The app's cold-start path: no PLZ (or an empty one) means the default PLZ, and the
    first scrape after boot is never throttled — even for a PLZ with no rows yet."""
    calls = _fake_scrapers(monkeypatch)
    monkeypatch.setattr(settings, "default_plz", "10117")  # a PLZ with no rows

    r = client.post(f"/api/scrape{query}")
    assert r.status_code == 200
    assert r.json()["plz"] == "10117" and "skipped" not in r.json()
    assert calls == ["10117"]


# Not five ASCII digits. The Arabic-Indic digits are a Unicode `\d` that `[0-9]` must not
# accept; the trailing newline is one that a `$`-anchored Python regex would let through.
BAD_PLZ = [
    "1011",
    "101150",
    "abcde",
    "1011a",
    "10 15",
    " 10115",
    "10115 ",
    "10115\n",
    "-1011",
    "".join(chr(0x0660 + d) for d in (1, 0, 1, 1, 5)),
]


@pytest.mark.parametrize("plz", BAD_PLZ)
def test_scrape_rejects_a_malformed_plz_before_any_work(client, monkeypatch, plz):
    calls = _fake_scrapers(monkeypatch)

    r = client.post("/api/scrape", params={"plz": plz})

    assert r.status_code == 422
    assert calls == []
    # Rejected before the throttle: a bad request must not use up the next caller's slot.
    assert offers_api._last_any_scrape is None and offers_api._last_scrape_at == {}


PLZ_ENDPOINTS = [
    ("GET", "/api/offers"),
    ("GET", "/api/offers/payloads"),
    ("GET", "/api/offers/category-traces"),
    ("GET", "/api/categories"),
    ("GET", "/api/flyer-pages"),
    ("GET", "/api/nearby-stores"),
    ("POST", "/api/reset"),
]


@pytest.fixture()
def no_outbound(monkeypatch):
    """Keep the PLZ endpoints off the network and record whether any of them did work."""
    work: list = []
    monkeypatch.setattr("app.scrapers.run.run_scrapers", lambda s, p: work.append(("scrape", p)) or 0)
    monkeypatch.setattr(
        offers_api, "_resolve_plz_coords", lambda p: work.append(("resolve", p)) or (None, None)
    )
    return work


@pytest.mark.parametrize("method,path", PLZ_ENDPOINTS)
@pytest.mark.parametrize("plz", ["1011", "abcde", "10115\n"])
def test_every_plz_endpoint_rejects_a_malformed_plz(client, no_outbound, method, path, plz):
    before = len(client.db.scalars(select(Offer)).all())

    r = client.request(method, path, params={"plz": plz})

    assert r.status_code == 422
    assert no_outbound == []
    assert len(client.db.scalars(select(Offer)).all()) == before  # /api/reset deleted nothing


@pytest.mark.parametrize("method,path", [e for e in PLZ_ENDPOINTS if e[0] == "GET"])
@pytest.mark.parametrize("plz", ["10115", ""])
def test_every_plz_endpoint_still_accepts_a_valid_or_empty_plz(client, no_outbound, method, path, plz):
    assert client.request(method, path, params={"plz": plz}).status_code == 200


def test_optimize_validates_the_plz_in_its_body(client):
    body = {"categories": ["fruits"], "store_count": 1}
    assert client.post("/api/optimize", json={**body, "plz": "abcde"}).status_code == 422
    assert client.post("/api/optimize", json={**body, "plz": "10115\n"}).status_code == 422
    assert client.post("/api/optimize", json={**body, "plz": "10115"}).status_code == 200
    assert client.post("/api/optimize", json=body).status_code == 200


def test_nearby_stores_is_rate_limited(client, monkeypatch):
    """A stranger iterating coordinates can't drive unbounded Overpass fan-out: once the
    token bucket is empty the endpoint returns [] WITHOUT calling the locator (which is
    what protects our IP's standing with the free OSM mirrors)."""
    calls = {"n": 0}

    def fake_nearby(lat, lng, **kw):
        calls["n"] += 1
        return []

    monkeypatch.setattr("app.services.store_locator.nearby_stores", fake_nearby)
    # A tiny, frozen-clock limiter: 2 tokens, no refill.
    monkeypatch.setattr(offers_api, "_NEARBY_LIMITER", RateLimiter(2, 0, clock=lambda: 0.0))

    # Explicit lat/lng → no PLZ resolution; each allowed call fans out to the (faked) locator.
    urls = "/api/nearby-stores?lat=52.52&lng=13.4"
    r1, r2, r3 = client.get(urls), client.get(urls), client.get(urls)

    assert r1.status_code == r2.status_code == r3.status_code == 200
    assert r1.json() == r3.json() == []
    assert calls["n"] == 2  # the 3rd request was rate-limited → locator never invoked


# Non-finite, overflowing (1e309 parses to inf), or outside the box around Germany. Each value
# is paired with an in-range partner, so the one bad coordinate is the only reason to refuse.
BAD_COORDS = [
    ("nan", "13.4"),
    ("52.52", "nan"),
    ("inf", "13.4"),
    ("52.52", "-inf"),
    ("1e309", "13.4"),
    ("46.9", "13.4"),
    ("56.1", "13.4"),
    ("52.52", "4.9"),
    ("52.52", "16.1"),
    ("-52.52", "13.4"),
]


@pytest.fixture()
def locator_calls(monkeypatch) -> list:
    """Record every coordinate that reaches the OSM locator, with an unlimited rate limiter."""
    calls: list = []
    monkeypatch.setattr(
        "app.services.store_locator.nearby_stores", lambda lat, lng, **kw: calls.append((lat, lng)) or []
    )
    monkeypatch.setattr(
        "app.services.store_locator.chain_branches",
        lambda chain, lat, lng, **kw: calls.append((lat, lng)) or [],
    )
    monkeypatch.setattr(offers_api, "_NEARBY_LIMITER", RateLimiter(1000, 0, clock=lambda: 0.0))
    return calls


@pytest.mark.parametrize("chain", [None, "lidl"])
@pytest.mark.parametrize("lat,lng", BAD_COORDS)
def test_nearby_stores_rejects_coordinates_outside_germany(client, locator_calls, lat, lng, chain):
    params = {"lat": lat, "lng": lng, **({"chain": chain} if chain else {})}

    assert client.get("/api/nearby-stores", params=params).status_code == 422
    assert locator_calls == []


@pytest.mark.parametrize("lat,lng", [("52.52", "13.4"), ("47.0", "5.0"), ("56.0", "16.0")])
def test_nearby_stores_accepts_coordinates_inside_germany(client, locator_calls, lat, lng):
    assert client.get("/api/nearby-stores", params={"lat": lat, "lng": lng}).status_code == 200
    assert locator_calls == [(float(lat), float(lng))]


def test_health_exposes_the_running_commit_and_the_packaged_week(monkeypatch, tmp_path):
    """/health answers the two "is it live yet?" questions the pipelines poll for.

    `commit` is the CODE question: the deploy job polls until it equals the merged SHA, which
    makes "is my code live?" a queryable fact instead of an inference from data shapes.
    `data_built_at` is the same question about the DATA, which is now deployed separately —
    the weekly pipeline polls until it sees the week it just packaged, because otherwise a
    successful deploy says nothing about whether the new week is being served.

    Both are None locally, where there is no host marker and no packaged artifact.
    """
    from app.main import health

    monkeypatch.delenv("GIT_COMMIT", raising=False)
    monkeypatch.delenv("RENDER_GIT_COMMIT", raising=False)
    monkeypatch.setattr(settings, "snapshot_meta_path", str(tmp_path / "absent.json"))
    assert health() == {"status": "ok", "commit": None, "data_built_at": None}

    # The new host sets GIT_COMMIT from its template; the old one injected its own name.
    monkeypatch.setenv("GIT_COMMIT", "abc123")
    assert health()["commit"] == "abc123"
    monkeypatch.delenv("GIT_COMMIT")
    monkeypatch.setenv("RENDER_GIT_COMMIT", "def456")
    assert health()["commit"] == "def456"

    meta = tmp_path / "meta.json"
    meta.write_text(json.dumps({"built_at": "2026-09-13T06:12:00+00:00", "commit": "abc123"}))
    monkeypatch.setattr(settings, "snapshot_meta_path", str(meta))
    assert health()["data_built_at"] == "2026-09-13T06:12:00+00:00"


def test_the_bulk_trace_carries_a_post_layer_redirect(client):
    """The bulk payload is trimmed hard for size, and a dropped field here is invisible.

    Without `redirect` a preserved-produce offer renders as "pantry" above a layer list whose
    only decided entry says "vegetables" — a trace contradicting its own answer, which is the
    one failure a debugging surface cannot afford. Calls `_compact` directly: routing a real
    offer through would mean seeding one, and several tests pin the seed by exact name list.
    """
    from app.api.offers import _compact
    from app.categories import explain

    trace = explain(
        "ALL SEASONS Schwarzwurzeln", "ALL SEASONS",
        ["Lebensmittel und Getränke", "Produkte", "Lebensmittel", "Gemüse", "Wurzelgemüse",
         "Schwarzwurzeln"],
        "Abtropfgewicht (ATG) = 320 g 580-ml-Glas")
    out = _compact(trace)

    assert out["category"] == "pantry"
    assert out["redirect"]["slug"] == out["category"], "the payload must explain its own answer"
    assert out["redirect"]["blocked_slug"] == "vegetables"
    # ...and an un-redirected offer must not carry the key at all (it is a size budget).
    plain = _compact(explain("Nektarinen", None, None, "Klasse I 1 kg"))
    assert "redirect" not in plain


# --------------------------------------------------------------------------- #
# GET /api/flyer-pages — the app's flyer viewer
# --------------------------------------------------------------------------- #
def test_flyer_pages_puts_the_bigger_brochure_first_and_pages_in_printed_order(client):
    """A chain can run several brochures in one week carrying the identical title and
    validity — measured live, REWE ran three (34/30/24 pages) — so page count is the only
    thing that names the main weekly. Rows are seeded shuffled, so insertion order can't
    be what makes this pass."""
    pages = client.get("/api/flyer-pages?plz=10115").json()

    assert pages["lidl"] == ["weekly-p0.jpg", "weekly-p1.jpg", "weekly-p2.jpg", "supp-p0.jpg"]


def test_flyer_pages_drops_a_chain_whose_flyer_has_expired(client):
    """Absence IS the app's gate for the "View flyer" link, so an expired flyer must take
    the whole chain out rather than leaving a link onto last week's scans."""
    pages = client.get("/api/flyer-pages?plz=10115").json()

    assert "edeka" not in pages


def test_flyer_pages_filters_by_plz(client):
    assert "rewe" not in client.get("/api/flyer-pages?plz=10115").json()
    assert "rewe" in client.get("/api/flyer-pages?plz=99999").json()


def test_flyer_pages_serves_every_vertical_at_once(client):
    """No `vertical` parameter on purpose: a flyer belongs to a shop, not a section, and
    one Lidl brochure backs both Grocery and Drinks."""
    pages = client.get("/api/flyer-pages?plz=10115").json()

    assert {"lidl", "rossmann"} <= set(pages)  # grocery and drugstore side by side


def test_flyer_pages_breaks_a_page_count_tie_on_validity(client):
    """On the day next week's flyer is published beside this week's, both are the same size.
    The one you can shop TODAY has to come first."""
    from app.api.offers import _ordered_pages

    this_week = FlyerPage(store_id=1, brochure_id="now", page_number=0, image_url="now.jpg",
                          valid_from=TODAY, valid_to=TODAY + timedelta(days=3))
    next_week = FlyerPage(store_id=1, brochure_id="next", page_number=0, image_url="next.jpg",
                          valid_from=TODAY + timedelta(days=4),
                          valid_to=TODAY + timedelta(days=10))

    assert [p.image_url for p in _ordered_pages([next_week, this_week])] == ["now.jpg", "next.jpg"]
