import type { SlidePayload } from './slide-types'

export type ClipCommand = { playing: boolean; restarts: number; volume: number; timer?: number }
export type ScreenState = {
  payload: SlidePayload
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
