import { Fragment } from 'react'
import { Skeleton, TextSkeleton } from '@/components/Skeleton'
import { useWideScreen } from '@/quizzes/use-wide-screen'

const CATEGORIES = 9
const CLOSED_QUESTIONS = 4

const shape = 'animate-pulse bg-border text-transparent select-none'
const onPrimary = 'animate-pulse rounded-md bg-white/25'

function Status() {
  return (
    <p role="status" className="sr-only">
      Ładowanie…
    </p>
  )
}

function NavRow() {
  return (
    <div className="flex min-h-11 items-center gap-2.5 px-2.5">
      <Skeleton className="size-[26px] flex-none rounded-[7px]" />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-4 w-7" />
    </div>
  )
}

function Divider() {
  return (
    <div
      className={`${shape} mx-2 my-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium`}
    >
      ↳ Slajd z odpowiedziami
    </div>
  )
}

function DesktopEditorSkeleton() {
  return (
    <div data-editor-skeleton="desktop" className="min-h-screen bg-background">
      <Status />
      <header
        aria-hidden="true"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-3"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex min-h-11 items-center text-sm font-medium">
            <TextSkeleton>← Wszystkie quizy</TextSkeleton>
          </div>
          <Skeleton className="h-11 w-[306px] max-w-[70vw] rounded-[10px] xl:h-[42px]" />
          <div className={`${shape} rounded-[999px] px-2.5 py-1 text-[13px]`}>
            ✓ Zapisano wszystkie zmiany
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <div
            className={`${shape} inline-flex min-h-11 items-center rounded-[10px] border border-transparent px-3.5 text-sm font-medium`}
          >
            Usuń quiz
          </div>
          <div
            className={`${shape} inline-flex min-h-11 items-center rounded-[10px] px-[18px] text-sm font-bold`}
          >
            ▶ Rozpocznij grę
          </div>
        </div>
      </header>
      <div
        aria-hidden="true"
        className="mx-auto box-content flex max-w-[1360px] flex-wrap gap-6 p-6"
      >
        <div className="box-border flex max-w-full flex-[1_1_270px] flex-col gap-1 self-start rounded-[14px] border border-border bg-card p-4">
          <div className="px-2 pt-1 pb-2 text-xs font-bold tracking-[0.06em] uppercase">
            <TextSkeleton>Struktura · 0/48</TextSkeleton>
          </div>
          {Array.from({ length: CATEGORIES }, (_, index) => (
            <Fragment key={index}>
              <NavRow />
              {(index + 1) % 3 === 0 && <Divider />}
            </Fragment>
          ))}
          <NavRow />
        </div>
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <div className="flex flex-wrap items-end gap-4 rounded-l-none rounded-r-[14px] border border-l-[6px] border-border bg-card p-5">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5 text-[13px] font-semibold">
              <div>
                <TextSkeleton>Kategoria 1 · nazwa</TextSkeleton>
              </div>
              <Skeleton className="h-[50px] rounded-[10px]" />
            </div>
            <span className="pb-3.5 text-[13px]">
              <TextSkeleton>Runda 1</TextSkeleton>
            </span>
          </div>
          <div className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 text-base font-bold">
                <TextSkeleton>Pytanie 1</TextSkeleton>
              </p>
              <div className="flex items-center gap-1">
                <Skeleton className="size-11 rounded-[8px] xl:size-10" />
                <Skeleton className="size-11 rounded-[8px] xl:size-10" />
                <Skeleton className="size-11 rounded-[8px] xl:size-10" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 text-[13px] font-semibold">
              <div>
                <TextSkeleton>Treść pytania</TextSkeleton>
              </div>
              <Skeleton className="h-16 rounded-[10px]" />
            </div>
            <div className="flex flex-col gap-1.5 text-[13px] font-semibold">
              <div>
                <TextSkeleton>Poprawna odpowiedź</TextSkeleton>
              </div>
              <Skeleton className="h-[46px] rounded-[10px]" />
            </div>
            <div className="flex flex-col gap-2 text-[13px] font-semibold">
              <div>
                <TextSkeleton>Multimedia</TextSkeleton>
              </div>
              <Skeleton className="h-[46px] w-[226px] rounded-[10px] xl:h-[42px]" />
            </div>
          </div>
          {Array.from({ length: CLOSED_QUESTIONS }, (_, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-card px-5 py-3.5"
            >
              <span className="flex-none text-sm font-bold">
                <TextSkeleton>{`P${index + 2}`}</TextSkeleton>
              </span>
              <div className="min-w-0 flex-[1_1_260px]">
                <Skeleton className="h-5 w-40" />
              </div>
              <Skeleton className="h-[26px] w-8 rounded-[999px]" />
              <div
                className={`${shape} inline-flex min-h-11 items-center rounded-[10px] border border-transparent px-3.5 text-[13px] font-medium xl:min-h-10`}
              >
                Edytuj
              </div>
            </div>
          ))}
          <div className="flex flex-wrap justify-end gap-3">
            <div
              className={`${shape} inline-flex min-h-11 items-center rounded-[10px] border border-transparent px-4 text-sm font-medium`}
            >
              Kategoria 2 →
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function PhoneEditorSkeleton() {
  return (
    <div data-editor-skeleton="phone" className="flex min-h-dvh flex-col bg-background">
      <Status />
      <header
        aria-hidden="true"
        className="sticky top-0 z-10 flex items-center gap-2 bg-primary px-3 py-2"
      >
        <div className="flex size-11 flex-none items-center justify-center">
          <div className={`${onPrimary} size-5`} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className={`${onPrimary} h-4 w-36`} />
          <div className={`${onPrimary} h-3 w-28`} />
        </div>
        <div className="flex size-11 flex-none items-center justify-center">
          <div className={`${onPrimary} h-1.5 w-5`} />
        </div>
      </header>
      <div aria-hidden="true" className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1.5 text-xs font-semibold">
          <div>
            <TextSkeleton>Kategoria</TextSkeleton>
          </div>
          <Skeleton className="h-11 rounded-[10px]" />
        </div>
        <div className="flex flex-col gap-1.5 text-xs font-semibold">
          <div>
            <TextSkeleton>Nazwa kategorii</TextSkeleton>
          </div>
          <Skeleton className="h-[46px] rounded-[10px]" />
        </div>
        <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-border bg-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="m-0 text-[15px] font-bold">
              <TextSkeleton>Pytanie 1</TextSkeleton>
            </p>
            <div className="flex items-center gap-1">
              <Skeleton className="size-11 rounded-[8px]" />
              <Skeleton className="size-11 rounded-[8px]" />
              <Skeleton className="size-11 rounded-[8px]" />
            </div>
          </div>
          <div className="flex flex-col gap-1 text-xs">
            <div>
              <TextSkeleton>Treść pytania</TextSkeleton>
            </div>
            <Skeleton className="h-[60px] rounded-[10px]" />
          </div>
          <div className="flex flex-col gap-1 text-xs">
            <div>
              <TextSkeleton>Poprawna odpowiedź</TextSkeleton>
            </div>
            <Skeleton className="h-[46px] rounded-[10px]" />
          </div>
          <div className="flex flex-col gap-2 text-[13px] font-semibold">
            <div>
              <TextSkeleton>Multimedia</TextSkeleton>
            </div>
            <Skeleton className="h-[46px] w-[226px] rounded-[10px]" />
          </div>
        </div>
        {Array.from({ length: CLOSED_QUESTIONS }, (_, index) => (
          <div
            key={index}
            className="flex min-h-[52px] items-center gap-2.5 rounded-[12px] border border-border bg-card px-3.5"
          >
            <span className="text-[13px] font-bold">
              <TextSkeleton>{`P${index + 2}`}</TextSkeleton>
            </span>
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-40" />
            </div>
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="sticky bottom-0 z-10 border-t border-border bg-card px-4 pt-3 pb-6"
      >
        <Skeleton className="h-12 rounded-[12px]" />
        <div className="mt-2 flex justify-center">
          <Skeleton className="h-[18px] w-56" />
        </div>
      </div>
    </div>
  )
}

export function EditorSkeleton() {
  return useWideScreen() ? <DesktopEditorSkeleton /> : <PhoneEditorSkeleton />
}
