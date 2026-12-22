import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { editorQuery } from '@/editor/editor-data'
import { CreateQuizDialog } from '@/quizzes/CreateQuizDialog'
import { DeleteQuizDialog } from '@/quizzes/DeleteQuizDialog'
import { QuizCard } from '@/quizzes/QuizCard'
import { QuizListSkeleton } from '@/quizzes/QuizzesSkeleton'
import {
  createQuiz,
  deleteQuiz,
  quizzesQuery,
  visibleQuizzes,
  type QuizSort,
} from '@/quizzes/quizzes'
import { relativeTime } from '@/quizzes/relative-time'

const fieldClass =
  'h-11 rounded-[10px] border border-input bg-card text-base text-foreground md:text-base xl:text-[15px]'

export function QuizzesPage({
  userId,
  displayName,
  email,
  onSignOut,
}: {
  userId: string
  displayName: string
  email: string
  onSignOut: () => Promise<void>
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const quizzes = useQuery(quizzesQuery(userId))
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<QuizSort>('edited')
  const [creating, setCreating] = useState(false)
  const [toDelete, setToDelete] = useState<{ id: string; name: string } | null>(null)

  const opener = useRef<HTMLElement | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  function restoreFocus(event: Event) {
    event.preventDefault()
    const target = opener.current?.isConnected ? opener.current : heading.current
    target?.focus()
    opener.current = null
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: quizzesQuery(userId).queryKey })

  async function create(name: string) {
    const id = await createQuiz(name)
    await refresh()
    await navigate({ to: '/quizzes/$quizId/edit', params: { quizId: id } })
  }

  async function remove() {
    if (!toDelete) return
    await deleteQuiz(userId, toDelete.id)
    queryClient.removeQueries({ queryKey: editorQuery(toDelete.id).queryKey })
    await refresh()
    setToDelete(null)
  }

  const all = quizzes.data
  const shown = all ? visibleQuizzes(all, search, sort) : []
  const now = new Date(quizzes.dataUpdatedAt)

  let content
  if (!all && quizzes.isError) {
    content = (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="m-0 text-[15px] text-destructive">
          Nie udało się wczytać danych.
        </p>
        <Button
          type="button"
          onClick={() => void quizzes.refetch()}
          disabled={quizzes.isFetching}
          className="h-auto min-h-11 rounded-[10px] px-5 text-[15px] font-semibold"
        >
          Spróbuj ponownie
        </Button>
      </div>
    )
  } else if (!all) {
    content = <QuizListSkeleton />
  } else if (all.length === 0) {
    content = (
      <p className="m-0 text-[15px] text-muted-foreground">
        Nie masz jeszcze żadnych quizów. Utwórz pierwszy!
      </p>
    )
  } else if (shown.length === 0) {
    content = (
      <p className="m-0 text-[15px] text-muted-foreground">
        Brak quizów pasujących do wyszukiwania.
      </p>
    )
  } else {
    content = (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-5">
        {shown.map((quiz) => (
          <QuizCard
            key={quiz.id}
            id={quiz.id}
            name={quiz.name}
            editedLabel={relativeTime(quiz.updated_at, now)}
            completedQuestions={quiz.completed_questions}
            isFinished={quiz.is_finished}
            openLink={
              <Link to="/quizzes/$quizId/edit" params={{ quizId: quiz.id }}>
                Otwórz
              </Link>
            }
            playLink={
              <Link to="/quizzes/$quizId/play" params={{ quizId: quiz.id }}>
                ▶ Graj
              </Link>
            }
            onDelete={(trigger) => {
              opener.current = trigger
              setToDelete({ id: quiz.id, name: quiz.name })
            }}
          />
        ))}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader displayName={displayName} email={email} onSignOut={onSignOut} />
      <main className="mx-auto box-content flex max-w-[1200px] flex-col gap-6 px-8 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 text-[32px] font-extrabold outline-none"
            >
              Moje quizy
            </h1>
            <p className="mt-1.5 mb-0 text-[15px] text-muted-foreground">
              Widzisz tylko quizy utworzone na swoim koncie.
            </p>
          </div>
          <Button
            type="button"
            onClick={(event) => {
              opener.current = event.currentTarget
              setCreating(true)
            }}
            className="h-auto min-h-11 gap-2 rounded-[10px] px-5 text-[15px] font-semibold"
          >
            + Nowy quiz
          </Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5 text-[13px] text-muted-foreground">
            Szukaj
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Szukaj quizów…"
              className={`${fieldClass} px-3.5`}
            />
          </label>
          <label className="flex min-w-0 flex-[0_1_220px] flex-col gap-1.5 text-[13px] text-muted-foreground">
            Sortuj według
            <div className="relative">
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as QuizSort)}
                className={`${fieldClass} w-full appearance-none pr-10 pl-3.5`}
              >
                <option value="edited">Ostatnio edytowane</option>
                <option value="name">Nazwa</option>
                <option value="finished">Gotowe najpierw</option>
              </select>
              <ChevronDown
                aria-hidden="true"
                data-sort-chevron=""
                className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </label>
        </div>
        {content}
      </main>
      <CreateQuizDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={create}
        onCloseAutoFocus={restoreFocus}
      />
      <DeleteQuizDialog
        quiz={toDelete}
        onCancel={() => setToDelete(null)}
        onDelete={remove}
        onCloseAutoFocus={restoreFocus}
      />
    </div>
  )
}
