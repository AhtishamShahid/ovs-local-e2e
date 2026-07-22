# OVS Local E2E Harness

A self-contained, **external** test harness that runs the full
[`odl-video-service`](https://github.com/mitodl/odl-video-service) (OVS) flow —
**login → upload → transcode → playback** — entirely on your machine with **no real
AWS, Dropbox, or transcoding**, and **without modifying the OVS repository**.

The OVS working tree stays byte-for-byte clean (`git status` empty). All behavior is
injected at container runtime from this directory.

---

## Quick start (Make)

A `Makefile` wraps every command below. Run `make` (or `make help`) to list targets.

```bash
make setup      # one-time: /etc/hosts, start stack, Keycloak passwords, install Playwright
make up         # start everything          make down / make reset   # stop / full wipe
make test       # automated browser e2e     make ui                  # manual UI browser
make pipeline   # drive upload->Complete    make status              # recent video statuses
make health     # check all services        make logs-mc             # transcode-job logs
make minio      # open MinIO console
```
`make setup` runs the full first-time flow; after that `make up && make test` is enough.
Prefer explicit commands? They're all documented below.

## Table of contents
- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [Prerequisites](#prerequisites)
- [One-time setup](#one-time-setup)
- [Start / stop](#start--stop)
- [Testing](#testing)
  - [A. Automated end-to-end](#a-automated-end-to-end-playwright)
  - [B. Manual UI (real browser)](#b-manual-ui-real-browser)
  - [C. Manual pipeline (shell)](#c-manual-pipeline-shell)
- [Watching progress](#watching-progress)
- [Credentials & URLs](#credentials--urls)
- [Troubleshooting](#troubleshooting)
- [Known gaps](#known-gaps)
- [Repo layout](#repo-layout)

---

## What it does

OVS normally stores video in AWS S3, transcodes via AWS MediaConvert, serves via
signed CloudFront URLs, ingests uploads through Dropbox, and authenticates via
Keycloak → MIT Touchstone. This harness stands up **local stand-ins** for all of that
so you can exercise the real OVS code paths end-to-end:

| Real dependency | Local stand-in |
|---|---|
| AWS S3 | **MinIO** |
| AWS MediaConvert | **fake-mediaconvert** (returns COMPLETE; seeds a sample into MinIO) |
| Dropbox (upload origin) | **mock-dropbox** (implements the 2 endpoints OVS calls) |
| CloudFront signed URLs | MinIO object URLs (via a runtime patch) |
| Keycloak → Touchstone | the **Keycloak** already bundled in OVS's compose (local realm) |

Transcoding is **faked** — a video reaches `Complete` in ~10s and playback URLs resolve,
but the media itself is a placeholder (no real encode).

## How it works

- **No OVS source edits.** A second compose file (`docker-compose.harness.yml`) is merged
  over OVS's own `docker-compose.yml` with `-f`. It adds MinIO / mock-dropbox /
  fake-mediaconvert and mounts an external Django package, `ovs_local_harness`, into the
  `web` and `celery` containers.
- `ovs_local_harness/settings.py` does `from odl_video.settings import *` plus dev
  overrides; its `AppConfig.ready()` **monkeypatches** two hardcoded spots at runtime:
  - `cloudsync.dropbox_api` endpoint URLs → the mock,
  - `ui.models.VideoFile.cloudfront_url` → a MinIO URL.
- All env (S3 endpoint, buckets, Keycloak, Dropbox URLs, etc.) is set in the harness
  compose `environment:` blocks, so OVS's `.env` is never touched.

Flow:
```
Browser (Keycloak login)
  → upload → mock-dropbox → OVS stream_to_s3 → MinIO
  → transcode_from_s3 → fake-mediaconvert CreateJob (seeds MP4/HLS/thumbnail into MinIO)
  → periodic refresh_status → fake-mediaconvert GetJob = COMPLETE → reads results.json
  → VideoFile rows → status COMPLETE
  → watch page → cloudfront_url (patched) → MinIO URL → plays
```

## Prerequisites

- Docker Desktop (Apple Silicon: enable Rosetta — the OVS image is amd64).
- The OVS repo checked out at `~/Desktop/mit/odl-video-service` and its image
  (`odl_video_python`) built at least once.
- Node.js (for the Playwright e2e).
- `/etc/hosts` aliases (see below).

## One-time setup

**1. Host aliases** (so the browser + host resolve the services):
```bash
sudo tee -a /etc/hosts <<'EOF'
127.0.0.1 ovs-minio.odl.local kc.odl.local mock-dropbox.odl.local fake-mediaconvert.odl.local
EOF
```
(`ovs.odl.local` is already present from the OVS setup.)

**2. Define the merged compose helper** (add to your shell / paste per session):
```bash
dc() { HARNESS_ROOT=~/Desktop/mit/ovs-local-e2e docker compose \
  -f ~/Desktop/mit/odl-video-service/docker-compose.yml \
  -f ~/Desktop/mit/ovs-local-e2e/docker-compose.harness.yml \
  --project-directory ~/Desktop/mit/odl-video-service "$@"; }
```

**3. Keycloak test-user passwords** (run once, after `dc up -d keycloak`):
```bash
dc exec -T keycloak /opt/keycloak/bin/kcadm.sh config credentials \
  --server http://localhost:7080 --realm master --user admin --password admin
dc exec -T keycloak /opt/keycloak/bin/kcadm.sh set-password -r ovs-local \
  --username admin@ovs.local --new-password 'Admin@12345'
dc exec -T keycloak /opt/keycloak/bin/kcadm.sh set-password -r ovs-local \
  --username user@ovs.local --new-password 'Test@12345'
```
> If the Keycloak OIDC public key isn't wired yet, fetch it and paste it into
> `docker-compose.harness.yml` under `SOCIAL_AUTH_KEYCLOAK_PUBLIC_KEY`:
> `curl -s http://localhost:7080/realms/ovs-local | python3 -c "import sys,json;print(json.load(sys.stdin)['public_key'])"`

## Start / stop
```bash
dc up -d                 # start everything
dc ps                    # status
dc logs -f web celery    # follow logs
dc stop                  # stop, keep data
dc down                  # remove containers, keep volumes
dc down -v               # full reset (wipes MinIO + mock data)
```
App: **http://ovs.odl.local:8089**

## Testing

**Pure-UI suite:** A comprehensive Playwright test harness driven by the [feature map](docs/feature-map/) coverage matrix. It exercises the complete OVS UI flow—login, create, upload, transcode, playback—with automated tests and detailed specifications. See [e2e/tests/README.md](e2e/tests/README.md) for run instructions and how to add new specs from the reviewed matrix.

### A. Automated end-to-end (Playwright)
Proves the whole flow in a headless browser in ~10s.
```bash
cd ~/Desktop/mit/ovs-local-e2e/e2e
npm i && npx playwright install chromium     # first time only
npx playwright test --reporter=line          # -> 1 passed
```
It logs into Keycloak, creates a collection, uploads to mock-dropbox, calls the real
`/api/v0/upload_videos/`, polls to `Complete`, and asserts a MinIO playback URL resolves.

### B. Manual UI (real browser)
Opens a real browser wired so the **"Add Videos from Dropbox"** button works locally
(it blocks the real Dropbox SDK and injects a shim that uploads to mock-dropbox):
```bash
cd ~/Desktop/mit/ovs-local-e2e/e2e
node manual-ui.mjs
```
When the terminal prints `==== READY ====`: click **Add Videos from Dropbox** → pick any
local file → watch the video move **Uploading → Transcoding → Complete** → click it to
open the watch page. Close the window when done.

> A plain everyday browser can log in and browse at http://ovs.odl.local:8089, but the
> upload button won't work there — it loads the real Dropbox SDK. Use `manual-ui.mjs`
> for UI uploads.

### C. Manual pipeline (shell)
Drive OVS's real task chain directly (deterministic, no browser):
```bash
head -c 4096 /dev/urandom > /tmp/clip.mp4
LINK=$(curl -s -F "file=@/tmp/clip.mp4" http://localhost:8090/upload | python3 -c "import sys,json;print(json.load(sys.stdin)['link'])")
cat > /tmp/run.py <<PY
from django.conf import settings
from django.contrib.auth import get_user_model
from ui.models import Collection, Video, VideoFile
from cloudsync import tasks, api
u=get_user_model().objects.first()
c=Collection.objects.create(title="manual", owner=u)
v=Video.objects.create(source_url="$LINK", title="clip.mp4", collection=c)
VideoFile.objects.create(s3_object_key=v.get_s3_key(), video_id=v.id, bucket_name=settings.VIDEO_S3_BUCKET)
tasks.stream_to_s3.apply(args=[v.id]).get()
tasks.transcode_from_s3.apply(args=[v.id]).get()
v.refresh_from_db(); api.refresh_status(v, v.encode_jobs.latest("created_at")); v.refresh_from_db()
print("STATUS:", v.status)
for f in v.videofile_set.all(): print(f.encoding, "->", f.cloudfront_url)
PY
dc exec -T web python manage.py shell < /tmp/run.py 2>&1 | grep -E "STATUS:|->"
```
Expected: `STATUS: Complete` and MinIO playback URLs.

## Watching progress

Transcoding is mocked (no % bar); a video goes **Transcoding → Complete** within ~10s.

- **Transcode job container:** `dc logs -f fake-mediaconvert` — each upload = `POST /2017-08-29/jobs` (create + seed) then `GET …/jobs/<id>` (COMPLETE).
- **OVS tasks:** `dc logs -f celery | grep -iE "transcode_from_s3|stream_to_s3|update_video_statuses|succeeded"`
- **Live status:**
  ```bash
  dc exec -T web python manage.py shell -c \
    "from ui.models import Video; [print(v.status, v.title) for v in Video.objects.order_by('-created_at')[:6]]"
  ```
- **Objects in MinIO:** console at http://localhost:9001 → bucket `ovs-transcode`.

## Credentials & URLs

| Thing | Value |
|---|---|
| OVS app | http://ovs.odl.local:8089 |
| Keycloak admin console | http://localhost:7080 (`admin`/`admin`) |
| OVS login — superuser | `admin@ovs.local` / `Admin@12345` |
| OVS login — regular user | `user@ovs.local` / `Test@12345` |
| MinIO console | http://localhost:9001 (`minioadmin`/`minioadmin`) |
| mock-dropbox | http://localhost:8090 |
| fake-mediaconvert | http://localhost:8091 |

> All secrets here are **local-dev fakes** (Keycloak client secret, MinIO creds, etc.).
> Do not reuse them anywhere real.

## Troubleshooting

- **502 from nginx** — either `web` is still running collectstatic/migrate (wait ~1–2 min,
  `make logs-web`), or `web` was recreated and nginx cached its old IP — bounce it with
  `make nginx`. After a code/.env change, `make restart` recreates web+celery and bounces
  nginx in one step.
- **Keycloak slow on first boot** — realm import under emulation takes a bit; poll
  `curl -s -o /dev/null -w '%{http_code}' http://localhost:7080/realms/ovs-local`.
- **Video stuck on `Transcoding`** — confirm the beat is firing
  (`dc logs celery | grep update_video_statuses`) and the fake answered
  (`dc logs fake-mediaconvert`).
- **CORS error on the manual-UI upload** — mock-dropbox must return CORS headers
  (it does; if you changed it, ensure the `after_request` hook is intact).
- **`.env` changes not taking effect** — env binds at create time:
  `dc up -d --force-recreate web celery`.

## Known gaps

- **Thumbnail poster** doesn't resolve: OVS's canned `results.json` records the thumbnail
  without the transcode prefix, while the CreateJob destination uses it, so the seeded key
  doesn't match. Video playback is unaffected (poster image only).
- **Sample media is placeholder bytes** (no ffmpeg): playback URLs resolve but frames
  don't decode. Drop a real MP4 into `fake-mediaconvert/sample/sample.mp4` if you want it
  to actually play.

## Repo layout
```
ovs-local-e2e/
├── docker-compose.harness.yml   # MinIO + mocks + web/celery overrides (merged via -f)
├── ovs_local_harness/           # Django settings shim + runtime monkeypatch app
│   ├── settings.py
│   └── apps.py
├── mock-dropbox/                # Flask: Dropbox endpoints + browser upload
│   ├── app.py  app_test.py  Dockerfile  requirements.txt
├── fake-mediaconvert/           # Flask: MediaConvert CreateJob/GetJob + MinIO seeding
│   ├── app.py  app_test.py  Dockerfile  requirements.txt  sample/
├── e2e/                         # Playwright
│   ├── flow.spec.mjs            # automated end-to-end
│   ├── manual-ui.mjs            # real-browser manual UI session
│   └── dropbox-shim.js          # window.Dropbox chooser shim
└── docs/                        # design spec + implementation plan
```

## License / status
Internal local-dev tooling for MIT ODL. Not for production use.
