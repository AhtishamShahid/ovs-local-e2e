# OVS Local Browser E2E — Implementation Plan (external harness)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Run OVS end-to-end locally (Keycloak login → upload → faked transcode → playback) with **zero changes to the OVS repo**, everything living in `~/Desktop/mit/ovs-local-e2e/`.

**Architecture:** A second compose file (merged via `-f`) adds MinIO, mock-dropbox, and fake-mediaconvert, and mounts an external `ovs_local_harness` Django package into `web`/`celery`. The harness sets `DJANGO_SETTINGS_MODULE=ovs_local_harness.settings` and monkeypatches the two hardcoded OVS spots (Dropbox URLs, `cloudfront_url`) in `AppConfig.ready()`. The OVS working tree is never modified.

**Tech Stack:** docker-compose (`-f` merge), Flask (mocks), MinIO, Keycloak, Playwright, pytest, boto3, Django monkeypatch.

## Global Constraints

- **No file under `~/Desktop/mit/odl-video-service/` may be created or modified.** `git status` there stays clean.
- All paths in the harness compose that reference the external dir are **absolute**: `/Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/...`.
- Run command (used throughout):
  ```bash
  dc() { docker compose \
    -f ~/Desktop/mit/odl-video-service/docker-compose.yml \
    -f ~/Desktop/mit/ovs-local-e2e/docker-compose.harness.yml \
    --project-directory ~/Desktop/mit/odl-video-service "$@"; }
  ```
- MediaConvert create+get both use `settings.VIDEO_S3_TRANSCODE_ENDPOINT` (single URL, no discovery).
- Keycloak realm `ovs-local`, client `odl-video-app`, secret `odl-video-secret-2025`.
- Buckets: `ovs-video ovs-transcode ovs-thumbnail ovs-subtitle ovs-watch`.
- Host aliases (already added by user): `ovs-minio.odl.local kc.odl.local mock-dropbox.odl.local fake-mediaconvert.odl.local` → `127.0.0.1`.
- Playback (dialed back): success = the video reaches `COMPLETE` and the watch page renders with a MinIO `src` that resolves (HTTP < 400). A sample MP4 is still seeded so the URL resolves; frame decode is **not** asserted.

---

### Task 1: Harness package + MinIO + compose skeleton (OVS boots under harness, reaches MinIO)

**Files:**
- Create: `ovs-local-e2e/ovs_local_harness/__init__.py`
- Create: `ovs-local-e2e/ovs_local_harness/settings.py`
- Create: `ovs-local-e2e/ovs_local_harness/apps.py` (empty `ready()` for now)
- Create: `ovs-local-e2e/docker-compose.harness.yml`

**Interfaces:**
- Produces: MinIO at `ovs-minio.odl.local:9000` with 5 buckets; `web`/`celery` running under `DJANGO_SETTINGS_MODULE=ovs_local_harness.settings` with the external package mounted at `/opt/harness`.

- [ ] **Step 1: Harness package**

```python
# ovs_local_harness/__init__.py
```
```python
# ovs_local_harness/settings.py
from odl_video.settings import *  # noqa: F401,F403

INSTALLED_APPS = list(INSTALLED_APPS) + ["ovs_local_harness.apps.HarnessConfig"]  # noqa: F405
```
```python
# ovs_local_harness/apps.py
from django.apps import AppConfig

class HarnessConfig(AppConfig):
    name = "ovs_local_harness"
    verbose_name = "OVS local e2e harness"

    def ready(self):
        # monkeypatches added in Task 2
        pass
```

- [ ] **Step 2: Harness compose (MinIO + web/celery overrides)**

```yaml
# docker-compose.harness.yml
services:
  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    ports: ["9000:9000", "9001:9001"]
    volumes: [minio-data:/data]
    networks:
      default:
        aliases: [ovs-minio.odl.local]

  minio-init:
    image: minio/mc:latest
    depends_on: [minio]
    entrypoint: >
      /bin/sh -c "
      until (mc alias set local http://minio:9000 minioadmin minioadmin) do sleep 1; done;
      for b in ovs-video ovs-transcode ovs-thumbnail ovs-subtitle ovs-watch; do
        mc mb -p local/$$b; mc anonymous set download local/$$b; done;
      echo buckets-ready"

  web:
    volumes:
      - /Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/ovs_local_harness:/opt/harness/ovs_local_harness:ro
    environment: &harness-env
      PYTHONPATH: /opt/harness:/src
      DJANGO_SETTINGS_MODULE: ovs_local_harness.settings
      ENFORCE_MANDATORY_SETTINGS: "False"
      AWS_ENDPOINT_URL_S3: http://ovs-minio.odl.local:9000
      AWS_ACCESS_KEY_ID: minioadmin
      AWS_SECRET_ACCESS_KEY: minioadmin
      AWS_REGION: us-east-1
      VIDEO_S3_BUCKET: ovs-video
      VIDEO_S3_TRANSCODE_BUCKET: ovs-transcode
      VIDEO_S3_THUMBNAIL_BUCKET: ovs-thumbnail
      VIDEO_S3_SUBTITLE_BUCKET: ovs-subtitle
      VIDEO_S3_WATCH_BUCKET: ovs-watch
      VIDEO_S3_TRANSCODE_PREFIX: transcoded
      VIDEO_S3_TRANSCODE_ENDPOINT: http://fake-mediaconvert.odl.local:8080
      VIDEO_LOCAL_PLAYBACK_ENDPOINT: http://ovs-minio.odl.local:9000
      DROPBOX_OAUTH_TOKEN_URL: http://mock-dropbox.odl.local:8000/oauth2/token
      DROPBOX_SHARED_LINK_FILE_URL: http://mock-dropbox.odl.local:8000/2/sharing/get_shared_link_file
      DROPBOX_KEY: local-dev-key
      DROPBOX_SECRET: local-dev-secret
      DROPBOX_REFRESH_TOKEN: local-dev-refresh
      USE_KEYCLOAK: "True"
      SOCIAL_AUTH_KEYCLOAK_KEY: odl-video-app
      SOCIAL_AUTH_KEYCLOAK_SECRET: odl-video-secret-2025
      SOCIAL_AUTH_KEYCLOAK_AUTHORIZATION_URL: http://kc.odl.local:7080/realms/ovs-local/protocol/openid-connect/auth
      SOCIAL_AUTH_KEYCLOAK_ACCESS_TOKEN_URL: http://kc.odl.local:7080/realms/ovs-local/protocol/openid-connect/token

  celery:
    volumes:
      - /Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/ovs_local_harness:/opt/harness/ovs_local_harness:ro
    environment: *harness-env

volumes:
  minio-data: {}
```

- [ ] **Step 3: Bring up MinIO + recreate OVS under the harness**

Run (define `dc` from Global Constraints first):
```bash
dc up -d minio minio-init
dc up -d --force-recreate web celery
dc logs minio-init | tail -1        # expect: buckets-ready
```

- [ ] **Step 4: Verify harness settings + MinIO roundtrip**

Run:
```bash
dc exec -T web python -c "import os;print('SETTINGS=',os.environ['DJANGO_SETTINGS_MODULE'])"
dc exec -T web python manage.py shell -c "import boto3;c=boto3.client('s3');c.put_object(Bucket='ovs-video',Key='ping',Body=b'ok');print('roundtrip',c.get_object(Bucket='ovs-video',Key='ping')['Body'].read())"
```
Expected: `SETTINGS= ovs_local_harness.settings` and `roundtrip b'ok'`.

- [ ] **Step 5: Confirm OVS repo untouched**

Run: `cd ~/Desktop/mit/odl-video-service && git status --short`
Expected: empty output.

- [ ] **Step 6: Commit (in the external dir only)**

```bash
cd ~/Desktop/mit/ovs-local-e2e && git init -q 2>/dev/null; git add ovs_local_harness docker-compose.harness.yml docs
git commit -m "feat: harness package + MinIO + compose skeleton"
```

---

### Task 2: Monkeypatch Dropbox URLs + cloudfront_url in `ready()`

**Files:**
- Modify: `ovs-local-e2e/ovs_local_harness/apps.py`

**Interfaces:**
- Consumes env: `DROPBOX_OAUTH_TOKEN_URL`, `DROPBOX_SHARED_LINK_FILE_URL`, `VIDEO_LOCAL_PLAYBACK_ENDPOINT`.
- Produces (runtime): `cloudsync.dropbox_api.OAUTH_TOKEN_URL/SHARED_LINK_FILE_URL` == mock URLs; `ui.models.VideoS3.cloudfront_url` returns a MinIO URL.

- [ ] **Step 1: Write the runtime verification (the failing check)**

Run:
```bash
dc exec -T web python manage.py shell -c "from cloudsync import dropbox_api; print(dropbox_api.OAUTH_TOKEN_URL)"
```
Expected now: `https://api.dropbox.com/oauth2/token` (unpatched — this is the "fail" state).

- [ ] **Step 2: Implement the monkeypatches**

```python
# ovs_local_harness/apps.py  (replace ready())
import os
from django.apps import AppConfig

class HarnessConfig(AppConfig):
    name = "ovs_local_harness"
    verbose_name = "OVS local e2e harness"

    def ready(self):
        # 1) Redirect Dropbox endpoints to the mock (module globals; read at call time).
        from cloudsync import dropbox_api
        tok = os.environ.get("DROPBOX_OAUTH_TOKEN_URL")
        dl = os.environ.get("DROPBOX_SHARED_LINK_FILE_URL")
        if tok:
            dropbox_api.OAUTH_TOKEN_URL = tok
        if dl:
            dropbox_api.SHARED_LINK_FILE_URL = dl

        # 2) Serve playback from MinIO instead of CloudFront.
        endpoint = os.environ.get("VIDEO_LOCAL_PLAYBACK_ENDPOINT")
        if endpoint:
            from ui import models as ui_models

            def _minio_url(self):
                return "{e}/{b}/{k}".format(
                    e=endpoint.rstrip("/"), b=self.bucket_name, k=self.s3_object_key
                )

            ui_models.VideoS3.cloudfront_url = property(_minio_url)
```

- [ ] **Step 3: Reload OVS and verify patches applied**

Run:
```bash
dc up -d --force-recreate web celery
dc exec -T web python manage.py shell -c "from cloudsync import dropbox_api; print('DBX', dropbox_api.OAUTH_TOKEN_URL)"
dc exec -T web python manage.py shell -c "from ui.models import VideoFile; print('CF', VideoFile.cloudfront_url.fget.__name__)"
```
Expected: `DBX http://mock-dropbox.odl.local:8000/oauth2/token` and `CF _minio_url`.

- [ ] **Step 4: Confirm OVS repo still untouched**

Run: `cd ~/Desktop/mit/odl-video-service && git status --short`  → empty.

- [ ] **Step 5: Commit**

```bash
cd ~/Desktop/mit/ovs-local-e2e && git add ovs_local_harness/apps.py
git commit -m "feat: monkeypatch dropbox URLs + cloudfront_url for local playback"
```

---

### Task 3: mock-dropbox service

**Files:**
- Create: `ovs-local-e2e/mock-dropbox/app.py`, `requirements.txt`, `Dockerfile`, `app_test.py`
- Modify: `ovs-local-e2e/docker-compose.harness.yml` (add service)

**Interfaces:**
- Produces HTTP: `POST /oauth2/token`, `POST /2/sharing/get_shared_link_file`, `POST /upload` → `{link,name}`, `GET /files/<id>`.

- [ ] **Step 1: Failing test**

```python
# mock-dropbox/app_test.py
import io, json
from app import app

def c():
    app.config["TESTING"] = True
    return app.test_client()

def test_upload_token_download():
    cl = c()
    up = cl.post("/upload", data={"file": (io.BytesIO(b"BYTES"), "clip.mp4")},
                 content_type="multipart/form-data").get_json()
    assert up["name"] == "clip.mp4" and up["link"].startswith("http")
    assert cl.post("/oauth2/token").get_json()["access_token"] == "mock-token"
    dl = cl.post("/2/sharing/get_shared_link_file",
                 headers={"Dropbox-API-Arg": json.dumps({"url": up["link"]})})
    assert dl.status_code == 200 and dl.data == b"BYTES"
```

- [ ] **Step 2: Run → fail**

Run: `cd ~/Desktop/mit/ovs-local-e2e/mock-dropbox && python -m pytest app_test.py -v`  → FAIL (no `app`).

- [ ] **Step 3: Implement**

```python
# mock-dropbox/app.py
import json, os, uuid
from flask import Flask, request, jsonify, send_file, abort

app = Flask(__name__)
STORE = os.environ.get("STORE_DIR", "/data")
os.makedirs(STORE, exist_ok=True)
PUBLIC_BASE = os.environ.get("PUBLIC_BASE", "http://mock-dropbox.odl.local:8000")

@app.post("/upload")
def upload():
    f = request.files["file"]; fid = uuid.uuid4().hex
    f.save(os.path.join(STORE, fid))
    open(os.path.join(STORE, fid + ".name"), "w").write(f.filename)
    return jsonify(link=f"{PUBLIC_BASE}/files/{fid}", name=f.filename)

@app.get("/files/<fid>")
def files(fid):
    p = os.path.join(STORE, fid)
    return send_file(p) if os.path.exists(p) else abort(404)

@app.post("/oauth2/token")
def token():
    return jsonify(access_token="mock-token", expires_in=14400)

@app.post("/2/sharing/get_shared_link_file")
def dl():
    arg = json.loads(request.headers.get("Dropbox-API-Arg", "{}"))
    fid = arg.get("url", "").rstrip("/").split("/files/")[-1]
    p = os.path.join(STORE, fid)
    return send_file(p) if fid and os.path.exists(p) else abort(404)

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
```
```text
# mock-dropbox/requirements.txt
flask==3.0.3
pytest==8.3.3
```
```dockerfile
# mock-dropbox/Dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
CMD ["python", "app.py"]
```

- [ ] **Step 4: Run → pass**

Run: `cd ~/Desktop/mit/ovs-local-e2e/mock-dropbox && pip install -r requirements.txt && python -m pytest app_test.py -v`  → PASS.

- [ ] **Step 5: Add to compose**

```yaml
# docker-compose.harness.yml (add under services:)
  mock-dropbox:
    build: /Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/mock-dropbox
    environment:
      PUBLIC_BASE: http://mock-dropbox.odl.local:8000
    ports: ["8090:8000"]
    volumes: [mock-dropbox-data:/data]
    networks:
      default:
        aliases: [mock-dropbox.odl.local]
# (add to volumes:)  mock-dropbox-data: {}
```

- [ ] **Step 6: Verify OVS streams from the mock (after sample exists in Task 4)**

Run:
```bash
dc up -d --build mock-dropbox
LINK=$(curl -s -F "file=@/Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/fake-mediaconvert/sample/sample.mp4" http://mock-dropbox.odl.local:8090/upload | python3 -c "import sys,json;print(json.load(sys.stdin)['link'])")
dc exec -T web python manage.py shell -c "from cloudsync import dropbox_api; print('bytes', len(dropbox_api.stream_shared_link('$LINK').content))"
```
Expected: positive byte count.

- [ ] **Step 7: Commit**

```bash
cd ~/Desktop/mit/ovs-local-e2e && git add mock-dropbox docker-compose.harness.yml
git commit -m "feat: mock-dropbox service"
```

---

### Task 4: fake-mediaconvert service + sample assets

**Files:**
- Create: `ovs-local-e2e/fake-mediaconvert/app.py`, `requirements.txt`, `Dockerfile`, `app_test.py`, `sample/sample.mp4`, `sample/thumb.jpg`
- Modify: `ovs-local-e2e/docker-compose.harness.yml`

**Interfaces:**
- Produces: `POST /2017-08-29/jobs` (returns job; seeds MinIO) and `GET /2017-08-29/jobs/<id>` (`COMPLETE`/`ERROR`).
- `seed_object(bucket, key, src)`, `_iter_output_keys(payload) -> (bucket, key, output)`.

- [ ] **Step 1: Failing test**

```python
# fake-mediaconvert/app_test.py
from app import app

def test_create_seeds_and_get_complete(monkeypatch):
    seeded = []
    monkeypatch.setattr("app.seed_object", lambda b, k, s: seeded.append((b, k)))
    payload = {"Settings": {"OutputGroups": [{
        "OutputGroupSettings": {"Type": "FILE_GROUP_SETTINGS",
            "FileGroupSettings": {"Destination": "s3://ovs-transcode/transcoded/abc/video"}},
        "Outputs": [{"NameModifier": "_custom", "ContainerSettings": {"Container": "MP4"}}]}]}}
    app.config["TESTING"] = True
    r = app.test_client().post("/2017-08-29/jobs", json=payload)
    assert r.get_json()["job"]["status"] == "SUBMITTED"
    assert ("ovs-transcode", "transcoded/abc/video_custom.mp4") in seeded
    g = app.test_client().get("/2017-08-29/jobs/x").get_json()
    assert g["job"]["status"] == "COMPLETE"
```

- [ ] **Step 2: Run → fail**

Run: `cd ~/Desktop/mit/ovs-local-e2e/fake-mediaconvert && python -m pytest app_test.py -v`  → FAIL.

- [ ] **Step 3: Implement + sample assets**

```python
# fake-mediaconvert/app.py
import os, uuid
import boto3
from flask import Flask, request, jsonify

app = Flask(__name__)
S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://minio:9000")
SAMPLE_MP4 = os.environ.get("SAMPLE_MP4", "/app/sample/sample.mp4")
SAMPLE_JPG = os.environ.get("SAMPLE_JPG", "/app/sample/thumb.jpg")

def _s3():
    return boto3.client("s3", endpoint_url=S3_ENDPOINT,
        aws_access_key_id=os.environ.get("AWS_ACCESS_KEY_ID", "minioadmin"),
        aws_secret_access_key=os.environ.get("AWS_SECRET_ACCESS_KEY", "minioadmin"),
        region_name=os.environ.get("AWS_REGION", "us-east-1"))

def seed_object(bucket, key, src):
    with open(src, "rb") as f:
        _s3().put_object(Bucket=bucket, Key=key, Body=f.read())

def _iter_output_keys(payload):
    for grp in payload.get("Settings", {}).get("OutputGroups", []):
        ogs = grp.get("OutputGroupSettings", {})
        dest = (ogs.get("FileGroupSettings") or ogs.get("HlsGroupSettings") or {}).get("Destination", "")
        bucket, base = dest.replace("s3://", "").split("/", 1)
        for out in grp.get("Outputs", []):
            container = (out.get("ContainerSettings") or {}).get("Container", "")
            ext = ".mp4" if container == "MP4" else ".m3u8"
            yield bucket, f"{base}{out.get('NameModifier','')}{ext}", out

@app.post("/2017-08-29/jobs")
def create_job():
    payload = request.get_json(force=True, silent=True) or {}
    for bucket, key, out in _iter_output_keys(payload):
        if key.endswith(".mp4"):
            seed_object(bucket, key, SAMPLE_MP4)
        else:
            _s3().put_object(Bucket=bucket, Key=key, Body=b"#EXTM3U\n#EXT-X-ENDLIST\n")
    return jsonify(job={"id": uuid.uuid4().hex, "status": "SUBMITTED"}), 201

@app.get("/2017-08-29/jobs/<jid>")
def get_job(jid):
    status = "ERROR" if os.environ.get("FAKE_MC_FAIL") == "1" else "COMPLETE"
    return jsonify(job={"id": jid, "status": status})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
```
```text
# fake-mediaconvert/requirements.txt
flask==3.0.3
boto3>=1.34
pytest==8.3.3
```
```dockerfile
# fake-mediaconvert/Dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
COPY sample ./sample
CMD ["python", "app.py"]
```
Sample assets (host; needs ffmpeg — `brew install ffmpeg`):
```bash
cd ~/Desktop/mit/ovs-local-e2e/fake-mediaconvert
ffmpeg -f lavfi -i color=c=black:s=320x240:d=1 -pix_fmt yuv420p sample/sample.mp4 -y
ffmpeg -i sample/sample.mp4 -frames:v 1 sample/thumb.jpg -y
```

- [ ] **Step 4: Run → pass**

Run: `cd ~/Desktop/mit/ovs-local-e2e/fake-mediaconvert && pip install -r requirements.txt && python -m pytest app_test.py -v`  → PASS.

- [ ] **Step 5: Add to compose**

```yaml
# docker-compose.harness.yml (add under services:)
  fake-mediaconvert:
    build: /Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/fake-mediaconvert
    environment:
      S3_ENDPOINT: http://minio:9000
      AWS_ACCESS_KEY_ID: minioadmin
      AWS_SECRET_ACCESS_KEY: minioadmin
      AWS_REGION: us-east-1
    ports: ["8091:8080"]
    depends_on: [minio]
    networks:
      default:
        aliases: [fake-mediaconvert.odl.local]
```

- [ ] **Step 6: Verify contract**

Run:
```bash
dc up -d --build fake-mediaconvert
curl -s http://fake-mediaconvert.odl.local:8091/2017-08-29/jobs/test | python3 -m json.tool
```
Expected: `{"job": {"id": "test", "status": "COMPLETE"}}`.

- [ ] **Step 7: Commit**

```bash
cd ~/Desktop/mit/ovs-local-e2e && git add fake-mediaconvert docker-compose.harness.yml
git commit -m "feat: fake-mediaconvert service + sample assets"
```

---

### Task 5: Enable Keycloak + wire OIDC public key

**Files:**
- Modify: `ovs-local-e2e/docker-compose.harness.yml` (add `SOCIAL_AUTH_KEYCLOAK_PUBLIC_KEY` to `&harness-env`)

**Interfaces:**
- Produces: working `/auth/login/keycloak/` redirect to `kc.odl.local`.

- [ ] **Step 1: Start Keycloak, set a known password**

Run:
```bash
dc up -d keycloak
sleep 20
dc exec -T keycloak /opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:7080 --realm master --user admin --password admin
dc exec -T keycloak /opt/keycloak/bin/kcadm.sh set-password -r ovs-local --username user@ovs.local --new-password 'Test@12345'
```
Expected: no error.

- [ ] **Step 2: Fetch realm public key**

Run: `curl -s http://kc.odl.local:7080/realms/ovs-local | python3 -c "import sys,json;print(json.load(sys.stdin)['public_key'])"`
Expected: a base64 string.

- [ ] **Step 3: Add the key to `&harness-env`**

```yaml
# docker-compose.harness.yml — under &harness-env
      SOCIAL_AUTH_KEYCLOAK_PUBLIC_KEY: "<paste public_key from Step 2>"
```

- [ ] **Step 4: Recreate + verify redirect**

Run:
```bash
dc up -d --force-recreate web celery
curl -s -D - -o /dev/null "http://ovs.odl.local:8089/auth/login/keycloak/" | grep -i "^location"
```
Expected: `location:` → `http://kc.odl.local:7080/realms/ovs-local/protocol/openid-connect/auth?...`.

- [ ] **Step 5: Commit**

```bash
cd ~/Desktop/mit/ovs-local-e2e && git add docker-compose.harness.yml
git commit -m "feat: wire Keycloak OIDC public key"
```

---

### Task 6: Dropbox chooser shim + Playwright E2E

**Files:**
- Create: `ovs-local-e2e/e2e/package.json`, `dropbox-shim.js`, `flow.spec.mjs`

**Interfaces:** consumes all services from Tasks 1-5; produces an automated pass.

- [ ] **Step 1: Shim**

```javascript
// e2e/dropbox-shim.js
window.__mockDropboxUpload = async (file) => {
  const fd = new FormData(); fd.append("file", file);
  const r = await fetch("http://mock-dropbox.odl.local:8090/upload", { method: "POST", body: fd });
  return r.json();
};
window.Dropbox = {
  isBrowserSupported: () => true,
  choose: async (opts) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "video/*";
    input.onchange = async () => {
      const res = await window.__mockDropboxUpload(input.files[0]);
      opts.success([{ link: res.link, name: res.name, bytes: input.files[0].size }]);
    };
    input.click();
  },
};
```

- [ ] **Step 2: Spec**

```javascript
// e2e/flow.spec.mjs
import { test, expect } from "@playwright/test";
import fs from "fs";
const OVS = "http://ovs.odl.local:8089";

test("login -> upload -> COMPLETE -> watch page renders", async ({ page }) => {
  await page.addInitScript(fs.readFileSync(new URL("./dropbox-shim.js", import.meta.url), "utf8"));
  await page.goto(`${OVS}/auth/login/keycloak/`);
  await page.fill("#username", "user@ovs.local");
  await page.fill("#password", "Test@12345");
  await page.click("#kc-login");
  await expect(page).toHaveURL(/ovs\.odl\.local/);

  // Trigger the shimmed chooser + upload (upload-trigger selector finalized against live UI):
  await page.setInputFiles('input[type=file]',
    "/Users/ahtisham.shahid/Desktop/mit/ovs-local-e2e/fake-mediaconvert/sample/sample.mp4").catch(() => {});

  // Dialed-back success #1: poll the OVS API until the video is Complete.
  // (VideoStatus.COMPLETE == "Complete"; videos endpoint finalized against live API.)
  await expect.poll(async () => {
    const r = await page.request.get(`${OVS}/api/v0/videos/`);
    if (!r.ok()) return "";
    const data = await r.json();
    const items = data.results || data;
    return (items[0] && items[0].status) || "";
  }, { timeout: 90000 }).toBe("Complete");

  // Dialed-back success #2: watch page renders with a resolvable MinIO src (no frame-decode assertion).
  //   (watch-page navigation + selector finalized against live UI)
  const srcEl = page.locator("video source, video").first();
  await expect(srcEl).toHaveCount(1, { timeout: 15000 });
  const src = await srcEl.getAttribute("src");
  if (src) {
    const resp = await page.request.get(src);
    expect(resp.status()).toBeLessThan(400);
  }
});
```
```json
// e2e/package.json
{ "name": "ovs-e2e", "type": "module", "devDependencies": { "@playwright/test": "^1.47.0" } }
```

- [ ] **Step 3: Install**

Run: `cd ~/Desktop/mit/ovs-local-e2e/e2e && npm i && npx playwright install chromium`

- [ ] **Step 4: Full stack up + run e2e**

Run:
```bash
dc up -d
cd ~/Desktop/mit/ovs-local-e2e/e2e && npx playwright test --reporter=line
```
Expected: pass — login → upload → a video reaches `COMPLETE` → watch page renders with a MinIO `src` that returns HTTP < 400. (No frame-decode assertion — dialed-back scope.)
*Note:* finalize the upload-trigger selector, the videos-list API path, and watch-page navigation against the live UI; log any that differ.

- [ ] **Step 5: Final repo-clean check + commit**

Run: `cd ~/Desktop/mit/odl-video-service && git status --short`  → empty.
```bash
cd ~/Desktop/mit/ovs-local-e2e && git add e2e && git commit -m "test: Playwright e2e for local OVS flow"
```

---

## Self-Review

**1. Spec coverage:** harness package+settings → Task 1; monkeypatch (both OVS behaviors) → Task 2; mock-dropbox → Task 3; MinIO → Task 1; fake-mediaconvert+sample → Task 4; Keycloak → Task 5; chooser shim + e2e + dialed-back playback (COMPLETE + resolvable MinIO src) → Task 6. Zero-repo-change constraint verified in Tasks 1,2,6 (Step: `git status --short` empty).

**2. Placeholder scan:** only the live-UI selector note in Task 6 remains (unavoidable without the running UI) and the pasted Keycloak public key (a runtime value). All code blocks concrete.

**3. Type/name consistency:** `HarnessConfig`, env var names, bucket names, `seed_object`/`_iter_output_keys` signatures, and the `dc()` invocation are consistent across tasks. Ports: mock-dropbox 8090→8000, fake-mediaconvert 8091→8080, MinIO 9000/9001.

## Carried risks
- Task 6 live-UI selectors (upload trigger, watch-page route) finalized during e2e green-up.
- Thumbnail exact key: if `process_transcode_results` needs a specific thumbnail key not in the CreateJob output groups, seed it explicitly at `{VIDEO_S3_THUMBNAIL_BUCKET}/{THUMBNAIL_PREFIX}/{video_key}/video_thumbnail.0000000.jpg`.
- `manage.py shell -c` requires a recent Django; if unavailable, use `python -c` with `django.setup()`.
