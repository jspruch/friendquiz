import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { AudienceReport } from '../session-types'
import { createReportThrottle, parseReport } from './report'
import { normalizeCode } from './use-screen'

const HEARTBEAT_MS = 5000

export function useAudience(rawCode: string): {
  screens: number
  report: AudienceReport | null
} {
  const code = normalizeCode(rawCode)
  const [screens, setScreens] = useState(0)
  const [report, setReport] = useState<AudienceReport | null>(null)

  useEffect(() => {
    const channel = supabase.channel(`remote:${code}`, { config: { private: true } })
    channel
      .on('presence', { event: 'sync' }, () => {
        const members = Object.values(channel.presenceState()).flat() as { role?: unknown }[]
        setScreens(members.filter((member) => member.role === 'screen').length)
      })
      .on('broadcast', { event: 'report' }, ({ payload }) => {
        const next = parseReport(payload)
        if (next) setReport(next)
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
          void channel.send({ type: 'broadcast', event: 'report', payload: value })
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
