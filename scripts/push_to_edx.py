"""Idempotently wire a collection to the Demo course + endpoint, then push its real
video to edxval. Targets the most recent COMPLETE video by default; override with
OVS_PUSH_VIDEO_ID.
"""

import os

from ui import api
from ui.models import CollectionEdxEndpoint, EdxEndpoint, Video

COURSE = os.environ.get("OVS_EDX_COURSE", "course-v1:OpenedX+DemoX+DemoCourse")
vid = os.environ.get("OVS_PUSH_VIDEO_ID")
video = (
    Video.objects.get(id=int(vid))
    if vid
    else Video.objects.filter(status="Complete").order_by("-created_at").first()
)
collection = video.collection
print("VIDEO:", video.id, video.hexkey, "collection:", collection.id)

# --- idempotent wiring (reuse existing endpoint/course/link) ---
if collection.edx_course_id != COURSE:
    collection.edx_course_id = COURSE
    collection.save()
    print("set edx_course_id ->", COURSE)
else:
    print("edx_course_id already set")

endpoint = EdxEndpoint.objects.get(name="tutor-local")
_link, created = CollectionEdxEndpoint.objects.get_or_create(
    collection=collection, edx_endpoint=endpoint
)
print("endpoint link created:", created)

# --- push ---
video_files = [vf for vf in video.videofile_set.all() if vf.can_add_to_edx]
print("pushing:", [vf.encoding for vf in video_files])
responses = api.post_video_to_edx(video_files)
for ep, resp in responses.items():
    print("PUSH", ep.name, "->", getattr(resp, "status_code", resp))
print("PUSHED_VIDEO_KEY:", video.key)
