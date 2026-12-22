import type { Guess } from '../slide-types'
import { chromeOf } from './chrome'
import { FitText } from './FitText'
import { SlideShell } from './SlideShell'
import { formatNumber, teamColor } from './slide-utils'
import { useFit } from './use-fit'

function columnsFor(count: number) {
  if (count <= 6) return 1
  if (count <= 12) return 2
  return 3
}

function GuessList({ guesses }: { guesses: Guess[] }) {
  const { ref, size } = useFit<HTMLUListElement>(26, 12)
  const ordered = [...guesses].sort(
    (a, b) => (a.difference ?? Infinity) - (b.difference ?? Infinity),
  )
  return (
    <ul
      ref={ref}
      className="grid min-h-0 w-full flex-1 content-start text-left gap-x-[2em] gap-y-[0.4em]"
      style={{
        fontSize: `${size}px`,
        gridTemplateColumns: `repeat(${columnsFor(ordered.length)}, minmax(0, 1fr))`,
      }}
    >
      {ordered.map((entry) => {
        const tag = `flex-none rounded-full px-[0.6em] py-[0.1em] text-[0.7em] font-extrabold ${
          entry.consolation ? 'bg-[#FBBF24] text-[#1E1B4B]' : 'bg-[#1E1B4B] text-[#FBBF24]'
        }`
        return (
          <li
            key={entry.team.id}
            className={`flex items-center gap-[0.5em] rounded-[0.4em] px-[0.5em] py-[0.15em] ${entry.consolation ? 'bg-[#1E1B4B] text-white' : ''}`}
          >
            <span
              className="h-[1.38em] w-[0.23em] flex-none"
              style={{ backgroundColor: teamColor(entry.team.color) }}
            />
            <span className="min-w-0 flex-1 font-bold">{entry.team.name}</span>
            {entry.guess === null || entry.difference === null ? (
              <span className="flex-none text-[0.75em] text-[#422006]">brak odpowiedzi</span>
            ) : (
              <>
                <span className="flex-none font-extrabold">{formatNumber(entry.guess)}</span>
                <span
                  className={`flex-none text-[0.75em] ${entry.consolation ? 'text-[#C7D2FE]' : 'text-[#422006]'}`}
                >
                  różnica {formatNumber(entry.difference)}
                </span>
              </>
            )}
            {entry.place !== null && <span className={tag}>{entry.place}. miejsce</span>}
            {entry.consolation && <span className={tag}>Nagroda pocieszenia</span>}
          </li>
        )
      })}
    </ul>
  )
}

type TieBreakAnswerProps = { text: string; answer: number; guesses: Guess[] }

export function TieBreakAnswerSlide(props: TieBreakAnswerProps & { quizName: string }) {
  const { quizName, text, answer, guesses } = props
  return (
    <SlideShell chrome={chromeOf({ kind: 'tiebreak-answer', quizName, text, answer, guesses })}>
      <TieBreakAnswerBody text={text} answer={answer} guesses={guesses} />
    </SlideShell>
  )
}

export function TieBreakAnswerBody({ text, answer, guesses }: TieBreakAnswerProps) {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-[20px] px-[96px] py-[32px] text-center">
        <FitText
          as="p"
          text={text}
          max={26}
          min={12}
          className="min-h-0 w-full flex-none font-medium text-[#422006]"
          style={{ maxHeight: 96 }}
        />
        <div className="flex flex-none flex-col items-center gap-[4px]">
          <p className="text-[28px] font-bold">Poprawna odpowiedź</p>
          <FitText
            as="h1"
            text={formatNumber(answer)}
            max={120}
            min={40}
            className="w-[1200px] max-w-full font-extrabold leading-none"
          />
        </div>
        <GuessList guesses={guesses} />
      </div>
    </>
  )
}
