import { test, expect } from "@playwright/test";
import { ROLES } from "../support/roles.mjs";
import { CollectionListPage } from "../support/pages/CollectionListPage.mjs";
import { CollectionFormDialog } from "../support/pages/CollectionFormDialog.mjs";
import { CollectionDetailPage } from "../support/pages/CollectionDetailPage.mjs";

test.use({ storageState: ROLES.superuser.storageState });
test.setTimeout(300_000);

// GATE: proves the harness produces media that Video.js can actually decode,
// now that the Dropbox shim uploads a real clip. Everything in the Viewer plan
// (real playback assertions) depends on this passing.
test("GATE: harness media is decodable by Video.js", async ({ page }) => {
  const title = `gate-${Date.now()}`;
  const list = new CollectionListPage(page);
  await list.goto();
  await list.openCreateDialog();
  const form = new CollectionFormDialog(page);
  await form.fillTitle(title);
  await form.submitCreate();
  await expect(page.getByText("Collection created")).toBeVisible();
  await list.goto();
  await list.openCollection(title);

  const detail = new CollectionDetailPage(page);
  await detail.addVideosViaDropbox();
  const card = detail.videoCard("e2e-clip").first();
  await expect(card).toBeVisible({ timeout: 60_000 });

  // The title links to the watch page even while PROCESSING; grab the URL, then
  // reload the watch page until the player mounts (status flips to COMPLETE via beat,
  // and the detail page does not auto-refresh).
  const watchUrl = await card.getByRole("link").first().getAttribute("href");
  await expect
    .poll(
      async () => {
        await page.goto(watchUrl);
        return page.locator(".video-js").count();
      },
      { timeout: 150_000, intervals: [3000, 5000, 5000] }
    )
    .toBeGreaterThan(0);

  // Player mounted; the centered big-play button is the visible trigger
  // (the control-bar .vjs-play-control is hidden until interaction).
  await page.locator(".vjs-big-play-button").click();
  await expect
    .poll(async () => page.evaluate(() => videojs.getAllPlayers()[0].currentTime()), { timeout: 20_000 })
    .toBeGreaterThan(0.2);
});
