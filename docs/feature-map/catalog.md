# OVS UI Feature Catalog

Narrative description of every user-facing feature, grounded in the React
component tree in `odl-video-service/static/js`. One subsection per feature.

## 1. Admin / collection management

### 1.1 Collection list, search, and pagination

`CollectionListPage` (`static/js/containers/CollectionListPage.js`) renders "My Collections" as a two-line MDC list, each row linking to `CollectionDetailPage` via `makeCollectionUrl`. A free-text search input (`renderSearchInput`) filters the list by writing a `?search=` query param into the URL and re-dispatching `collectionsPagination.getPage`; a `Paginator` component advances/retreats pages using the same pagination state. On a data error the page shows `ErrorMessages.UnableToLoadData`; while loading it shows `LoadingIndicator`. This page is available to any authenticated user, but only shows collections the user owns or administers.

### 1.2 Create a new collection

The "Create New Collection" link (`.create-collection-button`) is rendered only when `SETTINGS.is_app_admin` is true, and opens `CollectionFormDialog` in "new" mode via `showNewCollectionDialog`. The dialog collects a required title (`#collection-title`), an optional description, and view/admin permission radios. On submit (`Create Collection` button) it POSTs to the collections list endpoint, navigates to the new collection's detail page, and shows a "Collection created" toast; validation or API errors are surfaced inline on the title/permission fields via `setCollectionFormErrors`.

### 1.3 Edit collection settings and permissions

The gear icon (`#edit-collection-button`) on `CollectionDetailPage`, visible only to `isCollectionAdmin` users, opens the same `CollectionFormDialog` pre-populated in "edit" mode. Besides title/description, the dialog exposes two permission groups — "Who can view videos?" (Only owner / Moira Lists / MIT Touchstone) and "Who can upload/edit videos?" (Only owner / Moira Lists) — plus an owner-reassignment `<select>` populated from `potentialCollectionOwners`. If the user is an edX course admin (`SETTINGS.is_app_admin || SETTINGS.is_edx_course_admin`) an additional "edx Course ID" field appears. Submitting (`Save`) PATCHes the collection and shows a "Changes saved" toast; failures set field-level validation errors instead of closing the dialog.

### 1.4 Add videos from Dropbox

Collection admins see an "Add Videos from Dropbox" button (`.dropbox-btn`, rendered by `DropboxChooser`) in the detail-page toolbar. Selecting one or more video files from the Dropbox chooser dispatches `uploadVideo.post` for the collection and immediately re-fetches the collection so the new video(s) appear in the list, typically in a processing/transcoding state. There is no explicit failure toast in this flow — a rejected/cancelled Dropbox picker simply returns without dispatching anything.

### 1.5 Sync videos with edX

When a collection has an `edx_course_id` set, `CollectionDetailPage` renders a "Sync Videos with edX" button (`.sync-edx-btn`) for collection admins. Clicking it calls `syncCollectionVideosWithEdX(collectionKey)` and shows a "Videos are being synced with edX. This may take a few minutes." toast on success, or an error toast (using the server's error message when present, otherwise "Failed to sync videos with edX") on failure. The button is absent entirely for collections without an edX course ID configured.

### 1.6 Replace a video from Dropbox

Collection admins can replace an existing video's source file via `handleReplaceVideo` in `CollectionDetailPage`, wired into `VideoList`/`VideoCard` as `onReplaceVideo` (only passed when `isAdmin` is true). On success it calls `replaceVideoFromDropbox` and shows a "Video replacement has started. You will receive an email when it is ready." toast, then refreshes the collection; on failure it shows a "Failed to start video replacement. Please try again." toast.

### 1.7 Edit video details

`EditVideoFormDialog` lets a collection admin edit a video's title, description, and an optional call-to-action link, and — when the video is not processing or errored — upload/replace its thumbnail (JPEG/PNG, size-limited by `SETTINGS.thumbnail_upload_max_size`, with inline client-side validation for type/size) and override its view permissions independently of the collection (Only you and other admins / Moira Lists / MIT Touchstone / Publicly accessible when the collection itself is public). Saving ("Save Changes") PATCHes the video, uploads the thumbnail first if one was chosen, and shows a "Changes saved" toast; a thumbnail upload failure surfaces inline under the thumbnail control without closing the dialog, while a save failure sets field-level errors instead.

### 1.8 Delete a video

`DeleteVideoDialog` asks a collection admin to confirm ("Yes, Delete") before deleting a video, showing the video's title for confirmation. On success it dispatches `videos.delete`, shows a `Video "<title>" was deleted.` toast, and either refreshes the parent collection or navigates back to the collection URL depending on which container opened the dialog.

### 1.9 Manage video subtitles

`VideoSubtitleCard` lists a video's subtitle files (filename, language) with a download link visible to all users; for collection admins it additionally shows a delete icon per subtitle and an "Add subtitles (.vtt or .srt file)" upload control. Deleting a subtitle opens `DeleteSubtitlesDialog`, which on confirmation ("Yes, Delete") deletes the subtitle record, shows a "Subtitles file deleted" toast, and refreshes the video. Uploading dispatches the upload handler passed in by the parent and (implicitly) refreshes the subtitle list on success.

## 2. Viewer / playback

## 3. Embed + public pages

## 4. Auth & permissions
