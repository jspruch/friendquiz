import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { Link } from '@tanstack/react-router'
import { SelectChevron, selectWithChevron } from '@/components/SelectChevron'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isBlank } from '@/editor/blank'
import { categoryBarClasses, categoryIndex } from '@/editor/category-colors'
import { editButtonId } from '@/editor/clear-button-id'
import type { Category, EditorData } from '@/editor/editor-data'
import { idleImage, type ImageStatus } from '@/editor/image-status'
import { MediaEditor } from '@/editor/MediaEditor'
import { SaveToast } from '@/editor/SaveToast'
import { QuestionCard } from '@/editor/QuestionCard'
import { QuestionRow } from '@/editor/QuestionRow'
import { TieBreakerCard } from '@/editor/TieBreakerCard'
import type { Question, QuestionPatch } from '@/editor/types'
import { useAutosavedText } from '@/editor/useAutosavedText'
import { TIE_BREAKERS, TOTAL_QUESTIONS } from '@/lib/quiz-shape'
import { START_HINT } from '@/quizzes/editor-copy'
import { QuizNameField } from '@/quizzes/QuizNameField'

export type Target = number | 'tb'
export type MoveResult = 'moved' | 'failed' | 'skipped'

const SCROLL_DELAY_MS = 300

function byPosition(a: { position: number }, b: { position: number }) {
  return a.position - b.position
}

function typesText(element: EventTarget | null) {
  if (!(element instanceof HTMLElement)) return false
  if (element instanceof HTMLTextAreaElement) return true
  if (element.matches('[contenteditable="true"]')) return true
  if (!(element instanceof HTMLInputElement)) return false
  return !['checkbox', 'radio', 'file', 'button', 'submit'].includes(element.type)
}

function Progress({ total }: { total: number }) {
  return (
    <div data-progress="" className="text-xs text-[#E0E7FF]">
      {total}/{TOTAL_QUESTIONS} pytań
    </div>
  )
}

function useHeight(ref: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setHeight(element.offsetHeight)
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return height
}

function MoreMenu({
  onRename,
  onDelete,
  trigger,
}: {
  onRename: () => void
  onDelete: () => void
  trigger: RefObject<HTMLButtonElement | null>
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, trigger])

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const index = items.indexOf(document.activeElement as HTMLElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    items[(index + step + items.length) % items.length]?.focus()
  }

  function choose(action: () => void) {
    setOpen(false)
    action()
  }

  const itemClass =
    'flex min-h-11 w-full cursor-pointer items-center border-0 bg-transparent px-4 text-left text-sm'

  return (
    <div
      ref={root}
      onBlur={(event) => {
        const next = event.relatedTarget
        if (next instanceof Node && !event.currentTarget.contains(next)) setOpen(false)
      }}
      className="relative"
    >
      <button
        ref={trigger}
        type="button"
        aria-label="Więcej opcji"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-xl text-white"
      >
        ⋯
      </button>
      {open && (
        <div
          role="menu"
          onKeyDown={onMenuKeyDown}
          className="absolute top-full right-0 z-20 mt-1 flex w-56 flex-col overflow-hidden rounded-xl border border-border bg-card py-1 text-foreground shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => choose(onRename)}
            className={`${itemClass} text-foreground`}
          >
            Zmień nazwę quizu
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => choose(onDelete)}
            className={`${itemClass} text-[#B91C1C]`}
          >
            Usuń quiz
          </button>
        </div>
      )}
    </div>
  )
}

function CategoryNameField({
  id,
  name,
  onNameChange,
}: {
  id: string
  name: string
  onNameChange: (name: string) => Promise<void>
}) {
  const field = useAutosavedText(`category:${id}:name`, name, onNameChange)
  return (
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
      Nazwa kategorii
      <Input
        type="text"
        maxLength={100}
        {...field}
        className="h-[46px] rounded-[10px] bg-card px-3 text-base font-bold text-foreground md:text-base"
      />
    </label>
  )
}

function MobileCategory({
  category,
  questions,
  onNameChange,
  onChange,
  images,
  onUpload,
  onMove,
  onClear,
  clearCounts,
  openQuestion,
  onOpenQuestion,
  onCloseQuestion,
}: {
  onCloseQuestion: (number: number) => void
  category: Category
  questions: Question[]
  openQuestion?: number
  onOpenQuestion: (number: number) => void
  onNameChange: (name: string) => Promise<void>
  onChange: (id: string, patch: QuestionPatch) => Promise<void>
  images: Record<string, ImageStatus>
  onUpload: (id: string, file: File) => void
  onMove: (id: string, direction: 'up' | 'down') => Promise<MoveResult>
  onClear: (id: string) => void
  clearCounts: Record<string, number>
}) {
  const [openId, setOpenId] = useState<string | null>(
    () =>
      (openQuestion === undefined ? undefined : questions[openQuestion - 1]?.id) ??
      questions.find((question) => !question.is_complete)?.id ??
      null,
  )
  const [focused, setFocused] = useState<{ id: string; clears: number } | null>(null)
  const [moveFailed, setMoveFailed] = useState(false)
  const focusRow = useRef<string | null>(null)

  useEffect(() => {
    if (focusRow.current === null) return
    document.getElementById(editButtonId(focusRow.current))?.focus()
    focusRow.current = null
  })

  async function move(id: string, direction: 'up' | 'down') {
    const result = await onMove(id, direction)
    if (result !== 'skipped') setMoveFailed(result === 'failed')
  }

  return (
    <>
      <CategoryNameField
        key={category.id}
        id={category.id}
        name={category.name}
        onNameChange={onNameChange}
      />
      {moveFailed && (
        <p role="alert" className="m-0 text-[13px] text-destructive">
          Nie udało się zmienić kolejności. Spróbuj ponownie.
        </p>
      )}
      {questions.map((question, index) => {
        const clears = clearCounts[question.id] ?? 0
        return openId === question.id ? (
          <QuestionCard
            key={`${question.id}:${clears}`}
            phone
            question={question}
            number={index + 1}
            canMoveUp={index > 0}
            canMoveDown={index < questions.length - 1}
            onChange={(patch) => onChange(question.id, patch)}
            media={
              <MediaEditor
                compact
                question={question}
                image={images[question.id] ?? idleImage}
                onChange={(patch) => onChange(question.id, patch)}
                onUpload={(file) => onUpload(question.id, file)}
              />
            }
            onMove={(direction) => void move(question.id, direction)}
            focusText={focused?.id === question.id && focused.clears === clears}
            onClear={() => onClear(question.id)}
            onCollapse={() => {
              focusRow.current = question.id
              setOpenId(null)
              onCloseQuestion(index + 1)
            }}
          />
        ) : (
          <QuestionRow
            key={question.id}
            id={question.id}
            phone
            number={index + 1}
            text={question.text}
            mediaType={question.media_type}
            imagePath={question.image_path}
            youtubeUrl={question.youtube_url}
            imageVersion={images[question.id]?.version ?? 0}
            onEdit={() => {
              setOpenId(question.id)
              setFocused({ id: question.id, clears })
              onOpenQuestion(index + 1)
            }}
          />
        )
      })}
    </>
  )
}

function MobileTieBreakers({
  questions,
  onChange,
  images,
  onUpload,
}: {
  questions: Question[]
  onChange: (id: string, patch: QuestionPatch) => Promise<void>
  images: Record<string, ImageStatus>
  onUpload: (id: string, file: File) => void
}) {
  return (
    <>
      {questions.map((question) => (
        <TieBreakerCard
          key={question.id}
          question={question}
          onChange={(patch) => onChange(question.id, patch)}
          media={
            <MediaEditor
              compact
              question={question}
              image={images[question.id] ?? idleImage}
              onChange={(patch) => onChange(question.id, patch)}
              onUpload={(file) => onUpload(question.id, file)}
            />
          }
        />
      ))}
    </>
  )
}

export function MobileEditor({
  quizId,
  data,
  current,
  onSelect,
  onSaveQuizName,
  onDelete,
  onCategoryNameChange,
  onChange,
  images,
  onUpload,
  onMove,
  onClear,
  clearCounts,
  openQuestion,
  onOpenQuestion,
  onCloseQuestion,
}: {
  quizId: string
  data: EditorData
  openQuestion?: number
  onOpenQuestion: (number: number) => void
  onCloseQuestion: (number: number) => void
  current: Target
  onSelect: (target: Target) => void
  onSaveQuizName: (name: string) => Promise<void>
  onDelete: () => void
  onCategoryNameChange: (id: string, name: string) => Promise<void>
  onChange: (id: string, patch: QuestionPatch) => Promise<void>
  images: Record<string, ImageStatus>
  onUpload: (id: string, file: File) => void
  onMove: (list: Question[], id: string, direction: 'up' | 'down') => Promise<MoveResult>
  onClear: (id: string) => void
  clearCounts: Record<string, number>
}) {
  const [renaming, setRenaming] = useState(false)
  const [typing, setTyping] = useState(false)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const menuButton = useRef<HTMLButtonElement>(null)
  const startBar = useRef<HTMLDivElement>(null)
  const startBarHeight = useHeight(startBar)

  useEffect(() => () => clearTimeout(scrollTimer.current), [])

  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const field = event.target
    if (!typesText(field)) return
    setTyping(true)
    clearTimeout(scrollTimer.current)
    if (field instanceof HTMLElement && field.closest('header')) return
    scrollTimer.current = setTimeout(() => {
      field.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, SCROLL_DELAY_MS)
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!typesText(event.relatedTarget)) setTyping(false)
  }

  const categories = [...data.categories].sort(byPosition)
  const inCategory = (category: Category) =>
    data.questions.filter((question) => question.category_id === category.id).sort(byPosition)
  const tieBreakers = data.questions
    .filter((question) => question.category_id === null)
    .sort(byPosition)
  const category =
    current === 'tb'
      ? undefined
      : (categories.find((item) => item.position === current) ?? categories[0])
  const target: Target = current === 'tb' ? 'tb' : (category?.position ?? 1)
  const categoryQuestions = category ? inCategory(category) : []
  const total = data.questions.filter((question) => question.is_complete).length
  const finished = data.quiz.is_finished
  const barColor =
    target === 'tb' ? 'border-l-[#A16207]' : categoryBarClasses[categoryIndex(target)]

  return (
    <div
      onFocus={onFocus}
      onBlur={onBlur}
      className="flex min-h-dvh flex-col bg-background text-foreground"
    >
      <h1 className="sr-only">Edytor quizu</h1>
      <header className="sticky top-0 z-10 flex items-center gap-2 bg-primary px-3 py-2 text-white">
        <Link
          to="/quizzes"
          aria-label="Wróć do listy quizów"
          className="flex size-11 flex-none items-center justify-center text-xl text-white no-underline hover:text-white"
        >
          ←
        </Link>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <QuizNameField
              id={data.quiz.id}
              name={data.quiz.name}
              onSave={onSaveQuizName}
              autoFocus
              onDone={(next) => {
                setRenaming(false)
                if (next === null) menuButton.current?.focus()
              }}
              className="h-11 rounded-[10px] bg-card px-3 text-base font-bold text-foreground md:text-base"
            />
          ) : (
            <div className="truncate text-base font-bold">{data.quiz.name}</div>
          )}
          <Progress total={total} />
        </div>
        <MoreMenu trigger={menuButton} onRename={() => setRenaming(true)} onDelete={onDelete} />
      </header>
      <main className="flex flex-1 flex-col gap-3 p-4">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
          Kategoria
          <div className="relative">
            <select
              aria-label="Wybierz kategorię"
              value={String(target)}
              onChange={(event) =>
                onSelect(event.target.value === 'tb' ? 'tb' : Number(event.target.value))
              }
              className={`h-11 rounded-l-none rounded-r-[10px] border border-l-[6px] border-input bg-card pl-3 text-base font-normal text-foreground ${selectWithChevron} ${barColor}`}
            >
              {categories.map((item) => (
                <option key={item.position} value={item.position}>
                  {item.position} · {isBlank(item.name) ? `Kategoria ${item.position}` : item.name.trim()} (
                  {inCategory(item).filter((question) => question.is_complete).length}/5)
                </option>
              ))}
              <option value="tb">
                {`★ Dogrywka (${tieBreakers.filter((question) => question.is_complete).length}/${TIE_BREAKERS})`}
              </option>
            </select>
            <SelectChevron />
          </div>
        </label>
        {category ? (
          <MobileCategory
            key={category.id}
            category={category}
            questions={categoryQuestions}
            onNameChange={(name) => onCategoryNameChange(category.id, name)}
            onChange={onChange}
            images={images}
            onUpload={onUpload}
            onMove={(id, direction) => onMove(categoryQuestions, id, direction)}
            onClear={onClear}
            clearCounts={clearCounts}
            openQuestion={openQuestion}
            onOpenQuestion={onOpenQuestion}
            onCloseQuestion={onCloseQuestion}
          />
        ) : (
          <MobileTieBreakers
            questions={tieBreakers}
            onChange={onChange}
            images={images}
            onUpload={onUpload}
          />
        )}
      </main>
      <div
        ref={startBar}
        className={`${typing ? '' : 'sticky bottom-0 z-10 '}border-t border-border bg-card px-4 pt-3 pb-6`}
      >
        {finished ? (
          <Link
            to="/quizzes/$quizId/play"
            params={{ quizId }}
            className="flex min-h-12 items-center justify-center rounded-[12px] bg-brand-yellow text-[15px] font-bold text-foreground no-underline hover:bg-brand-yellow/90 hover:text-foreground"
          >
            ▶ Rozpocznij grę
          </Link>
        ) : (
          <>
            <Button
              type="button"
              disabled
              aria-describedby="start-hint"
              className="h-auto min-h-12 w-full rounded-[12px] bg-brand-yellow text-[15px] font-bold text-foreground hover:bg-brand-yellow/90"
            >
              ▶ Rozpocznij grę
            </Button>
            <p id="start-hint" className="m-0 mt-2 text-center text-xs text-muted-foreground">
              {START_HINT}
            </p>
          </>
        )}
      </div>
      <SaveToast
        className="right-4"
        style={{ bottom: typing ? 16 : startBarHeight + 12 }}
      />
    </div>
  )
}
