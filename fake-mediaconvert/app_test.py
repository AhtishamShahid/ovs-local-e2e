import shutil
import subprocess

import pytest

import app as mcapp
from app import _build_master, _input_source, _plan_outputs, app


def test_input_source_parses_file_input():
    assert _input_source(
        {"Settings": {"Inputs": [{"FileInput": "s3://ovs-video/vk1/video.mp4"}]}}
    ) == ("ovs-video", "vk1/video.mp4")
    # boto3 sends MediaConvert requests in lowerCamelCase — the shape OVS actually posts.
    assert _input_source(
        {"settings": {"inputs": [{"fileInput": "s3://ovs-video/vk1/video.mp4"}]}}
    ) == ("ovs-video", "vk1/video.mp4")
    assert _input_source({"Settings": {}}) is None


def test_plan_outputs_hls_mp4_thumb():
    payload = {"Settings": {"OutputGroups": [
        {"OutputGroupSettings": {"Type": "HLS_GROUP_SETTINGS",
            "HlsGroupSettings": {"Destination": "s3://ovs-transcode/transcoded/abc/video"}},
         "Outputs": [
            {"NameModifier": "_HLS2M", "ContainerSettings": {"Container": "M3U8"},
             "VideoDescription": {"Width": 1024, "Height": 576,
                "CodecSettings": {"H264Settings": {"Bitrate": 1872000}}},
             "AudioDescriptions": [{"CodecSettings": {"AacSettings": {"Bitrate": 128000}}}]},
            {"NameModifier": "_HLS400k", "ContainerSettings": {"Container": "M3U8"},
             "VideoDescription": {"Width": 400, "Height": 224,
                "CodecSettings": {"H264Settings": {"Bitrate": 400000}}}}]},
        {"OutputGroupSettings": {"Type": "FILE_GROUP_SETTINGS",
            "FileGroupSettings": {"Destination": "s3://ovs-transcode/transcoded/abc/video"}},
         "Outputs": [{"NameModifier": "_custom", "ContainerSettings": {"Container": "MP4"},
             "VideoDescription": {"Width": 1280, "Height": 720,
                "CodecSettings": {"H264Settings": {"Bitrate": 1800000}}}}]},
        {"OutputGroupSettings": {"Type": "FILE_GROUP_SETTINGS",
            "FileGroupSettings": {"Destination": "s3://ovs-thumbnail//abc/video"}},
         "Outputs": [{"NameModifier": "_thumbnail", "ContainerSettings": {"Container": "RAW"}}]},
    ]}}
    hls, mp4, thumb = _plan_outputs(payload)
    assert hls["bucket"] == "ovs-transcode"
    assert hls["dir"] == "transcoded/abc"
    assert hls["stem"] == "video"
    assert [r["modifier"] for r in hls["renditions"]] == ["_HLS2M", "_HLS400k"]
    assert hls["renditions"][0]["height"] == 576
    assert hls["renditions"][0]["vbitrate"] == 1872000
    assert mp4["key"] == "transcoded/abc/video_custom.mp4"
    assert mp4["height"] == 720
    assert thumb == {"bucket": "ovs-thumbnail", "key": "abc/video_thumbnail.0000000.jpg"}


def test_build_master_references_variants_by_relative_name():
    variants = [
        ("video_HLS2M", {"width": 1024, "height": 576, "vbitrate": 1872000, "abitrate": 128000}),
        ("video_HLS400k", {"width": 400, "height": 224, "vbitrate": 400000, "abitrate": 96000}),
    ]
    master = _build_master(variants).decode()
    assert master.startswith("#EXTM3U")
    assert "#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1024x576" in master
    assert "video_HLS2M.m3u8" in master
    assert "video_HLS400k.m3u8" in master


def test_create_job_is_async_and_reports_progressing(monkeypatch):
    # Replace the thread target so no real ffmpeg/S3 runs; leave the job in-flight.
    monkeypatch.setattr(mcapp, "_encode", lambda *a: None)
    payload = {"Settings": {
        "Inputs": [{"FileInput": "s3://ovs-video/abc/video.mp4"}],
        "OutputGroups": [{"OutputGroupSettings": {"Type": "FILE_GROUP_SETTINGS",
            "FileGroupSettings": {"Destination": "s3://ovs-transcode/transcoded/abc/video"}},
            "Outputs": [{"NameModifier": "_custom", "ContainerSettings": {"Container": "MP4"}}]}]}}
    r = app.test_client().post("/2017-08-29/jobs", json=payload)
    assert r.get_json()["job"]["status"] == "SUBMITTED"
    jid = r.get_json()["job"]["id"]
    g = app.test_client().get(f"/2017-08-29/jobs/{jid}").get_json()
    assert g["job"]["status"] == "PROGRESSING"


def test_fake_mc_fail_forces_error(monkeypatch):
    monkeypatch.setenv("FAKE_MC_FAIL", "1")
    g = app.test_client().get("/2017-08-29/jobs/whatever").get_json()
    assert g["job"]["status"] == "ERROR"


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")
def test_end_to_end_real_encode(tmp_path, monkeypatch):
    """Feed a real generated clip through the encoder with S3 stubbed to a dict."""
    src = tmp_path / "src.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
         "-f", "lavfi", "-i", "testsrc=duration=2:size=320x240:rate=15",
         "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
         "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-shortest", str(src)],
        check=True,
    )

    store = {}

    class FakeS3:
        def download_file(self, bucket, key, dest):
            shutil.copy(src, dest)

        def put_object(self, Bucket, Key, Body, ContentType=None):
            store[(Bucket, Key)] = (Body, ContentType)

    monkeypatch.setattr(mcapp, "_s3", lambda: FakeS3())

    hls = {"bucket": "ovs-transcode", "dir": "transcoded/abc", "stem": "video",
           "renditions": [{"modifier": "_HLS400k", "width": 400, "height": 224,
                           "vbitrate": 400000, "abitrate": 96000}]}
    mp4 = {"bucket": "ovs-transcode", "key": "transcoded/abc/video_custom.mp4",
           "width": 320, "height": 240, "vbitrate": 800000, "abitrate": 96000}
    thumb = {"bucket": "ovs-thumbnail", "key": "abc/video_thumbnail.0000000.jpg"}
    mcapp._encode("job1", "ovs-video", "abc/video.mp4", hls, mp4, thumb)

    assert mcapp._job_status("job1") == "COMPLETE"
    keys = set(store)
    assert ("ovs-transcode", "transcoded/abc/video__index.m3u8") in keys
    assert ("ovs-transcode", "transcoded/abc/video_HLS400k.m3u8") in keys
    assert ("ovs-transcode", "transcoded/abc/video_custom.mp4") in keys
    assert ("ovs-thumbnail", "abc/video_thumbnail.0000000.jpg") in keys
    # a real HLS segment was produced (not an empty stub)
    seg_keys = [k for k in keys if k[1].endswith(".ts")]
    assert seg_keys, "no .ts segments uploaded"
    assert len(store[seg_keys[0]][0]) > 1000
    # master references the variant playlist by relative name
    master_body = store[("ovs-transcode", "transcoded/abc/video__index.m3u8")][0].decode()
    assert "video_HLS400k.m3u8" in master_body
