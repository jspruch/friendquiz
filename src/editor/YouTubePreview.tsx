import { useEffect, useRef, useState } from 'react'

export type YouTubeMeta = { title: string; duration: number }

type PlayerEvents = {
  onReady: () => void
  onStateChange: (event: { data: number }) => void
  onError: (event: { data: number }) => void
}

type Player = {
  destroy: () => void
  cueVideoById: (options: { videoId: string; startSeconds: number; endSeconds?: number }) => void
  mute: () => void
  unMute: () => void
  getVideoData: () => { title?: string }
  getDuration: () => number
  getIframe: () => HTMLIFrameElement
}

type PlayerApi = {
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

const API_URL = 'https://www.youtube.com/iframe_api'
const LOAD_ERROR = 'Nie udało się wczytać filmu. Spróbuj ponownie.'
const BLOCKED = 'Nie można odtworzyć tego filmu poza YouTube.'
const LOAD_TIMEOUT_MS = 15000
const ENDED = 0

let apiPromise: Promise<PlayerApi> | null = null

function loadApi(): Promise<PlayerApi> {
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

function cueFragment(
  player: Player,
  videoId: string,
  start: number | null,
  end: number | null,
) {
  player.cueVideoById({
    videoId,
    startSeconds: start ?? 0,
    ...(end === null ? {} : { endSeconds: end }),
  })
}

function applySound(player: Player, muted: boolean) {
  if (muted) player.mute()
  else player.unMute()
}

type Status = 'loading' | 'ready' | 'blocked' | 'failed'

type PlayerProps = {
  videoId: string
  start: number | null
  end: number | null
  muted: boolean
  onMeta: (meta: YouTubeMeta) => void
  onRetry: () => void
}

function Frame({ children, showBadge }: { children?: React.ReactNode; showBadge: boolean }) {
  return (
    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-[10px] bg-brand-dark">
      {showBadge && (
        <span className="absolute left-2.5 top-2.5 rounded-[4px] bg-[#DC2626] px-2 py-[3px] text-[11px] font-bold text-white">
          YouTube
        </span>
      )}
      {children}
    </div>
  )
}

function LivePlayer({ videoId, start, end, muted, onMeta, onRetry }: PlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const latest = useRef({ start, end, muted, onMeta, onRetry })
  const [status, setStatus] = useState<Status>('loading')

  useEffect(() => {
    latest.current = { start, end, muted, onMeta, onRetry }
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let player: Player | null = null
    const host = document.createElement('div')
    container.appendChild(host)

    function readMeta() {
      if (cancelled || !player) return
      const title = player.getVideoData().title ?? ''
      const duration = player.getDuration()
      if (title !== '' || duration > 0) latest.current.onMeta({ title, duration })
    }

    loadApi().then(
      (api) => {
        if (cancelled) return
        player = new api.Player(host, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { playsinline: 1, rel: 0 },
          events: {
            onReady: () => {
              if (cancelled || !player) return
              playerRef.current = player
              setStatus('ready')
              readMeta()
            },
            onStateChange: (event) => {
              readMeta()
              if (cancelled || !player || event.data !== ENDED) return
              const current = latest.current
              cueFragment(player, videoId, current.start, current.end)
              applySound(player, current.muted)
            },
            onError: (event) => {
              if (cancelled) return
              setStatus(event.data === 101 || event.data === 150 ? 'blocked' : 'failed')
            },
          },
        })
        let loads = 0
        player.getIframe().addEventListener('load', () => {
          loads += 1
          if (loads > 1 && !cancelled) latest.current.onRetry()
        })
      },
      () => {
        if (!cancelled) setStatus('failed')
      },
    )

    return () => {
      cancelled = true
      playerRef.current = null
      try {
        player?.destroy()
      } catch {
        player = null
      }
      container.replaceChildren()
    }
  }, [videoId])

  useEffect(() => {
    const player = playerRef.current
    if (status !== 'ready' || !player) return
    cueFragment(player, videoId, start, end)
  }, [status, videoId, start, end])

  useEffect(() => {
    const player = playerRef.current
    if (status !== 'ready' || !player) return
    applySound(player, muted)
  }, [status, muted])

  const message = status === 'blocked' ? BLOCKED : status === 'failed' ? LOAD_ERROR : null

  return (
    <Frame showBadge={status === 'loading'}>
      <div ref={containerRef} className="absolute inset-0 [&_iframe]:size-full" />
      {message && (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-brand-dark px-4 text-center text-[13px] text-white"
        >
          <span>{message}</span>
          {status === 'failed' && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-10 cursor-pointer rounded-[8px] border-0 bg-white px-3.5 text-[13px] font-semibold text-brand-dark"
            >
              Spróbuj ponownie
            </button>
          )}
        </div>
      )}
    </Frame>
  )
}

export function YouTubePreview({
  videoId,
  start,
  end,
  muted,
  onMeta,
}: {
  videoId: string | null
  start: number | null
  end: number | null
  muted: boolean
  onMeta: (meta: YouTubeMeta) => void
}) {
  const [attempt, setAttempt] = useState(0)

  if (videoId === null) {
    return (
      <Frame showBadge>
        <div className="flex size-12 items-center justify-center rounded-full bg-white">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5v14l11-7z" fill="#1E1B4B" />
          </svg>
        </div>
      </Frame>
    )
  }

  return (
    <LivePlayer
      key={`${videoId}:${attempt}`}
      videoId={videoId}
      start={start}
      end={end}
      muted={muted}
      onMeta={onMeta}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  )
}
