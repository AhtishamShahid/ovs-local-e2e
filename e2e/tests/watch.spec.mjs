import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

test("row32: opening a COMPLETE video mounts the player", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await expect(detail.player).toBeVisible();
  await expect(detail.title).toBeVisible();
});

// row33: seeding a still-processing video requires opening the watch page before the
// transcode job completes (a race against the harness's real ffmpeg pipeline) — the
// controller will decide whether a live-only seed sequence is feasible.
test.fixme(
  "row33: a still-transcoding video shows the processing message",
  async () => {},
);

// row34: seeding a genuinely errored transcode (e.g. forcing fake-mediaconvert to fail)
// is a controller/live task, not something to fake from this spec.
test.fixme(
  "row34: an errored video shows the error message",
  async () => {},
);
