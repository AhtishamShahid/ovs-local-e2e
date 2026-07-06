import json, os, uuid
from flask import Flask, request, jsonify, send_file, abort

app = Flask(__name__)
STORE = os.environ.get("STORE_DIR", "/data")
os.makedirs(STORE, exist_ok=True)
PUBLIC_BASE = os.environ.get("PUBLIC_BASE", "http://mock-dropbox.odl.local:8000")

@app.after_request
def _cors(resp):
    # The browser chooser shim fetch()es /upload cross-origin from the OVS page.
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "*"
    return resp

@app.route("/", defaults={"_p": ""}, methods=["OPTIONS"])
@app.route("/<path:_p>", methods=["OPTIONS"])
def _preflight(_p):
    return ("", 204)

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
    if not fid or not os.path.exists(p):
        abort(404)
    name_path = p + ".name"
    name = open(name_path).read() if os.path.exists(name_path) else fid
    resp = send_file(p, download_name=name)
    # Real Dropbox returns file metadata in this header; OVS's parse_content_metadata reads it.
    resp.headers["Dropbox-API-Result"] = json.dumps(
        {"name": name, "size": os.path.getsize(p)}
    )
    return resp

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
