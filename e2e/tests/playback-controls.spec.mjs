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

// row40 (captions) lives in subtitles-analytics.spec.mjs — it needs a video with a
// seeded .vtt subtitle track (the subtitledVideo fixture), not the plain fixture here.

test("row41: fullscreen control triggers the player's fullscreen request", async ({ page, playableVideo }) => {
  await openWatch(page, playableVideo); // ensures the player is mounted
  // Headless Chromium can't truly enter fullscreen. Spy on the player's requestFullscreen,
  // then fire a native DOM click on the control (the control bar auto-hides, so Playwright's
  // actionability click is unreliable) — this proves the control is wired to fullscreen.
  const requested = await page.evaluate(() => {
    const p = videojs.getAllPlayers()[0];
    let called = false;
    p.requestFullscreen = () => {
      called = true;
      return Promise.resolve();
    };
    document.querySelector("button.vjs-fullscreen-control").click();
    return called;
  });
  expect(requested).toBe(true);
});
