import { useCallback, useEffect, useRef, useState } from 'react'
import { formatTime } from '@/editor/youtube'
import {
  EMBED_BLOCKED_ERRORS,
  PlayerState,
  applySound,
  cueFragment,
  loadApi,
  loadFragment,
  type Player,
} from '@/youtube/player'
import { fetchFilmRatio } from '@/youtube/oembed'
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

const STOP_CHECK_MS = 20
const MEASURE_EVERY = 5
const EARLY_STOP = 0.03
const STAGE_HEIGHT = 488
const FRAME_WIDTH = 960
const DEFAULT_RATIO = 16 / 9
const RATIO_TIMEOUT_MS = 2000
const HIDDEN_MARGIN = 120 / 540
const READY_TIMEOUT_MS = 15000
const FAILED = 'Nie udało się odtworzyć filmu.'
const FRAME_TITLE = 'Film'

function nameFrame(container: HTMLElement) {
  const frame = container.querySelector('iframe')
  if (frame && frame.title !== FRAME_TITLE) frame.title = FRAME_TITLE
}

function PlayIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5v14l11-7z" fill={color} />
    </svg>
  )
}

function NoteIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"
        fill="#1E1B4B"
      />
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
  const handledPlaying = useRef(false)
  const statusRef = useRef<ClipState['status']>('loading')
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<ClipState['status']>('loading')
  const update = useCallback((next: ClipState['status']) => {
    statusRef.current = next
    setStatus(next)
  }, [])
  const [elapsed, setElapsed] = useState(0)
  const [duration, setDuration] = useState<number | null>(null)
  const [shape, setShape] = useState<{ videoId: string; ratio: number } | null>(null)
  const latest = useRef({ clip, playing, volume, onState })
  const shaped = shape?.videoId === clip.videoId
  const ratio = shaped ? shape.ratio : DEFAULT_RATIO

  useEffect(() => {
    latest.current = { clip, playing, volume, onState }
  })

  const start = clip.start ?? 0
  const limit =
    clip.end !== null
      ? duration !== null
        ? Math.min(clip.end, duration)
        : clip.end
      : duration
  const length = limit !== null ? Math.max(0, limit - start) : null

  const measure = useRef<() => void>(() => {})
  useEffect(() => {
    measure.current = () => {
      const player = playerRef.current
      if (!player) return
      const total = player.getDuration()
      if (total > 0) setDuration(total)
      const { clip: current } = latest.current
      const from = current.start ?? 0
      const limit =
        current.end !== null ? (total > 0 ? Math.min(current.end, total) : current.end) : total > 0 ? total : null
      const span = limit !== null ? limit - from : null
      const seconds = Math.max(0, player.getCurrentTime() - from)
      setElapsed(span === null ? seconds : Math.min(seconds, Math.max(0, span)))
    }
  })

  useEffect(() => {
    const videoId = clip.videoId
    const controller = new AbortController()
    let done = false
    const finish = (value: number | null) => {
      if (done) return
      done = true
      clearTimeout(timer)
      setShape({ videoId, ratio: value ?? DEFAULT_RATIO })
    }
    const timer = setTimeout(() => {
      controller.abort()
      finish(null)
    }, RATIO_TIMEOUT_MS)
    void fetchFilmRatio(videoId, controller.signal).then(finish)
    return () => {
      done = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [clip.videoId])

  useEffect(() => {
    const container = hostRef.current
    if (!container || !shaped) return
    let cancelled = false
    let player: Player | null = null
    const host = document.createElement('div')
    container.appendChild(host)
    endedRef.current = false
    setReady(false)
    update('loading')
    setElapsed(0)
    setDuration(null)

    const observer = new MutationObserver(() => nameFrame(container))
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['title'],
    })
    const timer = setTimeout(() => {
      if (!cancelled && !playerRef.current) update('failed')
    }, READY_TIMEOUT_MS)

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
              clearTimeout(timer)
              nameFrame(container)
              setReady(true)
              update('ready')
              measure.current()
            },
            onStateChange: (event) => {
              if (cancelled || !player) return
              measure.current()
              if (event.data === PlayerState.playing) {
                endedRef.current = false
                update('playing')
              } else if (event.data === PlayerState.paused) {
                if (!endedRef.current) update('paused')
              } else if (event.data === PlayerState.ended) {
                if (statusRef.current !== 'playing' && statusRef.current !== 'paused') return
                endedRef.current = true
                update('ended')
              } else if (event.data === PlayerState.cued) {
                update('ready')
              }
            },
            onError: (event) => {
              if (cancelled) return
              update(EMBED_BLOCKED_ERRORS.includes(event.data) ? 'blocked' : 'failed')
            },
          },
        })
      },
      () => {
        if (!cancelled) update('failed')
      },
    )

    return () => {
      cancelled = true
      clearTimeout(timer)
      observer.disconnect()
      playerRef.current = null
      try {
        player?.destroy()
      } catch {
        player = null
      }
      container.replaceChildren()
    }
  }, [clip.videoId, shaped, update])

  const issue = useCallback(
    (play: boolean) => {
      const player = playerRef.current
      if (!player) return
      const current = latest.current.clip
      endedRef.current = false
      update('ready')
      if (play) loadFragment(player, current.videoId, current.start, current.end)
      else cueFragment(player, current.videoId, current.start, current.end)
    },
    [update],
  )

  useEffect(() => {
    if (!ready || !playerRef.current) return
    handledPlaying.current = latest.current.playing
    issue(latest.current.playing)
  }, [ready, clip.videoId, clip.start, clip.end, restarts, issue])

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
    if (handledPlaying.current === playing) return
    handledPlaying.current = playing
    if (playing) {
      if (!endedRef.current && player.getPlayerState() === PlayerState.paused) player.playVideo()
      else issue(true)
    } else {
      const state = player.getPlayerState()
      if (state === PlayerState.playing || state === PlayerState.buffering) player.pauseVideo()
    }
  }, [ready, playing, issue])

  useEffect(() => {
    if (status !== 'playing') return
    let checks = 0
    const timer = setInterval(() => {
      const player = playerRef.current
      if (!player || endedRef.current) return
      const { clip: current } = latest.current
      const from = current.start ?? 0
      const total = player.getDuration()
      const stopAt =
        current.end !== null ? (total > 0 ? Math.min(current.end, total) : current.end) : total > 0 ? total : null
      if (stopAt !== null && player.getCurrentTime() >= stopAt - EARLY_STOP) {
        endedRef.current = true
        player.pauseVideo()
        setElapsed(Math.max(0, stopAt - from))
        update('ended')
        return
      }
      checks += 1
      if (checks % MEASURE_EVERY === 0) measure.current()
    }, STOP_CHECK_MS)
    return () => clearInterval(timer)
  }, [status, update])

  useEffect(() => {
    latest.current.onState({ status, elapsed, length })
  }, [status, elapsed, length])

  const failed = status === 'blocked' || status === 'failed'
  const covered = status === 'loading' || status === 'ready' || status === 'ended'
  const shownElapsed = status === 'ended' && length !== null ? length : elapsed
  const fraction = length !== null && length > 0 ? Math.min(1, shownElapsed / length) : 0
  const hidden = clip.hideTitle
  const muted = !clip.sound || volume === 0
  const stageHeight = Math.min(STAGE_HEIGHT, FRAME_WIDTH / ratio)
  const stageWidth = stageHeight * ratio

  return (
    <div
      data-testid="clip-frame"
      className="relative h-[540px] w-[960px] flex-none overflow-hidden rounded-[16px] bg-[#0F0D2E]"
    >
      <div
        data-testid="clip-stage"
        className="absolute left-1/2 -translate-x-1/2 overflow-hidden"
        style={{
          top: `${(STAGE_HEIGHT - stageHeight) / 2}px`,
          height: `${stageHeight}px`,
          width: `${stageWidth}px`,
        }}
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
        <button
          type="button"
          aria-label="Odtwórz film"
          className="absolute top-0 left-0 w-full cursor-[inherit] bg-[#0F0D2E]"
          style={{ height: `${STAGE_HEIGHT}px` }}
        >
          <div className="absolute top-[45%] left-1/2 flex h-[96px] w-[96px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#FBBF24]">
            <PlayIcon size={36} color="#1E1B4B" />
          </div>
        </button>
      )}
      {clip.audioOnly && !covered && !failed && (
        <div
          role="img"
          aria-label="Tylko dźwięk"
          className="absolute top-0 left-0 w-full bg-[#0F0D2E]"
          style={{ height: `${STAGE_HEIGHT}px` }}
        >
          <div className="absolute top-[45%] left-1/2 flex h-[96px] w-[96px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#FBBF24]">
            <NoteIcon />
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
