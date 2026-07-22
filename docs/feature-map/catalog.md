# OVS UI Feature Catalog

Narrative description of every user-facing feature, grounded in the React
component tree in `odl-video-service/static/js`. One subsection per feature.

## 1. Admin / collection management

### 1.1 Collection list, search, and pagination

`CollectionListPage` (`static/js/containers/CollectionListPage.js`) renders "My Collections" as a two-line MDC list, each row linking to `CollectionDetailPage` via `makeCollectionUrl`. A free-text search input (`renderSearchInput`) filters the list by writing a `?search=` query param into the URL and re-dispatching `collectionsPagination.getPage`; a `Paginator` component advances/retreats pages using the same pagination state. On a data error the page shows `ErrorMessages.UnableToLoadData`; while loading it shows `LoadingIndicator`. This page is available to any authenticated user. The list is filtered server-side by `CollectionViewSet.get_queryset` via `Collection.objects.all_viewable` (`ui/models.py`): a user sees collections they **own**, **administer** (via an `admin_lists` KeycloakGroup), **or have view access to** (via a `view_lists` KeycloakGroup); superusers see all.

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

### 2.1 Open a video's watch page

Video cards (`VideoCard`, rendered by `VideoList` inside `CollectionDetailPage`) show a thumbnail and an `<h2><a href={videoUrl} title={video.title}>` title link (`makeVideoUrl`); clicking either navigates to `VideoDetailPage`, the individual watch page for that video. Cards for a video that is still processing or has errored show an in-progress or "Upload failed." message in place of the thumbnail/link instead, so navigation to the watch page is effectively unavailable until transcoding succeeds.

### 2.2 Core playback controls

`VideoPlayer` wraps Video.js 8, configured with a custom `controlBar` (play toggle, volume panel, progress/seek control, remaining-time display, playback-rate menu, captions button, quality selector, fullscreen toggle) and `videojs-hotkeys` for keyboard control (space to play/pause, arrow keys to seek in 5-second steps and adjust volume in 0.1 increments). Play/pause/seek/timeupdate/fullscreen/ended events are sent to Google Analytics, and the current playback position is dispatched into Redux (`videoUi.videoTime`) so other UI — the Share dialog's "Start at" checkbox and the analytics overlay — can read or seek to it.

### 2.3 Adaptive quality selection

For HLS sources, the `videojs-hls-quality-selector` / `@silvermine/videojs-quality-selector` plugins add a "qualitySelector" control to the control bar so a viewer can pick a specific rendition instead of the adaptive-bitrate default. A custom `selectPlaylist` override biases playback toward the highest-bandwidth rendition for the first 10 seconds, then favors the best rendition within the client's measured bandwidth afterward.

### 2.4 Captions / subtitles in-player toggle

`updateSubtitles()` adds a remote text track (`kind: "captions"`) for each `VideoSubtitle` associated with the video, keyed by language, and removes tracks for subtitles that have since been deleted. The "subsCapsButton" control in the control bar lets a viewer turn captions on/off and pick a language when more than one subtitle track is present.

### 2.5 Multi-angle camera switching

For a `video.multiangle` recording, a row of `camera-box` canvas thumbnails renders below the player, one per configured `CANVASES` corner. Clicking a thumbnail (`clickCamera`) crops the underlying video to that corner via CSS transforms and canvas redraw, updates the selected corner in Redux, fires a "changeCameraView" GA event, and swaps in a fullscreen-toggle handler that re-applies the crop on entering/exiting fullscreen.

### 2.6 In-player annotations

When `SETTINGS.FEATURES.VIDEOJS_ANNOTATIONS` is enabled, `VideoPlayer` initializes the `@contently/videojs-annotation-comments` plugin in annotation mode on mount, letting a signed-in viewer add time-anchored comments to the video. This capability is feature-flagged off by default; the component does not otherwise restrict it by role.

### 2.7 Share and embed a video

The "Share" button on `VideoDetailPage` (also reachable via the "Share" item in a `VideoCard`'s overflow menu) opens `ShareVideoDialog`. It shows a read-only "Video URL" field, an optional "Open edX video URL" (the video's `cloudfront_url`, only rendered when present), and a read-only "Embed HTML" textarea containing an `<iframe>` snippet pointed at the video's embed URL. A "Start at ⟨mm:ss⟩" checkbox appends a `?start=<seconds>` query parameter — taken from the player's current playback time — to both the share URL and the embed iframe's `src` when checked.

### 2.8 Deep-linked playback start time

`VideoPlayer` reads a `start` query-string parameter on mount and seeks to that time once the video's metadata has loaded (`this.currentTime(startTime)`), so a URL produced by `ShareVideoDialog`'s "Start at" checkbox resumes playback at the intended point instead of at the beginning.

### 2.9 Download a subtitle file

`VideoSubtitleCard` (rendered on `VideoDetailPage`) shows a download icon (`.download-link`) next to each subtitle track, visible to every viewer regardless of admin status, linking directly to the subtitle file's URL (`makeVideoSubtitleUrl`). Clicking it downloads the raw `.vtt`/`.srt` file; this is the only viewer-facing file download identified in the reviewed components (uploading/deleting subtitles remains admin-only and was covered in section 1.9).

### 2.10 Playback analytics overlay

A collection/video admin (`isAdmin`, derived server-side from `SETTINGS.is_video_admin`) can click "Show/Hide Analytics" on `VideoDetailPage` to toggle `VideoAnalyticsOverlay` on top of the player, which renders `AnalyticsPane` with per-video view analytics. Clicking a point on the analytics timeline calls back into `setVideoTime`, seeking the underlying `VideoPlayer` to that time; the overlay shows a loading indicator while data is fetching and an inline "try again" control if the fetch errors.

## 3. Embed + public pages

### 3.1 Standalone video embed

`VideoEmbed` (`ui/views.py`, template `ui/video_embed.html`, route `/videos/<key>/embed/`) mounts `VideoEmbedPage` (`static/js/containers/VideoEmbedPage.js`), which renders only `VideoPlayer` with `embed={true}` — no `OVSToolbar`, `Drawer`, or `Footer` chrome. The Django view is decorated `@xframe_options_exempt`, so unlike the rest of the site the embed route can legitimately be loaded inside a third-party `<iframe>` (the exact use case `ShareVideoDialog`'s "Embed HTML" snippet, covered in section 2.7, targets). Like `VideoDetail`, `VideoEmbed.get()` runs `conditional_response()`, which checks `ui_permissions.has_video_view_permission`: an anonymous viewer of a private video is redirected to login, an authenticated viewer without permission gets a 403 (`PermissionDenied`), and a permitted/public viewer gets the page. `VideoEmbedPage` shows the same processing/error placeholder messages as the watch page when the video isn't in a ready state.

### 3.2 Legacy TechTV embed and detail routes

`TechTVEmbed` and `TechTVDetail` (`ui/views.py`) subclass `VideoEmbed`/`VideoDetail` respectively, overriding only how the video is looked up — via `TechTVVideo.objects.filter(ttv_id=...)` keyed on the legacy numeric TechTV ID (route `/embeds/<ttv_id>/`, name `techtv-embed`) or `/videos/<ttv_id>` (name `techtv-detail`) — rather than by the current UUID `key`. Once the underlying `Video` is resolved, both reuse the same `VideoEmbedPage`/`VideoDetailPage` React containers and the same `conditional_response()` permission gate as their non-legacy counterparts, so old TechTV-era links keep working without a separate UI implementation. (`TechTVPrivateDetail` and `TechTVDownload` exist for the equivalent private-token and download legacy routes but fall outside this section's route list.)

### 3.3 Help page

`HelpPageView` (route `/help/`, template `ui/help.html`) renders `HelpPage` (`static/js/containers/HelpPage.js`), which wraps `FAQ` (`static/js/components/FAQ.js`) in the standard `WithDrawer` chrome (toolbar, drawer, footer — see 3.5). `FAQ` renders each section of `sectionFAQs` (`static/js/data/faqs.js` — currently "General Questions", "Automated Video Lecture Capture", "Uploading Video and Managing Collections", and "Accessibility") as a list of collapsible question rows; clicking a row's icon/text dispatches `toggleFAQVisibility`, flipping that question's entry in the `FAQVisibility` Redux map to show or hide its answer. A final entry below the FAQ sections links to `/terms/`. The page requires no authentication.

### 3.4 Terms of Service page

`TermsOfServicePageView` (route `/terms/`, template `ui/terms.html`) renders `TermsPage` (`static/js/containers/TermsPage.js`), which — also wrapped in `WithDrawer` — displays a long, static Terms of Use document (last updated January 10, 2018) covering acceptable use, video retention/storage windows, authentication via MIT Touchstone, privacy, licensing, prohibited content, and legal boilerplate. There is no interactive state beyond page load; the content is fixed JSX with a handful of outbound links (MIT copyright guidelines, YouTube ToS, Touchstone account/rules pages, `mailto:odl-video-support@mit.edu`).

### 3.5 Shared public-page chrome

`HelpPage` and `TermsPage` (and every other non-embed page) render through `WithDrawer` (`static/js/containers/WithDrawer.js`), which composes `OVSToolbar` (MIT logo linking to mit.edu, "ODL Video Services" title linking to `/`), the slide-out `Drawer` (`static/js/components/material/Drawer.js`), and `Footer` (`static/js/components/Footer.js`). The `Drawer` shows the current user's email/username (or "Not logged in"), a "My Collections" link to `/collections/`, up to 10 recently-loaded collections, a "Help" link to `/help/`, and — only when `SETTINGS.user` is set — a "Log out" link to `/logout/`; the actual login/logout request/redirect flow is out of scope here and covered by Task 5 (Auth). `Footer` renders on every page and shows the MIT logo/link, "MIT Open Learning", "ODL Video Services Terms of Service" (`/terms/`), a "Contact Us" `mailto:` link (`SETTINGS.support_email_address`), an "Accessibility" link, and a copyright line with the current year. The embed page (3.1) is the one exception that renders none of this chrome.

## 4. Auth & permissions

### 4.1 Login entry point and Keycloak redirect

`LoginView` (`ui/views.py`, route `/login/`, name `login`) is a thin wrapper around Django's `LoginView`. On `GET`, if the user is already authenticated it redirects to `?next=` (or `/` if absent) without touching Keycloak. Otherwise, since `USE_KEYCLOAK` defaults to `True`, it redirects straight to `social:begin keycloak` (`/auth/login/keycloak/`, served by `social_django.urls`) — the local Django login template/form is never rendered in the default configuration, only used as a fallback when `USE_KEYCLOAK=False`. `settings.LOGIN_URL` itself is set to `/auth/login/keycloak/` when Keycloak is enabled, so any `@login_required`-style redirect (e.g. from `redirect_to_login()` in `conditional_response()`) also lands directly on the Keycloak form.

### 4.2 Keycloak login form and group-based role sync

The actual credential entry happens on Keycloak's own hosted login page at `/auth/login/keycloak/`, with fields `#username`, `#password`, and submit button `#kc-login` (as exercised by the existing `e2e/flow.spec.mjs`). On successful authentication, Keycloak redirects back into the `social_django` OAuth2 callback, which runs the custom pipeline function `assign_user_groups` (`odl_video/pipeline.py`). It reads the `user_groups` claim from the social auth `extra_data`, lower-cases the group names, and maps them to Django flags: membership in `/admin` sets `is_superuser=True, is_staff=True`; membership in `/staff` (and not `/admin`) sets `is_staff=True, is_superuser=False`; any other group (or none) leaves the user's existing Django superuser/staff flags untouched. The write only happens (`user.save()`) if the computed flags actually differ from the current ones.

### 4.3 Logout flow (Django + Keycloak)

`LogoutView` (`ui/views.py`, route `/logout/`) logs the user out of the Django session (`django.contrib.auth.logout`) and then, if `SOCIAL_AUTH_KEYCLOAK_LOGOUT_URL` is configured, builds Keycloak's end-session URL with `post_logout_redirect_uri` (an absolute URL built from `LOGOUT_REDIRECT_URL`, default `/`) and `client_id` (`SOCIAL_AUTH_KEYCLOAK_KEY`) query params, redirecting the browser there so Keycloak's own session is also cleared before it bounces back to OVS. If no Keycloak logout URL is configured, or the user was already anonymous, it just redirects to `LOGOUT_REDIRECT_URL`. `odl_video/urls.py` also aliases `/admin/logout/` to `/logout/` so logging out of the Django admin follows the same combined flow.

### 4.4 Collection/video admin permission gating

`ui/permissions.py`'s `has_admin_permission(collection, request)` grants admin access (edit/delete/upload/sync-edX controls documented in section 1) to three groups: the collection's `owner`, any Django superuser, or any user who shares a `KeycloakGroup` with the collection's `admin_lists` M2M (checked via `has_common_lists` → `has_common_groups`). This same function backs `HasCollectionPermissions.has_object_permission` (non-`SAFE_METHODS`), `HasVideoPermissions.has_object_permission` (non-`SAFE_METHODS`, checked against `obj.collection`), `HasVideoSubtitlePermissions`, and `CanUploadToCollection`. `HasCollectionPermissions.has_permission` additionally restricts collection *creation* (`POST`) to `is_staff_or_superuser` users regardless of `KeycloakGroup` membership.

### 4.5 Video/collection view permission gating

`has_video_view_permission(video, request)` governs whether `VideoDetail`/`VideoEmbed`/`TechTVDetail`/`TechTVEmbed` render the player at all (via `conditional_response()`, section 3.1) and what `VideoViewSet`/`CollectionViewSet` list/retrieve endpoints return. Access is granted immediately if the video `is_public`, the requester is a superuser, or the requester owns the collection. If `is_private` is set, only collection admins (per 4.4) can view it — no KeycloakGroup view-list check applies. Otherwise, for safe (read) methods: an `is_logged_in_only` video (or one whose collection is `is_logged_in_only`) is viewable by any authenticated user; failing that, the video's own `view_lists` KeycloakGroup M2M (falling back to the collection's `view_lists` if the video has none set) is checked via `has_common_lists` against the requester's Keycloak groups. `VideoManager.all_viewable()` / `CollectionManager.all_viewable()` apply the equivalent filtering at the queryset level for list views, and `Video.view_lists` uses the Django `related_name` `video_view_lists` on `KeycloakGroup` — the field AGENTS.md references by that name.

### 4.6 Staff-only admin utility endpoints

`GroupsForUser`, `UsersForGroup`, and `PotentialCollectionOwners` (`ui/views.py`) are all gated by DRF's `permissions.IsAdminUser` (Django's built-in check: `is_staff` or `is_superuser`), independent of the `KeycloakGroup`-based admin/view checks used elsewhere. They back the "reassign owner" dropdown (section 1.3) and Keycloak-group lookup tooling; a regular authenticated user who is neither staff nor superuser receives a 403 from all three.

### 4.7 Test-data implications for permission coverage

Only two roles are seeded: `admin@ovs.local` (Keycloak "Admin" group → Django superuser, which also satisfies every `is_staff_or_superuser`/`IsAdminUser` check) and `user@ovs.local` (a plain regular user, no group). Because superuser bypasses every check in 4.4–4.6, most permission *tests* need `user@ovs.local` exercised twice — once with no `KeycloakGroup` membership (to hit the negative/403 paths) and once added to a `KeycloakGroup` referenced by a collection's/video's `admin_lists` or `view_lists` (to hit the positive KeycloakGroup-membership paths) — the latter requires seeding that group/membership as a test prerequisite, not just using the existing seed data as-is. Separately, **no staff user is seeded** (Keycloak "Staff" group, `is_staff=True`/`is_superuser=False`): any positive-path test of `is_staff_or_superuser`/`IsAdminUser` gating that must pass *without* superuser (e.g. confirming a staff-but-not-superuser user can create collections or hit `GroupsForUser`, but cannot do things reserved for the KeycloakGroup-admin/owner path) needs an unseeded staff user as a prerequisite before it can run.
