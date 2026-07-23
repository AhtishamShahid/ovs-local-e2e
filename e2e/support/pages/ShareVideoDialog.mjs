export class ShareVideoDialog {
  constructor(page) {
    this.page = page;
    this.dialog = page.locator("#share-video-dialog");
    this.videoUrl = page.locator("#video-url");
    this.embedCode = page.locator("#video-embed-code");
    // NOTE: the app's Checkbox component hardcodes id="basic-checkbox" and does NOT
    // forward its `id` prop to the native input, so "#start-checkbox" matches nothing.
    // Use the visible `.mdc-checkbox` control to toggle "Start at" (see share.spec.mjs row46).
    this.startCheckbox = page.locator("#share-video-dialog .mdc-checkbox").first();
    this.openedxUrl = page.locator("#video-openedx-url");
  }
}
