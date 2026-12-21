# Grocery Helper — agent notes

Berlin grocery-deal finder: Python/FastAPI backend (scrapers → SQLite/Postgres →
API) + React Native (Expo) app. See [README.md](README.md) for the full picture.

## Layout
- `backend/` — FastAPI app + scrapers (`app/scrapers/`), classifier
  (`app/categories.py`), tests (`backend/tests/`, pytest).
- `mobile/` — Expo app (TypeScript); `src/screens/`, `src/components/`,
  `src/api.ts`, `src/storage.ts`.

## Common commands
- Backend **+ web together**: `./dev.sh` (root) — runs uvicorn (:8001) and Expo Web
  (:8081) concurrently, Ctrl-C stops both (kills the process group so uvicorn's reload
  child + Metro workers die too). Preflights venv/node_modules/port-8001-free.
- Backend: `cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8001`
- Backend tests: `cd backend && source .venv/bin/activate && python -m pytest -q`
  (CI also runs `--cov=app`; add a `DB` migration drift check via `alembic check`).
- Backend lint: `cd backend && source .venv/bin/activate && ruff check .` (`--fix` to autofix)
- DB migration (after a model change): `cd backend && alembic revision --autogenerate -m "msg"`,
  review the file, commit. Runtime auto-runs `upgrade head` at startup (`app/migrations.py`).
- **Weekly audit's contact sheets** (2026-08-17, kept instead of rebuilt ad-hoc each week):
  `SCRAPE_REQUEST_GAP_S=0.15 python -m app.scripts.contact_sheets` — labelled per-category
  sheets of every served product's photo, plus `--manifest` (counts only, no fetch) and
  `--category X`. **Override the gap**: the 0.7s default protects the flyer AGGREGATORS, which
  throttle by answering 200 with less content; the images come from a static CDN, and at the
  default a ~2,000-image run takes ~100 minutes instead of nine. Pillow is a declared dep now —
  it had been installed ad-hoc in the venv and was missing from any fresh checkout.
- Mobile typecheck: `cd mobile && npx tsc --noEmit`
- Mobile tests: `cd mobile && npm test` (jest-expo; CI runs `npm test -- --ci`). **Component tests
  work now** (`__tests__/StoresModal.test.tsx` is the first) — three things had to be true and each
  one fails with a misleading error: (1) `testMatch` must include **`*.test.tsx`** (it was `.ts`
  only, which is why RNTL sat installed-but-unused); (2) `setupFiles` needs
  gesture-handler's own `jestSetup.js` (else `RNGestureHandlerModule.default.install is not a
  function`, since every modal is an `AppModal`); (3) `jest-setup.js` sets
  **`IS_REACT_ACT_ENVIRONMENT`**, which jest-expo doesn't — React 19 then refuses `act()`.
  **RNTL v14's `render` is `async`** (it was sync in v13): `await render(...)`, or `screen` is
  unbound and *every* assertion fails with "render function has not been called". **`fireEvent`
  is async too** (`fireEvent.press` returns `Promise<void>`) — **await it**. An unawaited press
  opens overlapping `act()` scopes ("You seem to have overlapping act() calls") and the state
  update is silently DROPPED: the handler fires, no re-render follows, and the test fails far
  away with "unable to find …". A single press usually survives because the next `await findBy*`
  flushes it — flows with several presses in a row do not. Also: **jest-setup's AsyncStorage
  `clear()` must be awaited**; a dangling clear let one test's storage leak into the next (every
  test that re-seeds its own key masked it, until `hiddenItems` — which isn't re-seeded — silently
  emptied the next test's deals list).
  `jest-setup.js` also wires the official **AsyncStorage in-memory mock** (cleared per test — seed
  via plain `AsyncStorage.setItem`) and stubs **@expo/vector-icons** (renders `icon:<name>` as
  text; the real module needs expo-asset, which Metro resolves but jest can't). CI runs
  `npm test -- --ci --coverage`: `collectCoverageFrom` covers **all of src/** (jest's default
  counts only files tests import — the old "81%" was really 64%), and `coverageThreshold` in
  package.json is a **ratchet** set just under the measured floor — raise it as coverage climbs,
  never lower it to make a PR pass. `__tests__/DealsScreen.test.tsx` pins the cache contract
  (fresh cache = zero backend calls; version mismatch = stale-not-absent; empty refresh never
  clobbers; cold-PLZ on-demand scrape) — proven to fail against the reverted version check.
- Mobile lint: `cd mobile && npm run lint` (ESLint, `eslint-config-expo` flat config)
- Mobile run: `cd mobile && npx expo start` (open on the iOS simulator).
- Web run: `cd mobile && npm run web` (Expo Web / react-native-web; serves the
  **same** app at `http://localhost:8081`). `App.tsx` centers a max-width column on
  web; the backend already sends permissive CORS, so it talks to the local API.

## Where the detail lives

Read the matching file **before** changing code in its area. Each note there records a bug, a
measurement or a rejected idea that the code alone does not show. New detail goes in these
files, not here: this file loads in every session and stays under 40,000 characters (`wc -m`).

| Read | Before you touch |
|---|---|
| [docs/VERTICALS.md](docs/VERTICALS.md) | `app/verticals.py`, the `vertical` param, a new section, Rossmann, dm, drugstore categories, `verify_deals.py` floors |
| [docs/SCRAPING.md](docs/SCRAPING.md) | `app/scrapers/`, `app/http.py`, `dedup.py`, `store_locator.py`, a new chain, offer validity, flyer pages, or a thin or missing chain |
| [docs/CATEGORIES.md](docs/CATEGORIES.md) | `app/categories.py`, `app/vegan.py`, or any "wrong category" report or weekly audit |
| [docs/PRODUCT-GROUPS.md](docs/PRODUCT-GROUPS.md) | `app/product_group.py` or a sub-group label |
| [docs/BACKEND.md](docs/BACKEND.md) | models and migrations, `unit_price.py`, `organic.py`, raw payloads, `/api/reset`, `/api/recategorize`, `/api/scrape`, the Options view |
| [docs/MOBILE.md](docs/MOBILE.md) | anything in `mobile/src/`: modals, gestures, filters, sort, basket, history, header, caches, the OTA prompt |
| [docs/recipes.md](docs/recipes.md) | Recipes, the weekly regeneration, or the Basket's per-item deal picker |
| [docs/DEPLOY.md](docs/DEPLOY.md) | `.github/workflows/`, `infra/`, `render.yaml`, Dependabot, EAS/TestFlight builds, requirements files |
| [docs/learnings.md](docs/learnings.md), [docs/DECISIONS.md](docs/DECISIONS.md) | a design choice: check whether the option was already tried or rejected |

## Production and deploys
- **Deploy status (checked 2026-11-30): the AWS Lambda stack (`infra/`) is NOT deployed.** There
  is no `AWS_DEPLOY_ROLE_ARN` secret, so `ci.yml`'s deploy job skips and every `scrape.yml` run
  fails at "Assume the deploy role". The API the app calls is the **Render** service
  (`render.yaml`, the URL in `mobile/src/api.ts` / `eas.json`). Notes in `docs/` that describe "the
  deployed function" or the snapshot pipeline describe the Lambda design, not production.
- **Merging to `main` does not redeploy Render.** No workflow has called a Render deploy hook
  since #194, and `render.yaml` sets no `autoDeployTrigger` (Render keeps an existing service's
  own setting when the field is omitted), so whether a merge deploys is a dashboard setting this
  repo does not control. Treat a merged backend change as NOT live until `/health`'s `commit`
  (Render's `RENDER_GIT_COMMIT`) shows it; ship it with a manual deploy in the Render dashboard.
  A request wakes a sleeping instance, which then runs its boot scrape.

## Local setup and privacy
- **Local API port is 8001**, not 8000 (8000 is usually already taken on the dev
  machine). `mobile/.env` → `EXPO_PUBLIC_API_URL=http://localhost:8001`. The iOS
  simulator reaches the Mac via `localhost`; a physical phone needs the LAN IP.
  **`api.ts` defaults to the Render URL** (not localhost) when `EXPO_PUBLIC_API_URL` is
  unset, so device/OTA builds reach production out of the box — `.env` overrides it for
  local dev. This default is load-bearing because **`eas update` does NOT read eas.json's
  build-profile `env`** (Expo SDK 55+), so OTA bundles have no injected URL and fall back
  to it; eas.json's `env` only applies to `eas build`. A "Couldn't reach the API at
  localhost:8000" on a device = a build/OTA made before this default (rebuild fixes it).
- **The default PLZ is env-driven — never hardcode a personal postal code.** The committed
  default is a neutral central-Berlin **`10115`** (`backend/app/core/config.py` `default_plz`;
  `DealsScreen.tsx` `DEFAULT_PLZ`). The real local PLZ lives only in **gitignored** `.env`
  files: backend `backend/.env` (`DEFAULT_PLZ=…`, read by pydantic-settings) and mobile
  `mobile/.env` (`EXPO_PUBLIC_DEFAULT_PLZ=…`, inlined by Expo). Prod overrides off-repo too:
  weekly pipeline's **`SCRAPE_PLZ`** GitHub Actions **secret** (`scrape.yml`, else `10115`),
  which since the Lambda move is the ONLY place the real value lives off-repo — the deployed
  function serves a packaged week and never reads `DEFAULT_PLZ` at all. It's a *secret*, not a variable, on purpose: this is a public repo and the scrape
  job's logs are world-readable, so a variable would leak the PLZ — secrets are masked (`***`).
  The repo was history-rewritten on 2026-06-30 to purge a personal PLZ — do NOT reintroduce one
  in any committed file (code, docs, tests, CI, compose, blueprint).

## Rules that must not be missed

Short forms of the notes in `docs/`; the named file has the reason and the edge cases.

**Scraping and data** (`docs/SCRAPING.md`, `docs/VERTICALS.md`)
- `/api/offers` caps at 2000 rows and cuts **after** the discount sort, so going over silently
  drops deals. Measure the served count before adding a chain or widening a query. Omitting
  `vertical` means Grocery, and an unknown value is a 422.
- A new vertical ships **backend first**: deploy, confirm `?vertical=<new>` serves, then the OTA.
- A new chain also needs: a bump of `DEALS_CACHE_VERSION` (`mobile/src/format.ts`), the `chains`
  floor in `.github/scripts/verify_deals.py`, and a stub in `tests/test_aldi.py`.
- Never serve sample data in production: `scrape_sample_fallback` stays default-off.
- Build every outbound client with `tracked_client()`, which counts, paces and backs off. Never
  retry a 403. The aggregators throttle by answering 200 with less content, not with an error.
- If ALDI's division (Nord or SÜD) can't be resolved, skip the chain; never guess it.
- Don't re-probe the publisher IDs already recorded, or meinprospekt for dm.
- dm's `netPrice` excludes VAT: never read it as the price.
- Print and log `chain`, never `store_name`: store names embed the postal code.
- When output depends on the host or its IP, compare local and Render on the same input.

**Classifier** (`docs/CATEGORIES.md`, `docs/PRODUCT-GROUPS.md`)
- Ask `categories.explain()` which layer decided; don't trace the layers by hand.
- Simulate every new token over the full DB, and read the rows that **moved**, not only the
  conflict count. Matching is by substring, so check what else contains the token.
- The tables are first-hit-wins, so order is part of the rule. Layer 1 never falls through: a
  test for a non-food-path product must pass that path.
- Never rewrite `classify` as `explain(...).category`.
- Check the recorded rejections before proposing a token; many obvious ones were tried.

**Backend** (`docs/BACKEND.md`)
- `/api/reset` deletes **all** offers. It and `/api/recategorize` need `ADMIN_TOKEN` and fail
  closed (403) on a deployed instance that has none. Keep it that way.
- Never put a credential in an `EXPO_PUBLIC_*` variable (they are inlined into the published
  bundle), and never reuse a value that was ever in one. The app holds no admin credential.
- Validate every `plz` input with `schemas.PLZ_PATTERN`, and use `berlin_today()`, not
  `date.today()`, for validity.
- Don't delete or recreate `backend/grocery.db` under a running `uvicorn` without forcing a reload.

**Mobile** (`docs/MOBILE.md`)
- Every modal uses `components/AppModal.tsx`, never RN `Modal` directly.
- Never render a modal as a **sibling** of one it can be opened from; nest it inside. iOS refuses
  the second one and it stays dead for the session, and web QA cannot see it. A modal that can
  nest uses `animationType="fade"`, never `"slide"`.
- Gesture callbacks stay pure: close the row first, defer state writes with
  `requestAnimationFrame`, and read state through refs. Breaking this froze the whole app.
- A fresh weekly cache means **zero** backend calls, and an empty result never overwrites good data.
- `normName`/`nameKey` output is a persisted key: don't change how it folds.
- Never key stored data on `offer.id`; ids are reused every week.
- The header is full at 375pt. Measure before adding anything to it.
- A native dependency needs an `expo.version` bump and a new build, not an OTA.
- Don't drive paging from `onMomentumScrollEnd`: it never fires on web.

**Recipes** (`docs/recipes.md`)
- No runtime LLM, API key or endpoint: recipes are authored offline and shipped by OTA.
- Never tie a test to the content of `mobile/src/data/recipes.ts`; it is rewritten every Sunday.

**CI, deploy and builds** (`docs/DEPLOY.md`)
- A green merge that touches `mobile/**` publishes an OTA to users.
- Lint must pass before a push: `ruff check .` and `npm run lint`. `ci.yml` also gates on pytest,
  `alembic check`, `tsc` and jest coverage. Never lower a coverage or data-gate threshold to pass.
- `ci.yml` must never cancel an in-flight run on `main`.
- Actions stay pinned to commit SHAs and `eas-version` stays pinned. Pass workflow inputs through
  `env:`, never into a `run:` block.
- In `dependabot.yml`, keep `open-pull-requests-limit: 0` and never add `target-branch` (it
  silently disables security updates). Don't delete `mobile/.npmrc`.
- **Ask before starting an EAS build**: it spends the user's credits. A TestFlight build expires
  90 days after upload and an OTA does not extend it.
- Read `infra/README.md` before touching `infra/`. Don't add a `Cors` block to the Function URL,
  and keep both `mode=ro` and `uri=true` in the snapshot `DATABASE_URL`.
- Never commit a real home path: the launchd plist is a `/Users/CHANGE_ME` template.
- Python is 3.12 everywhere; dev and CI install `requirements-dev.txt`, not `requirements.txt`.

## Working in this repo
- **`docs/DECISIONS.md` is the design-fork log** (created 2026-08-09): when a decision with real
  alternatives gets made, record the fork, every option's tradeoff, what was chosen, a **status**
  per rejected option (`deferred — worth trying` / `rejected — <reason>`) and a **revisit hook**
  naming the seam where trying it later would plug in. The `deferred` ones are also listed in a
  **"Backlog — alternatives worth trying later"** block at the top of the file. Write the entry as
  the decision is made, not at wrap-up. Skip cosmetic forks. Sibling of `docs/learnings.md`, which
  holds teachable *concepts* rather than roads not taken.
- **Commits**: author as the user only — no `Co-Authored-By: Claude` trailer.
- **Branching — hybrid by blast radius** (solo dev): **branch + PR + squash-merge-on-green** for
  anything that ships or can break CI (backend/mobile code, migrations, **workflow/CI files**,
  Dockerfile); **direct to `main`** for zero-prod-impact docs/dev-tooling (README, `dev.sh`,
  CLAUDE.md). After landing, leave `main` checked out with the change pulled — don't strand on a
  deleted branch. I own the full path to `main` now: commit→push→PR→wait green→`gh pr merge
  --squash` (the user no longer merges manually).
- **`main` is protected by two rulesets** (GitHub, `gh api repos/.../rulesets`): *protect history*
  (`deletion` + `non_fast_forward`, **no bypass** — no force-push/delete) and *require green PR*
  (`required_linear_history` + `pull_request` 0-approvals squash-only + `required_status_checks`:
  Backend / Mobile / Backend image builds), the latter with **admin bypass** so direct docs pushes
  still work. "Deploy to AWS Lambda" is **not** a required check (it only runs post-merge on
  `main`); "Lambda package builds" is a PR-time job and is worth adding to the ruleset.
