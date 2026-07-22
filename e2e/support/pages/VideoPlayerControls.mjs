export class VideoPlayerControls {
  constructor(page) {
    this.page = page;
    this.bigPlay = page.locator(".vjs-big-play-button");
    this.play = page.locator(".vjs-play-control");
    this.progress = page.locator(".vjs-progress-control");
    this.volumePanel = page.locator(".vjs-volume-panel");
    this.muteToggle = page.locator(".vjs-mute-control");
    this.rateButton = page.locator(".vjs-playback-rate");
    this.qualityButton = page.locator(".vjs-quality-selector, .vjs-http-source-selector");
    this.captions = page.locator(".vjs-subs-caps-button");
    this.fullscreen = page.locator(".vjs-fullscreen-control");
  }
  cameraBox(corner) { return this.page.locator(`#${corner}.camera-box`); }
  async seekToFraction(fraction) {
    const box = await this.progress.boundingBox();
    await this.page.mouse.click(box.x + box.width * fraction, box.y + box.height / 2);
  }
}
