export class ShareVideoDialog {
  constructor(page) {
    this.page = page;
    this.dialog = page.locator("#share-video-dialog");
    this.videoUrl = page.locator("#video-url");
    this.embedCode = page.locator("#video-embed-code");
    this.startCheckbox = page.locator("#start-checkbox");
    this.openedxUrl = page.locator("#video-openedx-url");
  }
}
