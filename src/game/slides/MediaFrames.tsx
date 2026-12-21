import { useState } from 'react'
import type { Clip } from '../slide-types'
import { ClipStage, type ClipState } from './ClipStage'

type FrameSize = 'large' | 'small'

const SCALE = 0.6
const SIZES = {
  large: { width: 960, height: 540, border: '#FBBF24' },
  small: { width: 960 * SCALE, height: 540 * SCALE, border: '#1E1B4B' },
}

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

export function VideoFrame({ clip, size }: { clip: Clip; size: FrameSize }) {
  const [playing, setPlaying] = useState(clip.autoplay)
  const [restarts, setRestarts] = useState(0)
  const [status, setStatus] = useState<ClipState['status']>('loading')

  function handleState(state: ClipState) {
    setStatus(state.status)
    if (state.status === 'ended') setPlaying(false)
  }

  function handleClick() {
    if (status !== 'ready' && status !== 'ended') return
    if (playing) setRestarts((value) => value + 1)
    else setPlaying(true)
  }

  const clickable = status === 'ready' || status === 'ended'
  const stage = (
    <ClipStage clip={clip} playing={playing} volume={100} restarts={restarts} onState={handleState} />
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
      style={{ width: SIZES.small.width, height: SIZES.small.height }}
    >
      <div style={{ width: 960, height: 540, transform: `scale(${SCALE})`, transformOrigin: 'top left' }}>
        {stage}
      </div>
    </div>
  )
}
