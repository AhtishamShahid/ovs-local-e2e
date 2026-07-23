import { installDropboxShim } from "../dropbox-shim.mjs";

export class CollectionDetailPage {
  constructor(page) {
    this.page = page;
    this.dropboxButton = page.locator(".dropbox-btn");
  }
  async addVideosViaDropbox(opts = {}) {
    // page.addInitScript only applies to future loads, and the real dropins.js
    // has already run on the current page — so install, then reload so the shim
    // and the dropins.js route-block take effect before we click.
    await installDropboxShim(this.page, opts);
    await this.page.reload();
    await this.dropboxButton.click(); // shim uploads + fires success()
  }
  videoCard(title) {
    return this.page.locator(".video-card").filter({ hasText: title });
  }
}
