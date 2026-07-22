import { test as base, expect } from "@playwright/test";
import { ROLES } from "../roles.mjs";
import { CollectionListPage } from "../pages/CollectionListPage.mjs";
import { CollectionFormDialog } from "../pages/CollectionFormDialog.mjs";
import { CollectionDetailPage } from "../pages/CollectionDetailPage.mjs";

export const test = base.extend({
  playableVideo: [
    async ({ browser }, use) => {
      const ctx = await browser.newContext({ storageState: ROLES.superuser.storageState });
      const page = await ctx.newPage();
      const collectionTitle = `viewer-fixture-${Date.now()}`;
      const list = new CollectionListPage(page);
      await list.goto();
      await list.openCreateDialog();
      const form = new CollectionFormDialog(page);
      await form.fillTitle(collectionTitle);
      await form.submitCreate();
      await expect(page.getByText("Collection created")).toBeVisible();
      await list.goto();
      await list.openCollection(collectionTitle);
      const detail = new CollectionDetailPage(page);
      await detail.addVideosViaDropbox();
      const card = detail.videoCard("e2e-clip").first();
      await expect(card).toBeVisible({ timeout: 60_000 });
      const watchUrl = await card.getByRole("link").first().getAttribute("href");
      // Reload the watch page until the player mounts (status COMPLETE).
      await expect
        .poll(async () => { await page.goto(watchUrl); return page.locator(".video-js").count(); },
          { timeout: 200_000, intervals: [3000, 5000, 5000] })
        .toBeGreaterThan(0);
      await page.close();
      await ctx.close();
      await use({ collectionTitle, watchUrl });
    },
    { scope: "worker", timeout: 260_000 },
  ],
});

export { expect };
