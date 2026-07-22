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
  await detail.player.hover(); // reveal the auto-hidden control bar
  // Video.js menu-buttons expand on hover; click the item while the menu is open.
  await controls.rateButton.hover();
  await page.locator(".vjs-playback-rate .vjs-menu-item").filter({ hasText: "1.5x" }).first().click();
  await expect.poll(() => detail.playbackRate(), { timeout: 5_000 }).toBe(1.5);
});

test("row39: quality selector switches rendition without breaking playback", async ({ page, playableVideo }) => {
  const { detail, controls } = await openWatch(page, playableVideo);
  await controls.bigPlay.click();
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0.2);
  // The fixture video has multiple HLS renditions, so the quality selector should expose >1 level.
  expect(await detail.qualityLevelCount()).toBeGreaterThan(1);
  await detail.player.hover(); // reveal the auto-hidden control bar
  await controls.qualityButton.click();
  // Pick a concrete (non-Auto) rendition from the open menu.
  await page.locator(".vjs-menu-item:visible").first().click();
  // Still playable after switching renditions.
  await expect.poll(() => detail.currentTime(), { timeout: 15_000 }).toBeGreaterThan(0);
});

// row40: with no subtitle track, Video.js keeps the captions button in the DOM but
// vjs-hidden, so any assertion here is vacuous. Meaningful caption toggling needs a
// seeded .vtt (same precondition as row48) — deferred.
test.fixme("row40: captions toggle shows a caption track", async () => {});

// row41: headless Chromium has no real fullscreen; isFullscreen() is always a boolean
// (no code path returns otherwise), so there is no signal that can fail. Deferred until
// a real-display / API-observable fullscreen signal is available.
test.fixme("row41: fullscreen toggle enters fullscreen", async () => {});
