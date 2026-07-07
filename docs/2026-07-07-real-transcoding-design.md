# Real transcoding in the OVS local e2e harness

**Date:** 2026-07-07
**Goal:** Upload a real video, have it *actually* transcoded (real HLS renditions +
segments + MP4 + poster thumbnail of the uploaded content), use it in an edX course, and
have it play — both in OVS and in the LMS.

## Problem

`fake-mediaconvert/app.py` ignores the uploaded video. On job creation it copies a canned
`sample.mp4` to the `_custom.mp4` key, copies a canned `thumb.jpg`, and writes an **empty
HLS playlist** (`#EXTM3U\n#EXT-X-ENDLIST\n`) with **no segments**. Result: HLS cannot play,
and the desktop MP4 that does play is the wrong (canned) content.

## Verified facts the design relies on

- CreateJob payload carries the source at `Settings.Inputs[0].FileInput = s3://ovs-video/<key>`
  (boto3 wire format is lowerCamelCase; PascalCase also seen). Currently ignored.
- OVS records playback keys from its **static `config/results.json`** (not from the payload),
  under `transcoded/<VIDEO_KEY>/`:
  - HLS master **`video__index.m3u8`** (the only HLS file OVS turns into a VideoFile;
    `ManifestNameModifier=__index`), plus auto-master `video.m3u8`
  - variants `video_HLS2M.m3u8`, `video_HLS1.5M.m3u8`, `video_HLS400k.m3u8`
  - MP4 `video_custom.mp4`
  - thumbnail `video_thumbnail.0000000.jpg` (thumbnail bucket)
- MediaConvert destination base = `transcoded/<VIDEO_KEY>/video` (`<VIDEO_NAME>` = `video`),
  `DirectoryStructure: SINGLE_DIRECTORY` — everything co-located in one prefix.
- MinIO buckets are set `anonymous download`; the monkeypatch points `VideoS3.cloudfront_url`
  at `http://ovs-minio.odl.local:9000/<bucket>/<key>`. HLS relative refs (variant + segment
  names) resolve against that URL, so co-located files play with no URL rewriting.
- OVS polls job status every 10s (`VIDEO_STATUS_UPDATE_FREQUENCY=10`) via `refresh_status`;
  when the job reads `COMPLETE` it builds VideoFiles from `results.json`. The job must
  therefore only report `COMPLETE` **after** artifacts are uploaded.

## Phase 1 — real encoder (`fake-mediaconvert/`)

Only this service changes. No OVS source edits, no compose/monkeypatch changes.

**Dockerfile:** add ffmpeg — `apt-get update && apt-get install -y --no-install-recommends
ffmpeg` on the `python:3.12-slim` base.

**`app.py`:**

- `POST /2017-08-29/jobs`:
  1. Parse `FileInput`, download the source object from MinIO to a temp dir.
  2. Parse `OutputGroups` for: HLS base + the 3 renditions (W×H, video bitrate, name
     modifier, audio bitrate); the MP4 output (modifier `_custom`); the thumbnail dest
     (bucket + `_thumbnail`).
  3. Assign a job id, store state `PROGRESSING`, spawn a background encode thread, return
     `201 {job: {id, status: "SUBMITTED"}}`.
- Background encode (ffmpeg):
  - Per rendition: `ffmpeg -i src -vf scale=-2:H -c:v libx264 -preset veryfast
    -b:v <bitrate> -c:a aac -b:a <abr> -f hls -hls_time 10 -hls_playlist_type vod
    -hls_segment_filename <base><mod>_%d.ts <base><mod>.m3u8` (aspect preserved to avoid
    distortion; advertised resolution in the master is the template value — fine for a mock).
  - **Hand-write** the master `video__index.m3u8` (and copy to `video.m3u8`) with
    `#EXT-X-STREAM-INF:BANDWIDTH=<bitrate>,RESOLUTION=<WxH>` lines referencing the 3 variant
    playlists by relative name — matches `results.json` exactly, enables the quality selector.
  - MP4: real 720p `video_custom.mp4`. Thumbnail: real poster frame at the exact
    `video_thumbnail.0000000.jpg` key (also fixes the known poster-key mismatch).
  - Upload every artifact with correct Content-Type: playlists
    `application/vnd.apple.mpegurl`, segments `video/MP2T`, mp4 `video/mp4`, jpg
    `image/jpeg`. Success → state `COMPLETE`; ffmpeg failure → `ERROR` + log.
- `GET /2017-08-29/jobs/<id>`: return stored state (`PROGRESSING` until artifacts uploaded,
  then `COMPLETE`). Keep the `FAKE_MC_FAIL=1 → ERROR` override.

**Tests (`app_test.py`):** feed a tiny real clip (ffmpeg `testsrc`), assert real `.ts`
segments and a master referencing them are produced. Hermetic.

## Phase 2 — use it in a course (edX)

Config / one-off shell only, and **idempotent — check before creating**:

- **OAuth app:** `Application.objects.filter(name="ovs-local-e2e").first()` in the LMS; only
  create (`client_credentials` grant) if absent. Reuse existing `client_id`/`secret`.
- **EdxEndpoint / link:** `EdxEndpoint.objects.filter(base_url="http://host.docker.internal:8000")`
  (or by name) — reuse if present, else create. Same for `CollectionEdxEndpoint`
  (`get_or_create`). Set `collection.edx_course_id` only if unset/different.
- Push via `api.post_video_to_edx(video_files)`; verify `edxval` `Video` +
  `encoded_videos` + `CourseVideo`.
- Apply the 4 Studio gates (see `ovs-video-to-edx-pipeline.md`); these are also
  idempotent (`ConfigurationModel` / `Flag` upserts, settings keys).
- Place the video in a unit via Studio/MFE, publish, confirm playback in the LMS. Pushed
  HLS/MP4 URLs point at anonymous MinIO, reachable from the browser.

## Verification

`make up` (rebuild fake-mediaconvert) → `make pipeline` with a real clip → assert
`STATUS: complete` + MinIO holds real `.ts` segments and a master referencing them →
`make ui` to play in a browser → edX push + course embed + LMS playback.

## Non-goals

- Bit-exact MediaConvert output. Advertised HLS resolutions/bitrates are the template
  values; actual encode preserves source aspect. Good enough for a dev mock.
- Encode-speed optimization beyond `-preset veryfast`.
