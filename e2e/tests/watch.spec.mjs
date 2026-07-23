import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { createCollectionAndUpload, waitForPlayer } from "../support/seed.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

test("row32: opening a COMPLETE video mounts the player", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await expect(detail.player).toBeVisible();
  await expect(detail.title).toBeVisible();
});

test("row33: a still-transcoding video shows the processing message", async ({ page }) => {
  // Upload, then open the watch page immediately — before the beat marks it COMPLETE.
  const { watchUrl } = await createCollectionAndUpload(page);
  await page.goto(watchUrl);
  await expect(page.getByText("Video is processing, check back later")).toBeVisible();
  await expect(page.locator(".video-js")).toHaveCount(0);
});

test("row34: an errored video shows the error message", async ({ page }) => {
  test.setTimeout(180_000);
  // Upload non-decodable bytes so fake-mediaconvert's ffmpeg fails -> transcode ERROR.
  const { watchUrl } = await createCollectionAndUpload(page, { corrupt: true });
  // Reload until the watch page reflects the errored state (beat updates status ~10s).
  await expect
    .poll(async () => {
      await page.goto(watchUrl);
      return page.getByText("Something went wrong").count();
    }, { timeout: 150_000, intervals: [3000, 5000, 5000] })
    .toBeGreaterThan(0);
  await expect(page.locator(".video-js")).toHaveCount(0);
});
