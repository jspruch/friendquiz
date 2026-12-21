export const SCORE_PAGE_SIZE = 12
export const FINAL_FIRST_PAGE_OTHERS = 10
export const FINAL_PAGE_SIZE = 12

export function pageCount(teams: number): number {
  return Math.max(1, Math.ceil(teams / SCORE_PAGE_SIZE))
}

export function pageOf<T>(rows: T[], page: number): T[] {
  return rows.slice((page - 1) * SCORE_PAGE_SIZE, page * SCORE_PAGE_SIZE)
}

export function finalPageCount(teams: number, podiumTeams = Math.min(3, teams)): number {
  const rest = Math.max(0, teams - podiumTeams - FINAL_FIRST_PAGE_OTHERS)
  return 1 + Math.ceil(rest / FINAL_PAGE_SIZE)
}

export function finalPageOf<T extends { place: number }>(rows: T[], page: number): T[] {
  const podium = rows.filter((row) => row.place <= 3).length
  const first = podium + FINAL_FIRST_PAGE_OTHERS
  if (page <= 1) return rows.slice(0, first)
  const start = first + (page - 2) * FINAL_PAGE_SIZE
  return rows.slice(start, start + FINAL_PAGE_SIZE)
}
