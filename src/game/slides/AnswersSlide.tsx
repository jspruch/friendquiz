import { isBlank } from '@/editor/blank'
import { RichText } from '@/editor/RichText'
import { firstCategoryOf } from '../rounds'
import { chromeOf } from './chrome'
import { FitText } from './FitText'
import { SlideShell } from './SlideShell'
import { categoryColor, categoryTitle } from './slide-utils'
import { useFit } from './use-fit'

const ANSWER_MIN = 14
const revealIn = 'animate-in fade-in slide-in-from-bottom-2 duration-350 ease-out motion-reduce:animate-none'

type Column = {
  position: number
  name: string
  items: { question: string; answer: string | null }[]
}

function AnswerColumn({ column }: { column: Column }) {
  const { ref, size } = useFit<HTMLOListElement>(24, ANSWER_MIN, '[data-answer]')
  return (
    <section className="flex max-h-full flex-col overflow-hidden rounded-[14px] bg-[#312E81]">
      <FitText
        as="h2"
        text={`${column.position}. ${categoryTitle(column.position, column.name)}`}
        max={20}
        min={10}
        className="flex-none px-[18px] py-[14px] font-bold"
        style={{ backgroundColor: categoryColor(column.position) }}
      />
      <ol ref={ref} className="min-h-0 overflow-hidden" style={{ fontSize: `${size}px` }}>
        {column.items.map((item, index) => (
          <li key={index} className="flex gap-[12px] border-t border-t-[#3730A3] px-[18px] py-[16px]">
            <span className="w-[18px] flex-none text-[18px] font-extrabold text-[#FBBF24]">
              {index + 1}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[16px] text-[#C7D2FE]">
                {isBlank(item.question) ? '\u00A0' : item.question}
              </div>
              {item.answer === null ? (
                <div key="hidden" data-answer data-hidden aria-hidden="true">
                  {'\u00A0'}
                </div>
              ) : (
                <div key="shown" data-answer className={revealIn}>
                  <RichText value={item.answer} />
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function AnswersBody({ round, categories }: { round: 1 | 2 | 3; categories: Column[] }) {
  const first = firstCategoryOf(round)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[24px] px-[48px] py-[32px]">
      <div className="flex flex-none items-baseline justify-between gap-[16px]">
        <h1 className="text-[44px] font-extrabold">
          Odpowiedzi · <span className="text-[#FBBF24]">Kategorie {first}–{first + 2}</span>
        </h1>
        <span className="text-[20px] text-[#C7D2FE]">Wymieńcie się kartami i sprawdzajcie!</span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-[minmax(0,1fr)] items-start gap-[24px]">
        {categories.map((column) => (
          <AnswerColumn key={column.position} column={column} />
        ))}
      </div>
    </div>
  )
}

export function AnswersSlide({
  quizName,
  round,
  categories,
}: {
  quizName: string
  round: 1 | 2 | 3
  categories: Column[]
}) {
  return (
    <SlideShell chrome={chromeOf({ kind: 'answers', quizName, round, categories })}>
      <AnswersBody round={round} categories={categories} />
    </SlideShell>
  )
}
