# OVS Local Browser E2E — Design Spec (external harness)

**Date:** 2026-07-06
**Status:** Approved design (pre-implementation)
**Scope:** A fully local, browser-driven end-to-end test of odl-video-service (OVS) covering login → upload → (faked) transcode → playback, with **no real AWS and no real transcoding**, implemented entirely in an **external directory** (`~/Desktop/mit/ovs-local-e2e/`) so the OVS repo working tree is never modified.

---

## 1. Goal

Let a person (or a headless browser) log into OVS via Keycloak, upload a video in the browser, watch the pipeline advance `CREATED → UPLOADING → TRANSCODING → COMPLETE` with the transcode faked, and open the watch page, which renders with the video served from MinIO — while the OVS repo stays byte-for-byte unchanged (`git status` clean). **Playback fidelity is dialed back:** success = the video reaches `COMPLETE` and the watch page renders with a MinIO `src` that resolves (HTTP < 400); the player is *not* asserted to decode/play frames.

## 2. Non-goals

- Real transcoding / multi-rendition HLS (`.ts` segments).
- Real AWS, Dropbox, YouTube, GA, or MediaConvert-accurate semantics.
- Production Touchstone SAML.
- **Any change to files inside `~/Desktop/mit/odl-video-service/`.**

## 3. Hard constraint: zero OVS repo changes

Two behaviors OVS hardcodes must change (Dropbox endpoint URLs; CloudFront playback URL). Because git tracks those files, editing them would show in `git status` and cannot be `.gitignore`d. Therefore we **inject the changes at container runtime from the external dir**, rather than editing source:

- The base compose bind-mounts the repo as `.:/src` and `web`/`celery` `extends` the `python` service. We add a second compose file (`-f`) that **merges** extra volumes/env onto `web`/`celery`.
- We mount an external Django package `ovs_local_harness` into the container, set `DJANGO_SETTINGS_MODULE=ovs_local_harness.settings` and `PYTHONPATH=/opt/harness:/src`.
- `ovs_local_harness.settings` does `from odl_video.settings import *` then applies dev overrides and registers a harness app.
- The harness app's `AppConfig.ready()` **monkeypatches** the two hardcoded spots after Django is loaded.

## 4. Key facts (verified in code)

- **Ingest is server-side pull.** Browser hands OVS `{link, name}`; the OVS server streams bytes from the link. Whole Dropbox dependency = two endpoints in `cloudsync/dropbox_api.py`: `OAUTH_TOKEN_URL` (module global, read at call time in `get_access_token`) and `SHARED_LINK_FILE_URL` (read at call time in `_download`). Monkeypatching the module attributes changes behavior with no source edit.
- **Chooser is shimmable.** `react-dropbox-chooser` only loads Dropbox's SDK if `window.Dropbox` is undefined; otherwise it calls `window.Dropbox.choose({success})`. The Playwright test injects `window.Dropbox` via `addInitScript` — no frontend change.
- **Transcode completion reads a canned file.** `refresh_status()` → `get_media_convert_job()` (boto3 `mediaconvert.get_job`, `endpoint_url=settings.VIDEO_S3_TRANSCODE_ENDPOINT`); on `COMPLETE` it reads `config/results.json`, `prepare_results()` substitutes, `process_transcode_results()` creates `VideoFile`/`VideoThumbnail` and sets `COMPLETE`.
- **MediaConvert create uses the same endpoint.** `mitol.transcoding.api.media_convert_job` builds `boto3.client("mediaconvert", region_name=…, endpoint_url=settings.VIDEO_S3_TRANSCODE_ENDPOINT)` then `create_job(**job_dict)`. So one env var (`VIDEO_S3_TRANSCODE_ENDPOINT`) redirects both create and get; **no endpoint discovery**.
- **S3 endpoint via env.** boto3 honors `AWS_ENDPOINT_URL_S3` — no code change.
- **Playback URL.** `VideoS3.cloudfront_url` returns `https://{VIDEO_CLOUDFRONT_DIST}.cloudfront.net/{s3_object_key}`; monkeypatch returns a MinIO URL using `self.bucket_name` + `self.s3_object_key`.
- **Keycloak** already in base compose: image `quay.io/keycloak/keycloak:26.4.7`, realm import `config/keycloak/realms/ovs-local-realm.json` (realm `ovs-local`, client `odl-video-app`/secret `odl-video-secret-2025`, users `admin@/staff@/user@ovs.local`, host alias `kc.odl.local`, ports 7080/7443).

## 5. Architecture

```
        Browser (host)                             ┌───────── external: ~/Desktop/mit/ovs-local-e2e ─────────┐
  Keycloak login → chooser(shim) → watch           │  docker-compose.harness.yml  (merged via -f)             │
        │            │                 │            │  ovs_local_harness/ (settings + monkeypatch app)         │
        ▼            ▼                 ▼            │  mock-dropbox/  fake-mediaconvert/  e2e/                  │
   Keycloak     mock-dropbox      OVS web/nginx     └──────────────────────────────────────────────────────────┘
 (base compose)  (new svc)      (repo, UNCHANGED;
                                 harness mounted @ /opt/harness,
                                 DJANGO_SETTINGS_MODULE=ovs_local_harness.settings)
                                        │  real ingest→transcode→playback code paths
                     MinIO (S3) ◀───────┴────────▶ fake-mediaconvert (create/get + seed sample)
```

## 6. Components

### 6.1 `ovs_local_harness` (external Django package, mounted)
- `settings.py`: `from odl_video.settings import *`; sets `USE_KEYCLOAK`, S3/bucket/transcode/dropbox-URL/playback env-backed values (also supplied via compose env), appends `"ovs_local_harness"` to `INSTALLED_APPS`.
- `apps.py`: `HarnessConfig.ready()` monkeypatches `cloudsync.dropbox_api.OAUTH_TOKEN_URL`/`SHARED_LINK_FILE_URL` and `ui.models.VideoS3.cloudfront_url`.
- Mounted read-only into `web` + `celery`; never copied into the repo.

### 6.2 mock-dropbox (external service)
Flask app implementing `POST /oauth2/token`, `POST /2/sharing/get_shared_link_file` (streams stored file for the link in `Dropbox-API-Arg`), `POST /upload` (browser upload → `{link,name}`), `GET /files/<id>`. Because it matches `dropbox_api`'s contract, `stream_to_s3`/`stream_shared_link` run **unchanged**.

### 6.3 MinIO (external service) — S3
`minio/minio` + `minio/mc` init creating buckets `ovs-video/ovs-transcode/ovs-thumbnail/ovs-subtitle/ovs-watch`; network alias `ovs-minio.odl.local`; `/etc/hosts` maps it to `127.0.0.1` so signed/object URLs resolve identically from container and browser.

### 6.4 fake-mediaconvert (external service)
Flask app implementing `POST /2017-08-29/jobs` (returns a job; seeds MinIO by copying the bundled sample MP4/JPG to each OutputGroup destination × NameModifier) and `GET /2017-08-29/jobs/<id>` (`COMPLETE`, or `ERROR` when `FAKE_MC_FAIL=1`). Pointed at by `VIDEO_S3_TRANSCODE_ENDPOINT`.

### 6.5 Keycloak (base compose)
Started as-is; OVS pointed at realm `ovs-local` via harness env; test user password set via `kcadm.sh`.

## 7. Data flow

Keycloak login → chooser (shim) opens mock-dropbox upload → `{link,name}` → `POST /api/v0/upload_videos/` → `process_dropbox_data` creates `Video(source_url=<mock link>)` + `VideoFile` → `dispatch_upload_chain` → `stream_to_s3` → `stream_shared_link(<mock link>)` (patched URL) → bytes → MinIO `VIDEO_S3_BUCKET` → `transcode_video` → fake-mediaconvert CreateJob (seeds sample) → `TRANSCODING` → periodic `refresh_status` → fake-mediaconvert GetJob `COMPLETE` → reads `config/results.json` → `process_transcode_results` → `VideoFile` rows → `COMPLETE` → watch page → patched `cloudfront_url` → MinIO URL → plays sample MP4.

## 8. Runtime invocation

```bash
docker compose \
  -f ~/Desktop/mit/odl-video-service/docker-compose.yml \
  -f ~/Desktop/mit/ovs-local-e2e/docker-compose.harness.yml \
  --project-directory ~/Desktop/mit/odl-video-service \
  up -d
```
Mock-service `build:` contexts use **absolute paths** into the external dir. All OVS env overrides live in the harness compose `environment:` blocks, so the repo `.env` is never edited.

## 9. Error handling / edge cases
- `FAKE_MC_FAIL=1` → GetJob `ERROR` exercises `TRANSCODE_FAILED_VIDEO`.
- mock-dropbox 401-once (optional) exercises `stream_shared_link` refresh-retry.
- Presigned-URL host mismatch avoided by the shared `ovs-minio.odl.local` alias.
- Missing playback object → MinIO `src` returns 404, caught by the e2e (watch-page `src` must return HTTP < 400).

## 10. Testing
- **Playwright e2e** (primary): inject `window.Dropbox` shim → Keycloak login → upload sample → poll the OVS API until the video status is `COMPLETE` → open the watch page and assert it renders with a `<video>`/`source` whose MinIO `src` resolves (HTTP < 400). Frame decode is **not** asserted (dialed-back scope).
- **Mock unit tests**: pytest for mock-dropbox and fake-mediaconvert (standalone).
- **Harness patch verification**: runtime assertion inside `web` (`OAUTH_TOKEN_URL` == mock; `VideoFile.cloudfront_url` yields MinIO URL).
- OVS's own suite is unaffected (we never change repo files).

## 11. Assumptions & decisions
- Playback (dialed back) = the pipeline reaches `COMPLETE` and the watch page renders with a resolvable MinIO `src` (HTTP < 400); the player is not asserted to decode/play frames. A sample **MP4** (`video_custom.mp4`) is still seeded so the URL resolves; HLS segment fidelity out of scope.
- Auth via Keycloak (bundled realm), not Touchstone.
- **Zero OVS repo modifications** — all behavior via external mount + monkeypatch + env.

## 12. Risks & mitigations
- **Monkeypatch timing:** patches run in `AppConfig.ready()` (after app registry loads); module-global URL patching is call-time-safe. Mitigation: verify at runtime (Task 1/2 checks).
- **PYTHONPATH/settings import:** `ovs_local_harness.settings` must import `odl_video.settings`; set `PYTHONPATH=/opt/harness:/src`. Mitigation: boot check.
- **Output-key seeding:** seed keys must match `config/results.json` substitution; derive from CreateJob OutputGroup destinations + NameModifiers (same template source). Mitigation: explicit thumbnail fallback key.
- **Compose `-f` path resolution:** use absolute build contexts + `--project-directory` at the repo.
- **Keycloak passwords hashed in realm export:** set a known one via `kcadm.sh`.

## 13. Prod safety / rollback
Nothing lives in the OVS repo; deleting `~/Desktop/mit/ovs-local-e2e/` and stopping the compose stack fully removes the harness. No migrations, no schema changes, no tracked-file edits.
