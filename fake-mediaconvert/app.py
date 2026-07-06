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
