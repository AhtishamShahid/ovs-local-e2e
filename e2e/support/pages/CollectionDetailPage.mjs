import { installDropboxShim } from "../dropbox-shim.mjs";

export class CollectionDetailPage {
  constructor(page) {
    this.page = page;
    this.dropboxButton = page.locator(".dropbox-btn");
  }
  async addVideosViaDropbox() {
    await installDropboxShim(this.page);
    await this.dropboxButton.click(); // shim uploads + fires success()
  }
  videoCard(title) {
    return this.page.locator(".video-card").filter({ hasText: title });
  }
}
