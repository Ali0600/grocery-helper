# Mobile app

Deals screen, filters, basket, history, modals, gestures, caches and the OTA prompt.

Moved word for word from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.
Cross-reference: "the verticals note" is in `docs/VERTICALS.md`. The Options view is in
`docs/BACKEND.md`, Recipes and the Basket's per-item picker in `docs/recipes.md`.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## Sort is per category

- **The sort is PER CATEGORY, not global** (2026-07-16, `sort.ts` `defaultSortForCategory`/
  `resolveSortMode`, both pure + tested): `effectiveSort = sortByCategory[selected] ?? default(selected)`,
  and in **All** the persisted global `sortMode` (default *Biggest discount*). The default inside a
  category is **€/kg for every food category**; only **household** keeps discount. That's measured, not
  taste: on a Berlin PLZ €/kg out-covers `discount_pct` in *every* category except household — overall
  **72% vs 34%**, fruits **77% vs 47%**, pantry 93% vs 18% (REWE/ALDI mostly publish no strike price, so
  most offers have no `discount_pct` to rank by and sink). household is the lone non-food category (the
  classifier's non-food path lands there) and the one place discount wins (36% vs 25%). The rule is a
  **denylist** (`DISCOUNT_DEFAULT_CATEGORIES = {household}`) so `other`/`vegan` and any *future* food
  category get the sensible default with no code change — retune by adding a slug. Changing the sort
  **inside** a category records it for that category only (persisted `sortByCategory`, `storage.ts`);
  changing it in All sets the global. Like `hiddenStores` it's a persisted *preference*, so the sheet's
  **Reset does not clear it** (only "Reset all app data" does). Why per-category at all: one global sort
  can't fit both — picking €/kg for Fruits used to leave household (25% €/kg-covered) sorted by it.

## Store visibility and the store lens

- **Store visibility IS "My stores"** (2026-07-15): which chains' deals you see is controlled from
  the **Stores modal** (`StoresModal`'s Add/Added ✓), **not** the FilterSheet — the "Stores shown"
  section was removed. Backed by the **existing `hiddenStores`** key (+ `stores.ts` helpers), NOT by
  `myStores`: it's a *hidden*-set, so an untouched chain is visible, a **newly scraped chain is
  visible automatically**, and the never-hide-the-last guard still applies. Inverting to a
  visible-list would mean "show nothing" on a fresh install and would hide 4 chains the moment you
  added your first store. So a tracked chain reads **"Added ✓" by default** (the user read
  tracked-but-unadded as a bug — it was that `myStores` did *nothing* outside the modal, a pure
  bookmark, while the real switch was buried in a filter sheet). `myStores` now has exactly one job:
  remembering **which branch** you picked via Change (display only). Add/Added is shown **only for
  `active` chains** — an inactive one gets "Deals coming soon" (no deals to show ⇒ no Add). Rows show
  the live `chainCounts` ("244 deals" / "No deals loaded — pull to refresh") so "did adding it work?"
  is answerable. The FilterBar store chip (✕ = show all) stays as the escape hatch, but the sheet's
  **Reset no longer clears `hiddenStores`** — it's a persisted store choice, not a transient filter.
  **Two store controls, two meanings — don't re-merge them** (the user uses both): the Stores
  modal's Add/Added = *membership* (persistent, `hiddenStores`); the FilterSheet's **"Only show"**
  = a **MULTI-select, persisted lens** (`storeLens` in `DealsScreen`, `DealFilterOptions.storeLens`,
  storage key `storeLens`) over the stores you already keep — tap to add, tap again to remove,
  **empty = All**. It scopes the deals list **and the Basket's MATCHING** (2026-07-31) — the
  shopping plan and the per-item deals picker both build from `filterByStoreLens(foodOffers,
  storeLens)`, passed down as `BasketModal`'s `storeLens` prop. If you've said you're shopping
  Lidl and Aldi, a plan drawn from every chain isn't a plan you can act on; measured live, the
  same basket goes E center 1,49 € → Lidl 12,99 € for chicken when lensed. `buildPlan` derives
  its single-store comparison from the array it's handed, so "vs X alone" scopes for free, and
  a pick made before the lens narrowed is silently ignored (falls back to the cheapest in-lens
  match) and returns when the lens clears.
  **What the lens does NOT scope: the ADD vocabulary.** `liveGroups`/`liveShown`/`addFromText`
  and the catalog chips stay on the unlensed `foodOffers`. A basket item is store-agnostic ("I
  want kohlrabi") and an item with no in-lens deal honestly reads "No deal this week" — but the
  load-bearing reason is an invariant: `addFromText` falls through `liveShown` before minting a
  `free:` key, so lensing that path makes a typed add and a swipe-add of the SAME product mint
  different keys and occupy two basket rows. Pinned by tests both ways.
  **Recipes is deliberately untouched** — it has its own persisted "Shop at" (`RecipePrefs.stores`).
  Pass the lens as a prop to `BasketModal`; never pre-lens `modalOffers`, which RecipesModal shares
  (its chip row derives from that array, so narrowing it would silently drop chains).
  **The plan card lists the items per store** (not "N items"): each line is the basket item + its
  price with the matched product name under it, so the card works as a standalone shopping list,
  plus a muted `storeLensLabel` note when the plan is narrowed (or a hidden cheaper store reads
  as us missing the deal). `testID="plan-card"`; the basket row is labelled
  `Choose a deal for <item>` (it had no accessible name at all before).
  **The pure core is in `stores.ts`**: `toggleStoreLens` (uncapped, and deliberately WITHOUT a
  never-empty guard — the mirror of `toggleHiddenStore`'s — since empty *means* All, so clearing
  the last pick is the way back), `activeStoreLens` (intersect with the visible chains) and
  `storeLensLabel` (1–2 names → `Only Lidl · REWE`; 3+ → `Only 3 stores`, since the chip row
  scrolls and a long label shoves the sort button off 375pt).
  Three rules make persisting it safe, all in `activeStoreLens`: the intersect is **partial** (a
  selection whose other chains vanished narrows to what survives), an **empty intersection is a
  no-op** (a stale pick can never empty the list), and **full coverage collapses to All** (picking
  every visible chain filters nothing, so showing a chip whose ✕ does nothing — with "All" dark
  while every pill is lit — would contradict itself). The collapse lives ONLY in the derivation,
  never in the toggle or `filterDeals`: coverage can become total with no tap at all when hiding a
  store shrinks the available set. `DealsScreen` toggles the *derived* value, so the tap after a
  collapse starts from All. **`[]` is truthy** — the chip and `filterDeals` must test `.length`,
  and tsc will not catch it.
  In `filterDeals` it stays **after** `hiddenStores` (so it can't lens a hidden store into view)
  and **after** the E-center dedupe; its only-when-present guard tests `dedupedBase`, **not** the
  raw `offers` arg that special-days/bio use — a chain whose every offer is an E-center duplicate
  is "present" in `offers` but has nothing left to show, so harmonising those guards empties the
  list. The sheet's **Reset clears it** (unlike `hiddenStores`): it lives in the Filters sheet and
  carries a removable chip, so it reads as a filter — and the pre-#69 persisted store filter
  behaved the same way.
  (History: the sheet's old multi-select "Stores shown" was a **hide-set**, so isolating one store
  took four taps — that, not multi-select, is why PR #69 removed it and PR #70 brought it back
  single-select. A *positive* selection keeps one-tap isolation AND allows several, so the
  tradeoff is gone; multi-select + persistence restored 2026-07-28 at the user's request.)

## The deals cache is versioned

- **The deals cache is versioned** (`format.ts` `DEALS_CACHE_VERSION` + `dealsCacheStale`): the
  weekly cache is *authoritative*, so while it's fresh `DealsScreen` makes **zero backend calls** —
  which meant a newly scraped chain stayed **invisible until Sunday** unless the user knew to hit
  Options → "Clear cached deals" (this hid E center, then ALDI). **Bump `DEALS_CACHE_VERSION` in any
  release that adds a chain** (or otherwise changes served deals a cached week can't represent);
  `setDealsCache` stamps it. A mismatch is treated as **stale, not absent** — the old deals still
  render instantly (no spinner, no cold-start block) while a background `revalidate` swaps them.

## Faceted pill counts

- **The Filters sheet's pill counts are FACETED** (2026-07-29, `dealFilters.ts` `facetCounts`):
  every count answers **"how many would I see if I turned this on?"** — each facet is counted with
  **its own filter neutralised and every other one still applied**. That's the only reading that's
  actionable: counting with the facet ON shows 0 for every store you haven't picked, and counting
  the whole set (what these pills did before) over-reports, since it ignores the E-center dedupe,
  hidden deals, non-food, search and the category chip. Live example: E center *278 → 166*, and with
  Bio on the store pills read 2/19/16/11/1 — summing to exactly the Bio count (49).
  **The store counts are additive with the list**: the lens step is a plain per-chain filter and
  everything after it is a per-offer predicate, so picking {A,B} yields `chains[A] + chains[B]` rows
  (the one exception is the lens's own no-op guard — a chain whose every offer is an E-center
  duplicate counts 0 and, picked alone, no-ops to the full list; 0 is the honest thing to show).
  **The section GATES stay whole-set** (`hasDayLimited`/`hasBio`, and `hiddenCount` = the size of
  the hidden set): a section that vanished because a filter excluded everything would strand you —
  notably you'd lose the only route back to un-hide. So a section can render "Special days (0)",
  which is the honest answer, rather than disappearing. Four extra pipeline passes, so it's
  **computed only while the sheet is open** — measured **0.70 ms** for all four over 1635 offers
  (3.5x one list pass). `DealsScreen` builds one `filterOpts` memo that the list, `mineBase` and
  the counts all share, so they cannot drift.

## Filter UI and search

- **Deals-screen filter UI (redesigned)**: secondary filters live in a **bottom sheet**
  (`components/FilterSheet.tsx`) opened from a single **`FilterBar`** (sort summary + a "Filters"
  button badged with the active-filter count + a removable chip per active filter). The sheet holds
  Sort / **"Only show"** (see below) / Special days /
  Bio / Non-food as labelled pill sections **with the per-option counts**; the category-chips row is
  the only inline filter now. Filter state stays in `DealsScreen`; the old
  `StoreFilter`/`SpecialDaysToggle`/`BioToggle`/`SortToggle` row components
  were **retired** (absorbed by the sheet). **The pure pipeline lives in `dealFilters.ts`**
  (presentChains/chainCounts/compareOffers/filterDeals/buildSections, unit-tested) and the screen
  memoizes it — don't re-inline derived filtering into the render body.
  - **The search is UMLAUT-INSENSITIVE, both ways** (2026-08-19, user-requested: "if I type in
    'apfel', I also want it to show the umlaut one too"). `filterDeals` runs `basket.ts` `norm`
    over the typed text AND over name/brand, so `apfel`↔`Äpfel`, `kase`↔`Käse`, `weiss`↔`Weiß`.
    It has to be the **same** normaliser the Basket matches with, or the two surfaces would
    disagree about what one word is. Measured: **29% of a week's names carry an umlaut or ß**
    (Käse 41, Hähnchen 30), so the old bare `toLowerCase()` dropped a third of the list.
    `facetCounts` re-runs `filterDeals`, so the sheet's pill counts fold with it — pinned by a
    test, since a pill reading 0 beside a full list is the visible failure.
    - **`norm` folds to the BASE letter, not the `ae/oe/ue` transliteration** — `Moehre` and
      `Möhre` stay distinct, which is why `catalog.ts` lists `haehnchen` beside `hähnchen`. The
      old docstring claimed otherwise and was simply wrong. Widening it is one line in `norm`,
      but it is shared with the Basket matcher, so it needs that surface re-checked too.
    - **Do NOT reach for `normName`/`nameKey` here.** Those deliberately KEEP umlauts and are
      **persisted keys** (hidden deals, History) — folding them orphans every stored entry with
      no migration. `nameKey.ts`'s header says so; three normalisers is the correct number.
    - The other free-text box, Recipes' "always have" staple search, folds too. The Basket's add
      search already did.

## "My Categories" home

- **"My Categories" home — a personalized landing view** (2026-07-17, `dealFilters.ts`
  `buildMineSections` + `components/{CategoriesModal,CategorySectionHeader}.tsx`): pick the categories
  you shop and land on a home of just those, each a **preview shelf** (header + top ~5 deals + a
  `See all ›` that drills into the full category). The current **All** view is kept. The `★ Mine`
  chip + a **pencil** edit chip live in the existing `CategoryChips` row — deliberately **no header
  change** (it's full at 375pt). Persisted as an ordered `myCategories: string[]` (`storage.ts`,
  mirrors `hiddenStores`/`sortByCategory`): **empty = fall back to All** (a fresh install is never a
  blank Mine screen), a stale/renamed slug is inert (skipped when it has no offers), cleared by
  **"Reset all app data" only** (not the Filters-sheet Reset). **Default landing** = Mine when
  `myCategories` is non-empty, else All (`setMine(mc.length > 0)` on hydrate); `mine` is otherwise a
  session view toggle layered on top of the unchanged `selected` (All / one category). **Four render
  branches, in order**: search `q` → flat search list (global, bypasses Mine); `mine` → the shelves
  `SectionList`; `selected` → the existing product-grouped `SectionList`; else → the flat All
  `FlatList`. `buildMineSections(base, myCategories, labels, sortFor)` takes the `filterDeals` output
  with `selected:null, query:''` as its `base`, so every shelf inherits the SAME hidden/stores/
  E-center-dedupe/lens/special-days/bio/non-food filtering as the list and **can't drift**; each shelf
  sorts by that category's own default (`resolveSortMode` → €/kg for food) and `total` drives
  "See all N". In Mine the FilterBar sort summary reads **"Per category"** and the sheet's Sort
  section is hidden (`FilterSheet` `hideSort`) — there's no single sort to attach a pick to. `household`
  is excluded from the editor (non-food, gated by the Non-food toggle everywhere). Mobile-only/OTA.

## "My Categories" browser

- **"My Categories" BROWSER — the header button** (2026-07-17, `components/CategoriesBrowserModal.tsx`
  + `dealFilters.ts` `buildCategoryCards`): a second, dedicated surface next to the shelves home —
  every category as a wide card (name centred, "N deals", its **3 most-discounted** deals), tap a card
  to open that category. A **Mine / All** toggle (opens on Mine when `myCategories` is non-empty) and a
  **settings** button that opens the same `CategoriesModal` editor. `buildCategoryCards` shares the
  `filterDeals(selected:null, query:'')` base with `buildMineSections`, so cards, shelves and list can
  never disagree. **The fill rule matters**: only ~2 of 23 categories can fill "3 discounted" (measured:
  Butter 1, Eggs 0), so when fewer than 3 carry a discount the rest is topped up with the category's
  best by its own default sort (€/kg) — filled rows just render no badge. **`Compare stores` moved OUT
  of the header into this view**: a 7th header action computes to ~396px and overflows 375pt (38px
  buttons + 8px gaps + pin + padding = ~350px at six), so the git-compare icon became `grid-outline`
  "My Categories"; Compare is a text-labelled button in the browser (it's category-oriented anyway).
  **Three modal traps this surface hit, all now guarded** (add nothing here without re-reading them):
  (1) the editor is passed in as an `editor` prop and rendered INSIDE the browser's `AppModal` — a
  sibling would be refused by iOS and latch (PR #81); (2) **a nestable modal must use
  `animationType="fade"`, never `"slide"`** — measured on react-native-web, a nested slide-in never
  resolves its transform and the sheet parks fully off-screen (top = viewport + sheet height), which is
  why `CategoriesModal` is now fade like `FlyerModal`/`HistoryModal`; (3) leaving the browser must also
  close the editor (`leaveBrowser`), or it re-mounts at the root branch and covers whatever opened next
  — measured sitting on top of Compare. Compare→browser is a **replace**, sequenced on `onDismiss`
  (iOS) exactly like Compare→EdekaVs. Also: `mineBase` is deliberately **not** gated on "a category
  surface is open" — emptying it on close made the sheet flash "no categories have deals" for the whole
  dismiss animation.

## E center duplicates of EDEKA

- **E center's duplicates of EDEKA are hidden from the deals list** (2026-07-16,
  `dealFilters.ts` `dropEdekaCenterDuplicates`, always on, no toggle): E center is EDEKA's
  hypermarket format, so the flyers overlap hard — measured on a Berlin PLZ, **103 of E center's
  272 products are also at EDEKA and 98% of those are priced identically**, i.e. pure list noise.
  An E center offer is dropped only when a same-named EDEKA offer exists **and it is not cheaper**;
  a lower price isn't a duplicate but the better deal (Axe Duschgel: EDEKA 2,79 → E center **2,29**
  — note both may carry the same *Mit App* price, so compare the guaranteed `price_cents`, which is
  what the rule does). **That exception is what makes it safe to apply silently: a dropped offer is
  never cheaper than the EDEKA row that survives, so the filter can't remove a best price** —
  Basket totals and Compare cells are provably unaffected. Live: E center **272 → 170** (169
  exclusive + 1 cheaper), EDEKA untouched.
  **Position in `filterDeals` is load-bearing on both sides**: AFTER `filterByVisibleStores` (if
  EDEKA is hidden, suppression must switch off or the shared products vanish from the list
  entirely) and BEFORE the store lens (lensing to "Only E center" strips EDEKA from the set, which
  would disable the guard and bring every duplicate back in the view that most needs them gone).
  Both directions are pinned by tests. Matching reuses `edekaVs.ts`'s exported `normName` +
  `cheapestByName`, so the list and the EDEKA-vs-E-center page can never drift on what "the same
  product" means. **Display-only**: Compare/EdekaVs get the raw `offers` and still show the full
  overlap (that page's "Same item, different price" + "Only at E center 169" is where it lives);
  Basket/Recipes/History use `modalOffers` and are untouched. The **Filters sheet's pill counts now
  reflect this** (see `facetCounts` below) — E center reads *166*, not *272*. The **Stores modal**
  still shows whole-set `chainCounts` on purpose: it's the membership surface ("how many deals does
  this chain have"), where a number shrunk by a hidden store or an active search would be wrong.
  The **category chips** also stay whole-set — they come from the API's `/api/categories`.

## Basket suggestions from this week's flyers

- **The Basket suggests the sub-groups actually in this week's flyers** (2026-07-29,
  `BasketModal` "In this week's flyers"): the add-search used to be `GROCERY_CATALOG` alone — 79
  curated items, and its memo didn't even take `offers` as a dependency — so a product like
  **Kohlrabi could not be added at all**. It now also lists every distinct `offer.group` in
  `foodOffers` (~96/week), grouped by category, below the plan inside the ScrollView. **Both paths
  resolve through the one exported `basketResolve.ts` `subGroupItem(group, groupLabel)`**, so a
  chip-add and a swipe-add of the same product produce the SAME key and can never occupy two
  basket rows; `addCatalog` now calls the exported `toItem` too, killing the last inline copy.
  **Key off the backend slug, never `norm(label)`** — `product_group._slug` hyphenates
  ("Ganze Bohnen"→`ganze-bohnen`) while mobile `norm` keeps spaces, and coffee ships that exact
  group today. De-dupe is against **basket keys ∪ the catalog chips above** (a live "Pilz"
  resolves to the catalog `mushroom`, so without it you get two chips), and a catalog hit wins
  over a synthesized `grp:` item because it brings its `exclude` guards. `addFromText` consults
  the live groups before minting a `free:` item — typing "Kohlrabi" used to give `free:kohlrabi`
  beside a swiped `grp:kohlrabi`. **`MAX_LIVE_CHIPS` is a runaway guard (400), not a display
  budget**: it was 30 and that was a bug — the list is ordered by category name, so 30 slots went
  to Bakery→Fish and Fruits/Vegetables fell off the end. Any cap small enough to bite truncates
  alphabetically. Pinned by a test spanning 11 categories; unit fixtures with one category each
  cannot catch it (web QA did). The `liveGroups` memo depends on **`foodOffers` only** — it walks
  ~1600 offers, so adding `text` to its deps would re-run it per keystroke.

## Swipe-to-basket, gestures and AppModal

- **Swipe-to-basket is NATIVE (runtime 1.1.0)**: `SwipeableOfferCard` wraps `OfferCard` in
  gesture-handler's built-in `Swipeable` (NOT ReanimatedSwipeable — deliberately no reanimated/
  worklets dep); left-swipe adds the offer's sub-category via the pure resolver
  `basketResolve.ts` (`resolveBasketItem`: offer.group → catalog item, else synth `grp:` item,
  else name reverse-match — swipe-add ≡ the Basket "+" add). `react-native-gesture-handler` +
  `expo-haptics` are **native deps** → `app.json` version bumped 1.0.0→**1.1.0** (new
  `runtimeVersion`), so OTAs target the 1.1.0 TestFlight build; a future native dep needs the
  same bump + `eas build`/`submit` (user-run). `GestureHandlerRootView` wraps App.tsx.
  **Gesture callbacks must stay pure** (2026-07-03 freeze fix): setState inside
  `onSwipeableOpen` re-renders the rows mid-gesture and can leave the pan stuck "active" —
  gesture-handler's root then eats EVERY touch (app-wide freeze, no tap/scroll; kill+relaunch
  clears it). The card closes first and defers `onAdd`/haptics via `requestAnimationFrame`;
  rows are memoized and DealsScreen's `onAddToBasket` reads the basket via a ref so its
  identity is stable — don't reintroduce `[basket]` deps or state writes in gesture handlers.
  **Modal freeze (2026-07-05):** RN `Modal` renders its content in a separate native root
  OUTSIDE App.tsx's `GestureHandlerRootView`, so **every modal uses `components/AppModal.tsx`**
  (a `<Modal>` wrapping its content in its OWN `<GestureHandlerRootView>`, per the RNGH docs) —
  never use RN `Modal` directly; a new modal MUST use `AppModal`. **But the freeze rationale
  recorded here was WRONG for iOS, and was corrected on 2026-07-17 by reading the installed
  source**: `GestureHandlerRootView` ships only `.android.tsx` + `.web.tsx` variants, so on iOS
  it falls through to the generic one — a **plain `View`** — and `RNGestureHandlerRootViewCls()`
  returns `nil` (`apple/RNGestureHandlerRootViewComponentView.mm`: *"RNGestureHandlerRootView is
  Android-only"*). **On iOS `AppModal`'s wrapper creates nothing native**, so it cannot have
  fixed an iOS freeze by that mechanism. Keep `AppModal` (load-bearing on Android + the
  dev-time context assert) but **don't reach for this as the explanation** for a future iOS
  freeze — the real cause of the original TestFlight freeze is still unidentified.

## Never render sibling modals

- **NEVER render a `<Modal>` as a SIBLING of a modal it can be opened from — nest it inside**
  (2026-07-17, measured on a simulator). RN presents a Modal from **`[self reactViewController]`**
  (`RCTModalHostViewComponentView.mm:154`) — the *first* view controller up the responder chain,
  **not** `RCTPresentedViewController()` — so two sibling modals resolve to the **same root VC**
  and iOS refuses the second. Measured, deterministically: `Attempt to present
  <RCTFabricModalHostViewController> on <EXRootViewController> which is already presenting
  <RCTFabricModalHostViewController>`. Worse, RN sets **`_isPresented = YES` *before* the present
  and never rolls it back on failure** (`:173`), and the `!_isPresented` guard (`:167`) means it
  can **never retry** — so the detail stays dead until `visible` goes false again. In this app
  `active` only clears via the detail's own (unreachable) Close, so **one tap from a sheet killed
  every later deal tap, from anywhere, for the whole session** — the "it worked the first time,
  now nothing opens" report. This hit **Likes (now History), Compare AND EdekaVs** (all three did
  `onOpenOffer={setActive}` with `FlyerModal` as a sibling) and was invisible to web QA, which
  has no VC presentation stack. Fix: `DealsScreen` builds **one** `FlyerModal` element and passes
  it as a `detail` prop into whichever sheet is open (`{likesModal ? detail : null}`), rendering
  it INSIDE that sheet's `AppModal`; children mount into the sheet's VC view
  (`mountChildComponentView`), so it presents from the sheet's VC — which is presenting nothing —
  and stacks correctly. Sheets are mutually exclusive (their triggers sit under any open sheet);
  `{!sheetOpen ? detail : null}` covers the deals-list path, and each sheet's `onClose` clears
  `active` so the element can't change host mid-flight. A **"replace" handoff is the same trap**:
  Compare → EdekaVs swapped both in one commit, presenting while the root VC was still dismissing
  → now chained on Compare's `onDismiss` (**iOS-only**; web has no VC stack and never fires it, so
  web switches immediately). Pinned by `DealsScreen.test.tsx` ("renders the deal detail INSIDE the
  History sheet") — sabotage-proved: rendering it as a sibling fails the test.

## Hiding a deal

- **"Hide" a deal — the deal detail's Hide/Un-Hide button** (2026-07-17, `hidden.ts` + a `Hidden
  deals` section in the FilterSheet): dismisses a deal you're not interested in. Scope was the
  user's call: **this chain's copy, this flyer week** — hiding Edeka's Schnaps leaves Lidl's alone,
  and it returns when the flyers refresh. **NOT keyed on `offer.id`, deliberately**: `/api/reset`
  does `delete(Offer)` + re-scrape, and the deployed database is now rebuilt from scratch
  every week, so rowids are reused across weeks by construction — an
  id-keyed hide would un-hide itself *and* silently hide a different product after any cold start.
  Identity is `` `${chain}:${normName(name)}` `` (reuses `edekaVs`' normName) and the week expiry
  reuses **`format.ts` `dealsStale(hiddenAt)`** — one weekly rule, not a second one. `activeHidden`
  is the single expiry gate every read goes through; expired entries are pruned on write.
  **Hidden applies EVERYWHERE** (deals list, Basket, Recipes, Compare, EdekaVs — they take
  `notHidden`, not the raw set) with **one deliberate exception: the History page**, which keeps
  the unfiltered set — History is a record you built by shopping, so a hidden entry would render "Not on
  sale this week", a lie. In `filterDeals` the hide step runs **first, before the E-center dedupe**:
  hiding EDEKA's copy then surfaces E center's twin instead of losing the product from both (pinned
  by a test). **Pressing Hide CLOSES the deal detail** (2026-07-17): hiding is a dismissal, so one press finishes it — `onToggleHidden` clears `active` when the result is hidden. Un-Hide deliberately does NOT close (it *restores* the deal; you may want to read it) and just flips the button back. Side effect: the `Hidden X` toast renders *under* the detail and was never seen — with the sheet closed it's finally the confirmation.
  Un-hiding is only reachable via the FilterSheet's **"Show hidden (N)"** lens (session-
  only, `showHidden`, guarded `&& hiddenKeys.size > 0`, and disarmed when the last hide goes so a
  later hide can't silently flip the list into only-hidden mode). The sheet's **Reset clears the
  lens, not the hidden set** (a persisted choice, like `hiddenStores`/`sortByCategory`); only
  "Reset all app data" clears `hiddenItems`.

## History and the price trail

- **History = what you've added to your basket; swipe-RIGHT hides** (2026-07-29, replaced the
  "Likes" feature — `history.ts` + `HistoryModal` + the clock header icon). Adding a deal to the
  basket (swipe-LEFT, or the deal detail's Basket button) records the **exact product** and what
  you paid; the History page re-matches it against the loaded offers each session so you can see
  what it costs now. **APPEND-ONLY** — removing it from the basket doesn't erase it; the page's ✕ is
  the only prune. `HistoryItem`: `key = normName(name)` + brand + group + an added-at price/chain
  memo — **never `offer.id`**, ids churn weekly.
  **Match tiers** (pure `matchHistory`, exclusive, unchanged from Likes): (1) exact `normName`
  equality (reuses `edekaVs.ts`'s exported `normName` — case/punctuation-insensitive, umlauts
  significant, cross-chain), cheapest first; (2) the **brand's** other products when the flyer
  renamed/rotated it ("McCain Golden Longs" → "Golden Long"), brand matched by normName equality OR
  token containment (brand words ⊆ name words; tokens NOT substrings, so `ja!`→"ja" can't fire
  mid-word), ranked by shared-name-token count then price, capped at 8; (3) product **group** for
  brandless items (18% of offers; "Rispentomaten"→ other Tomaten). The **clock badge = entries with
  an exact match on sale now** (`onSaleCount`), not the list size — hides at 0.
  **The History write sits BEFORE the basket de-dupe** in `onAddToBasket`, deliberately: the basket
  key is coarse (two different melons collapse to `melon`) while History keeps the specific product,
  so a second product in an already-basketed sub-category must still be recorded. That line is
  **unreachable from any non-gesture route** — the detail's Basket button is `disabled` once the
  sub-category is in the basket — so jest can't cover it (moving the call passes the whole suite);
  proven instead by web QA, where two Zott yoghurts collapsed to one `yogurt` basket key while
  History kept both.
  **Storage keeps the wire key `'likedItems'`** (same shape, so a rename would only cost a
  migration), but the fields moved `likedPriceCents`/`likedAt` → `addedPriceCents`/`addedAt`.
  `getStoredHistory` **reads either spelling and `setStoredHistory` writes both** for now: the old
  build's shape filter *required* `likedAt`, so writing new-only names would make an **OTA rollback
  silently drop every entry**. Drop the mirror a release or two out.
  - **Each row carries a PRICE TRAIL from the `grocery-price-history` collector** (2026-07-30,
    `priceHistory.ts` + `usePriceHistory.ts` + `components/PriceTrail.tsx`). Read straight from
    `raw.githubusercontent.com/.../data/**index-min.json**` — the collector's `weeks_seen >= 2`
    file, **65 KB over the wire** (389 KB raw) against ~550 KB for the full `index.json`, with
    `access-control-allow-origin: *`. Switched 2026-08-11.
    - **The switch needed a cache discriminator, and that is why upstream published a SECOND
      file rather than replacing the first.** A cached projection carries `misses` and an
      `etag`, and both answer a question the new file asks differently: `misses` used to mean
      "the collector has never seen this", it now means "never seen OR seen once and withheld".
      A device reusing a pre-switch projection would keep answering under the old policy and —
      because `unknownKeys()` then reports nothing missing — **would never even ask**.
      `CACHE_SOURCE` + the exported pure `usableCache()` drop it instead. Bump `CACHE_SOURCE`
      in the same commit as any `INDEX_URL` change.
    - **`MAX_INDEX_BYTES` is 400 KB, not 2.5 MB.** The old ceiling was sized against the full
      index; against the filtered one it was ~38x the real body, i.e. a tripwire the thing it
      guarded could no longer reach. Its test derives both bounds from the measured 65 KB
      rather than restating a literal.
    - **It is TIERED BY EVIDENCE because 93.75% of the collector's 6,588 products have exactly
      ONE data point** (≥2 weeks: 6.25%, ≥3: 0.76%). **Tier 0 renders `null`** — no "no history
      yet" line, no empty chart. A placeholder on 94% of rows reads as a broken feature; the row
      is already complete without it (paid-vs-now is local). Tier 1 states the single sighting,
      tier 2 a signed delta, tier 3 stats + an 8-bar sparkline built from plain Views (no new dep).
    - **Two suppressions, both measured.** `max/min >= 4` = a collapsed `name_key` (dm-style pack
      variants: `edeka_center "coca cola"` runs 399·69·149·1169·799 — can vs bottle vs crate, 29 of
      the 412 multi-week products) → drop the stats, keep the shape, say why. And `min == max`
      renders "always X", because "low X · usual X" is a tautology dressed as insight.
    - **Only the PROJECTION is persisted, never the index** (2.76 MB decompressed → ~20 KB for 100
      items), and **`misses` are mandatory**: without them "absent" is indistinguishable from
      "never looked up" and 94% of rows refetch forever. A **304 does NOT prove a NEW key is
      absent** — the projection discarded everything it wasn't asked for — so `If-None-Match` is
      sent only when every current key is already accounted for. The ETag is **per content
      encoding** (`W/"…"` gzip vs `"…"` plain), so hand-testing with curl and no `--compressed`
      returns a full 200 and looks like the server ignoring the header.
    - **The PLZ falls back to `DEFAULT_PLZ` (now in `src/config.ts`), not to `''`.** The stored PLZ
      is only written when the user *changes* it, so `null` is the normal first-run state — reading
      it as uncovered silently disabled the whole feature while every unit test passed.
  Gesture wiring: legacy `Swipeable`'s `onSwipeableOpen` direction names the **panel side** —
  'left' panel = right-swipe = **Hide**, 'right' panel = left-swipe = basket — routed through the
  exported `handleSwipeableOpen` seam (SwipeableOfferCard.tsx), which is unit-testable since the
  native pan can't run under jest; it follows the freeze contract (close first, rAF-defer, and
  DealsScreen's writers read via `historyRef`/`basketRef` so the memoized rows keep stable props).
  History matches against `historyOffers` (hidden STORES excluded, hidden DEALS deliberately not —
  it's a record you built by shopping, so a hidden+recorded product would read "Not on sale this
  week", a lie) and deliberately does NOT copy BasketModal's drop-household filter (equality
  matching has no keyword traps). `tint.history` (pink) is its colour; `tint.hide` is the calmest
  tint in the file on purpose — hiding is a dismissal, not an achievement.

## On-card basket marker

- **On-card basket marker** (2026-07-20, narrowed 2026-07-29): a small cart (`tint.basket` green)
  in `OfferCard`'s tag row, shown **only** when the product is in the basket — so a glance answers
  "have I got this?" without opening the flyer. The heart (liked) marker went with the Likes
  feature, and History deliberately gets **no** card marker: it's auto-populated from every basket
  add, so the badge would end up on most rows and stop meaning anything. Icon-only to stay calm next
  to the chain/Bio/day pills; the status is folded into the card's **spoken** label (the Pressable
  is the accessible element, so the marker's own label isn't separately focusable). **The lists MUST
  pass `extraData`** — RN `VirtualizedList` cells are PureComponent-like and `data` is referentially
  unchanged on an add, so without it a fresh marker never appears. **jest can't guard `extraData`**
  (it re-renders eagerly, no virtualization — a removed-`extraData` sabotage still passes); the
  live-update path is proven by web QA on react-native-web instead.

## The header has no room for text

- **The header shows ONLY the location pin — no PLZ text** (2026-07-16): six 38px icon actions plus a
  text block don't fit a phone. Adding the 6th (then Likes, now History) collapsed the location control 122px → 76px
  and rendered "PLZ 10115" as **"P…"** at both 375 and 390pt (i.e. most iPhones, not just the SE).
  The chains subline ("Lidl · REWE · …") went with it. **The code is not lost**: the pin opens
  `PlzModal`, which shows it, and the pin's `accessibilityLabel` is
  `` `Change postal code, currently ${plz}` `` — so it stays ANNOUNCED to screen readers and the
  visual removal isn't an a11y regression (a test pins that label; sabotaging it fails). Don't
  re-add text here without re-measuring at 375pt. Removing the subtitle also retired the `chainsSub`
  derivation and the `storeName` **state** (the cache field + its write stay — `revalidate` uses a
  local); `PlzModal` still passes a store name to `onApplied`, which now ignores it.

## Deal-detail buttons mirror the swipes

- **The deal detail carries button counterparts of both swipes** (`FlyerModal`): a swipe is
  unreachable for screen-reader/keyboard users. So `FlyerModal` takes
  `onToggleBasket`/`onToggleHidden` + `inBasket`/`hidden` and renders the **Basket** button and
  the header's **Hide** pill (DealsScreen is its single render site and reuses the *existing*
  stable handlers, so there's no second copy of the rules). Note the DealsScreen toast renders
  *under* this modal, so **the button's state flip is the feedback**, not a toast.
  - **BOTH are live TOGGLES; neither is ever `disabled`** (changed 2026-08-19, at the user's
    request — "pressing the basket button should undo it"). The Basket button was add-only and
    went `disabled` once added, which made it a dead end: the only way back was the Basket page.
    Pressing it again now removes. The **left-swipe toggles too**, so the same rule reaches the
    gesture. History is deliberately **untouched** by an undo — it stays append-only, and only
    the History page's own ✕ prunes it (pinned by two tests: one undoing via "Clear list", one
    undoing the add itself).
  - **The basket key is COARSE, and that is what makes the affordances load-bearing.**
    `resolveBasketItem` collapses two melons — or two pastas — onto one entry, so a toggle can
    remove the row a *different* product's swipe added. Measured live: adding a KNORR Carbonara
    marks the Delverde Teigwaren too, and exactly those two rows' swipe panels flip to
    **Remove**. That's coherent only because every affordance is driven by the same resolved
    key — the card marker, the button's label and the panel's word. **A panel that always said
    "Basket" would be telling you the opposite of what the gesture is about to do**; a render
    test pins both words.
  - **`recordInHistory` therefore runs only on the ADD branch.** It used to sit *above* the
    de-dupe so a second distinct product in an already-basketed sub-category still got recorded;
    under a toggle that press is a removal, and recording a product as you take it out is
    incoherent. The old comment claiming the line is untestable ("the button is disabled, so the
    swipe is the only route") no longer holds.
  - The visible text names the **state** (`Basket` / `In basket ✓`) while the a11y label names
    the **action** (`Remove X from your basket`), and the in-state is marked with an accent
    border — **never by dimming**, which reads as disabled. The detail does **not** close on an
    undo (unlike Hide, where hiding is a dismissal).
  - **`BasketModal` prunes orphan `picks`** in an effect keyed on `basket`: the sheet stays
    mounted for the screen's lifetime, so without it a pick outlives its item — and now that
    undo is one tap, remove-then-re-add would resurrect a stale pick.

## Client-side deals cache and cold starts

- **Deals are cached client-side** (`mobile/src/storage.ts` `dealsCache` — **one key per vertical**
  since 2026-07-30, see the verticals note above; still one PLZ each +
  `DealsScreen`): the app shows the last good offers/cats/storeName for the PLZ
  **instantly**. **Flyers are weekly, so the cache is authoritative for the week**: a fresh
  cache (not past the cached week's Sunday) is served with **no backend call at all** — the
  app only fetches when there's no cache or the cache is stale, or on pull-to-refresh. So
  Render free-tier cold starts don't block the UI, the app works offline, and a typical
  mid-week open never touches the backend. Only the **last** PLZ is cached
  (one key, ~1 MB cap). Staleness = past the cached week's **Sunday** (`format.ts`
  `dealsStale`, the weekly flyer expiry), surfaced with a "may be expired" banner by
  `components/UpdateStatus.tsx`; a failed refresh keeps the cached list (no error screen).
  The full-screen spinner only shows on a true cold start (no cache for that PLZ).
  **Cold-start gotcha**: Render's ephemeral DB only boot-scrapes `DEFAULT_PLZ`, so
  `/api/offers` returns **`[]` for any other (unscraped) PLZ** until a scrape runs.
  `DealsScreen` `revalidate` therefore **scrapes on demand when the read is empty** (like
  `PlzModal` does via `api.scrape`) then refetches, and — critically — **never caches or
  displays an empty result over good data** (an empty cold-backend refresh used to wipe
  the deals + poison the cache). Fetches have AbortController timeouts (30s reads / 120s
  scrape) so a cold start fails fast, and **`api.ts` `request` retries a cold-start-shaped
  failure** (timeout / network error / 5xx — never a 4xx, gated by the exported `isRetryable`;
  reads retry twice, writes once) so a waking/redeploying free-tier backend self-recovers
  instead of erroring. While a slow load runs, `PlzModal` and the `DealsScreen` cold-start
  spinner show a "waking the server up…" hint (after 4–5s), and the cold-start error is
  friendlier + offers a **Try again** button (revalidate) instead of "Could not load deals".

## In-app OTA prompt

- **In-app OTA prompt** (`mobile/src/useOtaUpdates.ts`, called once in `App.tsx`): checks
  for an EAS Update on launch + on every app foreground and, if one is ready, downloads it
  and alerts the user to reload now (`Updates.reloadAsync`). Inert in dev / Expo Go / web
  (`__DEV__` / `Platform.OS` / `Updates.isEnabled` guards), best-effort, once per session.
  Only fires in a build embedding `expo-updates` at the matching `runtimeVersion`.
