export const FAKE_YOUTUBE_SCRIPT = `
(() => {
  class Player {
    constructor(element, options) {
      this.options = options
      this.time = 0
      this.end = null
      this.state = -1
      this.last = performance.now()
      this.frame = document.createElement('iframe')
      this.frame.title = 'YouTube video player'
      element.replaceWith(this.frame)
      this.timer = setInterval(() => this.tick(), 50)
      setTimeout(() => this.options.events.onReady(), 60)
    }
    emit(state) {
      this.state = state
      this.options.events.onStateChange({ data: state })
    }
    tick() {
      const now = performance.now()
      const passed = (now - this.last) / 1000
      this.last = now
      if (this.state !== 1) return
      this.time += passed
      if (this.end !== null && this.time >= this.end) this.emit(0)
      else if (this.time >= 200) this.emit(0)
    }
    begin(fragment, kind) {
      this.time = fragment.startSeconds
      this.end = fragment.endSeconds ?? null
      if (kind === 'cue') {
        setTimeout(() => this.emit(5), 30)
      } else {
        setTimeout(() => this.emit(3), 30)
        setTimeout(() => this.emit(1), 120)
      }
    }
    cueVideoById(fragment) { this.begin(fragment, 'cue') }
    loadVideoById(fragment) { this.begin(fragment, 'load') }
    playVideo() { if (this.state === 2 || this.state === 5) this.emit(1) }
    pauseVideo() { if (this.state === 1 || this.state === 3) this.emit(2) }
    seekTo(seconds) { this.time = seconds }
    setVolume() {}
    mute() {}
    unMute() {}
    getVideoData() { return { title: 'Film testowy' } }
    getDuration() { return 200 }
    getCurrentTime() { return this.time }
    getPlayerState() { return this.state }
    getIframe() { return this.frame }
    destroy() { clearInterval(this.timer) }
  }
  window.YT = { Player }
  if (typeof window.onYouTubeIframeAPIReady === 'function') window.onYouTubeIframeAPIReady()
})()
`
