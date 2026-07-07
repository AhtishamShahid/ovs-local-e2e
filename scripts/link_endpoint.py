"""Link the 'tutor-local' EdxEndpoint to a collection so the 'Sync Videos with edX'
button works. OVS only auto-links endpoints whose base_url contains .xpro./.learn., so a
local Tutor endpoint must be linked manually.

Target selection (first match wins):
  OVS_COLLECTION_ID    -> that collection id
  OVS_COLLECTION_TITLE -> newest collection whose title contains this string
  (default)            -> most recently created collection
Optionally set OVS_EDX_COURSE to also set edx_course_id if it's blank.
"""

import os

from ui.models import Collection, CollectionEdxEndpoint, EdxEndpoint

cid = os.environ.get("OVS_COLLECTION_ID")
title = os.environ.get("OVS_COLLECTION_TITLE")
if cid:
    collection = Collection.objects.get(id=int(cid))
elif title:
    collection = Collection.objects.filter(title__icontains=title).order_by("-created_at").first()
else:
    collection = Collection.objects.order_by("-created_at").first()

print("COLLECTION:", collection.id, "|", collection.title, "| key:", collection.key)

course = os.environ.get("OVS_EDX_COURSE")
if course and not collection.edx_course_id:
    collection.edx_course_id = course
    collection.save()
    print("set edx_course_id ->", course)
print("edx_course_id:", collection.edx_course_id or "(none — set it in the ⚙️ Edit Collection dialog)")

endpoint = EdxEndpoint.objects.get(name="tutor-local")
_link, created = CollectionEdxEndpoint.objects.get_or_create(
    collection=collection, edx_endpoint=endpoint
)
print("endpoint 'tutor-local' link created:", created, "(already linked if False)")
print("Now click 'Sync Videos with edX' on this collection.")
