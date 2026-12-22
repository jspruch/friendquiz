import { useEffect, useState } from 'react'

export const TIE_BREAK_SECONDS = 60
const TICK_MS = 250

export function secondsLeft(startedAt: number, now: number): number {
  const left = Math.ceil(TIE_BREAK_SECONDS - (now - startedAt) / 1000)
  return Math.min(TIE_BREAK_SECONDS, Math.max(0, left))
}

export function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export function useSecondsLeft(startedAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (startedAt === null) return
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [startedAt])

  return startedAt === null ? null : secondsLeft(startedAt, now)
}
