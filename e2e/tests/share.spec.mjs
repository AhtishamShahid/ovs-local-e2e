import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { ShareVideoDialog } from "../support/pages/ShareVideoDialog.mjs";
import { VideoPlayerControls } from "../support/pages/VideoPlayerControls.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

test("row44: Share dialog shows the correct video URL", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await detail.shareButton.click();
  const dlg = new ShareVideoDialog(page);
  await expect(dlg.dialog).toBeVisible();
  const key = playableVideo.watchUrl.match(/videos\/([0-9a-f]{32})/)[1];
  expect(await dlg.videoUrl.inputValue()).toContain(key);
});

test("row45: Embed HTML textarea contains an iframe to the embed URL", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await detail.shareButton.click();
  const dlg = new ShareVideoDialog(page);
  await expect(dlg.dialog).toBeVisible();
  const embed = await dlg.embedCode.inputValue();
  expect(embed).toContain("<iframe");
  expect(embed).toContain("/embed/");
});

test("row46: 'Start at' adds ?start= to URL and embed", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  const controls = new VideoPlayerControls(page);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(1);
  await detail.shareButton.click();
  const dlg = new ShareVideoDialog(page);
  await expect(dlg.dialog).toBeVisible();
  // MDC hides the native #start-checkbox input; click the visible .mdc-checkbox control.
  await dlg.dialog.locator(".mdc-checkbox").first().click();
  await expect.poll(() => dlg.videoUrl.inputValue(), { timeout: 5_000 }).toContain("?start=");
  expect(await dlg.embedCode.inputValue()).toContain("?start=");
});

test("row47: opening a ?start= URL seeks the player", async ({ page, playableVideo }) => {
  const detail = new VideoDetailPage(page);
  await detail.goto(`${playableVideo.watchUrl}?start=1`);
  await expect(detail.player).toBeVisible();
  const controls = new VideoPlayerControls(page);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0.9);
});
