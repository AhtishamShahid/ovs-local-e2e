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
