import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { Team } from '../slide-types'
import { chromeOf } from './chrome'
import { fitSize } from './fit'
import { FitText } from './FitText'
import { SlideShell } from './SlideShell'
import { categoryColor, teamColor } from './slide-utils'

const rounds = [
  { title: 'Runda 1', range: 'Kategorie 1–3', category: 1 },
  { title: 'Runda 2', range: 'Kategorie 4–6', category: 4 },
  { title: 'Runda 3', range: 'Kategorie 7–9', category: 7 },
]

const MAX_TEAM_SIZE = 26
const MIN_TEAM_SIZE = 16
const MAX_COLUMNS = 8
const ROW_GAP = 0.5
const ROW_HEIGHT = 1.4

function useTeamFit(count: number, teams: Team[]) {
  const ref = useRef<HTMLDivElement>(null)

  const measure = useCallback(() => {
    const list = ref.current
    if (!list) return
    const chips = Array.from(list.children) as HTMLElement[]
    const more = chips[chips.length - 1]
    const apply = (size: number, shown: number) => {
      const rows = Math.max(
        1,
        Math.floor((list.clientHeight + size * ROW_GAP) / (size * (ROW_HEIGHT + ROW_GAP))),
      )
      const items = shown + (shown < count ? 1 : 0)
      const columns = Math.min(MAX_COLUMNS, Math.max(1, Math.ceil(items / rows)))
      list.style.fontSize = `${size}px`
      list.style.gridTemplateColumns = `repeat(${columns}, auto)`
      chips.forEach((chip, index) => {
        if (index < count) chip.style.display = index < shown ? '' : 'none'
      })
      more.style.display = shown < count ? '' : 'none'
      more.textContent = `+${count - shown}`
    }
    const fits = (size: number, shown: number) => {
      apply(size, shown)
      return list.scrollHeight <= list.clientHeight && list.scrollWidth <= list.clientWidth
    }
    const size = fitSize((candidate) => fits(candidate, count), MAX_TEAM_SIZE, MIN_TEAM_SIZE)
    if (fits(size, count)) return
    let low = 0
    let high = count - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (fits(MIN_TEAM_SIZE, middle)) low = middle
      else high = middle - 1
    }
    apply(MIN_TEAM_SIZE, low)
  }, [count])

  useLayoutEffect(() => {
    measure()
  }, [measure, teams])

  useEffect(() => {
    let current = true
    void document.fonts?.ready.then(() => {
      if (current) measure()
    })
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure())
    if (observer && ref.current) observer.observe(ref.current)
    return () => {
      current = false
      observer?.disconnect()
    }
  }, [measure])

  return ref
}

function TeamList({ teams }: { teams: Team[] }) {
  const ref = useTeamFit(teams.length, teams)
  return (
    <div
      ref={ref}
      aria-label="Drużyny"
      className="grid min-h-[90px] w-full flex-1 content-center justify-center gap-x-[1.2em] gap-y-[0.5em]"
    >
      {teams.map((team) => (
        <div key={team.id} className="flex min-w-0 items-center gap-[0.46em] whitespace-nowrap">
          <span
            className="h-[1.38em] w-[0.23em] flex-none"
            style={{ backgroundColor: teamColor(team.color) }}
          />
          <span className="font-bold">{team.name}</span>
        </div>
      ))}
      <div className="font-bold text-[#FBBF24]" style={{ display: 'none' }} />
    </div>
  )
}

export function LobbySlide({ quizName, teams }: { quizName: string; teams: Team[] | null }) {
  return (
    <SlideShell chrome={chromeOf({ kind: 'lobby', quizName, teams })}>
      <LobbyBody quizName={quizName} teams={teams} />
    </SlideShell>
  )
}

export function LobbyBody({ quizName, teams }: { quizName: string; teams: Team[] | null }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[40px] p-[64px]">
      <div className="flex h-[96px] w-[96px] flex-none items-center justify-center rounded-[24px] bg-[#4F46E5] text-[56px] font-extrabold text-[#FBBF24]">
        ?
      </div>
      <div className="flex min-h-0 w-full flex-col items-center gap-[16px] text-center">
        <p className="text-[22px] font-bold uppercase tracking-[0.14em] text-[#FBBF24]">
          Wieczór quizowy
        </p>
        <FitText
          as="h1"
          text={quizName}
          max={96}
          min={12}
          className="min-h-0 w-full font-extrabold leading-[1.05]"
        />
        <p className="text-[28px] text-[#C7D2FE]">9 kategorii · 45 pytań</p>
      </div>
      <div className="grid w-[960px] flex-none grid-cols-3 gap-[16px]">
        {rounds.map((round) => (
          <div
            key={round.title}
            className="rounded-b-[14px] border-t-[5px] bg-[#312E81] px-[20px] py-[18px] text-[20px]"
            style={{ borderTopColor: categoryColor(round.category) }}
          >
            <strong>{round.title}</strong>
            <br />
            <span className="text-[#C7D2FE]">{round.range}</span>
          </div>
        ))}
      </div>
      {teams && teams.length > 0 && <TeamList teams={teams} />}
      <p className="flex-none text-[24px] text-[#C7D2FE]">
        Weźcie długopisy i karty odpowiedzi – zaraz zaczynamy!
      </p>
    </div>
  )
}
