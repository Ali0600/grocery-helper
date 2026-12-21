# Product sub-groups

The second layer under a category, `backend/app/product_group.py`, which the Basket keys on.

Moved from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## Sub-grouping within a category

- **Product sub-grouping within a category** (`app/product_group.py`): a *second*,
  coarser layer under `category` — `product_group(name, brand, category) ->
  (group_key, group_label)` keys an offer to a product (e.g. fruits → "avocado")
  from the **name** (the `category_path` leaf is too unreliable: "Aprikosen"→
  Steinobst, "Mix Tafeltrauben"→an attribute node, coupons→no path). Curated
  per-category keyword→German-label map, specific→generic (so "Seelachs" beats
  "Lachs"); **every category is mapped except `other`** (since 2026-08-10, see below), which
  returns `(None, None)`, as does a name no token matches. **snacks** groups by type — Chips/Nüsse/Cracker/
  Studentenfutter (~75% of a Berlin PLZ; Chips before Nüsse so "Erdnussflips"→Chips;
  Studentenfutter before Nüsse so "Alesto Trail Mix"→Studentenfutter, not the "alesto"
  nut-brand keyword). **soft_drinks** groups by beverage *type* — Tee/Cola/
  Limonade/Saft/Wasser/Energy/Schorle/Smoothie/Sirup (coffee is its own category; ~92% of a Berlin PLZ); since beverage brands
  span types (Volvic → water/tea/juice), the type-word groups come first and each brand's
  keyword sits in its PRIMARY type *after* them (so "Volvic Tee"→Tee, "Volvic naturelle"→
  Wasser). Guard: `" spezi"` (leading space) avoids the "…-Spezialsalz" trap; `"tea"` catches
  English iced teas (Fuze Tea) vs the German `" tee"`.
  **Produce coverage was completed 2026-07-29** (fruits+vegetables **82% → 98%** of a Berlin PLZ,
  32 → 40 distinct sub-groups, 91 rows newly grouped / **0 regressions** over all 10,692 stored
  offers). It matters beyond the deals list: a sub-group is the unit the **Basket** keys on
  (`basketResolve.ts`), so a produce item with no group could not be added as a sub-category at
  all. New: Grapefruit + `piel de sapo`→Melone (fruits); Kohlrabi, Radieschen, Mais, Bohne,
  Edamame, Erbse, Kresse, Ingwer, Chicorée, Pak Choi, Peperoni, and `pfifferling`/`portobello`/
  `shiitake`→**Pilz** — the last of which closes a real drift: PR #106 added those words to
  `categories.py` (to move them *into* vegetables) and nobody added them here. **The two generics
  `Kohl` and `Gemüse` MUST stay last** (`kohl` ⊂ Blumenkohl/Kohlrabi, `gemüse` ⊂ Gemüsezwiebel),
  each pinned by an ordering test. Watch the spelling traps the DB proved: `"pak choi"` alone
  misses the flyer's **`Mini-Pak-Choi`** (hyphens), and `romatom` exists only because the feed
  ships a typo'd "Romatomen". Still ungrouped on purpose: Sauerkraut/Kimchi/Passata (preserved,
  not fresh produce) — they land in the list's trailing bucket, which is honest.
  **The DRUGSTORE aisles are sub-grouped too** (2026-08-04, `_DRUGSTORE_GROUPS`, merged into
  `_GROUPS` at import): 11 categories (body/face/hair/dental/makeup/fragrance/laundry/cleaning/
  baby/health/pet), **73 sub-groups, 2% → 86% coverage, 1173 rows newly grouped, 0 regressions**.
  This is load-bearing, not cosmetic: `BasketModal` only drops `household`, so the other
  drugstore categories DO reach the Basket — and it keys on `offer.group`, so before this a
  shampoo could not be added to a basket at all.
  - **A generic token is far safer here than in the food maps**, because `_GROUPS` is keyed by
    CATEGORY: a bare `reiniger` (cleaning) or `deo` (body) is only ever tested against names in
    that one aisle. `deo` must NOT be space-guarded — "Fa Deo" ends the string.
  - **Order is the rule, as always.** `katzentoilette`/`kratzspielzeug` sit in *Tierzubehör*
    ABOVE Katzenfutter — they contain "katze", so a litter box and a cat toy were being served
    as cat FOOD (caught by auditing what each group swallowed, not by reading). Same shape for
    Trockenshampoo before Shampoo, Aufsteckbürsten before Zahnbürste, Sonnenschutz before
    Bodylotion, and the Fein/Color/Voll-waschmittel trio before the generic Waschmittel.
  - **`_GROUPS.update(_DRUGSTORE_GROUPS)` would silently REPLACE a grocery map** on a key
    collision — no error, just a category that quietly stops grouping. Pinned by a test.
  - **A bare `creme` is deliberately absent from `body`**: that chip still holds a few mis-filed
    FOODS ending in it (a cooking cream, a chocolate). Ungrouped is the honest answer there.
  - `household` **is mapped now** (2026-08-10, `_HOUSEHOLD_GROUPS`, 14 groups, 64.8% of 2,038
    distinct names). It stays out of `_DRUGSTORE_GROUPS` and the Basket still excludes it, so
    this is a deals-list-readability change only — but it was 564 served offers of
    unstructured list, the biggest single block in the app.
    - **The discounters' OWN BRANDS are the signal**: Parkside/Workzone→Werkzeug,
      Livarno/Home Creation/Casalux→Wohnen, Silvercrest/Crofton/Ernesto/Ambiano→Küche,
      Esmara/Lupilu/Up2fashion/Crane→Kleidung, Crivit→Sport, Gardenline/Florabest→Garten,
      Novitesse/Biberna→Bettwaren, Playtive/Toylino→Spielzeug.
    - **The map runs in TWO PASSES and that is the whole design**: every head noun first, then
      the brands. Several brands span aisles, and what a thing IS must beat who made it — a
      CRIVIT Wendejacke is clothing, a LIVARNO Steppbett is bedding, a SILVERCREST
      Dampfreiniger is cleaning. The second pass **repeats the same labels** (legal: same slug,
      one group), which is the only way to express "noun beats brand" in a flat first-hit-wins
      table. A test pins that the fallback pass introduces no NEW label, since a typo'd one
      would silently create a near-duplicate section.
    - **Five substring traps, all found by reading what each group caught**: `blume` ⊂
      "Sonnen**blume**nkerne" (a FOOD — the token is now `blumenstrauß`/`blumentopf`);
      `aster` ⊂ "Pfl**aster**"; `gläser` ⊂ "Wechsel**gläser**n" (sports glasses);
      `tablet` ⊂ "Bett-**Tablet**t" (a tray — Küche carries a `tablett` guard above
      Elektronik); `kleid` ⊂ "**Kleid**erschrank" (a wardrobe — Wohnen carries a guard tuple
      above Kleidung). `schal` is plural-guarded because it is inside "**Schal**e", a bowl.
      `thermo` and `dose` are spelled out (a bare `thermo` caught a blood-pressure monitor).
    - **~63 cosmetics and ~62 edible products in this chip stay UNGROUPED on purpose** — both
      are tracked classifier findings, and adding tokens here would paper over the
      mis-classification. Same call the pantry map makes for the in-store breads. Pinned.
  **EVERY category is being mapped** (2026-08-10, user's call: "I want each category to have sub
  categories"). Measured before starting: **61% of served offers carried no sub-group** — 339 in
  10 unmapped FOOD categories, 564 in `household`, and 247 sitting in the *tail* of maps that
  already exist (cheese 42% ungrouped, dairy 42%, pork 38%, bakery 35%). `other` stays unmapped
  on purpose — it is the classifier's fallback, is driven toward zero by the weekly audit, and
  its contents are unclassifiable by construction.
  - **Adding a map for a currently-unmapped category is 0-regression BY CONSTRUCTION**:
    `product_group` gates on `_GROUPS.get(category)` *before* it reads the name, so a new key
    cannot move an offer in any other category. Only deepening an EXISTING map can regress, and
    that needs the full corpus diff.
  - **`test_every_category_has_sub_groups` is a two-way RATCHET**: a category outside its
    `STILL_TO_MAP` list that has no map fails, AND a `STILL_TO_MAP` entry that has since been
    mapped fails as stale — so finishing one forces its removal. `_GROCERY_GROUP_KEYS` is now
    snapshotted at the `_GROUPS.update()` line so the drugstore-collision test derives its
    grocery set instead of carrying a 12-slug literal that silently stopped covering new keys.
  - **A label the mobile catalog already covers MUST be spelled the catalog's way.**
    `basketResolve.subGroupItem` matches a group label against `GROCERY_CATALOG` by exact
    equality (German name, then each keyword) and a hit wins, because catalog entries carry
    `exclude` guards a synthesized `grp:` item has not. So **"Nudeln"** (not "Pasta"),
    **"Müsli"** (not "Müsli & Cerealien"), "Bier", "Reis", "Mehl", "Zucker", "Speiseöl",
    "Butter", "Schokolade". A label that misses does not merely look different — it mints a
    second basket item and the same product occupies two rows. Pinned by a test.
  - **`alcoholic` (2026-08-10): 12 groups, 98.5% of 615 distinct names.** Two thirds of these
    names are a bare brand with no type word ("Jägermeister", "Aperol", "Heineken"), so each
    type carries its brands after its type words — the convention `soft_drinks` uses for Volvic.
    A brand token is far safer here than in `categories.py` for the usual category-gate reason.
    Four ordering facts, every one caught by reading what each group CAUGHT, none by reading the
    code: **Mixgetränke runs first** (a 0,33 l "Jack Daniel's Cola" can is not a substitute for
    the bottle — the same form-not-brand argument coffee makes for capsules vs beans);
    **Likör before Whisky** (`whisky` fires inside "WhiskyGESCHMACK", so Fireball and Irish Mist
    were being served as whisky); **Sekt and Cider before Wein** (`schaumwein`/`apfelwein` both
    contain `wein`); **Bier before Spirituosen** (or "Salitos Tequila Beer" is a tequila).
    `gin` and `rum` are space-guarded pairs (` gin`/`gin `) because both sit inside "**ORI**GIN**AL**"
    and "t**RUM**pf" — "Havana Club Original" was the tell. `karlsberg` is deliberately NOT a
    Bier token: the brand's only products here are the Mixery and a vodka RTD.
  - **`pantry` (2026-08-10): 22 groups, 90.9% of 484 distinct names.** Ordering did all the
    work: Feinkost-Salate before Konserven AND before Gewürze (else "Hummus Dattel-Curry" is a
    spice), Konserven before Zucker (else "Bio-**Zucker**mais" is a bag of sugar), Speiseöl
    first (`olivenöl` contains `oliven`), Fix & Instant before Nudeln (a cup noodle is not dry
    pasta). Never a bare `öl` (inside "**Köl**ln") or a bare `hefe` (inside Hefezopf,
    Hefe-Röllchen, Hefeweizen). `tortelli` matches neither Tortellini nor Torte**ll**oni —
    the stem is `tortell`.
  - **Bakery breads and the Sol & Mar range mis-filed into `pantry` stay UNGROUPED on purpose**
    — both are known classifier findings, and adding bread keywords to the pantry map would
    paper over the mis-classification and make it invisible. Pinned by a test.
  - **The other 8 food categories (2026-08-10): 97.2% of 573 distinct names.** `sweets` (10
    groups) and `frozen` (6) group by product type; **`ice_cream` groups by FORM like coffee**
    (a Magnum on a stick, a 900 ml tub and a multipack of cones are not substitutes);
    **`vegan` groups by the food each product REPLACES** (Pflanzendrink / Fleischalternative /
    Käsealternative), since the chip is cross-cutting and its members are otherwise unrelated.
    Ordering again did the work: **Kaugummi before Fruchtgummi** (`gummi` ⊂ "**Kau**gummi", so
    chewing gum was serving as jelly sweets), Riegel/Kekse/Waffeln before Schokolade
    (Schoko**riegel**, Schoko**kekse**), Wassereis before Stieleis (`sticks` ⊂ "Fruity Sticks"),
    Kuchen and Kekse before the Nutella jar, Margarine and Kräuterbutter before Butter
    ("**Rama mit Butter**"), Pizza before Backwaren ("Pizza-**Brötchen**").
  - **Three stems that looked right and matched nothing**, each found by diffing the real DB:
    `tortelli` matches neither Tortell**ini** nor Tortell**oni** (the stem is `tortell`);
    `mühlen` misses "Rügenwalder **Mühle**"; `kräuterbutter` misses the hyphenated
    "Kräuter-Butter". Kærgården ships with **æ, ae AND a**, and "Multiplack-Eis" is the feed's
    own typo — both are pinned.
  - **`eggs` and `other_meat` render a single header over the whole chip** (~2 offers/week,
    all "Eier" / all "Lamm"). A `buildSections` guard collapsing a lone group back to a flat
    list was written and then **dropped**: it reverses the deliberate 2026-07-29 decision to
    head single-offer groups, and it does not address the case it was written for (MANY
    singleton groups, where it never fires). One redundant header line is the cheaper answer.
  **The 23 pre-existing maps were deepened last** (2026-08-10), closing the 247-offer tail
  they still carried: cheese 58%→82%, dairy 58%→95%, pork 62%→90%, bakery 65%→95%,
  soft_drinks 65%→85%, poultry 70%→96%, fish 75%→94%. **Overall grouped: 39% → 82%.**
  - **This is the ONLY block that can regress**, since a new token sits beside tokens that
    already place products — so it gets the full corpus diff. But the harness's binary
    "left an existing group = regression" is too blunt here: 46 offers moved from a map's
    GENERIC bucket to a specific one (`Käse` → `Feta`/`Cheddar`/`Bergkäse`), which is exactly
    what deepening means. The diff was re-cut into three buckets — newly grouped /
    generic→specific / **specific→specific or grouped→ungrouped** — and only the third is a
    real regression. It read **zero**.
  - **Three candidates were wrong and only reading the moved rows found them**: `patros` →
    Frischkäse (it is a brined WHITE cheese, so it belongs in Feta), `ofenkäse` → Halloumi &
    Grillkäse (a soft BAKING cheese is not a firm grilling one), `fladenbrot` → Sandwich &
    Wrap (a flatbread is bread).
  - **`hochland` is deliberately NOT a cheese brand token**, though every other big one is:
    the same word sits in "FAIRGLOBE Bio **Hochland** Kaffee", a bag of coffee the classifier
    files into this chip. Its products still resolve via `patros`, which names a real cheese.
    Pinned by a test.
  - **The umlaut plural bites here too** — "Nürnberger Rostbrat**würste**" never matched the
    `bratwurst` stem, exactly as `categories.py` already records for its own keyword layer.
    Both `bratwürst` and `rostbratwürst` are now tokens. Found by a test failing, not by
    reading.
  Computed in the serializer → `OfferOut.group`/`group_label`
  (**no DB column / migration**, like `unit_price_cents`). The app renders a
  `SectionList` **only in a selected category** (not All/search): **every** sub-group gets a
  header, ordered by size then A–Z (`dealFilters.ts` `buildSections`, `components/GroupHeader.tsx`),
  and only offers with **no** sub-group fall into the trailing "More" bucket. Single-offer groups
  are headed too — `Kiwi · 1 offer · from 2,49 €`, singular — because the sub-category is the unit
  the user shops in *and* the unit the Basket keys on, so hiding it below 2 offers made a lone Kiwi
  unnameable (changed 2026-07-29; it costs ~12 extra headers across 8 categories). `buildSections`
  pushes groups **unconditionally**: a `byGroup` entry is created as `[o]` and only grown, so a
  length guard there is a branch no test can fail. `label: null` on the bucket now means "not one
  offer in this category carries a sub-group" — i.e. `other`, the one category `product_group` doesn't
  map, or a list where no name matched, which must keep rendering as a plain flat list. Grouping makes
  category mis-classification *visible* (a peach-flavoured drink lands under
  "Pfirsich"), so it's a good lens for tuning `categories.py`.
