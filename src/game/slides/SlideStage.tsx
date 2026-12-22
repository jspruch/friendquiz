import { useEffect, useState } from 'react'
import { comesAfter, slideKey } from '../slide-key'
import type { SlidePayload } from '../slide-types'
import { chromeOf, type HeaderSpec } from './chrome'
import type { ClipControl } from './MediaFrames'
import { SlideHeader } from './SlideHeader'
import { SlideBody } from './SlideView'

export const SLIDE_MS = 350

type Body = { id: number; key: string; payload: SlidePayload }
type Header = { id: number; spec: HeaderSpec }
type Stage = {
  body: Body
  leavingBody: Body | null
  forward: boolean
  header: Header | null
  leavingHeader: Header | null
  headers: number
}

const motion = 'duration-350 ease-in-out motion-reduce:animate-none'
const enter = {
  forward: `animate-in slide-in-from-right ${motion}`,
  back: `animate-in slide-in-from-left ${motion}`,
}
const exit = {
  forward: `animate-out slide-out-to-left fill-mode-forwards ${motion}`,
  back: `animate-out slide-out-to-right fill-mode-forwards ${motion}`,
}
const headerIn =
  'animate-in fade-in slide-in-from-bottom-2 duration-250 delay-100 ease-out fill-mode-backwards motion-reduce:animate-none'
const headerOut = 'animate-out fade-out duration-150 ease-out fill-mode-forwards motion-reduce:animate-none'
const blend = 'duration-350 ease-in-out motion-reduce:transition-none'

function nextStage(stage: Stage, payload: SlidePayload, key: string): Stage {
  const spec = chromeOf(payload).header
  const sameBody = stage.body.key === key
  const body = sameBody ? { ...stage.body, payload } : { id: stage.body.id + 1, key, payload }

  let header = stage.header
  let leavingHeader = sameBody ? stage.leavingHeader : null
  let headers = stage.headers
  if (spec && header && spec.kind === header.spec.kind) {
    header = { ...header, spec }
  } else if (spec || header) {
    leavingHeader = header ?? leavingHeader
    headers += 1
    header = spec ? { id: headers, spec } : null
  }

  return {
    body,
    leavingBody: sameBody ? stage.leavingBody : stage.body,
    forward: sameBody ? stage.forward : comesAfter(key, stage.body.key),
    header,
    leavingHeader,
    headers,
  }
}

export function SlideStage({ payload, clip }: { payload: SlidePayload; clip?: ClipControl }) {
  const key = slideKey(payload)
  const chrome = chromeOf(payload)
  const [stage, setStage] = useState<Stage>(() => {
    const spec = chrome.header
    return {
      body: { id: 0, key, payload },
      leavingBody: null,
      forward: true,
      header: spec ? { id: 0, spec } : null,
      leavingHeader: null,
      headers: 0,
    }
  })

  if (stage.body.payload !== payload) setStage(nextStage(stage, payload, key))

  const moving = stage.leavingBody !== null || stage.leavingHeader !== null
  useEffect(() => {
    if (!moving) return
    const timer = setTimeout(
      () => setStage((now) => ({ ...now, leavingBody: null, leavingHeader: null })),
      SLIDE_MS,
    )
    return () => clearTimeout(timer)
  }, [moving, stage.body.id, stage.headers])

  const direction = stage.forward ? 'forward' : 'back'

  return (
    <div
      data-stage=""
      className={`flex h-full w-full flex-col transition-[background-color] ${blend}`}
      style={{ backgroundColor: chrome.background }}
    >
      <div
        data-stage-band=""
        className={`grid flex-none transition-[grid-template-rows,background-color] ${blend}`}
        style={{ gridTemplateRows: stage.header ? '1fr' : '0fr', backgroundColor: chrome.band }}
      >
        <div className="relative min-h-0 overflow-hidden text-white">
          {stage.leavingHeader && (
            <div
              key={`header-${stage.leavingHeader.id}`}
              data-header="leaving"
              aria-hidden="true"
              className={`absolute inset-x-0 top-0 ${headerOut}`}
            >
              <SlideHeader spec={stage.leavingHeader.spec} animated />
            </div>
          )}
          {stage.header && (
            <div
              key={`header-${stage.header.id}`}
              data-header="current"
              className={stage.leavingHeader ? headerIn : ''}
            >
              <SlideHeader spec={stage.header.spec} animated />
            </div>
          )}
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {stage.leavingBody && (
          <div
            key={stage.leavingBody.id}
            data-slide="leaving"
            aria-hidden="true"
            className={`absolute inset-0 flex flex-col ${exit[direction]}`}
            style={{ color: chromeOf(stage.leavingBody.payload).text }}
          >
            <SlideBody payload={stage.leavingBody.payload} still />
          </div>
        )}
        <div
          key={stage.body.id}
          data-slide="current"
          className={`absolute inset-0 flex flex-col ${stage.leavingBody ? enter[direction] : ''}`}
          style={{ color: chrome.text }}
        >
          <SlideBody payload={stage.body.payload} clip={clip} />
        </div>
      </div>
    </div>
  )
}
