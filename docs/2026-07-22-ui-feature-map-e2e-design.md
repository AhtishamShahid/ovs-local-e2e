# OVS UI Feature Map + Pure-UI Playwright Suite — Design Spec

**Date:** 2026-07-22
**Status:** Proposed design (pre-implementation)
**Repo:** `~/Desktop/mit/ovs-local-e2e/` (separate git repo, sibling to `odl-video-service`; the OVS app repo is never modified)
**Builds on:** `2026-07-06-ovs-local-e2e-design.md` (the local harness) and the existing `e2e/flow.spec.mjs` hybrid pipeline test.

---

## 1. Goal

Produce a complete, verifiable map of the OVS user-facing UI, and grow a **pure-UI-click** Playwright suite on top of the existing local harness. The map drives the test backlog: every discrete UI feature is catalogued and tracked to a test status. Tests exercise the app the way a real user does — clicking buttons, filling forms, asserting on rendered DOM — against the local harness stack (Keycloak, mock-Dropbox, fake MediaConvert, MinIO) that already exists in this repo.

Two deliverables:
1. **Feature map** — a narrative catalog *and* a coverage matrix (below).
2. **Pure-UI Playwright suite** — page-object-backed specs, organized by UI area, starting with one proof-of-architecture slice.

## 2. Non-goals

- **No changes to `~/Desktop/mit/odl-video-service/`** — the app repo stays byte-for-byte unchanged (same hard constraint as the harness design).
- No rebuild of harness infrastructure — we reuse the existing Docker harness, Keycloak realm, mock-Dropbox, fake MediaConvert, and MinIO.
- Not removing `flow.spec.mjs` — it is retained and reclassified as the **hybrid pipeline smoke test**.
- No real AWS / Dropbox / YouTube / GA / production Touchstone.

## 3. Where everything lives

All new work is additive inside `ovs-local-e2e`:

| Path | Contents |
|------|----------|
| `docs/feature-map/catalog.md` | Narrative catalog, organized by UI area |
| `docs/feature-map/coverage-matrix.md` | One row per feature; the test backlog + traceability record |
| `e2e/playwright.config.mjs` | Playwright test-runner config (baseURL, retries, trace, HTML report) |
| `e2e/tests/` | New pure-UI `*.spec.mjs` specs, grouped by area |
| `e2e/support/pages/` | Page objects (selectors + actions per page/dialog) |
| `e2e/support/fixtures.mjs` | `loginAs(role)`, Dropbox-shim injection, test-data seed/cleanup |
| `e2e/flow.spec.mjs` | Unchanged; the hybrid pipeline smoke test |

## 4. Deliverable #1 — the feature map

Grounded in the real React component tree (verified in `odl-video-service/static/js`).

Pages/containers: `App`, `CollectionListPage`, `CollectionDetailPage`, `VideoDetailPage`, `VideoEmbedPage`, `ErrorPage`, `HelpPage`, `TermsPage`, `VideoAnalyticsOverlay`, `ToastOverlay`.
Dialogs: `CollectionFormDialog`, `EditVideoFormDialog`, `DeleteVideoDialog`, `ShareVideoDialog`, `DeleteSubtitlesDialog`.
Components: `VideoPlayer` (Video.js 8), `VideoCard`, `VideoList`, `VideoSubtitleCard`, `Paginator`, `FAQ`, `Footer`, `OVSToolbar`, analytics.

### 4a. Narrative catalog (`catalog.md`)

Organized by the four covered areas:

- **Admin / collection management** — collection list; create/edit collection via `CollectionFormDialog` (title, description, view/admin **KeycloakGroup** permissions, settings); `CollectionDetailPage` toolbar (Add Videos from Dropbox, edX "Sync Videos with edX" button); `EditVideoFormDialog` (title/description); `DeleteVideoDialog`; subtitles via `VideoSubtitleCard` + `DeleteSubtitlesDialog`; replace video.
- **Viewer / playback** — `CollectionDetailPage` browse; `VideoDetailPage`; `VideoPlayer` (quality selector, HLS, annotations); `ShareVideoDialog` (share/embed URL); download; `VideoAnalyticsOverlay`.
- **Embed + public pages** — `VideoEmbedPage` (`/embed`); TechTV legacy routes; `HelpPage`/`FAQ`; `TermsPage`; login/logout.
- **Auth & permissions** — Keycloak login/logout; regular vs staff vs superuser; collection/video access gating (who can view/admin which resources).

Building the catalog requires reading each container/dialog to enumerate the *real* actions each surface exposes.

### 4b. Coverage matrix (`coverage-matrix.md`)

One row per discrete feature, columns:

`Area | Route/Component | User action | Expected result | Required role | UI-testable? (yes/hybrid/no) | Priority | Test status`

`Test status` starts empty and is filled as specs land — this makes the matrix both the backlog and the traceability record. The set of specs to actually write is chosen **after** the matrix is reviewed (see §7).

## 5. Deliverable #2 — pure-UI test suite architecture

- **Runner:** `@playwright/test` (already vendored in `e2e/node_modules`). Config sets `baseURL = http://ovs.odl.local:8089`, `retries: 2` locally, `trace: 'on-first-retry'`, HTML reporter, generous per-test timeout.
- **Role fixtures:** `loginAs(role)` performs the real Keycloak browser login for `superuser`, `staff`, and `regular` users seeded in the harness. Uses Playwright **storage-state reuse** so each role logs in once and specs start authenticated.
- **Page objects** (`support/pages/`): one object per page/dialog holding selectors and high-level actions, so specs read as user stories and selectors live in one place. Prefer role/text/test-id selectors over brittle CSS.
- **Dropbox shim fixture:** the `window.Dropbox` shim from `manual-ui.mjs`, injected via `page.addInitScript`, so a real **click** on "Add Videos from Dropbox" drives a local upload to mock-Dropbox and the real ingest pipeline.
- **Test-data isolation:** each spec creates its own uniquely-named collection (timestamped/indexed) and cleans up afterward; no shared mutable state between specs so they can run in parallel and in any order.

## 6. Hard cases — full UI automation attempt

Per decision, we **attempt full UI automation** even for the hard surfaces (Video.js actually playing, seeking, quality switch, transcode completion visible in UI, real file downloads). These are the flakiest, highest-maintenance specs, so they are structured defensively:

- Feature-detect before asserting (e.g. wait for the player to reach a `readyState`/`playing` event before asserting playback, rather than assuming).
- Generous timeouts and retries scoped to these specs only.
- Use Playwright's download API for real download-bytes assertions.
- The existing **hybrid `flow.spec.mjs` is retained as a stable fallback** for pipeline/playback confidence, so a flaky full-UI playback spec never leaves us blind to a real pipeline regression.

The matrix still records a realistic `UI-testable?` verdict per feature (`yes`/`hybrid`/`no`) even where we attempt full automation, so we can down-rank or fall back if a spec proves too unstable to keep green.

## 7. Sequence & scope control (YAGNI)

Map-first, then test:

1. Build the feature map (catalog + matrix).
2. Stand up the suite scaffolding (config, fixtures, page objects) plus **one starter slice**: port the existing happy path to pure-UI clicks — `loginAs(superuser)` → create collection via dialog → click "Add Videos from Dropbox" (shim) → see the new video appear in the list. This proves the page-object/fixture architecture end-to-end before mapping-driven tests roll in.
3. Review the populated matrix, pick the priority set of specs, then implement them (each updates `Test status`).

We deliberately do **not** enumerate the full spec list now — it is derived from the reviewed matrix in step 3.

## 8. Risks

- **Full-UI playback/download specs are inherently flaky.** Mitigated by defensive structure + retained hybrid smoke test.
- **Selector brittleness** against React 15 + `rmwc`/MDC markup. Mitigated by page objects and preferring semantic selectors; may require adding a small number of `data-testid`s — but that would touch the app repo, which is forbidden, so we rely on role/text selectors and DOM structure only.
- **Harness seed users for the three roles** must exist in the Keycloak realm. If staff/regular users aren't seeded, that becomes a prerequisite task in the implementation plan.

## 9. Success criteria

- `docs/feature-map/catalog.md` and `coverage-matrix.md` exist and cover all four UI areas with a UI-testable verdict per feature.
- Suite scaffolding runs; the starter pure-UI slice passes against the local harness.
- The matrix is the single source of truth linking each feature to its test status.
