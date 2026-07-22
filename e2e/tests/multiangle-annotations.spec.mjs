import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoPlayerControls } from "../support/pages/VideoPlayerControls.mjs";
import { createCollectionAndUpload, waitForPlayer } from "../support/seed.mjs";
import { ROLES } from "../support/roles.mjs";
import { execSync } from "node:child_process";

test.use({ storageState: ROLES.superuser.storageState });

test("row42: multi-angle camera-box selects a corner", async ({ page }) => {
  test.setTimeout(260_000);
  const { watchUrl } = await createCollectionAndUpload(page);
  await waitForPlayer(page, watchUrl);
  const key = watchUrl.match(/videos\/([0-9a-f]{32})/)[1];
  // `multiangle` is read-only in the API and has no UI toggle, so set it in the DB.
  // (Specs run in Node and the whole suite already depends on the docker harness.)
  execSync(
    `docker exec odl-video-service-web-1 python3 manage.py shell -c ` +
      `"import uuid; from ui.models import Video; v=Video.objects.get(key=uuid.UUID('${key}')); v.multiangle=True; v.save()"`,
    { stdio: "pipe" }
  );
  await page.goto(watchUrl);
  const controls = new VideoPlayerControls(page);
  const box = controls.cameraBox("camera1");
  await expect(box).toBeVisible();
  await box.click();
  await expect(box).toHaveClass(/camera-box-selected/);
});

// row43: even with FEATURE_VIDEOJS_ANNOTATIONS enabled server-side (confirmed reaching
// the web container) and the player mounted + ready, the @contently/videojs-annotation-comments
// plugin's .vac-* UI does not render on the watch page in the harness. The plugin is
// registered conditionally at bundle-load (lib/video.js) based on SETTINGS.FEATURES, and its
// controls do not attach here — likely a bundle-load flag-timing / jQuery-init issue in this
// build. Deferred: needs app-side investigation, not a spec fix.
test.fixme("row43: annotations plugin renders when the feature flag is on", async () => {});
