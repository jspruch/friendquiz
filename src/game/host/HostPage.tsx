import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { SaveTrackerProvider, useSaveTracker } from '@/editor/autosave'
import { isBlank } from '@/editor/blank'
import { RichText } from '@/editor/RichText'
import { questionToReveal } from '@/game/payloads'
import { SaveToast } from '@/editor/SaveToast'
import type { EditorData } from '@/editor/editor-data'
import { useAudience } from '@/game/audience/use-audience'
import { CATEGORIES_PER_ROUND, firstCategoryOf } from '@/game/rounds'
import type { Guesses, Points } from '@/game/scoring'
import { ANSWERS_PER_ROUND, slidePosition } from '@/game/sequence'
import { finishGame, renameTeams } from '@/game/session-data'
import type { SessionTeam } from '@/game/session-types'
import { SlideFrame } from '@/game/slides/SlideFrame'
import { SlideView } from '@/game/slides/SlideView'
import { ClipControls } from './ClipControls'
import { TimerControls } from './TimerControls'
import { EndGameDialog } from './EndGameDialog'
import { GuessEntry } from './GuessEntry'
import { HostHeader } from './HostHeader'
import { ScoreEntry } from './ScoreEntry'
import { SlideList } from './SlideList'
import { TeamNamesDialog } from './TeamNamesDialog'
import { parseStepKey } from '@/game/step-key'
import { teamsOf, tieBreaker, wholeFinalPayload } from './step-payload'
import { usePresenter, type RemoteSession } from './use-presenter'

type Dialog = 'teams' | 'end' | null

const TOTAL_QUESTIONS = 5
const TOTAL_CATEGORIES = 9
const COPIED_MS = 2000
const MAX_SUBTITLE = 48

const TEXT_INPUTS = ['text', 'search', 'email', 'url', 'tel', 'password', 'number']

function sameTable<K>(a: Map<string, Map<K, number>>, b: Map<string, Map<K, number>>): boolean {
  const filled = (table: Map<string, Map<K, number>>) =>
    [...table].filter(([, row]) => row.size > 0)
  const left = filled(a)
  const right = filled(b)
  if (left.length !== right.length) return false
  return left.every(([team, row]) => {
    const other = b.get(team)
    return (
      other !== undefined &&
      row.size === other.size &&
      [...row].every(([key, value]) => other.get(key) === value)
    )
  })
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLInputElement) return TEXT_INPUTS.includes(target.type)
  return target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'
}

export function HostPage(props: Parameters<typeof HostPageContent>[0]) {
  return (
    <SaveTrackerProvider>
      <HostPageContent {...props} />
      <SaveToast />
    </SaveTrackerProvider>
  )
}

function HostPageContent({
  session,
  editor,
  scores,
  guesses,
  quizListLink,
  refreshSession,
  onSaveScore,
  onSaveGuess,
  onEnded,
  onTeamsRenamed,
}: {
  session: {
    id: string
    code: string
    current_slide: string
    show_teams: boolean
    clip: { playing: boolean; restarts: number; volume: number }
    teams: SessionTeam[]
  }
  editor: EditorData
  scores: Points
  guesses: Guesses
  quizListLink: ReactNode
  refreshSession: () => Promise<(RemoteSession & { points?: Points; guesses?: Guesses }) | null>
  onSaveScore: (teamId: string, category: number, value: number | null) => Promise<void>
  onSaveGuess: (teamId: string, questionId: string, value: number | null) => Promise<void>
  onEnded: () => void
  onTeamsRenamed: (changes: { id: string; name: string }[]) => void
}) {
  const [teams, setTeams] = useState(session.teams)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<number | undefined>(undefined)
  const quizName = editor.quiz.name

  const [points, setPoints] = useState(scores)
  const [guessed, setGuessed] = useState(guesses)
  const pointsRef = useRef(points)
  const guessedRef = useRef(guessed)
  useEffect(() => {
    pointsRef.current = points
    guessedRef.current = guessed
  })

  const data = useMemo(
    () => ({
      quizName,
      categories: editor.categories,
      questions: editor.questions,
      teams,
      showTeams: session.show_teams,
      points,
      guesses: guessed,
    }),
    [quizName, editor.categories, editor.questions, teams, session.show_teams, points, guessed],
  )

  const writes = useRef(0)
  const tracker = useSaveTracker()
  const trackerRef = useRef(tracker)
  useEffect(() => {
    trackerRef.current = tracker
  })

  async function refresh(): Promise<RemoteSession | null> {
    const started = writes.current
    const remote = await refreshSession()
    if (!remote) return null
    const settled = writes.current === started && trackerRef.current.getState() === 'saved'
    if (settled && remote.points && !sameTable(remote.points, pointsRef.current)) {
      const fresh = remote.points
      flushSync(() => setPoints(fresh))
    }
    if (settled && remote.guesses && !sameTable(remote.guesses, guessedRef.current)) {
      const fresh = remote.guesses
      flushSync(() => setGuessed(fresh))
    }
    return { current_slide: remote.current_slide, clip: remote.clip }
  }

  const finishedRef = useRef(false)

  async function saveScore(teamId: string, category: number, value: number | null) {
    if (finishedRef.current) return
    writes.current += 1
    await onSaveScore(teamId, category, value)
    writes.current += 1
    setPoints((old) => {
      const next = new Map(old)
      const team = new Map(next.get(teamId) ?? [])
      if (value === null) team.delete(category)
      else team.set(category, value)
      return next.set(teamId, team)
    })
  }

  async function saveGuess(teamId: string, questionId: string, value: number | null) {
    if (finishedRef.current) return
    writes.current += 1
    await onSaveGuess(teamId, questionId, value)
    writes.current += 1
    setGuessed((old) => {
      const next = new Map(old)
      const team = new Map(next.get(teamId) ?? [])
      if (value === null) team.delete(questionId)
      else team.set(questionId, value)
      return next.set(teamId, team)
    })
  }
  const [entryRounds, setEntryRounds] = useState<Record<string, 1 | 2 | 3>>({})

  const presenter = usePresenter({
    session,
    data,
    refresh,
    onMissingPoints: (round) => setEntryRounds((all) => ({ ...all, [`r${round}-points`]: round })),
  })
  const { screens, report } = useAudience(session.code)
  const { steps, index, shownIndex } = presenter
  const finished = presenter.finished
  useEffect(() => {
    finishedRef.current = finished
  }, [finished])
  const step = steps[index]
  const shownStep = steps[shownIndex]

  const next = presenter.next
  const prev = presenter.prev
  const rewrite = presenter.rewrite
  const teamsRef = useRef(teams)

  useEffect(() => {
    if (teamsRef.current === teams) return
    teamsRef.current = teams
    void rewrite()
  }, [teams, rewrite])

  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (isTyping(event.target) || dialog !== null) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault()
        next()
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        prev()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog, next, prev])

  function questionText(key: string | undefined): string | null {
    const parsed = key ? parseStepKey(key) : null
    if (parsed?.kind !== 'question') return null
    const category = editor.categories.find((item) => item.position === parsed.category)
    return (
      editor.questions.find(
        (item) => item.category_id === category?.id && item.position === parsed.question,
      )?.text ?? null
    )
  }

  function describe(target: (typeof steps)[number] | undefined) {
    if (!target) return ''
    const text = questionText(target.key)
    if (!text) return target.label
    const full = `${target.label} · ${text}`
    const letters = [...full]
    return letters.length > MAX_SUBTITLE ? `${letters.slice(0, MAX_SUBTITLE).join('')}…` : full
  }

  function where() {
    const parsed = parseStepKey(shownStep?.audience ?? '')
    if (parsed?.kind !== 'category' && parsed?.kind !== 'question') return shownStep?.label ?? ''
    const name =
      editor.categories.find((item) => item.position === parsed.category)?.name.trim() ||
      `Kategoria ${parsed.category}`
    return parsed.kind === 'question'
      ? `${name} · Pytanie ${parsed.question} / ${TOTAL_QUESTIONS}`
      : `Kategoria ${parsed.category} / ${TOTAL_CATEGORIES}`
  }

  function copyLink() {
    void navigator.clipboard.writeText(`${window.location.origin}/screen/${session.code}`)
    setCopied(true)
    window.clearTimeout(copiedTimer.current)
    copiedTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS)
  }

  async function saveNames(changes: { id: string; name: string }[]) {
    await renameTeams(changes)
    setTeams((current) =>
      current.map((team) => {
        const change = changes.find((item) => item.id === team.id)
        return change ? { ...team, name: change.name } : team
      }),
    )
    onTeamsRenamed(changes)
  }

  async function endGame() {
    try {
      const results = wholeFinalPayload(shownStep?.audience ?? '', data)
      if (results) await finishGame(session.id, results)
      else await finishGame(session.id)
    } catch (failure) {
      if ((failure as { code?: unknown } | null)?.code !== '55000') throw failure
    }
    onEnded()
  }

  const previous = steps[index - 1]
  const following = steps[index + 1]
  const current = parseStepKey(step?.key ?? '')
  const shownKind = parseStepKey(shownStep?.audience ?? '')?.kind
  const entryTeams = teamsOf(data)
  const toReveal =
    current?.kind === 'answers'
      ? questionToReveal(current.round, editor.categories, editor.questions, current.shown)
      : null

  function entryView() {
    if (current?.kind === 'points') {
      const round = entryRounds[step.key] ?? current.round
      const first = firstCategoryOf(round)
      const categories = editor.categories
        .filter((item) => item.position >= first && item.position < first + CATEGORIES_PER_ROUND)
        .sort((a, b) => a.position - b.position)
        .map(({ position, name }) => ({ position, name: name.trim() || `Kategoria ${position}` }))
      const question = following?.key === 'tb1-answer' ? tieBreaker(data) : null
      return (
        <ScoreEntry
          key={`${step.key}:${round}`}
          round={round}
          teams={entryTeams}
          categories={categories}
          points={points}
          readOnly={finished}
          onSave={saveScore}
          onRoundChange={(target) => setEntryRounds((all) => ({ ...all, [step.key]: target }))}
          onBack={() => presenter.goTo(`r${current.round}-answers-${ANSWERS_PER_ROUND}`)}
          onShow={async () => presenter.next()}
          showLabel={question ? 'Zapisz i pokaż odpowiedź na dogrywkę →' : undefined}
        >
          {question && (
            <GuessEntry
              question={question}
              teams={entryTeams}
              guesses={new Map(
                entryTeams.flatMap((team) => {
                  const value = guessed.get(team.id)?.get(question.id)
                  return value === undefined ? [] : [[team.id, value] as const]
                }),
              )}
              readOnly={finished}
              onSave={(teamId, value) => saveGuess(teamId, question.id, value)}
            />
          )}
        </ScoreEntry>
      )
    }
    return null
  }

  const entry = entryView()
  const navigation =
    'min-h-[72px] min-w-0 h-auto flex-col items-stretch justify-center gap-0.5 rounded-[14px] px-5 text-[18px] font-bold whitespace-normal'

  return (
    <div className="min-h-screen bg-background leading-[normal]">
      <HostHeader
        quizName={quizName}
        slideNumber={slidePosition(steps, shownIndex).number}
        slideCount={slidePosition(steps, shownIndex).count}
        code={session.code}
        screens={screens}
        copied={copied}
        onOpenScreen={() => window.open(`/screen/${session.code}`, '_blank')}
        onCopyLink={copyLink}
        onTeams={() => setDialog('teams')}
        onEnd={() => setDialog('end')}
      />
      <div className="mx-auto box-content flex max-w-[1400px] flex-wrap gap-6 p-6">
        <main className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          {entry ? (
            entry
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <h1 className="m-0 text-[14px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
                  Teraz na ekranie
                </h1>
                <span className="text-[13px] text-muted-foreground">{where()}</span>
              </div>
              <div className="box-content aspect-video overflow-hidden rounded-[14px] border-[3px] border-[#FBBF24] bg-[#1E1B4B]">
                {presenter.payload && (
                  <SlideFrame>
                    <SlideView payload={presenter.payload} still />
                  </SlideFrame>
                )}
              </div>
            </>
          )}
          {shownKind === 'final' && presenter.unresolved && (
            <p role="status" className="m-0 text-[14px] text-[#92400E]">
              Remis bez rozstrzygnięcia – drużyny dzielą miejsce.
            </p>
          )}
          {!entry && (presenter.answer !== null || presenter.screenClip || shownKind === 'tiebreak') && (
            <div className="flex flex-wrap gap-4">
              {presenter.answer !== null && (
                <div className="box-border flex flex-[1_1_280px] flex-col gap-1.5 rounded-[14px] border border-[#86EFAC] bg-[#F0FDF4] p-4">
                  <span className="text-[12px] font-bold tracking-[0.06em] text-[#166534] uppercase">
                    Odpowiedź · widzisz tylko ty
                  </span>
                  <span className="text-[20px] wrap-anywhere">
                    <RichText value={presenter.answer} />
                  </span>
                </div>
              )}
              {presenter.screenClip && (
                <ClipControls
                  clip={presenter.screenClip}
                  command={presenter.clip}
                  report={report}
                  onPlaying={presenter.setPlaying}
                  onRestart={presenter.restartClip}
                  onVolume={presenter.setVolume}
                />
              )}
              {shownKind === 'tiebreak' && (
                <TimerControls
                  startedAt={presenter.clip.timer ?? null}
                  onStart={presenter.startTimer}
                />
              )}
            </div>
          )}
          {presenter.finished && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-3 text-[14px] text-destructive [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center [&>a]:font-semibold [&>a]:text-[#3730A3]"
            >
              Ta gra jest już zakończona.
              {quizListLink}
            </div>
          )}
          {presenter.error && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-3 text-[14px] text-destructive"
            >
              Nie udało się zmienić slajdu. Spróbuj ponownie.
              <Button
                type="button"
                variant="outline"
                onClick={presenter.retry}
                className="h-auto min-h-11 rounded-[10px] px-3.5 text-[14px]"
              >
                Spróbuj ponownie
              </Button>
            </div>
          )}
          {presenter.commandError && (
            <p role="alert" className="m-0 text-[14px] text-destructive">
              Nie udało się wysłać polecenia. Spróbuj ponownie.
            </p>
          )}
          {report && !report.channelWorks && (
            <p role="status" className="m-0 text-[14px] text-[#92400E]">
              Ekran graczy może nie odbierać zmian na żywo. Jeśli slajd się nie zmienia, odśwież ten
              ekran.
            </p>
          )}
          {!entry && toReveal && (
            <section
              aria-label="Następna odpowiedź"
              className="flex flex-col gap-1.5 rounded-[14px] border border-border bg-card p-4"
            >
              <span className="text-[12px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
                Następna odpowiedź · kategoria {toReveal.category} · pytanie {toReveal.number}
              </span>
              {isBlank(toReveal.text) ? (
                <span className="text-[16px] text-muted-foreground">Bez treści</span>
              ) : (
                <span className="text-[16px] wrap-anywhere">{toReveal.text}</span>
              )}
            </section>
          )}
          <div className="flex flex-wrap gap-4">
            <Button
              type="button"
              variant="outline"
              disabled={!previous || presenter.finished}
              onClick={presenter.prev}
              style={{ flex: '1 1 200px' }}
              className={`${navigation} border-input bg-card text-left text-secondary-foreground`}
            >
              <span>← Poprzedni</span>
              {previous && (
                <span className="block text-[13px] font-normal text-muted-foreground">
                  {describe(previous)}
                </span>
              )}
            </Button>
            <Button
              type="button"
              disabled={!following || presenter.finished}
              onClick={presenter.next}
              style={{ flex: '2 1 300px' }}
              className={`${navigation} border-0 text-right text-white`}
            >
              <span>Następny →</span>
              {following && (
                <span className="block text-[13px] font-normal text-[#E0E7FF]">
                  {describe(following)}
                </span>
              )}
            </Button>
          </div>
          <p className="m-0 text-[13px] text-muted-foreground">
            Wskazówka: użyj strzałek ← → albo pilota do prezentacji.
          </p>
        </main>
        <SlideList steps={steps} index={index} onSelect={presenter.goTo} />
      </div>
      {dialog === 'teams' && (
        <TeamNamesDialog teams={teams} onSave={saveNames} onClose={() => setDialog(null)} />
      )}
      {dialog === 'end' && (
        <EndGameDialog onConfirm={endGame} onCancel={() => setDialog(null)} />
      )}
    </div>
  )
}
