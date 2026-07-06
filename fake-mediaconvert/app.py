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

_M3U8_BODY = b"#EXTM3U\n#EXT-X-ENDLIST\n"

def _g(d, *names):
    """Get the first present key from a dict, trying each name (wire lowerCamelCase
    and boto3 PascalCase both occur depending on how the request is inspected)."""
    for n in names:
        if n in d:
            return d[n]
    return None

def _iter_output_keys(payload):
    """Yield (bucket, key, kind) for every object OVS will look for after transcode.

    kind is one of "mp4" | "jpg" | "m3u8". Handles: per-output NameModifier files,
    HLS master + index playlists (no NameModifier, auto-generated), thumbnail frame
    files (MediaConvert appends a frame number before .jpg), and s3://bucket//prefix
    destinations (empty prefix → leading slash stripped).

    boto3 sends MediaConvert requests in lowerCamelCase wire format
    (settings/outputGroups/outputGroupSettings/hlsGroupSettings/destination/
    outputs/nameModifier/containerSettings/container); PascalCase is also accepted.
    """
    settings = _g(payload, "settings", "Settings") or {}
    for grp in (_g(settings, "outputGroups", "OutputGroups") or []):
        ogs = _g(grp, "outputGroupSettings", "OutputGroupSettings") or {}
        gtype = (_g(ogs, "type", "Type") or "").upper()
        hg = _g(ogs, "hlsGroupSettings", "HlsGroupSettings")
        grp_settings = _g(ogs, "fileGroupSettings", "FileGroupSettings") or hg or {}
        dest = _g(grp_settings, "destination", "Destination") or ""
        if not dest.startswith("s3://"):
            continue
        bucket, base = dest.replace("s3://", "").split("/", 1)
        base = base.lstrip("/")
        is_hls = "HLS" in gtype or hg is not None
        for out in (_g(grp, "outputs", "Outputs") or []):
            mod = _g(out, "nameModifier", "NameModifier") or ""
            cs = _g(out, "containerSettings", "ContainerSettings") or {}
            container = (_g(cs, "container", "Container") or "").upper()
            is_thumb = ("thumbnail" in mod.lower() or container in ("RAW", "FRAME_CAPTURE")
                        or _g(out, "frameCaptureSettings", "FrameCaptureSettings") is not None)
            if is_thumb:
                yield bucket, f"{base}{mod}.0000000.jpg", "jpg"
            elif container == "MP4":
                yield bucket, f"{base}{mod}.mp4", "mp4"
            else:
                yield bucket, f"{base}{mod}.m3u8", "m3u8"
        if is_hls:
            # Master + index playlists MediaConvert generates with no NameModifier.
            yield bucket, f"{base}.m3u8", "m3u8"
            yield bucket, f"{base}__index.m3u8", "m3u8"

@app.post("/2017-08-29/jobs")
def create_job():
    payload = request.get_json(force=True, silent=True) or {}
    for bucket, key, kind in _iter_output_keys(payload):
        if kind == "mp4":
            seed_object(bucket, key, SAMPLE_MP4)
        elif kind == "jpg":
            seed_object(bucket, key, SAMPLE_JPG)
        else:
            _s3().put_object(Bucket=bucket, Key=key, Body=_M3U8_BODY)
    return jsonify(job={"id": uuid.uuid4().hex, "status": "SUBMITTED"}), 201

@app.get("/2017-08-29/jobs/<jid>")
def get_job(jid):
    status = "ERROR" if os.environ.get("FAKE_MC_FAIL") == "1" else "COMPLETE"
    return jsonify(job={"id": jid, "status": status})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
