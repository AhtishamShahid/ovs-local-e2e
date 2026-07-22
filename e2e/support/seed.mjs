import { expect } from "@playwright/test";
import { CollectionListPage } from "./pages/CollectionListPage.mjs";
import { CollectionFormDialog } from "./pages/CollectionFormDialog.mjs";
import { CollectionDetailPage } from "./pages/CollectionDetailPage.mjs";

// Create a collection and upload one video via the real "Add Videos from Dropbox"
// button. Returns { collectionTitle, watchUrl }. Does NOT wait for transcode COMPLETE.
// Pass { corrupt: true } to upload non-decodable bytes (video ends in ERROR).
export async function createCollectionAndUpload(page, { corrupt = false } = {}) {
  const collectionTitle = `seed-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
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
  await detail.addVideosViaDropbox({ corrupt });
  const card = detail.videoCard("e2e-clip").first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  const watchUrl = await card.getByRole("link").first().getAttribute("href");
  return { collectionTitle, watchUrl };
}

// Reload the watch page until the player mounts (transcode reached COMPLETE).
export async function waitForPlayer(page, watchUrl, timeout = 200_000) {
  await expect
    .poll(async () => { await page.goto(watchUrl); return page.locator(".video-js").count(); },
      { timeout, intervals: [3000, 5000, 5000] })
    .toBeGreaterThan(0);
}

// Upload a tiny .vtt subtitle to the video via the VideoSubtitleCard control on the
// watch page (superuser only). Waits for it to appear in the subtitle list.
export async function uploadSubtitle(page, watchUrl) {
  await page.goto(watchUrl);
  const vtt = "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nHello e2e\n";
  // setInputFiles fires the input's onChange (setUploadSubtitle → POST), and the card
  // re-renders the subtitle list on success. Wait for it in place — do NOT reload, which
  // would abort the in-flight upload.
  await page
    .locator('.video-subtitle-upload input[type="file"]')
    .setInputFiles({ name: "e2e.vtt", mimeType: "text/vtt", buffer: Buffer.from(vtt) });
  await expect(page.locator(".video-subtitle-filename").first()).toBeVisible({ timeout: 30_000 });
}
