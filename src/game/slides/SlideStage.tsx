import { useEffect, useState } from 'react'
import { comesAfter, slideKey } from '../slide-key'
import type { SlidePayload } from '../slide-types'
import type { ClipControl } from './MediaFrames'
import { SlideView } from './SlideView'

export const SLIDE_MS = 350

type Shown = { id: number; key: string; payload: SlidePayload }
type Stage = { current: Shown; leaving: Shown | null; forward: boolean }

const motion = 'duration-350 ease-in-out motion-reduce:animate-none'
const enter = {
  forward: `animate-in slide-in-from-right ${motion}`,
  back: `animate-in slide-in-from-left ${motion}`,
}
const exit = {
  forward: `animate-out slide-out-to-left fill-mode-forwards ${motion}`,
  back: `animate-out slide-out-to-right fill-mode-forwards ${motion}`,
}

export function SlideStage({ payload, clip }: { payload: SlidePayload; clip?: ClipControl }) {
  const key = slideKey(payload)
  const [stage, setStage] = useState<Stage>(() => ({
    current: { id: 0, key, payload },
    leaving: null,
    forward: true,
  }))

  if (stage.current.payload !== payload) {
    if (stage.current.key === key) {
      setStage({ ...stage, current: { ...stage.current, payload } })
    } else {
      setStage({
        current: { id: stage.current.id + 1, key, payload },
        leaving: stage.current,
        forward: comesAfter(key, stage.current.key),
      })
    }
  }

  useEffect(() => {
    if (!stage.leaving) return
    const timer = setTimeout(() => setStage((now) => ({ ...now, leaving: null })), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [stage.leaving])

  const direction = stage.forward ? 'forward' : 'back'
  const moving = stage.leaving !== null

  return (
    <div className="relative h-full w-full overflow-hidden">
      {stage.leaving && (
        <div
          key={stage.leaving.id}
          data-slide="leaving"
          aria-hidden="true"
          className={`absolute inset-0 ${exit[direction]}`}
        >
          <SlideView payload={stage.leaving.payload} still />
        </div>
      )}
      <div
        key={stage.current.id}
        data-slide="current"
        className={`absolute inset-0 ${moving ? enter[direction] : ''}`}
      >
        <SlideView payload={stage.current.payload} clip={clip} />
      </div>
    </div>
  )
}
