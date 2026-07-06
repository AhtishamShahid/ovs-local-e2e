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
