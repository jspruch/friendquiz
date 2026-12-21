import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useRouter,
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
import {
  createGame,
  finishGame,
  liveSessionQuery,
  sessionQuery,
} from '@/game/session-data'
import { TeamsPage } from '@/game/teams/TeamsPage'
import { endedGamePayload } from '@/game/teams/team-names'
import { QuizEditorPage } from '@/quizzes/QuizEditorPage'
import { QuizzesPage } from '@/quizzes/QuizzesPage'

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
  const { c } = useSearch({ from: '/signed-in/with-profile/quizzes/$quizId/edit' })
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const quizLookup = useQuery({
    ...editorQuery(quizId),
    enabled: userId !== '',
  })
  if (auth.status !== 'signed-in') return null
  if (quizLookup.data) {
    return <QuizEditorPage key={quizId} userId={userId} quizId={quizId} current={c ?? 1} />
  }
  if (quizLookup.data === null && !quizLookup.isFetching) {
    return <Navigate to="/quizzes" replace />
  }
  if (quizLookup.isError) return <LoadError onRetry={() => quizLookup.refetch()} />
  return <Pending />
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
  if (quizLookup.isError || liveLookup.isError) {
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
    const created = await createGame(quizId, names, showTeams)
    queryClient.setQueryData(sessionQuery(created.id).queryKey, created)
    queryClient.setQueryData(liveKey, created)
    open(created.id)
  }

  async function restart() {
    if (!live) return
    await finishGame(live.id, endedGamePayload(quiz!.quiz.name, live.teams))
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

export function Pending() {
  return <p role="status">Ładowanie…</p>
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
