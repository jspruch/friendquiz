import { vi } from 'vitest'
import { PlayerState, type FragmentOptions, type PlayerEvents } from './player'

type Pending = 'cue' | 'load' | 'play' | 'pause' | null

type Options = {
  videoId: string
  playerVars: Record<string, number>
  events: PlayerEvents
}

type Win = typeof globalThis & { YT?: unknown; onYouTubeIframeAPIReady?: () => void }

const VIDEO_TITLE = 'Tytuł filmu'

export class FakePlayer {
  static instances: FakePlayer[] = []
  events: PlayerEvents
  options: Options
  time = 0
  duration = 200
  state = -1
  pending: Pending = null
  queue: number[] = []
  start = 0
  frame = document.createElement('iframe')
  destroy = vi.fn()
  cueVideoById = vi.fn((options: FragmentOptions) => this.begin('cue', options))
  loadVideoById = vi.fn((options: FragmentOptions) => this.begin('load', options))
  playVideo = vi.fn(() => this.play())
  pauseVideo = vi.fn(() => this.pause())
  seekTo = vi.fn()
  setVolume = vi.fn()
  mute = vi.fn()
  unMute = vi.fn()
  getVideoData = () => ({ title: VIDEO_TITLE })
  getDuration = () => this.duration
  getCurrentTime = () => this.time
  getPlayerState = () => this.state
  getIframe = () => this.frame

  constructor(element: HTMLElement, options: Options) {
    this.options = options
    this.events = options.events
    this.frame.title = 'YouTube video player'
    element.replaceWith(this.frame)
    FakePlayer.instances.push(this)
  }

  static install() {
    FakePlayer.instances = []
    ;(window as Win).YT = { Player: FakePlayer }
    return FakePlayer.film({ width: 200, height: 113 })
  }

  static uninstall() {
    delete (window as Win).YT
    FakePlayer.instances = []
    vi.unstubAllGlobals()
  }

  static film(answer: { width: number; height: number; title?: string } | 'error' | 'never') {
    const fetchMock = vi.fn((_url: string, init?: { signal?: AbortSignal }) => {
      if (answer === 'error') return Promise.reject(new TypeError('Failed to fetch'))
      if (answer === 'never') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ title: VIDEO_TITLE, ...answer }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  private begin(kind: 'cue' | 'load', options: FragmentOptions) {
    this.start = options.startSeconds
    this.pending = kind
    if (kind === 'cue') this.queue = [...(this.state === PlayerState.ended ? [PlayerState.ended] : []), PlayerState.cued]
    else this.queue = [PlayerState.buffering, PlayerState.playing]
  }

  private play() {
    if (this.pending === 'cue' || this.pending === 'load') return
    if (this.state === PlayerState.playing || this.state === PlayerState.buffering) return
    this.pending = 'play'
    this.queue = [PlayerState.buffering, PlayerState.playing]
  }

  private pause() {
    if (this.pending === 'cue') return
    if (this.pending === 'load') {
      this.queue = [PlayerState.buffering, PlayerState.paused]
      return
    }
    if (this.state !== PlayerState.playing && this.state !== PlayerState.buffering) return
    this.pending = 'pause'
    this.queue = [PlayerState.paused]
  }

  settle() {
    const loaded = this.pending === 'cue' || this.pending === 'load'
    const states = this.queue
    this.queue = []
    this.pending = null
    if (loaded) {
      this.time = this.start
      this.frame.title = VIDEO_TITLE
    }
    for (const state of states) this.emit(state)
  }

  emit(state: number) {
    this.state = state
    this.events.onStateChange({ data: state })
  }
}
