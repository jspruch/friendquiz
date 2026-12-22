import { Logo } from '@/components/Logo'
import { Skeleton, TextSkeleton } from '@/components/Skeleton'

const CARDS = 8

const buttonShape =
  'inline-flex animate-pulse items-center justify-center rounded-[10px] bg-border text-transparent select-none'

function QuizCardSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-3.5 rounded-b-[14px] border border-t-[5px] border-border bg-card p-5">
      <Skeleton className="h-6 w-14 rounded-full" />
      <div className="flex flex-col gap-1">
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-1.5 flex-1 rounded-[3px]" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-11 flex-1 rounded-[10px]" />
        <Skeleton className="h-11 flex-[1.3] rounded-[10px]" />
        <Skeleton className="size-11 rounded-[10px]" />
      </div>
    </div>
  )
}

export function QuizListSkeleton() {
  return (
    <div data-quiz-list-skeleton="">
      <p role="status" className="sr-only">
        Ładowanie…
      </p>
      <div
        aria-hidden="true"
        className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-5"
      >
        {Array.from({ length: CARDS }, (_, index) => (
          <QuizCardSkeleton key={index} />
        ))}
      </div>
    </div>
  )
}

export function QuizzesPageSkeleton() {
  return (
    <div data-quizzes-skeleton="" className="min-h-screen bg-background">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-8 py-3.5">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="rounded-full bg-border px-2.5 py-1 text-[13px] font-medium text-secondary-foreground">
            Panel admina
          </span>
        </div>
        <div aria-hidden="true" className="flex items-center gap-2.5 text-sm">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="size-8 flex-none rounded-full" />
          <div
            className={`${buttonShape} min-h-10 flex-none border border-transparent px-3 text-[13px] font-medium max-xl:min-h-11`}
          >
            Wyloguj
          </div>
        </div>
      </header>
      <main className="mx-auto box-content flex max-w-[1200px] flex-col gap-6 px-8 py-10">
        <div aria-hidden="true" className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="m-0 text-[32px] font-extrabold">
              <TextSkeleton>Moje quizy</TextSkeleton>
            </p>
            <p className="mt-1.5 mb-0 text-[15px]">
              <TextSkeleton>Widzisz tylko quizy utworzone na swoim koncie.</TextSkeleton>
            </p>
          </div>
          <div className={`${buttonShape} min-h-11 gap-2 px-5 text-[15px] font-semibold`}>
            + Nowy quiz
          </div>
        </div>
        <div aria-hidden="true" className="flex flex-wrap gap-3">
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5 text-[13px]">
            <div>
              <TextSkeleton>Szukaj</TextSkeleton>
            </div>
            <Skeleton className="h-11 rounded-[10px]" />
          </div>
          <div className="flex min-w-0 flex-[0_1_220px] flex-col gap-1.5 text-[13px]">
            <div>
              <TextSkeleton>Sortuj według</TextSkeleton>
            </div>
            <Skeleton className="h-11 rounded-[10px]" />
          </div>
        </div>
        <QuizListSkeleton />
      </main>
    </div>
  )
}
