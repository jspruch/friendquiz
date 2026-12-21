import type { Team } from '../slide-types'
import { FitText } from './FitText'
import { categoryColor, teamColor } from './slide-utils'
import { useFit } from './use-fit'

const rounds = [
  { title: 'Runda 1', range: 'Kategorie 1–3', category: 1 },
  { title: 'Runda 2', range: 'Kategorie 4–6', category: 4 },
  { title: 'Runda 3', range: 'Kategorie 7–9', category: 7 },
]

function TeamList({ teams }: { teams: Team[] }) {
  const { ref, size } = useFit<HTMLDivElement>(26, 8)
  return (
    <div
      ref={ref}
      aria-label="Drużyny"
      className="flex min-h-0 w-full flex-1 flex-wrap content-center items-center justify-center gap-x-[1em] gap-y-[0.5em]"
      style={{ fontSize: `${size}px` }}
    >
      {teams.map((team) => (
        <div key={team.id} className="flex min-w-0 items-center gap-[0.46em]">
          <span
            className="h-[1.38em] w-[0.23em] flex-none"
            style={{ backgroundColor: teamColor(team.color) }}
          />
          <span className="font-bold">{team.name}</span>
        </div>
      ))}
    </div>
  )
}

export function LobbySlide({ quizName, teams }: { quizName: string; teams: Team[] | null }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-[40px] p-[64px]">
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
