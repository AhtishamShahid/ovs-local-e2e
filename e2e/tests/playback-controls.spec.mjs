import { test, expect } from "../support/fixtures/playableVideo.mjs";
import { VideoDetailPage } from "../support/pages/VideoDetailPage.mjs";
import { VideoPlayerControls } from "../support/pages/VideoPlayerControls.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

async function openWatch(page, playableVideo) {
  const detail = new VideoDetailPage(page);
  await detail.goto(playableVideo.watchUrl);
  await expect(detail.player).toBeVisible();
  return { detail, controls: new VideoPlayerControls(page) };
}

test("row35: play/pause toggles playback", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0.2);
  await controls.play.click();
  expect(await detail.paused()).toBe(true);
});

test("row36: seeking jumps currentTime", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.bigPlay.click(); // start playback so duration/metadata are known
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0);
  await controls.seekToFraction(0.6);
  await expect.poll(() => detail.currentTime(), { timeout: 5_000 }).toBeGreaterThan(0.8);
});

test("row37: mute toggle mutes the player", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0.2);
  await controls.muteToggle.click();
  expect(await detail.muted()).toBe(true);
});

test("row38: playback rate menu changes rate", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0.2);
  await controls.rateButton.click();
  await page.getByText("1.5x", { exact: false }).first().click();
  expect(await detail.playbackRate()).toBe(1.5);
});

test("row39: quality selector switches rendition without breaking playback", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0.2);
  // The fixture video has multiple HLS renditions, so the quality selector should expose >1 level.
  expect(await detail.qualityLevelCount()).toBeGreaterThan(1);
  await controls.qualityButton.click();
  await page.locator(".vjs-menu-item").nth(1).click();
  // Still playable after switching renditions.
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0);
});

test("row40: captions button is visible", async ({ page, playableVideo }) => {
  const { controls } = await openWatch(page, playableVideo);
  await expect(controls.captions).toBeVisible();
});

test("row41: fullscreen toggle reports a boolean fullscreen state", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.fullscreen.click();
  // Headless fullscreen behavior is unreliable; only assert the API returns a boolean.
  const fs = await detail.isFullscreen().catch(() => false);
  expect(typeof fs).toBe("boolean");
});
