export class VideoDetailPage {
  constructor(page) {
    this.page = page;
    this.player = page.locator(".video-js");
    this.title = page.locator(".video-title");
    this.shareButton = page.locator("button.share");
    this.analyticsButton = page.locator("button.analytics");
    this.processingMessage = page.getByText("processing", { exact: false });
    this.errorMessage = page.getByText("went wrong", { exact: false });
  }
  async goto(watchUrl) { await this.page.goto(watchUrl); }
  _p(fn) { return this.page.evaluate(fn); }
  paused() { return this._p(() => videojs.getAllPlayers()[0].paused()); }
  currentTime() { return this._p(() => videojs.getAllPlayers()[0].currentTime()); }
  playbackRate() { return this._p(() => videojs.getAllPlayers()[0].playbackRate()); }
  volume() { return this._p(() => videojs.getAllPlayers()[0].volume()); }
  muted() { return this._p(() => videojs.getAllPlayers()[0].muted()); }
  currentSrc() { return this._p(() => videojs.getAllPlayers()[0].currentSrc()); }
  isFullscreen() { return this._p(() => videojs.getAllPlayers()[0].isFullscreen()); }
  qualityLevelCount() {
    return this._p(() => { const p = videojs.getAllPlayers()[0]; return p.qualityLevels ? p.qualityLevels().length : 0; });
  }
  textTrackModes() {
    return this._p(() => { const tt = videojs.getAllPlayers()[0].textTracks();
      return Array.from({ length: tt.length }, (_, i) => ({ kind: tt[i].kind, mode: tt[i].mode, lang: tt[i].language })); });
  }
  // Visible play trigger before playback is the centered big-play button.
  bigPlay() { return this.page.locator(".vjs-big-play-button"); }
}
