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


def test_iter_output_keys_covers_hls_masters_and_thumbnail():
    from app import _iter_output_keys
    payload = {"Settings": {"OutputGroups": [
        {"OutputGroupSettings": {"Type": "HLS_GROUP_SETTINGS",
            "HlsGroupSettings": {"Destination": "s3://ovs-transcode/transcoded/abc/video"}},
         "Outputs": [{"NameModifier": "_HLS2M", "ContainerSettings": {"Container": "M3U8"}}]},
        {"OutputGroupSettings": {"Type": "FILE_GROUP_SETTINGS",
            "FileGroupSettings": {"Destination": "s3://ovs-thumbnail//abc/video"}},
         "Outputs": [{"NameModifier": "_thumbnail", "ContainerSettings": {"Container": "RAW"}}]},
    ]}}
    keys = {(b, k) for b, k, _kind in _iter_output_keys(payload)}
    assert ("ovs-transcode", "transcoded/abc/video_HLS2M.m3u8") in keys
    assert ("ovs-transcode", "transcoded/abc/video.m3u8") in keys          # master
    assert ("ovs-transcode", "transcoded/abc/video__index.m3u8") in keys   # index
    assert ("ovs-thumbnail", "abc/video_thumbnail.0000000.jpg") in keys    # jpg + leading-slash strip


def test_iter_output_keys_real_wire_lowercamelcase():
    """boto3 sends MediaConvert requests in lowerCamelCase — the shape OVS actually posts."""
    from app import _iter_output_keys
    payload = {"settings": {"outputGroups": [
        {"outputGroupSettings": {"type": "HLS_GROUP_SETTINGS",
            "hlsGroupSettings": {"destination": "s3://ovs-transcode/transcoded/vk1/video"}},
         "outputs": [{"nameModifier": "_HLS2M", "containerSettings": {"container": "M3U8"}}]},
        {"outputGroupSettings": {"type": "FILE_GROUP_SETTINGS",
            "fileGroupSettings": {"destination": "s3://ovs-transcode/transcoded/vk1/video"}},
         "outputs": [{"nameModifier": "_custom", "containerSettings": {"container": "MP4"}}]},
        {"outputGroupSettings": {"type": "FILE_GROUP_SETTINGS",
            "fileGroupSettings": {"destination": "s3://ovs-thumbnail//vk1/video"}},
         "outputs": [{"nameModifier": "_thumbnail", "containerSettings": {"container": "RAW"}}]},
    ]}}
    keys = {(b, k) for b, k, _ in _iter_output_keys(payload)}
    assert ("ovs-transcode", "transcoded/vk1/video_custom.mp4") in keys
    assert ("ovs-transcode", "transcoded/vk1/video.m3u8") in keys
    assert ("ovs-transcode", "transcoded/vk1/video__index.m3u8") in keys
    assert ("ovs-thumbnail", "vk1/video_thumbnail.0000000.jpg") in keys
