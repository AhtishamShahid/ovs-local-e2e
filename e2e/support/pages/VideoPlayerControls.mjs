export class VideoPlayerControls {
  constructor(page) {
    this.page = page;
    this.bigPlay = page.locator(".vjs-big-play-button");
    this.play = page.locator(".vjs-play-control");
    this.progress = page.locator(".vjs-progress-control");
    this.volumePanel = page.locator(".vjs-volume-panel");
    this.muteToggle = page.locator("button.vjs-mute-control");
    // Video.js renders both a wrapper div and a <button> with the same class;
    // target the button (and .first() for the duplicated quality plugin) so the
    // locator is strict-mode-safe.
    this.rateButton = page.locator("button.vjs-playback-rate");
    this.qualityButton = page.locator(".vjs-quality-selector, .vjs-http-source-selector").first();
    this.captions = page.locator("button.vjs-subs-caps-button");
    this.fullscreen = page.locator("button.vjs-fullscreen-control");
  }
  cameraBox(corner) { return this.page.locator(`#${corner}.camera-box`); }
  async seekToFraction(fraction) {
    const box = await this.progress.boundingBox();
    await this.page.mouse.click(box.x + box.width * fraction, box.y + box.height / 2);
  }
}
