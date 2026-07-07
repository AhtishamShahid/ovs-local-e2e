"""Drive one upload -> transcode -> poll-until-complete cycle inside the web container.

Run via: cat scripts/drive_pipeline.py | docker compose ... exec -T -e OVS_SOURCE_LINK=<url> \
    web python manage.py shell

Prints `STATUS: <status>` and one `<encoding> -> <playback url>` line per VideoFile.
"""

import os
import time

from django.conf import settings
from django.contrib.auth import get_user_model
from ui.models import Collection, Video, VideoFile
from cloudsync import api, tasks

link = os.environ["OVS_SOURCE_LINK"]
user = get_user_model().objects.first()
collection = Collection.objects.create(title="pipeline-check", owner=user)
video = Video.objects.create(source_url=link, title="clip.mp4", collection=collection)
VideoFile.objects.create(
    s3_object_key=video.get_s3_key(),
    video_id=video.id,
    bucket_name=settings.VIDEO_S3_BUCKET,
)

tasks.stream_to_s3.apply(args=[video.id]).get()
tasks.transcode_from_s3.apply(args=[video.id]).get()

# Transcoding is async now (real ffmpeg on fake-mediaconvert); poll like the beat task.
for _ in range(60):
    api.refresh_status(video, video.encode_jobs.latest("created_at"))
    video.refresh_from_db()
    if video.status != "Transcoding":
        break
    time.sleep(2)

print("STATUS:", video.status)
for video_file in video.videofile_set.all():
    print(video_file.encoding, "->", video_file.cloudfront_url)
