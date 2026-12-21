# Categorization

The layered classifier in `backend/app/categories.py`: its rules, audits and rejected signals.

Moved word for word from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.
Cross-reference: "the CI/CD note" is in `docs/DEPLOY.md`.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## The path-aware classifier

- **Categorization is path-aware** (`app/categories.py`): for flyer offers,
  Bonial's `categoryPaths` is the primary signal (non-food level-1 node →
  household; product node → category); coupons + brand-only flyer food fall back
  to the keyword/brand layer. `category_path` is stored, so the recategorize
  backfill (`python -m app.scripts.recategorize` / `POST /api/recategorize`)
  reproduces results without re-scraping. Watch for substring traps (e.g. "li**mett**e")
  and flavour words ("Mango"/"Pfirsich") stealing categories — guard them.
  **Don't hand-trace the layers — ask `explain()`** (2026-07-28). `categories.explain(name,
  brand, path, unit)` returns the category PLUS a per-layer verdict: which rule decided (with
  the matched token and its `table` + `index`, since repeated slugs mean a slug names no
  rule), which layers were **skipped and why** (`no_category_path` for 1/3, `no_unit` for 2b),
  and — the useful part — what the **losing** layers would have said. "Heinz Tomatenketchup"
  reports L5 winning `pantry` via `_OVERRIDES[5]` "ketchup" while L6 would have said
  `vegetables` via "tomate": that's how you tell a wrong rule from one correctly holding the
  line. Surfaced as **`GET /api/offers/{id}/category-trace`** (adds `stored_category` vs
  `computed_category` + a **`stale`** flag — categories are persisted at scrape time, so a row
  can predate a rules change) and **`GET /api/offers/category-traces?plz=`** (bulk, mirrors
  `/api/offers`' dedup+validity so ids line up; trimmed to ~1.3 MB by dropping nulls, `name`,
  `where`-on-misses and all `inputs` but the path — the per-offer one keeps the full shape).
  In the app it's the **"Why this category?"** button in the deal detail, prefetched into its
  own `traceCache` beside `payloadCache`. This also **closes the old `category_path` gotcha**:
  `OfferOut` still doesn't expose it, but the trace does — so "this offer has no path" is no
  longer a guess. **`classify()` and `explain()` share one table walk** (`_layers()` generator
  + `_winner()`); `classify` stays lazy and short-circuits, `explain` pulls every layer. Never
  rewrite `classify` as `explain(...).category` — measured ~3x on a path that runs once per
  scraped offer, and a test counts the table scans to stop exactly that.
  **`_PATH_MAP` was expanded from a live taxonomy survey** (beverage spirit/…marken
  nodes, bread types, produce, sausage subtypes, würzmittel/salatdressing, …) + more
  single-category brands → **"Other" ~11% → ~1%** (12/1056 live). The leaf is *often a
  brand* (Lidl/EDEKA dump into a `Marken > Marken Lebensmittel > {brand}` subtree), so
  the path only helps when an *intermediate* node is a real category; brand-leaf paths
  stay on the brand/keyword layers (multi-category house brands like Gut&Günstig /
  Deluxe / Dr.Oetker / Milbona / **MILSANI / Trader Joe's / Meine Metzgerei** are deliberately
  left there). **ALDI leans on those layers hardest**: its paths dead-end at *generic* nodes
  (`… > Marken > Marken Lebensmittel`, `… > Produkte > Lebensmittel`) carrying no category —
  not a *mis-file*, so it needed brand/keyword entries, **not** `_FORM_OVERRIDES` guards
  (9.4% → **0.8%** "other"; it also rescued 25 stored offers on the OTHER chains — Philadelphia
  ×11, Storck, and Nürnberger Rostbrat**würste**, which the bare `wurst` keyword missed on the
  umlaut plural → now `würst`). Space-guarded keys are load-bearing: `"tuc "`/`"joie "` (brands
  are matched as **substrings**, so a 3–4 letter key fires mid-word — cf. `"lorenz "`/`"wasa "`)
  and `"suppe "` (pantry is second-to-last, so a bare `suppe` would swallow Suppengrün). To re-survey, fetch a
  publisher's brochure pages and tally `products[].categoryPaths`.
  **The flyer CAPTION is a classification signal — `classify(name, brand, path, unit)`**
  (2026-07-17, `_CAPTION_SIGNALS`, layer **2b**): the product NAME is a marketing string that lies
  — a flavour word in it steals the product ("Bauer Diplomat Paprika" is a **cheese**, "Müller &
  Müller Truthahnbrust mit Paprika**rand**" is **poultry**, "GUT&GÜNSTIG Apfeldreieck" is a
  **pastry**) — while `Offer.unit` holds the source's caption, which states the product's own
  designation ("55% Fett i. Tr.", "der leckere Geflügel-Aufschnitt", "Blätterteig mit einer
  Füllung aus Apfelstückchen"). It was stored all along and unread. Runs **after** the name
  form-words (proven/specific) but **BEFORE the path**, because the path is frequently mis-filed (a
  cheese under `Gemüse > Kohl`, a pastry under `Obst > Weintrauben > Rosinen`). Signals must be
  **designations, not ingredients**, and each was diffed over all stored offers before being kept —
  **deliberately rejected and pinned as tests**: bare `frischkäse` (moves a Coppenrath *cheesecake*),
  bare `schmelzkäse` (a snack box that merely *contains* some), `plunderteig`, `gebäck`,
  `rindfleisch` (hits mixed Bratwurst, which is legitimately pork). `unit` is optional, so old
  callers are unaffected; `run.py` passes `raw.unit`, `recategorize` passes `offer.unit`. Full-DB
  diff: **107 offers moved, 0 regressions**; live `other` 7.4%→6.5%. **Poultry sausage was the
  biggest cluster** (~20): the source files it under `Wurstwaren > Wurst > Brühwurst` /
  `Fleisch > Fleischzubereitungen` → pork, and a path beats a keyword, so `geflügel`/`hähnchen`/
  `putenbrust`/`truthahn` are now L2 form words (proven: the *same* product is poultry via a brand-leaf
  path and pork via a Wurstwaren path).
  **Substring guards + multi-category brands (2026-07-17, PR2 of the audit, 78 offers moved, 0
  regressions, `other` 6.9%→6.8%)**: German compounds mean a keyword *should* usually fire mid-word
  (`Bratwurst`→pork), so only *coincidental* matches get a space guard, each pinned to the product
  that proved it AND the sibling that must survive: `"milka "` (vs Milkana, a cheese), `"trolli "`
  (vs Trollinger, a wine), `"limo "` (vs Limonaie, an ALDI lemon *biscuit*), `" spezi "` (vs
  Spezialsalz/-mehl/Käsespezialitäten), `" sekt"` (vs In**sekt**enabwehr), `" angus"` — **left
  UNPADDED on purpose** because the real beef hyphenates (`Black-Angus-`) and the plant it clashes
  with (`Lavendel angustifolia`) is already caught by its non-food path, so a guard would cost a row
  and save none. New L2 form words rescue mis-filed *paths*: `dicksaft`/`goldsaft`→pantry (a syrup,
  not a juice — `saft ` only guards the trailing side), `ganze bohnen`/`iced coffee`→soft (coffee a
  multi-category brand was filing as ice cream), `weinschorle`/`oder alkoholfrei`/`auch alkoholfrei`
  →alcoholic (a multi-variant *beer* offer is not an alcohol-free product), `lachsschinken`/
  `fleischkäse`→pork, `croissant`→bakery, `topfpflanze`→household (an artificial plant the source
  files under `Würzmittel`). **Multi-category brands** removed from `BRAND_CATEGORY` (a brand entry
  beats every keyword, so it mis-files every brand-leaf-path product): `rondo` (Bahlsen biscuits AND
  Röstfein coffee → all live rows coffee). **Deliberately KEPT despite spanning categories** (each
  pinned by a test so the "cleanup" can't land silently): `mövenpick` (ice cream AND coffee — its
  coffees are rescued a layer *earlier* by the `ganze bohnen`/`iced coffee` form words, while a bare
  "Edle Komposition" has no other signal and would fall to `other`) and `kerrygold` (butter AND
  cheese — its cheeses are saved by a Käse *path* (L3) or `reibekäse` *caption* (L2b), both before
  the brand map; **not** by "Käse" in the name, which is L6, after the brand). New brand-indexed
  drink-path fix: the source indexes some paths as `Bier > Biermarken > <brand>`, dumping a ham
  (`Radeberger Premium-Lachsschinken`) or fish (`Golden Seafood …`) into alcoholic — 117 offers sit
  under those nodes, the L2 form words rescue the ~6 wrong ones. **REJECTED and pinned**: a bare
  `alkoholfrei` *caption* signal (~30 real beers carry "auch/teilw. alkoholfrei" as a variant note →
  would empty the beer aisle into soft_drinks). Also a **free CI gate**: `verify_deals.py` now flags
  self-disagreeing products (same name, two categories) — see the CI/CD note. **`classify` order
  (7 layers)**: non-food path→household, **`_FORM_OVERRIDES`** (limonade/saft/joghurt/
  chips + the poultry words above — definitive *form* words that beat even a *mis-filed* food path, e.g. the source
  tags "Bananenchips" under Obst; also guards mis-files of `jägermeister`→alcoholic and
  `möhre`→vegetables that the source dumps under `Dessert>Eis`. **The 2026-07-15 cleanup added
  more L2 guards** for items the source buries under a food node so only L2 can beat the path:
  premixed/spirits →alcoholic (`havana club`, `nordhäuser`, `hard seltzer`), pet →household
  (`dental`, `hello my cat`, and **pet food** — see below), and `drumstick`→poultry (breaded chicken dumped in
  `Knabberzeug>Sticks`). Also: `"knusper"` was **removed** from the snacks keywords — it's a
  coating adjective (matched cat food/nuggets/bread, 0 real snacks); specific `knusper*` lines
  are pinned (`knusperdino`→poultry, `knusperjung`→bakery). And `BRAND_CATEGORY` `"lorenz"` →
  `"lorenz "` (trailing space) so it stops swallowing `Lorenzo` (cf. `"wasa "`)), food taxonomy
  node, brand map,
  **`_OVERRIDES`** (flavour words like sekt/choco — after the brand so Häagen-Dazs Chocolate
  stays **ice_cream**, not sweets), keyword rules.
  **The 2026-07-29 IMAGE audit** (contact sheets of all 1086 distinct food-category products,
  built from `Offer.image_url`, 100% coverage) found the class a keyword audit structurally
  cannot: a product whose name, brand, path AND caption all read plausibly for the wrong
  category. 4 PRs (#115–#117 + #118), **~230 rows / ~105 distinct products, 0 regressions**;
  live "other" 4.3% → ~2%. Examples that only a photo settles: `Apfeltasche` (apple-turnover
  PASTRIES) and three `Apfelmus` (JARS) in Fruits, `Milsani Erdbeere` (a rack of SKYR pots) in
  Fruits, `Pick Paprika Kolbasz` (Hungarian SALAMI) in Vegetables, `Berliner Buletten`
  (MEATBALLS) and `Tillman's Toasty` (breaded CHICKEN) in Bakery, `Käsewiener`/`Käsebeißer`
  (cheese-FILLED SAUSAGES) in Cheese, `Metten Roastbeef` (BEEF) in Pork, and EDEKA's
  `Mais-/Dinkel-/Reiswaffeln` (savoury crispbread) in Sweets.
  **A new trap class: the source sometimes attaches a path from an ENTIRELY unrelated domain**
  — a rucksack under `Schaumwein > Sekt` (served as Alcoholic), a Zott Monte under `Hautpflege
  > Creme` and Capri-Sun syrup under `Reinigungsmittel > Spülmittel` (both buried in
  Household). The classifier follows it faithfully. They're findable because the *same*
  product arrives with a correct path from another chain — so the **self-disagreement check is
  a detector, not just a CI gate**. Run `classify(name, brand, None, unit)` vs
  `classify(..., path, ...)` and look at the disagreements.
  **Sharpen that detector by keeping only the CONFIDENT contradictions** (2026-07-31): raw, it
  returns ~1220 groups, almost all of them the path correctly improving on a nameless product
  (a T-shirt `other`→`household`). Drop every pair where either side is `other`/`household` and
  it collapses to **148 groups / 370 rows**, where one of the two answers must be wrong — that
  is the reviewable list.
  **A path node that names a CUT or a FORM instead of a product kind is the same bug as a
  brand-container node.** User-reported: "Schweine-Nackensteaks" served as **Beef**, because
  `_PATH_MAP["steak"] = beef` (L3) beats the `schwein`/`nackensteak` keywords (L6) — but a
  steak is a cut, and pork/turkey/salmon all come as steaks. Same for `Knabberzeug > Sticks`,
  which holds coffee sticks, cheese sticks AND ice sticks. **The fix is the SPECIES (or the
  real kind) at layer 2, not deleting the node**: deleting `steak` drops "Scotland Hills Cowboy
  Steak" onto its parent `Fleischzubereitungen` → pork, trading one wrong answer for another,
  and deleting `sticks` is a measured **no-op** (its parent answers `snacks` identically).
  Both are pinned by tests. Also watch for a leaf that isn't in `_PATH_MAP` at all —
  `Alpenmilch` (Milka chocolate → dairy) and `Lichtenauer` (Zespri kiwi → soft_drinks) inherit
  from a mapped PARENT, so only L2 can reach them; and `puten-` with a hyphen missed the
  source's un-hyphenated `Putenhackfleisch` leaf.
  **Order is part of these rules**: the new `schwein` entry sits AFTER the pet guard, or a
  Meer**schwein**chen food becomes pork. **`bananen` was simulated and REJECTED** (pinned):
  it fixes bananas mis-filed under `Milchprodukte > Milch` but drags a
  "Bananen-Kirsch-Getränk" out of soft_drinks — it needs a negative guard the L2 table can't
  express.
  **Preserved produce leaves the FRESH chips** (user's convention): jarred/canned → pantry,
  frozen → frozen, at layer 2 for *named* products (canned is a definitive *form* and must beat
  the produce path and brand — `Bonduelle` is mapped to vegetables, so a layer-5 override never
  gets a turn), **plus a POST-LAYER caption redirect for the rest** (2026-08-15, `_redirect`).
  Every rule answering `fruits`/`vegetables` matches the NAME or the PATH, and neither can tell
  a jar from loose produce, while the caption states it outright — so the redirect runs after
  the walk, in `_decide`, which `classify` and `explain` BOTH call. That shared call is now the
  thing keeping them in agreement: once an answer can be overridden post-walk, `_layers` +
  `_winner` no longer guarantee it. It cannot be a layer — `_winner` takes the FIRST decided
  layer, so anything after L3/L6 is unreachable and reaching it would exhaust the generator,
  which is exactly the de-lazification a test forbids. **The gate is the winning SLUG, not the
  token, and that is load-bearing**: `-glas` is not right-bounded and really does fire inside
  "Bubble-Gum-Glasur", a stored ice lolly. It outranks every layer, so a future layer-2 guard
  meaning "this jarred thing really IS a vegetable" would be silently overridden. Layer 1's old
  special case is **gone** — verified redundant by blinding `_preserved_caption` and re-running
  over all 17,018 stored rows for an identical result, and its removal *improves* the trace
  (layer 1 now reports the rescue token it actually matched, with the override recorded beside
  it). `ClassifyTrace.redirect` carries it; `layers` stays exactly `LAYER_ORDER`. Full-corpus
  diff: **20 rows / 15 distinct products moved, 0 regressions.**
  **Three signals were simulated and REJECTED, each pinned by a test** — the simulation is the
  point, all three looked obviously right: a bare `brotaufstrich` caption (a USE, not an
  identity — it moved Fleischsalat/Eiersalat out of pork and the Brunch spread out of cheese);
  a bare `tiefgefroren` caption (**84 rows** — it emptied ice_cream, fish and poultry into
  frozen: *the freezer is a shelf, not a category*); and a bare `grilltaler` (Grillmeister's is
  a MEAT patty, only Milram's `hotties` is cheese). **A `_FOOD_RESCUE` substring trap nearly
  shipped**: `weine` is inside `Schweine-`, so an unguarded token made a Schweinebraten under a
  pet path ALCOHOLIC — rescue nouns that are substrings of a common compound need a space guard.
  **Two more structural causes the later sheets exposed.** (1) **A BRAND at layer 4 beating the
  truth**: `mövenpick`→ice_cream sent its whole *coffee* range (`Kaffee`, `Kaffeekapseln`, `Der
  Himmlische`) to Ice Cream, and `baileys`→alcoholic made `Baileys Muffins` a liqueur. The
  documented "its coffees are rescued a layer earlier by `ganze bohnen`/`iced coffee`" only
  covered part of the range — a mitigation that looked complete and wasn't. Multi-category
  brands need their *other* categories pinned at **layer 2**, which is the only layer above the
  brand map. (2) **A brand-container PATH node**: the source files regional Thüringen food under
  `Wasser > Wassermarken > Thüringer Waldquell`, so Senf/Leberwurst/Rostbratwurst/Schinken/
  Mirabellen were served as **soft_drinks**. **Deleting the offending node from `_PATH_MAP` does
  NOT fix that** — the leaf→root scan falls through to the parent (`Wasser`, also mapped). Only
  layer 2 beats a path; removing a node helps only when its parent is unmapped.
  **The 2026-07-31 PHOTO AUDIT re-ran the contact sheets over all 1403 served products** (PRs
  #132–#134, ~102 products, 0 regressions) and found two whole blocks the earlier pass had
  never looked at. **`household` is where food hides** — the app puts it behind the Non-food
  toggle, so an edible product there is invisible: Babybel, a 5 l beer keg, Senseo pads, two
  poultry bratwursts, fresh peppers, hummus. Each needs a `_FOOD_RESCUE` token, because layer 1
  decides on a non-food path and never falls through (so a test for one MUST pass a non-food
  path — a pathless call proves nothing).
  **Pet food now resolves to the `pet` chip, not `household`** — measured, not assumed: `pet`
  IS served in the grocery vertical, so the guard (written before that category existed) was
  disagreeing with itself, some pet products reaching the chip while 16 sat behind the toggle.
  `topfpflanze` and bare `dental` stay household so a houseplant and human dental care aren't
  dragged along.
  **Ready-meals convention (user's call, widened twice): `ready_meals` is anything served as a
  finished single serving** — canned Eintöpfe, deli salads (Eiersalat/Fleischsalat, 2026-08-03),
  and a counter **`fischbrötchen`** (2026-08-03). A *spread* stays `pantry` and a cake **mix** is
  an ingredient. `fischbrötchen` must sit **above** the `matjes` guard in `_FORM_OVERRIDES`, or
  "Fischbrötchen Rauchmatjes" is claimed by it and the same product lands in two chips — the diff
  caught that, reading the table did not.
  **Drinking yoghurt and kefir are `dairy`** (user's call, reversing PR #105's placement of
  MILSANI Activedrink in soft_drinks) — listed with the sibling forms so it's a convention, not
  a one-product patch. A juice or an isotonic drink must still be `soft_drinks`; both pinned.
  **A token rejected at one LAYER can be correct at another** (2026-08-03): `nutella` stays
  rejected as an L2 form word (it claims the ice cream and the biscuit) but ships as a
  `_FOOD_RESCUE` token, because that table only runs inside the layer-1 non-food branch — the
  ice cream and biscuit arrive on FOOD paths, so the gated rule cannot reach them. Record the
  layer a rejection applies to, not just the token.
  **The last four conventions (user's calls, 2026-08-03)**: **breaded cheese is `frozen`**
  (Mozzarella-Sticks / Back-Camembert / Mini-Backkäse — it was split, served as `cheese` at one
  chain and `snacks` at another, so leaving it alone was not a stable answer; plain *baked*
  cheese is not breaded and stays `cheese` — Ofenkäse, Grillkäse, Pfannenkäse). **Industrially
  packaged, individually-portioned cake is `sweets`** — only the FORMATS are named (`muffin`,
  `donut`, `kuchenriegel`, `mini-kuchen`; baklava already resolved there) because *shelf-stable*
  has no signal in the feed: the fresh ones say "Gekühlt" and the packaged ones say nothing, and
  **absence of a word is not evidence**. A bare `kuchen`/`torte` was simulated and REJECTED — it
  drags the savoury Flammkuchen, the chilled Schichttorte/Frischkuchen and the in-store-bakery
  Kuchenglück out of `bakery`. The `donut` token needs a **`pizza-donut` guard above it** (a
  savoury cheese-filled snack whose `Hartkäse` path L2 would otherwise beat). **Every rice cake
  stays in `snacks`, chocolate-coated included** — one product line in one chip; pinned so a
  later audit doesn't "fix" it.
  **A living plant named after its fruit is not produce — and the guard must be a `_RESCUE_VETO`
  token** (2026-08-03). "Heidelbeere im Topfcover", a 50 cm blueberry BUSH, was served in the
  **Fruits** chip: `heidelbeere` is a rescue token, the plant arrives on a garden path, and layer 1
  decides and never falls through — so the `topfcover` → household entry added at layer 2 by an
  earlier audit **could never reach the product it was written for**. Pathless it worked, which is
  exactly why a pathless test would have passed. Same probe found a porcelain **`Kaffeebecher`** in
  the Coffee chip (the deliberately-bare `kaffee` rescue token). A bare `becher` is unusable —
  Becherovka is a liqueur, Knorr Snackbecher is pantry, Jacobs Instant-Becherportionen is real
  coffee — and `im topf` was rejected as too broad for future "X im Topf" meal names.
  **Grocery chains sell drugstore goods, and nothing was routing them** (2026-08-03 photo
  audit, 86 products): ~60 cosmetics/cleaning/pet products sat in the GROCERY vertical's
  `household` chip. `_DRUGSTORE_RULES` gained tokens for fragrance/hair/face/body/health/baby/
  cleaning/laundry/pet, **appended not inserted** — at the front, a new `duschgel` token beat
  the existing `shampoo` rule and sent a "2in1 Shampoo & Duschgel" to body.
  **A broad token is only shippable if its false positives are NAMEABLE**: `bananen` went from
  rejected to shipped because `bananen-kirsch` could be guarded above it, while `nutella` (jar
  vs ice cream vs biscuit) and `yogurette` (chocolate bar vs Stieleis) stay rejected because no
  substring separates their forms. All three are pinned with the reasoning.
  **A brand whose names are what it IMITATES needs layer 0 or 2**: Violife sat in the brand map
  as cheese and a MYVAY "Chicken-Style" tub was poultry — both are vegan-only, so they belong in
  `vegan.py` (layer 0), which also pulled 6 more MyVay products out of household.
  **`bananen` ships now, and a blanket `brotaufstrich` still does not.** The flat table can't say
  "not a drink" / "not margarine", but a GUARD ENTRY ABOVE the token can — that is how `bananen`
  went from rejected to shipped. `brotaufstrich` was re-simulated and still drags Rama out of
  butter and Brunch out of cheese, so the specific products are named instead.
  **A repeated key in a dict literal silently keeps the LAST one** — a second
  `_FOOD_RESCUE["poultry"]` ate the first with no error, and a redefined test function dropped a
  previous audit's cases from the run. A test now parses the module and fails on duplicate keys
  in `_FOOD_RESCUE`/`_PATH_MAP`/`BRAND_CATEGORY`; ruff's F811 covers the test-file half.
  **An ordered table can hide a rule that CANNOT FIRE, and two tests now catch it** (2026-08-04,
  after the class showed up three times in one day — the potted blueberry bush, a porcelain mug,
  and toilet roll). Both live in `test_categories.py`:
  - **`test_no_rule_is_shadowed_by_an_earlier_one_with_a_different_slug`** — these tables match
    `token in text`, so a later token is unreachable when an EARLIER token is a **substring** of
    it. Substring, not equality: `torte` swallowed `tortellini` (a brandless, pathless Tortellini
    served as **bakery**), `shampoo` swallowed `babyshampoo`, `feuchttücher` swallowed
    `feuchttücher baby`, and `protein-pulver` swallowed `high-protein-pulver`. A **same-slug**
    repeat stays legal — that's the guard-restated-in-its-semantic-block idiom used throughout.
  - **`test_the_two_drugstore_tables_do_not_drift_further`** — a RATCHET. A drugstore product
    reaches layer 1 only by arriving on a non-food path, and layer 1 never falls through, so a
    drugstore token that lives only in `_FORM_OVERRIDES` is unreachable **by construction** (it
    still fires for a pathless copy, which is why the drift is silent). 31 of 40 were in that
    state; the allowlist names them, a 32nd fails, and a **stale** entry fails too. Mirroring one
    into `_DRUGSTORE_RULES` needs the usual full-corpus simulation — `vogelfutter` would turn a
    "Vogelfutterhaus" (a bird feeder) into pet food.
  **`other` is NOT hidden by the app's Non-food toggle — only `household` is** (2026-08-08, the
  finding behind that week's audit). `dealFilters.ts` filters exactly one slug
  (`o.category !== 'household'`), so any non-food product that lands in the `other` FALLBACK
  renders in the middle of the grocery list. Of the 25 served `other` offers that week, **8 were
  non-food** — two Pokémon toys, a deck chair, two children's books, a craft set, a set of plastic
  boxes and a **mobile-phone plan**. So the `other` chip is worth auditing even when its *rate* is
  healthy (it was 1.7%, unchanged from the previous audit): the number says nothing about whether
  the contents belong. Audit it by contents, not by rate. **Non-food fixes go in the LAST `_RULES`
  tuple (`household`)**, where a token can only ever catch a product that would otherwise fall
  through to `other` — zero-regression by construction, the same argument as the drugstore step
  inside layer 1. 25 → **2** served, 0 regressions over 8,310 stored products.
  - **A food-root path can hide a non-food product from layer 1 entirely**: the source files Lidl's
    SIM under `Lebensmittel und Getränke > … > LIDL Connect Classic`, so the non-food branch never
    sees it and only a name rule can reach it. A pathless test would pass without proving that.
  - **The caption can be the ONLY handle**, because the source truncates titles: "EDEKA
    Genussmomente" is the entire stored name — the flyer's "Teigwaren" line is dropped — and
    `versch. Ausformungen` (pasta SHAPES) resolves it. 21 of the 22 stored offers carrying that
    word were already pantry, which is about as strong as caption evidence gets.
  - **Rejected, each pinned with its counter-example**: `kohl` (fires inside Holz**kohl**e, and
    household runs LAST so charcoal would land in produce); `kräuter` (54 rows across **13**
    categories — Kräuter*likör*, Bresso, Kräuterbaguette); a `saucen` CAPTION (matches "Chicken
    Nuggets **mit Pommes und Saucen**" — the sauce is an accompaniment, the standing
    designation-not-ingredient rule); `pizzateig` (spans four categories, rejected before too).
  - **Two mechanism claims I wrote were wrong and the sabotage harness caught both** — worth
    knowing because each *reads* as obviously right: the Alesto pecans are protected from a
    `pekannuss` rule by the **brand map at layer 4**, not by bakery-before-snacks ordering (an
    UNBRANDED pack has nothing above layer 6 and is the real discriminator); and the Florette goat
    cheese is held by **two** independent cheese captions, so no single-token sabotage can prove
    that test bites — it takes dropping the caption block.
  - **Deliberately left in `other`, both real judgement calls**: "CHEF SELECT Mini Schnitte"
    (photo: breaded chicken — but the source truncated "…/Schnitzel Hähnchen" out of the name, so
    the only evidence is one flyer image, and `schnitte` spans 8 categories incl. Milch*schnitte*);
    and "Süßes Frühstück", an in-store café breakfast set whose siblings are split household/other
    in the stored data, so there is no stable answer to copy.
  **The 2026-08-09 week refilled `other` to 63 (4.3%) and one pass emptied it to ~1** (86 distinct
  products moved over a 9,582-product corpus, **0 regressions**). Nearly every row sat on a
  brand-leaf path, so only name/caption rules could reach them. Three durable lessons:
  - **A "rescue" out of `other` is NOT automatically a right answer, and the simulation scores it
    as a free win.** A candidate `président` → cheese read CLEAN against the corpus — no product
    left a real category — because the product it was about to break, **"Corsaire Réserve du
    Président" (`Frankreich trocken 0,75-l-Fl.`, a WINE)**, was already sitting in `other`. It
    only surfaced from reading the list of what actually MOVED. Shipped as `président carré`.
    So: read the moves, don't just count the conflicts.
  - **Check which layer really holds a product before writing the reason down.** The comment for
    `oreo` → sweets first claimed the Oreo *Stieleis* was protected by `ice_cream` being an
    earlier `_RULES` tuple. `explain()` says layer **2** decides (`stieleis` in
    `_FORM_OVERRIDES`), so those tuples never get a turn. `stieleis` also appears **five** times,
    so — like the Florette cheese — no single-token sabotage can prove that test bites.
  - **Distinguish a load-bearing rejection from a precautionary one.** `carré`, `président` and
    `lyttos` genuinely collide (their products carry no usable path). `paula`, `cashew` and
    `beren` are each held by a real layer-3 path today, so the narrower tokens that shipped buy
    independence from that path rather than fixing a live collision — say which is which.
  **The 2026-08-09 PHOTO SWEEP over all 1,843 served products** (4 reviewers, 109 contact
  sheets) found ~150 candidates; the shipped subset moved **146 distinct products, 0 unintended
  regressions**. Three structural results worth more than the rows:
  - **`household` is still where food hides, and it is decided at LAYER 1.** 26 edible products
    were sitting there — raw pork chops, chicken legs, prawns, plums, grapefruit, coffee pads,
    an iced tea — because the source hangs them off absurd non-food nodes (chicken legs under
    `Elektronik und Technik > Marken > Samsung`, prawns and plums under `Tierbedarf > Marken für
    Tiere`). Layer 1 never falls through, so **only `_FOOD_RESCUE` can reach them** and a
    pathless test proves nothing. Same for pet food on a `Tierbedarf` path: it needs
    `_DRUGSTORE_RULES`, not the layer-2 pet guard, which never gets a turn.
  - **The counter sandwich was ONE CLASS scattered over five categories** — a filled roll sold
    by the Stück read `fish` / `pork` / `poultry` / `cheese` depending on which filling word
    won. One `ready_meals` entry fixes the class, extending the existing `fischbrötchen` call.
    It must sit in the TOP guard block: appended at the end of `_FORM_OVERRIDES` it was dead
    code for every product it was written for.
  - **Two rules I appended were dead on arrival and the RATCHETS caught both**: `joghurt
    dressing` (shadowed by `joghurt` above it) and a layer-2 `pet` token that needed mirroring
    into `_DRUGSTORE_RULES`. Write guards ABOVE the token they protect, and re-read the two
    ratchet tests before appending anything.
  **What a photo CANNOT settle, and must not be guessed**: Carlsberg 0.0 and Peroni 0.0 show
  "0.0" only on the image — the stored name is "Carlsberg BEER", and both brands also sell real
  beer, so there is no text signal and they stay as they are. `clausthaler` shipped because that
  brand makes nothing else. Deferred with findings recorded but not yet shipped: Sol & Mar's
  Spanish range (cured meats/paella/croquettes scattered across pantry and bakery), five
  in-store bakery breads sitting in `pantry`, preserved produce in the fresh chips, and ~29
  drugstore-aisle products still in `household`.
  **Drugstore `household` at 63% was CORRECT, not a mapping gap** (same week; corrects a note in
  this file that guessed "dm's leaves rotated"). Broken down by source leaf, **102 of 131** rows
  were children's clothing (`Kinderpullover & -shirts` 45, `Kinderhosen` 32, …) — dm was running a
  clothing clear-out, and household is the right answer for a T-shirt. Only 4 rows were real
  misses, all from `_DRUGSTORE_PATH_MAP` being an **exact per-node lookup**: dm sends ONE flat
  leaf, so `Gesichtspflege für Männer` shares no key with the `gesichtspflege` entry sitting right
  above it and has no parent to fall back to. A test now pins the clothing as correct, so a future
  audit doesn't chase the percentage.
  **A drugstore product with NO path could not reach its aisle at all, and the ratchet was
  guarding the smaller half of the drift** (2026-08-09). `_DRUGSTORE_RULES` runs INSIDE layer 1,
  which only a **non-food path** reaches, so **226 of its 237 tokens were dead for a pathless
  product** — a pathless "Formil Feinwaschmittel" matched `waschmittel` in the `_RULES`
  household tuple and stopped there. `test_the_two_drugstore_tables_do_not_drift_further` only
  ever checked the opposite direction (31 layer-2 tokens dead for a *pathed* product).
  - **The fix is data, not a new layer.** `_RULES` is already ordered first-hit-wins with
    `household` LAST, so `_RULES[-1:-1] = …` splices the aisles in immediately before it: every
    food tuple has had its turn, and an aisle token can only catch what was going to be
    `household`/`other` anyway — zero-regression by construction. Splicing (not copying) keeps
    ONE source of truth so the two placements cannot drift.
  - **Live impact is small and that is worth knowing before repeating the work**: 5 products
    moved (Formil, two Pampers, a dishwasher salt, a body mist). Nearly every drugstore product
    really does arrive with a non-food path. The value is that the 226 tokens stop lying.
  - **German compounds hide a toiletry inside a food word**, so the aisles need GUARDS above the
    food tuples: `mundwasser`/`gesichtswasser`/`mizellenwasser` (vs `wasser`), `zahnpasta` (vs
    `pasta`), `körpermilch`/`sonnenmilch`/`muttermilch`/`scheuermilch` (vs `milch`),
    `hustenbonbon` (vs `bonbon`), `wasserenthärter` (vs `wasser`). Every one is already correct
    today via its path — which is exactly why the guard is needed now, since the failure is
    invisible until a chain ships one without a path.
  - **Nine tokens were DELETED from the household tuple** (`shampoo`, `duschgel`, `zahnbürste`,
    `rasierer`, `windel`, `weichspüler`, `spülmittel`, `spülmaschinen`, `waschmittel`): they
    predate the drugstore aisles, which now own them, so the copies were dead code.
  - **Still open**: `BRAND_CATEGORY["nivea"] = "household"` decides at layer 4 and outranks these
    guards, so a pathless "Nivea Sun Sonnenmilch" is still household. Nivea spans body/face/sun,
    so re-pointing it needs its own corpus diff.
  **The 2026-08-11 pass shipped the queue the 08-09 sweep had adjudicated but held back**
  (100 offers moved, 0 unintended). Two structural notes:
  - **~50 drugstore products were sitting in `household` needing TOKENS, not reachability.**
    They carry a `Drogerie und Haushalt` path, so they already reached layer 1 — the opposite
    half of what PR #155 fixed. Any test for them MUST pass a non-food path; a pathless call
    proves nothing about `_DRUGSTORE_RULES`. **Brands that span aisles stay out** (garnier →
    hair/face/body, isana → face/body/health, cien → makeup/tools, lacura → body/makeup); the
    product-type word is used instead. Single-aisle brands are safe (Colgate, Elvital, Pantene,
    Taft, Tetesept).
  - **Feminine hygiene resolves to `body`, and that was the corpus's ANSWER, not a new call**:
    all 9 stored Slipeinlagen rows already said body while the Camelia/Carefree strays sat in
    household. Same for Weleda Skin Food (body on one row, household on another). When a
    convention is already implied by the majority of stored rows, align to it rather than
    inventing a third answer — and say in the test that it is an alignment.
  - **Two substring traps**: no bare `insektenschutz` (LIVARNO's Dachfenster-/Alu-Insektenschutz
    are window and door SCREENS), and `raid essentials` in full because a bare `raid ` sits
    inside "Hyd**raid ** Hydration Helper", a drink. On the food side, no bare `kruste` —
    Krustenbraten/Krustensteaks/Krustenschinken are all pork.
  - **Both ratchets fired and both were right**: the shadowing test caught `wasser` (soft_drinks)
    swallowing `reinigungswasser` and `essig` (pantry) swallowing `essigreiniger` — the
    documented German-compound class, invisible until a chain ships one without a path — and the
    drift ratchet demanded its allowlist be re-derived (31 → **27** tokens).
  - **The preserved-produce redirect SHIPPED 2026-08-15** — see the `_redirect` note above.
    Still deferred: the mixed "Tapas Selektion"/"Tapasplatte", which the sweep read as cured
    meats but whose names do not say so — pinned as a decision rather than left as an oversight.
  **The 2026-09-11 audit ran the path-vs-name contradiction detector as well as reading `other`,
  and it found more** (one PR; over 17,992 stored products: 118 rescued from `other`, 88 unhidden
  from `household`, 43 refined, 0 regressions; this week's grocery `other` went 79 → 6 offers,
  4.9% → 0.4%). What to carry forward:
  - **Run both detectors every week.** Classify each live product with and without its path and
    list the pairs where both answers are real categories: that caught a pomegranate served as
    CHEESE (`grana` ⊂ GRANAtapfel), frozen sugar snaps as sugar (`zucker` ⊂ ZUCKERschoten), a frozen
    Wagner flatbread as cheese, and eggs as a baking ingredient. Then list what is served
    `household` while its name alone says food: ~30 live products, ~90 in the corpus, all invisible
    behind the Non-food toggle. The pathed copies of these were fine, which is what hid them.
  - **Food hides under PROMO and HOUSE-BRAND nodes** (`Aktionen > Vegan`, `REWE > REWE to go` /
    `Feine Welt` / `Beste Wahl`, `Dienstleistungen > Gastronomie`). Exempting the food-only nodes
    from `_path_nonfood` was SIMULATED AND REJECTED (42 regressions): their products already lean
    on `_FOOD_RESCUE`, so skipping layer 1 dropped them to `other`. Per-product rescue tokens
    instead, and a test pins the dependency. Several tokens carry a TRAILING space so the compound
    they begin stays household (`feigen ` vs Feigenkaktus, `müsli ` vs Müslischale, `rotwein ` vs
    Rotweingläser), and `_FOOD_RESCUE` now lists **vegetables before fruits**: it is walked in key
    order, and `pflaume` sat inside Mini-Pflaumentomaten.
  - **Wine is named by grape or region in the late `_RULES` block, never by a `, trocken` caption.**
    Maybach sells an alcohol-free SKU and a Riesling as ONE offer under an `alkoholfreier Wein` path;
    a caption rule would outrank that path on rows no text can decide. `% vol.` WITH the period did
    ship as a caption, since the period separates an alcohol strength from the rejected `% vol`
    (⊂ "20% Vollmilch"). Its alcohol-free guard needs a LEADING space: unspaced, " 0% vol." matches
    inside "40% Vol.", which turned 56 spirits into soft drinks in simulation.
  - **Two conventions, both the user's: the Christmas range is `sweets`** (Lebkuchen, Stollen,
    Dominosteine, Spekulatius: one seasonal shelf), **and breaded fish is `frozen`** (Fischstäbchen,
    consistent with breaded cheese; the stored rows were 13 fish / 6 frozen and the recommendation
    had been fish). Both at layer 2.
  - **Health tokens go in `_DRUGSTORE_RULES`, never beside `protein-pulver` at layer 2.** The drift
    ratchet rejected `whey` there, correctly; spliced into `_RULES`, the drugstore table reaches the
    pathless products and the non-food-path ones alike.
  - **A new token can disarm an OLD test.** Two existing pins would have gone decorative and were
    re-pointed rather than relaxed: the SANSIBAR household-token pin (the new `rioja` token now holds
    its Rioja fixture) and the `Babynahrung` rejection (a new `trinkmahlzeit` rescue takes its Huel
    fixture at layer 1, before any path map runs). Sabotage the old pins a change touches, not only
    the new tests.
  - **Rejected, with a pinning test:** the node exemption; captions `, trocken`, `rotwein` and
    `abtropfgewicht`; mapping the parent `Fleisch in Aspik` (it holds beef in aspic). **Rejected and
    only recorded here:** `fertiggerichte` as a path node (the parent of frozen pizzas, nuggets and
    burger patties: 86 moves), a bare `hot-dog`, and a blanket `rewe to go` rescue (it filed
    cold-pressed juice as a ready meal).
  **Don't hardcode absolute `_FORM_OVERRIDES` indices in tests** — inserting a guard shifts them
  all; derive the index instead (two trace tests were fixed this way).
  **`_FORM_OVERRIDES` is first-hit-wins, so ORDER is part of the fix.** Two guards had to be
  appended *before* the tokens they protect: `edelbrand`/`obstgeist` before `mirabelle` (a
  Mirabellen Edelbrand is a fruit BRANDY) and `matjes` before `senf` (a "Matjes Honig-Senf" is
  herring). Both were caught by the full-DB diff, neither by reading the code.
  **Seven signals were simulated and REJECTED across the audit** — all seven read as obviously
  correct while being typed, and six were only caught by the diff: the three above plus
  `% vol` (a substring of `20% Vollmilch` — it made a chocolate brioche alcoholic) and a
  `fast food` `_PATH_MAP` node (dragged 15 pizzas/burgers/nuggets out of frozen and beef).
  **Simulate every candidate signal over the full DB before adding it; the editor cannot see
  these.** Rebuild the contact sheets from `Offer.image_url` (Pillow + a paced httpx fetch,
  ~16 min for ~1100 images) to re-run the audit on a new flyer week.
  **Pet food never lands in a food chip (2026-07-28, user-reported: "Orlando in Chicken is dog
  food")**: the pet veto (`_RESCUE_VETO`) only ran INSIDE the non-food-path rescue, so a **pathless**
  pet product with a meat word — "Orlando Hundetrockennahrung **Rind**" → beef; "ROMEO Kauknochen aus
  Kaffeeholz" → coffee; "Coshida Knabbersnacks" → snacks — sailed to the keyword layer. A **layer-2
  `_FORM_OVERRIDES` household** guard now catches pet food before the meat/coffee/snacks keywords AND
  before a mis-filed food PATH ("Sheba Katzennassfutter Filets" sits under a `Fisch` node → was fish,
  L2 beats L3). Tokens are the animal-only `-nahrung`/`-futter` stems (`trockennahrung`,
  `nassfutter`, …; baby food is *Anfangs-/Säuglings-/Trink*-nahrung, no match), the chew words
  (`kausnack`/`kaurollen`/`kauknochen`/`kaustange`), `katzenstreu`, and the single-category pet
  **brands** `coshida`/`sheba` — NOT `orlando` (which also sells human Mexican food; its pet lines
  are caught by the tokens). 15 offers moved, all → household, 0 regressions.
  **The same 2026-07-28 audit cleaned five more clusters out of Other/Household** (PRs #103–106, each
  a 0-regression full-DB diff; live "other" 6.9% → **4.4%**): cheese (Rücker/Grünländer→BRAND;
  `maasdamer`/`badejunge`/`tolle rolle`/`harzer` keywords; `reibekäse` rescue); sausage/cured meat
  (`tyrolini`/`sucuk`/`salametti`/`pancetta`/`spanferkel`/`die thüringer`→pork, `teres major`→beef —
  **Block House stayed OFF the brand map**, it also sells garlic bread, the full-suite catch); drinks
  (`bellacrema`→coffee; `rotbäckchen`/`gemüsesaft`/`iso light`/`activedrink`→soft); the Bier-path fish
  rescue gained `lachsfilet`/`backfisch`/`thunfischfilet`, plus `kaugummi`→sweets and `fassbutter`→
  butter; and the long tail (`oatly`/`simply v`/`like döner`→vegan; `bagel`/`simit`/`zwieback`/
  `croutons`→bakery; `pfifferling`/`portobello`→vegetables; `chokis`/`hitschies`/`nippon`→sweets;
  `little moons`/`mochi`→ice_cream; `_FOOD_RESCUE` snacks/pantry += `cashew`/`walnusskern`/
  `reiswaffel`/`quinoa`/`agavendicksaft`). Left in Other on purpose (couldn't reach 0 regressions):
  `mars`/`paula` (Paulaner clash), bare `mandel`, `zetti` (Mazzetti), a blanket Trader-Joe's brand map.
  **Non-food evicted from the produce chips (2026-07-29, L2 `_FORM_OVERRIDES`, 13 rows / 7 products,
  0 regressions)**: the source files **scented bin bags under `Obst > Melone`** (the bags are
  watermelon-scented — it filed the SCENT, not the product), a herb cream cheese under `Gemüse >
  Kohl > Kraut`, and two breads under Obst/Gemüse. `müllbeutel`/`frischhaltebeutel`/`gefrierbeutel`
  →household, `flatbread`/`couronne`→bakery, `remoulade`→pantry, `bresso`→cheese; two bonus rescues
  out of `other` fell out (Schär Flatbreads, POWER FORCE Frischhaltebeutel). This is worth more than
  tidiness now that produce is fully sub-grouped: a sub-group feeds the **Basket's** suggestions, so
  a bin bag left in Fruits becomes a recommendable "fruit".
  **`ice_cream` is split out of `frozen`**
  (the source's `Eis`/`Speiseeis` path nodes + a keyword rule before frozen/sweets with the
  space-padded standalone word `" eis "` — safe vs Fleisch/Reis/Eisberg/Eistee/Eiweiß — plus
  ice-cream brands); `frozen` keeps savoury (pizza/Pommes/fish). ~40 ice_cream vs ~28 frozen/PLZ.
  **`beverages` was split (2026-07-05) into `soft_drinks` (all non-alcoholic — soda/juice/water/
  tea) + `alcoholic` (beer/wine/sekt/spirits)** across all 5 maps (`_PATH_MAP`, `_RULES`,
  `BRAND_CATEGORY`, `_FORM_OVERRIDES`, `_OVERRIDES`); `alkoholfrei` is a `_FORM_OVERRIDES`→soft
  guard so alcohol-free beer/wine isn't filed alcoholic. ~214 soft / ~252 alcoholic for a Berlin
  PLZ.
  **`coffee` was split out of `soft_drinks` (2026-07-19, user-reported)** — it was **27% of the
  category** (117 of 441 stored offers) and a bag of beans isn't a soft drink. Moved across the
  layers: `_PATH_MAP` `kaffee`, a `("coffee", …)` `_RULES` tuple placed **before** soft_drinks,
  `BRAND_CATEGORY` nescafé/nescafe/röstfein, and the L2 `iced coffee`/`eiskaffee`/`ganze bohnen`
  form words (which still beat `mövenpick`→ice_cream). **127 offers moved, 0 regressions**
  (121 from soft_drinks, 4 from household, 2 from other). **Tea deliberately stays in
  soft_drinks**: what the feed carries is ready-to-drink Eistee/Bubble Tea/Kombucha, which really
  is a soft drink. **Two brands measured and REJECTED as coffee keywords** (pinned by tests):
  **`tchibo`** — 7 of its 11 stored rows are household (Tchibo Top, Palazzohose); its clothing is
  shielded by a non-food path, but the *pathless* "Tchibo Snack-Piekser" would follow the keyword
  into coffee. **`melitta`** — also filters and machines ("Melitta Barista" is an appliance).
  **`_FOOD_RESCUE["coffee"]` is a bare `"kaffee"` on purpose**, not the narrower
  `kaffeepad`/`kaffeekapsel`: both give the same answer today, but the narrow form made
  `_RESCUE_VETO` **dead code no test could exercise**. With `kaffee`, removing the veto leaks 7
  machines (Kaffeevollautomat ×3, Filterkaffeemaschine ×2, DeLonghi ×2) — so the guard is real and
  measurable. `"espresso"` is NOT a rescue token: it drags in a "CROFTON Espressokocher" (moka pot).
  `product_group` gains a `coffee` map grouping by **FORM** (Kapseln/Pads/Ganze Bohnen/Instant/
  Eiskaffee/Gemahlen — capsules and beans aren't substitutes, so "cheapest" is only fair within a
  form); the old `Kaffee` group under soft_drinks is gone. Mobile is data-driven (chips come from
  `/api/categories`, and `DISCOUNT_DEFAULT_CATEGORIES` is a denylist so coffee gets the €/kg sort
  default free) — the only mobile edit was `catalog.ts`'s `coffee` item, whose `category` fed
  `basketResolve`'s specificity tie-break. **Three categories added 2026-07-17 (PR3 of the audit, 72 offers moved, 0 regressions,
  `other` 6.8%→6.4%)**: **`other_meat`** ("Lamb & Other Meat" — lamb/rabbit/game; `" lamm"`+
  `kaninchen` MOVED out of `pork`, and it runs before `fish` so **`Lammlachs`** — a lamb loin the
  source files under `Fleisch > Lamm` — stops being caught by the `lachs` fish rule); **`eggs`** (a
  deliberately **thin** chip — only ~2 branded egg offers a week — space-padded `" eier "` so the
  `Eier…` compounds stay put: Eierlikör→alcoholic, Eiersalat→pork, Eierkuchen→bakery, Eierkocher→
  household); **`ready_meals`** ("Ready Meals" — Fertiggerichte/sushi/Maultaschen/döner). ready_meals
  is a **layer-2 `_FORM_OVERRIDES` entry**, not a keyword: the source scatters prepared meals under a
  mis-filed path (`Sushi4You`→Feinkost, `Curry King`→Würzmittel, `iglo Fertiggerichte`→Nudeln) AND
  brands that would win (`frosta`→frozen, a `YOUCOOK … Chicken`→poultry), so only L2 consolidates
  ALL Fertiggerichte into one aisle. **`gekühlt` is NOT a ready-meal signal** — it means "chilled"
  and sits on ~100 fridge staples (butter/cheese/cold cuts); chilled pizza deliberately stays in
  `frozen`. Also **margarine → `butter`** (Rama/Lätta/Deli Reform/Kærgården, an L2 override beating a
  `Margarine` path node that maps nowhere; `"rama "` is trailing-space-guarded vs Ramazzotti, and
  RAMA Cremefine is caught at L1 by its Drogerie path) and **Valess → `cheese`** (vegetarian-not-vegan
  filed by main ingredient, an L2 override beating its `Fleisch > Schnitzel` path). **Chip order =
  `CATEGORIES` dict insertion order** (`GET /api/categories` iterates it), so `vegan` was moved to the
  back of the food chips (per the user); the new chips sit with their neighbours (`other_meat` by the
  meats, `eggs` by dairy, `ready_meals` by frozen). New food categories get the €/kg per-category sort
  default for free (`sort.ts` `DISCOUNT_DEFAULT_CATEGORIES` is a **denylist** = `{household}`), so no
  mobile change is needed — new chips are fully data-driven. Both are a re-classification →
  need a recategorize / re-scrape to backfill — which now means the **weekly pipeline**, since the deployed function has no boot scrape and cannot be made to re-scrape.
  **`vegan` is a cross-cutting category that wins FIRST** (`app/vegan.py` `is_vegan`, a layer-0
  check in `classify` before the household path): explicitly-vegan products (word `vegan`/
  `pflanzlich`, or a **vegan-only** brand — Vemondo/Like Meat/Garden Gourmet/Beyond/…; NOT mixed
  brands like Rügenwalder) move into `vegan`, *out of* their natural category (a vegan cheese is
  filed under vegan, per the user's choice). Running first also rescues plant-based food the
  source mis-files under a non-food path (REWE → household). `vegetarisch` ≠ vegan. ~42/PLZ. No
  serve-time field / mobile change (a plain category, unlike the Bio *filter*).
  **High-confidence food RESCUE from a non-food path** (2026-07-17, `_food_rescue`, gated inside the
  layer-1 non-food check — `_path_nonfood(path) → _food_rescue(name, brand) or "household"`): the
  source dumps real food under **generic** non-food leaves that carry no category — pet-brand nodes
  (`Tierbedarf > Marken für Tiere`), promo/loyalty nodes (`Saison und Events > Payback`), or a bare
  brand (`Marken > REWE Beste Wahl`) — so REWE's regional produce, Deutsche See fish, poultry salads
  etc. became household. `_FOOD_RESCUE` is a curated set of **specific** food nouns (rispentomate,
  nektarine, maishähnchen, roggenmischbrot, deutsche see…) — deliberately NOT the generic produce
  keywords (`salat`/`tomate` would catch a Salatschleuder / Tomatenpflanze). Guarded by `_RESCUE_VETO`
  (plant/garden/clothing/wood/pet words — Traubenhyazinthe, Mango *Kleid*, Kirschholz, "…Knabbermix"
  cat treats). **The gate on the non-food path is what makes it safe**: it fires ONLY when the path is
  non-food, so a *food*-path Erdbeer-Joghurt is never dragged into fruits. 63 offers rescued
  household→food, **0 regressions** (every move was household→a food category), self-disagreement
  1.2%→1.0% (it resolved the Aprikosen/Nektarinen split — some copies were household, some fruits).
  Wholesale root reclassification was **rejected**: `Marken`/`Saison` each also hold genuine non-food
  (Tchibo clothing, SIM cards, grills, gift cards, plants) that would regress to `other`. New produce
  under a pet/promo node needs a `_FOOD_RESCUE` entry (image-verify first — "Aprikosen" under a garden
  brand was real fruit, but an apricot *tree* would not be). **QA a category against its product images**: re-classify from the DB
  (don't re-scrape — `python -m app.scripts.recategorize` syncs stored rows to the current
  classifier), then build a Pillow contact-sheet of that category's `image_url`s and eyeball
  it (that's how 4 mis-filed "fruits" — a peach aperitif, banana chips, lemonade, a yogurt —
  were caught).
