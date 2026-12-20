import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useParams, useRouter } from '@tanstack/react-router'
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
import { QuizEditorPage } from '@/quizzes/QuizEditorPage'
import { quizQuery } from '@/quizzes/quizzes'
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
  const { quizId } = useParams({ strict: false })
  const userId = auth.status === 'signed-in' ? auth.user.id : ''
  const quizzes = useQuery({
    ...quizQuery(userId, quizId ?? ''),
    enabled: userId !== '' && quizId !== undefined,
  })
  if (auth.status !== 'signed-in') return null
  const quiz = quizzes.data
  if (quiz) return <QuizEditorPage quizName={quiz.name} />
  if (quizzes.data === null && !quizzes.isFetching) return <Navigate to="/quizzes" replace />
  if (quizzes.isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        <p role="alert" className="m-0">
          Nie udało się wczytać danych.
        </p>
        <Button
          type="button"
          onClick={() => void quizzes.refetch()}
          disabled={quizzes.isFetching}
        >
          Spróbuj ponownie
        </Button>
      </div>
    )
  }
  return <Pending />
}

export function Pending() {
  return <p role="status">Ładowanie…</p>
}

export function LoadError() {
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)

  async function retry() {
    setRetrying(true)
    try {
      await router.invalidate()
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
