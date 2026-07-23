# Pure-UI Playwright suite

Prereqs: `make hosts && make up && make keycloak-passwords` (from repo root), then
`cd e2e && npm install`.

Run:
```bash
cd e2e
npx playwright test              # all pure-UI specs (auto-runs the login setup)
npx playwright test --headed     # watch it in a browser
npx playwright show-report       # last HTML report
```

The hybrid pipeline smoke test is separate: `make test` (runs `e2e/flow.spec.mjs`).

## Adding specs
Specs are driven by `docs/feature-map/coverage-matrix.md`. Pick a row, write a
spec under `tests/`, reuse `support/pages/*` and `support/roles.mjs`, then fill
the row's `Test status`.
