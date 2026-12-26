import { useState } from 'react'
import type { ClipCommand } from '../session-types'
import type { Clip } from '../slide-types'
import { ClipStage, type ClipState } from './ClipStage'

type FrameSize = 'large' | 'medium' | 'small'

const FRAMES = {
  large: { scale: 1, border: '#FBBF24' },
  medium: { scale: 0.75, border: '#FBBF24' },
  small: { scale: 0.6, border: '#1E1B4B' },
}
const SIZES = Object.fromEntries(
  Object.entries(FRAMES).map(([size, { scale, border }]) => [
    size,
    { width: 960 * scale, height: 540 * scale, scale, border },
  ]),
) as Record<FrameSize, { width: number; height: number; scale: number; border: string }>

export function ImageFrame({ url, size }: { url: string; size: FrameSize }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const { width, height, border } = SIZES[size]
  return (
    <div
      className="relative flex-none overflow-hidden rounded-[16px] border-4 bg-[#312E81]"
      style={{ width, height, borderColor: border }}
    >
      {state === 'failed' ? (
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[8px] bg-[#1E1B4B] px-[16px] py-[8px] text-[18px] text-[#C7D2FE]">
          Nie udało się pokazać obrazu.
        </span>
      ) : (
        <img
          src={url}
          alt=""
          className={`absolute inset-0 h-full w-full object-contain ${state === 'loaded' ? '' : 'invisible'}`}
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
        />
      )}
    </div>
  )
}

export type ClipControl = { command: ClipCommand; onState: (state: ClipState) => void }

function StillFrame({ size, audioOnly }: { size: FrameSize; audioOnly: boolean }) {
  const { width, height, border } = SIZES[size]
  return (
    <div
      className="relative flex flex-none items-center justify-center overflow-hidden rounded-[16px] border-4 bg-[#0F0D2E] text-[24px] text-[#C7D2FE]"
      style={{ width, height, borderColor: border }}
    >
      {audioOnly ? 'dźwięk z YouTube' : 'wideo z YouTube'}
    </div>
  )
}

export function VideoFrame({
  clip,
  size,
  control,
  still = false,
}: {
  clip: Clip
  size: FrameSize
  control?: ClipControl
  still?: boolean
}) {
  const [localPlaying, setLocalPlaying] = useState(clip.autoplay)
  const [localRestarts, setLocalRestarts] = useState(0)
  const [status, setStatus] = useState<ClipState['status']>('loading')

  if (still) return <StillFrame size={size} audioOnly={clip.audioOnly === true} />

  const controlled = control !== undefined
  const playing = controlled ? control.command.playing : localPlaying
  const restarts = controlled ? control.command.restarts : localRestarts
  const volume = controlled ? control.command.volume : 100

  function handleState(state: ClipState) {
    setStatus(state.status)
    if (controlled) control.onState(state)
    else if (state.status === 'ended') setLocalPlaying(false)
  }

  function handleClick() {
    if (controlled) return
    if (status !== 'ready' && status !== 'ended') return
    if (localPlaying) setLocalRestarts((value) => value + 1)
    else setLocalPlaying(true)
  }

  const clickable = !controlled && (status === 'ready' || status === 'ended')
  const stage = (
    <ClipStage clip={clip} playing={playing} volume={volume} restarts={restarts} onState={handleState} />
  )

  if (size === 'large') {
    return (
      <div onClick={handleClick} className={clickable ? 'cursor-pointer' : undefined}>
        {stage}
      </div>
    )
  }

  return (
    <div
      onClick={handleClick}
      className={`flex-none overflow-hidden ${clickable ? 'cursor-pointer' : ''}`}
      style={{ width: SIZES[size].width, height: SIZES[size].height }}
    >
      <div style={{ width: 960, height: 540, transform: `scale(${SIZES[size].scale})`, transformOrigin: 'top left' }}>
        {stage}
      </div>
    </div>
  )
}
