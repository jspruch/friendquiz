import type { SlidePayload } from './slide-types'

export type ClipCommand = { playing: boolean; restarts: number; volume: number }
export type ScreenState = {
  payload: SlidePayload
  blackout: boolean
  clip: ClipCommand
  revision: number
  status: 'live' | 'finished'
}
export type SessionTeam = { id: string; name: string; position: number }
export type Session = {
  id: string
  quiz_id: string
  code: string
  current_slide: string
  show_teams: boolean
  blackout: boolean
  clip: ClipCommand
  status: 'live' | 'finished'
  teams: SessionTeam[]
}
export type AudienceReport = {
  clipStatus: 'none' | 'loading' | 'ready' | 'playing' | 'paused' | 'ended' | 'blocked' | 'failed'
  elapsed: number
  length: number | null
  soundUnlocked: boolean
  channelWorks: boolean
}
