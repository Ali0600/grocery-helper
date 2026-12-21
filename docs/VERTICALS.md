# Verticals and the drugstore chains

How Grocery, Drugstore and Drinks are split, and the two drugstore chains (Rossmann, dm).

Moved from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## The three verticals and the 2000-offer cap

- **The app has THREE VERTICALS and opens on a home screen** (2026-07-30; Drinks added
  2026-08-18): `HomeScreen` renders one big button per vertical, and `App.tsx` holds
  `vertical: Vertical | null` (`null` = home). There
  is still **no navigation library** — adding one is a native dep (a new build, not an OTA), and
  the app already navigates by rendering modals over one screen. `DealsScreen` takes its first-ever
  props, `{ vertical, onHome }`. The vertical is **not persisted**: the app always opens on Home
  (the user framed it as *the homepage*, and any section is one tap away — one line to change).
  **The split is load-bearing, not navigation sugar.** `/api/offers` caps at 2000 and the app loads
  the whole set; measured for one Berlin PLZ, grocery is **1674**, Rossmann adds **282** and dm
  **213** → **2169 as one query, i.e. past the cap**. Scoping each vertical to its own query is the
  only reason they fit.
  - **A vertical has TWO SHAPES, and the second one is newer than most of this section.**
    Grocery and Drugstore are **chain sets** — a Rossmann is a drugstore whatever it sells — and
    their chains are disjoint, which is why "a chain's vertical" reads as a fact about the chain
    everywhere below. **Drinks is a CATEGORY set** over the *grocery* chains (`soft_drinks` +
    `alcoholic`), so any sentence here of the form "the vertical is decided from the chain slug"
    is now true only of the first two. The user asked for drinks out of the food list ("I'm just
    looking for food and it's distracting"), and the cap made it the right answer anyway:
    measured 2026-08-18, grocery **alone** had reached **1926 of 2000** (96%), and the carve-out
    takes it to **1689** with Drinks at **237**.
  - **`DRINK_CATEGORIES` is named ONCE and used twice** — as Drinks' `categories` and as
    Grocery's `excluded_categories` — because those are one statement seen from either side. A
    second literal would be a partition that can drift, and both drift directions are silent: a
    drink served in **both** sections, or in **neither**. `tests/test_verticals.py` asserts the
    agreement generically over `VERTICALS`, not over the two names that exist today, so a fourth
    section inherits the check. Both failures are sabotage-proven.
  - **`verticals.py` cannot import `categories.py`** (it is a leaf module that `scrapers/run.py`
    and `store_locator.py` import), so a typo'd slug in `DRINK_CATEGORIES` would be a filter
    matching nothing, silently. That is what `test_carved_out_categories_are_real_category_slugs`
    buys back.
  - **Coffee deliberately stays in Grocery** (the user's call): a bag of beans is an aisle you
    cook from, not a bottle you drink. Pinned by a test, because it is exactly the kind of thing
    a later "tidy-up" folds in.
  - **Backend**: `app/verticals.py` (`VerticalSpec`, `VERTICALS`, `CHAIN_VERTICAL`) — a frozen
    constant, **no DB column**: a chain's vertical is a fact about the chain, not about a `Store`
    row, so there's no migration and it can't drift per-row. A leaf module with no app imports, so
    `api/offers.py`, `store_locator.py` and `scrapers/run.py` can all use it without a cycle.
  - **`vertical` is a query param** on `/api/offers`, `/api/categories`, `/api/offers/payloads`
    and `/api/offers/category-traces`. Built as a `Query(pattern=…)` from `VERTICALS`, so an
    unknown value **422s** rather than silently widening to every chain. The two bulk endpoints
    take it because they promise to mirror `/api/offers` — without it a drugstore session
    downloads every grocery payload and that contract quietly stops holding. Their test is
    **parametrized over `VERTICALS`**, so a section added later inherits the promise.
    **That 422 is why a new section ships BACKEND-FIRST**: an app asking for one the deployed
    backend doesn't know gets an error, not a fallback. Merge and deploy the backend, confirm
    `?vertical=<new>` serves, *then* publish the OTA.
  - **Omitting it = GROCERY** (changed 2026-07-30 when dm landed; it used to mean *no filter*).
    All chains together is now **2169**, so an unfiltered read would silently truncate at 2000.
    Grocery is the right default rather than a bigger cap because the only clients that omit the
    param are builds older than the vertical release — they predate Drugstore entirely, have no UI
    for it, and were being served Rossmann rows inside a grocery list. Every vertical-aware
    endpoint applies the default through the single `_scoped()` helper in `api/offers.py`
    (renamed from `_vertical_chains` on 2026-08-18 — it now applies a category filter as well as
    a chain one), so `/categories` chips can't advertise a vertical `/offers` won't serve.
    Since 2026-08-18 the grocery default also **excludes the drink categories**, so an old client
    sees no drinks — the same bargain as above, since it has no UI for that section either.
    `Offer.category` is `NOT NULL`, which is what makes the `notin_` safe; a nullable column
    would need an explicit `IS NULL` arm or it would silently drop rows. **A further chain
    still needs server-side `q` search** — the per-vertical queries are what bought the headroom.

## Rossmann, drugstore categories, the data gate, companion sections

- **Rossmann is the drugstore vertical's chain** (`bonial.py` `RossmannScraper`, publisher
  **`DE-1064`**, page `/rossmann-de`). The shipped `MeinprospektScraper` parses it with **zero
  parser changes**: measured 282 served offers for a Berlin PLZ, 100% images, 58% €/kg-sortable.
  It runs in the same `run_scrapers` pass as the grocery chains — one scrape fills both verticals;
  the vertical is decided at serve time from the chain slug.
  - It publishes **up to THREE** brochures at once, and this line said "two" until 2026-08-09,
    when the third cost the chain a week: the weekly "Mein Drogeriemarkt" (23–26 pages), a
    ~2-month "Schulaktion" (18 pages, dropped by `MAX_FLYER_DAYS`), and — intermittently — a
    **small multi-week supplement** ("Mein Drogeriemarkt" too, 6 pages, 11-day span, 2 offers).
    **`MAX_FLYER_DAYS` cannot separate the last two from the weekly**: 11 days is under the
    limit, because span is the wrong discriminator. `_select_brochures` used to early-return on
    *any* active brochure, so the supplement shadowed the 26-page weekly starting that evening
    and Rossmann served **2 offers of 302** — for the whole week, since the Sunday reset is the
    only scheduled scrape. It now unions the active set with brochures starting **today or
    tomorrow (Berlin)**; see that function's docstring for why the two sets can never overlap.
    Only the new per-chain floor in `verify_deals.py` made it visible — `chains >= 2` passed.
  - Its offers carry a **per-offer `publicationProfiles` window** that starts a day AFTER the
    brochure's own `validFrom` (Mon vs Sun), so the parser's per-offer validity is load-bearing
    here: taking the brochure dates would advertise the whole flyer a day early.
  - **dm is NOT a flyer chain and never can be** — but it IS a deals chain, via its clearance
    API (see the dm note below). Its publisher `DE-909` (`/dm-de`) exists and lists a brochure,
    but that brochure's `/pages` returns **`{"contents": []}`** — zero offers, ever. **Don't
    re-probe meinprospekt for dm.** Rossmann is the mirror image: its flyer works perfectly while
    its own web shop is bot-walled (a Fastly JS challenge on every path).
  - **OSM tags a Drogerie `shop=chemist`, not `shop=supermarket`.** `_overpass_query` takes a
    `tags` argument (default unchanged **byte-for-byte**, pinned by a test) and the real callers
    pass `ALL_OSM_TAGS`, the union across verticals — without it the store directory silently
    lists no drugstore at all, whatever `CHAINS` says.
  - **Drugstore categories are resolved INSIDE the layer-1 non-food branch** (2026-07-30):
    `_DRUGSTORE_PATH_MAP` (source node → slug) then `_DRUGSTORE_RULES` (name/brand tokens),
    via `_drugstore_hit`, running after `_FOOD_RESCUE` and before the fall to `household`.
    11 new slugs appended to `CATEGORIES`: hair/face/body/dental/makeup/fragrance/baby/
    health/cleaning/laundry/pet. **0-regression BY CONSTRUCTION** — the step is only
    reachable where the answer was already `household`, so nothing food can move; the
    full-DB diff agreed (**638 rows moved, 0 out of a food category**). Drugstore
    `household` went **91% → 36%**; grocery's shrank 19% (a Nivea deo at Lidl is body care,
    which is the point, not a side effect). `makeup` currently serves 0 — no make-up in this
    week's flyers — and `/api/categories` simply omits it.
    - **Order inside layer 1 is load-bearing**: food rescue → drugstore → veto → household.
      A `_RESCUE_VETO` word must NOT block a drugstore aisle: `maschine` is a veto token
      (for Kaffeevollautomaten) and a substring of "Finish Spül**maschinen**-caps", which
      really is Cleaning. And the food rescue must stay first, or `Waschmittel` claims the
      spare ribs the source files under it.
    - **`_DRUGSTORE_VETO` is checked before the PATH map**, because the path decides first:
      the source hangs a RAMA Cremefine (cooking cream) and an AMICELLI Milchcreme
      (chocolate wafer) off `Körperpflege > Creme`. They stay `household` — the honest
      "can't tell" — rather than a confidently wrong Body & Shower.
    - **Six candidate rules were rejected, every one caught by the diff, not by reading**
      (the same score as the image audit): three BRAND CONTAINERS — `Marken Parfum` made
      *Axe Duschgel* a fragrance, `Marken für Tiere` made an *EDEKA Feine Pastete* and a
      *REWE Salatschale* cat food, `Marken Baby`; `Hautpflege` (spans face AND body —
      "NIVEA Pflegedusche" is a shower gel); `Babynahrung` (a FOOD node — *Huel
      Trinkmahlzeit* is an adult meal drink); `Textilreinigung` (covers drying hardware —
      a *LEIFHEIT Wäscheschirm*, even a *WORKZONE Konstruktionsschnur*). Plus three token
      traps: `mund` ⊂ **Mund**harmonika (a harmonica), a bare `vitamin` (an ingredient claim
      across cosmetics — it made a Garnier face serum a supplement), and `müllbeutel`
      (bin bags were deliberately routed to household by an earlier audit).
      **Only the path nodes that NAME A PRODUCT KIND are safe. Simulate every candidate over
      the full DB before keeping it — the editor cannot see these.**
  - **`verify_deals.py` is now PER VERTICAL** (`PROFILES`). One global gate would be wrong both
    ways: `chains >= 5` goes red the moment the set is scoped, and a floor loose enough for a
    one-chain drugstore couldn't detect a grocery collapse. Grocery keeps its measured thresholds;
    drugstore is **chains ≥2 / offers ≥250** (this line said "≥1 / ≥150" until 2026-08-08 — it had
    drifted from the script and cost a wrong diagnosis; read `PROFILES`, not this file), with
    **no €/kg floor** — Rossmann measures 48–58%, straddling grocery's 50% floor, and €/kg means
    little for cosmetics. Every vertical runs even after one fails, so a red grocery can't hide a
    collapsed drugstore. **Drinks** (2026-08-18) is chains ≥6 / offers ≥120 / **€/kg ≥80%** — the
    strictest coverage floor in the file, deliberately: everything in that section is sold by the
    litre and carries a Grundpreis (measured 98.3%), so a drop is a parse regression, not a bad
    flyer week. Its `other_pct` is **structurally 0** — `_scoped` serves only the two drink
    categories, so no `other` row can reach it; the key exists so every profile has the same
    shape, not because it gates anything, and `test_every_profile_has_the_same_shape` is what
    stops a future section omitting `min_chain_offers` (read with a plain subscript, so the
    omission is a Sunday-morning `KeyError` against production).
  - **`chains >= N` counts PRESENCE, so a nearly-empty chain reads as a healthy one** — hence
    `min_chain_offers` (100 for the two chain-set verticals; **15** for Drinks, whose whole
    section is 237 offers), added 2026-08-08 after the drugstore vertical served
    `rossmann=2` against 287 the week before and grocery served `aldi=4` (its literal `_sample()`
    size) on the same day. Neither registered: the total floor is carried by the survivors, so at
    the measured counts **three of five grocery chains could fall back to samples and still clear
    800** (1562−247−234−274+4+5+5 = 821). Sample sizes are tiny and per-scraper (**dev only
    since 2026-08-17** — see `scrape_sample_fallback`): lidl/aldi 4,
    rewe/edeka/edeka_center/rossmann 5, dm 6.
    - **Gated behind `--post-reset`, which `scrape.yml` passes**, because a chain empties
      legitimately between brochures (Rossmann's week ends Friday, so on a Saturday it really does
      serve ~2). Right after the weekly scrape into a new `week.db` every chain should be full, so a
      thin one there is an incident. The flag **defaults off**, so `test_workflows.py` pins that the
      workflow passes it AND that the gate step sits between the scrape and the deploy — otherwise the gate silently
      goes blind again with every `test_verify_deals.py` case still green.
    - **An ABSENT chain can never appear here** (it has no key to count), so the two checks
      partition cleanly: absent → `chains`, present-but-thin → `min_chain_offers`. That's why this
      check can't print a `0` — a property, not a gap.
    - **Calibrate on SUNDAY POST-RESET counts only.** `/api/offers` filters `valid_to >= today`
      with **no `valid_from <=` clause**, so a chain's day-limited windows all serve from day one;
      measuring with a `valid_from` clause reads ALDI as 150 instead of its real 247 and sets the
      floor far too high. Healthy min is 213 (dm) / 234 (edeka); the worst observed failure is 38
      (Lidl's partial parse on 2026-07-19). The binding constraint is **dm**, not ALDI.
    - **Everything printed is keyed on `chain`, never `store_name`** — `bonial.py` builds
      `f"{store_label} {plz}"`, so store names embed the PLZ secret. Pinned by a test.
    - A response of exactly the 2000 serve cap now **fails**: truncation happens after a sort by
      `discount_pct` with nulls last, which is disproportionately REWE and ALDI — the chains
      nearest the floor — so at the cap the per-chain numbers would be the first thing to lie.
  - **Grocery and Drinks are ONE SHOPPING TRIP, and that is a mobile-side rule** (2026-08-18,
    `verticals.ts` `companionVertical`): the same six supermarkets, split only by category, so
    `DealsScreen` holds a second array — `companionOffers` — that feeds **Basket, Recipes and
    History** and nothing else. The deals list, the chips, the "My Categories" home, Compare and
    EdekaVs stay scoped to the section you are standing in; keeping drinks out of the food list
    is the entire request. `companionVertical` returns **null for Drugstore** — a different
    errand, not a different aisle — and that null is the whole statement.
    - **Concatenation needs no de-dupe**, because the backend partitions the two by category
      (`test_grocery_and_drinks_PARTITION_the_grocery_chains`). That is a cross-repo dependency
      worth knowing: if the partition ever breaks, the basket double-counts.
    - **The companion may only be FETCHED from inside `revalidate`'s success path.** Fetching it
      on a fresh-cache open would turn every mid-week open into a free-tier cold start —
      breaking the exact contract the weekly cache exists for. On open it is a **cache read**;
      the top-up rides along on a network round trip we were making anyway, which also pre-warms
      the sibling section (instant switch, and the home screen's deal count). Pinned by
      "a FRESH cache still makes zero backend calls, companion included"; sabotage-proven.
    - **`FlyerModal` reads this section's prefetch cache and then its sibling's** (`cachedById`).
      A deal opened from Grocery's Basket can BE a drink, and each section prefetches only its
      own ids — without the second look, exactly the deals the merge added would cold-start the
      backend. Tested against `undefined`, not truthiness: a captured-null payload is a real
      answer ("the source gave us nothing"), and treating it as a miss refetches forever.
    - **A test for "Drugstore has no companion" must park the bait in EVERY other section.**
      The first version seeded only `dealsCache:drinks` and passed a sabotage that pointed
      drugstore at *grocery* — a test that agrees with the bug. Same shape as the decorative
      fixtures the classifier audits keep producing.
  - **The three caches are keyed PER VERTICAL** (`dealsCache:grocery`, `dealsCache:drugstore`, same
    for `payloadCache`/`traceCache`). Sharing one key would make every switch a cache miss — a
    cold-start round trip on the free tier, for a control the user taps constantly. `clearDealsCache`
    and `clearAllData` build their `multiRemove` lists from the vertical list so they can't miss one.
    Verified live: switching Drugstore → Grocery makes **zero** network calls.
  - **Persisted prefs stay SHARED and that's correct**: `hiddenStores`/`storeLens` hold chain slugs,
    `myCategories`/`sortByCategory` hold category slugs, and the two verticals' slugs never collide.
    The existing only-when-present guards (`activeStoreLens` intersects with available chains,
    `buildMineSections` skips slugs with no offers) already make a cross-vertical value **inert**.
    **The one place inertness isn't enough is the LANDING rule** — a user whose picks are all
    grocery would open Drugstore straight into "None of your categories have deals this week". So
    `dealFilters.shouldLandOnMine(myCategories, cats)` gates it on a category actually served here,
    and it is decided **once**, when categories first arrive (a later refresh must not yank the user
    out of a view they chose). Basket/History/hidden are shared deliberately — one basket spanning
    both shops is one shopping trip.
  - **Recipes is grocery-only** (`verticals.hasRecipes`): they're authored from grocery ingredients,
    so the surface would be empty — and hiding it is what frees the header slot Home now occupies.
  - **The header is FULL.** Measured at 375pt: chevron 17–43, pin 55–93, six actions 105–373 — the
    header is exactly **373 of 375** wide, i.e. **2px of slack** in Grocery (Drugstore ends at 358).
    Anything added here overflows. Measure rects, don't eyeball.

## dm: the clearance API

- **dm is the drugstore vertical's 2nd chain, from its CLEARANCE API — not a flyer**
  (2026-07-30, `app/scrapers/dm.py`). `GET product-search.services.dmtech.com/de/search/crawl
  ?isSellout=true&pageSize=1000&currentPage=0` is the site's own "Ausverkauf" page: **the whole
  feed in ONE request** (measured `count: 251`, `totalPages: 1`), of which **213–214 are in-store**.
  This does not contradict "dm's catalog isn't a deals source" — the *catalog* (21k products,
  everyday prices, no validity) still isn't. The **sellout facet** of it is.
  - **Best discount coverage of any chain we scrape: 100% carry a struck `previous` price**
    (median 48%, range 9–62%, 0 inverted) — REWE and ALDI mostly carry none. Also 100% image,
    100% category, 100% `gtin`/`dan`; 35% €/kg-sortable after unit conversion.
  - **`netPrice` is NET OF VAT — never read it as the price.** Every product carries both
    `price` (7,95 €) and `netPrice` (6,68 €), at a rate that varies by product class (19%
    cosmetics, 7% food). A test pins the gross value; reading `netPrice` fails it.
  - **The Grundpreis' leading number is the PACK SIZE**: `"0,036 kg (81,94 € je 1 kg)"`. The
    per-unit price is the *parenthesised* one, and `je 1 kg` matches none of `unit_price.py`'s
    patterns, so the scraper emits the canonical `"1 kg = 81.94"` itself. `g`/`ml` fold onto the
    kg/l axis so they sort; `St`/`Wl`/`m` keep the source's casing and stay unsortable.
  - **"Nur Online" items are skipped** — 37 of 251, flagged per-product on `eyecatchers`. They
    aren't stocked in a branch, and the app is about deals you can walk in and buy.
  - **It runs OUTSIDE `run_scrapers`' `if store.lat is not None` guard**, unlike every flyer
    chain. dm's prices are **national** (verified identical with and without `storeId`), so it
    needs no coordinates — and gating it there would delete the whole chain, with no error, on
    exactly the runs where Lidl already degraded to samples. Pinned by a test.
  - **New `Offer.source = "clearance"`** (a third value beside coupon/flyer); `/api/offers`'
    `source` query pattern had to be widened or filtering on it 422s.
  - **`valid_from`/`valid_to` are NULL** — dm publishes no end date; an item runs until sold out.
    NULL passes every serve-time validity filter, so **only starting from an empty database clears
    sold-out items**: on Render that is a restart (the disk is ephemeral, so the boot scrape
    refills it) or a manual `/api/reset`; in the Lambda design it is each week's new `week.db`.
    `/api/scrape` only upserts, so between those the set can only grow.
  - **The clearance list is volatile** (251 → 250 within an hour of probing), so
    `verify_deals.py`'s drugstore profile leans on **`chains >= 2`**, not a tight offers floor:
    a size swing is normal, a chain dropping to 1 is not. Only one week has been observed.
  - **dm's own category leaf is mapped in `_DRUGSTORE_PATH_MAP`** (2026-07-30). dm sends ONE
    flat leaf per product with 100% coverage, and `_path_nonfood` treats any path whose root
    isn't the food root as non-food — so layer 1 always decides for dm, which is why the
    drugstore step reaches it at all and why unmapped leaves blob. 40 leaves mapped: **60 rows
    moved, 0 unexplained regressions**, dm `household` **54% → 28%**, drugstore chip household
    44% → 33%, Make-up 56 → 80.
    - **Prefer dm's leaf over its product NAME.** dm's cosmetics names are shade-heavy and
      collide with tokens tuned for grocery flyers: a CATRICE blush in shade "Coral Cutie" was
      matching `_DRUGSTORE_RULES` `coral` — the Henkel DETERGENT brand — and served as Laundry.
      The path map is consulted before those tokens, so mapping the leaf fixes the class.
    - **A path-map entry for something `_FOOD_RESCUE` already catches is DEAD CODE.** Layer 1
      runs food rescue → drugstore → veto → household, so a rescued product never reaches the
      map. `Saaten & Körner` (dm's GARDEN SEED packets, "Saaten, Zucchini (Zuboda)") looked like
      a map entry and changed nothing — `zucchini`/`rucola`/`feldsalat` are rescue tokens, so the
      packets were being served in the **Vegetables** chip. The fix is a `_RESCUE_VETO` token,
      and it is the **brand** (`stadt land blüht`), not a bare `saaten`: that is a substring of
      "Meisterbrot mit Saaten" and "Kerne-Saaten-Granola", and the bakery rescue exists precisely
      to pull breads out of a non-food path.
    - **The drugstore step MAY return a food slug** — `_food_rescue` already does from the same
      branch — and must, for `Tee`/`Herzhafte Brotaufstriche`/`Bonbons & Fruchtgummi`: layer 1
      can never fall through, so nothing downstream could rescue them. The
      "every drugstore slug is a real category" test now carries an explicit allowlist for these
      rather than being relaxed, so a typo'd slug still fails.
    - **Three leaves simulated and REJECTED**: `Beautyhelfer` (a CONTAINER — refill bottles AND
      a makeup tool that already resolved correctly; mapping it DEMOTED a right answer),
      `Selbstbräuner` (spans face and body), and `Lipbalm` (would move 8 already-correct rows
      body→face for no blob reduction and disagree with the `lippenbalsam` rule; the face/body
      split on lip care is pre-existing and needs its own diff).
