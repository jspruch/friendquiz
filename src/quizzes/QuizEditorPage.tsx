import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker, useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { SaveToast } from '@/editor/SaveToast'
import { CategoryHeader } from '@/editor/CategoryHeader'
import { CategoryNav } from '@/editor/CategoryNav'
import { ClearQuestionDialog } from '@/editor/ClearQuestionDialog'
import { MediaEditor } from '@/editor/MediaEditor'
import { QuestionCard } from '@/editor/QuestionCard'
import { QuestionRow } from '@/editor/QuestionRow'
import { TieBreakerCard } from '@/editor/TieBreakerCard'
import { SaveTrackerProvider, useSaveTracker } from '@/editor/autosave'
import { clearButtonId, editButtonId } from '@/editor/clear-button-id'
import {
  clearQuestion,
  editorQuery,
  loadFinished,
  renameCategory,
  renameQuiz,
  swapQuestions,
  updateQuestion,
  type Category,
  type EditorData,
} from '@/editor/editor-data'
import { idleImage, type ImageStatus } from '@/editor/image-status'
import { checkImage, ImageError, uploadImage } from '@/editor/images'
import type { Question, QuestionPatch } from '@/editor/types'
import { DeleteQuizDialog } from '@/quizzes/DeleteQuizDialog'
import { START_HINT } from '@/quizzes/editor-copy'
import { MobileEditor, type MoveResult, type Target } from '@/quizzes/MobileEditor'
import { useKeepFocusAcrossLayouts } from '@/quizzes/layout-focus'
import { QuizNameField } from '@/quizzes/QuizNameField'
import { useWideScreen } from '@/quizzes/use-wide-screen'
import { deleteQuiz, quizzesQuery } from '@/quizzes/quizzes'

const LEAVE_WARNING = 'Niektóre zmiany nie zostały zapisane. Wyjść mimo to?'

const navLinkClass =
  'inline-flex min-h-11 items-center rounded-[10px] border border-input bg-card px-4 text-sm font-medium text-[#3730A3] no-underline'

function byPosition(a: { position: number }, b: { position: number }) {
  return a.position - b.position
}

function CategoryView({
  quizId,
  category,
  questions,
  isFirst,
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
  quizId: string
  category: Category
  questions: Question[]
  isFirst: boolean
  openQuestion?: number
  onOpenQuestion: (number: number) => void
  onCloseQuestion: (number: number) => void
  onNameChange: (name: string) => Promise<void>
  onChange: (id: string, patch: QuestionPatch) => Promise<void>
  images: Record<string, ImageStatus>
  onUpload: (id: string, file: File) => void
  onMove: (id: string, direction: 'up' | 'down') => Promise<MoveResult>
  onClear: (id: string) => void
  clearCounts: Record<string, number>
}) {
  const [open, setOpen] = useState<Set<string>>(() => {
    const first = questions.find((question) => !question.is_complete)
    const named = openQuestion === undefined ? undefined : questions[openQuestion - 1]
    return new Set([first?.id, named?.id].filter((id): id is string => id !== undefined))
  })
  const [opened, setOpened] = useState<{ id: string; clears: number } | null>(null)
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
  const position = category.position

  return (
    <>
      <CategoryHeader
        key={category.id}
        id={category.id}
        position={position}
        name={category.name}
        onNameChange={onNameChange}
      />
      {moveFailed && (
        <p role="alert" className="m-0 text-[13px] text-destructive">
          Nie udało się zmienić kolejności. Spróbuj ponownie.
        </p>
      )}
      {questions.map((question, index) =>
        open.has(question.id) ? (
          <QuestionCard
            key={`${question.id}:${clearCounts[question.id] ?? 0}`}
            question={question}
            number={index + 1}
            canMoveUp={index > 0}
            canMoveDown={index < questions.length - 1}
            onChange={(patch) => onChange(question.id, patch)}
            media={
              <MediaEditor
                question={question}
                image={images[question.id] ?? idleImage}
                onChange={(patch) => onChange(question.id, patch)}
                onUpload={(file) => onUpload(question.id, file)}
              />
            }
            onMove={(direction) => void move(question.id, direction)}
            focusText={
              opened?.id === question.id && opened.clears === (clearCounts[question.id] ?? 0)
            }
            onClear={() => onClear(question.id)}
            onCollapse={() => {
              focusRow.current = question.id
              setOpen((current) => {
                const next = new Set(current)
                next.delete(question.id)
                return next
              })
              onCloseQuestion(index + 1)
            }}
          />
        ) : (
          <QuestionRow
            key={question.id}
            id={question.id}
            number={index + 1}
            text={question.text}
            mediaType={question.media_type}
            imagePath={question.image_path}
            youtubeUrl={question.youtube_url}
            imageVersion={images[question.id]?.version ?? 0}
            onEdit={() => {
              setOpen((current) => new Set(current).add(question.id))
              setOpened({ id: question.id, clears: clearCounts[question.id] ?? 0 })
              onOpenQuestion(index + 1)
            }}
          />
        ),
      )}
      <div className="flex flex-wrap justify-between gap-3">
        {isFirst ? (
          <span />
        ) : (
          <Link
            to="/quizzes/$quizId/edit"
            params={{ quizId }}
            search={{ c: position - 1 }}
            className={navLinkClass}
          >
            ← Kategoria {position - 1}
          </Link>
        )}
        <Link
          to="/quizzes/$quizId/edit"
          params={{ quizId }}
          search={{ c: position === 9 ? 'tb' : position + 1 }}
          className={navLinkClass}
        >
          {position === 9 ? 'Dogrywka →' : `Kategoria ${position + 1} →`}
        </Link>
      </div>
    </>
  )
}

function TieBreakerView({
  quizId,
  questions,
  onChange,
  images,
  onUpload,
}: {
  quizId: string
  questions: Question[]
  onChange: (id: string, patch: QuestionPatch) => Promise<void>
  images: Record<string, ImageStatus>
  onUpload: (id: string, file: File) => void
}) {
  return (
    <>
      <div className="rounded-l-none rounded-r-[14px] border border-l-[6px] border-border border-l-[#A16207] bg-card p-5">
        <h2 className="m-0 text-xl font-bold">Dogrywka</h2>
      </div>
      {questions.map((question) => (
        <TieBreakerCard
          key={question.id}
          question={question}
          onChange={(patch) => onChange(question.id, patch)}
          media={
            <MediaEditor
              question={question}
              image={images[question.id] ?? idleImage}
              onChange={(patch) => onChange(question.id, patch)}
              onUpload={(file) => onUpload(question.id, file)}
            />
          }
        />
      ))}
      <div className="flex flex-wrap justify-between gap-3">
        <Link
          to="/quizzes/$quizId/edit"
          params={{ quizId }}
          search={{ c: 9 }}
          className={navLinkClass}
        >
          ← Kategoria 9
        </Link>
      </div>
    </>
  )
}

function EditorBody({
  userId,
  quizId,
  current,
  openQuestion,
}: {
  userId: string
  quizId: string
  current: Target
  openQuestion?: number
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const tracker = useSaveTracker()
  const wide = useWideScreen()
  const { data } = useQuery(editorQuery(quizId))
  const [deleting, setDeleting] = useState(false)
  const [clearing, setClearing] = useState<string | null>(null)
  const [clearCounts, setClearCounts] = useState<Record<string, number>>({})
  const clearedId = useRef<string | null>(null)
  const leaving = useRef(false)
  const moving = useRef(false)
  const savesSent = useRef<Record<string, number>>({})
  const savesShown = useRef<Record<string, number>>({})
  const [images, setImages] = useState<Record<string, ImageStatus>>({})
  const uploadEpochs = useRef<Record<string, number>>({})
  const latestDrops = useRef<Record<string, File | undefined>>({})
  const runningUploads = useRef(new Set<Promise<void>>())
  const clearsInProgress = useRef(new Set<string>())
  const uploadsStopped = useRef(false)
  const finishedAsked = useRef(0)
  const finishedShown = useRef(0)
  const flushRef = useRef(tracker.flushAll)
  const key = editorQuery(quizId).queryKey
  const listKey = quizzesQuery(userId).queryKey

  function rememberQuestion(number: number) {
    if (current === 'tb' || number === openQuestion) return
    void navigate({
      to: '/quizzes/$quizId/edit',
      params: { quizId },
      search: { c: current, q: number },
      replace: true,
      resetScroll: false,
    })
  }

  function forgetQuestion(number: number) {
    if (current === 'tb' || number !== openQuestion) return
    void navigate({
      to: '/quizzes/$quizId/edit',
      params: { quizId },
      search: { c: current },
      replace: true,
      resetScroll: false,
    })
  }

  useKeepFocusAcrossLayouts(wide, rememberQuestion)

  useEffect(() => {
    flushRef.current = tracker.flushAll
  })

  useEffect(() => {
    function keepFileOutOfTheBrowser(event: DragEvent) {
      if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', keepFileOutOfTheBrowser)
    window.addEventListener('drop', keepFileOutOfTheBrowser)
    return () => {
      window.removeEventListener('dragover', keepFileOutOfTheBrowser)
      window.removeEventListener('drop', keepFileOutOfTheBrowser)
    }
  }, [])

  useEffect(
    () => () => {
      void flushRef
        .current()
        .then(() =>
          queryClient.invalidateQueries({ queryKey: quizzesQuery(userId).queryKey }),
        )
    },
    [queryClient, userId],
  )

  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: async ({ current: from, next }) => {
      if (leaving.current || from.pathname === next.pathname) return false
      await tracker.flushAll()
      if (tracker.getState() !== 'failed') return false
      return !window.confirm(LEAVE_WARNING)
    },
  })

  async function updateCache(update: (data: EditorData) => EditorData) {
    await queryClient.cancelQueries({ queryKey: key })
    queryClient.setQueryData<EditorData | null>(key, (old) => (old ? update(old) : old))
  }

  async function refreshFinished() {
    finishedAsked.current += 1
    const order = finishedAsked.current
    try {
      const finished = await loadFinished(quizId)
      if (order < finishedShown.current) return
      finishedShown.current = order
      await updateCache((old) => ({ ...old, quiz: { ...old.quiz, is_finished: finished } }))
    } catch {
      return
    }
  }

  function setImage(id: string, change: Partial<ImageStatus> | ((old: ImageStatus) => ImageStatus)) {
    setImages((all) => {
      const old = all[id] ?? idleImage
      return { ...all, [id]: typeof change === 'function' ? change(old) : { ...old, ...change } }
    })
  }

  async function cancelUploads(id: string) {
    uploadEpochs.current[id] = (uploadEpochs.current[id] ?? 0) + 1
    latestDrops.current[id] = undefined
    setImage(id, { uploading: false, error: null })
    await tracker.discard(`question:${id}:image`)
  }

  async function saveQuestion(id: string, patch: QuestionPatch) {
    if (patch.media_type !== undefined && patch.media_type !== 'image') await cancelUploads(id)
    const order = (savesSent.current[id] ?? 0) + 1
    savesSent.current[id] = order
    const saved = await updateQuestion(id, patch)
    const newest = order > (savesShown.current[id] ?? 0)
    if (newest) savesShown.current[id] = order
    await updateCache((old) => ({
      ...old,
      questions: old.questions.map((question) =>
        question.id === id
          ? { ...question, ...patch, ...(newest ? { is_complete: saved.is_complete } : {}) }
          : question,
      ),
    }))
    await refreshFinished()
  }

  async function uploadQuestionImage(id: string, file: File, wanted: () => boolean) {
    const newerDropWaiting = () => {
      const latestDrop = latestDrops.current[id]
      return latestDrop !== undefined && latestDrop !== file
    }
    setImage(id, { uploading: true, error: null })
    try {
      const latest = queryClient.getQueryData<EditorData | null>(key)
      const question = latest?.questions.find((item) => item.id === id)
      if (!latest || !question) throw new Error('The question is gone')
      let order = 0
      const saved = await uploadImage(userId, latest.quiz.id, question, file, () => {
        if (!wanted()) return false
        order = (savesSent.current[id] ?? 0) + 1
        savesSent.current[id] = order
        return true
      })
      if (!saved) return
      const newest = order > (savesShown.current[id] ?? 0)
      if (newest) savesShown.current[id] = order
      await updateCache((old) => ({
        ...old,
        questions: old.questions.map((item) =>
          item.id === id
            ? {
                ...item,
                media_type: saved.media_type,
                image_path: saved.image_path,
                image_name: saved.image_name,
                ...(newest ? { is_complete: saved.is_complete } : {}),
              }
            : item,
        ),
      }))
      if (latestDrops.current[id] === file) latestDrops.current[id] = undefined
      if (wanted()) {
        setImage(id, (old) => ({
          uploading: newerDropWaiting(),
          error: null,
          version: old.version + 1,
        }))
      } else {
        setImage(id, (old) => ({ ...old, version: old.version + 1 }))
      }
      await refreshFinished()
    } catch (failure) {
      if (!wanted() || newerDropWaiting()) return
      setImage(id, { uploading: false, error: 'upload' })
      throw failure
    }
  }

  async function runUpload(id: string, file: File) {
    const epoch = uploadEpochs.current[id] ?? 0
    const wanted = () => !uploadsStopped.current && (uploadEpochs.current[id] ?? 0) === epoch
    if (!wanted()) return
    const task = uploadQuestionImage(id, file, wanted)
    const settled = task.then(
      () => undefined,
      () => undefined,
    )
    runningUploads.current.add(settled)
    try {
      await task
    } finally {
      runningUploads.current.delete(settled)
    }
  }

  function dropImage(id: string, file: File) {
    if (uploadsStopped.current || clearsInProgress.current.has(id)) return
    try {
      checkImage(file)
    } catch (failure) {
      setImage(id, { error: failure instanceof ImageError && failure.code === 'size' ? 'size' : 'type' })
      return
    }
    latestDrops.current[id] = file
    setImage(id, { uploading: true, error: null })
    tracker.track<File | null>(`question:${id}:image`, file, {
      baseline: null,
      save: (next) => (next ? runUpload(id, next) : Promise.resolve()),
      equals: (a, b) => a === b,
      delayMs: 0,
    })
  }

  async function saveCategoryName(id: string, name: string) {
    await renameCategory(id, name)
    await updateCache((old) => ({
      ...old,
      categories: old.categories.map((category) =>
        category.id === id ? { ...category, name } : category,
      ),
    }))
    await refreshFinished()
  }

  async function saveQuizName(name: string) {
    await renameQuiz(quizId, name)
    await updateCache((old) => ({ ...old, quiz: { ...old.quiz, name } }))
    await refreshFinished()
  }

  async function move(
    list: Question[],
    id: string,
    direction: 'up' | 'down',
  ): Promise<MoveResult> {
    if (moving.current) return 'skipped'
    const index = list.findIndex((question) => question.id === id)
    const other = list[direction === 'up' ? index - 1 : index + 1]
    if (!other) return 'skipped'
    moving.current = true
    try {
      await swapQuestions(id, other.id)
      const first = list[index].position
      const second = other.position
      await updateCache((old) => ({
        ...old,
        questions: old.questions.map((question) =>
          question.id === id
            ? { ...question, position: second }
            : question.id === other.id
              ? { ...question, position: first }
              : question,
        ),
      }))
      return 'moved'
    } catch {
      return 'failed'
    } finally {
      moving.current = false
    }
  }

  async function confirmClear(id: string) {
    clearsInProgress.current.add(id)
    try {
      await cancelUploads(id)
      await tracker.discard(`question:${id}:`)
      const latest = queryClient.getQueryData<EditorData | null>(key)
      const question = latest?.questions.find((item) => item.id === id)
      if (!question) return
      const cleared = await clearQuestion(question, userId)
      await updateCache((old) => ({
        ...old,
        questions: old.questions.map((item) => (item.id === id ? cleared : item)),
      }))
      await refreshFinished()
      setClearCounts((counts) => ({ ...counts, [id]: (counts[id] ?? 0) + 1 }))
      setClearing(null)
    } finally {
      clearsInProgress.current.delete(id)
    }
  }

  function restoreClearFocus(event: Event) {
    event.preventDefault()
    const id = clearedId.current
    if (id) document.getElementById(clearButtonId(id))?.focus()
  }

  async function removeQuiz() {
    if (!data) return
    uploadsStopped.current = true
    try {
      await Promise.all([...runningUploads.current])
      await deleteQuiz(userId, data.quiz.id)
    } catch (failure) {
      uploadsStopped.current = false
      throw failure
    }
    leaving.current = true
    await navigate({ to: '/quizzes' })
    queryClient.removeQueries({ queryKey: key })
    await queryClient.invalidateQueries({ queryKey: listKey })
  }

  if (!data) return null

  const categories = [...data.categories].sort(byPosition)
  const inCategory = (category: Category) =>
    data.questions.filter((question) => question.category_id === category.id).sort(byPosition)
  const tieBreakers = data.questions.filter((question) => question.category_id === null).sort(byPosition)
  const category =
    current === 'tb' ? undefined : (categories.find((item) => item.position === current) ?? categories[0])
  const target: Target = current === 'tb' ? 'tb' : (category?.position ?? 1)
  const categoryQuestions = category ? inCategory(category) : []
  const finished = data.quiz.is_finished

  const dialogs = (
    <>
      <ClearQuestionDialog
        open={clearing !== null}
        onCancel={() => setClearing(null)}
        onConfirm={() => confirmClear(clearing ?? '')}
        onCloseAutoFocus={restoreClearFocus}
      />
      <DeleteQuizDialog
        quiz={deleting ? { id: quizId, name: data.quiz.name } : null}
        onCancel={() => setDeleting(false)}
        onDelete={removeQuiz}
      />
    </>
  )

  if (!wide) {
    return (
      <>
        <MobileEditor
          quizId={quizId}
          data={data}
          current={current}
          onSelect={(next) =>
            void navigate({
              to: '/quizzes/$quizId/edit',
              params: { quizId },
              search: { c: next },
            })
          }
          onSaveQuizName={saveQuizName}
          onDelete={() => setDeleting(true)}
          onCategoryNameChange={saveCategoryName}
          onChange={saveQuestion}
          images={images}
          onUpload={dropImage}
          onMove={move}
          onClear={(id) => {
            clearedId.current = id
            setClearing(id)
          }}
          clearCounts={clearCounts}
          openQuestion={openQuestion}
          onOpenQuestion={rememberQuestion}
          onCloseQuestion={forgetQuestion}
        />
        {dialogs}
      </>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <h1 className="sr-only">Edytor quizu</h1>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/quizzes"
            className="inline-flex min-h-11 items-center text-sm font-medium text-[#4338CA] no-underline hover:text-[#312E81]"
          >
            ← Wszystkie quizy
          </Link>
          <QuizNameField id={data.quiz.id} name={data.quiz.name} onSave={saveQuizName} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setDeleting(true)}
            className="h-auto min-h-11 rounded-[10px] border-[#FECACA] bg-card px-3.5 text-sm font-medium text-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
          >
            Usuń quiz
          </Button>
          {finished ? (
            <Link
              to="/quizzes/$quizId/play"
              params={{ quizId }}
              className="inline-flex min-h-11 items-center rounded-[10px] bg-brand-yellow px-[18px] text-sm font-bold text-foreground no-underline hover:bg-brand-yellow/90 hover:text-foreground"
            >
              ▶ Rozpocznij grę
            </Link>
          ) : (
            <>
              <Button
                type="button"
                disabled
                aria-describedby="start-hint"
                title={START_HINT}
                className="h-auto min-h-11 rounded-[10px] bg-brand-yellow px-[18px] text-sm font-bold text-foreground hover:bg-brand-yellow/90"
              >
                ▶ Rozpocznij grę
              </Button>
              <span id="start-hint" className="sr-only">
                {START_HINT}
              </span>
            </>
          )}
        </div>
      </header>
      <div className="mx-auto box-content flex max-w-[1360px] flex-wrap gap-6 p-6">
        <CategoryNav
          categories={categories.map((item) => ({
            position: item.position,
            name: item.name,
            done: inCategory(item).filter((question) => question.is_complete).length,
          }))}
          tieBreakersDone={tieBreakers.filter((question) => question.is_complete).length}
          current={target}
          onSelect={(next) =>
            void navigate({
              to: '/quizzes/$quizId/edit',
              params: { quizId },
              search: { c: next },
            })
          }
        />
        <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          {category ? (
            <CategoryView
              key={category.id}
              quizId={quizId}
              category={category}
              questions={categoryQuestions}
              isFirst={category.position === 1}
              onNameChange={(name) => saveCategoryName(category.id, name)}
              onChange={saveQuestion}
              images={images}
              onUpload={dropImage}
              onMove={(id, direction) => move(categoryQuestions, id, direction)}
              onClear={(id) => {
                clearedId.current = id
                setClearing(id)
              }}
              clearCounts={clearCounts}
              openQuestion={openQuestion}
              onOpenQuestion={rememberQuestion}
              onCloseQuestion={forgetQuestion}
            />
          ) : (
            <TieBreakerView
              quizId={quizId}
              questions={tieBreakers}
              onChange={saveQuestion}
              images={images}
              onUpload={dropImage}
            />
          )}
        </main>
      </div>
      <SaveToast />
      {dialogs}
    </div>
  )
}

export function QuizEditorPage({
  userId,
  quizId,
  current,
  openQuestion,
}: {
  userId: string
  quizId: string
  current: Target
  openQuestion?: number
}) {
  return (
    <SaveTrackerProvider>
      <EditorBody userId={userId} quizId={quizId} current={current} openQuestion={openQuestion} />
    </SaveTrackerProvider>
  )
}
