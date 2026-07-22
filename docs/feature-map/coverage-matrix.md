# OVS UI Coverage Matrix

Backlog + traceability record. One row per discrete UI feature.

**UI-testable?** — `yes` (pure UI clicks), `hybrid` (UI + direct API), `no` (not practical via browser).
**Test status** — empty until a spec covers it; then `<spec-file>::<test name>`.

| Area | Route / Component | User action | Expected result | Required role | UI-testable? | Priority | Test status |
|------|-------------------|-------------|-----------------|---------------|--------------|----------|-------------|
| Admin | CollectionListPage (`/collections`) | View "My Collections" list | List of owned/administered collections shown, each linking to its detail page | any logged-in user | yes | P2 | |
| Admin | CollectionListPage search input | Type a query into "Search collections..." | URL gets `?search=` param; list re-fetches and filters to matching collections | any logged-in user | yes | P3 | |
| Admin | CollectionListPage `Paginator` | Click next/prev page controls | Collection list advances/retreats to the requested page | any logged-in user | yes | P3 | |
| Admin | CollectionListPage `.create-collection-button` | Click "Create New Collection", fill title, submit | New collection appears in list; toast "Collection created" | superuser (`is_app_admin`) | yes | P1 | |
| Admin | CollectionFormDialog `#collection-title` | Submit new-collection form with title left blank | Inline validation error on title field; dialog stays open, no POST sent | superuser (`is_app_admin`) | yes | P2 | |
| Admin | CollectionDetailPage `#edit-collection-button` | Click gear icon to open edit dialog | `CollectionFormDialog` opens pre-filled with existing title/description/permissions | admin of collection | yes | P1 | |
| Admin | CollectionFormDialog (edit mode) | Change view permission radio (Only owner / Moira Lists / MIT Touchstone) and save | Permission saved; toast "Changes saved" | admin of collection | yes | P2 | |
| Admin | CollectionFormDialog (edit mode) | Change admin permission radio (Only owner / Moira Lists) and save | Admin permission saved; toast "Changes saved" | admin of collection | yes | P2 | |
| Admin | CollectionFormDialog owner `<select>` | Reassign collection owner from dropdown and save | Owner updated on collection; toast "Changes saved" | admin of collection | yes | P3 | |
| Admin | CollectionFormDialog `#edx-course-id` | Set/edit edX Course ID field and save | `edx_course_id` saved on collection; "Sync Videos with edX" button becomes available | superuser or edX course admin | yes | P3 | |
| Admin | CollectionDetailPage `.dropbox-btn` | Click "Add Videos from Dropbox", pick file(s) in chooser | Video(s) appear in collection, typically in processing status | admin of collection | hybrid | P1 | |
| Admin | CollectionDetailPage `.sync-edx-btn` | Click "Sync Videos with edX" | Toast "Videos are being synced with edX..."; edX sync task triggered | admin of collection + edx_course_id set | hybrid | P3 | |
| Admin | CollectionDetailPage `.sync-edx-btn` | Click "Sync Videos with edX" when sync request fails | Error toast with server message or "Failed to sync videos with edX" | admin of collection + edx_course_id set | hybrid | P3 | |
| Admin | CollectionDetailPage / VideoCard replace control | Choose replacement file via Dropbox for an existing video | Toast "Video replacement has started..."; collection refreshed | admin of collection | hybrid | P3 | |
| Admin | CollectionDetailPage / VideoCard replace control | Replacement request fails | Toast "Failed to start video replacement. Please try again." | admin of collection | hybrid | P3 | |
| Admin | EditVideoFormDialog `#video-title` | Edit video title/description/CTA link and save | Video updated; toast "Changes saved" | admin of collection | yes | P1 | |
| Admin | EditVideoFormDialog thumbnail control | Upload a JPEG/PNG thumbnail and save | Thumbnail preview shown, uploaded, then video saved with toast "Changes saved" | admin of collection | yes | P2 | |
| Admin | EditVideoFormDialog thumbnail control | Select an oversized or non-JPEG/PNG file | Inline error shown ("Only JPEG and PNG..." or size-limit message); file rejected, no upload attempted | admin of collection | yes | P3 | |
| Admin | EditVideoFormDialog permission radios | Override video view permissions independently of collection and save | Video-level permission saved; toast "Changes saved" | admin of collection | yes | P2 | |
| Admin | DeleteVideoDialog `#delete-video-dialog` | Click delete icon on a video, confirm "Yes, Delete" | Video removed; toast `Video "<title>" was deleted.`; collection/list updated | admin of collection | yes | P1 | |
| Admin | VideoSubtitleCard upload control | Upload a `.vtt`/`.srt` subtitles file | Subtitle appears in list for the video | admin of collection | yes | P2 | |
| Admin | VideoSubtitleCard delete icon / DeleteSubtitlesDialog | Click delete on a subtitle, confirm "Yes, Delete" | Subtitle removed; toast "Subtitles file deleted"; video refreshed | admin of collection | yes | P3 | |
| Viewer | VideoCard `.video-card` `<h2><a title=...>` link | Click a video card's title/thumbnail link | Navigates to `VideoDetailPage` watch page; `VideoPlayer` mounts | viewer with view access | yes | P1 | |
| Viewer | VideoDetailPage (processing video) | Open watch page for a video still transcoding | "Video is processing, check back later" message shown; no player mounted | viewer with view access | yes | P3 | |
| Viewer | VideoDetailPage (errored video) | Open watch page for a video with a transcode error | "Something went wrong :(" message shown; no player mounted | viewer with view access | yes | P3 | |
| Viewer | VideoPlayer (Video.js) play/pause | Click play toggle (or hotkey space); wait for playing state | Player reports playing (readyState/timeupdate); GA "play" event fires | viewer with view access | yes | P2 | |
| Viewer | VideoPlayer progress/seek control | Drag or click the seek bar to a new position | `currentTime` jumps to the clicked position; GA "seeked" event fires | viewer with view access | yes | P2 | |
| Viewer | VideoPlayer volume panel | Adjust volume slider or mute toggle | Player volume/mute state changes | viewer with view access | yes | P3 | |
| Viewer | VideoPlayer playback-rate menu | Select a non-default rate (e.g. 1.5x) | Playback continues at the selected rate | viewer with view access | yes | P3 | |
| Viewer | VideoPlayer quality selector | Open selector; switch to a specific HLS rendition | Source/rendition changes; playback continues without reload from start | viewer with view access | yes | P3 | |
| Viewer | VideoPlayer captions ("subsCapsButton") | Toggle captions on/off; pick a subtitle language | Caption track displays/hides; correct language track selected | viewer with view access | yes | P2 | |
| Viewer | VideoPlayer fullscreen toggle | Click fullscreen control | Player container enters/exits fullscreen | viewer with view access | yes | P3 | |
| Viewer | VideoPlayer multi-angle `camera-box` thumbnails | Click a camera-angle thumbnail on a multiangle video | Video crops to selected corner; GA "changeCameraView" event fires; thumbnail shows selected state | viewer with view access (multiangle video required) | yes | P3 | |
| Viewer | VideoPlayer annotations plugin (`VIDEOJS_ANNOTATIONS` flag) | Add a time-anchored annotation/comment on the player | Annotation is created and shown at that timestamp | signed-in viewer (feature-flagged) | hybrid | P3 | |
| Viewer | VideoDetailPage "Share" button / VideoCard "Share" menu item | Click "Share" to open `ShareVideoDialog` | Dialog opens showing read-only "Video URL" field pre-filled with the correct watch-page URL | viewer with view access | yes | P2 | |
| Viewer | ShareVideoDialog "Embed HTML" textarea | Open share dialog; inspect embed code | Read-only textarea contains an `<iframe>` snippet pointed at the video's embed URL | viewer with view access | yes | P2 | |
| Viewer | ShareVideoDialog "Start at" checkbox | Check "Start at ⟨mm:ss⟩" | Video URL and embed iframe `src` both gain a `?start=<seconds>` query param matching current playback time | viewer with view access | yes | P3 | |
| Viewer | VideoPlayer deep-linked start time | Open a video URL containing `?start=<seconds>` | Player seeks to that time once metadata loads, instead of starting at 0 | viewer with view access | yes | P2 | |
| Viewer | VideoSubtitleCard `.download-link` | Click the download icon next to a subtitle track | Subtitle file (`.vtt`/`.srt`) downloads (bytes > 0) | viewer with view access | yes | P2 | |
| Viewer | VideoDetailPage "Show/Hide Analytics" button | Click to toggle the analytics overlay | `VideoAnalyticsOverlay` renders on top of the player with per-video analytics data | admin of collection (`is_video_admin`) | yes | P2 | |
| Viewer | VideoAnalyticsOverlay timeline click | Click a point on the analytics timeline | Underlying `VideoPlayer` seeks to the corresponding time (`setVideoTime`) | admin of collection (`is_video_admin`) | yes | P3 | |
| Viewer | VideoAnalyticsOverlay error state | Trigger an analytics fetch failure; click "try again" | Error indicator with "try again" control shown; clicking it re-dispatches the analytics fetch | admin of collection (`is_video_admin`) | hybrid | P3 | |
| Embed | VideoEmbedPage `/videos/<key>/embed/` (ready video) | Load embed URL directly (e.g. inside an `<iframe>`) | Standalone player renders with no toolbar/drawer/footer chrome; response is not blocked by X-Frame-Options | public video, or viewer with view access | yes | P2 | |
| Embed | VideoEmbedPage `/videos/<key>/embed/` (processing video) | Load embed URL for a video still transcoding | "Video processing... Please try again later." message shown; no player mounted | public video, or viewer with view access | yes | P3 | |
| Embed | VideoEmbedPage `/videos/<key>/embed/` (errored video) | Load embed URL for a video with a transcode error | "Error / Sorry, this video has an error." message shown; no player mounted | public video, or viewer with view access | yes | P3 | |
| Embed | VideoEmbed route (private video, anonymous) | Load embed URL for a private video while logged out | Redirected to the login page instead of the embed player rendering | anonymous user (private video) | yes | P3 | |
| Embed | TechTVEmbed `/embeds/<ttv_id>/` | Load legacy TechTV embed URL for a migrated video | Same embed player renders, resolved via the legacy numeric TechTV ID instead of the UUID key | public video, or viewer with view access | yes | P3 | |
| Embed | TechTVDetail `/videos/<ttv_id>` (legacy) | Load legacy TechTV numeric detail URL | Same watch page renders (`VideoDetailPage`) for the video mapped to that TechTV ID | viewer with view access | yes | P3 | |
| Public | HelpPage `/help/` | Open help page | `FAQ` accordion renders under standard site chrome (toolbar/drawer/footer) | any (including anonymous) | yes | P3 | |
| Public | FAQ accordion question row | Click a question's show/hide row | Answer expands/collapses (chevron/expand icon toggles); `FAQVisibility` Redux entry flips for that question | any (including anonymous) | yes | P3 | |
| Public | FAQ "Terms of Service" link | Click the Terms of Service link below the FAQ sections | Navigates to `/terms/` | any (including anonymous) | yes | P3 | |
| Public | TermsPage `/terms/` | Open terms of service page | Static Terms of Use text renders under standard site chrome | any (including anonymous) | yes | P3 | |
| Public | Footer links (`#footer`) | Click "MIT Open Learning", "ODL Video Services Terms of Service", "Contact Us", or "Accessibility" | Each link navigates/opens the correct internal (`/terms/`) or external (new-tab) target | any (including anonymous) | yes | P3 | |
| Public | Drawer "Help" nav item | Click "Help" in the slide-out nav drawer | Navigates to `/help/` | any (including anonymous) | yes | P3 | |
| Public | Drawer "Log out" nav item (chrome only) | Click "Log out" in the slide-out nav drawer while signed in | Link points to `/logout/` (actual logout request/redirect flow covered in Task 5 — Auth) | signed-in user | yes | P3 | |
