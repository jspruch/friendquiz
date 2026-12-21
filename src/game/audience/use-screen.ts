import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getScreen } from '../session-data'
import type { ScreenState } from '../session-types'

export type ScreenStatus = 'loading' | 'missing' | 'live' | 'offline'

export const POLL_UNJOINED_MS = 3000
export const POLL_JOINED_MS = 20000
export const CHANNEL_GRACE_MS = 20000

export function normalizeCode(code: string): string {
  return code.replace(/\s+/g, '').toUpperCase()
}

function parseScreenState(value: unknown): ScreenState | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  const payload = raw.payload as { kind?: unknown } | null | undefined
  const clip = raw.clip as Record<string, unknown> | null | undefined
  if (typeof payload !== 'object' || payload === null || typeof payload.kind !== 'string') return null
  if (typeof clip !== 'object' || clip === null) return null
  if (typeof clip.playing !== 'boolean') return null
  if (typeof clip.restarts !== 'number' || typeof clip.volume !== 'number') return null
  if (typeof raw.blackout !== 'boolean') return null
  if (typeof raw.revision !== 'number' || !Number.isFinite(raw.revision)) return null
  if (raw.status !== 'live' && raw.status !== 'finished') return null
  return {
    payload: payload as ScreenState['payload'],
    blackout: raw.blackout,
    clip: { playing: clip.playing, restarts: clip.restarts, volume: clip.volume },
    revision: raw.revision,
    status: raw.status,
  }
}

type Pending = { revision: number; timer: ReturnType<typeof setTimeout> }

export function useScreen(rawCode: string): {
  state: ScreenState | null
  status: ScreenStatus
  channelWorks: boolean
} {
  const code = normalizeCode(rawCode)
  const [state, setState] = useState<ScreenState | null>(null)
  const [status, setStatus] = useState<ScreenStatus>('loading')
  const [joined, setJoined] = useState(false)
  const [channelWorks, setChannelWorks] = useState(true)
  const stateRef = useRef<ScreenState | null>(null)
  const joinedRef = useRef(false)
  const missingRef = useRef(false)
  const pendingRef = useRef<Pending | null>(null)
  const missing = status === 'missing'

  const clearPending = useCallback(() => {
    if (pendingRef.current) clearTimeout(pendingRef.current.timer)
    pendingRef.current = null
  }, [])

  const accept = useCallback((next: ScreenState, fromChannel: boolean) => {
    const current = stateRef.current
    const pending = pendingRef.current
    if (fromChannel && (!pending || next.revision >= pending.revision)) {
      clearPending()
      setChannelWorks(true)
    }
    if (current && next.revision <= current.revision) return
    if (!fromChannel && current && joinedRef.current) {
      if (pending) pending.revision = next.revision
      else {
        pendingRef.current = {
          revision: next.revision,
          timer: setTimeout(() => {
            pendingRef.current = null
            setChannelWorks(false)
          }, CHANNEL_GRACE_MS),
        }
      }
    }
    stateRef.current = next
    setState(next)
  }, [clearPending])

  const poll = useCallback(async () => {
    if (missingRef.current) return
    try {
      const next = await getScreen(code)
      if (missingRef.current) return
      if (!next) {
        if (stateRef.current === null) {
          missingRef.current = true
          setStatus('missing')
        }
        return
      }
      accept(next, false)
      setStatus('live')
    } catch {
      setStatus('offline')
    }
  }, [code, accept])

  useEffect(() => {
    const first = setTimeout(() => void poll(), 0)
    return () => clearTimeout(first)
  }, [poll])

  useEffect(() => {
    if (missing) return
    const timer = setInterval(() => void poll(), joined ? POLL_JOINED_MS : POLL_UNJOINED_MS)
    return () => clearInterval(timer)
  }, [poll, joined, missing])

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') void poll()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [poll])

  useEffect(() => {
    if (missing) return
    let everJoined = false
    const never = setTimeout(() => {
      if (!everJoined) setChannelWorks(false)
    }, CHANNEL_GRACE_MS)
    const channel = supabase.channel(`screen:${code}`, { config: { private: true } })
    channel
      .on('broadcast', { event: 'screen' }, ({ payload }) => {
        const next = parseScreenState(payload)
        if (next) accept(next, true)
      })
      .subscribe((channelStatus) => {
        if (channelStatus === 'SUBSCRIBED') {
          everJoined = true
          joinedRef.current = true
          setJoined(true)
          if (!pendingRef.current) setChannelWorks(true)
          void poll()
        } else if (
          channelStatus === 'CHANNEL_ERROR' ||
          channelStatus === 'TIMED_OUT' ||
          channelStatus === 'CLOSED'
        ) {
          joinedRef.current = false
          setJoined(false)
          clearPending()
        }
      })
    return () => {
      clearTimeout(never)
      joinedRef.current = false
      clearPending()
      void supabase.removeChannel(channel)
    }
  }, [code, missing, accept, poll, clearPending])

  return { state, status, channelWorks }
}
