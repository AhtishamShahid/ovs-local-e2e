import { test, expect } from "@playwright/test";
import { ROLES } from "../support/roles.mjs";
import { CollectionListPage } from "../support/pages/CollectionListPage.mjs";
import { CollectionFormDialog } from "../support/pages/CollectionFormDialog.mjs";
import { CollectionDetailPage } from "../support/pages/CollectionDetailPage.mjs";

// Run this spec authenticated as the seed superuser.
test.use({ storageState: ROLES.superuser.storageState });

test("superuser creates a collection and uploads a video via the UI", async ({ page }, testInfo) => {
  // Unique per run so repeated runs don't create ambiguous duplicate-named collections.
  const title = `e2e-ui-${Date.now()}-${testInfo.workerIndex}`;

  // Create a collection through the dialog.
  const list = new CollectionListPage(page);
  await list.goto();
  await list.openCreateDialog();

  const form = new CollectionFormDialog(page);
  await form.fillTitle(title);
  await form.submitCreate();

  // Success toast confirms creation, then the new collection is reachable.
  await expect(page.getByText("Collection created")).toBeVisible();
  await list.goto();
  await list.openCollection(title);

  // Upload a video by clicking the real "Add Videos from Dropbox" button (shim).
  const detail = new CollectionDetailPage(page);
  await detail.addVideosViaDropbox();

  // The uploaded video card appears in the collection.
  await expect(detail.videoCard("e2e-clip").first()).toBeVisible({ timeout: 60_000 });
});
