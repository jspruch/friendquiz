import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { AudienceReport } from '../session-types'
import { createReportThrottle, parseReport, sameKind } from './report'
import { normalizeCode } from './screen-code'

const HEARTBEAT_MS = 5000
const UNKNOWN = ''

function senderOf(payload: unknown): string {
  const sender = (payload as { screen?: unknown } | null)?.screen
  return typeof sender === 'string' ? sender : UNKNOWN
}

export function useAudience(rawCode: string): {
  screens: number
  report: AudienceReport | null
} {
  const code = normalizeCode(rawCode)
  const [screens, setScreens] = useState(0)
  const [report, setReport] = useState<AudienceReport | null>(null)

  useEffect(() => {
    const channel = supabase.channel(`remote:${code}`, { config: { private: true } })
    const reports = new Map<string, AudienceReport>()
    let leader: string | null = null
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState()
        const members = Object.values(state).flat() as { role?: unknown }[]
        const count = members.filter((member) => member.role === 'screen').length
        setScreens(count)
        if (count === 0) {
          reports.clear()
          leader = null
          setReport(null)
          return
        }
        const present = new Set(Object.keys(state))
        for (const sender of [...reports.keys()]) {
          if (sender !== UNKNOWN && !present.has(sender)) reports.delete(sender)
        }
        if (leader !== null && !reports.has(leader)) {
          leader = [...reports.keys()].at(-1) ?? null
          setReport(leader === null ? null : (reports.get(leader) ?? null))
        }
      })
      .on('broadcast', { event: 'report' }, ({ payload }) => {
        const next = parseReport(payload)
        if (!next) return
        const sender = senderOf(payload)
        const before = reports.get(sender)
        reports.set(sender, next)
        const changed = !before || !sameKind(before, next)
        if (changed || leader === null || !reports.has(leader)) leader = sender
        if (leader === sender) setReport(next)
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [code])

  return { screens, report }
}

export function useReportSender(rawCode: string, report: AudienceReport) {
  const code = normalizeCode(rawCode)
  const latest = useRef(report)
  const push = useRef<((value: AudienceReport) => void) | null>(null)

  useEffect(() => {
    latest.current = report
    push.current?.(report)
  }, [report])

  useEffect(() => {
    const key = crypto.randomUUID()
    const channel = supabase.channel(`remote:${code}`, {
      config: { private: true, presence: { key } },
    })
    let heartbeat: ReturnType<typeof setInterval> | null = null
    let throttle: ReturnType<typeof createReportThrottle> | null = null

    function stop() {
      if (heartbeat !== null) clearInterval(heartbeat)
      heartbeat = null
      throttle?.stop()
      throttle = null
      push.current = null
    }

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        stop()
        void channel.track({ role: 'screen' })
        const current = createReportThrottle((value) => {
          void channel.send({
            type: 'broadcast',
            event: 'report',
            payload: { ...value, screen: key },
          })
        })
        throttle = current
        push.current = current.push
        heartbeat = setInterval(current.repeat, HEARTBEAT_MS)
        current.push(latest.current)
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        stop()
      }
    })

    return () => {
      stop()
      void supabase.removeChannel(channel)
    }
  }, [code])
}
