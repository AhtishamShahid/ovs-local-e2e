"""Place our pushed OVS video into a real DemoX unit and confirm the course content
resolves our real transcode URLs (HLS + MP4). Enables HLS playback for the course.
Idempotent: removes any prior copy of our block before creating a fresh one."""

from django.contrib.auth import get_user_model
from opaque_keys.edx.keys import CourseKey
from openedx.core.djangoapps.video_config.models import HLSPlaybackEnabledFlag
from xmodule.modulestore.django import modulestore

COURSE = os.environ.get("OVS_EDX_COURSE", "course-v1:OpenedX+DemoX+DemoCourse")
EDX_VIDEO_ID = os.environ.get("OVS_EDX_VIDEO_ID", "eca9f007-8cfb-4df2-a5eb-e67d07cad7d8")
DISPLAY = os.environ.get("OVS_BLOCK_NAME", "OVS Real Transcode Test")

# Offer HLS in the web player for all courses (idempotent).
flag = HLSPlaybackEnabledFlag.current()
if not (flag.enabled and getattr(flag, "enabled_for_all_courses", False)):
    HLSPlaybackEnabledFlag.objects.create(enabled=True, enabled_for_all_courses=True)
    print("enabled HLSPlaybackEnabledFlag")
else:
    print("HLSPlaybackEnabledFlag already enabled")

store = modulestore()
course_key = CourseKey.from_string(COURSE)
user = get_user_model().objects.get(username="admin")

# Remove any stray prior copies of our block (e.g. one placed at the course root).
for old in store.get_items(course_key, qualifier={"category": "video"}):
    if old.display_name == DISPLAY:
        print("deleting prior block:", str(old.location))
        store.delete_item(old.location, user.id)


def first_vertical(item):
    for child in item.get_children():
        if child.category == "vertical":
            return child
        found = first_vertical(child)
        if found:
            return found
    return None


parent = first_vertical(store.get_course(course_key))
block = store.create_child(user.id, parent.location, "video", fields={"display_name": DISPLAY})
block.edx_video_id = EDX_VIDEO_ID
# A new Video component ships with edX's demo YouTube id (3_yD_cEKoCk), which the player
# prefers over the edx_video_id. Clear it (and any html5 sources) so our OVS HLS/MP4 plays.
block.youtube_id_1_0 = ""
block.youtube_id_0_75 = ""
block.youtube_id_1_25 = ""
block.youtube_id_1_5 = ""
block.html5_sources = []
store.update_item(block, user.id)
store.publish(block.location, user.id)
print("PLACED under unit:", str(parent.location))
print("BLOCK:", str(block.location))

published = store.get_item(block.location)
data = published.student_view_data()
print("HLS_URL:", data.get("hls_url") or "(none)")
for profile, info in (data.get("encoded_videos") or {}).items():
    print("ENCODED:", profile, "->", info.get("url"))
