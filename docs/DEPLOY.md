# Deployment and CI/CD

The Lambda design, TestFlight builds, GitHub Actions, the data gate, Dependabot, Python version.

Moved from `CLAUDE.md` on 2026-12-21, in the original order, so "above" and
"below" refer to this file unless listed here. Add new notes on this area here, not there.

> Notes here that say "the deployed function", "the weekly pipeline" or "the packaged week"
> describe the AWS Lambda design, which is not deployed. Production is Render; the current
> status is the first item under *Production and deploys* in `CLAUDE.md`.

## Lambda design, TestFlight builds, requirements split

- **Deployment: ONE AWS Lambda serving a week that ships INSIDE its own package**
  (2026-09-12, `infra/`; read `infra/README.md` before touching any of it). eu-central-1,
  python3.12, **arm64**, 1024 MB, 30 s timeout, a public Function URL, and the **Lambda Web
  Adapter** as a layer so the same uvicorn app runs there, in Docker and locally with no
  Lambda-specific code. SAM/CloudFormation IaC; GitHub Actions deploys via **OIDC** with a
  role only `main` can assume — no AWS keys exist in this repo.
  - **The old wait was never the host's spin-up, it was the boot scrape.** Render slept after
    15 min AND gave the container an ephemeral disk, so `main.py`'s boot scrape — whose only
    condition is "the offers table is empty" — ran on every cold start: ~15 paced requests,
    30-60 s before `/health` answered. Lambda would not tolerate it at all: **init is capped
    at 10 s**. Measured on a runner, the scrape is 20 calls / 39 s and `week.db` is **7.6 MB**
    vacuumed — 76 MB unzipped, 25 MB zipped, against limits of 250/50 MB.
  - **`SNAPSHOT_MODE=1` is the whole contract** (`app/snapshot.py`): no migrations, no boot
    scrape, database opened read-only, and the three write endpoints (`/api/scrape`,
    `/api/reset`, `/api/recategorize`) answer **405** via `_require_writable`, which runs
    BEFORE `_require_admin` and before any DB read. `is_deployed()` now also recognises
    `AWS_LAMBDA_FUNCTION_NAME`, so the fail-closed admin guard keeps working here.
  - **`DATABASE_URL` needs `mode=ro` AND `uri=true`, and the app refuses to start without
    both.** Drop `uri=true` and SQLAlchemy hands the whole string to sqlite3 as a *filename*:
    sqlite3 creates it and serves an **empty** database — every endpoint 200s with `[]`, the
    app shows "no deals", nothing errors. That fail-open-with-no-signal is why it is asserted
    at startup rather than trusted.
  - **`week.db` must not be in WAL mode** — a WAL database needs to write sidecars, so it
    cannot be opened at all on a read-only filesystem. `app/scripts/package_week.py` refuses
    to package one. Measured 2026-09-12, correcting the folklore: an idle second connection
    does NOT block leaving WAL, and one holding a transaction makes SQLite raise `database is
    locked` — **loudly**. The reachable failure is calling `export()` without `compact()`.
  - **Two deploy paths that cannot do each other's job.** The weekly pipeline is the only
    thing that can change data; a code merge **copies `week.db` out of the currently-live
    function** before building (`aws lambda get-function` → `Code.Location`), because building
    without it would turn a backend merge into a silent data wipe. Both wait for the shared
    stack to leave `*_IN_PROGRESS`.
  - **In-memory state is per execution environment** and that is accepted: `_NEARBY_LIMITER`,
    `app/http.py`'s pacing lock, `store_locator`'s 24 h caches and `app/metrics.py` all reset
    per cold start. Consequences: a burst spawns N environments each with its own 30/min
    bucket (Overpass rate-limits us itself, and a real session makes ~1 call), and **`/stats`
    mostly reads zeros** because nothing scrapes on the function.
  - **Do NOT add a `Cors` block to the Function URL** — the app's `CORSMiddleware` already
    sets the header, and two owners send it twice, which browsers reject outright.
  - **`/health` carries `commit` AND `data_built_at`.** The code question and the data
    question are now separate deploys, so "the deploy succeeded" says nothing about which week
    is live; the weekly pipeline polls `data_built_at` for the week it just packaged.
  - **Only published postal codes work.** The app no longer scrapes on demand — an unpublished
    PLZ honestly reads "no deals published yet". `SCRAPE_PLZ` (a secret) is the one published.
  - **Render is production** (`https://grocery-helper-sw6c.onrender.com`): the cutover to Lambda
    has not happened, and published app builds call Render. Keep `render.yaml` and the `RENDER*`
    markers (`is_deployed()`, `/health`'s `commit`) until the Lambda stack is live, the mobile
    app points at it by OTA and old bundles have stopped calling Render; only then remove them.
  - iOS / TestFlight config: `mobile/eas.json` (production profile; `EXPO_PUBLIC_API_URL` →
    the Render URL until the mobile cutover, then the Function URL) + `mobile/app.json`
    (`ios.bundleIdentifier` `com.groceryhelper.berlin`, EAS project `@mhassan0600/grocery-helper`,
    `extra.eas.projectId`). Builds spend the user's EAS credits, so **ask before starting one**.
  - **A TestFlight build EXPIRES 90 days after upload, and OTAs do not extend it.** They replace
    the JS inside the binary; the binary still stops opening on day 90 ("Grocery Helper Beta has
    expired"). Build 6 (2026-07-01) lapsed that way on 2026-09-29 with nothing newer behind it;
    **build 7 was uploaded 2026-10-02, so it expires around 2026-12-31.** Rebuild at the SAME
    version (1.1.0 keeps the runtime, so every published OTA still applies; `autoIncrement` with
    `appVersionSource: remote` picks the build number):
    `cd mobile && eas build -p ios --profile production --auto-submit --non-interactive`.
    - **Non-interactive submission needs `submit.production.ios.ascAppId`** (the app's numeric
      App Store Connect ID, now in `eas.json`). It was missing because every earlier submission
      was interactive, and the app is TestFlight-only, so Apple's public lookup cannot supply
      it. Without it the build still succeeds and only the submission fails.
    - **A pending Apple agreement makes App Store Connect refuse every API call** (403
      `FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED`), which eas-cli 23.0 reported only as
      "Failed to fetch Apple provisioning profiles … unexpected validation error". Accept
      anything pending under App Store Connect → Business before blaming the config.
    - Build time is mostly free-tier QUEUE and varies wildly: builds 4-6 took 3.5-4 h, build 7
      took 4 minutes, and its submission sat in a queue for ~30 minutes. Start well before day 90.
  - **`requirements.txt` is runtime-only since the split**; dev tooling lives in
    `requirements-dev.txt` (which is what a venv and CI install). `pyyaml` is declared there
    explicitly — it used to arrive only as an extra of `uvicorn[standard]` while
    `test_workflows.py` skipped itself when the import failed, so every guard over the deploy
    pipeline could have gone silently unrun.

## GitHub Actions

- **CI/CD is GitHub Actions** (`.github/workflows/`): `ci.yml` (backend
  `ruff`+`pytest --cov`+`alembic upgrade head`/`alembic check`, mobile
  ESLint+`tsc`+`jest`, backend Docker build, **`lambda-package`** (builds the arm64 package
  around an empty week on every PR — `pip install --platform` fails loudly if a runtime
  dependency has no aarch64 wheel, and the size limits are checked there rather than mid-deploy);
  on green `main` pushes a `deploy` job runs `sam deploy` **only when the merge touched a
  *runtime* `backend/**` file or `infra/**`** — a `git diff HEAD~1 HEAD` gate (fetch-depth 2)
  that **excludes lint/test/example files not in the package** (`ruff.toml`, `pytest.ini`,
  `.env.example`, `requirements-dev.txt`, `tests/`) via a **denylist** — a *new* runtime file
  still deploys (err toward deploying: a missed deploy ships stale code, and an extra one is now
  genuinely side-effect-free because a code deploy carries the live week forward), and a mixed
  `app/`+`tests/` change still deploys; the *same* filter idea as eas-update's `mobile/**` gate,
  inverted. **The deploy job then verifies the OUTCOME, not the trigger** (2026-07-15): `/health`
  exposes the running commit (`GIT_COMMIT` from the template), the job polls it until the merged
  SHA is actually live (a newer deploy superseding mid-poll stands down **only on proven git
  ancestry**), then asserts `/api/offers` serves >0 offers. It also prints the measured
  `Init Duration` from CloudWatch, so the cold start is documented rather than estimated.
  `scrape.yml` additionally runs a **data-quality gate** on the scraped week BEFORE it ships (`.github/scripts/verify_deals.py`, offline-testable via `--file`; **covered by
  `backend/tests/test_verify_deals.py` since 2026-08-08** — it loads the script via
  `importlib.util.spec_from_file_location`, because ruff runs with `working-directory: backend`
  and pytest has `testpaths = tests`, so **nothing under `.github/scripts/` is linted or collected
  by default** and the gate had gone its whole life unproven): **chains ≥6** (was 5 until
  Penny landed 2026-08-11 — bump it with every chain, or a dark new chain reads green)
  (a missing chain pages even when the skip was a designed degradation — fail-closed must
  announce itself; the issue auto-closes on recovery), offers ≥800, €/kg-sortable ≥50%, "other"
  ≤15% (~2× the measured 7.4% norm — calibrating this gate corrected an earlier stale ~1%
  belief), and **self-disagreement ≤20% of comparable products** (the same product NAME served in
  two categories = ≥1 wrong row by construction; free to compute, no ground truth needed). The
  **denominator is load-bearing**: the served set is deduped, so only ~16% of offers share a name
  with any other — expressed against the served total the rate is ~2% and a "2× norm" ceiling
  wouldn't trip until a *quarter* of comparable products disagreed (a gate that reads authoritative
  while evaluating almost nothing). It's measured against **names served ≥2×** (11.9% live), skips
  (doesn't pass) below 20 comparable products, and names the offenders on failure. A gate failure
  flows into the existing alert-issue machinery unchanged. Thresholds live at the top of the script;
  recalibrate against measured norms, don't guess), `eas-update.yml` (OTA via `eas update --branch production`, **gated
  on a green CI run**: triggers via `workflow_run` *after* the `CI` workflow succeeds on `main`,
  not on raw push — so a broken bundle can't ship; `workflow_run` can't path-filter, so the job
  pins checkout to the passing commit's SHA and re-applies the `mobile/**` filter via `git diff
  HEAD~1 HEAD`, skipping backend-only commits), `scrape.yml` (**Sunday 06:00 UTC** cron;
  runs Sunday because flyers are Mon–Sat so they're spent by then and next week's are already
  discoverable, refreshing before the app's weekly cache expires past Sunday).
  **`scrape.yml` is the ONLY thing that changes what the API serves**, and its order is the
  design: scrape into a local `week.db` → `app.scripts.package_week` exports exactly what
  `/api/offers` will return per vertical → the **gate judges those files** → only then
  `sam deploy`. So a bad week cannot reach the app at all; the job fails, nothing deploys, and
  last week's package keeps serving. Before this the scrape wrote straight into the live
  database and the gate could only report damage already done. There is no `/api/reset` and no
  `ADMIN_TOKEN` in the pipeline any more, which also retires the #184 problem (a fail-closed
  admin endpoint the scheduled job could not authenticate against). The `plz` dispatch input
  was **removed**: the scrape's output IS production's data now, so a manual postal code would
  replace the week every user sees rather than probe it. Two gates still guard the blind spots:
  a verify-only dispatch re-checks the deployed function without scraping, and a
  `failure() && steps.scrape.outcome == 'failure'` twin keeps the data verdict in the log when
  the scrape itself dies.
  **`ci.yml` must NEVER cancel an in-flight run on `main`** (2026-08-03, cost a week): the
  deploy job lives in this workflow, and `concurrency.cancel-in-progress: true` applies to
  pushes as well as PRs — so a docs commit pushed a minute after a backend merge **cancelled
  that merge's run and its deploy**. Nothing reported it: the merge commit carries a green tick
  from the SECOND run, a cancelled run renders grey rather than red, and the deploy job never
  existed to fail. It was found only by checking live data against merged code. Now gated:
  `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`, pinned by
  `backend/tests/test_workflows.py` (which also re-asserts the deploy job's `needs`).
  **`ci.yml` now carries a `workflow_dispatch` recovery hatch** (2026-08-04) with a
  `force_deploy` input that bypasses the path filter — needed because the *fix* for a broken
  deploy is normally a workflow or `tests/` change, both of which that filter excludes, so
  recovery otherwise meant inventing a backend commit. Passed via `env:`, never interpolated
  into the `run:` block. **Always check `/health`'s commit against `main`** after a backend
  merge; the check colour is not evidence (see below).
  **The deploy gate's "superseded by a newer deploy" branch must PROVE ancestry** (2026-08-04,
  cost a second lost deploy): it used to infer it from `live != want`, guarded only by a
  comparison against the pre-deploy commit. That probe is a 30s curl against a free tier that is
  usually **asleep** — it timed out, `before` was empty, the guard could not fire, and a Render
  build that never landed reported **green**, after which "verify the served deals" happily
  counted 1445 offers served by the *old* code. Now: `git merge-base --is-ancestor "$want"
  "$live"` — a genuinely newer deploy makes our commit an ancestor, a failed build does not.
  Needs no pre-deploy reading, and fails closed. Pinned by `test_workflows.py`.
  **All workflow actions are pinned to
  commit SHAs** (tag as trailing comment; Dependabot updates SHA pins) and `eas-version` is pinned
  (no `latest`) — bump deliberately, don't revert to floating tags. The committed launchd plist
  (`scripts/com.groceryhelper.recipes.plist`) is a **`/Users/CHANGE_ME` template** (install via the
  sed line in `docs/recipes.md`) — never commit a real home path.
  **Dependabot raises PRs for SECURITY updates ONLY** (2026-08-04, user's call): every entry in
  `dependabot.yml` carries `open-pull-requests-limit: 0`, which is GitHub's documented way to
  switch off version updates while leaving security updates untouched (they come from the repo's
  alerts + dependency graph, not from that file — proven by the npm CVE PRs that arrive with no
  npm entry present at all). **So a Dependabot PR now means "there is a CVE", nothing else.**
  Two traps, both pinned by `test_workflows.py`: re-raising the limit turns routine bumps back on,
  and adding **`target-branch`** to an entry *silently disables security updates* for that
  ecosystem. Actions stay listed because the `actions` ecosystem does carry advisories, so a
  vulnerable action still gets its SHA pin bumped. Mobile deps move via `npx expo install` during
  an SDK upgrade — the app is Expo SDK-pinned (react/react-native/expo-*/jest-expo lockstep) and
  per-package bumps break `npm ci` (react-native 0.86 vs jest-expo@56's RN 0.85 peer). And
  **`mobile/.npmrc` pins the public registry** so that security fetch doesn't abort on an
  auto-injected `npm.pkg.github.com` (don't delete it). Deploy + OTA + **Codecov upload**
  **skip gracefully** until their secrets exist (`EXPO_TOKEN`, `CODECOV_TOKEN`), so CI stays
  green — the AWS ones are `AWS_DEPLOY_ROLE_ARN` and
  `AWS_ARTIFACT_BUCKET`, and without them the deploy job skips with a warning rather than
  failing (apply `infra/bootstrap.yaml` once to create them). Python is
  **3.12 everywhere** now — Dockerfile, the Lambda runtime, CI, AND the local dev venv (recreate with
  `/opt/homebrew/bin/python3.12 -m venv backend/.venv` then
  `pip install -r requirements-dev.txt` — **not** `requirements.txt`, which is runtime-only
  since the Lambda move and carries no pytest/ruff); `backend/ruff.toml` targets **`py312`** to
  match (no `UP`/pyupgrade rule, so the target bump adds no churn). The `requirements*.txt` floors
  (`fastapi>=0.138.1`, `uvicorn>=0.49.0`, `pytest>=9.1.1`) need **≥3.10**, so a **fresh** venv must
  be built on 3.12 — a 3.9 venv can't install them (only the old pre-bump 3.9 venv still ran).
  **Lint must pass** before a
  push: `ruff check .` + `npm run lint`; `react-hooks/set-state-in-effect` is intentionally
  a **warning** (legit modal fetch/reset effects), keep real errors at zero. OTA only
  reaches a build embedding `expo-updates` at the matching `runtimeVersion` (app.json
  `appVersion` policy) → bump `expo.version` when native deps change.
