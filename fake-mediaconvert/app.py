import glob
import os
import shutil
import subprocess
import tempfile
import threading
import uuid
from urllib.parse import urlparse

import boto3
from flask import Flask, jsonify, request

app = Flask(__name__)
S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://minio:9000")

# In-memory job state: job_id -> "PROGRESSING" | "COMPLETE" | "ERROR".
# Real MediaConvert is async (SUBMITTED -> PROGRESSING -> COMPLETE) and OVS polls
# get_job every VIDEO_STATUS_UPDATE_FREQUENCY seconds, acting only on COMPLETE/ERROR.
# We mirror that: create_job returns immediately, ffmpeg runs on a background thread,
# and the job only reports COMPLETE once every artifact has been uploaded to S3.
_JOBS = {}
_JOBS_LOCK = threading.Lock()

_CONTENT_TYPES = {
    ".m3u8": "application/vnd.apple.mpegurl",
    ".ts": "video/MP2T",
    ".mp4": "video/mp4",
    ".jpg": "image/jpeg",
}


def _s3():
    return boto3.client(
        "s3",
        endpoint_url=S3_ENDPOINT,
        aws_access_key_id=os.environ.get("AWS_ACCESS_KEY_ID", "minioadmin"),
        aws_secret_access_key=os.environ.get("AWS_SECRET_ACCESS_KEY", "minioadmin"),
        region_name=os.environ.get("AWS_REGION", "us-east-1"),
    )


def _set_job(job_id, status):
    with _JOBS_LOCK:
        _JOBS[job_id] = status


def _job_status(job_id):
    # Unknown ids default to COMPLETE (a mock always "finishes"); real jobs are
    # registered as PROGRESSING before create_job returns, so an unknown id only
    # occurs if fake-mediaconvert was restarted mid-job — re-upload to recover.
    with _JOBS_LOCK:
        return _JOBS.get(job_id, "COMPLETE")


def _g(d, *names):
    """Get the first present key from a dict, trying each name (wire lowerCamelCase
    and boto3 PascalCase both occur depending on how the request is inspected)."""
    for n in names:
        if n in d:
            return d[n]
    return None


def _input_source(payload):
    """Return (bucket, key) of the upload to transcode, from Settings.Inputs[0].FileInput."""
    settings = _g(payload, "settings", "Settings") or {}
    inputs = _g(settings, "inputs", "Inputs") or []
    if not inputs:
        return None
    file_input = _g(inputs[0], "fileInput", "FileInput") or ""
    if not file_input.startswith("s3://"):
        return None
    parsed = urlparse(file_input)
    return parsed.netloc, parsed.path.lstrip("/")


def _output_specs(out):
    """Pull width/height/video-bitrate/audio-bitrate off a single Output block."""
    vd = _g(out, "videoDescription", "VideoDescription") or {}
    width = _g(vd, "width", "Width")
    height = _g(vd, "height", "Height")
    cs = _g(vd, "codecSettings", "CodecSettings") or {}
    h264 = _g(cs, "h264Settings", "H264Settings") or {}
    vbitrate = _g(h264, "bitrate", "Bitrate") or 1000000
    abitrate = 128000
    ads = _g(out, "audioDescriptions", "AudioDescriptions") or []
    if ads:
        acs = _g(ads[0], "codecSettings", "CodecSettings") or {}
        aac = _g(acs, "aacSettings", "AacSettings") or {}
        abitrate = _g(aac, "bitrate", "Bitrate") or abitrate
    return width, height, vbitrate, abitrate


def _plan_outputs(payload):
    """Turn the job payload into concrete encode plans.

    Returns (hls, mp4, thumb):
      hls   = {"bucket", "dir", "stem", "renditions": [{modifier,width,height,vbitrate,abitrate}]}
      mp4   = {"bucket", "key", "width", "height", "vbitrate", "abitrate"}
      thumb = {"bucket", "key"}
    Any of them is None if the payload omits that group. Destination naming mirrors what
    OVS records from its static config/results.json (base name "video", HLS master
    "video__index.m3u8", MP4 "video_custom.mp4", thumb "video_thumbnail.0000000.jpg").
    """
    hls = mp4 = thumb = None
    settings = _g(payload, "settings", "Settings") or {}
    for grp in _g(settings, "outputGroups", "OutputGroups") or []:
        ogs = _g(grp, "outputGroupSettings", "OutputGroupSettings") or {}
        gtype = (_g(ogs, "type", "Type") or "").upper()
        hg = _g(ogs, "hlsGroupSettings", "HlsGroupSettings")
        grp_settings = _g(ogs, "fileGroupSettings", "FileGroupSettings") or hg or {}
        dest = _g(grp_settings, "destination", "Destination") or ""
        if not dest.startswith("s3://"):
            continue
        bucket, base = dest.replace("s3://", "").split("/", 1)
        base = base.lstrip("/")  # e.g. transcoded/<KEY>/video
        base_dir, _, stem = base.rpartition("/")  # ("transcoded/<KEY>", "/", "video")
        is_hls = "HLS" in gtype or hg is not None
        for out in _g(grp, "outputs", "Outputs") or []:
            mod = _g(out, "nameModifier", "NameModifier") or ""
            cs = _g(out, "containerSettings", "ContainerSettings") or {}
            container = (_g(cs, "container", "Container") or "").upper()
            is_thumb = (
                "thumbnail" in mod.lower()
                or container in ("RAW", "FRAME_CAPTURE")
                or _g(out, "frameCaptureSettings", "FrameCaptureSettings") is not None
            )
            width, height, vbitrate, abitrate = _output_specs(out)
            if is_thumb:
                thumb = {"bucket": bucket, "key": f"{base}{mod}.0000000.jpg"}
            elif is_hls:
                if hls is None:
                    hls = {"bucket": bucket, "dir": base_dir, "stem": stem, "renditions": []}
                hls["renditions"].append(
                    {
                        "modifier": mod,
                        "width": width,
                        "height": height,
                        "vbitrate": vbitrate,
                        "abitrate": abitrate,
                    }
                )
            elif container == "MP4":
                mp4 = {
                    "bucket": bucket,
                    "key": f"{base}{mod}.mp4",
                    "width": width or 1280,
                    "height": height or 720,
                    "vbitrate": vbitrate,
                    "abitrate": abitrate,
                }
    return hls, mp4, thumb


def _run_ffmpeg(cmd):
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *cmd],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )


def _upload_file(bucket, key, path):
    ext = os.path.splitext(key)[1].lower()
    ctype = _CONTENT_TYPES.get(ext, "application/octet-stream")
    with open(path, "rb") as f:
        _s3().put_object(Bucket=bucket, Key=key, Body=f.read(), ContentType=ctype)


def _put_bytes(bucket, key, body):
    ext = os.path.splitext(key)[1].lower()
    ctype = _CONTENT_TYPES.get(ext, "application/octet-stream")
    _s3().put_object(Bucket=bucket, Key=key, Body=body, ContentType=ctype)


def _build_master(variants):
    """Hand-write an HLS master referencing each variant playlist by relative name."""
    lines = ["#EXTM3U", "#EXT-X-VERSION:3"]
    for stem, r in variants:
        bandwidth = (r["vbitrate"] or 0) + (r["abitrate"] or 0)
        stream_inf = f"#EXT-X-STREAM-INF:BANDWIDTH={bandwidth}"
        if r["width"] and r["height"]:
            stream_inf += f',RESOLUTION={r["width"]}x{r["height"]}'
        lines.append(stream_inf)
        lines.append(f"{stem}.m3u8")
    return ("\n".join(lines) + "\n").encode()


def _encode_hls(workdir, src, hls):
    variants = []
    for r in hls["renditions"]:
        stem = f'{hls["stem"]}{r["modifier"]}'  # e.g. video_HLS2M
        playlist = os.path.join(workdir, f"{stem}.m3u8")
        seg_tmpl = os.path.join(workdir, f"{stem}_%d.ts")
        _run_ffmpeg(
            [
                "-i", src,
                "-vf", f'scale=-2:{r["height"]}',
                "-c:v", "libx264", "-preset", "veryfast",
                "-b:v", str(r["vbitrate"]),
                "-maxrate", str(r["vbitrate"]),
                "-bufsize", str(r["vbitrate"] * 2),
                "-c:a", "aac", "-b:a", str(r["abitrate"]),
                "-hls_time", "10", "-hls_playlist_type", "vod",
                "-hls_segment_filename", seg_tmpl,
                playlist,
            ]
        )
        _upload_file(hls["bucket"], f'{hls["dir"]}/{stem}.m3u8', playlist)
        for seg in sorted(glob.glob(os.path.join(workdir, f"{stem}_*.ts"))):
            _upload_file(hls["bucket"], f'{hls["dir"]}/{os.path.basename(seg)}', seg)
        variants.append((stem, r))

    master = _build_master(variants)
    # OVS turns "<stem>__index.m3u8" into the HLS VideoFile; "<stem>.m3u8" is the
    # auto-master MediaConvert also emits. Provide both so nothing 404s.
    for name in (f'{hls["stem"]}__index.m3u8', f'{hls["stem"]}.m3u8'):
        _put_bytes(hls["bucket"], f'{hls["dir"]}/{name}', master)


def _encode_mp4(workdir, src, mp4):
    out = os.path.join(workdir, "video_custom.mp4")
    _run_ffmpeg(
        [
            "-i", src,
            "-vf", f'scale=-2:{mp4["height"]}',
            "-c:v", "libx264", "-preset", "veryfast",
            "-b:v", str(mp4["vbitrate"]),
            "-c:a", "aac", "-b:a", str(mp4["abitrate"]),
            "-movflags", "+faststart",
            out,
        ]
    )
    _upload_file(mp4["bucket"], mp4["key"], out)


def _encode_thumb(workdir, src, thumb):
    out = os.path.join(workdir, "thumb.jpg")
    _run_ffmpeg(["-i", src, "-frames:v", "1", "-q:v", "3", out])
    keys = {thumb["key"]}
    # The MediaConvert job writes the thumbnail under the transcode prefix
    # (transcoded/<KEY>/...), but OVS's canned config/results.json records the poster
    # WITHOUT that prefix (<KEY>/...). Upload to both so the poster resolves regardless
    # of which path the results template names — no OVS source edit needed.
    prefix = os.environ.get("VIDEO_S3_TRANSCODE_PREFIX", "")
    if prefix and thumb["key"].startswith(f"{prefix}/"):
        keys.add(thumb["key"][len(prefix) + 1 :])
    for key in keys:
        _upload_file(thumb["bucket"], key, out)


def _encode(job_id, src_bucket, src_key, hls, mp4, thumb):
    workdir = tempfile.mkdtemp(prefix="mc-")
    try:
        src = os.path.join(workdir, "source")
        _s3().download_file(src_bucket, src_key, src)
        if hls:
            _encode_hls(workdir, src, hls)
        if mp4:
            _encode_mp4(workdir, src, mp4)
        if thumb:
            _encode_thumb(workdir, src, thumb)
        _set_job(job_id, "COMPLETE")
    except Exception:
        app.logger.exception("encode failed for job %s", job_id)
        _set_job(job_id, "ERROR")
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


@app.post("/2017-08-29/jobs")
def create_job():
    payload = request.get_json(force=True, silent=True) or {}
    job_id = uuid.uuid4().hex
    source = _input_source(payload)
    hls, mp4, thumb = _plan_outputs(payload)
    if source is None:
        # Nothing to transcode (shouldn't happen in the real flow).
        _set_job(job_id, "COMPLETE")
    else:
        _set_job(job_id, "PROGRESSING")
        threading.Thread(
            target=_encode,
            args=(job_id, source[0], source[1], hls, mp4, thumb),
            daemon=True,
        ).start()
    return jsonify(job={"id": job_id, "status": "SUBMITTED"}), 201


@app.get("/2017-08-29/jobs/<jid>")
def get_job(jid):
    if os.environ.get("FAKE_MC_FAIL") == "1":
        return jsonify(job={"id": jid, "status": "ERROR"})
    return jsonify(job={"id": jid, "status": _job_status(jid)})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
