# Backend: database, prices, served fields, admin endpoints

SQLite and Alembic, the per-unit price pipeline, raw payloads, Bio, and the guarded endpoints.

Moved word for word from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## SQLite under a running server

- **SQLite-under-a-running-server gotcha**: deleting/recreating `backend/grocery.db`
  while `uvicorn` runs leaves stale pooled connections serving inconsistent data.
  After re-seeding the file, touch a backend `.py`
  (`python3 -c "import os; os.utime('app/main.py', None)"`) to force a reload +
  fresh pool.

## Alembic-managed schema

- **DB schema is Alembic-managed** (`backend/alembic/`, `app/migrations.py`): the app
  runs `alembic upgrade head` at startup (not `create_all`). A model change → `alembic
  revision --autogenerate -m "…"`, review, commit; CI `alembic check` fails if a model
  drifts from the migrations. env.py drives the URL from settings (one config for SQLite
  + Postgres) with `render_as_batch=True` so SQLite ALTERs work. A pre-Alembic DB (tables
  but no `alembic_version`, e.g. an old dev `grocery.db`) is **stamped** at head on first
  boot, not re-created — so existing DBs (and a persistent Postgres) upgrade cleanly.
  **Tests build schema via `create_all` directly** (in-memory), so they don't touch
  Alembic. The Dockerfile must `COPY alembic ./alembic` (runtime needs the scripts).

## Per-unit price, loyalty bonus, app price

- **Per-unit price & loyalty bonus are display-only fields** pulled from data we
  used to discard: `Offer.price_per_unit` = the source's per-unit string
  ("1 kg = 13.33"), from the flyer `priceByBaseUnit` / Lidl `pricePerUnit`
  (formatted client-side by `mobile/src/format.ts` `fmtPricePerUnit`).
  `Offer.loyalty_note` = a REWE card bonus ("1,00 € Bonus"), parsed from an `OTHER`
  deal's description/conditions by `bonial.py` `_loyalty_note` (most bonuses lack
  the `isCard` flag, so match on the "€ Bonus" text, not `isCard`).
  `Offer.app_price_cents` = a chain's **app-coupon price** (EDEKA "App-Preis" 2,99 €,
  the Milka example), parsed by `bonial.py` `_app_price` from a `SPECIAL_PRICE` deal
  whose `conditions[].other` contains "app" — **app markers only** (APP-PREIS / NUR
  MIT APP / …); Payback / "6 für" multibuy / "ab 2 Kisten" bulk / day-only specials
  are skipped (not a simple per-item price). **The app price is the card headline** (2026-07-04):
  when present + below the flyer price it becomes the main price + a gold "Mit App" pill, the
  flyer/regular price is struck through, and the **discount badge is computed from it** — mobile
  pure `src/appPrice.ts` (`hasAppDeal`/`headlinePriceCents`/`headlineStrikeCents`/
  `headlineDiscountPct`; badge base = `regular_price_cents ?? price_cents`, so the ~25/PLZ app
  offers with **no** struck regular finally get a badge too). It also drives the **"Biggest
  discount" sort** (`compareOffers`). The full regular/flyer/app breakdown stays in the **deal
  detail** (`FlyerModal`, "Mit App: …"); ~40–53 EDEKA/E-center offers/PLZ (roughly half with a
  struck regular, half without). **Backend stays display-only** — the basket optimizer, Compare,
  and the "Lowest price"/"Cheapest €/kg" sorts keep the guaranteed flyer `price_cents` (the app
  price is conditional on installing the chain app). Fields already in `OfferOut`, so it's an
  OTA-only change (no re-scrape / no cache-clear).

## Raw source payloads

- **Raw source payload is persisted for "View payload"** (`Offer.raw_payload`, JSON Text): the
  scrapers capture the **full** source object verbatim (`ScrapedOffer.raw` — flyer `content` dict
  in `bonial.py`, Lidl coupon dict in `lidl.py`), written by `run.py` `_upsert`. Served on demand
  by **`GET /api/offers/{id}/payload`** (`{id, source, payload}`) — deliberately **not** in
  `OfferOut` (too big for the 2000-offer list). The app's `FlyerModal` has a **"View payload"**
  button that lazily fetches + pretty-prints it (every field the source returns, incl. ones we
  drop: flyer `parentContent`/`publisher`/`linkOuts`/alt images/`deals[].min`; coupon
  `offerType`/`redemptionChannel`/`productIds`/`featured`). **Set at scrape time** → `raw_payload`
  is null for pre-capture/sample rows (UI shows "not captured yet"); the weekly pipeline's
  scrape backfills it, since every week's database is built from scratch. Migration `210fa9f3d7a9`. **Payloads are prefetched + cached on-device for
  offline, cold-start-free viewing** (the per-offer fetch otherwise cold-starts the sleepy free
  tier every inspection): **`GET /api/offers/payloads?plz=`** returns *every* deduped offer's
  payload keyed by id (mirrors `/api/offers`' dedup + validity filter so ids line up; ~2 MB; not
  in `OfferOut`). `DealsScreen` `prefetchPayloads()` fetches it in the **background after a deals
  fetch** (Render is warm) — **gated**: only downloads when the `payloadCache` is missing / a new
  flyer week (`dealsStale`) / the deal count changed, so a no-change pull-to-refresh doesn't
  re-pull 2 MB. Stored in its **own** `payloadCache` key (`storage.ts`, single-PLZ ~2 MB, separate
  from the 1 MB `dealsCache`; cleared with the deals cache + on reset). `FlyerModal` reads the
  cache **first** (`key in cache.byId`, so a captured-null shows "not captured" offline too),
  **falling back** to `GET /api/offers/{id}/payload` on a miss — so it degrades safely during the
  deploy window / for an un-prefetched offer.

## The "Cheapest €/kg" sort

- **"Cheapest €/kg" sort** uses `OfferOut.unit_price_cents` — `app/unit_price.py`
  `unit_price_cents()` normalizes `price_per_unit` to cents per **kg or litre** on
  one comparable axis (German Grundpreis; per-`Stück`/`wl`/`m`/malformed → None).
  It's **computed in the serializer** (no DB column/migration); the app sorts the
  loaded set client-side, nulls sink to the bottom. Sort is chosen in the **FilterSheet**
  (`SORT_OPTIONS`/`sortLabel` in `sort.ts`) with **3 modes** — *Lowest price* (`price_cents` asc), *Biggest discount*
  (`discount_pct` desc), *Cheapest €/kg* (`unit_price_cents` asc) — all via one
  `compareOffers(a,b,mode)` comparator reused by the flat list, the within-group order, and
  the "More" bucket (so "discount" ranks by % even inside a category, not by price).

## Normalizing the Grundpreis

- **The raw Grundpreis is normalized at serve time** (`unit_price.py`
  `normalize_price_per_unit(ppu, price_cents)`, called by the serializer **before** the
  derive fallback). `Offer.price_per_unit` mirrors the feed verbatim and the feed is
  inconsistent — only `"1 kg = X"` parses (both here and in the app's `fmtPricePerUnit`), so:
  **`"(1 kg = 8.05)"`** (parenthesized — ~19% of served offers!) is unwrapped (the anchored
  `_EQ_RE` can't read it, and the card rendered literal garbage `"8,05) €/(1 kg"`); a bare
  **label** `"kg-Preis"`/`"100-g-Preis"` (the price IS the per-unit price) is rebuilt from
  `price_cents`, with per-100g normalized **to kg** (the feed's own convention — EDEKA's
  0,39 €/100 g cherries carry `"1kg = 3,90"`); `"kg-Preis = 4.98"` → `"1 kg = 4.98"`; and the
  German shorthand `"-.90"` → `"0.90"`. A label with no price returns None **so the derive
  fallback can run** (a non-null junk string used to suppress it). Non-kg/l units (`1 WL`,
  `1 m²`) are unwrapped for display but stay unsortable. Lifted €/kg coverage **53% → 72%**
  of a Berlin PLZ (+272), display + sort fixed in one place — **no OTA, no re-scrape**.
  **The leading `1` is optional and the unit may be a word** (`_BARE_UNIT`, added for ALDI):
  `"kg = 5.97"`/`"(Liter = 0.99)"` → `"1 kg = 5.97"`/`"1 l = 0.99"` — ALDI drops the amount every
  other chain prints, so `_EQ_RE`'s `^\s*1` anchor rejected it (only **2%** of ALDI was sortable →
  **66%**). Only an *optional literal `1`* is allowed — `"100 g = 2.19"` must NOT read as per-kg.
  Also: a colon typo'd as the decimal separator (`"Liter = 1:75"`) is substituted **before** the
  value is read (else it silently parses as 1.00 — a wrong €/kg is worse than none); the value is
  cut to its leading number, dropping `ATG` (Abtropfgewicht) and range tails (`"6.64/5.98"` → the
  value the card already showed) while **keeping** the German whole-euro `"4.-"`. This also
  canonicalizes the feed's missing spaces (`"1kg=5,66"`), which **1385 of 3599** stored Grundpreise
  had — they were rendering **`"5,66 €/1kg"`** on the card (`fmtPricePerUnit` strips `^1\s+`, so it
  needs the space). Verified: 0 regressions over all 5505 stored offers, +12 newly sortable.

## Recovering a missing Grundpreis

- **Missing Grundpreis is recovered at serve time** (`unit_price.py`
  `derive_price_per_unit(unit, price_cents)`, used by the serializer when
  `Offer.price_per_unit` is null/unnormalizable), three cases: (1) the Grundpreis is **embedded in
  the description** ("…1 kg = 5.67 150 g") → extract it; (2) the item is sold as a
  **single net weight/volume** → **divide** the price by that amount on the €/kg|€/l
  axis ("500-g-Schale" @ 1,49 € → "1 kg = 2.98", "2,5 l" → €/l, "Klasse I 1 kg" is
  just the num=1 case); (3) anything ambiguous → None (a wrong €/kg is worse than
  none). The division **guards the traps** (`_DIVIDE_TRAP` + a one-token rule): a
  multipack ("3x 400 ml", "20 × 10 g"), an approximate ("Ca. 1,1 kg"), a numeric
  range ("250-300 g", "1,2/1,1 kg"), or any *second* quantity incl. a count ("900 g
  30 Stück", "500 g 1 kg") → None; a lone hyphenated weight ("500-g-Schale") is fine
  because the range rule needs a digit on **both** sides of the separator. Feeds the
  card display + `unit_price_cents`; serve-time only (no DB column/migration), so it
  applies on the next deploy without a re-scrape. Lifts live €/kg coverage
  **~52% → ~69%** of offers (+~230). **Scrape-time twin — the `kg-Preis` flag**
  (`bonial.py` `_kg_price`): by-weight items (loose Honigmelone) flag the SALES_PRICE
  deal with a `conditions[].other == "kg-Preis"` while `priceByBaseUnit` is empty — the
  advertised price IS per kg, so the parser stores `price_per_unit = "1 kg = <price>"`
  (the Lidl-coupon shape both `unit_price_cents` and the app already parse). Exact-match
  the normalized condition (a REWE travel offer has "Festpreis" inside a long condition
  and must not match); `priceByBaseUnit` wins when present.

## Organic ("Bio") filter

- **Organic ("Bio") filter** (`app/organic.py` `is_organic` → computed `OfferOut.is_bio`):
  serve-time deterministic detection of organic offers from the name/brand — a word-boundary
  `bio`/`öko`/`organic` + organic brands (Bioland/Demeter/Naturland/Alnatura/dennree); the word
  boundary guards substring traps ("…symbiose", "antibiotikafrei"). **No DB column / migration /
  re-scrape** (like `unit_price_cents`/`valid_days`), so it applies on the next code deploy.
  The app badges Bio offers (green pill, `OfferCard`) + a **"Bio only"** option in the FilterSheet
  (shown only when some offer is `is_bio`; filters client-side, composes with
  store/category/search/special-days). ~6% of a Berlin PLZ's offers.

## Options view, admin guard, scrape throttle, PLZ validation

- **Options view** (`mobile/src/components/OptionsModal.tsx`, ⚙ in the header): maintenance
  actions split **device** vs **server**. Device — *Clear cached deals & reload* (drops
  `dealsCache` then forces `revalidate(true)`, the fix for "deals won't update mid-week"
  since the weekly cache otherwise skips the backend) and *Reset all app data*
  (`storage.clearAllData` → `multiRemove` every key **except the PLZ** + resets state to
  defaults, but **keeps the user's location** — a data reset shouldn't relocate them, so
  `onResetAll` just `revalidate(true)`s the current PLZ instead of jumping to `DEFAULT_PLZ`).
  Server — *Re-scrape* (`api.scrape`, upsert) only. Destructive actions use an **inline
  two-tap confirm** (not `Alert.alert`, which drops its buttons on react-native-web).
  **The app has NO admin action and holds NO admin credential** (the *Wipe & re-scrape*
  button and its client token were removed 2026-11-30): every `EXPO_PUBLIC_*` value is
  inlined into the published bundle, so a credential can never be one. Admin endpoints are
  operator-only, called from outside the app.
  `mobile/src/__tests__/publicEnv.test.ts` pins the full set of `EXPO_PUBLIC_*` names the app
  reads and asserts `eas-update.yml` injects none — never put a credential in one.
  `POST /api/reset` deletes **all** offers then re-scrapes one PLZ (unlike `/api/scrape`'s
  in-place upsert, so it also clears stale rows the scrape no longer touches). **Admin guard
  (2026-07-03)**: `/api/reset` AND `/api/recategorize` require **`ADMIN_TOKEN`**. Empty is not
  "unguarded": on a DEPLOYED instance (Lambda sets `AWS_LAMBDA_FUNCTION_NAME`; Render sets
  `RENDER`/`RENDER_GIT_COMMIT`) an empty token makes both endpoints 403 — fail-closed, because
  a dashboard value that must be remembered forever is the kind that stays unset. Local dev
  and CI (neither env var present) stay open, so no one needs to invent a token. The token
  rides in an `X-Admin-Token` header (headers stay out of access logs), compared timing-safe,
  failures logged with the client host. **To enable it on Render, generate a fresh random
  value** (`python3 -c 'import secrets; print(secrets.token_urlsafe(32))'`) and set it only
  in Render → Environment; **never reuse a value that was ever shipped in an `EXPO_PUBLIC_`
  variable** (or one copied from a local `.env`).
  **`/api/scrape` stays tokenless but throttled** (2026-11-30): `plz` must be five ASCII
  digits or the request is a **422 before any work** (omitted/empty → `DEFAULT_PLZ`, the
  cold-start path); every scrape — including a PLZ the server has never seen — respects a
  **global 15s min-gap**, and a PLZ that already has offers also re-scrapes at most once/10
  min (skip → `scraped=0, skipped=true`). The decide-and-record step is under a lock, since
  sync endpoints run on a thread pool. The same 5-digit check (`schemas.PLZ_PATTERN`, an
  optional group so `""` still means "no PLZ") guards every endpoint that takes a `plz`,
  including `/api/optimize`'s body. Only an accepted scrape records a time, so refused ones
  cannot extend the gap or a cooldown. `/api/nearby-stores`' explicit `lat`/`lng` must be
  finite and inside a box around Germany (`_DE_LAT`/`_DE_LNG` in `api/offers.py`), else 422.
  **Validity filters use
  `berlin_today()`** (`app/validity.py`), not server-local `date.today()` — the host runs UTC.
  This filter is what keeps a STATIC weekly snapshot honest: validity is evaluated per
  request, so day-limited (Thu-Sat) deals and Rossmann's Friday week retire mid-week even
  though the database does not change until Sunday.
  A `/api/reset` wipe self-heals via the immediate re-scrape but comes back sparse on a
  sample-fallback (re-run when the source is reachable).
