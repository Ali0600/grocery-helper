# Scraping

Sources, chains, brochure discovery, pacing, failure behaviour, dedup and the store directory.

Moved from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.
Cross-reference: the "E-center duplicate filter" is in `docs/MOBILE.md`.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## ALDI Nord and ALDI SÜD

- **ALDI is TWO companies, and the feed will not tell you which one is yours**
  (`bonial.py` `AldiNordScraper`/`AldiSuedScraper`, routed in `run.py` via
  `store_locator.aldi_division`). ALDI Nord (publisher **`DE-75`**, page `/aldinord-de`) and
  ALDI SÜD (**`DE-77`**, `/aldisued-de`) are independent companies with **disjoint**
  territories (the "Aldi-Äquator"; Berlin is Nord). **Both publisher pages are NATIONAL**:
  measured, each serves the *identical* brochure to Berlin and Munich and ignores the
  `location` cookie — unlike REWE/EDEKA, which correctly return different brochures per city.
  So nothing upstream stops us showing a Berlin user ALDI SÜD deals from ~300 km away. We pick
  the division from **OSM** (`aldi_division` → nearest branch whose brand/name/operator carries
  "Nord"/"Süd"; Berlin→nord, Munich/Frankfurt→sued, verified live) and scrape only that one.
  **If the division can't be determined, ALDI is skipped + logged — never guessed** (fail
  closed: a missing chain is visible, wrong-region deals are not). A resolved division is
  cached 24h; a **failure is never cached**, so one Overpass blip can't drop ALDI all day.
  Both scrapers deliberately share **`chain = "aldi"`** (the two never coexist, so there's
  nothing to compare — unlike EDEKA vs E center); the division shows in the *store name*
  ("ALDI Nord 10115"). Don't re-probe the publisher IDs. ~244 offers/Berlin PLZ, of which
  **~37% are household** (Aktionsartikel: leggings, tools) — correct, and hidden by the
  existing "+ Non-food" toggle. Its `Marken > Marken Aldi Süd` path nodes inside a *Nord*
  brochure are a meinprospekt taxonomy quirk, **not** a routing leak (`_collect_brochures`
  filters on `publisher.id`).

## Sources and grocery chains

- **Two sources × six grocery chains, tagged `Offer.source` / `Store.chain`**: `coupon`
  (Lidl Plus app endpoints, `app/scrapers/lidl.py`) and `flyer`
  (meinprospekt weekly Prospekt, `app/scrapers/bonial.py`). `bonial.py` is a
  publisher-parameterized engine (`MeinprospektScraper`): `BonialScraper` =
  **Lidl** (publisher `DE-1013`, page `/lidl`), `ReweScraper` = **REWE**
  (publisher `DE-1062`, page `/rewe-de`), `EdekaScraper` = **EDEKA** (publisher
  `DE-220164`, page `/edeka`), `EdekaCenterScraper` = **E center** (EDEKA's
  hypermarket format — its OWN publisher `DE-3443181`, page `/edekacenter-de`;
  deliberately a separate `chain="edeka_center"` so it can be compared against
  regular EDEKA — but see the **E-center duplicate filter** below: the two flyers overlap
  heavily, so the deals *list* hides the E center copies that merely repeat EDEKA).
  The flyer feed is location-gated and reuses the lat/lng the
  Lidl Plus lookup resolves; REWE/EDEKA/E center are **separate stores** reusing
  those PLZ coords (a Berlin PLZ → one brochure region). **Strike prices come from
  THREE payload shapes** (`bonial.py` `_parse_offer`): `REGULAR_PRICE` deals, then
  **`RECOMMENDED_RETAIL_PRICE`/UVP deals** (branded/non-food items print ONLY this —
  ~21% of offers; guarded `rrp > sales`; the 2026-07-14 payload audit found EDEKA/
  E-center carry UVP on ~half their items, so the old "EDEKA has no regular price"
  note was wrong), then a `discountLabel` fallback. **REWE remains the outlier** —
  its "Dein Markt" flyer carries none of the three on most items, so most REWE
  offers still have no `discount_pct` (they sink under discount-sort but the
  optimizer ranks by absolute price). ALDI is the same story (~72% carry no strike price).
  **`PennyScraper` = Penny** (publisher **`DE-1050`**, page `/penny-de`) is the sixth grocery
  chain, added 2026-08-11. **Regional like REWE/EDEKA** (Berlin `2501215484` vs Munich
  `2501215489`, measured), so the location-cookie pinning is what makes it correct — no
  ALDI-style division. Parses with **zero parser changes**: 258 offers / 255 deduped, 100%
  image, 99.2% path, 98.4% caption, 43.8% strike price, **73.6% €/kg-sortable**, and 53%
  day-limited (Penny runs a lot of day specials).
  **Six chains serve 1712 for a Berlin PLZ, under the `/api/offers` cap of 2000.** The old note
  here predicted a sixth chain would cross it and prescribed server-side search — **both halves
  were wrong** and the correction is worth keeping. Penny fits; Netto (461 raw, `DE-1034`) and
  Kaufland (723 raw, `DE-424316869`) do not, and were probed and deferred for exactly that.
  And **server-side `q` would not fix truncation**: search is one of ~12 passes over the loaded
  array — chip counts, `presentChains`, `facetCounts`, Basket matching, Compare and Recipes all
  read the same list — so a truncated BROWSE list makes all of them quietly wrong. Raising the
  cap is the real fix when a 7th chain comes; see `docs/DECISIONS.md`. Truncation is why the cap
  matters at all: `/api/offers` slices **after** a discount sort with nulls last, so the dropped
  rows are disproportionately the chains that publish no strike price.
  **Two Nettos publish** (`DE-1034` Marken-Discount and `DE-1122` "mit dem Scottie") and
  `store_locator` prefix-matches both into one `netto` slug — a second problem to solve before
  that chain can land. Don't re-probe these publisher IDs.

## Serve-time dedup

- **Offers are de-duplicated at serve time** (`app/dedup.py`, used by both
  `/api/offers` and `/api/categories` so list and chip counts agree). A chain
  publishes several weekly brochures, so the flyer feed repeats a product across
  them (distinct content ids → distinct `external_id`s in the DB), and a product
  can be in both a coupon and the flyer. `dedup_offers` collapses by
  `(store, normalized-name, price_cents)` — name norm drops apostrophes
  ("Butcher's"/"Butcher’s"), strips German quotes + a produce quality-grade
  ("…Avocado »Hass«, Kl. I" vs "…Avocado Hass"), and maps remaining punctuation to
  spaces, so cross-brochure spelling variants match — keeping the **richest** copy (has
  `price_per_unit`, then a discount, then flyer). Cut a Berlin PLZ ~1322→~738 live
  offers. The DB still stores the dups (serve-time only); a scrape-time
  reconcile/purge would also shrink the table but risks wiping real data when a
  scrape fails, so it's deferred.

## Nearby-stores directory

- **Nearby-stores directory is separate from deal scraping** (`app/services/
  store_locator.py`, `GET /api/nearby-stores`): finds the nearest branch of each
  allowlisted chain (lidl/rewe/edeka/aldi/netto/penny/kaufland) via **OpenStreetMap
  Overpass** — `node/way["shop"="supermarket"]` + haversine, brand-prefix
  normalization (Aldi Nord→aldi, Netto Marken-Discount→netto — the *directory* collapses both
  ALDIs into one chain; `aldi_division` reads the same tags to route the **scrape**).
  `active` = chain in
  `ACTIVE_CHAINS` (lidl/rewe/edeka/edeka_center/aldi/penny + rossmann/dm — the ones we scrape;
  netto and kaufland are in the directory but still read "Deals coming soon"). Public Overpass instances 504 a lot → tries
  mirrors in order + caches per-area (24h) + returns `[]` on total failure. **The endpoint
  is globally rate-limited** (`app/throttle.py` `RateLimiter` token bucket → `_NEARBY_LIMITER`
  in `api/offers.py`, ~30/min, burst 30): it fans out to Overpass/Nominatim on a cache miss, so
  leaving it unthrottled let a stranger iterate coordinates and make *our* server hammer Overpass
  → our IP rate-limited. Over budget it returns `[]` (same graceful contract as mirrors-down);
  a single real user (~1 call opening Stores / tapping Change) never hits it. `/api/scrape` keeps
  its own separate cooldown throttle. These
  are **not** persisted as `Store` rows; the app's "My stores" saved list lives
  client-side (`mobile/src/storage.ts`, key `myStores`, **one entry per chain** —
  the branch the user picked). `GET /api/nearby-stores?chain=<slug>` returns **every
  branch of one chain** near the PLZ (nearest first, wider 6 km radius, deduped
  node/way) — the app's "Change" picker (`StoresModal`); without `chain` it's the
  nearest-per-chain list as before. **The picker (`chain` set) centres on the PLZ's
  real centroid via Nominatim** (`plz_centroid`, cached), NOT the scraped-store
  coords: the scraped Store reuses the nearest *Lidl*, which can sit a district away
  (measured: a nearest Lidl ~3 km off, in the neighbouring district), which pushed the
  Edeka closest to the PLZ itself past the 12-cap. The **general list keeps the scraped-store coords** so
  its Lidl/REWE stay consistent with the deals (deliberate split). Pure logic
  (`_select_nearest`, `_all_branches`, `plz_centroid` parsing) is fixture/fake-client
  tested — no live API in tests.

## Outbound calls: counting, pacing, retries

- **Outbound calls are counted, paced, and backed off** (`app/metrics.py` + `app/http.py`):
  every scraper/locator builds its httpx client via `tracked_client()`, which (1) tallies each
  call by host via a request hook, (2) **paces** every send by a global min-gap + jitter
  (`settings.scrape_request_gap_s` 0.7 + `scrape_request_jitter_s` 0.6) via a custom transport, so
  a scrape's ~15 requests don't hit the flyer aggregators as one datacenter-IP burst (the exact
  shape they soft-throttle), and (3) **retries** a 429/502/503/504 up to `scrape_max_retries` (2),
  honoring `Retry-After` (secs or HTTP-date) capped at `scrape_retry_cap_s` (30s so the weekly job
  can't hang), with exponential backoff otherwise — **403 is never retried** (a hard block; retrying
  worsens it). When retries are exhausted (or on a 403) it calls `metrics.record_throttle(host,
  status)` and hands back the last response, so the scraper still fails soft (to no offers; to
  samples only where `scrape_sample_fallback` is on) but the throttle is now **logged + metered**
  instead of vanishing. Pacing is a **module-global** lock (shared across the
  per-chain clients; process-local, matches the single free-tier worker); **tests set the gap+jitter
  to 0** (`tests/conftest.py`) so the suite never sleeps (retry logic is still tested via
  `test_http.py`, which monkeypatches `time.sleep`). `GET /api/scrape-stats` (JSON) shows totals
  (since startup), `throttled_total` + `throttles` (by host), and `recent` — the latest ~20
  individual calls (newest first, each with a UTC timestamp + friendly source), so a standalone
  Overpass call (opening Stores) shows up too, not just scrape runs; `GET /stats` is an HTML
  dashboard (`app/stats_page.py`, served from `main.py`) with relative "Xs ago" times and an
  on-demand **Refresh** button. Counts are in-memory (reset on restart). **Reference numbers**
  (measured 2026-07-15): browsing = 0 external calls; one scrape run = **~15** (2 Lidl Plus + ~12
  meinprospekt: **5** publisher pages — Lidl/REWE/EDEKA/E center/ALDI — + ~7 brochure-pages, varies
  with active-brochure count — plus **1 Overpass** for ALDI's Nord/SÜD division, cached 24h), now
  **spread over ~15–30s** by the pacing (same call count, measured 30s for 1646 offers); opening
  Stores = 1 Overpass call; tapping **Change** = 1 Nominatim (PLZ centroid) + 1 Overpass, all cached
  24h. New external client code should use `tracked_client` so it's counted **and** paced/backed off.

## A failed scrape serves nothing

- **A failed scrape serves NOTHING in production, not sample data** (2026-08-17,
  `settings.scrape_sample_fallback`, default **False**). `_sample()` offers carry INVENTED
  prices and plausible validity windows, and nothing downstream can tell them apart — not the
  Basket totals, not Compare, not the `grocery-price-history` collector, which would record
  them as that week's real price. A missing chain is visible (the data gate's per-chain floor
  names it); a fabricated 1,59 € shampoo is not. Local dev opts in via
  `SCRAPE_SAMPLE_FALLBACK=true` in `backend/.env`; the default is off so **the deployed
  pipeline is correct with zero configuration** — a default-on flag would have to be switched off in the dashboard
  and remembered forever, which is the `ADMIN_TOKEN` shape.
  - **What prompted it**: on 2026-08-16 Rossmann's 23–26pp weekly simply **was not published**. It happened again the week of 2026-09-07: the publisher listed one 7-page brochure and Rossmann served 25 offers. `/api/flyer-pages` reporting `rossmann=7` is the quick tell that it is upstream, not selection.
    Upstream had only the `Schulaktion` (correctly dropped by `MAX_FLYER_DAYS`) and a **6-page**
    "Mein Drogeriemarkt" whose `/pages` returns page IMAGES and no product data, so the parser
    correctly yielded 0 offers → `RuntimeError` → 8s retry → samples. `_select_brochures` was
    NOT at fault (the imminent branch does select a Mon-start brochure from a Sunday run —
    walked concretely). It failed twice: the served samples were dated 08-17, and `_sample()`
    uses `date.today()`, so today's cold-start boot scrape produced them, not Sunday's reset.
  - **The reason it took a live upstream probe to diagnose**: `exc_info=True` sat OUTSIDE the
    `except` block in `MeinprospektScraper.fetch`. Both exits are a `break` from inside a
    handler, and CPython clears the exception state on handler exit — so production logged the
    literal `NoneType: None`. `except ... as exc` also unbinds `exc` at the end of the block,
    so the failure must be **captured into a variable** and passed as `exc_info=failure`.
  - **`metrics.record_scrape_failure(chain, reason)`** now counts it into `/api/scrape-stats`
    (`scrape_failures`). `record_throttle` only ever fired for HTTP-status-shaped failures
    inside the pacing transport, so every `RuntimeError` and transport drop read as zero.
  - **The `(sample)` store-name suffix was never a reliable signal** and the belief that it
    marks a degraded run is stale: it existed only in `lidl.py`/`dm.py`, never for the
    meinprospekt chains — and `_get_or_create_store` sets `name` only on INSERT, while
    `/api/reset` deletes `Offer` rows and leaves `Store` rows, so an old name would persist.
  - **The ALDI DIVISION SKIP is counted since 2026-08-25.** When Overpass can't resolve Nord
    vs SÜD, `run.py` skips ALDI and logs — deliberate fail-closed — but it used to be the one
    degradation `/api/scrape-stats` could not see, because the failure happens BEFORE any
    scraper is constructed and so never reaches `bonial.py`'s recording. Seen twice: 2026-08-17
    (5 grocery chains, stats reporting only `{'rossmann': 1}`) and again on the 08-25 deploy's
    boot re-scrape, where three Overpass mirrors were tried and `scrape_failures` still read
    `{}`. It now calls `record_scrape_failure("aldi", "aldi_division_unresolved")`. This does
    NOT change what is detected — the gate caught it both times via `chains >= 6` — it changes
    whether the dashboard can say why. **A failed division is never cached**, so the next
    scrape (a cold start included) retries it. A third sighting on 2026-09-11, on a mid-week
    wake, makes it a recurring Overpass flake rather than a one-off.
  - **A Lidl failure still costs all six flyer chains**, sample flag or not: the Lidl Plus
    lookup resolves the store COORDINATES and `run_scrapers` gates every meinprospekt chain on
    `store.lat is not None`, and that path has never returned lat/lng. Its log now says so
    explicitly, because the symptom is six dark chains and the cause is one line about Lidl.
    Decoupling it (`services/store_locator.plz_centroid` is the seam) is deferred.

## Aggregators soft-throttle bursts

- **Aggregators soft-throttle bursts** (marktguru, Bonial): they return empty
  after many quick requests. Scrape weekly, and `tracked_client` now **paces** every
  outbound call (global min-gap + jitter) and **backs off/retries** on 429/5xx honoring
  `Retry-After` (see the "Outbound calls are counted, paced, and backed off" note above);
  both scrapers **serve NOTHING on failure since 2026-08-17** (see the note below), and a
  throttle is metered
  (`/api/scrape-stats` `throttles`), not silently hidden behind the sample fallback.
  **The throttle's real shape is HTTP 200 with LESS CONTENT, not an error** (proven from Render
  logs, 2026-07-19): the publisher page answers 200 with an **empty brochure list**, or lists a
  brochure whose pages parse to **zero offers**. Nothing fails, so `tracked_client`'s status-retry
  never sees it, `throttled_total` stays 0, and the chain ends up with no offers (before 2026-08-17
  it quietly served samples). `fetch` therefore
  **re-asks once after `settings.scrape_thin_retry_s` (8s) before believing an empty answer** —
  retrying **only** its own `RuntimeError` ("no active weekly brochure" / "returned no flyer
  offers"), never an HTTP error, since 5xx/429 are already retried upstream and a 403 is a hard
  block. Tests set the pause to 0 (`SCRAPE_THIN_RETRY_S`).
  **What triggered the burst is worth knowing**: `/api/reset` on a sleeping free-tier container
  makes it cold-start, run its **own boot scrape of `DEFAULT_PLZ`** (`main.py` `lifespan`, ~13
  outbound calls) and only then serve the reset — which deletes everything that boot scrape just
  wrote and scrapes again, hitting the same five publisher pages a second time inside a minute.
  Measured on Sunday 2026-07-19: lidl/rewe/aldi degraded on the second pass, all five fine ten
  minutes later. `scrape.yml` no longer calls `/api/reset` (it scrapes into its own `week.db`), so
  only a manual reset can fire the doubled burst now: before one, curl `/health` (it answers only
  once startup, boot scrape included, has finished) and wait 60s.

## Brochure discovery is pinned by a location cookie

- **Brochure discovery is location-pinned via a cookie** (`bonial.py`
  `_location_cookie`, `_current_brochures`): meinprospekt's publisher page (`/rewe-de`
  etc.) picks which **regional** brochures to show from a `location` cookie it otherwise
  seeds from the **request's IP geo** — so without pinning, a Frankfurt-hosted Render and a
  Berlin laptop discover *different* brochures for the *same* PLZ (Render was serving
  Frankfurt REWE/EDEKA flyers to Berlin users, and counts differed by host). We send a
  `location={"lat","lng","zip","countryCode"}` cookie built from the scraped PLZ's coords
  (proven to override IP: a Munich-coord cookie returns Munich brochures from a Berlin IP),
  so discovery is correct + deterministic. The brochure *content* endpoint (`/pages`)
  already takes `lat`/`lng`; the cookie fixes the *list*. (REWE/EDEKA are regional; Lidl is
  national, so Lidl is unaffected.) **Between-weeks (Sunday) gap:** `_current_brochures` delegates
  the choice to pure `_select_brochures(found, now, chain)` — normally the currently-valid weekly
  brochure(s) (`validFrom <= now <= validUntil`), but when none is active (Sunday, after last
  week's ended and before next week's `validFrom`) it serves the **soonest already-published
  upcoming** week (`UPCOMING_LOOKAHEAD_DAYS=8`, nearest week only) instead of sample data. Before
  this every Sunday scrape — **local AND Render, it's pure logic not an IP/throttle issue** —
  raised "no active weekly brochure" → samples; the fix pulled ~1174 real offers vs 53 samples for
  a Berlin PLZ. (Meinprospekt publishes next week's brochure Sun with `validFrom` = Mon 00:00
  Berlin = 22:00 UTC, so on Sunday it's listed-but-not-yet-active.)

## Scrape-time dedup

- **Offers are deduped at scrape time too** (`dedup.py` `dedup_scraped`, called in
  `run.py` `_upsert`): the publisher page can surface several overlapping brochures, so the
  same product repeats across them with distinct content ids → the **raw** scrape count was
  non-deterministic (Render ~1506 vs local ~1087 for one PLZ). Collapsing by
  `(normalized name, price)` per store before upsert makes the stored set + the reported
  `scraped` count depend only on distinct products. This is the scrape-time twin of the
  serve-time `dedup_offers`; serve-time dedup still runs (it also catches cross-*source*
  coupon/flyer dups, which scrape-time — per source — does not).

## QA: cross-environment parity

- **QA principle — check cross-environment parity for host-dependent data.** The
  location-pinning bug above hid for a while because the *same* scrape logic runs on the dev
  Mac (Berlin IP) and Render (Frankfurt IP), and outputs were only ever checked on **one host
  at a time** — each looked plausible; the mismatch only appears side-by-side (the user
  noticing iOS vs web). Lessons baked in here, apply them to any future source: (1) when
  output depends on host/IP/location, verify the **same input yields the same output from
  both local and Render** before trusting it — the hermetic fixture tests can't (no live
  host). (2) A **count that varies by host or run is a bug signal, not noise** — here it
  masked duplicate + wrong-region brochures; serve-time dedup made the app *look* fine, which
  hid it. (3) **Pin location end-to-end**: the content endpoint was lat/lng-gated but
  discovery wasn't — a half-pinned pipeline that read as complete (CLAUDE.md even claimed the
  feed was "location-gated"). (4) **"More rows" ≠ "better data"** — Render's extra offers
  were the wrong region, not a bonus.

## Python 3.9 LibreSSL and TLS-picky hosts

- **System Python 3.9's old LibreSSL can't TLS-handshake with some hosts** (e.g.
  marktguru) under `httpx`; meinprospekt/Lidl Plus work fine. For ad-hoc probing
  of TLS-picky hosts use `/usr/bin/curl` (SecureTransport).

## Day-limited deals

- **Day-limited deals — per-offer validity** (`bonial.py` `_offer_validity`): a flyer offer
  can be on sale only certain days (Lidl Thu–Sat "Wochenend-Kracher", Mon–Fri, single-day).
  The real window is in `content.publicationProfiles[].validity` (`startDate`/`endDate`,
  UTC Berlin-midnight boundaries — convert with `zoneinfo("Europe/Berlin")`, `endDate` is
  *exclusive*); we read it (union of brochure-overlapping profiles, clamped) into
  `Offer.valid_from`/`valid_to` **instead of the whole-brochure window** — so a Thu–Sat deal
  no longer reads as valid all week, and the `/api/offers` `valid_to >= today` filter drops
  ended day-deals correctly. **No schema change** (reuses the date columns), but it's set at
  **scrape time** → it is backfilled by the next weekly scrape (a recategorize cannot do it). `tzdata` is
  a dep so the Berlin conversion is host-independent (slim Docker strips the system tzdb).
  `app/validity.py` derives **computed** `OfferOut.valid_days` ("Do–Sa"/"Fr") + `day_limited`
  (window < the Mon–Sat week) in the serializer; the app shows an orange day pill on the card
  (`OfferCard`) + a **"Special days"** option in the FilterSheet (shown only when
  some offer is `day_limited`; filters client-side to `day_limited` offers — every non-week-long
  special, not the device date). Measured (a Berlin PLZ):
  Lidl ~227 day-limited (Do–Sa/Mo–Fr/Do–Fr/Fr–Sa/Fr); REWE/EDEKA all full Mon–Sat.

## Flyer page scans

- **The weekly flyer's PAGE SCANS are captured and viewable** (2026-08-28, `FlyerPage` +
  `GET /api/flyer-pages` + `components/FlyerPagesView.tsx`): each chain row in the Stores sheet
  carries a **"View flyer"** chip opening the first 5 pages as a swipeable pager. The user's ask
  was "usually the first few pages have the best deal".
  - **The capture is FREE and adds no outbound request.** Every `/pages` response the scrape
    already makes carries, per page, an `images[]` ladder of four CDN renderings
    (`75x96`/`768x1024`/`1600x1600`/`2800x2800` — the same `…/zoomlarge_page_N.jpg` with a
    different `impolicy`, on the static `content-media.bonial.biz`). `_offers_from_pages` read
    only `page["offers"]` and dropped the rest. We store the **1600 rung** (legible under pinch
    zoom, no print master on a phone), largest-available as fallback.
  - **Page order is the `contents` ARRAY INDEX, never the source's own `number`** — measured,
    that field is 0-based on one publisher, 1-based on another and absent on a third, while the
    array order matches the URL's `_page_N` suffix every time.
  - **A chain's brochures rank by PAGE COUNT, because nothing else separates them.** Measured
    live: REWE runs **three** brochures for one week (34/30/24 pages) with *identical* title,
    type and validity. Rossmann's 23/7/1 is the same shape as the 2026-08-09 incident where a
    tiny supplement shadowed the weekly. A `score` field exists on the brochure node and was
    **rejected as the ranker** — it is relevance/ad-shaped, i.e. host-personalised, the class of
    value this repo has been bitten by. Ties break on `valid_from` ASC so the flyer you can shop
    TODAY outranks next week's, already-published one.
  - **Written DELETE-then-INSERT every scrape, not upserted.** `/api/reset` deletes `Offer` rows
    and keeps `Store` rows, so a merging writer would pile week on week, and a failed scrape
    would serve last week's flyer as this week's — the same bargain as `scrape_sample_fallback`.
  - **`/api/flyer-pages` is chain-level with NO `vertical` param** (the `/nearby-stores`
    precedent; `_scoped` is Offer/category-coupled and must not be reused): a flyer belongs to a
    shop, not a section, and one Lidl brochure backs both Grocery and Drinks. **A chain with no
    pages is ABSENT, and that absence IS the app's gate for the link** — so dm (empty brochure,
    permanently) and a failed chain need no special case, and no chain list lives in the app.
  - **`FLYER_PAGE_CAP` lives in `FlyerPagesView.tsx`**, so "5 for now" is one OTA-only number;
    the backend stores every page it captured.
  - **Paging is driven by `onScroll`, NEVER `onMomentumScrollEnd`** — react-native-web accepts
    that prop and passes it to a handler **nothing ever calls** (no DOM momentum-end event), so
    on web the counter froze at "1 / N" while pages turned. Read from the installed RNW source;
    pinned by a regression test.
  - The pager is a **VIEW inside StoresModal**, like the "Change branch" picker — never a nested
    `<Modal>` (the iOS sibling-presentation latch).
  - **`flyerPagesCache` is a single UNSCOPED key**, unlike the three per-vertical caches: pages
    are per-CHAIN and Grocery/Drinks share chains, so scoping would store one booklet twice. It
    hangs off **`allCacheKeys()`**, not `CACHE_KEYS` (that array is mapped through `scoped()`),
    so both clear paths reach it. Weekly freshness via `dealsStale`.
  - **`tests/test_aldi.py` was making 20 LIVE outbound calls per run** (dm ×4, meinprospekt ×16,
    unpaced — conftest zeroes the gap) because Rossmann and dm were never stubbed, and its guard
    test exempted Rossmann on a comment that was untrue. Fixed in the same PR: 0 calls, 3.4s →
    0.28s. If you add a scraper to `run.py`, stub it there.
