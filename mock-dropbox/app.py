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
