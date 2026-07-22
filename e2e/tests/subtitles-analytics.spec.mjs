import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

test("row49: analytics overlay toggles on for a video admin", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await detail.analyticsButton.click(); // superuser is is_video_admin
  // Tolerant selector: exact overlay class unconfirmed against the live DOM.
  const overlay = page.locator("[class*=analytics], .video-analytics-overlay").first();
  await expect(overlay).toBeVisible();
});

// row48: subtitle download requires a .vtt uploaded to the fixture video first (via the
// VideoSubtitleCard upload control on the collection detail page) — controller/live seeding.
test.fixme(
  "row48: subtitle download link downloads a file",
  async () => {},
);

// row50: seeking via the analytics overlay timeline builds on row49's overlay; needs the
// overlay's real DOM/selectors confirmed live before a timeline-click assertion is reliable.
test.fixme(
  "row50: clicking the analytics overlay timeline seeks the player",
  async () => {},
);

// row51: forcing an analytics-fetch failure needs a route.abort stub against the real
// analytics API path, confirmed live, to assert the 'try again' control appears.
test.fixme(
  "row51: a failed analytics fetch shows a 'try again' control",
  async () => {},
);
