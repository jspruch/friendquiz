export type PlayerEvents = {
  onReady: () => void
  onStateChange: (event: { data: number }) => void
  onError: (event: { data: number }) => void
}

export type FragmentOptions = { videoId: string; startSeconds: number; endSeconds?: number }

export type Player = {
  destroy: () => void
  cueVideoById: (options: FragmentOptions) => void
  loadVideoById: (options: FragmentOptions) => void
  playVideo: () => void
  pauseVideo: () => void
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
  setVolume: (volume: number) => void
  mute: () => void
  unMute: () => void
  getVideoData: () => { title?: string }
  getDuration: () => number
  getCurrentTime: () => number
  getPlayerState: () => number
  getIframe: () => HTMLIFrameElement
}

export type PlayerApi = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string
      width: string
      height: string
      playerVars: Record<string, number>
      events: PlayerEvents
    },
  ) => Player
}

type ApiWindow = Window & { YT?: PlayerApi; onYouTubeIframeAPIReady?: () => void }

export const PlayerState = { ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 } as const
export const EMBED_BLOCKED_ERRORS: readonly number[] = [101, 150]

const API_URL = 'https://www.youtube.com/iframe_api'
const LOAD_TIMEOUT_MS = 15000

let apiPromise: Promise<PlayerApi> | null = null

export function loadApi(): Promise<PlayerApi> {
  const win = window as ApiWindow
  if (win.YT?.Player) return Promise.resolve(win.YT)
  if (apiPromise) return apiPromise
  apiPromise = new Promise<PlayerApi>((resolve, reject) => {
    const previous = win.onYouTubeIframeAPIReady
    const script = document.createElement('script')
    script.src = API_URL
    script.async = true
    const giveUp = () => {
      clearTimeout(timer)
      script.remove()
      win.onYouTubeIframeAPIReady = previous
      apiPromise = null
      reject(new Error('youtube api failed to load'))
    }
    const timer = setTimeout(giveUp, LOAD_TIMEOUT_MS)
    win.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer)
      previous?.()
      if (win.YT) resolve(win.YT)
    }
    script.onerror = giveUp
    document.head.appendChild(script)
  })
  return apiPromise
}

export function cueFragment(
  player: Player,
  videoId: string,
  start: number | null,
  end: number | null,
) {
  player.cueVideoById(fragmentOptions(videoId, start, end))
}

export function loadFragment(
  player: Player,
  videoId: string,
  start: number | null,
  end: number | null,
) {
  player.loadVideoById(fragmentOptions(videoId, start, end))
}

export function fragmentOptions(
  videoId: string,
  start: number | null,
  end: number | null,
): FragmentOptions {
  return {
    videoId,
    startSeconds: start ?? 0,
    ...(end === null ? {} : { endSeconds: end }),
  }
}

export function applySound(player: Player, muted: boolean) {
  if (muted) player.mute()
  else player.unMute()
}
