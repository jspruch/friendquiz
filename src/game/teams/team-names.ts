import { isBlank } from '@/editor/blank'
import { finalPageCount } from '@/game/pages'
import type { SessionTeam } from '@/game/session-types'
import type { FinalRow, SlidePayload } from '@/game/slide-types'

export const MAX_TEAM_NAME = 60

export function teamCount(count: number): string {
  const lastTwo = count % 100
  const last = count % 10
  if (count === 1) return '1 drużyna'
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return `${count} drużyny`
  return `${count} drużyn`
}

export function sameName(first: string, second: string): boolean {
  return first.trim().toLocaleLowerCase('pl') === second.trim().toLocaleLowerCase('pl')
}

export function validateTeamName(name: string, others: string[]): string | null {
  if (isBlank(name)) return 'Wpisz nazwę drużyny.'
  if ([...name.trim()].length > MAX_TEAM_NAME) return 'Nazwa może mieć maksymalnie 60 znaków.'
  if (others.some((other) => sameName(other, name))) return 'Taka drużyna już jest.'
  return null
}

export function teamColor(position: number): number {
  return (position - 1) % 6
}

export function endedGamePayload(quizName: string, teams: SessionTeam[]): SlidePayload {
  const rows: FinalRow[] = [...teams]
    .sort((a, b) => a.position - b.position)
    .map((team) => ({
      team: { id: team.id, name: team.name, color: teamColor(team.position) },
      place: 1,
      rounds: [0, 0, 0],
      total: 0,
    }))
  return {
    kind: 'final',
    quizName,
    rows,
    page: 1,
    pages: finalPageCount(rows),
    total: rows.length,
  }
}
