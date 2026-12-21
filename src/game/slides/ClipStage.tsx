import { useEffect, useRef, useState } from 'react'
import { formatTime } from '@/editor/youtube'
import {
  EMBED_BLOCKED_ERRORS,
  PlayerState,
  applySound,
  cueFragment,
  loadApi,
  type Player,
} from '@/youtube/player'
import type { Clip } from '../slide-types'

export type ClipState = {
  status: 'loading' | 'ready' | 'playing' | 'paused' | 'ended' | 'blocked' | 'failed'
  elapsed: number
  length: number | null
}

type ClipStageProps = {
  clip: Clip
  playing: boolean
  volume: number
  restarts: number
  onState: (state: ClipState) => void
}

const POLL_MS = 100
const EARLY_STOP = 0.2
const STAGE_HEIGHT = 488
const HIDDEN_MARGIN = 120 / 540
const FAILED = 'Nie udało się odtworzyć filmu.'

function PlayIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5v14l11-7z" fill={color} />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="#FFFFFF" />
    </svg>
  )
}

function VolumeIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 9v6h4l5 4V5L8 9z" />
      {muted ? (
        <path d="M17 9l5 6M22 9l-5 6" />
      ) : (
        <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
      )}
    </svg>
  )
}

export function ClipStage({ clip, playing, volume, restarts, onState }: ClipStageProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const endedRef = useRef(false)
  const previousRestarts = useRef(restarts)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<ClipState['status']>('loading')
  const [elapsed, setElapsed] = useState(0)
  const [duration, setDuration] = useState<number | null>(null)
  const latest = useRef({ clip, playing, volume, onState })

  useEffect(() => {
    latest.current = { clip, playing, volume, onState }
  })

  const start = clip.start ?? 0
  const length =
    clip.end !== null
      ? Math.max(0, clip.end - start)
      : duration !== null
        ? Math.max(0, duration - start)
        : null

  const measure = useRef<() => void>(() => {})
  useEffect(() => {
    measure.current = () => {
      const player = playerRef.current
      if (!player) return
      const total = player.getDuration()
      if (total > 0) setDuration(total)
      const { clip: current } = latest.current
      const from = current.start ?? 0
      const span = current.end !== null ? current.end - from : total > 0 ? total - from : null
      const seconds = Math.max(0, player.getCurrentTime() - from)
      setElapsed(span === null ? seconds : Math.min(seconds, Math.max(0, span)))
    }
  })

  useEffect(() => {
    const container = hostRef.current
    if (!container) return
    let cancelled = false
    let player: Player | null = null
    const host = document.createElement('div')
    container.appendChild(host)
    endedRef.current = false
    setReady(false)
    setStatus('loading')
    setElapsed(0)
    setDuration(null)

    loadApi().then(
      (api) => {
        if (cancelled) return
        player = new api.Player(host, {
          videoId: clip.videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            playsinline: 1,
            rel: 0,
            controls: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            disablekb: 1,
            fs: 0,
          },
          events: {
            onReady: () => {
              if (cancelled || !player) return
              playerRef.current = player
              setReady(true)
              setStatus('ready')
              measure.current()
            },
            onStateChange: (event) => {
              if (cancelled || !player) return
              measure.current()
              if (event.data === PlayerState.playing) {
                endedRef.current = false
                setStatus('playing')
              } else if (event.data === PlayerState.paused) {
                if (!endedRef.current) setStatus('paused')
              } else if (event.data === PlayerState.ended) {
                endedRef.current = true
                setStatus('ended')
              } else if (event.data === PlayerState.cued) {
                setStatus('ready')
              }
            },
            onError: (event) => {
              if (cancelled) return
              setStatus(EMBED_BLOCKED_ERRORS.includes(event.data) ? 'blocked' : 'failed')
            },
          },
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
  }, [clip.videoId])

  useEffect(() => {
    const player = playerRef.current
    if (!ready || !player) return
    cueFragment(player, clip.videoId, clip.start, clip.end)
    endedRef.current = false
  }, [ready, clip.videoId, clip.start, clip.end])

  useEffect(() => {
    const player = playerRef.current
    if (!ready || !player) return
    applySound(player, !clip.sound)
  }, [ready, clip.sound])

  useEffect(() => {
    const player = playerRef.current
    if (!ready || !player) return
    player.setVolume(volume)
  }, [ready, volume])

  useEffect(() => {
    const player = playerRef.current
    if (!ready || !player) return
    if (playing) {
      if (endedRef.current) {
        const current = latest.current.clip
        cueFragment(player, current.videoId, current.start, current.end)
        endedRef.current = false
      }
      player.playVideo()
    } else {
      const state = player.getPlayerState()
      if (state === PlayerState.playing || state === PlayerState.buffering) player.pauseVideo()
    }
  }, [ready, playing])

  useEffect(() => {
    if (previousRestarts.current === restarts) return
    previousRestarts.current = restarts
    const player = playerRef.current
    if (!ready || !player) return
    const current = latest.current.clip
    cueFragment(player, current.videoId, current.start, current.end)
    endedRef.current = false
    if (latest.current.playing) player.playVideo()
  }, [ready, restarts])

  useEffect(() => {
    if (status !== 'playing') return
    const timer = setInterval(() => {
      const player = playerRef.current
      if (!player) return
      const { clip: current } = latest.current
      const from = current.start ?? 0
      const total = player.getDuration()
      const stopAt = current.end !== null ? current.end : total > 0 ? total : null
      if (stopAt !== null && player.getCurrentTime() >= stopAt - EARLY_STOP) {
        endedRef.current = true
        player.pauseVideo()
        setElapsed(Math.max(0, stopAt - from))
        setStatus('ended')
        return
      }
      measure.current()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [status])

  useEffect(() => {
    latest.current.onState({ status, elapsed, length })
  }, [status, elapsed, length])

  const failed = status === 'blocked' || status === 'failed'
  const covered = status === 'loading' || status === 'ready' || status === 'ended'
  const shownElapsed = status === 'ended' && length !== null ? length : elapsed
  const fraction = length !== null && length > 0 ? Math.min(1, shownElapsed / length) : 0
  const hidden = clip.hideTitle
  const muted = !clip.sound || volume === 0

  return (
    <div
      data-testid="clip-frame"
      className="relative h-[540px] w-[960px] flex-none overflow-hidden rounded-[16px] bg-[#0F0D2E]"
    >
      <div
        data-testid="clip-stage"
        className="absolute top-0 left-1/2 -translate-x-1/2 overflow-hidden"
        style={{ height: `${STAGE_HEIGHT}px`, width: `${(STAGE_HEIGHT * 16) / 9}px` }}
      >
        <div
          data-testid="clip-player"
          ref={hostRef}
          className="pointer-events-none absolute left-0 w-full [&_iframe]:size-full"
          style={{
            height: hidden ? `${(1 + 2 * HIDDEN_MARGIN) * 100}%` : '100%',
            top: hidden ? `${-HIDDEN_MARGIN * 100}%` : '0%',
          }}
        />
      </div>
      {covered && !failed && (
        <div
          role="img"
          aria-label="Odtwórz film"
          className="absolute top-0 left-0 w-full bg-[#0F0D2E]"
          style={{ height: `${STAGE_HEIGHT}px` }}
        >
          <div className="absolute top-[45%] left-1/2 flex h-[96px] w-[96px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#FBBF24]">
            <PlayIcon size={36} color="#1E1B4B" />
          </div>
        </div>
      )}
      {failed && (
        <div
          role="alert"
          className="absolute top-0 left-0 flex w-full items-center justify-center bg-[#0F0D2E] px-[48px] text-center text-[24px] text-[#C7D2FE]"
          style={{ height: `${STAGE_HEIGHT}px` }}
        >
          {FAILED}
        </div>
      )}
      <div className="absolute bottom-0 left-0 flex h-[52px] w-full items-center gap-[16px] bg-[#312E81] px-[20px] text-[16px]">
        {status === 'playing' ? <PauseIcon /> : <PlayIcon size={20} color="#FFFFFF" />}
        <span className="w-[48px] flex-none tabular-nums">{formatTime(shownElapsed)}</span>
        <div className="h-[6px] flex-1 rounded-[3px] bg-[#4338CA]">
          <div
            className="h-[6px] rounded-[3px] bg-[#FBBF24]"
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
        <span className="w-[48px] flex-none text-right tabular-nums">
          {length === null ? '' : formatTime(length)}
        </span>
        <VolumeIcon muted={muted} />
      </div>
      <div className="pointer-events-none absolute inset-0 rounded-[16px] border-4 border-[#FBBF24]" />
    </div>
  )
}
