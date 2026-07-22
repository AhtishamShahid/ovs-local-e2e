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
