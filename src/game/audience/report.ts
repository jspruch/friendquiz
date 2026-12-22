import type { AudienceReport } from '../session-types'
import type { SlidePayload } from '../slide-types'
import type { ClipState } from '../slides/ClipStage'

const CLIP_STATUSES: readonly string[] = [
  'none',
  'loading',
  'ready',
  'playing',
  'paused',
  'ended',
  'blocked',
  'failed',
]

export const REPORT_INTERVAL_MS = 1000

function hasClip(payload: SlidePayload): boolean {
  return (
    (payload.kind === 'question' || payload.kind === 'tiebreak-question') &&
    payload.media?.type === 'youtube'
  )
}

export function buildReport({
  payload,
  clip,
  soundUnlocked,
  channelWorks,
  refused = false,
  refusalHeard = false,
}: {
  payload: SlidePayload | null
  clip: ClipState | null
  soundUnlocked: boolean
  channelWorks: boolean
  refused?: boolean
  refusalHeard?: boolean
}): AudienceReport {
  if (payload === null || !hasClip(payload)) {
    return { clipStatus: 'none', elapsed: 0, length: null, soundUnlocked, channelWorks }
  }
  if (refused) {
    return {
      clipStatus: 'blocked',
      elapsed: clip?.elapsed ?? 0,
      length: clip?.length ?? null,
      soundUnlocked: refusalHeard,
      channelWorks,
    }
  }
  if (!clip) {
    return { clipStatus: 'loading', elapsed: 0, length: null, soundUnlocked, channelWorks }
  }
  return {
    clipStatus: clip.status,
    elapsed: clip.elapsed,
    length: clip.length,
    soundUnlocked,
    channelWorks,
  }
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export function parseReport(value: unknown): AudienceReport | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.clipStatus !== 'string' || !CLIP_STATUSES.includes(raw.clipStatus)) return null
  if (!isTime(raw.elapsed)) return null
  if (raw.length !== null && !isTime(raw.length)) return null
  if (typeof raw.soundUnlocked !== 'boolean') return null
  if (typeof raw.channelWorks !== 'boolean') return null
  return {
    clipStatus: raw.clipStatus as AudienceReport['clipStatus'],
    elapsed: raw.elapsed,
    length: raw.length,
    soundUnlocked: raw.soundUnlocked,
    channelWorks: raw.channelWorks,
  }
}

export function sameKind(a: AudienceReport, b: AudienceReport): boolean {
  return (
    a.clipStatus === b.clipStatus &&
    a.soundUnlocked === b.soundUnlocked &&
    a.channelWorks === b.channelWorks
  )
}

export function createReportThrottle(
  send: (report: AudienceReport) => void,
  interval = REPORT_INTERVAL_MS,
) {
  let last: AudienceReport | null = null
  let lastSentAt = 0
  let latest: AudienceReport | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  function clear() {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function sendNow(report: AudienceReport) {
    clear()
    last = report
    lastSentAt = Date.now()
    send(report)
  }

  function push(report: AudienceReport) {
    latest = report
    if (!last || !sameKind(last, report)) {
      sendNow(report)
      return
    }
    const wait = lastSentAt + interval - Date.now()
    if (wait <= 0) {
      sendNow(report)
      return
    }
    if (timer === null) {
      timer = setTimeout(() => {
        timer = null
        if (latest) sendNow(latest)
      }, wait)
    }
  }

  return {
    push,
    repeat() {
      if (latest) push(latest)
    },
    stop() {
      clear()
      latest = null
    },
  }
}
