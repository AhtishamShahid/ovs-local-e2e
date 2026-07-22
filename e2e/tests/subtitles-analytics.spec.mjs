import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

test("row49: analytics button toggles the overlay container", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  // The overlay container (VideoDetailPage.renderAnalyticsOverlay) is rendered only
  // when the toggle is on. We verify the button toggles the container; asserting the
  // inner analytics *data* renders would need a stubbed analytics endpoint (see row50/51).
  await expect(page.locator(".analytics-overlay-container")).toHaveCount(0);
  await detail.analyticsButton.click(); // superuser is is_video_admin
  await expect(page.locator(".analytics-overlay-container")).toBeVisible();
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
