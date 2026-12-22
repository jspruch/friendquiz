import { queryOptions } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Guesses, Points } from './scoring'
import type {
  ClipCommand,
  ScreenState,
  Session,
  SessionTeam,
} from './session-types'
import type { SlidePayload } from './slide-types'

const sessionColumns =
  'id, quiz_id, code, current_slide, show_teams, blackout, clip, status, teams(id, name, position)'

type SessionRow = Omit<Session, 'teams'> & { teams: SessionTeam[] | null }

function toSession(row: SessionRow): Session {
  return {
    ...row,
    teams: [...(row.teams ?? [])].sort((a, b) => a.position - b.position),
  }
}

async function loadSession(sessionId: string): Promise<Session | null> {
  const { data, error } = await supabase
    .from('game_sessions')
    .select(sessionColumns)
    .eq('id', sessionId)
    .maybeSingle()
  if (error) throw error
  return data ? toSession(data as unknown as SessionRow) : null
}

export function sessionQuery(sessionId: string) {
  return queryOptions({
    queryKey: ['session', sessionId],
    queryFn: (): Promise<Session | null> => loadSession(sessionId),
  })
}

export function liveSessionQuery(quizId: string) {
  return queryOptions({
    queryKey: ['live-session', quizId],
    queryFn: async (): Promise<Session | null> => {
      const { data, error } = await supabase
        .from('game_sessions')
        .select(sessionColumns)
        .eq('quiz_id', quizId)
        .eq('status', 'live')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data ? toSession(data as unknown as SessionRow) : null
    },
  })
}

export class LiveGameExistsError extends Error {
  constructor() {
    super('The quiz already has a live game')
  }
}

export async function createGame(
  quizId: string,
  teamNames: string[],
  showTeams: boolean,
): Promise<Session> {
  const { data, error } = await supabase.rpc('create_game', {
    quiz: quizId,
    team_names: teamNames,
    teams_on_screen: showTeams,
  })
  if (error) {
    if (error.code === '23505') throw new LiveGameExistsError()
    throw error
  }
  const session = await loadSession(data as string)
  if (!session) throw new Error('The new game could not be read')
  return session
}

async function writeSession(
  sessionId: string,
  change: Record<string, unknown>,
): Promise<void> {
  const { data, error } = await supabase
    .from('game_sessions')
    .update(change)
    .eq('id', sessionId)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) throw new Error('The game was not changed')
}

export function updateScreen(
  sessionId: string,
  change:
    | { current_slide: string; screen: SlidePayload; clip?: ClipCommand }
    | { blackout: boolean }
    | { clip: ClipCommand },
): Promise<void> {
  return writeSession(sessionId, change)
}

export function finishGame(sessionId: string, screen?: SlidePayload): Promise<void> {
  return writeSession(sessionId, screen ? { status: 'finished', screen } : { status: 'finished' })
}

export async function renameTeams(
  teams: { id: string; name: string }[],
): Promise<void> {
  const results = await Promise.all(
    teams.map((team) =>
      supabase.from('teams').update({ name: team.name }).eq('id', team.id).select('id'),
    ),
  )
  for (const { data, error } of results) {
    if (error) throw error
    if (!data || data.length === 0) throw new Error('A team was not renamed')
  }
}

export function scoresQuery(sessionId: string) {
  return queryOptions({
    queryKey: ['scores', sessionId],
    queryFn: async (): Promise<Points> => {
      const { data, error } = await supabase
        .from('scores')
        .select('team_id, category_position, points, teams!inner(session_id)')
        .eq('teams.session_id', sessionId)
      if (error) throw error
      const points: Points = new Map()
      for (const row of (data ?? []) as {
        team_id: string
        category_position: number
        points: number
      }[]) {
        const team = points.get(row.team_id) ?? new Map<number, number>()
        team.set(row.category_position, Number(row.points))
        points.set(row.team_id, team)
      }
      return points
    },
  })
}

export function guessesQuery(sessionId: string) {
  return queryOptions({
    queryKey: ['guesses', sessionId],
    queryFn: async (): Promise<Guesses> => {
      const { data, error } = await supabase
        .from('tiebreak_guesses')
        .select('team_id, question_id, guess, teams!inner(session_id)')
        .eq('teams.session_id', sessionId)
      if (error) throw error
      const guesses: Guesses = new Map()
      for (const row of (data ?? []) as {
        team_id: string
        question_id: string
        guess: number | string
      }[]) {
        const team = guesses.get(row.team_id) ?? new Map<string, number>()
        team.set(row.question_id, Number(row.guess))
        guesses.set(row.team_id, team)
      }
      return guesses
    },
  })
}

export async function saveScore(
  teamId: string,
  category: number,
  value: number | null,
): Promise<void> {
  const { error } =
    value === null
      ? await supabase
          .from('scores')
          .delete()
          .eq('team_id', teamId)
          .eq('category_position', category)
      : await supabase
          .from('scores')
          .upsert(
            { team_id: teamId, category_position: category, points: value },
            { onConflict: 'team_id,category_position' },
          )
  if (error) throw error
}

export async function saveGuess(
  teamId: string,
  questionId: string,
  value: number | null,
): Promise<void> {
  const { error } =
    value === null
      ? await supabase
          .from('tiebreak_guesses')
          .delete()
          .eq('team_id', teamId)
          .eq('question_id', questionId)
      : await supabase
          .from('tiebreak_guesses')
          .upsert(
            { team_id: teamId, question_id: questionId, guess: value },
            { onConflict: 'team_id,question_id' },
          )
  if (error) throw error
}

export async function getScreen(code: string): Promise<ScreenState | null> {
  const { data, error } = await supabase.rpc('get_screen', { game_code: code })
  if (error) throw error
  const row = (data as ScreenState[] | null)?.[0]
  if (!row) return null
  return {
    payload: row.payload,
    blackout: row.blackout,
    clip: row.clip,
    revision: Number(row.revision),
    status: row.status,
  }
}
