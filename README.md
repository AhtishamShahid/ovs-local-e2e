# OVS Local Browser E2E Harness

An **external** test harness for `odl-video-service` (OVS) that runs the full flow —
login → upload → (faked) transcode → playback — locally with **no real AWS, Dropbox,
or transcoding**, and **without modifying the OVS repo** (`~/Desktop/mit/odl-video-service`
stays `git status`-clean).

## What's here
- `docker-compose.harness.yml` — MinIO (S3), mock-dropbox, fake-mediaconvert, and
  `web`/`celery` overrides that mount `ovs_local_harness` and set its settings module.
- `ovs_local_harness/` — a Django settings shim (`from odl_video.settings import *`) +
  an `AppConfig.ready()` that monkeypatches OVS at runtime (Dropbox endpoint URLs →
  mock; `VideoFile.cloudfront_url` → MinIO). No OVS source is edited.
- `mock-dropbox/` — Flask app implementing the two Dropbox endpoints OVS calls
  (`/oauth2/token`, `/2/sharing/get_shared_link_file`, incl. the `Dropbox-API-Result`
  header) plus a browser `/upload`.
- `fake-mediaconvert/` — Flask app implementing MediaConvert `CreateJob`/`GetJob`;
  on create it seeds a sample MP4/JPG + HLS playlists into MinIO at the keys OVS's
  canned `config/results.json` will look for.
- `e2e/` — Playwright test + the `window.Dropbox` chooser shim.

## One-time host setup (requires sudo)
The browser and host-side checks need these aliases:
```bash
sudo tee -a /etc/hosts <<'EOF'
127.0.0.1 ovs-minio.odl.local kc.odl.local mock-dropbox.odl.local fake-mediaconvert.odl.local
EOF
```
(`ovs.odl.local` is already present from the OVS setup.)

## Run
```bash
dc() { docker compose \
  -f ~/Desktop/mit/odl-video-service/docker-compose.yml \
  -f ~/Desktop/mit/ovs-local-e2e/docker-compose.harness.yml \
  --project-directory ~/Desktop/mit/odl-video-service "$@"; }

dc up -d                      # start everything (MinIO, mocks, keycloak, web, celery, nginx…)
# app at http://ovs.odl.local:8089  ; MinIO console http://localhost:9001 (minioadmin/minioadmin)

# Keycloak users (passwords set via kcadm): admin@ovs.local / Admin@12345 (superuser),
# user@ovs.local / Test@12345 (regular). The e2e logs in as admin@ (upload rights).
cd e2e && npm i && npx playwright install chromium
npx playwright test --reporter=line     # -> 1 passed
```

## Status / known gaps
- **✅ Browser e2e GREEN** (`e2e/flow.spec.mjs`): real Keycloak login in headless Chromium →
  create collection → upload via mock-dropbox → real `/api/v0/upload_videos/` → poll to
  `COMPLETE` → a MinIO playback URL resolves (HTTP < 400). Runs in ~8s. It drives the real
  upload API from the authenticated browser session (rather than clicking the React
  Dropbox chooser, which loads real `dropins.js`); `dropbox-shim.js` is provided for the
  chooser-click path if you prefer it.
- **Pipeline also validated directly:** ingest (mock-dropbox → MinIO) → fake transcode →
  `COMPLETE` → both playback sources (`video__index.m3u8` HLS and `video_custom.mp4`)
  resolve in MinIO (HTTP 200).
- The harness sets `VIDEO_STATUS_UPDATE_FREQUENCY=10` so the completion beat runs every
  10s (default is 60), keeping the e2e fast.
- **Thumbnail poster is a known minor gap:** OVS's `results.json` records the thumbnail
  without the transcode prefix (`ovs-thumbnail/{vk}/…`), while the CreateJob destination
  uses the transcode prefix, so the seeded thumbnail key doesn't match. Video playback
  is unaffected (poster image only).
- Sample assets are random-byte placeholders (no `ffmpeg`), sufficient for the
  dialed-back "src resolves" criterion; swap in a real MP4 if you want it to actually play.
