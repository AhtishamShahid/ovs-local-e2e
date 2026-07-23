import { mergeTests, expect } from "@playwright/test";
import { test as playable } from "../support/fixtures/playableVideo.mjs";
import { test as subtitled } from "../support/fixtures/subtitledVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { VideoPlayerControls } from "../support/pages/VideoPlayerControls.mjs";
import { ROLES } from "../support/roles.mjs";

const test = mergeTests(playable, subtitled);
test.use({ storageState: ROLES.superuser.storageState });

test("row40: a seeded subtitle exposes a caption text track", async ({ page, subtitledVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(subtitledVideo.watchUrl);
  await expect(detail.player).toBeVisible();
  // The uploaded .vtt should load as a player text track (poll — the track loads async).
  await expect
    .poll(async () => {
      const tracks = await detail.textTrackModes();
      return tracks.some((t) => t.kind === "subtitles" || t.kind === "captions");
    }, { timeout: 15_000 })
    .toBe(true);
});

test("row48: subtitle download link targets the subtitle file", async ({ page, subtitledVideo }) => {
  await page.goto(subtitledVideo.watchUrl);
  const link = page.locator(".download-link").first();
  await expect(link).toBeVisible();
  // The target is a signed S3/CloudFront URL that 403s to a bare request in the harness,
  // so verify the download control is wired to the subtitle file rather than fetching bytes.
  const href = await link.getAttribute("href");
  expect(href).toBeTruthy();
  expect(href).toMatch(/\.vtt(\?|$)|subtitle/i);
});

test("row49: analytics button toggles the overlay container", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  // The overlay container is rendered only when the toggle is on. We verify the button
  // toggles the container; asserting inner analytics data renders is rows 50/51.
  await expect(page.locator(".analytics-overlay-container")).toHaveCount(0);
  await detail.analyticsButton.click(); // superuser is is_video_admin
  await expect(page.locator(".analytics-overlay-container")).toBeVisible();
});

test("row50: clicking the analytics timeline seeks the player", async ({ page, playableVideo }) => {
  // Built-in app hook: server returns mock analytics data so the chart renders.
  await page.addInitScript(() => {
    window.ovsMockAnalytics = true;
  });
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await expect(detail.player).toBeVisible();
  // Load metadata (duration) so the chart click maps to a real time.
  await page.locator(".vjs-big-play-button").click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0);
  await detail.analyticsButton.click();
  const chart = page.locator(".chart-container").first();
  await expect(chart).toBeVisible({ timeout: 15_000 });
  // Click near the end of the timeline; setVideoTime(fraction * duration) seeks forward.
  const box = await chart.boundingBox();
  await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2);
  await expect.poll(() => detail.currentTime(), { timeout: 5_000 }).toBeGreaterThan(1.0);
});

// row51: the overlay's "try again" control only renders when videoAnalytics has BOTH
// data[key] AND error set (VideoAnalyticsOverlay.js:34 returns null when data[key] is
// missing, before the error branch at :37). The error path leaves data empty, so this
// branch is unreachable via the app's own ovsMockAnalyticsError hook — it's effectively
// dead UI in the current app. Deferred: would require an app-side reducer change.
test.fixme("row51: a failed analytics fetch shows a 'try again' control", async () => {});
