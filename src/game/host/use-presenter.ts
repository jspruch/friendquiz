import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { updateScreen } from '@/game/session-data'
import type { ClipCommand } from '@/game/session-types'
import type { SlidePayload } from '@/game/slide-types'
import { formatNumber } from '@/game/slides/slide-utils'
import { supabase } from '@/lib/supabase'
import {
  buildSteps,
  clipOfPayload,
  indexOfKey,
  payloadForKey,
  resetClip,
  type GameData,
} from './step-payload'

const BUCKET = 'quiz-media'
const URL_SECONDS = 6 * 3600
const URL_REUSE_MS = 5 * 3600 * 1000
const FROZEN = '55000'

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

type SlideJob = { index: number; keepClip: boolean }

export function usePresenter({
  session,
  data,
}: {
  session: { id: string; current_slide: string; clip: ClipCommand; blackout: boolean }
  data: GameData
}) {
  const steps = useMemo(() => buildSteps(data), [data])
  const [index, setIndex] = useState(() => indexOfKey(steps, session.current_slide))
  const [shownIndex, setShownIndex] = useState(index)
  const [clip, setClip] = useState(session.clip)
  const [blackout, setBlackout] = useState(session.blackout)
  const [error, setError] = useState(false)
  const [commandError, setCommandError] = useState(false)
  const [finished, setFinished] = useState(false)
  const frozen = useRef(false)
  const [payload, setPayload] = useState<SlidePayload | null>(null)

  const latest = useRef({ data, steps })
  const confirmed = useRef({
    clip: session.clip,
    blackout: session.blackout,
    audienceKey: steps[index]?.audience ?? 'lobby',
  })
  const pending = useRef<{
    slide: SlideJob | null
    clip: ClipCommand | null
    blackout: boolean | null
  }>({ slide: null, clip: null, blackout: null })
  const failed = useRef<SlideJob | null>(null)
  const runner = useRef<Promise<void> | null>(null)
  const shown = useRef(index)
  const wanted = useRef(index)
  const command = useRef(session.clip)
  const blackoutRef = useRef(session.blackout)
  const sessionId = session.id

  useEffect(() => {
    latest.current = { data, steps }
  })

  const shownKey = steps[shownIndex]?.audience ?? 'lobby'

  useEffect(() => {
    let current = true
    void payloadForKey(shownKey, data, signForSixHours)
      .then((built) => {
        if (current && built) setPayload(built)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [shownKey, data])

  const freeze = useCallback((failure: unknown) => {
    if ((failure as { code?: unknown } | null)?.code !== FROZEN) return false
    frozen.current = true
    pending.current = { slide: null, clip: null, blackout: null }
    setError(false)
    setCommandError(false)
    setFinished(true)
    return true
  }, [])

  const writeSlide = useCallback(
    async (job: SlideJob) => {
      const { data: game, steps: all } = latest.current
      const step = all[job.index]
      const key = step.audience ?? 'lobby'
      const screen = await payloadForKey(key, game, signForSixHours)
      if (!screen) throw new Error('This step has no slide')
      const reset = !job.keepClip && key !== confirmed.current.audienceKey
      const reseted = resetClip(screen)
      await updateScreen(sessionId, {
        current_slide: step.key,
        screen,
        ...(reset ? { clip: reseted } : {}),
      })
      confirmed.current.audienceKey = key
      if (reset) {
        confirmed.current.clip = reseted
        command.current = reseted
        setClip(reseted)
      }
    },
    [sessionId],
  )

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
            try {
              await writeSlide(job)
              shown.current = job.index
              failed.current = null
              setShownIndex(job.index)
            } catch (failure) {
              if (freeze(failure)) continue
              if (pending.current.slide === null) {
                failed.current = job
                setError(true)
              }
            }
            continue
          }
          if (jobs.clip !== null) {
            const next = jobs.clip
            jobs.clip = null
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
          if (jobs.blackout !== null) {
            const next = jobs.blackout
            jobs.blackout = null
            try {
              await updateScreen(sessionId, { blackout: next })
              confirmed.current.blackout = next
            } catch (failure) {
              if (freeze(failure)) continue
              if (pending.current.blackout === null) {
                blackoutRef.current = confirmed.current.blackout
                setBlackout(confirmed.current.blackout)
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
  }, [sessionId, writeSlide, freeze])

  const goTo = useCallback(
    (target: number) => {
      if (frozen.current) return
      const last = latest.current.steps.length - 1
      const next = Math.min(last, Math.max(0, target))
      if (next === wanted.current && failed.current === null && pending.current.slide === null) {
        if (next === shown.current) return
      }
      wanted.current = next
      setIndex(next)
      setError(false)
      pending.current.clip = null
      pending.current.slide = { index: next, keepClip: false }
      void pump()
    },
    [pump],
  )

  const next = useCallback(() => goTo(wanted.current + 1), [goTo])
  const prev = useCallback(() => goTo(wanted.current - 1), [goTo])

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
      pending.current.clip = nextCommand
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

  const toggleBlackout = useCallback(() => {
    if (frozen.current) return
    const target = pending.current.blackout ?? !blackoutRef.current
    blackoutRef.current = target
    setBlackout(target)
    setCommandError(false)
    pending.current.blackout = target
    void pump()
  }, [pump])

  const rewrite = useCallback(() => {
    pending.current.slide = { index: shown.current, keepClip: true }
    return pump()
  }, [pump])

  const answer = useMemo(() => {
    const key = steps[shownIndex]?.audience ?? ''
    const question = /^c(\d)q(\d)$/.exec(key)
    if (question) {
      const category = data.categories.find((item) => item.position === Number(question[1]))
      return (
        data.questions.find(
          (item) => item.category_id === category?.id && item.position === Number(question[2]),
        )?.answer ?? null
      )
    }
    const tieBreak = /^tb(\d)$/.exec(key)
    if (tieBreak) {
      const value = data.questions.find(
        (item) => item.category_id === null && item.position === Number(tieBreak[1]),
      )?.answer_number
      return value === null || value === undefined ? null : formatNumber(value)
    }
    return null
  }, [steps, shownIndex, data])

  return {
    steps,
    index,
    shownIndex,
    payload,
    screenClip: payload ? clipOfPayload(payload) : null,
    clip,
    blackout,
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
    toggleBlackout,
    rewrite,
  }
}
