import { FitText } from './FitText'
import { SlideTopBar } from './SlideTopBar'
import { categoryColor, categoryTitle, roundOf } from './slide-utils'

function segmentColor(index: number, position: number) {
  if (index < position - 1) return categoryColor(index + 1)
  if (index === position - 1) return '#FBBF24'
  return '#3730A3'
}

export function CategorySlide({
  quizName,
  position,
  name,
}: {
  quizName: string
  position: number
  name: string
}) {
  return (
    <div
      className="flex h-full w-full flex-col"
      style={{ backgroundColor: categoryColor(position) }}
    >
      <div className="bg-brand-dark">
        <SlideTopBar quizName={quizName} right={`Runda ${roundOf(position)}`} bordered={false}>
          <div aria-label="Postęp kategorii" role="group" className="flex flex-none gap-[8px]">
            {Array.from({ length: 9 }, (_, index) => (
              <span
                key={index}
                className="h-[8px] w-[36px] rounded-[4px]"
                style={{ backgroundColor: segmentColor(index, position) }}
              />
            ))}
          </div>
        </SlideTopBar>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[24px] p-[48px] text-center">
        <p className="flex-none text-[28px] font-bold uppercase tracking-[0.14em] text-white/90">
          Kategoria {position} z 9
        </p>
        <FitText
          as="h1"
          text={categoryTitle(position, name)}
          max={128}
          min={12}
          className="min-h-0 w-full font-extrabold leading-none"
        />
        <p className="flex-none rounded-full bg-[#FBBF24] px-[24px] py-[8px] text-[28px] font-semibold text-[#1E1B4B]">
          5 pytań
        </p>
      </div>
    </div>
  )
}
