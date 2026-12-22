import { useState } from 'react'
import type { HeaderSpec } from './chrome'
import { FitText } from './FitText'
import { categoryColor } from './slide-utils'

const swapIn = 'animate-in fade-in slide-in-from-bottom-2 duration-350 ease-out motion-reduce:animate-none'
const colorChange = 'transition-colors duration-350 ease-in-out motion-reduce:transition-none'
const HEIGHT = 'h-[73px]'

function useChanges(value: string | number): number {
  const [seen, setSeen] = useState({ value, changes: 0 })
  if (seen.value !== value) setSeen({ value, changes: seen.changes + 1 })
  return seen.value === value ? seen.changes : seen.changes + 1
}

function SwapText({
  text,
  animated,
  className = '',
}: {
  text: string
  animated: boolean
  className?: string
}) {
  const changes = useChanges(text)
  return (
    <span
      key={changes}
      className={`inline-block ${className} ${animated && changes > 0 ? swapIn : ''}`}
    >
      {text}
    </span>
  )
}

function segmentColor(index: number, position: number) {
  if (index < position - 1) return categoryColor(index + 1)
  if (index === position - 1) return '#FBBF24'
  return '#3730A3'
}

function dotColor(index: number, number: number) {
  if (index + 1 < number) return '#A5B4FC'
  if (index + 1 === number) return '#FBBF24'
  return '#3730A3'
}

function Bar({ spec, animated }: { spec: Extract<HeaderSpec, { kind: 'bar' }>; animated: boolean }) {
  return (
    <div
      className={`flex flex-none items-center justify-between gap-6 border-b px-[48px] ${HEIGHT} ${colorChange}`}
      style={{ borderBottomColor: spec.bordered ? '#312E81' : 'transparent' }}
    >
      <SwapText
        text={spec.quizName}
        animated={animated}
        className="min-w-0 truncate text-[20px] font-bold"
      />
      {spec.category !== null && (
        <div aria-label="Postęp kategorii" role="group" className="flex flex-none gap-[8px]">
          {Array.from({ length: 9 }, (_, index) => (
            <span
              key={index}
              className={`h-[8px] w-[36px] rounded-[4px] ${colorChange}`}
              style={{ backgroundColor: segmentColor(index, spec.category ?? 0) }}
            />
          ))}
        </div>
      )}
      <SwapText
        text={spec.right}
        animated={animated}
        className={`flex-none text-[20px] ${colorChange} ${spec.accent ? 'font-semibold text-[#FBBF24]' : 'text-[#C7D2FE]'}`}
      />
    </div>
  )
}

function QuestionBar({
  spec,
  animated,
}: {
  spec: Extract<HeaderSpec, { kind: 'question' }>
  animated: boolean
}) {
  const titleChanges = useChanges(spec.categoryTitle)
  return (
    <div
      className={`flex flex-none items-center justify-between gap-[16px] border-b border-b-[#312E81] px-[48px] ${HEIGHT}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-[16px]">
        <span
          className={`flex-none rounded-full px-[14px] py-[6px] text-[16px] font-bold ${colorChange}`}
          style={{ backgroundColor: categoryColor(spec.categoryPosition) }}
        >
          <SwapText text={`Kategoria ${spec.categoryPosition} / 9`} animated={animated} />
        </span>
        <FitText
          key={titleChanges}
          as="span"
          text={spec.categoryTitle}
          max={26}
          min={10}
          className={`min-w-0 flex-1 whitespace-nowrap font-bold ${animated && titleChanges > 0 ? swapIn : ''}`}
        />
      </div>
      <div className="flex flex-none items-center gap-[16px]">
        <span className="text-[22px] text-[#C7D2FE]">
          Pytanie{' '}
          <strong className="text-[#FBBF24]">
            <SwapText text={String(spec.number)} animated={animated} />
          </strong>{' '}
          / 5
        </span>
        <div aria-label="Postęp pytań" role="group" className="flex gap-[6px]">
          {Array.from({ length: 5 }, (_, index) => (
            <span
              key={index}
              className={`h-[14px] w-[14px] rounded-full ${colorChange}`}
              style={{ backgroundColor: dotColor(index, spec.number) }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export function SlideHeader({ spec, animated = false }: { spec: HeaderSpec; animated?: boolean }) {
  return spec.kind === 'bar' ? (
    <Bar spec={spec} animated={animated} />
  ) : (
    <QuestionBar spec={spec} animated={animated} />
  )
}
