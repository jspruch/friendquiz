import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSaveTracker } from '@/editor/autosave'
import { correctAnswer } from '@/editor/choice'
import { CATEGORIES_PER_ROUND } from '@/game/rounds'
import { updateScreen } from '@/game/session-data'
import type { ClipCommand } from '@/game/session-types'
import type { SlidePayload } from '@/game/slide-types'
import { parseStepKey } from '@/game/step-key'
import { formatNumber } from '@/game/slides/slide-utils'
import { supabase } from '@/lib/supabase'
import {
  buildSteps,
  clipOfPayload,
  indexOfKey,
  payloadForKey,
  resetClip,
  resultOf,
  tieBreaker,
  type GameData,
} from './step-payload'

const BUCKET = 'quiz-media'
const URL_SECONDS = 6 * 3600
const URL_REUSE_MS = 5 * 3600 * 1000
const FROZEN = '55000'
const CHECK_MS = 10000

const signed = new Map<string, { at: number; url: Promise<string> }>()

function signForSixHours(path: string): Promise<string> {
  const cached = signed.get(path)
  if (cached && Date.now() - cached.at < URL_REUSE_MS) return cached.url
  const entry = {
    at: Date.now(),
    url: (async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, URL_SECONDS)
      if (error) throw error
      return data.signedUrl
    })(),
  }
  signed.set(path, entry)
  entry.url.catch(() => {
    if (signed.get(path) === entry) signed.delete(path)
  })
  return entry.url
}

type SlideJob = { key: string; keepClip: boolean }

const WATCHED = ['scores', 'tiebreak', 'tiebreak-answer', 'final']

function invalidCell(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>('[data-entry] [aria-invalid="true"]')
}

function missingPoint(data: GameData, round: 1 | 2 | 3): HTMLInputElement | 'hidden' | null {
  const first = (round - 1) * CATEGORIES_PER_ROUND + 1
  const teams = [...data.teams].sort((a, b) => a.position - b.position)
  for (const team of teams) {
    for (let category = first; category < first + CATEGORIES_PER_ROUND; category += 1) {
      const cell = document.querySelector<HTMLInputElement>(
        `[data-entry] input[data-team="${team.id}"][data-category="${category}"]`,
      )
      if (cell) {
        if (cell.value.trim() === '') return cell
      } else if (data.points.get(team.id)?.get(category) === undefined) {
        return 'hidden'
      }
    }
  }
  return null
}

export type RemoteSession = { current_slide: string; clip: ClipCommand }

export function usePresenter({
  session,
  data,
  refresh,
  onMissingPoints,
}: {
  session: { id: string; current_slide: string; clip: ClipCommand }
  data: GameData
  refresh: () => Promise<RemoteSession | null>
  onMissingPoints?: (round: 1 | 2 | 3) => void
}) {
  const steps = useMemo(() => buildSteps(data), [data])
  const [key, setKey] = useState(() => steps[indexOfKey(steps, session.current_slide)]?.key ?? 'lobby')
  const [shownKey, setShownKey] = useState(key)
  const index = indexOfKey(steps, key)
  const shownIndex = indexOfKey(steps, shownKey)
  const [clip, setClip] = useState(session.clip)
  const [error, setError] = useState(false)
  const [commandError, setCommandError] = useState(false)
  const [finished, setFinished] = useState(false)
  const frozen = useRef(false)
  const [payload, setPayload] = useState<SlidePayload | null>(null)

  const tracker = useSaveTracker()
  const gating = useRef(false)
  const lastWritten = useRef<{ key: string; json: string } | null>(null)
  const latest = useRef({ data, steps, refresh, tracker, onMissingPoints })
  const confirmed = useRef({
    clip: session.clip,
    audienceKey: steps[index]?.audience ?? 'lobby',
    slideKey: session.current_slide,
  })
  const pending = useRef<{
    slide: SlideJob | null
    clip: { command: ClipCommand; forKey: string } | null
  }>({ slide: null, clip: null })
  const failed = useRef<SlideJob | null>(null)
  const runner = useRef<Promise<void> | null>(null)
  const shown = useRef(key)
  const wanted = useRef(key)
  const slideWrites = useRef(0)
  const command = useRef(session.clip)
  const sessionId = session.id

  useEffect(() => {
    latest.current = { data, steps, refresh, tracker, onMissingPoints }
  })

  const shownAudience = steps[shownIndex]?.audience ?? 'lobby'

  useEffect(() => {
    let current = true
    void payloadForKey(shownAudience, data, signForSixHours)
      .then((built) => {
        if (current && built) setPayload(built)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [shownAudience, data])

  const freeze = useCallback((failure: unknown) => {
    if ((failure as { code?: unknown } | null)?.code !== FROZEN) return false
    frozen.current = true
    pending.current = { slide: null, clip: null }
    setError(false)
    setCommandError(false)
    setFinished(true)
    return true
  }, [])

  const writeSlide = useCallback(
    async (job: SlideJob): Promise<string> => {
      const { data: game, steps: all } = latest.current
      const step = all[indexOfKey(all, job.key)]
      const audience = step.audience ?? 'lobby'
      const screen = await payloadForKey(audience, game, signForSixHours)
      if (!screen) throw new Error('This step has no slide')
      const reset = !job.keepClip && audience !== confirmed.current.audienceKey
      const reseted = resetClip(screen)
      await updateScreen(sessionId, {
        current_slide: step.key,
        screen,
        ...(reset ? { clip: reseted } : {}),
      })
      confirmed.current.audienceKey = audience
      confirmed.current.slideKey = step.key
      lastWritten.current = { key: step.key, json: JSON.stringify(screen) }
      if (reset) {
        confirmed.current.clip = reseted
        command.current = reseted
        setClip(reseted)
      }
      return step.key
    },
    [sessionId],
  )

  const follow = useCallback((remote: RemoteSession) => {
    const all = latest.current.steps
    const step = all[indexOfKey(all, remote.current_slide)]
    if (!step) return
    wanted.current = step.key
    shown.current = step.key
    setKey(step.key)
    setShownKey(step.key)
    setError(false)
    confirmed.current.slideKey = remote.current_slide
    confirmed.current.audienceKey = step.audience ?? 'lobby'
    lastWritten.current = null
    confirmed.current.clip = remote.clip
    command.current = remote.clip
    setClip(remote.clip)
  }, [])

  const movedElsewhere = useCallback(async (): Promise<boolean> => {
    let remote: RemoteSession | null
    try {
      remote = await latest.current.refresh()
    } catch {
      return false
    }
    if (!remote || frozen.current) return false
    if (pending.current.slide !== null) return true
    if (remote.current_slide === confirmed.current.slideKey) return false
    follow(remote)
    return true
  }, [follow])

  const pump = useCallback((): Promise<void> => {
    if (runner.current) return runner.current
    if (frozen.current) return Promise.resolve()
    const run = (async () => {
      try {
        for (;;) {
          const jobs = pending.current
          if (jobs.slide !== null) {
            const job = jobs.slide
            jobs.slide = null
            if (!job.keepClip && (await movedElsewhere())) continue
            slideWrites.current += 1
            try {
              const written = await writeSlide(job)
              shown.current = written
              failed.current = null
              setShownKey(written)
            } catch (failure) {
              if (freeze(failure)) continue
              if (pending.current.slide === null) {
                failed.current = job
                setError(true)
              }
            } finally {
              slideWrites.current += 1
            }
            continue
          }
          if (jobs.clip !== null) {
            const { command: next, forKey } = jobs.clip
            jobs.clip = null
            if (forKey !== shown.current) continue
            try {
              await updateScreen(sessionId, { clip: next })
              confirmed.current.clip = next
            } catch (failure) {
              if (freeze(failure)) continue
              if (pending.current.clip === null) {
                command.current = confirmed.current.clip
                setClip(confirmed.current.clip)
                setCommandError(true)
              }
            }
            continue
          }
          break
        }
      } finally {
        runner.current = null
      }
    })()
    runner.current = run
    return run
  }, [sessionId, writeSlide, freeze, movedElsewhere])

  const queue = useCallback(
    (target: string) => {
      if (frozen.current) return
      const all = latest.current.steps
      const found = all.find((step) => step.key === target)
      if (!found) return
      if (
        found.key === wanted.current &&
        failed.current === null &&
        pending.current.slide === null &&
        found.key === shown.current
      ) {
        return
      }
      wanted.current = found.key
      setKey(found.key)
      setError(false)
      pending.current.clip = null
      pending.current.slide = { key: found.key, keepClip: false }
      void pump()
    },
    [pump],
  )

  const goTo = useCallback(
    (target: string): void | Promise<void> => {
      if (frozen.current) return
      const from = parseStepKey(wanted.current)
      const leavingEntry =
        (from?.kind === 'points' || from?.kind === 'tiebreak-guesses') && target !== wanted.current
      if (!leavingEntry) {
        queue(target)
        return
      }
      if (gating.current) return
      const blocked = invalidCell()
      if (blocked) {
        blocked.focus()
        blocked.select()
        return
      }
      const stopsForMissingPoints = () => {
        if (from?.kind !== 'points') return false
        const { steps, data, onMissingPoints } = latest.current
        if (indexOfKey(steps, target) <= indexOfKey(steps, wanted.current)) return false
        const missing = missingPoint(data, from.round)
        if (missing === null) return false
        if (missing === 'hidden') onMissingPoints?.(from.round)
        else missing.focus()
        return true
      }
      if (stopsForMissingPoints()) return
      if (latest.current.tracker.getState() === 'saved') {
        queue(target)
        return
      }
      const origin = wanted.current
      gating.current = true
      return (async () => {
        try {
          const { tracker } = latest.current
          await tracker.flushAll()
          if (tracker.getState() === 'failed' || wanted.current !== origin) return
          const typed = invalidCell()
          if (typed) {
            typed.focus()
            typed.select()
            return
          }
          if (stopsForMissingPoints()) return
          queue(target)
        } finally {
          gating.current = false
        }
      })()
    },
    [queue],
  )

  const move = useCallback(
    (offset: number) => {
      const all = latest.current.steps
      const target = all[indexOfKey(all, wanted.current) + offset]
      if (target) return goTo(target.key)
    },
    [goTo],
  )

  const next = useCallback(() => move(1), [move])
  const prev = useCallback(() => move(-1), [move])

  useEffect(() => {
    if (frozen.current || steps.some((step) => step.key === wanted.current)) return
    const fallback = steps[indexOfKey(steps, wanted.current)]
    if (fallback) queue(fallback.key)
  }, [steps, queue])

  const retry = useCallback(() => {
    const job = failed.current
    if (!job) return
    failed.current = null
    setError(false)
    pending.current.slide = job
    void pump()
  }, [pump])

  const sendClip = useCallback(
    (change: Partial<ClipCommand>) => {
      if (frozen.current) return
      const nextCommand = { ...command.current, ...change }
      command.current = nextCommand
      setClip(nextCommand)
      setCommandError(false)
      pending.current.clip = { command: nextCommand, forKey: shown.current }
      void pump()
    },
    [pump],
  )

  const setPlaying = useCallback((playing: boolean) => sendClip({ playing }), [sendClip])
  const setVolume = useCallback((volume: number) => sendClip({ volume }), [sendClip])
  const restartClip = useCallback(
    () => sendClip({ playing: true, restarts: command.current.restarts + 1 }),
    [sendClip],
  )
  const startTimer = useCallback(() => sendClip({ timer: Date.now() }), [sendClip])

  const rewrite = useCallback(() => {
    pending.current.slide = { key: shown.current, keepClip: true }
    return pump()
  }, [pump])

  useEffect(() => {
    let active = true
    async function reconcile() {
      if (runner.current) await runner.current
      if (!active || frozen.current || pending.current.slide !== null) return
      const { data: game, steps: all } = latest.current
      const step = all[indexOfKey(all, shown.current)]
      const audience = step?.audience ?? 'lobby'
      const kind = parseStepKey(audience)?.kind
      if (!kind || !WATCHED.includes(kind)) return
      const screen = await payloadForKey(audience, game, signForSixHours).catch(() => null)
      if (!active || !screen) return
      const json = JSON.stringify(screen)
      const last = lastWritten.current
      if (!last || last.key !== step.key) {
        lastWritten.current = { key: step.key, json }
        return
      }
      if (last.json !== json && pending.current.slide === null) {
        pending.current.slide = { key: shown.current, keepClip: true }
        void pump()
      }
    }
    void reconcile()
    return () => {
      active = false
    }
  }, [data, shownKey, pump])

  useEffect(() => {
    let active = true
    async function check() {
      if (frozen.current) return
      const before = slideWrites.current
      let remote: RemoteSession | null
      try {
        remote = await latest.current.refresh()
      } catch {
        return
      }
      if (!active || !remote || frozen.current) return
      if (slideWrites.current !== before) return
      if (runner.current || pending.current.slide !== null || failed.current !== null) return
      if (remote.current_slide === confirmed.current.slideKey) return
      follow(remote)
    }
    const timer = setInterval(() => void check(), CHECK_MS)
    const onFocus = () => void check()
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [follow])

  const answer = useMemo(() => {
    const parsed = parseStepKey(steps[shownIndex]?.audience ?? '')
    if (parsed?.kind === 'question') {
      const category = data.categories.find((item) => item.position === parsed.category)
      const question = data.questions.find(
        (item) => item.category_id === category?.id && item.position === parsed.question,
      )
      return question ? correctAnswer(question) : null
    }
    if (parsed?.kind === 'tiebreak') {
      const value = parsed.number === 1 ? tieBreaker(data)?.answer_number : null
      return value === null || value === undefined ? null : formatNumber(value)
    }
    return null
  }, [steps, shownIndex, data])

  const unresolved = useMemo(() => resultOf(data).unresolved, [data])

  return {
    steps,
    unresolved,
    key,
    index,
    shownKey,
    shownIndex,
    payload,
    screenClip: payload ? clipOfPayload(payload) : null,
    clip,
    error,
    commandError,
    finished,
    answer,
    goTo,
    next,
    prev,
    retry,
    setPlaying,
    setVolume,
    restartClip,
    startTimer,
    rewrite,
  }
}
