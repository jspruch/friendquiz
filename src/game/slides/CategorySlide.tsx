import { chromeOf } from './chrome'
import { FitText } from './FitText'
import { SlideShell } from './SlideShell'
import { categoryTitle } from './slide-utils'

export function CategoryBody({ position, name }: { position: number; name: string }) {
  return (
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
  )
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
    <SlideShell chrome={chromeOf({ kind: 'category', quizName, position, name })}>
      <CategoryBody position={position} name={name} />
    </SlideShell>
  )
}
