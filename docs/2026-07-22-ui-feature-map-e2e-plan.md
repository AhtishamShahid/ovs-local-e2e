# OVS UI Feature Map + Pure-UI Playwright Suite — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce a complete map of the OVS user-facing UI (narrative catalog + coverage matrix) and a pure-UI-click Playwright suite scaffold with one working starter slice, all inside the `ovs-local-e2e` repo.

**Architecture:** Documentation deliverables under `docs/feature-map/`; test suite under `e2e/` reusing the existing local harness (Keycloak, mock-Dropbox, fake MediaConvert, MinIO). Tests drive the app through real browser clicks; the Dropbox upload button is powered by the `window.Dropbox` shim already proven in `manual-ui.mjs`. Selectors are semantic/class-based only — the OVS app repo is never modified.

**Tech Stack:** `@playwright/test` ^1.47 (ESM, `.mjs`), Node, the harness Docker stack, Keycloak seed users.

## Global Constraints

- **Zero changes to `~/Desktop/mit/odl-video-service/`** — never edit, never add `data-testid`. Read-only for source inspection.
- All test files are ESM `.mjs` (the `e2e/package.json` sets `"type": "module"`).
- Base URL is `http://ovs.odl.local:8089`; mock-Dropbox is `http://mock-dropbox.odl.local:8090`; MinIO is `http://ovs-minio.odl.local:9000`. These require the `/etc/hosts` aliases (`make hosts`) and the stack up (`make up`).
- Seed Keycloak users (from `make keycloak-passwords`): `admin@ovs.local` / `Admin@12345` (Admin group → Django superuser) and `user@ovs.local` / `Test@12345` (regular user). No staff user is seeded.
- Do not modify or delete `e2e/flow.spec.mjs` — it is the retained hybrid pipeline smoke test.
- The full matrix-driven spec set is **out of scope for this plan** — it is chosen after the matrix is reviewed. This plan delivers the map, the scaffold, and the starter slice only.

---

### Task 1: Feature-map skeleton (catalog + matrix structure)

**Files:**
- Create: `docs/feature-map/catalog.md`
- Create: `docs/feature-map/coverage-matrix.md`

**Interfaces:**
- Produces: the two doc files and their agreed structure, consumed by Tasks 2–5 which fill them in.

- [ ] **Step 1: Create `catalog.md` with the four area headings**

```markdown
# OVS UI Feature Catalog

Narrative description of every user-facing feature, grounded in the React
component tree in `odl-video-service/static/js`. One subsection per feature.

## 1. Admin / collection management

## 2. Viewer / playback

## 3. Embed + public pages

## 4. Auth & permissions
```

- [ ] **Step 2: Create `coverage-matrix.md` with the column header and legend**

```markdown
# OVS UI Coverage Matrix

Backlog + traceability record. One row per discrete UI feature.

**UI-testable?** — `yes` (pure UI clicks), `hybrid` (UI + direct API), `no` (not practical via browser).
**Test status** — empty until a spec covers it; then `<spec-file>::<test name>`.

| Area | Route / Component | User action | Expected result | Required role | UI-testable? | Priority | Test status |
|------|-------------------|-------------|-----------------|---------------|--------------|----------|-------------|
```

- [ ] **Step 3: Verify structure**

Run: `ls docs/feature-map/ && grep -c '^##' docs/feature-map/catalog.md`
Expected: both files listed; `4` area headings.

- [ ] **Step 4: Commit**

```bash
git add docs/feature-map/catalog.md docs/feature-map/coverage-matrix.md
git commit -m "docs: feature-map skeleton (catalog + coverage matrix)"
```

---

### Task 2: Map the Admin / collection-management area

**Files:**
- Modify: `docs/feature-map/catalog.md` (section 1)
- Modify: `docs/feature-map/coverage-matrix.md` (append rows)
- Read (OVS, read-only): `static/js/containers/CollectionListPage.js`, `static/js/containers/CollectionDetailPage.js`, `static/js/components/dialogs/CollectionFormDialog.js`, `EditVideoFormDialog.js`, `DeleteVideoDialog.js`, `DeleteSubtitlesDialog.js`, `static/js/components/VideoSubtitleCard.js`

**Interfaces:**
- Consumes: catalog/matrix structure from Task 1.
- Produces: filled section 1 + matrix rows for admin features.

- [ ] **Step 1: Enumerate the real actions by reading the components**

Read each file above and list every user action. Known anchors already verified:
- Create collection: `.create-collection-button` → opens `CollectionFormDialog`
- Collection form: title `#collection-title`, description field, view/admin permission radios ("Only owner" / "Moira Lists"), submit button text `Create Collection` / `Save`, success toast `Collection created` / `Changes saved`
- Collection detail toolbar: `#edit-collection-button`, `.sync-edx-btn` (only when the collection has an edX course id), `.dropbox-btn` ("Add Videos from Dropbox")
- Edit video: `EditVideoFormDialog`; delete video: `DeleteVideoDialog`; subtitles: `VideoSubtitleCard` + `DeleteSubtitlesDialog`

- [ ] **Step 2: Write catalog section 1 prose**

For each feature write 2–4 sentences: what it does, which component renders it, what the user sees on success/failure.

- [ ] **Step 3: Append matrix rows (one per action)**

Example rows (fill role/priority per feature; set `UI-testable?` honestly):

```markdown
| Admin | CollectionListPage `.create-collection-button` | Click "Create New Collection", fill title, submit | New collection appears in list; toast "Collection created" | any logged-in | yes | P1 | |
| Admin | CollectionFormDialog `#collection-title` | Edit collection permissions (Only owner ↔ Moira Lists) | Permission saved; toast "Changes saved" | admin of collection | yes | P2 | |
| Admin | CollectionDetailPage `.dropbox-btn` | Click "Add Videos from Dropbox" (shim), pick file | Video appears in collection with processing status | admin of collection | yes | P1 | |
| Admin | CollectionDetailPage `.sync-edx-btn` | Click "Sync Videos with edX" | Sync task triggered; confirmation shown | admin + edX course id set | hybrid | P3 | |
```

- [ ] **Step 4: Verify every catalog feature has a matrix row**

Run: `grep -c '^| Admin' docs/feature-map/coverage-matrix.md`
Expected: count ≥ number of features described in catalog section 1.

- [ ] **Step 5: Commit**

```bash
git add docs/feature-map/catalog.md docs/feature-map/coverage-matrix.md
git commit -m "docs: map admin/collection-management UI features"
```

---

### Task 3: Map the Viewer / playback area

**Files:**
- Modify: `docs/feature-map/catalog.md` (section 2), `docs/feature-map/coverage-matrix.md`
- Read (OVS, read-only): `static/js/containers/CollectionDetailPage.js`, `VideoDetailPage.js`, `static/js/components/VideoPlayer.js`, `VideoCard.js`, `VideoList.js`, `static/js/components/dialogs/ShareVideoDialog.js`, `static/js/containers/VideoAnalyticsOverlay.js`

**Interfaces:**
- Consumes: Task 1 structure. Produces: filled section 2 + matrix rows.

- [ ] **Step 1: Enumerate viewer actions.** Known anchors: video cards `.video-card` with `<h2><a title=...>` linking to the video URL; `VideoPlayer` (Video.js 8 — quality selector, HLS, annotations); `ShareVideoDialog` (share/embed URL + copy); download link; `VideoAnalyticsOverlay`.

- [ ] **Step 2: Write catalog section 2 prose** (per Task 2, Step 2 pattern).

- [ ] **Step 3: Append matrix rows.** For playback/seek/quality/download, set `UI-testable?` = `yes` but add priority reflecting flakiness (recommend P2/P3). Example:

```markdown
| Viewer | VideoDetailPage `.video-card` link | Open a video's watch page | Watch page renders with VideoPlayer mounted | viewer of collection | yes | P1 | |
| Viewer | VideoPlayer (Video.js) | Click play; wait for playing state | Player reports playing (readyState/timeupdate) | viewer | yes | P2 | |
| Viewer | VideoPlayer quality selector | Switch rendition | Source changes; playback continues | viewer | yes | P3 | |
| Viewer | ShareVideoDialog | Open share dialog, copy URL | Share/embed URL shown and correct | viewer | yes | P2 | |
| Viewer | Video download link | Click download | File downloads (bytes > 0) | viewer with download perm | yes | P2 | |
```

- [ ] **Step 4: Verify** — `grep -c '^| Viewer' docs/feature-map/coverage-matrix.md` ≥ features in section 2.

- [ ] **Step 5: Commit** — `git commit -m "docs: map viewer/playback UI features"`

---

### Task 4: Map the Embed + public-pages area

**Files:**
- Modify: `docs/feature-map/catalog.md` (section 3), `docs/feature-map/coverage-matrix.md`
- Read (OVS, read-only): `static/js/containers/VideoEmbedPage.js`, `HelpPage.js`, `TermsPage.js`, `static/js/components/FAQ.js`, `Footer.js`; `ui/urls.py` (TechTV legacy routes, `/embed`, `/help`, `/terms`)

**Interfaces:** Consumes Task 1 structure. Produces filled section 3 + rows.

- [ ] **Step 1: Enumerate.** Routes verified in `ui/urls.py`: `/videos/<key>/embed/`, TechTV `techtv-embed`/`techtv-detail`, `/help`, `/terms`, `login`/`logout`. `VideoEmbedPage` renders a standalone player; `HelpPage` renders `FAQ`; `TermsPage` renders terms text.
- [ ] **Step 2: Write catalog section 3 prose.**
- [ ] **Step 3: Append matrix rows.** Example:

```markdown
| Embed | VideoEmbedPage `/videos/<key>/embed/` | Load embed URL | Standalone player renders, no site chrome | public/permitted | yes | P2 | |
| Public | HelpPage `/help` | Open help page | FAQ content renders | any | yes | P3 | |
| Public | TermsPage `/terms` | Open terms page | Terms text renders | any | yes | P3 | |
```

- [ ] **Step 4: Verify** — `grep -cE '^\| (Embed|Public)' docs/feature-map/coverage-matrix.md` ≥ features in section 3.
- [ ] **Step 5: Commit** — `git commit -m "docs: map embed + public-page UI features"`

---

### Task 5: Map the Auth & permissions area

**Files:**
- Modify: `docs/feature-map/catalog.md` (section 4), `docs/feature-map/coverage-matrix.md`
- Read (OVS, read-only): `ui/views.py` (`LoginView`, `LogoutView`, access checks), `ui/permissions.py` if present; the KeycloakGroup access fields noted in AGENTS.md (`view_lists`, `admin_lists`, `video_view_lists`)

**Interfaces:** Consumes Task 1 structure. Produces filled section 4 + rows.

- [ ] **Step 1: Enumerate.** Keycloak login (`/auth/login/keycloak/` → `#username`, `#password`, `#kc-login`), logout, and gating: superuser sees all; regular user sees only collections/videos permitted via KeycloakGroups. Note the two seed roles and that staff is unseeded.
- [ ] **Step 2: Write catalog section 4 prose**, including a note that permission tests need a regular user (`user@ovs.local`) with/without group membership.
- [ ] **Step 3: Append matrix rows.** Example:

```markdown
| Auth | Keycloak login `#kc-login` | Log in as admin@ovs.local | Redirected to OVS, collection list shown | seed superuser | yes | P1 | |
| Auth | Logout | Click logout | Session ended; login required again | any | yes | P2 | |
| Perms | CollectionListPage | Regular user views list | Only permitted collections visible | regular user | yes | P1 | |
| Perms | CollectionDetail admin frobs | Regular (non-admin) user opens a collection | Edit/upload controls hidden | regular user | yes | P2 | |
```

- [ ] **Step 4: Verify** — `grep -cE '^\| (Auth|Perms)' docs/feature-map/coverage-matrix.md` ≥ features in section 4.
- [ ] **Step 5: Commit** — `git commit -m "docs: map auth & permissions UI features"`

---

### Task 6: Playwright config + npm scripts

**Files:**
- Create: `e2e/playwright.config.mjs`
- Modify: `e2e/package.json` (add `scripts`)

**Interfaces:**
- Produces: `baseURL` and a `projects`/`use` config consumed by all specs; npm scripts `test:ui`, `test:ui:headed`.

- [ ] **Step 1: Write `e2e/playwright.config.mjs`**

```js
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.spec\.mjs$/,
  fullyParallel: true,
  retries: 2,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://ovs.odl.local:8089",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
```

Note: `flow.spec.mjs` lives in `e2e/` (not `e2e/tests/`), so this `testDir` leaves the hybrid smoke test to be run separately via `make test`.

- [ ] **Step 2: Add scripts to `e2e/package.json`**

```json
{
  "name": "ovs-e2e",
  "type": "module",
  "scripts": {
    "test:ui": "playwright test",
    "test:ui:headed": "playwright test --headed"
  },
  "devDependencies": {
    "@playwright/test": "^1.47.0"
  }
}
```

- [ ] **Step 3: Verify config loads**

Run: `cd e2e && npx playwright test --list`
Expected: exits without config error (0 tests found is fine — `tests/` is empty).

- [ ] **Step 4: Commit**

```bash
git add e2e/playwright.config.mjs e2e/package.json
git commit -m "test: add Playwright config for pure-UI suite"
```

---

### Task 7: Role login fixture with storage-state reuse

**Files:**
- Create: `e2e/support/roles.mjs`
- Create: `e2e/support/auth.setup.mjs`
- Modify: `e2e/playwright.config.mjs` (add a `setup` project + storage-state wiring)

**Interfaces:**
- Consumes: config from Task 6.
- Produces: `ROLES` map (`{ superuser: {user,pass,file}, regular: {...} }`) and per-role storage-state files consumed by Tasks 9–10 and future specs.

- [ ] **Step 1: Write `e2e/support/roles.mjs`**

```js
export const ROLES = {
  superuser: {
    username: "admin@ovs.local",
    password: "Admin@12345",
    storageState: "support/.auth/superuser.json",
  },
  regular: {
    username: "user@ovs.local",
    password: "Test@12345",
    storageState: "support/.auth/regular.json",
  },
};

// Perform the real Keycloak browser login and land back on OVS.
export async function keycloakLogin(page, { username, password }) {
  await page.goto("/auth/login/keycloak/");
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click("#kc-login");
  await page.waitForURL(/ovs\.odl\.local/);
}
```

- [ ] **Step 2: Write `e2e/support/auth.setup.mjs`** (a Playwright setup project that logs each role in once and saves storage state)

```js
import { test as setup } from "@playwright/test";
import { ROLES, keycloakLogin } from "./roles.mjs";

for (const [role, cfg] of Object.entries(ROLES)) {
  setup(`authenticate ${role}`, async ({ page }) => {
    await keycloakLogin(page, cfg);
    await page.context().storageState({ path: cfg.storageState });
  });
}
```

- [ ] **Step 3: Wire setup + auth dir into config.** Add to `playwright.config.mjs`:

```js
  projects: [
    { name: "setup", testMatch: /support\/auth\.setup\.mjs/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
```

And create `e2e/support/.auth/.gitignore` containing `*` so auth blobs are not committed:

```
*
!.gitignore
```

- [ ] **Step 4: Run the setup to verify both logins succeed**

Run: `cd e2e && npx playwright test --project=setup`
Expected: 2 passed (`authenticate superuser`, `authenticate regular`); files appear under `e2e/support/.auth/`.

- [ ] **Step 5: Commit**

```bash
git add e2e/support/roles.mjs e2e/support/auth.setup.mjs e2e/support/.auth/.gitignore e2e/playwright.config.mjs
git commit -m "test: role login fixtures with storage-state reuse"
```

---

### Task 8: Dropbox-shim fixture

**Files:**
- Create: `e2e/support/dropbox-shim.mjs`
- Read (this repo): `e2e/manual-ui.mjs` (source of the shim)

**Interfaces:**
- Produces: `installDropboxShim(page)` — injects `window.Dropbox` so a real click on `.dropbox-btn` uploads a file to mock-Dropbox and calls the chooser `success` callback. Consumed by Task 10 and future upload specs.

- [ ] **Step 1: Write `e2e/support/dropbox-shim.mjs`** (adapting the shim from `manual-ui.mjs`, adding a synthetic file so no OS file chooser is needed)

```js
const MOCK = "http://mock-dropbox.odl.local:8090";

// Injects window.Dropbox BEFORE app JS runs. choose() uploads a generated
// file to mock-dropbox and invokes success() with the chooser payload shape
// the OVS upload handler expects.
export async function installDropboxShim(page, { fileName = "e2e-clip.mp4" } = {}) {
  await page.addInitScript(
    ({ mock, fileName }) => {
      window.Dropbox = {
        isBrowserSupported: () => true,
        choose: async (opts) => {
          const bytes = new Uint8Array([1, 2, 3, 4, 5]);
          const file = new File([bytes], fileName, { type: "video/mp4" });
          const fd = new FormData();
          fd.append("file", file);
          const res = await (await fetch(`${mock}/upload`, { method: "POST", body: fd })).json();
          opts.success([
            {
              link: res.link,
              name: res.name,
              bytes: bytes.length,
              icon: "https://www.dropbox.com/static/images/icon.png",
              thumbnailLink: "https://www.dropbox.com/static/images/thumb.png",
              isDir: false,
            },
          ]);
        },
      };
    },
    { mock: MOCK, fileName }
  );
}
```

- [ ] **Step 2: Sanity-check the mock endpoint contract** against `manual-ui.mjs` (it posts `file` and reads `{ link, name }`).

Run: `grep -n "mock-dropbox\|/upload\|success(" e2e/manual-ui.mjs`
Expected: confirms the shim shape matches (same `/upload` POST, same `success([...])` payload).

- [ ] **Step 3: Commit**

```bash
git add e2e/support/dropbox-shim.mjs
git commit -m "test: Dropbox chooser shim fixture for pure-UI uploads"
```

---

### Task 9: Page objects for the starter flow

**Files:**
- Create: `e2e/support/pages/CollectionListPage.mjs`
- Create: `e2e/support/pages/CollectionFormDialog.mjs`
- Create: `e2e/support/pages/CollectionDetailPage.mjs`

**Interfaces:**
- Consumes: `installDropboxShim` (Task 8).
- Produces:
  - `CollectionListPage(page)` → `.goto()`, `.openCreateDialog()`, `.hasCollection(title): Promise<boolean>`, `.openCollection(title)`
  - `CollectionFormDialog(page)` → `.fillTitle(title)`, `.submitCreate()`
  - `CollectionDetailPage(page)` → `.addVideosViaDropbox()`, `.hasVideo(title): Promise<boolean>`

- [ ] **Step 1: Write `CollectionListPage.mjs`**

```js
export class CollectionListPage {
  constructor(page) {
    this.page = page;
    this.createButton = page.locator(".create-collection-button");
  }
  async goto() {
    await this.page.goto("/collections/");
  }
  async openCreateDialog() {
    await this.createButton.click();
  }
  collectionLink(title) {
    return this.page.getByRole("link", { name: title, exact: false });
  }
  async openCollection(title) {
    await this.collectionLink(title).first().click();
  }
}
```

- [ ] **Step 2: Write `CollectionFormDialog.mjs`**

```js
export class CollectionFormDialog {
  constructor(page) {
    this.page = page;
    this.titleInput = page.locator("#collection-title");
    this.submitButton = page.getByRole("button", { name: "Create Collection" });
  }
  async fillTitle(title) {
    await this.titleInput.fill(title);
  }
  async submitCreate() {
    await this.submitButton.click();
  }
}
```

- [ ] **Step 3: Write `CollectionDetailPage.mjs`**

```js
import { installDropboxShim } from "../dropbox-shim.mjs";

export class CollectionDetailPage {
  constructor(page) {
    this.page = page;
    this.dropboxButton = page.locator(".dropbox-btn");
  }
  async addVideosViaDropbox() {
    await installDropboxShim(this.page);
    await this.dropboxButton.click(); // shim uploads + fires success()
  }
  videoCard(title) {
    return this.page.locator(".video-card").filter({ hasText: title });
  }
}
```

- [ ] **Step 4: Verify the objects import cleanly**

Run: `cd e2e && node -e "import('./support/pages/CollectionDetailPage.mjs').then(()=>console.log('ok'))"`
Expected: prints `ok` (no import/syntax error).

- [ ] **Step 5: Commit**

```bash
git add e2e/support/pages/
git commit -m "test: page objects for collection list/form/detail"
```

---

### Task 10: Starter slice — pure-UI happy path spec

**Files:**
- Create: `e2e/tests/collection-upload.spec.mjs`

**Interfaces:**
- Consumes: `ROLES` (Task 7), page objects (Task 9), Dropbox shim (Task 8, via the detail page object).
- Produces: the first green pure-UI spec, proving the fixture/page-object architecture.

**Prerequisite:** stack up and healthy — `cd .. && make up && make health`; setup project has produced storage state (Task 7, Step 4).

- [ ] **Step 1: Write the failing spec**

```js
import { test, expect } from "@playwright/test";
import { ROLES } from "../support/roles.mjs";
import { CollectionListPage } from "../support/pages/CollectionListPage.mjs";
import { CollectionFormDialog } from "../support/pages/CollectionFormDialog.mjs";
import { CollectionDetailPage } from "../support/pages/CollectionDetailPage.mjs";

// Run this spec authenticated as the seed superuser.
test.use({ storageState: ROLES.superuser.storageState });

test("superuser creates a collection and uploads a video via the UI", async ({ page }, testInfo) => {
  const title = `e2e-ui-${testInfo.workerIndex}-${testInfo.retry}-${testInfo.title.length}`;

  // Create a collection through the dialog.
  const list = new CollectionListPage(page);
  await list.goto();
  await list.openCreateDialog();

  const form = new CollectionFormDialog(page);
  await form.fillTitle(title);
  await form.submitCreate();

  // Success toast confirms creation, then the new collection is reachable.
  await expect(page.getByText("Collection created")).toBeVisible();
  await list.goto();
  await list.openCollection(title);

  // Upload a video by clicking the real "Add Videos from Dropbox" button (shim).
  const detail = new CollectionDetailPage(page);
  await detail.addVideosViaDropbox();

  // The uploaded video card appears in the collection.
  await expect(detail.videoCard("e2e-clip").first()).toBeVisible({ timeout: 60_000 });
});
```

- [ ] **Step 2: Run it and confirm it drives the real flow**

Run: `cd e2e && npx playwright test tests/collection-upload.spec.mjs --project=chromium`
Expected on first authoring: it may FAIL at the video-card assertion if the display name differs — read the trace, adjust `videoCard(...)`/timeout to the real rendered title (the app may show the file name `e2e-clip.mp4` or a processing placeholder). Fix the selector/expectation to match what the DOM actually renders. Do NOT change app code.

- [ ] **Step 3: Make it pass**

Iterate on the page-object selector and the assertion text until the spec is green against the live harness. If the card shows a processing state before a title, assert on the card's presence (`.video-card`) plus the status text the DOM shows.

- [ ] **Step 4: Verify green**

Run: `cd e2e && npx playwright test tests/collection-upload.spec.mjs`
Expected: `1 passed`.

- [ ] **Step 5: Record it in the matrix**

Set the `Test status` cell for the "Add Videos from Dropbox" row to `collection-upload.spec.mjs::superuser creates a collection and uploads a video via the UI`.

- [ ] **Step 6: Commit**

```bash
git add e2e/tests/collection-upload.spec.mjs docs/feature-map/coverage-matrix.md
git commit -m "test: starter pure-UI slice (create collection + upload) + matrix link"
```

---

### Task 11: README + matrix-review handoff

**Files:**
- Create: `e2e/tests/README.md`
- Modify: `README.md` (add a short "Pure-UI suite" pointer near the existing e2e docs)

**Interfaces:**
- Produces: run instructions and the explicit handoff that the next batch of specs comes from the reviewed matrix.

- [ ] **Step 1: Write `e2e/tests/README.md`**

````markdown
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
````

- [ ] **Step 2: Add a pointer in the repo `README.md`** near the existing e2e section (one paragraph linking to `docs/feature-map/` and `e2e/tests/README.md`).

- [ ] **Step 3: Verify** — `grep -q "Pure-UI" README.md && echo ok`

- [ ] **Step 4: Commit**

```bash
git add e2e/tests/README.md README.md
git commit -m "docs: pure-UI suite README + matrix-review handoff"
```

---

## Self-Review

**Spec coverage:**
- Feature map (catalog + matrix, all 4 areas) → Tasks 1–5. ✓
- Pure-UI suite scaffold (config, role fixtures, Dropbox shim, page objects) → Tasks 6–9. ✓
- Starter slice → Task 10. ✓
- Full UI automation of hard cases → recorded in matrix (Tasks 3–4) with honest `UI-testable?` verdicts + priority reflecting flakiness; actual specs deferred to post-review per spec §7. ✓
- Retain `flow.spec.mjs` as hybrid smoke → Global Constraints + Task 6 note. ✓
- No OVS app-repo changes → Global Constraints; all selectors are class/role/text only. ✓
- Staff-user risk → Global Constraints note (only two roles seeded); `ROLES` ships `superuser` + `regular` only. ✓

**Placeholder scan:** No TBD/TODO. Map tasks legitimately require reading source and writing prose; they include concrete anchors and verification greps rather than "fill in details". Task 10 explicitly anticipates the one unknown (rendered video-card title) and instructs how to resolve it from the trace.

**Type/name consistency:** `ROLES.superuser.storageState` / `ROLES.regular.storageState` used consistently (Tasks 7, 10). Page-object method names (`openCreateDialog`, `fillTitle`, `submitCreate`, `addVideosViaDropbox`, `videoCard`) match between definition (Task 9) and use (Task 10). `installDropboxShim` defined in Task 8, consumed in Task 9. Config `projects` (`setup` → `chromium`) consistent between Tasks 6 and 7.

**Out of scope (intentional):** the matrix-driven bulk specs — chosen after the user reviews the populated matrix.
