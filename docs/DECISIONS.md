# Decision log — the roads not taken

When a design fork gets decided, the **rejected** options hold most of the thinking: the
tradeoff that made the call close, and often a "worth trying later". That evaporates the moment
we move on. This file keeps it.

Each entry: the fork, every option with its tradeoff, what was chosen and why, a **status** per
rejected option, and a **revisit hook** — the concrete seam where trying it later would plug in.

Skip trivial forks (a name, a colour, a one-line default). This is for decisions with real
alternatives.

> Started 2026-08-09 and backfilled from that session plus the one before it. Earlier decisions
> live in the area notes under `docs/` (moved out of `CLAUDE.md` on 2026-12-21) and in PR bodies;
> they were not retro-fitted here.

---

## Backlog — alternatives worth trying later

The one-glance menu. Only `deferred` items appear here.

- **Serve-time `valid_from <= today` filter on `/api/offers`** — would stop a Sunday-scraped
  flyer being browsable a day before it starts. Deliberately not done; see *Restored offers
  serve a day early*.
- **A brochure "age" guard as a second signal** — an active brochure that started more than a
  week ago is probably not this week's flyer. Would have caught the Rossmann case independently
  of the imminence window; see *How to stop a stale supplement shadowing the weekly flyer*.
- **Raise the `/api/offers` serve cap (2000) so Netto and Kaufland become addable** — both
  measured over it; see *Which chain becomes the sixth, and the cap it runs into*.
- **A `{"default": 100, "dm": 60}` per-chain override map in the data gate** — only worth it if
  a healthy week ever lands in the 100–160 band; see *Per-chain floor: one number or per-chain*.
- **Move Coffee into the Drinks section** — kept in Grocery by the user's call; a one-line
  change to `DRINK_CATEGORIES` if Drinks ever feels thin. See *Where a "Drinks" section lives*.
- **Fold the `ae/oe/ue` transliteration in search too** — `apfel`→`Äpfel` works; `moehre`→`Möhre`
  does not. One line in `basket.ts` `norm`, but it is shared with the Basket matcher; see
  *How far the umlaut fold reaches*.
- **Prune the History entry when a basket add is undone** — History is append-only today, so a
  mis-tap leaves a row behind; see *What happens when you press the Basket button a second time*.
- **A flyer-thumbnail strip above the deals list** — the most discoverable place to surface
  this week's flyers, at the cost of vertical space on the busiest screen; see *Where the
  flyer pages are opened from*.
- **Tap an offer to jump to its page in the flyer** — each offer's stored payload already
  carries `parentContent.page.number` plus a normalised bounding box; see *Where the flyer
  pages are opened from*.
- **Clear the transitive Dependabot alerts via an Expo SDK upgrade** — none of them ship to the
  device (proven per platform); see *What to do about the Dependabot alerts that no PR can fix*.
- **Let layer 1 fall through (not default to `household`) under food-only promo nodes** — hidden food
  would surface in `other`, where the weekly audit reads it, instead of behind the Non-food toggle.
  Costs ~34 uncategorised foods and a few wrong landings today. See *How to un-hide food filed under
  promo and house-brand nodes*.
- **Publish more than one postal code** — `SCRAPE_PLZ` becomes a list and the weekly scrape
  loops; `/api/offers` already filters by `Store.plz`. See *Where the backend lives after
  Render*.
- **Serve the week as static JSON instead of a function** — zero wait, no cloud account. Needs
  a client-side `valid_to` filter and precomputed nearby-stores; the exporter already produces
  the files. See *Where the backend lives after Render*.
- **Lambda + a hosted Postgres** — the variant that keeps on-demand scraping of any postal
  code, at the cost of a second vendor. See *Where the backend lives after Render*.
- **Precompute nearby stores into `week.db`** — would make `/api/nearby-stores` a pure read and
  remove the only endpoint that can outlive its timeout on a cold environment. See *Where the
  backend lives after Render*.

---

## 2026-09-12 — Where the backend lives after Render, and where the week's data lives

The user: *"I want to host the backend somewhere else. It's so annoying to have to wait.
Couldn't just use serverless functions? Or another free method?"*

**The wait was diagnosed before anything was chosen, and it was not the host.** Render slept
after 15 minutes of idling *and* gave the container an ephemeral disk, so `main.py`'s boot
scrape — whose only condition is "the offers table is empty" — ran on every cold start: ~15
paced outbound requests, 30–60 seconds before `/health` would answer. Any host would have had
the same problem, and Lambda would have been *worse*, because its init phase is capped at 10
seconds. So the real fork was never "which host" but **where the data lives between requests**.

### Fork 1 — the host

| option | tradeoff |
| --- | --- |
| **AWS Lambda, the week's SQLite inside the deployment package** (chosen) | $0 inside the Always Free tier (1M requests, 400k GB-s, 100 GB egress/month — indefinite, not a trial), no database server, nothing to keep warm, and a week becomes a function version so rollback is a CloudFormation operation. Costs: an AWS account that can be billed — a new account's credit-funded onboarding plan closes at six months unless upgraded, though an account predating 2025-07-15 is on the legacy tier — and on-demand scraping of arbitrary postal codes has to go (Fork 3). |
| Static JSON on GitHub Pages | The only option with a genuinely zero wait and no card at all. Rejected for now rather than on merit: it needs a client-side validity filter (the app has none — the serve-time `valid_to >= berlin_today()` filter is what retires day-limited deals mid-week), precomputed nearby-stores, and it gives up the live store lookup. |
| Lambda + a free hosted Postgres (Neon) | Keeps on-demand scraping and the admin endpoints. Adds a second vendor, a cold-start database connection, and migrations have to move into the deploy step. |
| Koyeb free (Frankfurt) + Neon | Keeps every feature and needs no card, but sleeps after an hour and wakes in 1–5s — the same shape of problem, just shorter. |
| Keep Render, ping `/health` every 10 minutes | ~10 lines, within the 750 free instance-hours. Does not leave Render, keeps the ephemeral disk, and spends a scheduled job hiding a design problem. |
| Oracle Cloud Always Free VM | Genuinely always-on and free. Oracle reclaims Always Free instances idle under 20% CPU for 7 days — which describes this API exactly. |
| Google Cloud Run | Good scale-to-zero, but needs a billing account and EU egress is outside the free 1 GB allowance. |

**Chosen: Lambda with the data in the artifact.** Statuses: static Pages —
`deferred — worth trying`; Lambda + Neon — `deferred — worth trying`; Koyeb —
`rejected — same sleeping shape, and the least to learn from`; Render keep-alive —
`rejected — hides the problem instead of fixing it`; Oracle —
`rejected — reclaims idle instances, and this API is idle by design`; Cloud Run —
`rejected — billing account required and EU egress is not free`.

**Revisit hook (static Pages):** `app/scripts/package_week.py` already exports
`served_<vertical>.json` — the exact files the gate judges — so the static variant is a publish
step plus a client-side `valid_to` filter, not a rewrite. **Revisit hook (Neon):**
`settings.database_url` plus the one `snapshot_mode` branch in `lifespan`.

### Fork 2 — how the data reaches the function

| option | tradeoff |
| --- | --- |
| **Inside the deployment package** (chosen) | Zero moving parts at runtime, and it makes a bad week *unshippable*: the gate judges the exported week and the deploy only happens if it passes. A week is a function version, so rollback is free. Costs: a code deploy must explicitly carry the live data forward, or it silently wipes the week. |
| A Lambda layer holding `week.db` | Separates data from code cleanly. But a stack update resets `Layers` from the template, so a code deploy would drop the data layer and 500 every request — a silent, total failure with an obvious-looking cause. |
| EFS, or S3 fetched per invocation | Both keep data and code independent. EFS needs a VPC (and NAT for outbound calls); S3 adds a per-request fetch and a fail path on the hot read path. Neither earns its complexity for 7.6 MB that changes weekly. |

**Chosen: in the package.** The one sharp edge is recorded as a test
(`test_a_code_deploy_carries_the_live_week_forward_and_never_scrapes`) and a workflow step that
pulls `week.db` off the live function before building. Layer —
`rejected — a template deploy resets Layers and the data vanishes`; EFS/S3 —
`deferred — only if week.db outgrows the package limits`.

### Fork 3 — what happens to an unpublished postal code

Scraping on demand is what made any PLZ work, and it cannot survive a read-only deployment.

- **Publish one PLZ; an unpublished one reads "no deals published yet"** (chosen — the user's
  call). Honest, and the app already handles an empty read without destroying its cache.
- **Publish several**, one store set per PLZ in the same `week.db`. `deferred — worth trying`.
  **Revisit hook:** `SCRAPE_PLZ` becomes a list and the scrape loops; nothing else changes,
  because `/api/offers` already filters by `Store.plz`.
- Keep a second writable host just for on-demand scrapes —
  `rejected — two backends to keep in agreement, for a case one user hits once`.

This also removed the weekly workflow's `plz` dispatch input: the scrape's output *is*
production's data now, so a manual postal code would replace the week every user sees rather
than probe it. Pinned by a test.

### Two smaller calls, recorded because both look arbitrary later

- **`sam deploy` through a CloudFormation stack, not `aws lambda update-function-code`.** The
  direct call is simpler and has a 50 MB ceiling the package will eventually cross, but the
  real reason is drift: it would leave the live function's code diverged from what
  CloudFormation last saw, so the next template-only deploy would silently overwrite the data
  with whatever that run happened to package.
- **No `Cors` block on the Function URL.** The app's own `CORSMiddleware` sets the header;
  two owners send it twice and browsers reject the response outright. One owner per header.

---

## 2026-08-28 — Where the flyer pages are opened from, and how many

The user asked to see "the first 5 (for now) flyer pages for each store — usually the first few
pages have the best deal". Two forks fell out of it.

**Fork A — the entry point.**

- **A "View flyer" chip on each Stores-sheet row** — matches the mental model (this *store's*
  flyer), costs no layout budget, reachable from every view. Two taps deep.
- **A strip of page-1 thumbnails above the deals list** — the most discoverable option, but it
  spends vertical space on the busiest screen and you would rarely see it when landing on My
  Categories.
- **Both**, sharing one viewer.

**Chosen: the Stores-sheet chip** (user's call, from mockups). The header could not have been a
third option — it is measured at 373 of 375pt.

- Strip — `deferred — worth trying`. **Revisit hook:** `FlyerPagesView` and `flyerPagesCache`
  are already shared and chain-keyed, so the strip is purely a new caller — no data work.
- Both — `rejected — nothing to learn from shipping two entry points at once`.

**Fork B — how many pages to store.**

- **Store only the first 5** — smallest table, but "for now" then means a re-scrape to change,
  and a scrape is weekly.
- **Store every page, cap in the app** — the cap becomes one OTA-only constant.

**Chosen: store everything, `FLYER_PAGE_CAP = 5` in `FlyerPagesView.tsx`.** The rows are tiny
(a URL and two dates) and raising the cap must not have to wait for Sunday.

**Also decided, with no real alternative once measured:** the brochures are ranked by **page
count**, because REWE runs three in one week with identical title, type and validity (34/30/24).
The brochure node's `score` field was **rejected** — relevance/ad-shaped, i.e. exactly the
host-personalised kind of value that has bitten this repo before, and page count is
deterministic.

A third thing surfaced and is worth its own line: each offer's stored payload carries
`parentContent.page.number` and a normalised bounding box, so "tap a deal, jump to its spot on
the page" is buildable with no new capture. `deferred — worth trying`. **Revisit hook:**
`FlyerModal` already has the payload in `payloadCache`; the pager takes an initial index.

---

## 2026-08-18 — Where a "Drinks" section lives, and what it takes with it

The user asked for drinks out of the grocery list ("I'm just looking for food and it's
distracting") and for a Drinks button on the home screen. Measured that day: grocery served
**1,926 of the 2,000 cap** and drinks were **237** of it, so this was also the cheapest
headroom available.

### Fork 1 — where the split happens

| option | tradeoff |
| --- | --- |
| **A backend vertical scoped by CATEGORY** (chosen) | Needs a second shape of `VerticalSpec` and a partition invariant between two entries. Buys real cap headroom (grocery 1,926 → 1,689), and every existing contract — one `vertical` param, one cache key per section, one gate profile — keeps its shape instead of growing an exception. |
| A client-side filter over one grocery fetch | No backend change and no deploy ordering. But the 1,926-row query stays at 96% of the cap, i.e. it fixes the *complaint* and not the *problem* underneath it, and every count the app derives (chips, facets, Compare) would need its own drinks-aware branch. |
| A `?exclude_category=` query param | More general, and generality is the trap: the app would then own the definition of "what is a drink", in a query string, with no server-side invariant tying grocery's exclusion to drinks' inclusion. |
| Drinks as a fourth *chain set* (a drinks retailer) | Not the request, and there is no such flyer source. |

**Chosen: A.** Status of the rejected: client-side filter — `rejected — leaves the cap
problem`; `exclude_category` — `rejected — moves the partition to the client, where nothing
can enforce it`; drinks retailer — `rejected — no source`.

**Revisit hook:** `backend/app/verticals.py`. A second category carve-out is now a
`VerticalSpec(categories=…)` entry plus the matching `excluded_categories` on its home
section; `tests/test_verticals.py` checks the agreement generically, so nothing new is needed
to make it safe.

### Fork 2 — does Coffee go with the drinks?

Coffee is 42 offers and was split out of `soft_drinks` in July for the same "a bag of beans
is not a soft drink" reason. **The user chose to keep it in Grocery** — it is an aisle you
cook from. Status: `deferred — worth trying` if the Drinks section ever feels thin; it is a
one-line change to `DRINK_CATEGORIES`, and a test pins the current answer so the move has to
be deliberate.

**Revisit hook:** `DRINK_CATEGORIES` in `backend/app/verticals.py`, plus the assertion in
`test_drinks_is_the_grocery_chains_and_nothing_else`.

### Fork 3 — is the Basket scoped to the section you are standing in?

| option | tradeoff |
| --- | --- |
| **Merged across Grocery + Drinks** (chosen, the user's call) | The two sections are the same six supermarkets and one shopping trip, so a beer belongs on the same list as the bread. Costs a companion-cache read in `DealsScreen` and a rule about when it may be fetched. |
| Scoped, exactly like Drugstore | Zero new mechanism, consistent with the existing section boundary. But a basket that says "No deal this week" for a beer that *is* on sale two taps away is wrong in the way the user would actually notice. |

Status of the rejected option: `rejected — the sections are one shopping trip`. Note this is
where Drinks stops resembling Drugstore: the drugstore chains are a different errand, so
merging *that* would be wrong for the same reason merging this is right.

**Revisit hook:** `companionVertical()` in `mobile/src/verticals.ts` — it returns `null` for
Drugstore, which is the whole statement.

## 2026-08-11 — Which chain becomes the sixth, and the cap it runs into

Netto, Penny and Kaufland all sat in the store directory as "Deals coming soon". Probed live
(Berlin cookie, paced) on 2026-08-11 — all three publish a normal weekly on meinprospekt:

| candidate | publisher | raw products | grocery total | vs the 2000 serve cap |
|---|---|---|---|---|
| **Penny** | `DE-1050` `/penny-de` | 313 (255 deduped) | ~1930 | **under** |
| Netto Marken-Discount | `DE-1034` | 461 | ~2070 | over |
| Kaufland | `DE-424316869` | 723 | ~2280 | over |

| Option | Tradeoff |
|---|---|
| **A. Penny now; Netto/Kaufland behind a cap decision** | Ships a whole chain with no cap work. Penny is REGIONAL (Berlin `2501215484` vs Munich `2501215489`), so the existing cookie pinning is what makes it correct — the well-trodden REWE/EDEKA path. |
| B. Netto first | The everyday Berlin discounter and the bigger content win, but it crosses the cap, and `store_locator` prefix-matches **two** unrelated Nettos (`DE-1034` Marken-Discount and `DE-1122` "mit dem Scottie") into one slug. Two problems in one PR. |
| C. Kaufland first | Biggest content win (723), clearly over the cap, and its brochures run overlapping mid-week windows (08-05→08-12 *and* 08-09→08-12) that `_select_brochures` has never been exercised against. |
| D. Add a server-side `q` search param instead of raising the cap | Does **not** solve it. Search is only one of ~12 passes over the loaded array — category chip counts, `presentChains`, facet counts, Basket matching, Compare and Recipes all read the same list, so a truncated browse list makes all of them quietly wrong. |
| E. Raise the cap to ~3000 | The actual fix when it is needed. Deferred only because Penny does not need it. |

**Chose A.** Truncation is the reason the cap matters at all: `/api/offers` slices *after* a
discount sort with nulls last, and REWE/EDEKA/E center/ALDI mostly publish no strike price — so
the rows dropped at the cap are disproportionately those chains. Shipping a chain that crosses it
would silently corrupt the very comparisons the app exists for.

- B, C — **deferred — worth trying**, both gated on E.
- D — **rejected**: measured to fix the wrong surface.
- E — **deferred — worth trying**, and it is the prerequisite for B and C.

**Revisit hook:** `limit: int = Query(200, ge=1, le=2000)` in `backend/app/api/offers.py`, the
matching `q.set('limit', '2000')` in `mobile/src/api.ts`, and `SERVE_LIMIT` in
`.github/scripts/verify_deals.py` — all three must move together, and the gate's truncation check
is what will tell you when.

---

## 2026-08-09 — How to stop a stale supplement shadowing the weekly flyer

Rossmann served **2 offers of 302** because `_select_brochures` early-returned on any *active*
brochure, and a 6-page, 11-day supplement was active while the real 26-page weekly started that
evening. The fork was how to express "this is the current edition", given that validity alone
cannot.

| Option | Tradeoff |
|---|---|
| **A. Union active + "starts today or tomorrow (Berlin)"** | Encodes the real publishing calendar. Needs a second, tighter window than the existing lookahead. |
| B. Tighten `MAX_FLYER_DAYS` below 11 days | One-line change, but **span is the wrong discriminator** — it would also drop legitimate 11-day brochures, and a 15-day supplement would still slip through. |
| C. An "age" guard: an active brochure that started >7 days ago cannot suppress the upcoming branch | Also correct here, and orthogonal to A. Needs a threshold picked from data we do not have much of. |
| D. Reuse `UPCOMING_LOOKAHEAD_DAYS` (8 days) for the union | No new constant — but it pulls in the *following* week mid-week (Lidl already lists its next-next flyer 7 days out). |
| E. Pick the brochure with the most pages | Tempting, and wrong: page count is not a contract, and a legitimately small weekly would lose. |

**Chose A.** The window is expressed in Berlin calendar days rather than hours because every
boundary in this feed is a Berlin midnight, so an hour count drifts across DST. Its safety is
*provable* from the calendar rather than tuned: a weekly ends Sat ~23:00 Berlin and the next
starts Mon 00:00, so while one is active "today or tomorrow" reaches at most Sunday — the two
sets can never overlap.

- B — **rejected**: span does not discriminate; it is what already failed.
- C — **deferred — worth trying** as a *second* signal if a case appears that A misses (e.g. a
  supplement running while the weekly is genuinely absent).
- D — **rejected**: measured to leak next week's prices mid-week.
- E — **rejected**: no contract behind it.

**Revisit hook:** `_starts_within_a_day()` and `_select_brochures()` in
`backend/app/scrapers/bonial.py`. C would slot in as an extra filter on the `active` list, right
where it is built.

---

## 2026-08-09 — Restored offers serve a day early

Fixing Rossmann restored 300 offers whose `valid_from` is the following Monday, and
`/api/offers` filters `valid_to >= today` with **no `valid_from` clause** — so they became
browsable on Sunday.

| Option | Tradeoff |
|---|---|
| **A. Leave it** | Consistent: every grocery chain's Sunday-scraped flyer already behaves this way, and the weekly reset exists precisely to load the coming week. |
| B. Add `valid_from <= today` to the serve filter | Strictly more correct about "on sale now" — but it would also hide **day-limited** deals (a Thu–Sat special) for most of the week, which the app deliberately shows with an orange day pill. |

**Chose A**, as the smaller and more consistent change; B was out of scope for a scraper fix.

- B — **deferred — worth trying**, but only together with a decision about day-limited offers,
  since it changes them too. It is not a pure win.

**Revisit hook:** the validity filter in `backend/app/api/offers.py`, and `valid_days` /
`day_limited` in `backend/app/validity.py`.

---

## 2026-08-09 — Naming a rule narrowly vs guarding a broad one

A candidate `président` → cheese would have filed **"Corsaire Réserve du Président"**, a French
dry wine, as cheese. The wine has no category path, so nothing above layer 6 protects it.

| Option | Tradeoff |
|---|---|
| **A. Narrow the token to `président carré`** | Fixes the one product it was written for; buys no coverage of future Président cheeses. |
| B. Keep bare `président`, add a guard entry above it for the wine | The project's established idiom for a broad-token-with-nameable-exceptions (`bananen` shipped this way). Broader coverage, one more rule to maintain, and the exception list grows with every wine that borrows the word. |
| C. Drop it; leave the product in `other` | Honest, but `other` renders in the food list. |

**Chose A.** "Président" is a *word*, not a product kind — Réserve du Président, Cuvée du
Président — so the exception list under B is open-ended in a way `bananen`'s was not.

- B — **rejected**: the false positives are not enumerable, which is the project's own bar for
  shipping a broad token.
- C — **rejected**: leaves a cheese unclassified for no gain.

**Revisit hook:** the `cheese` tuple in `_RULES`, `backend/app/categories.py`. If Président
cheeses start appearing under other names, B becomes the better shape.

---

## 2026-08-09 — Photo sweep before or after the Rossmann fix

The user asked for the full sweep in the same session as the outage fix.

| Option | Tradeoff |
|---|---|
| **A. Fix and deploy Rossmann first, then sweep** | Sheets cover the restored 302 products, and the drugstore vertical is not 63% one chain's clothing clear-out. Costs a deploy wait. |
| B. Sweep immediately, in parallel | Faster wall-clock, but samples a dataset about to change by 300 products and re-finds what the pending classifier PR already fixes. |

**Chose A**, and additionally computed each product's *post-PR* category locally so the sheets
never showed an answer that was already fixed.

- B — **rejected — measurement-ordering**, not a preference: the sweep's whole value is judging
  the answer the user will actually see.

---

## 2026-08-08 — Per-chain floor: one number or per-chain

`chains >= N` counts *presence*, so a chain serving 2 offers read as healthy. The fork was how
to add cardinality without the gate flapping during a chain's normal publishing gap.

| Option | Tradeoff |
|---|---|
| **A. One floor (100) for every chain, armed only by `--post-reset`** | Simple, one number to calibrate. Right after a wipe-and-re-scrape every chain should be full, so a thin one is an incident. |
| B. Per-chain floors derived from each chain's measured history | Tighter, but five numbers to maintain and only one Sunday of data for dm and Rossmann. |
| C. Percentage-of-total floor | Self-scaling — but it moves when *other* chains move, so one collapsed chain raises the bar for the rest. |
| D. Always-on, not gated on `--post-reset` | Catches more, and would have gone red every Saturday when Rossmann's week legitimately ends. Training the user to ignore the alarm is worse than the miss. |

**Chose A.** 100 sits 2.6× above the worst observed failure (Lidl's 38-offer partial parse) and
2.1× below the worst observed health (dm's 213).

- B — **deferred — worth trying** once there are ~8 more Sundays of the per-chain histogram the
  gate now prints on every run.
- C — **rejected**: the coupling is backwards.
- D — **rejected**: flapping on a designed degradation.

**Revisit hook:** `PROFILES` in `.github/scripts/verify_deals.py`. If a healthy week ever lands
in the 100–160 band, prefer a `{"default": 100, "dm": 60}` override map over lowering the global
number, which would weaken ALDI/Lidl/REWE protection for free.

---

## What happens when you press the Basket button a second time

**2026-08-19.** The deal detail's Basket button was add-only: `disabled` once the product was in
the basket, reading `In basket ✓`, with removal only on the Basket page. The user: *"pressing the
basket button should undo it."* Three forks came out of that.

### Fork 1 — how far does the undo reach?

| Option | Tradeoff |
|---|---|
| **A. The button toggles, and the left-swipe toggles with it** | One rule everywhere; the gesture and its button counterpart can't disagree. But a swipe is easy to trigger by accident, and it now removes rather than no-ops. |
| B. Only the button toggles; the swipe stays add-only | An accidental swipe stays harmless. But the two controls that are meant to be counterparts then behave differently, which is the kind of split that rots. |

**Chose A — the user's call.** The accidental-swipe worry is answered by making the affordance
honest rather than by making the gesture inert: the panel now reads **Remove** on an
already-basketed row, and the card already carries the cart marker, so the destructive version of
the gesture announces itself before you commit to it.

- B — **rejected**: two counterpart controls with different semantics.

### Fork 2 — does an undo prune the History entry the add created?

| Option | Tradeoff |
|---|---|
| **A. No — History stays append-only** | Consistent with the existing rule (only the History page's ✕ prunes) and with a test that already pinned it. Cost: a mis-tap leaves one row in History. |
| B. Yes — the undo fully reverses | Matches the intuition that undo means undo. But it needs bookkeeping to tell "the entry I just created" from one added last week, and it contradicts the append-only contract. |

**Chose A — the user's call.** History answers "what have I shopped for", not "what is in my
basket right now"; the basket already answers the second.

- B — **deferred — worth trying** if mis-taps turn out to litter History in practice.
  **Revisit hook:** `recordInHistory` in `DealsScreen.tsx` would have to return whether it
  inserted, and the toggle would remember that for the session.

### Fork 3 — the coarse key

Not a fork so much as a consequence worth recording. `resolveBasketItem` collapses two melons —
or two pastas — onto one basket row. Under a toggle, swiping product B removes the row product A
added. That was accepted rather than fixed (a finer key would split "I want yoghurt" into a row
per brand, which is not how the basket is meant to work), on the condition that **every affordance
is driven by the resolved key**: the card marker, the button label, and the swipe panel's word all
flip together. Verified live — adding a KNORR Carbonara marked the Delverde Teigwaren too, and
exactly those two rows' panels changed to Remove.

**Revisit hook:** `basketResolve.ts` `resolveBasketItem`. If the shared-row behaviour ever reads
as a bug rather than as the sub-category model working, that is the function to change — and the
three affordances above are what would need to follow it.

---

## How far the umlaut fold reaches

**2026-08-19.** The deals search was `name.toLowerCase().includes(q)`, so typing `apfel` missed
`Äpfel` — 29% of a week's names carry an umlaut or ß. The user asked for a "safety-net". The
question was not *whether* to fold but *with which normaliser*, because the app already has
three and they disagree on purpose.

| Option | Tradeoff |
|---|---|
| **A. `basket.ts` `norm` — fold to the base letter (ä→a, ß→ss)** | Already exists, already what the Basket matches with, so the two surfaces agree on what one word is. Doesn't help someone typing `moehre`. |
| B. `edekaVs.ts` `normName` | Wrong tool: it deliberately KEEPS umlauts, and it is a **persisted key** for hidden deals and History — folding it orphans every stored entry with no migration signal (`nameKey.ts` says so in its header). |
| C. A new search-only normaliser folding both the base letter and `ae/oe/ue` | Most forgiving. But a fourth normaliser, and search would then disagree with the Basket about whether `moehre` is `Möhre` — the exact drift the other three are documented to avoid. |
| D. Generic Unicode stripping (`normalize('NFD')` + `\p{Diacritic}`) | Handles every accent, not just German. But it folds `é`→`e` in brand names the corpus spells deliberately, and Hermes/V8 differences make it the kind of thing that behaves differently on device than in jest. |

**Chose A.** The user's case is the bare vowel, and reusing the Basket's normaliser means the
list and the shopping-plan matcher can't drift.

- C — **deferred — worth trying** if anyone actually types `moehre`. **Revisit hook:** `norm` in
  `basket.ts`; widening it there changes Basket matching too, so re-check `basketResolve` and the
  catalog's duplicate `haehnchen`/`broetchen` keywords, which exist only because `norm` doesn't
  fold that spelling.
- B — **rejected**: persisted-key normaliser, not a matching one.
- D — **rejected**: over-broad, and a runtime-difference risk for no measured gain.

---

## What to do about the Dependabot alerts that no PR can fix

**2026-08-25.** Nine open alerts (7 high, 2 moderate) against `image-size`, `js-yaml`,
`nanoid` and `uuid`. None is a direct dependency; all arrive under `expo@56 → @expo/metro →
metro`. No Dependabot PR exists for any of them, which is correct rather than broken: the
Expo SDK pins its set in lockstep, so a per-package bump breaks `npm ci`.

### The question that decides it: does any of this code ship to the phone?

Answered by building the artifact rather than reading the dependency tree — `npx expo export
--source-maps --no-bytecode` for **both** platforms, then reading the source map's `sources`
array, which is the authoritative list of modules compiled into the bundle `eas update`
publishes.

| | iOS | Android |
|---|---|---|
| modules in bundle | 805 (748 from node_modules) | 803 (746) |
| `image-size` / `js-yaml` / `nanoid` / `uuid` | **0** | **0** |
| control: `react-native-gesture-handler` | 84 | 85 |

The control matters: a check that reports "found nothing" has to be shown capable of finding
something. Two stray TEXT matches in the minified bundle were chased and both are innocent —
`image-size` is a Material Icons **glyph name** inside `@expo/vector-icons`, and the `uuid`
code is `expo-modules-core`'s own wrapper delegating to a NATIVE generator
(`globalThis?.expo?.uuidv4`), not the npm package whose JS carries the bounds bug.

All nine advisories are also DoS/resource-exhaustion requiring hostile input (malformed
ICNS/JXL images, quadratic YAML merge keys, a non-integer `nanoid` size). The only consumer is
the build, and its inputs are this repo's own files.

| Option | Tradeoff |
|---|---|
| **A. Leave them; re-check when the SDK moves** | Zero runtime exposure, proven per platform. The alert count stays visibly non-zero, which dulls the signal over time. |
| B. Upgrade the Expo SDK now to clear them | Clears the list, but an SDK upgrade is a native-rebuild release with its own risk, driven by a build-time-only DoS. |
| C. Add `overrides` to force patched transitives | Fights the lockstep set the framework pins; the exact shape that breaks `npm ci`. |

**Chose A**, on evidence rather than on "probably dev-only".

- B — **deferred — worth trying** at the next SDK upgrade, which should clear these for free.
- C — **rejected**: it is the documented way to break an Expo install.

**Revisit hook:** re-run the two-platform export above after any `npx expo install` SDK bump,
and re-check the same four names. If a future advisory names a package that DOES appear in
that `sources` list, this decision does not apply to it — the whole argument is the zero.

## Where the Christmas range goes

**2026-09-11.** ALDI's seasonal range arrived in September (Dominosteine, Mini Stollen and
Stollenkonfekt, all in `other`), and the stored data had already split it: two Lebkuchen in Bakery,
two Spekulatius in Sweets. The range grows through December, so it was decided once.

| Option | Tradeoff |
|---|---|
| **All in Sweets** | One seasonal shelf, one chip; matches the packaged-cake convention. Moves the two Lebkuchen out of Bakery. |
| All in Bakery | Treats the range as baked goods; moves Spekulatius, Marzipanbrot and the "Weihnachtsgebäck" biscuits out of Sweets. |
| Split by form | Biscuits and confectionery in Sweets, a whole Stollen loaf in Bakery: two chips for one shelf. |

**Chosen: all in Sweets** (the user's call). *All in Bakery* — rejected: the user chose Sweets.
*Split by form* — rejected: the user chose one chip for the whole range.

**Revisit hook:** the `("sweets", ["lebkuchen", "stollen", …])` tuple at the end of
`_FORM_OVERRIDES`, pinned by `test_the_christmas_range_is_sweets`.

## Breaded fish: Fish or Frozen

**2026-09-11.** Iglo Fischstäbchen was served as Fish at E center and as Frozen at EDEKA, and the
stored rows split 13 fish / 6 frozen.

| Option | Tradeoff |
|---|---|
| Fish | The stored majority; the Fish chip already holds frozen fillets, so it is where you would look. |
| **Frozen** | Consistent with the earlier breaded-cheese call (Mozzarella-Sticks and Back-Camembert are Frozen). |

**Chosen: Frozen** (the user's call; the recommendation had been Fish). *Fish* — rejected: the user
chose consistency with breaded cheese over the stored majority.

**Revisit hook:** `("frozen", ["fischstäbchen", "rustipani"])` near the end of `_FORM_OVERRIDES`,
pinned by `test_breaded_fish_is_frozen_like_breaded_cheese`. A plain frozen fillet stays Fish: the
freezer is a shelf, not a category.

## How to un-hide food filed under promo and house-brand nodes

**2026-09-11.** About 30 live products (about 90 in the corpus) were served as `household`, which the
Non-food toggle hides, because the source files them under nodes like `Aktionen > Vegan`,
`REWE > REWE to go` and `Dienstleistungen > Gastronomie`. Layer 1 decides on any non-food root and
never falls through.

| Option | Measured over the corpus |
|---|---|
| Exempt the four food-only node PAIRS from `_path_nonfood` | 44 unhidden, **42 regressions**: products there already lean on `_FOOD_RESCUE` (guacamole, baba ganoush and a ginger shot fell to `other`), and a vegan sunscreen lost its Body aisle. |
| Exempt them only when layer 1 found nothing | Keeps the rescues, but sends 34 foods to `other` and still files vine leaves as wine and a red wine as sweets. |
| **Per-product `_FOOD_RESCUE` tokens** | 88 unhidden, 0 regressions; long-tail work every week. |

**Chosen: per-product tokens.** *Exemption* — rejected: 42 regressions. *Fall-through-only
exemption* — deferred, worth trying: it turns hidden food into VISIBLE uncategorised food, which the
weekly `other` read would then catch.

**Revisit hook:** the `elif not _path_nonfood(path)` seam at layer 1 in `_layers`;
`test_a_node_exemption_was_rejected_because_the_node_leans_on_the_rescue_table` pins the dependency
a plain exemption would break.

## Where the wine signal lives: the caption or the name

**2026-09-11.** Five wines sat in `other` with no usable path, each with "trocken" in its caption.

| Option | Tradeoff |
|---|---|
| A `, trocken` / `, halbtrocken` caption signal (layer 2b) | Catches dry wine by its designation, but outranks the PATH. That moves Maybach offers the source files under `alkoholfreier Wein`, whose payloads bundle an alcohol-free SKU and a Riesling as one offer. |
| **Grape and region tokens in the late `_RULES` block** | Only catches what nothing else claimed; needs a list of varietals. |

**Chosen: late-block tokens.** *Caption signal* — rejected: it would override the path on rows no
text can decide.

**Revisit hook:** the `("alcoholic", ["birra moretti", "chianti", "rioja", …])` tuple;
`test_wine_is_named_by_grape_or_region_never_by_a_dry_caption` pins the Maybach row.
