import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useRouter,
  useRouterState,
  useSearch,
} from '@tanstack/react-router'
import { useAuth } from '@/auth/auth-context'
import { OnboardingPage } from '@/auth/OnboardingPage'
import { signOut } from '@/auth/sign-out'
import { Button } from '@/components/ui/button'
import {
  googleName,
  profileQuery,
  saveProfile,
  suggestedDisplayName,
} from '@/profile/profile'
import { editorQuery } from '@/editor/editor-data'
import { EditorSkeleton } from '@/quizzes/EditorSkeleton'
import { QuizzesPageSkeleton } from '@/quizzes/QuizzesSkeleton'
import {
  createGame,
  finishGame,
  LiveGameExistsError,
  guessesQuery,
  liveSessionQuery,
  saveGuess,
  saveScore,
  scoresQuery,
  sessionQuery,
} from '@/game/session-data'
import { HostPage } from '@/game/host/HostPage'
import { TeamsPage } from '@/game/teams/TeamsPage'
import { QuizEditorPage } from '@/quizzes/QuizEditorPage'
import { QuizzesPage } from '@/quizzes/QuizzesPage'
import { UUID } from '@/quizzes/quizzes'

export function OnboardingRoute() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  if (auth.status !== 'signed-in') return null
  const { user } = auth

  async function submit(displayName: string) {
    const saved = await saveProfile(user.id, displayName)
    queryClient.setQueryData(profileQuery(user.id).queryKey, saved)
    await navigate({ to: '/quizzes', replace: true })
  }

  return (
    <OnboardingPage
      key={user.id}
      googleName={googleName(user)}
      email={user.email ?? ''}
      suggestedName={suggestedDisplayName(user)}
      onSubmit={submit}
      onSwitchAccount={signOut}
    />
  )
}

export function QuizzesRoute() {
  const auth = useAuth()
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const { data: profile } = useQuery({
    ...profileQuery(userId),
    enabled: userId !== '',
  })
  if (auth.status !== 'signed-in' || !profile) return null
  return (
    <QuizzesPage
      key={auth.user.id}
      userId={auth.user.id}
      displayName={profile.display_name}
      email={auth.user.email ?? ''}
      onSignOut={signOut}
    />
  )
}

export function QuizEditorRoute() {
  const auth = useAuth()
  const { quizId } = useParams({ from: '/signed-in/with-profile/quizzes/$quizId/edit' })
  const { c, q } = useSearch({ from: '/signed-in/with-profile/quizzes/$quizId/edit' })
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const quizLookup = useQuery({
    ...editorQuery(quizId),
    enabled: userId !== '',
  })
  if (auth.status !== 'signed-in') return null
  if (quizLookup.data) {
    return <QuizEditorPage key={quizId} userId={userId} quizId={quizId} current={c ?? 1} openQuestion={q} />
  }
  if (quizLookup.data === null && !quizLookup.isFetching) {
    return <Navigate to="/quizzes" replace />
  }
  if (quizLookup.isError) return <LoadError onRetry={() => quizLookup.refetch()} />
  return <EditorSkeleton />
}

export function PlayRoute() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const router = useRouter()
  const { quizId } = useParams({ from: '/signed-in/with-profile/quizzes/$quizId/play' })
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const fresh = { staleTime: 0, refetchOnMount: 'always', enabled: userId !== '' } as const
  const quizLookup = useQuery({ ...editorQuery(quizId), ...fresh })
  const liveLookup = useQuery({ ...liveSessionQuery(quizId), ...fresh })
  if (auth.status !== 'signed-in') return null
  if (
    (quizLookup.isError && quizLookup.data === undefined) ||
    (liveLookup.isError && liveLookup.data === undefined)
  ) {
    return (
      <LoadError
        onRetry={() => Promise.all([quizLookup.refetch(), liveLookup.refetch()])}
      />
    )
  }
  if (!quizLookup.isFetchedAfterMount || !liveLookup.isFetchedAfterMount) return <Pending />
  const quiz = quizLookup.data
  if (!quiz) return <Navigate to="/quizzes" replace />
  if (!quiz.quiz.is_finished) {
    return <Navigate to="/quizzes/$quizId/edit" params={{ quizId }} replace />
  }
  const live = liveLookup.data ?? null
  const liveKey = liveSessionQuery(quizId).queryKey

  function open(sessionId: string) {
    router.history.push(`/host/${sessionId}`)
  }

  async function start(names: string[], showTeams: boolean) {
    let created
    try {
      created = await createGame(quizId, names, showTeams)
    } catch (failure) {
      if (failure instanceof LiveGameExistsError) {
        const { data: running } = await liveLookup.refetch()
        if (running) return
      }
      throw failure
    }
    queryClient.setQueryData(sessionQuery(created.id).queryKey, created)
    queryClient.setQueryData(liveKey, created)
    open(created.id)
  }

  async function restart() {
    if (!live) return
    await finishGame(live.id)
    queryClient.setQueryData(liveKey, null)
  }

  return (
    <TeamsPage
      key={quizId}
      quizName={quiz.quiz.name}
      live={live !== null}
      editorLink={
        <Link to="/quizzes/$quizId/edit" params={{ quizId }}>
          Wróć do edytora
        </Link>
      }
      onStart={start}
      onResume={() => live && open(live.id)}
      onRestart={restart}
    />
  )
}

export function HostRoute() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { sessionId } = useParams({ from: '/signed-in/with-profile/host/$sessionId' })
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const valid = UUID.test(sessionId)
  const fresh = { staleTime: 0, refetchOnMount: 'always' } as const
  const sessionLookup = useQuery({
    ...sessionQuery(sessionId),
    ...fresh,
    refetchOnWindowFocus: false,
    enabled: userId !== '' && valid,
  })
  const quizId = sessionLookup.data?.quiz_id ?? ''
  const editorLookup = useQuery({
    ...editorQuery(quizId),
    ...fresh,
    enabled: userId !== '' && quizId !== '',
  })
  const scoresLookup = useQuery({
    ...scoresQuery(sessionId),
    ...fresh,
    refetchOnWindowFocus: false,
    enabled: userId !== '' && valid,
  })
  const guessesLookup = useQuery({
    ...guessesQuery(sessionId),
    ...fresh,
    refetchOnWindowFocus: false,
    enabled: userId !== '' && valid,
  })
  if (auth.status !== 'signed-in') return null
  if (!valid) return <Navigate to="/quizzes" replace />
  if (
    (sessionLookup.isError && sessionLookup.data === undefined) ||
    (editorLookup.isError && editorLookup.data === undefined) ||
    (scoresLookup.isError && scoresLookup.data === undefined) ||
    (guessesLookup.isError && guessesLookup.data === undefined)
  ) {
    return (
      <LoadError
        onRetry={() =>
          Promise.all([
            sessionLookup.refetch(),
            editorLookup.refetch(),
            scoresLookup.refetch(),
            guessesLookup.refetch(),
          ])
        }
      />
    )
  }
  if (!sessionLookup.isFetchedAfterMount) return <Pending />
  const session = sessionLookup.data
  if (!session || session.status !== 'live') return <Navigate to="/quizzes" replace />
  if (!editorLookup.isFetchedAfterMount) return <Pending />
  const editor = editorLookup.data
  if (!editor) return <Navigate to="/quizzes" replace />
  if (!scoresLookup.isFetchedAfterMount || !guessesLookup.isFetchedAfterMount) return <Pending />
  const scores = scoresLookup.data
  const guesses = guessesLookup.data
  if (!scores || !guesses) return <Pending />


  function renamed(changes: { id: string; name: string }[]) {
    queryClient.setQueryData(sessionQuery(sessionId).queryKey, (old: typeof session) =>
      old
        ? {
            ...old,
            teams: old.teams.map((team) => {
              const change = changes.find((item) => item.id === team.id)
              return change ? { ...team, name: change.name } : team
            }),
          }
        : old,
    )
  }

  async function refreshSession() {
    const [result, points, guessed] = await Promise.all([
      sessionLookup.refetch(),
      scoresLookup.refetch(),
      guessesLookup.refetch(),
    ])
    if (result.isError || !result.data) return null
    return {
      current_slide: result.data.current_slide,
      clip: result.data.clip,
      points: points.isError ? undefined : points.data,
      guesses: guessed.isError ? undefined : guessed.data,
    }
  }

  async function ended() {
    queryClient.setQueryData(liveSessionQuery(session!.quiz_id).queryKey, null)
    queryClient.removeQueries({ queryKey: sessionQuery(sessionId).queryKey })
    await navigate({
      to: '/quizzes/$quizId/edit',
      params: { quizId: session!.quiz_id },
      replace: true,
    })
  }

  return (
    <HostPage
      key={sessionId}
      session={session}
      editor={editor}
      scores={scores}
      guesses={guesses}
      quizListLink={<Link to="/quizzes">Wróć do listy quizów</Link>}
      refreshSession={refreshSession}
      onSaveScore={saveScore}
      onSaveGuess={saveGuess}
      onTeamsRenamed={renamed}
      onEnded={() => void ended()}
    />
  )
}

export function Pending() {
  return <p role="status">Ładowanie…</p>
}

function showsQuizList(pathname: string) {
  return pathname === '/' || pathname.replace(/\/$/, '') === '/quizzes'
}

function showsEditor(pathname: string) {
  return /^\/quizzes\/[^/]+\/edit\/?$/.test(pathname)
}

export function PendingFor({ pathname }: { pathname: string }) {
  if (showsQuizList(pathname)) return <QuizzesPageSkeleton />
  if (showsEditor(pathname)) return <EditorSkeleton />
  return <Pending />
}

export function RoutePending() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return <PendingFor pathname={pathname} />
}

export function LoadError({ onRetry }: { onRetry?: () => Promise<unknown> }) {
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)

  async function retry() {
    setRetrying(true)
    try {
      await (onRetry ? onRetry() : router.invalidate())
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <p role="alert" className="m-0">
        Nie udało się wczytać danych.
      </p>
      <Button type="button" onClick={retry} disabled={retrying}>
        Spróbuj ponownie
      </Button>
    </div>
  )
}
