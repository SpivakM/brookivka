# Running the tests

Every part of the app has its own suite. CI (`.github/workflows/tests.yml`) runs all three on
every push and pull request to `dev` and `main`.

| Part | Command | Where |
|---|---|---|
| Backend unit + web layer | `mvn test` | `backend/` |
| Backend PostGIS integration | `mvn verify` (needs Docker, skipped without it) | `backend/` |
| AI service | `pip install -r requirements-test.txt && pytest` | `ai-service/` |
| Mobile app | `npm test` (or `npx jest --coverage`) | `frontend/` |

## Backend (`backend/src/test`)

- `controller/*Test` – `@WebMvcTest` slices for auth, saved routes, landmarks, recognition and
  AI guide endpoints: validation messages, status codes, token handling, response shape.
- `service/GroqGuideServiceTest` – prompt contents, saved-route context, Groq failures
  (`MockRestServiceServer`).
- `service/RecognitionServiceTest` – GPS validation, search radius, multipart call to the AI
  service (in-process HTTP server), result enrichment, 502 mapping.
- `service/LandmarkMediaServiceTest` – S3 upload keys, MIME checks, delete/sync logic (mocked S3).
- `repository/RepositoryIT` – the native PostGIS `findNearbyLandmarks` query, footprints,
  bearings, photo ordering, user/route repositories (Testcontainers `postgis/postgis`).

## AI service (`ai-service/tests`)

The tests never load YOLO or DINOv2. `conftest.py` stubs `torch`, `transformers` and
`ultralytics` when they are not installed and swaps in fake detector/embedder objects, so the
suite needs only `requirements-test.txt` and runs in about a second.

- `test_reranker.py` – heading score, geo score, weights, MATCHED / UNCERTAIN / NOT_FOUND rules.
- `test_api.py` – `/health`, `/ready`, index endpoints and `/recognition/match` with a real
  in-memory FAISS index.
- `test_detector.py`, `test_embedder.py`, `test_s3_indexer.py` – ROI selection, embedding
  normalisation, index building from backend photo URLs.

## Mobile app (`frontend/__tests__`)

Native modules (AsyncStorage, Google Sign-In, Vision Camera, maps, SVG, config) are mocked once
in `jest/setup.js`. Tests use `@testing-library/react-native`.

- API layer: `apiClient`, routes, AI guide and recognition requests.
- Pure logic: auth validation, landmark filters/sorting, route presets and walk estimates.
- State: `AuthContext`, `ThemeContext`, `RoutesContext`, `AlertContext`.
- Hooks: `useSavedRoutes`, `useWalkingRoute`, `useArScanner` (timers, misses, focus/background).
- Screens: Login, Register + profile (edit, logout, delete), Landmarks, Map (markers, routes,
  search, filters, saved routes), AI guide chat and Settings, plus an `App` smoke render.
  `__tests__/helpers/renderScreen.tsx` renders a screen inside all app providers, optionally
  logged in or in English.

## Test report on pull requests

Every pull request gets a **Tests and coverage** comment from CI, updated on each push. It shows:

- for each part (backend, mobile app, AI service): how many tests passed, failed or were skipped;
- **Failed tests**: each failing test with its error message and the relevant stack lines,
  folded so the comment stays short (up to 15 per part; the rest are in the run log);
- lines and branches covered, the change against the base branch (`dev` or `main`), and a
  breakdown by package, module or file, lowest first.

The same report appears in the run's job summary on the Actions tab.

How it works (`.github/workflows/tests.yml`, job `report`, shown as **Test report**):

- Each test job uploads its test results and coverage, even when tests fail:
  Surefire/Failsafe XML and JaCoCo (backend), Jest `--json` results and `coverage-summary.json`
  (frontend), pytest `--junitxml` and coverage.py JSON (AI service).
- `.github/scripts/test_report.py` turns them into one Markdown report. A job that failed before
  its tests ran (install, compile or type-check error) is shown as failed with a link to the log.
- The frontend type check and the Jest run are separate steps; Jest still runs when the type
  check fails, so one push shows both problems.
- Pushes to `main` and `dev` with green tests save the coverage totals as the `coverage-summary`
  artifact; PRs compare against the latest one from their base branch.
- The report job only has read access. A separate **PR comment** job, the only one allowed to
  write, posts the finished Markdown; it checks out no code, so nothing from a PR runs with write
  access.
- **Test report fails when any test job failed or was cancelled.** It is the single required
  check in the branch rules for `dev` and `main`, so a PR with failing tests can't be merged.

Locally: `mvn verify` writes `backend/target/site/jacoco/index.html`; `npx jest --coverage` writes
`frontend/coverage/`; `pytest --cov=app --cov-branch` prints the AI service table.
`backend/lombok.config` marks Lombok-generated code as generated, so JaCoCo counts only code
people wrote.
