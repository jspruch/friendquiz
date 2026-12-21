import { useMemo, useState } from 'react'
import type { ClipCommand, ScreenState } from '../session-types'

type Baseline = { payload: string; clip: string }

const STOPPED: ClipCommand = { playing: false, restarts: 0, volume: 80 }

function snapshot(state: ScreenState): Baseline {
  return { payload: JSON.stringify(state.payload), clip: JSON.stringify(state.clip) }
}

export function useClipCommand(state: ScreenState | null): ClipCommand {
  const [baseline, setBaseline] = useState<Baseline | 'over' | null>(null)

  const unchanged = useMemo(() => {
    if (!state || baseline === null || baseline === 'over') return false
    const now = snapshot(state)
    return now.payload === baseline.payload && now.clip === baseline.clip
  }, [state, baseline])

  if (state && baseline === null) setBaseline(snapshot(state))
  else if (state && baseline !== 'over' && baseline !== null && !unchanged) setBaseline('over')

  if (!state) return STOPPED
  if (unchanged && state.clip.playing) return { ...state.clip, playing: false }
  return state.clip
}
